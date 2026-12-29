// The card processing fee added to every online order (user, Dec 27, 2026: "add credit card fees 3% to both checkouts":
// this shop and the GDE Armory website, which pays through this same API). PERCENT is the only place the rate is set;
// the pages get it from api/catalog.js. The words in terms.html (Payment) and armory-website say 3% too: change them along.
// It is taken on what is really charged for the guns, after any discount, and kept on the order apart from the gun prices:
//   order.amount   = everything charged to the card, fee included (what Authorize.net's payment is checked against)
//   order.cardFee  = { percent, name, amount }      orders from before the fee have none
const PERCENT = 3;
const NAME = `Card processing fee (${PERCENT}%)`;

function cardFee(charged) {
  return { percent: PERCENT, name: NAME, amount: Math.round(Math.round(charged * 100) * PERCENT / 100) / 100 };
}

module.exports = { PERCENT, NAME, cardFee };
