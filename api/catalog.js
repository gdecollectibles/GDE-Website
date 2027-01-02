// Live prices and stock for the listing pages, as the GDE inventory app last sent them.
// Public: only listing names, prices and sold-out flags, never serials or counts. Empty when the store isn't set up,
// and the pages then keep the prices built into them.
// It also carries the card processing fee (_cardfee.js) and the tax (_armorybuild.js), so the cart and checkout can show it before the payment.
const { getCatalog } = require("./_store");
const { PERCENT, NAME } = require("./_cardfee");
const { taxOn, TAX_STATES } = require("./_armorybuild");
const cardFee = { percent: PERCENT, name: NAME };
const tax = { percent: taxOn(0).percent, name: taxOn(0).name, states: TAX_STATES }; // states: null = every order, else only when the FFL dealer is there

module.exports = async function handler(request, response) {
  if (request.method !== "GET") return response.status(405).json({ error: "Use GET." });
  try {
    const catalog = await getCatalog();
    const listings = {};
    for (const [key, l] of Object.entries(catalog?.listings || {})) {
      listings[key] = { price: Number.isFinite(l.price) ? l.price : null, soldOut: !!l.soldOut };
    }
    response.setHeader("Cache-Control", "public, s-maxage=15, stale-while-revalidate=60");
    return response.status(200).json({ updated: catalog?.updated || null, listings, cardFee, tax });
  } catch (error) {
    console.error(error);
    response.setHeader("Cache-Control", "no-store");
    return response.status(200).json({ updated: null, listings: {}, cardFee, tax });
  }
};
