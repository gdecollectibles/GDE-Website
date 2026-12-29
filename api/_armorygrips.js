// The grips GDE buys when somebody orders a gun of the GDE Armory (user, Dec 27). Only on the shop's server and only for GDE: the order in the app and the request say what to buy; the customer never sees it.
// _armorygrips.json is written by apply.mjs out of src/grips/products.json of armory-website.
const LIST = require("./_armorygrips.json"), own = (o, k) => (o && typeof k === "string" && Object.hasOwn(o, k) ? o[k] : undefined);
const toBuy = (gun, k, cal) => { const all = own(own(LIST, String(gun)), k), p = own(all?.calibers, cal) ? { ...all, ...all.calibers[cal] } : all; /* another caliber can need another version of the same grips */ return p?.url ? `${p.maker}${p.part ? `, part ${p.part}` : ", no part number"}${p.shop !== p.maker ? `, from ${p.shop}` : ""}: ${p.url}${p.fit ? ` (${p.fit})` : ""}` : ""; };
module.exports = {
  spec: (gun, k, cal) => { const t = toBuy(gun, k, cal); return t ? [["Grips to buy", t]] : []; },
  // a request of the Armory is a text with the link of the gun in it
  inRequest: (message) => { const q = new URLSearchParams(/#(gun=\S+)/.exec(String(message))?.[1] ?? ""), t = toBuy(q.get("gun") ?? "", q.get("grip") ?? "", q.get("cal") ?? ""); return t ? `${message}\n\nFor GDE only. Grips to buy: ${t}` : message; },
};
