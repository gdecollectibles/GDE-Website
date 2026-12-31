// A gun built in the GDE Armory (a website of its own), in an order. The Armory sends the choices; the price is worked out here, never taken from the page.
// The Armory's page uses this very file too (build.mjs of armory-website puts it there), so both always come to the same price. Prices: _armoryprices.json; null = no price yet, that gun can only be requested.
const PRICES = require("./_armoryprices.json");
// grips that do not fit a caliber, and the one the gun gets then. The .22 PPK/S needs another version of the grips; LOK makes the checkered one for the .380 only (docs/armory-website/grips-to-buy.md)
const NOT_FOR = { ppk: { ".22 LR": { "checkered-black": "blackwood" } } }, calKey = (c) => String(c).replace(/\W/g, ""); // ".22 LR" is 22LR in the price list
const own = (o, k) => (o && typeof k === "string" && Object.hasOwn(o, k) ? o[k] : undefined);
// Is rose gold sold? Off for now (user, Dec 29). The one switch for the page, its texts and the shop, see norose.mjs of armory-website.
const ROSE = false;
const METAL = { steel: "Polished Steel", blue: "Nitrate Blue", gold: "24K Gold", ...(ROSE && { rose: "Rose Gold" }) }, FRAME = { ...METAL, black: "Black Polymer" }; // the frame of the Glock is always black polymer
// Rose gold (user, Dec 29) goes wherever 24K gold goes, except on the accents (user, Dec 24): the whole gun, scrolls and letters on steel. GOLDS = the metals that are put on top of steel, with their word in a line of the price
const GOLDS = { gold: "gold", ...(ROSE && { rose: "rose gold" }) }, golden = (k) => !!own(GOLDS, k);
// The letters can have more colors than the scrolls (user, Dec 29): which ones on which metal, besides its own. The same table is in goldtext.mjs of armory-website. TEXTS = the colors with a price of their own (goldText, roseText, steelText), with their word in a line of the price
const LETTERS_ON = ROSE ? { steel: ["gold", "rose"], blue: ["gold"], gold: ["rose", "steel"], rose: ["gold", "steel"] } : { steel: ["gold"], blue: ["gold"], gold: ["steel"] }, TEXTS = { ...GOLDS, steel: "steel" }, isText = (k) => !!own(TEXTS, k), lettersGo = (letters, metal) => metal === letters || (own(LETTERS_ON, metal) || []).includes(letters);
const PATTERN = { plain: "No scrolls", american: "Victoria", leaf: "Olivia", samantha: "Samantha", nofrost: "Scarlett", hand: "Grace", borders: "Charlotte", scroll3: "Isabella", maple: "Ivy", ppk: "Sofia", python: "Python Scroll" }, ONLY_ON = { python: "python" }; // a scroll that is only on one gun
const GRIP = { wood: "Wood", pearl: "White Pearl", black: "Black Pearl", smoke: "Smoke", tortoise: "Tortoise", blue: "Blue Pearl", burgundy: "Burgundy", "gold-eagle": "Gold Eagle", "black-eagle": "Black Eagle", flag: "Flag & Eagle", liberty: "Liberty" }; // White is off the 1911 (user, Dec 28)
// The other guns have grips of their own, and only those: the ones GDE buys (user, Dec 27); on the Glock also the scroll cut into the polymer (match) and the grip as it comes (factory). The same keys and names are in src/grips/products.json of armory-website.
const GRIPS = { cmdr: { cherry: "Black Cherry G10", ...GRIP }, ppk: { "bonded-ivory": "Bonded Ivory", walnut: "Walnut", "dark-walnut": "Dark Walnut", blackwood: "Blackwood", redwood: "Redwood", "checkered-black": "Black Checkered" }, eagle: { "smooth-black": "Black Smooth", "checkered-black": "Black Checkered", "scales-black": "Black Scales", "layered-gray": "Black and Gray", "fancy-wood": "Wood" }, glock: { match: "Scroll Engraved", factory: "Factory Texture", "leather-black": "Black Leather Look Wrap", "rubber-black": "Black Rubber Wrap", "rubber-tan": "Tan Rubber Wrap", "sleeve-black": "Black Rubber Sleeve" }, python: { "python-wood": "Checkered Walnut", "python-ivory": "Bonded Ivory", "python-blackwood": "Blackwood", "python-redwood": "Redwood", "python-dark-walnut": "Dark Walnut", "python-blue": "Blue and Black Wood" }, g43x: { match: "Scroll Engraved", factory: "Factory Texture", "leather-black": "Black Leather Look Wrap", "rubber-black": "Black Rubber Wrap", "rubber-tan": "Tan Rubber Wrap", "sleeve-black": "Black Rubber Sleeve" }, cobra: { "cobra-wood": "Laminated Wood", "cobra-rubber": "Black Rubber", "cobra-goncalo": "Goncalo Alves", "cobra-crimson": "Crimson Checkered", "cobra-ivory-scales": "Ivory Cobra, Scales", "cobra-red-pearl": "Red Pearl Checkered", "cobra-black-pearl": "Black Pearl", "cobra-white": "Polished White", "cobra-antique-pearl": "Antique Pearl" }, wasr: { "wasr-wood": "Factory Wood" }, krink: { "krink-voodoo": "Voodoo Wood" } }, PLASTIC = (gun) => ["glock", "g43x"].includes(String(gun)), RIFLE = (gun) => ["wasr", "krink"].includes(String(gun)), gripName = (gun, k) => own(own(GRIPS, String(gun)) ?? GRIP, k);
const gripLine = (gun, k) => (PLASTIC(gun) ? `Grip: ${gripName(gun, k)}` : RIFLE(gun) ? gripName(gun, k) : `${gripName(gun, k)} grips`); // the Glock has one, part of its frame
const FONT = { classic: "Classic", roman: "Roman", block: "Block", english: "Old English", script: "Script", signature: "Signature", western: "Western", stencil: "Stencil", elegant: "Elegant", deco: "Art Deco", modern: "Modern", military: "Military", tattoo: "Tattoo", typewriter: "Typewriter", wedding: "Wedding", monogram: "Monogram" }; // the same keys and names are in src/letters.js of armory-website
const outlineOf = (rim) => { const n = Math.round(Math.max(0, Math.min(100, Number(rim) || 0))); return n ? `${n}%` : "Thin"; }; // the engraved band around the letters (user, Dec 27): no price of its own; a gun from before the slider has none = thin
const PLACE = { left: ["Left side", 25], right: ["Right side", 25], front: ["Top, front", 25], rear: ["Top, rear", 3], backLeft: ["Left, rear", 3], backRight: ["Right, rear", 3], barrel: ["Barrel", 3], topRear: ["Top, rear", 20], highLeft: ["Left, upper", 20], highRight: ["Right, upper", 20], barrelLeft: ["Left barrel", 12], barrelRight: ["Right barrel", 12], lowLeft: ["Left frame", 12], lowRight: ["Right frame", 12] };
const SHORT = { eagle: { front: 20 } }, mostOf = (gun, k) => own(own(SHORT, String(gun)) || {}, k) || PLACE[k][1]; // the numbers = the most letters, the same as in src/places.js of armory-website (test/limits.mjs)
// the shape of a text (user, Dec 28), no price of its own: "l2.c30" = two lines, curved up by 30%. The same keys and words are in src/textway.js of armory-website
const SHAPE = { l: [0, 3], a: [-1, 1], s: [-5, 40], h: [-20, 80], c: [-100, 100], i: [-25, 25], t: [-20, 20], d: [0, 6] }, AROUND_TEXT = ["", "underline", "two lines", "frame", "round frame", "oval", "side lines"];
const wayWords = (t) => { const w = {}, side = (n) => (n < 0 ? "left" : "right"), way = (n) => (n < 0 ? "down" : "up"); for (const p of String(t || "").split(".")) { const m = /^([a-z])(-?\d{1,3})$/.exec(p); if (m && own(SHAPE, m[1])) w[m[1]] = Math.max(SHAPE[m[1]][0], Math.min(SHAPE[m[1]][1], Number(m[2]))); }
  return [w.l && `${w.l} line${w.l > 1 ? "s" : ""}`, w.a && `lines start ${w.a < 0 ? "on the left" : "from the right"}`, w.s && `letter spacing ${w.s}%`, w.h && `line spacing ${w.h}%`, w.c && `curved ${way(w.c)} ${Math.abs(w.c)}%`, w.i && `slanted ${side(w.i)} ${Math.abs(w.i)}°`, w.t && `tilted ${side(w.t)} ${Math.abs(w.t)}°`, w.d && AROUND_TEXT[w.d]].filter(Boolean).join(", "); }, oneLine = (s) => s.replace(/\n/g, " / ");
const LETTERS = Object.keys(PLACE).filter((k) => k !== "barrel");

// "american~3.american+" = American everywhere, with the original lettering kept on section 3; "american~5.leaf" = Leaf on section 5 (another scroll on one part)
function scrollOf(pattern, gun) {
  const [base, ...all] = String(pattern || "").split("~"), over = all.map((o) => [parseInt(o, 10), o.replace(/^\d{1,2}\./, "")]).filter(([n]) => !(NEVER[gun] || []).includes(n));
  return { base, over };
}
// All accents are plain, only their metal can be chosen (user, Dec 29). A link from before that says carve=yes, or nothing, is a plain gun too and costs no more.
// NEVER = sections that are plain on every gun, 32 and 40 of the 1911 = mainspring housing, grip safety. The same list is in accents.mjs of armory-website.
const NEVER = { 1911: [2, 7, 9, 11, 12, 15, 16, 29, 32, 40, 44, 45, 46, 47, 48, 49], cmdr: [2, 7, 9, 11, 12, 15, 16, 29, 32, 40, 44, 45, 46, 47, 48, 49], ppk: [9, 11, 29, 44, 45, 46, 47, 48, 49], eagle: [11, 29, 48, 49], glock: [], python: [], g43x: [], cobra: [], wasr: [], krink: [] };

// The sections of each gun, with the metal they belong to: names from the gun's assets/areas.json, the metal as metalOf() of builder.js finds it. test/prices.mjs checks that they still agree.
const PART = {
  1911: {
    slide: { 1: "Slide, both top edges", 3: "Left slide flat", 4: "Left rear slide panel", 5: "Left slide nose", 18: "Slide top, rear", 19: "Slide top, over the port", 20: "Slide top, front", 23: "Right rear slide panel", 24: "Right slide flat", 25: "Right slide nose", 31: "Underside, front" },
    frame: { 6: "Left frame, dust cover", 8: "Left frame, front of the grip", 10: "Trigger guard, front left", 13: "Left frame, behind the grip", 14: "Trigger guard, rear left", 26: "Right frame rear", 27: "Right frame, dust cover", 28: "Right frame, over the trigger and grip", 30: "Underside, rear", 33: "Trigger guard, front right", 34: "Right frame, under the magazine catch", 35: "Trigger guard, rear right", 36: "Front strap", 37: "Trigger guard underside", 41: "Left frame, by the hammer", 43: "Trigger guard, front" },
    accent: { 2: "Hammer, left", 7: "Slide stop, left", 9: "Thumb safety, left", 11: "Trigger, left", 12: "Barrel bushing face", 15: "Recoil spring plug", 16: "Hammer, right", 29: "Trigger, right", 32: "Back strap", 40: "Grip safety", 44: "Barrel, top", 45: "Barrel, left", 46: "Barrel, right", 47: "Barrel, bottom", 48: "Magazine, left side", 49: "Magazine, right side" },
  },
  ppk: {
    slide: { 1: "Left slide, upper curve", 3: "Left slide flat", 4: "Left slide, behind the grooves", 21: "Right slide, upper curve, rear", 22: "Right slide, upper curve, front", 23: "Right slide, behind the grooves", 24: "Right slide flat" },
    frame: { 6: "Left frame strip", 8: "Left frame, front of the grip", 10: "Trigger guard, front left", 13: "Left frame, behind the grip", 14: "Trigger guard, rear left", 26: "Right frame, behind the grip", 27: "Right frame strip", 28: "Right frame, front of the grip", 30: "Frame underside, front", 32: "Back strap", 33: "Trigger guard, front right", 35: "Trigger guard, rear right", 36: "Front strap", 37: "Trigger guard underside" },
    accent: { 9: "Safety, left", 11: "Trigger, left", 29: "Trigger, right", 44: "Barrel, top", 45: "Barrel, left", 46: "Barrel, right", 47: "Barrel, bottom", 48: "Magazine, left side", 49: "Magazine, right side" },
  },
  eagle: {
    slide: { 1: "Left barrel flute", 2: "Left barrel, rear", 3: "Left slide flat", 4: "Left slide, in front of the grooves", 5: "Left muzzle", 16: "Slide, top", 17: "Barrel, top", 21: "Right barrel flute", 22: "Right barrel, rear", 23: "Right slide, in front of the grooves", 24: "Right slide flat", 35: "Right muzzle" },
    frame: { 6: "Left frame over the trigger", 8: "Left tail", 10: "Left trigger guard, front", 12: "Left grip foot", 25: "Right frame over the trigger", 28: "Right tail", 33: "Right trigger guard, front", 34: "Right grip foot", 36: "Front strap", 37: "Trigger guard, underside" },
    accent: { 11: "Left trigger", 29: "Right trigger", 48: "Magazine, left side", 49: "Magazine, right side" },
  },
  glock: {
    slide: { 3: "Left slide flat", 4: "Left slide, rear end", 16: "Slide, top front", 18: "Slide, top behind the port", 23: "Right slide, rear end", 24: "Right slide flat" },
    frame: { 6: "Left frame over the trigger", 8: "Left tail", 26: "Right frame over the trigger", 28: "Right tail", 32: "Back strap", 36: "Front strap", 37: "Trigger guard, underside", 38: "Left side of the grip", 39: "Right side of the grip" },
    accent: {},
  },
  g43x: {
    slide: { 3: "Left slide flat", 4: "Left slide, rear end", 16: "Slide, top front", 18: "Slide, top behind the port", 23: "Right slide, rear end", 24: "Right slide flat" },
    frame: { 6: "Left frame over the trigger", 8: "Left tail", 26: "Right frame over the trigger", 28: "Right tail", 32: "Back strap", 36: "Front strap", 37: "Trigger guard, underside", 38: "Left side of the grip", 39: "Right side of the grip" },
    accent: {},
  },
  python: {
    slide: { 1: "Left rib, front", 2: "Left rib, middle", 3: "Left barrel", 5: "Left rib, back", 7: "Left barrel, lower half", 10: "Cylinder, land A", 11: "Cylinder, land B", 12: "Cylinder, land C", 17: "Cylinder, groove A", 18: "Cylinder, groove B", 19: "Cylinder, groove C", 21: "Right rib, front", 22: "Right rib, middle", 24: "Right barrel", 25: "Right rib, back", 27: "Right barrel, lower half", 45: "Barrel, underside", 47: "Rib, top" },
    frame: { 4: "Left frame, front", 6: "Left frame", 8: "Left frame, over the latch", 9: "Left strap over the cylinder", 13: "Left back of the recoil shield", 14: "Right back of the recoil shield", 15: "Trigger guard 5", 16: "Left arm of the cylinder", 20: "Left arm, below", 23: "Right frame, front", 26: "Right frame", 28: "Right frame, over the trigger guard", 29: "Right strap over the cylinder", 30: "Frame, behind the hammer", 31: "Left edge of the recoil shield", 32: "Back strap", 33: "Right edge of the recoil shield", 40: "Trigger guard 1", 41: "Trigger guard 2", 42: "Trigger guard 3", 43: "Trigger guard 4", 44: "Frame, underside", 46: "Frame, top" },
    accent: { 34: "Left hammer", 35: "Right hammer", 36: "Left trigger", 37: "Right trigger" },
  },
  cobra: {
    slide: { 2: "Left side of the rib", 3: "Left barrel", 7: "Left barrel, lower part", 10: "Cylinder, land A", 11: "Cylinder, land B", 12: "Cylinder, land C", 17: "Cylinder, groove A", 18: "Cylinder, groove B", 19: "Cylinder, groove C", 22: "Right side of the rib", 24: "Right barrel", 27: "Right barrel, lower part", 45: "Barrel, underside", 47: "Rib, top" },
    frame: { 4: "Left frame, front", 5: "Left frame, before the screw", 6: "Left frame", 8: "Left frame, over the latch", 9: "Left strap over the cylinder", 15: "Trigger guard 5", 16: "Left arm of the cylinder", 20: "Left arm, below", 23: "Right frame, front", 26: "Right frame", 28: "Right frame, over the trigger guard", 29: "Right strap over the cylinder", 31: "Left recoil shield", 33: "Right recoil shield", 40: "Trigger guard 1", 41: "Trigger guard 2", 42: "Trigger guard 3", 43: "Trigger guard 4", 44: "Frame, underside", 46: "Frame, top" },
    accent: {},
  },
  wasr: {
    slide: { 1: "Left top cover", 2: "Left rear sight block", 3: "Left receiver", 21: "Right top cover", 22: "Right rear sight block", 24: "Right receiver" },
    frame: { 5: "Left barrel, front", 6: "Left gas block", 7: "Left gas tube", 8: "Left front sight block", 9: "Left muzzle", 10: "Left barrel, rear", 25: "Right barrel, front", 26: "Right gas block", 27: "Right gas tube", 28: "Right front sight block", 29: "Right muzzle", 30: "Right barrel, rear" },
    accent: {},
  },
  krink: {
    slide: { 1: "Left top cover", 2: "Left rear sight block", 3: "Left receiver", 21: "Right top cover", 22: "Right rear sight block", 24: "Right receiver" },
    frame: { 8: "Left front sight block", 9: "Left muzzle", 28: "Right front sight block", 29: "Right muzzle" },
    accent: {},
  },
};
PART.cmdr = PART[1911]; // the Colt Commander has the parts of the 1911
const AROUND = [32, 36, 38, 39]; // the grip of the Glock: a scroll is there only with the grip "match"
// ... and "match" is there only with a scroll: without one on the grip it is the factory's, for the price, the order and the emails. The same rule is in grips.mjs of armory-website.
const gripOn = (gun, b) => { if (!PLASTIC(gun) || b.grip !== "match") return b.grip; const { base, over } = scrollOf(b.pattern, gun), on = new Map(over); return AROUND.every((n) => (on.get(n) ?? base) === "plain") ? "factory" : "match"; };
// The part under each text; under the initials it is the barrel. A place that is not here is not on that gun. The same list is in src/places.js of armory-website (the 1911: prices.mjs).
const UNDER = { cmdr: { left: [3], right: [24], front: [20], rear: [18], backLeft: [4], backRight: [23], barrel: [44, 45, 46, 47] }, 1911: { left: [3], right: [24], front: [20], rear: [18], backLeft: [4], backRight: [23], barrel: [44, 45, 46, 47] }, ppk: { left: [3], right: [24], highLeft: [1], highRight: [22], backLeft: [4], backRight: [23] }, eagle: { left: [3], right: [24], front: [17], barrelLeft: [2], barrelRight: [22], backLeft: [4], backRight: [23] }, glock: { left: [3], right: [24], front: [16], topRear: [18], lowLeft: [6], lowRight: [26] }, python: { left: [3], right: [24] }, cobra: { left: [3], right: [24] }, wasr: { left: [3], right: [24], highLeft: [1] }, krink: { left: [3], right: [24], highLeft: [1] }, g43x: { left: [3], right: [24], front: [16], topRear: [18], lowLeft: [6], lowRight: [26] } };
const POLYMER = ["lowLeft", "lowRight"]; // on the black frame of the Glock: the letters are cut into the polymer, never gold
// What is on the gun, part by part: where the scrolls are (wears), and the parts with a scroll or a color of their own. ink = the color of the scrolls there. paint "3.gold.same" = section 3 in gold, "3..gold" = its scrolls in gold.
// cannot = something GDE does not make: a made-up scroll or metal, or gold scrolls on blue or gold. under(k) = the metals under a text
function partsOf(gun, b) {
  const { base, over } = scrollOf(b.pattern, gun), on = new Map(over.map(([n, k]) => [n, k.replace("+", "")])), all = own(PART, String(gun)) || {}, away = (n) => PLASTIC(gun) && b.grip !== "match" && AROUND.includes(n), out = { base, scrolls: [base, ...on.values()], own: [], cannot: [base, ...on.values()].some((k) => !own(PATTERN, k) || (own(ONLY_ON, k) ?? String(gun)) !== String(gun)) };
  const paint = new Map(String(b.paint || "").split("~").filter(Boolean).map((t) => { const [n, m, i] = t.split("."); return [parseInt(n, 10), [m || "", i || ""]]; })), at = (n) => (away(n) || (NEVER[gun] || []).includes(n) ? "plain" : on.get(n) ?? base);
  out.at = at; out.under = (k) => (own(own(UNDER, String(gun)) || {}, k) || []).map((n) => (paint.get(n) || [])[0] || (k === "barrel" ? b.accent : b.slide)); out.wears = (w) => Object.keys(all[w] || {}).some((n) => at(+n) !== "plain"); const split = b.slide !== b.frame, gunInk = { slide: out.wears("slide") ? b.scroll || "same" : "same", frame: out.wears("frame") ? (split ? b.frameScroll : b.scroll) || "same" : "same", accent: "same" }; out.ink = gunInk;
  for (const w in all) for (const n of Object.keys(all[w]).map(Number)) { if (away(n) || (!on.has(n) && !paint.has(n))) continue;
    const scroll = at(n), [m, i] = paint.get(n) || ["", ""], metal = m || b[w], usual = metal === "steel" && golden(gunInk[w]) ? gunInk[w] : "same", ink = scroll !== "plain" && golden(i || usual) ? i || usual : "same", covered = base !== "plain" && gunInk[w] === ink;
    if (!own(w === "frame" && b.frame === "black" ? { black: 1 } : METAL, metal) || !["", "same", ...Object.keys(GOLDS)].includes(i) || (golden(ink) && metal !== "steel") || metal !== b[w] /* a part has the metal of the gun, only its scroll can differ (user, Dec 28) */) out.cannot = true;
    out.own.push({ name: all[w][n], where: w, scroll, says: [metal !== b[w] ? FRAME[metal] : "", scroll === "plain" ? (base === "plain" ? "" : "No scrolls") : scroll === base ? "" : PATTERN[scroll], scroll !== "plain" && (ink !== usual || (base === "plain" && golden(ink))) ? (golden(ink) ? `${GOLDS[ink]} scrolls` : "scrolls in the same metal") : ""].filter(Boolean).join(", "), newScroll: scroll !== "plain" && scroll !== base, ink, newColor: metal !== b[w] || (golden(ink) && !covered) }); }
  return out;
}

// The card processing fee (user, Dec 27: 3% on both checkouts), for the page to show. The shop's own api/_cardfee.js decides what is charged; apply.mjs stops when the two rates differ, and the shop takes no payment when the page showed another total.
const CARD_FEE = 3, feeOn = (total) => ({ percent: CARD_FEE, name: `Card processing fee (${CARD_FEE}%)`, amount: Math.round(Math.round(total * 100) * CARD_FEE / 100) / 100 });

// b = the choices as the Armory keeps them -> { ok, total, fee, lines: [[what, price, kind]], missing: [what has no price], cannot: true when GDE cannot make it }. total = the price of the gun, fee = the card processing fee on it
// kind = which choice the line belongs to; the page puts the price of an option next to it that way (optionprices.js). A texture of an old gun is not looked at: every gun is polished (user, Dec 27).
// The total by category (user, Dec 28: "separate right side calculations by category"), in the order of the steps. IN = the category of every kind of line. Only for the page to show: the order, the emails and the check of the total use lines and total as before.
// The magazine (user, Dec 30, 2026): engraved with the scroll of the gun, and in 24K gold when the accents are gold. On the Krink gold only in 7.62x39, its .300 BLK magazine is plastic. The same rules are in mags.mjs of armory-website. What does not go together is left out, here and on the page. No "magazine" in the price list = the gun has none
const STEEL_MAG = { krink: "7.62x39mm" }, magOf = (gun, b) => { const g = own(PRICES.guns, String(gun)), has = !!g?.magazine, m = String(b.mag || ""), base = String(b.pattern || "plain").split("~")[0], cal = b.caliber ?? g?.calibers[0]; return { has, cut: has && /^(gold)?cut$/.test(m) && base !== "plain", gold: has && /^gold(cut)?$/.test(m) && b.accent === "gold" && (!own(STEEL_MAG, String(gun)) || own(STEEL_MAG, String(gun)) === cal) }; };
const magSay = (gun, b) => { const m = magOf(gun, b), steel = own(STEEL_MAG, String(gun)) === b.caliber || gun === "wasr" && (m.cut || m.gold); return [steel ? "Smooth steel" : "", m.gold ? METAL.gold : ["g43x", "wasr", "krink"].includes(String(gun)) ? "Black" : "Steel", m.cut ? "engraved with the scrolls of the gun" : ""].filter(Boolean).join(", "); };
// groups: [{ name, sum, open: something in it has no price yet, lines: [[what, price or null]] }]; the sums add up to total. The price list has a starting price for each metal, so "Gun" is the starting price in the cheapest metal and "Metal" what the chosen one costs more.
const ORDER = ["Gun", "Scrolls", "Metal", "Accents", "Grips", "Text"], IN = { gun: "Gun", metal: "Metal", scroll: "Scrolls", partScroll: "Scrolls", deep: "Scrolls", moreScrolls: "Scrolls", partColor: "Scrolls", accent: "Accents", magCut: "Scrolls", magGold: "Accents", grip: "Grips", ...Object.fromEntries(Object.keys(PLACE).map((k) => [k, "Text"])) };
const grouped = (rows, gun) => ORDER.map((name) => { const mine = rows.filter(([, , kind]) => IN[kind] === name); return { name: RIFLE(gun) && name === "Grips" ? "Wood" : name, sum: mine.reduce((s, l) => s + (l[1] ?? 0), 0), open: mine.some((l) => l[1] === null), lines: mine.map(([what, price]) => [what, price]) }; }).filter((g) => g.lines.length);
const NO_BLUE = ["python", "eagle", "ppk"]; // cannot be nitrate blue: the Python is stainless steel, the Desert Eagle on the user's word (Dec 29), the PPK/S too, its model is the stainless one (Dec 30)
const REVOLVER = ["python", "cobra"]; // no slide: what the code calls slide is the barrel with the cylinder
// what the code calls slide and frame, in the words of this gun. The rifle has a receiver and a barrel (with the gas parts and the front sight)
const UPPER = (gun) => (REVOLVER.includes(String(gun)) ? "barrel and cylinder" : RIFLE(gun) ? "receiver" : "slide"), LOWER = (gun) => (RIFLE(gun) ? "barrel" : "frame"), big = (s) => s[0].toUpperCase() + s.slice(1);
function quote(gun, b) {
  if (b) b = { ...b, grip: gripOn(gun, b) };
  const g = own(PRICES.guns, String(gun)), lines = [], missing = [], no = { ok: false, total: 0, fee: feeOn(0), lines, missing, groups: [], cannot: true };
  if (!g || !b || !METAL[b.slide] || !own(PLASTIC(gun) ? { black: 1 } : METAL, b.frame) || !METAL[b.accent]) return no;
  // wrong = the kinds of lines GDE cannot make like this. Such a gun has no total, but what the rest costs is still in groups (user, Dec 28)
  const wrong = new Set(), rows = [], cal = b.caliber ?? g.calibers[0]; if (!g.calibers.includes(cal)) return no; if (own(own(own(NOT_FOR, String(gun)), cal), b.grip)) wrong.add("grip");
  const parts = partsOf(gun, b), { base } = parts, p = own(g.slide, b.slide), text = (k) => String(b[k] || "").trim(), can = (metal, s) => s === "same" || s === metal || (golden(s) && metal === "steel");
  const engraved = ["slide", "frame", "accent"].some(parts.wears), plated = base === "plain" ? [] : Object.keys(GOLDS).filter((k) => ["slide", "frame"].some((w) => parts.ink[w] === k && b[w] !== k)); // the golds of the scrolls; gold scrolls on a gold part are the same metal
  if (!gripName(gun, b.grip)) wrong.add("grip"); if (["1911", "cmdr", ...NO_BLUE].includes(String(gun)) && b.accent === "blue" || b.accent === "rose") wrong.add("accent"); if (NO_BLUE.includes(String(gun))) for (const k of ["slide", "frame"]) if (b[k] === "blue") wrong.add(k); /* the back of the 1911 cannot be nitrate blue (user, Dec 28), no accents in rose gold (user, Dec 24) */ if (parts.cannot || (p && parts.scrolls.some((k) => !Object.hasOwn(p.scroll ?? {}, k))) || // the list says which scrolls a gun has
     !can(b.slide, parts.ink.slide) || !can(b.frame, parts.ink.frame)) for (const k of ["scroll", "partScroll", "partColor"]) wrong.add(k);
  const words = LETTERS.filter(text), metalWords = words.filter((k) => !POLYMER.includes(k)), goldOn = (k) => isText(b.letters) && b.slide !== b.letters && !POLYMER.includes(k) && !parts.under(k).every((m) => m === b.letters), inGold = TEXTS[b.letters]; // on a part in gold, gold letters are the same metal
  if (words.length && !["same", b.slide, ...Object.keys(TEXTS)].includes(b.letters)) words.forEach((k) => wrong.add(k));
  if (metalWords.length && isText(b.letters) && (!lettersGo(b.letters, b.slide) || metalWords.some((k) => parts.under(k).some((m) => m === "blue" && !lettersGo(b.letters, m)) || (b.slide === b.letters && !parts.under(k).includes(b.letters))))) words.forEach((k) => wrong.add(k)); // a color that is not offered on that metal; letters in the metal of the gun are only on that metal
  for (const k of [...words, ...(text("barrel") ? ["barrel"] : [])]) if (!parts.under(k).length) wrong.add(k); // this gun has no such place
  if (text("barrel") && (!["silver", ...Object.keys(GOLDS)].includes(b.ink) || (b.ink === "gold" && parts.under("barrel").includes("blue")) || (b.ink === "rose" && parts.under("barrel").some((m) => m !== "steel")))) wrong.add("barrel");
  const good = (price) => Number.isFinite(price) && price >= 0, add = (what, price, kind, short = what) => { if (good(price)) lines.push([what, price, kind]); else missing.push(what); if (short) rows.push([short, good(price) && !wrong.has(kind) ? price : null, kind]); }; // short = how it reads under the name of its category
  // a price for each part, but never more than the whole: other scrolls on many parts cost at most what the dearest of them costs on the whole gun, other colors at most partColorMost
  const each = (what, list, price, most, kind) => { if (list.length) add(`${what} on ${list.length} part${list.length > 1 ? "s" : ""}`, Number.isFinite(price) ? Math.min(price * list.length, Number.isFinite(most) ? most : Infinity) : undefined, kind); };
  const start = (q) => q?.baseFor?.[calKey(cal)] ?? q?.base, plain = start(p), least = Math.min(...Object.values(g.slide).map(start).filter(good)), gunHas = good(least); // a caliber can have a starting price of its own; null = the same as the others (user, Dec 28, until they say otherwise)
  add(`${g.name}${plain === p?.base ? "" : ` in ${cal}`}, ${METAL[b.slide]}${b.frame === "black" ? " slide" : ""}`, plain, "metal", ""); rows.push([g.name, gunHas ? least : null, "gun"], [`${METAL[b.slide]}${b.frame !== b.slide ? ` ${UPPER(gun)}` : ""}`, gunHas && good(plain) ? plain - least : null, "metal"]);
  if (b.frame !== b.slide && b.frame !== "black") add(`${METAL[b.frame]} ${LOWER(gun)}`, own(p?.frame, b.frame), "metal");
  if (base !== "plain") { const says = plated.length ? `, ${plated.map((k) => GOLDS[k]).join(" and ")}` : ""; add(`${PATTERN[base]}${says}`, plated.length ? Math.max(...plated.map((k) => own(p?.[`${k}Scroll`], base) ?? NaN)) : own(p?.scroll, base), "scroll", `${own(PATTERN, base) ?? "Scrolls"}${says}`); /* the slide in one gold and the frame in the other: the dearer price of the two */ } else if (!engraved) add("No scrolls", p?.scroll?.plain, "scroll");
  const others = parts.own.filter((o) => o.newScroll); each(base === "plain" ? "Scrolls" : "Another scroll", others, p?.partScroll, Math.max(...others.map((o) => own(p?.scroll, o.scroll) ?? NaN)), "partScroll");
  const colored = parts.own.filter((o) => o.newColor), tint = Object.keys(GOLDS).filter((k) => colored.some((o) => o.ink === k)).map((k) => GOLDS[k]).join(" and ") || "gold"; each(`${tint[0].toUpperCase()}${tint.slice(1)} scrolls`, colored, p?.partColor, p?.partColorMost, "partColor");
  if (b.deep === "yes" && engraved) add("Deep engraving", p?.deepEngraving, "deep"); // without scrolls there is nothing to cut deeper
  const mag = magOf(gun, { ...b, caliber: cal }); if (mag.cut) add("Engraved magazine", own(g.magazine, "engraved"), "magCut");
  if (b.own) add("Your own scrolls", undefined, "moreScrolls"); // masks and added scrolls of an older link (user, Dec 28): no price, so only a request. The page takes drawn lines out of older links (user, Dec 29: no drawing)
  add(`${METAL[b.accent]} accents`, own(p?.accent, b.accent), "accent", METAL[b.accent]); if (mag.gold) add("24K gold magazine", own(g.magazine, "gold"), "magGold");
  add(gripLine(gun, b.grip), own(p?.grip, b.grip) ?? own(g.grip, b.grip), "grip", gripName(gun, b.grip) ?? (RIFLE(gun) ? "Wood" : "Grips")); // grips that cost the same on every metal are in the price list once, at the gun
  for (const k of words) add(`Text, ${PLACE[k][0].toLowerCase()}${goldOn(k) ? `, ${inGold}` : ""}`, own(goldOn(k) ? p?.[`${b.letters}Text`] : p?.text, k), k, `${PLACE[k][0]}${goldOn(k) ? `, ${inGold}` : ""}`);
  if (text("barrel")) { const says = golden(b.ink) ? `, ${GOLDS[b.ink]}` : ""; add(`Initials on the barrel${says}`, own(p?.barrel, b.ink), "barrel", `Barrel${says}`); }
  if (!rows.some(([, , kind]) => IN[kind] === "Scrolls")) rows.push(["Only on the accents", 0, "scroll"]);
  if (wrong.size) return { ...no, lines: [], missing: [], groups: grouped(rows, gun) };
  const total = lines.reduce((s, l) => s + l[1], 0);
  return { ok: !missing.length && total > 0, start: Number.isFinite(plain) /* false: the gun itself has no price yet */, total, fee: feeOn(total), lines, missing, groups: grouped(rows, gun), cannot: false };
}

// ---- only on the shop's server from here on
const ID = /^ab-[a-z0-9]{6,24}$/, isBuild = (id) => ID.test(String(id));
const open = () => PRICES.confirmed === true || process.env.ARMORY_TEST === "1";
const from = (link) => { // the choices out of the link of the gun
  const q = new URLSearchParams(String(link || "").replace(/^[^#]*#/, "").slice(0, 3000)), b = { gun: q.get("gun") };
  for (const k of ["slide", "frame", "pattern", "scroll", "frameScroll", "accent", "carve", "mag", "grip", "font", "letters", "ink", "paint", "deep", "lines", "words", "rim", "own"]) b[k] = q.get(k) || undefined; b.caliber = q.get("cal") || own(PRICES.guns, b.gun || "")?.calibers[0];
  for (const k of Object.keys(PLACE)) b[k] = String(q.get(k === "left" ? "name" : k) || "").normalize("NFC").replace(/[\u0000-\u0009\u000b-\u001f]/g, "").replace(/[^\S\n]+/g, " ").replace(/ ?\n\s*/g, "\n").trim(); // a new line stays
  for (const k of LETTERS) b[`${k}Way`] = wayWords(q.get(`${k}Way`));
  for (const k of Object.keys(PLACE)) b[`${k}Moved`] = [["At", "sideways"], ["Up", "up or down"], ["Size", "size"]].map(([a, t]) => [t, Number(q.get(k + a))]).filter(([, n]) => n && Math.abs(n) <= 900).map(([t, n]) => `${t} ${Math.round(n)}${t === "size" ? "%" : ""}`).join(", ");
  return b;
};
// The original markings of the maker (section 3 = left side, 24 = right side): with the scrolls around them, under the scrolls, or gone for the customer's own text. The same words are in options.mjs of armory-website.
const MARKS = { 1911: [3], cmdr: [3], ppk: [3], eagle: [3, 24], glock: [3], python: [3, 24], g43x: [3], cobra: [3, 24], wasr: [24], krink: [1, 24] }, MARKED = { bare: "Stay as they are, no scrolls over them", keep: "Keep, with the scrolls around them", cover: "Covered with scrolls", text: "Replaced by your own text" };
const markings = (b) => { const { base, over } = scrollOf(b.pattern, b.gun), all = MARKS[b.gun].map((n) => { const k = over.find((o) => o[0] === n)?.[1] ?? base; return [n === 24 ? "Right" : "Left", MARKED[b.gun !== "krink" && b[n === 24 ? "right" : "left"] ? "text" : k === "plain" ? "bare" : k.endsWith("+") ? "keep" : "cover"]]; }); return all.every(([, t]) => t === all[0][1]) ? all[0][1] : all.map(([s, t]) => `${s} side: ${t[0].toLowerCase()}${t.slice(1)}`).join(". "); };
// sent = { link, caliber, total } -> { gun, price, name, finish, personal } or { status, error }. personal has the shape of _personalize.js, so the app and the emails show it
function checkBuild(sent, home) {
  const again = { status: 400, error: "Your gun could not be read. Please open it again and try once more, or call us at 1-786-473-9020." };
  if (!open()) return { status: 409, error: "This gun cannot be bought online yet. Please send us a request, or call us at 1-786-473-9020." };
  if (!sent || typeof sent !== "object") return again;
  // masks, added scrolls and drawings of older links have no price, nor has a link from when guns could be painted by hand (painted=yes; no Paint since Dec 29): a request. Looked for in the whole link, because from() reads only its first 3000 letters; what is longer than that cannot be read whole, so it is not sold either
  const whole = String(sent.link || "").replace(/^[^#]*#/, ""); if (whole.length > 3000 || ["own", "painted"].some((k) => new URLSearchParams(whole).getAll(k).some(Boolean))) return { status: 409, error: "This gun has no fixed price. Please send us a request and we tell you what it costs." };
  const b = from(sent.link), g = own(PRICES.guns, b.gun || ""); if (b.gun === "glock") return { status: 409, error: "We do not offer the Glock 19 any more. The Glock 43X is on GDE Design, or call us at 1-786-473-9020." }; if (!g) return again; b.grip = gripOn(b.gun, b);
  if (!g.calibers.includes(sent.caliber) || sent.caliber !== b.caliber /* the lettering on the gun and the order say the same */ || Object.keys(PLACE).some((k) => [...b[k]].length > mostOf(b.gun, k))) return again;
  const words = Object.keys(PLACE).filter((k) => b[k]); if (words.length && !own(FONT, b.font)) return again;
  const q = quote(b.gun, b); if (!q.ok) return { status: 409, error: "This gun has no fixed price. Please send us a request and we tell you what it costs." };
  if (Number(sent.total) !== q.total) return { status: 409, error: `The price of this gun is now $${q.total.toLocaleString("en-US")}. Please reload the page and look at it again.` };
  const parts = partsOf(b.gun, b), { base } = parts, split = b.slide !== b.frame, color = (s) => (golden(s) ? METAL[s] : "Same metal"), scrolls = Object.keys(GOLDS).filter((k) => [parts.ink.slide, parts.ink.frame].includes(k)).map((k) => GOLDS[k]).join(" and "), on = base !== "plain";
  // the parts that are not like the rest of the gun, those with the same choice on one line
  const bareFrame = on && !parts.wears("frame"), rows = new Map(); for (const o of parts.own) if (o.says && !(bareFrame && o.where === "frame" && o.says === "No scrolls")) rows.set(o.says, [...(rows.get(o.says) || []), o.name]);
  const several = [...rows.values()].flat().length, engraved = ["slide", "frame", "accent"].some(parts.wears), cut = engraved && b.deep === "yes"; // without scrolls the depth means nothing
  const link = String(sent.link).replace(/^[^#]*#/, "").slice(0, 3000), finish = `${split ? `${METAL[b.slide]} ${UPPER(b.gun)}, ${FRAME[b.frame]} ${LOWER(b.gun)}` : METAL[b.slide]}, ${PATTERN[base]}`;
  return { gun: `armory-${b.gun}`, price: q.total, name: `Custom ${g.name}`, platform: g.name, finish,
    personal: { kind: "build", text: "Built on GDE Design", details: [finish, on && scrolls ? `${scrolls} scrolls` : "", bareFrame ? `no scrolls on the ${LOWER(b.gun)}` : "", cut ? "deep engraving" : "", several ? `own choices on ${several} part${several > 1 ? "s" : ""}` : "", `${METAL[b.accent]} accents`, magOf(b.gun, b).gold ? "24K gold magazine" : "", magOf(b.gun, b).cut ? "engraved magazine" : "", gripLine(b.gun, b.grip), sent.caliber, ...words.map((k) => `“${oneLine(b[k])}” (${PLACE[k][0].toLowerCase()})`)].filter(Boolean).join(", "),
      spec: [["Gun", g.name], ["Caliber", sent.caliber], [big(UPPER(b.gun)), METAL[b.slide]], [big(LOWER(b.gun)), FRAME[b.frame]], ["Scroll", PATTERN[base]], ...(on ? [[`Scrolls, ${UPPER(b.gun)}`, color(b.scroll)], [`Scrolls, ${LOWER(b.gun)}`, bareFrame ? (b.frame === "black" ? "None, plain polymer" : "None, plain metal") : b.frame === "black" ? "Cut into the black polymer" : color(split ? b.frameScroll : b.scroll)]] : []), ...(MARKS[b.gun] ? [["Original markings", markings(b)]] : []), ...[...rows].map(([t, names]) => [t, names.join("; ")]), ...(cut ? [["Depth of the engraving", "Deep engraving"]] : []), ...(words.length && b.words === "under" ? [["Where the text meets the scrolls", "Text behind the scrolls"]] : []), ["Accents", METAL[b.accent]], ...(magOf(b.gun, b).has ? [["Magazine", magSay(b.gun, b)]] : []), ...(["1911", "cmdr"].includes(b.gun) ? [["Back of the gun", "Plain, with raised dots at the bottom"]] : []), [RIFLE(b.gun) ? "Wood" : PLASTIC(b.gun) ? "Grip" : "Grips", gripName(b.gun, b.grip)], ...require("./_armorygrips").spec(b.gun, b.grip, b.caliber),
        ...words.map((k) => [`Text, ${PLACE[k][0].toLowerCase()}`, oneLine(b[k]) + (b[`${k}Way`] ? ` (shape: ${b[`${k}Way`]})` : "") + (b[`${k}Moved`] ? ` (moved: ${b[`${k}Moved`]})` : "")]), ...(words.length ? [["Font", FONT[b.font]], ["Outline of the letters", outlineOf(b.rim)]] : []), ...(words.some((k) => k !== "barrel" && !POLYMER.includes(k)) ? [["Letters", (b.letters === "steel" && b.slide !== "steel" ? METAL.steel : color(b.letters)) + (golden(b.letters) && words.some((k) => k !== "barrel" && !POLYMER.includes(k) && /\b(frame|oval)$/i.test(b[`${k}Way`] ?? "")) ? ", and the background inside the frame too" : "")]] : []), ...(words.some((k) => POLYMER.includes(k)) ? [["Letters on the frame", "Cut into the black polymer"]] : []), ...(b.barrel ? [["Barrel letters", golden(b.ink) ? METAL[b.ink] : "Silver"]] : []), ...(home ? [["Open it in 3D", `${home}/#${link}`]] : [])],
      gunPrice: q.lines[0][1], addOns: q.lines.slice(1).filter((l) => l[1] > 0).map(([label, price]) => ({ label, price })) } };
}
// The buyer of a gun built in the Armory: the page asks for all of this, so an order without it did not come from the page. -> an error, or null
const NEEDED = { firstName: "first name", lastName: "last name", email: "email", phone: "phone", dob: "date of birth", address: "address", city: "city", state: "state", zip: "ZIP code", fflBusiness: "FFL dealer", fflPhone: "FFL dealer's phone", fflAddress: "FFL dealer's address", fflCity: "FFL dealer's city", fflState: "FFL dealer's state", fflZip: "FFL dealer's ZIP code" };
function checkBuyer(customer, now = Date.now()) {
  const c = customer && typeof customer === "object" ? customer : {}, say = (k) => String(c[k] ?? "").trim(), missing = Object.keys(NEEDED).find((k) => !say(k)); if (missing) return `Please fill in: ${NEEDED[missing]}.`;
  if (!["phone", "fflPhone"].every((k) => /^1?[2-9]\d{9}$/.test(say(k).replace(/\D/g, "")))) return "Please enter a US phone number with its area code.";
  const day = new Date(now - 4 * 36e5).toISOString().slice(0, 10), last = `${Number(day.slice(0, 4)) - 21}${day.slice(4)}`; // the date on the US east coast
  if (!/^\d{4}-\d\d-\d\d$/.test(say("dob")) || !(Date.parse(say("dob")) >= Date.parse("1900-01-01")) || say("dob") > last) return "You must be at least 21 years old to buy a gun.";
  return c.termsAccepted ? null : "Please accept the terms.";
}
module.exports = { NOT_FOR, checkBuyer, quote, feeOn, PART, NAMES: { METAL, PATTERN, GRIP, GRIPS, PLACE }, CARD_FEE, confirmed: PRICES.confirmed === true, calibers: (gun) => own(PRICES.guns, String(gun))?.calibers ?? [], isBuild, checkBuild };
