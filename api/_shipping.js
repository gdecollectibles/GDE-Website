// Shipping (user, Dec 2, 2026). Each gun is made after it's ordered and usually ships in 2 to 4 weeks. When it ships, the
// owner types the carrier and tracking number in the inventory app (Website > order > Shipping) and presses Mark shipped;
// the app calls /api/admin?action=order-ship, which saves it on the order and sends the buyer the "Your gun has shipped"
// email from orders@ (_mail.js shippedEmail), once per order. Ticking Done in the app calls order-delivered.
// On the order (gde:order:<invoice>):
//   shipment      { carrier: ups|fedex|usps, carrierName, tracking, url, shippedAt, emailSentAt?, emailError? }
//   deliveredAt   when the owner ticked Done (the buyer's account then reads "Delivered to your dealer")
// The buyer's account page shows: Paid: we're making your gun → Shipped (with the tracking link) → Delivered to your dealer.
const store = require("./_store");
const mail = require("./_mail");

const CARRIERS = {
  ups: { name: "UPS", url: (t) => `https://www.ups.com/track?tracknum=${encodeURIComponent(t)}` },
  fedex: { name: "FedEx", url: (t) => `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(t)}` },
  usps: { name: "USPS", url: (t) => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(t)}` }
};

const fail = (status, message) => Object.assign(new Error(message), { status });

// { carrier, tracking } as typed → the saved form, or an error the app can show.
function cleanShipment(body) {
  const carrier = String(body?.carrier || "").trim().toLowerCase();
  if (!CARRIERS[carrier]) throw fail(400, "Pick the carrier: UPS, FedEx or USPS.");
  const tracking = String(body?.tracking || "").replace(/[\s-]+/g, "").toUpperCase();
  if (!/^[A-Z0-9]{8,40}$/.test(tracking)) throw fail(400, "That tracking number doesn't look right (letters and numbers, 8 to 40 of them).");
  return { carrier, carrierName: CARRIERS[carrier].name, tracking, url: CARRIERS[carrier].url(tracking) };
}

async function getOrder(invoice) {
  invoice = String(invoice || "").trim().toUpperCase();
  if (!/^GDE-\d{6,16}$/.test(invoice)) throw fail(400, "That is not an order number.");
  const order = JSON.parse((await store.cmd("GET", `gde:order:${invoice}`)) || "null");
  if (!order) throw fail(404, "That order isn't on the website.");
  return order;
}

const save = (order) => store.cmd("SET", `gde:order:${order.invoice}`, JSON.stringify(order));

// Saves the carrier and tracking number and, the first time, emails the buyer. Fixing a typo later updates the account
// page but sends nothing (the email goes out once); returns { order, emailed, alreadyEmailed }.
async function shipOrder(invoice, body) {
  const ship = cleanShipment(body);
  const order = await getOrder(invoice);
  if (order.status !== "paid") throw fail(409, "Only paid orders can be marked shipped.");
  const before = order.shipment || {};
  order.shipment = { ...ship, shippedAt: before.shippedAt || new Date().toISOString(),
    ...(before.emailSentAt ? { emailSentAt: before.emailSentAt } : {}) };
  if (before.emailSentAt) {
    await save(order);
    return { order, emailed: false, alreadyEmailed: before.emailSentAt };
  }
  const to = String(order.form?.email || "").trim();
  if (!to) { await save(order); return { order, emailed: false, error: "This order has no email to send to." }; }
  // Two presses at once still send one email.
  const lock = `gde:order-ship:${order.invoice}`;
  if ((await store.cmd("SET", lock, new Date().toISOString(), "NX", "EX", 600)) !== "OK") {
    await save(order);
    return { order, emailed: false, error: "The shipped email is already being sent. Check again in a minute." };
  }
  try {
    await mail.sendShippedEmail(to, order);
    order.shipment.emailSentAt = new Date().toISOString();
    await save(order);
    return { order, emailed: true };
  } catch (error) {
    order.shipment.emailError = String(error.message || error).slice(0, 300);
    await save(order);
    await store.cmd("DEL", lock).catch(() => {});
    return { order, emailed: false, error: order.shipment.emailError };
  }
}

async function setDelivered(invoice, delivered) {
  const order = await getOrder(invoice);
  if (delivered) order.deliveredAt = order.deliveredAt || new Date().toISOString();
  else delete order.deliveredAt;
  await save(order);
  return { order };
}

// What the buyer's account page says about an order's progress.
function progressOf(order) {
  if (order.status !== "paid") return null;
  const s = order.shipment;
  const shipment = s ? { carrierName: s.carrierName, tracking: s.tracking, url: s.url, shippedAt: s.shippedAt } : null;
  if (order.deliveredAt) return { stage: "delivered", statusText: "Delivered to your dealer", shipment, deliveredAt: order.deliveredAt };
  if (s) return { stage: "shipped", statusText: "Shipped", shipment };
  return { stage: "making", statusText: "Paid: we're making your gun", shipment: null };
}

module.exports = { CARRIERS, cleanShipment, shipOrder, setDelivered, progressOf };
