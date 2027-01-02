// "Personalized" guns in an order (personalized.html, user Dec 14, 2026): a scroll gun with a name or initials engraved.
// The cart sends each one's choices; this checks them again and works out the extras, so the price never comes from the page.
// The page made way for GDE Design (user, Jan 1, 2027) and create-authorize-payment.js takes no new ones. This stays for the orders already
// placed (emails, account, admin.js) and for savePictures, which checkout still calls.
// The two preview pictures are kept apart from the order, so orders stay small:
//   gde:orderpic:<invoice>:<line>:<n>   base64 JPEG, n = 0 close-up, 1 full gun, kept a year (admin.js order-picture reads them)
const crypto = require("node:crypto");
const store = require("./_store");

// User, Dec 14: "name ... 250, initials ... 100, same metal free, gold on the name an extra 200, and 100 for the initials".
const PRICES = { name: 250, initials: 100, gold: { name: 200, initials: 100 } };
const MOST_PER_ORDER = 5;
const KEEP_SECONDS = 365 * 86400;
const MAX_PICTURE_BYTES = 400 * 1024;
const PICTURES_PER_HOUR = 20; // orders with pictures from one address; past that the order still goes through, without them

const GUNS = {
  "scroll-engraved-pearl": { outline: "the color of the engraved lines" },
  "gold-accent-scroll": { outline: "the color of the engraved lines" },
  "blue-scroll-engraved": { outline: "the color of the engraved lines", goldOutline: "dark gold" }
};
const PLACES = {
  name: {
    left: ["Left side of the slide", 25],
    front: ["Top of the slide", 25, "piece 20"]
  },
  initials: {
    left: ["Left side of the slide", 3],
    rear: ["Top of the slide, rear", 3, "piece 18, facing the shooter"],
    front: ["Top of the slide, front", 3, "piece 20"],
    barrel: ["On the barrel", 3, "in the opening, in place of the caliber text"]
  }
};
// modern is no longer offered (user, Dec 14); it stays here for guns already in a cart with it.
const FONTS = {
  classic: ["Classic", "EB Garamond Bold"], elegant: ["Elegant", "Playfair Display Bold"], modern: ["Modern", "Montserrat SemiBold"], slab: ["Slab", "Arvo Bold"],
  roman: ["Roman", "Cinzel Bold"], block: ["Block", "Oswald SemiBold"], monogram: ["Monogram", "Cinzel Decorative Bold"], english: ["Old English", "Manufacturing Consent"],
  gothic: ["Gothic", "UnifrakturMaguntia"], script: ["Script", "Playball"], calligraphy: ["Calligraphy", "Great Vibes, strokes thickened as in the picture"], signature: ["Signature", "Dancing Script Bold"],
  brush: ["Brush", "Kaushan Script"], western: ["Western", "Rye"], deco: ["Art Deco", "Limelight"], stencil: ["Stencil", "Stardos Stencil Bold"]
};
const ITALIC = ["classic", "elegant", "modern", "slab"]; // the fonts with a true italic
const COLORS = ["steel", "gold"];

const ID = /^pz-[a-z0-9]{6,24}$/;
const isPersonal = (id) => ID.test(String(id));
const own = (o, k) => (typeof k === "string" && Object.hasOwn(o, k) ? o[k] : null);
const size = (v, most, steps) => (Math.abs(Number(v)) <= most ? Math.round(Number(v) * steps) / steps : 0); // a number in mm, or 0

// One design from the cart -> { gun, personal } (gun = the listing it is made on) or { error }.
// personal goes in the order as it is: what the buyer reads (details), what GDE engraves from (spec) and the extras.
function checkDesign(d) {
  const again = { error: "One of your personalized guns could not be read. Please remove it from your cart and design it again." };
  if (!d || typeof d !== "object") return again;
  const gun = own(GUNS, d.gun), places = own(PLACES, d.kind), place = places && own(places, d.place), font = own(FONTS, d.font);
  if (!gun || !place || !font || !COLORS.includes(d.color)) return again;
  const initials = d.kind === "initials", gold = d.color === "gold";
  const text = String(d.text ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!text || [...text].length > place[1]) return again;
  if (initials ? !/^\p{Lu}{1,3}$/u.test(text) : !/^[\p{L}\p{M} .'’&-]+$/u.test(text)) return again;

  const italic = d.italic === true && ITALIC.includes(d.font);
  const mm = Math.max(0, size(d.heightMm, 30, 10)), moved = size(d.moveMm, 120, 10), rise = size(d.riseMm, 15, 10);
  // + = up in the photo: higher on the side, toward the gun's left side on the top
  const way = [Math.abs(moved) < .5 ? "" : `${Math.abs(moved)} mm toward the ${moved > 0 ? "muzzle" : "grip"}`,
    Math.abs(rise) < .1 ? "" : `${Math.abs(rise)} mm ${d.place === "left" ? (rise > 0 ? "higher" : "lower") : `toward the ${rise > 0 ? "left" : "right"} side of the gun`}`].filter(Boolean);
  const line = d.place === "barrel" && !gold ? 0 : Math.max(0, size(d.lineMm, 1, 100));
  const addOns = [{ label: initials ? "Initials engraving" : "Name engraving", price: PRICES[d.kind] }];
  if (gold) addOns.push({ label: "Gold letters", price: PRICES.gold[d.kind] });
  return {
    gun: d.gun,
    personal: {
      kind: d.kind, text,
      details: `${font[0]}${italic ? " italic" : ""} font, ${gold ? "gold letters" : d.place === "barrel" ? "silver letters" : "same metal as the gun"}, ${place[0].replace(/^./, (c) => c.toLowerCase())}`,
      spec: [
        ["Text", text],
        ["Place", place[0] + (place[2] ? ` (${place[2]})` : "")],
        ["Font", `${font[0]} (${font[1]})${italic ? ", ITALIC" : ""}`],
        ["Letters", gold ? "GOLD" : d.place === "barrel" ? "Silver (the barrel's own metal)" : "Same metal as the gun"],
        ["Height", mm ? `About ${mm} mm` : ""],
        ["Position", way.length ? `From center: about ${way.join(", ")}` : "Centered"],
        ["Outline", line ? `${line} mm, ${(gold && gun.goldOutline) || gun.outline}` : "None"]
      ],
      addOns
    }
  };
}

// Keeps a line's preview pictures; returns how many. Never throws: the order matters more than its pictures.
async function savePictures(request, invoice, lines) {
  const counts = lines.map(() => 0);
  try {
    if (!lines.some((pictures) => pictures?.length)) return counts;
    const ip = String(request.headers["x-forwarded-for"] || "").split(",")[0].trim() || request.socket?.remoteAddress || "unknown";
    const key = `gde:rl:orderpic:${crypto.createHash("sha256").update(ip).digest("hex").slice(0, 32)}`;
    const [, used] = await store.pipeline([["SET", key, 0, "EX", 3600, "NX"], ["INCR", key]]);
    if (used > PICTURES_PER_HOUR) return counts;
    for (const [line, pictures] of lines.entries()) {
      for (const data of (Array.isArray(pictures) ? pictures : []).slice(0, 2)) {
        const buffer = Buffer.from(String(data || ""), "base64");
        if (buffer.length < 1000 || buffer.length > MAX_PICTURE_BYTES || buffer.subarray(0, 3).toString("hex") !== "ffd8ff") break;
        await store.cmd("SET", `gde:orderpic:${invoice}:${line}:${counts[line]}`, buffer.toString("base64"), "EX", KEEP_SECONDS);
        counts[line]++;
      }
    }
  } catch (error) { console.error("order pictures", error); }
  return counts;
}

module.exports = { PRICES, MOST_PER_ORDER, isPersonal, checkDesign, savePictures };
