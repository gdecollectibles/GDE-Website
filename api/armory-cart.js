// The cart of GDE Design (gdedesign.com) comes over to this shop's checkout (user, Jan 1, 2027: "make the order get sent to
// gdecollectibles.com and they check and pay there").
//   POST { guns: [{ id, link, caliber, total, pictures }] }   only from GDE Design -> { id }; its page then opens /checkout?design=<id>
//   GET  ?id=<id>                                             from script.js here -> { home, guns } with names, prices and pictures
// The price is worked out here (_armorybuild.js), and once more when the buyer pays (create-authorize-payment.js).
// Kept for a day under a random id; what the buyer engraves is the only personal thing in it.
const crypto = require("node:crypto");
const store = require("./_store");
const armory = require("./_armory");
const { isBuild, checkBuild } = require("./_armorybuild");
const { MOST_PER_ORDER } = require("./_personalize");

const KEEP_SECONDS = 86400, PER_HOUR = 40, MAX_PICTURE = 540 * 1024; // letters of base64, 400 KB of picture
const KEY = (id) => `gde:armory-cart:${id}`;

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 4400000) { reject(new Error("Request body is too large.")); request.destroy(); }
    });
    request.on("end", () => { try { resolve(body ? JSON.parse(body) : {}); } catch { reject(new Error("Invalid JSON request.")); } });
    request.on("error", reject);
  });
}

const isPicture = (data) => typeof data === "string" && data.length > 1000 && data.length <= MAX_PICTURE && /^\/9j\/[A-Za-z0-9+/]+=*$/.test(data);

async function take(request, response) {
  if (!armory.home(request)) return response.status(403).json({ error: "Only for GDE Design." });
  const body = request.body && typeof request.body === "object" ? request.body : await readBody(request);
  const guns = Array.isArray(body.guns) ? body.guns : [];
  if (!guns.length || guns.length > MOST_PER_ORDER || new Set(guns.map((g) => g?.id)).size !== guns.length || !guns.every((g) => isBuild(g?.id))) {
    return response.status(400).json({ error: `Please order 1 to ${MOST_PER_ORDER} guns at a time, or call us at 1-786-473-9020.` });
  }
  for (const g of guns) {
    const built = checkBuild(g, "");
    if (built.error) return response.status(built.status).json({ error: built.error });
  }
  const ip = String(request.headers["x-forwarded-for"] || "").split(",")[0].trim() || request.socket?.remoteAddress || "unknown";
  const rl = `gde:rl:armory-cart:${crypto.createHash("sha256").update(ip).digest("hex").slice(0, 32)}`;
  const [, used] = await store.pipeline([["SET", rl, 0, "EX", 3600, "NX"], ["INCR", rl]]);
  if (used > PER_HOUR) return response.status(429).json({ error: "Too many tries. Please wait an hour, or call us at 1-786-473-9020." });

  const id = crypto.randomBytes(16).toString("hex");
  const pictures = guns.map((g) => (Array.isArray(g.pictures) ? g.pictures : []).slice(0, 2).filter(isPicture));
  // one command per picture, so none is too large for the store
  await Promise.all([
    store.cmd("SET", KEY(id), JSON.stringify(guns.map((g, i) => ({ id: g.id, link: String(g.link), caliber: g.caliber, total: g.total, pictures: pictures[i].length }))), "EX", KEEP_SECONDS),
    ...pictures.flatMap((list, i) => list.map((data, n) => store.cmd("SET", `${KEY(id)}:${i}:${n}`, data, "EX", KEEP_SECONDS)))
  ]);
  return response.status(200).json({ id });
}

async function give(request, response) {
  const id = String(request.query?.id ?? new URL(request.url, "http://x").searchParams.get("id") ?? "");
  const kept = /^[a-f0-9]{32}$/.test(id) ? JSON.parse((await store.cmd("GET", KEY(id))) || "null") : null;
  if (!kept) return response.status(404).json({ error: "Your cart from GDE Design was not found. Please go back to gdedesign.com and press Checkout again." });
  const guns = [];
  for (const [i, g] of kept.entries()) {
    const built = checkBuild(g, "");
    if (built.error) return response.status(built.status).json({ error: built.error });
    const pictures = await Promise.all(Array.from({ length: g.pictures }, (_, n) => store.cmd("GET", `${KEY(id)}:${i}:${n}`)));
    guns.push({ id: g.id, link: g.link.replace(/^[^#]*#/, ""), caliber: g.caliber, total: g.total, name: built.name, platform: built.platform, finish: built.finish,
      details: built.personal.details, gunPrice: built.personal.gunPrice, addOns: built.personal.addOns, pictures: pictures.filter(Boolean) });
  }
  return response.status(200).json({ home: armory.SITE, guns });
}

module.exports = async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (armory(request, response)) return;
  try {
    if (!store.configured()) return response.status(503).json({ error: "The checkout is not available right now. Please call us at 1-786-473-9020." });
    if (request.method === "POST") return await take(request, response);
    if (request.method === "GET") return await give(request, response);
    return response.status(405).json({ error: "Use POST or GET." });
  } catch (error) {
    console.error(error);
    return response.status(500).json({ error: "The checkout could not be opened. Please try again, or call us at 1-786-473-9020." });
  }
};
