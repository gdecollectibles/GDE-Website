// The GDE inventory app's private door into the website. Every call needs the key both sides share
// (GDE_ADMIN_KEY here in Vercel, GDE_SITE_KEY in the app's secrets). Nothing here is linked from the site.
//   GET  /api/admin?action=ping      is everything set up?
//   POST /api/admin?action=catalog   the app sends prices and sold-out flags: { listings: { <listing>: { price, soldOut } } }
//   GET  /api/admin?action=orders    every saved checkout; recent unpaid or paid ones are first checked against Authorize.net
//   POST /api/admin?action=demo-order  { email, listing? }: a paid TEST order on that account, to try shipping (Dec 2)
//   POST /api/admin?action=delete-order  { invoice }: removes one saved order (test orders); the payment itself is untouched
//   POST /api/admin?action=order-ship  { invoice, carrier: ups|fedex|usps, tracking }: saves the shipment and emails the buyer
//        "Your gun has shipped" once (_shipping.js); later calls only correct the tracking. { order, emailed, alreadyEmailed?, error? }
//   POST /api/admin?action=order-delivered  { invoice, delivered }: the app's Done box; the account then says "Delivered to your dealer"
//   GET  /api/admin?action=subscribers&since=<ms>  email-list sign-ups and leavers changed since then (api/account.js saves them)
//   GET  /api/admin?action=messages     Contact page messages and "make it unique" requests (api/contact.js and
//                                       api/custom-request.js save them; kind "custom" for the second), newest first
//   GET  /api/admin?action=message-file&id=<id>&n=<n>  one reference picture of a custom request: { name, type, size, data (base64) }
//   POST /api/admin?action=delete-message  { id }: removes one message and its pictures (deleted in the app)
//   GET  /api/admin?action=blocked     messages the spam guard caught (_formguard.js keep), newest first, + counts by reason
//   POST /api/admin?action=delete-blocked  { id }: removes one of them (deleted from the app's Spam list)
//   GET  /api/admin?action=cart-adds   guns added to carts (api/account.js?action=cart), newest first, the last 1000
// Collector credit (guns bought outside the website, see _credits.js):
//   GET  /api/admin?action=credit-requests          every request (without file contents) and every account's credited guns
//   GET  /api/admin?action=credit-file&id=<id>&n=<n> one proof file: { name, type, size, data (base64) }
//   POST /api/admin?action=credit-decide  { id, decision: approved|declined, guns, note }
//   POST /api/admin?action=credit-add     { email, guns, note }: guns added by hand (bought in person, checked by GDE)
//   POST /api/admin?action=credit-remove  { email, entry }: takes one credit back (its request, if any, goes back to pending)
// Customer emails (user, Nov 15; the app's CRM tab writes them, the Resend key stays here):
//   POST /api/admin?action=send-email  { subject, body, buttonText?, buttonLink?, address, test?,
//                                        recipients: [{ email, firstName }] (100 at most per call) }
//        template: "sale-end" (+ guns: [listing keys]) sends the Black Friday email with the live countdown instead (Nov 20).
//        Each gets their own unsubscribe link (footer + one-click List-Unsubscribe header). Anyone whose record here
//        says unsubscribed or declined is skipped (unless test). Answers { sent: [email], skipped: [{ email, why }], failed: [...] }.
// Welcome email for people who signed up before it existed (user, Nov 17: "send the email to everyone that signed up",
// accounts + email list; _mail.js welcomeEmail):
//   GET  /api/admin?action=welcome-existing   who would get it and who is skipped, nothing is sent
//   POST /api/admin?action=welcome-existing  { address, exclude?: [email], resend?: [email] }: sends it from account@
//        (resend: also these, even if they already got it; still never to anyone unsubscribed) (100 per Resend
//        batch) and marks each person welcomedAt, so nobody gets it twice (new sign-ups are marked by account.js).
//        Accounts get the account version (existing); people only on the list get the list version, which is a
//        marketing email: it needs GDE's mailing address and carries an Unsubscribe link + one-click header.
//        Skipped: already welcomed, unsubscribed, or no account and not on the list.
// Friends and family codes (_ffcode.js):
//   POST /api/admin?action=ffcode-reset   { email }: clears a Legacy Club member's code so they can make a new one
// GDE's own discount codes (_promo.js, user Nov 17):
//   GET  /api/admin?action=promo-list     every code with its uses, paid orders, sales and what buyers saved
//   POST /api/admin?action=promo-create   { code, kind: percent|amount, value, startsAt?, endsAt? (ISO times), maxUses?, note? }
//   POST /api/admin?action=promo-set      { code, active?, startsAt?, endsAt? }: turns a code off or on, changes its times
//   POST /api/admin?action=promo-delete   { code }: deletes it (Nov 20); a code orders used keeps a stub so its name stays taken
// Welcome offer (_welcome.js, user Nov 17: "$100 off your first purchase that lasts 30 days" for every new sign-up):
//   GET  /api/admin?action=welcome-get    the settings, totals and the latest 100 welcome codes
//   POST /api/admin?action=welcome-set    { active?, amount?, days?, address? }
//   POST /api/admin?action=welcome-cancel-all  every unused welcome code stops working (kept, marked cancelled; Nov 18)
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const store = require("./_store");
const credits = require("./_credits");
const { collectorStatus } = require("./_collector");
const ffcode = require("./_ffcode");
const promo = require("./_promo");
const welcomeOffer = require("./_welcome");
const mail = require("./_mail");
const subscribers = require("./_subscribers");
const { authorizeSetup, authorizeCall, PAID, paymentOf } = require("./_authorize");
const { confirmOrder } = require("./_orderconfirm");
const shipping = require("./_shipping");

const RECHECK_DAYS = 8;            // how far back payments are looked up
const UNPAID_AFTER_MS = 60 * 60 * 1000; // Authorize.net's payment page expires long before this

// Everyone on the site's people list, split into who gets the welcome email now and who is skipped (and why).
// `resend`: emails to send again even though they already got it (user, Nov 17: their own Gmail as well).
async function welcomeList(resend = new Set()) {
  const emails = (await store.cmd("ZRANGE", "gde:subscribers", 0, -1)) || [];
  const records = emails.length ? await store.pipeline(emails.map((e) => ["GET", `gde:subscriber:${e}`])) : [];
  const send = [], skipped = [];
  emails.forEach((email, i) => {
    let s = null;
    try { s = records[i] ? JSON.parse(records[i]) : null; } catch {}
    if (!s) return;
    const who = { email, firstName: s.firstName || "", account: !!s.account, status: s.status || "none" };
    if (s.welcomedAt && !resend.has(email)) skipped.push({ ...who, why: "already got the welcome email" });
    else if (s.status === "unsubscribed") skipped.push({ ...who, why: "unsubscribed" });
    else if (!s.account && s.status !== "subscribed") skipped.push({ ...who, why: "no account and not on the email list" });
    else send.push(who);
  });
  return { send, skipped };
}

function keyMatches(given) {
  const want = process.env.GDE_ADMIN_KEY || "";
  const a = Buffer.from(String(given || "")), b = Buffer.from(want);
  return want.length >= 24 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", chunk => {
      body += chunk;
      if (body.length > 200000) { reject(new Error("Request body is too large.")); request.destroy(); }
    });
    request.on("end", () => { try { resolve(body ? JSON.parse(body) : {}); } catch { reject(new Error("Invalid JSON request.")); } });
    request.on("error", reject);
  });
}

// Every card transaction in the last RECHECK_DAYS days: not yet settled, and settled in each daily batch.
async function recentTransactions(setup) {
  const list = [];
  const paging = { limit: "1000", offset: "1" };
  const unsettled = await authorizeCall(setup, "getUnsettledTransactionListRequest",
    { sorting: { orderBy: "submitTimeUTC", orderDescending: "true" }, paging });
  list.push(...(unsettled.transactions || []));
  const from = new Date(Date.now() - RECHECK_DAYS * 86400000).toISOString().slice(0, 19) + "Z";
  const to = new Date().toISOString().slice(0, 19) + "Z";
  const batches = await authorizeCall(setup, "getSettledBatchListRequest",
    { includeStatistics: "false", firstSettlementDate: from, lastSettlementDate: to });
  for (const batch of batches.batchList || []) {
    const settled = await authorizeCall(setup, "getTransactionListRequest",
      { batchId: batch.batchId, sorting: { orderBy: "submitTimeUTC", orderDescending: "true" }, paging });
    list.push(...(settled.transactions || []));
  }
  return list;
}

const DECLINED = new Set(["declined", "generalError", "failedReview", "settlementError", "expired"]);
const REFUNDED = new Set(["refundSettledSuccessfully", "refundPendingSettlement"]);
const VOIDED = new Set(["voided", "communicationError"]);

// Works out each recent order's status from its transactions, matched on the invoice number.
async function refreshPayments(orders) {
  const setup = authorizeSetup();
  if (!setup.ready) return { checked: 0, note: "Authorize.net keys are not set in Vercel." };
  const cutoff = Date.now() - RECHECK_DAYS * 86400000;
  const recent = orders.filter(o => ["awaiting_payment", "not_paid", "paid", "declined"].includes(o.status)
    && Date.parse(o.createdAt) > cutoff && (o.environment || "sandbox") === setup.environment);
  if (!recent.length) return { checked: 0 };
  const byInvoice = new Map();
  for (const t of await recentTransactions(setup)) {
    if (!t.invoiceNumber) continue;
    if (!byInvoice.has(t.invoiceNumber)) byInvoice.set(t.invoiceNumber, []);
    byInvoice.get(t.invoiceNumber).push(t);
  }
  const changed = [];
  for (const order of recent) {
    const ts = byInvoice.get(order.invoice) || [];
    const paid = ts.find(t => PAID.has(t.transactionStatus));
    let next = order.status, payment = order.payment || null;
    if (ts.some(t => REFUNDED.has(t.transactionStatus))) { next = "refunded"; payment = paymentOf(paid || ts[0]); }
    else if (paid) { next = "paid"; payment = paymentOf(paid); }
    else if (ts.some(t => VOIDED.has(t.transactionStatus))) { next = "voided"; payment = paymentOf(ts[0]); }
    else if (ts.some(t => DECLINED.has(t.transactionStatus))) { next = "declined"; payment = paymentOf(ts[0]); }
    else if (Date.now() - Date.parse(order.createdAt) > UNPAID_AFTER_MS) next = "not_paid";
    if (next !== order.status || JSON.stringify(payment) !== JSON.stringify(order.payment || null)) {
      Object.assign(order, { status: next, payment, checkedAt: new Date().toISOString() });
      changed.push(order);
    }
  }
  if (changed.length) await store.pipeline(changed.map(o => ["SET", `gde:order:${o.invoice}`, JSON.stringify(o)]));
  // The buyer's order confirmation email (_orderconfirm.js, Nov 19), once per paid order. Usually the checkout page
  // already sent it the moment they paid (order-confirm.js); this catches the rest.
  let confirmed = 0;
  for (const order of recent) {
    if (order.status !== "paid") continue;
    try { if (await confirmOrder(order)) confirmed++; } catch (error) { console.error("Order confirmation", order.invoice, error.message); }
  }
  return { checked: recent.length, changed: changed.length, confirmed };
}

function cleanCatalog(body) {
  const known = JSON.parse(fs.readFileSync(path.join(process.cwd(), "codex-inventory.json"), "utf8")).products;
  const listings = {};
  for (const [key, l] of Object.entries(body?.listings || {})) {
    if (!known[key]) continue;
    const price = l?.price == null || l.price === "" ? null : Math.round(Number(l.price) * 100) / 100;
    if (price != null && !(Number.isFinite(price) && price > 0 && price < 1000000)) throw new Error(`Price for ${key} is not a number.`);
    listings[key] = { price, soldOut: !!l?.soldOut };
  }
  return { updated: new Date().toISOString(), listings };
}

module.exports = async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (!process.env.GDE_ADMIN_KEY) return response.status(503).json({ error: "GDE_ADMIN_KEY is not set in Vercel." });
  const given = String(request.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!keyMatches(given)) return response.status(401).json({ error: "Wrong key." });
  const action = new URL(request.url, "http://x").searchParams.get("action");
  try {
    if (action === "ping" && request.method === "GET") {
      const setup = authorizeSetup();
      return response.status(200).json({ ok: true, store: store.configured(), authorize: setup.ready, environment: setup.environment });
    }
    if (!store.configured()) return response.status(503).json({ error: "The order store is not set up in Vercel yet." });
    if (action === "catalog" && request.method === "POST") {
      const catalog = cleanCatalog(await readBody(request));
      await store.cmd("SET", "gde:catalog", JSON.stringify(catalog));
      return response.status(200).json({ ok: true, listings: Object.keys(catalog.listings).length, updated: catalog.updated });
    }
    if (action === "orders" && request.method === "GET") {
      const orders = await store.listOrders();
      let payments;
      try { payments = await refreshPayments(orders); } catch (error) { payments = { error: error.message }; }
      return response.status(200).json({ orders, payments, environment: authorizeSetup().environment });
    }
    if (action === "order-ship" && request.method === "POST") {
      const body = await readBody(request);
      try {
        return response.status(200).json({ ok: true, ...(await shipping.shipOrder(body.invoice, body)) });
      } catch (error) {
        if (error.status) return response.status(error.status).json({ error: error.message });
        throw error;
      }
    }
    if (action === "order-delivered" && request.method === "POST") {
      const body = await readBody(request);
      try {
        return response.status(200).json({ ok: true, ...(await shipping.setDelivered(body.invoice, body.delivered !== false)) });
      } catch (error) {
        if (error.status) return response.status(error.status).json({ error: error.message });
        throw error;
      }
    }
    if (action === "subscribers" && request.method === "GET") {
      // Everyone on the email list (or who left it) changed at or after ?since= (ms), oldest change first.
      const since = Math.max(0, Number(new URL(request.url, "http://x").searchParams.get("since")) || 0);
      const now = Date.now();
      const emails = await store.cmd("ZRANGEBYSCORE", "gde:subscribers", since, "+inf");
      const values = emails.length ? await store.cmd("MGET", ...emails.map((e) => `gde:subscriber:${e}`)) : [];
      const subscribers = values.map((v) => { try { return JSON.parse(v); } catch { return null; } }).filter(Boolean);
      return response.status(200).json({ subscribers, now });
    }
    if (action === "messages" && request.method === "GET") {
      const ids = await store.cmd("LRANGE", "gde:messages", 0, 499);
      const values = ids.length ? await store.cmd("MGET", ...ids.map((id) => `gde:message:${id}`)) : [];
      const messages = values.map((v) => { try { return JSON.parse(v); } catch { return null; } }).filter(Boolean);
      return response.status(200).json({ messages });
    }
    if (action === "blocked" && request.method === "GET") {
      const [ids, counts] = await store.pipeline([["LRANGE", "gde:blocked", 0, 499], ["HGETALL", "gde:spam:blocked"]]);
      const values = ids.length ? await store.cmd("MGET", ...ids.map((id) => `gde:blocked:${id}`)) : [];
      const blocked = values.map((v) => { try { return JSON.parse(v); } catch { return null; } }).filter(Boolean);
      const byReason = {};
      for (let i = 0; i + 1 < (counts || []).length; i += 2) byReason[counts[i]] = Number(counts[i + 1]) || 0;
      return response.status(200).json({ blocked, counts: byReason });
    }
    if (action === "delete-blocked" && request.method === "POST") {
      const id = String((await readBody(request)).id || "");
      if (!/^B-\d{10,16}-[0-9a-f]{6}$/.test(id)) return response.status(400).json({ error: "That is not a blocked message id." });
      const [removed] = await store.pipeline([["DEL", `gde:blocked:${id}`], ["LREM", "gde:blocked", 0, id]]);
      return response.status(200).json({ ok: true, removed: removed > 0 });
    }
    if (action === "cart-adds" && request.method === "GET") {
      const values = await store.cmd("LRANGE", "gde:cartadds", 0, 999);
      const adds = values.map((v) => { try { return JSON.parse(v); } catch { return null; } }).filter(Boolean);
      return response.status(200).json({ adds });
    }
    if (action === "message-file" && request.method === "GET") {
      const q = new URL(request.url, "http://x").searchParams;
      const id = String(q.get("id") || ""), n = Number(q.get("n"));
      if (!/^M-\d{10,16}-[0-9a-f]{6}$/.test(id)) return response.status(400).json({ error: "That is not a message id." });
      const [value, data] = await store.pipeline([["GET", `gde:message:${id}`], ["GET", `gde:msgfile:${id}:${n}`]]);
      let meta = null;
      try { meta = JSON.parse(value)?.files?.find((f) => f.n === n); } catch {}
      return meta && data ? response.status(200).json({ ...meta, data }) : response.status(404).json({ error: "No such file." });
    }
    if (action === "delete-message" && request.method === "POST") {
      const id = String((await readBody(request)).id || "");
      if (!/^M-\d{10,16}-[0-9a-f]{6}$/.test(id)) return response.status(400).json({ error: "That is not a message id." });
      const [removed] = await store.pipeline([["DEL", `gde:message:${id}`], ["LREM", "gde:messages", 0, id],
        ...[0, 1, 2, 3].map((n) => ["DEL", `gde:msgfile:${id}:${n}`])]);
      return response.status(200).json({ ok: true, removed: removed > 0 });
    }
    if (action === "credit-requests" && request.method === "GET") {
      const [requests, credited, orders] = await Promise.all([credits.listRequests(), credits.listCredits(), store.listOrders()]);
      // Each requester's standing now, so the app can show what approving would do.
      const emails = [...new Set([...requests.map((r) => r.email), ...credited.map((c) => c.email)])];
      const status = {};
      for (const email of emails) status[email] = await collectorStatus(email, orders);
      return response.status(200).json({ requests, credits: credited, status, where: credits.WHERE });
    }
    if (action === "credit-file" && request.method === "GET") {
      const q = new URL(request.url, "http://x").searchParams;
      const file = await credits.getFile(q.get("id"), q.get("n"));
      return file ? response.status(200).json(file) : response.status(404).json({ error: "No such file." });
    }
    if (action === "credit-decide" && request.method === "POST") {
      const body = await readBody(request);
      const guns = Math.round(Number(body.guns) || 0);
      if (!(guns >= 0 && guns <= 50)) return response.status(400).json({ error: "Guns to add: a number from 0 to 50." });
      try {
        return response.status(200).json({ ok: true, request: await credits.decide(String(body.id || ""), body.decision, guns, body.note) });
      } catch (error) {
        if (error.status) return response.status(error.status).json({ error: error.message });
        throw error;
      }
    }
    if (action === "credit-add" && request.method === "POST") {
      const body = await readBody(request);
      const email = credits.norm(body.email), guns = Math.round(Number(body.guns));
      if (!/^\S+@\S+\.\S{2,}$/.test(email)) return response.status(400).json({ error: "Enter the email the customer signs in with." });
      if (!(guns >= 1 && guns <= 50)) return response.status(400).json({ error: "Guns to add: a number from 1 to 50." });
      const { credit } = await credits.addCredit(email, guns, body.note || "Added by GDE", "app");
      return response.status(200).json({ ok: true, credit });
    }
    if (action === "credit-remove" && request.method === "POST") {
      const body = await readBody(request);
      const entry = await credits.removeCredit(body.email, String(body.entry || ""));
      if (!entry) return response.status(404).json({ error: "That credit isn't there any more." });
      if (/^CR-/.test(entry.source)) await credits.reopen(entry.source);
      return response.status(200).json({ ok: true, removed: entry });
    }
    if (action === "send-email" && request.method === "POST") {
      const b = await readBody(request);
      const address = String(b.address || "").trim();
      if (address.length < 8) return response.status(400).json({ error: "Add GDE's mailing address first (it goes at the bottom of every email, by law)." });
      // template "sale-end" (user, Nov 20): the designed Black Friday email with the live countdown (_mail.js saleEndEmail)
      // instead of the app's plain message. b.guns: listing keys to show (up to 3), photos and prices from the listings.
      // "sale-last-call" (Nov 26): same design, the "last call" wording (_mail.js SALE_COPY).
      const saleEnd = b.template === "sale-end" || b.template === "sale-last-call";
      const saleVariant = b.template === "sale-last-call" ? "last-call" : "sale-end";
      let saleGuns = [];
      if (saleEnd) {
        const products = JSON.parse(fs.readFileSync(path.join(process.cwd(), "codex-inventory.json"), "utf8")).products || {};
        const keys = Array.isArray(b.guns) && b.guns.length ? b.guns : ["remember-the-alamo", "the-capitol", "blue-scroll-engraved"];
        saleGuns = keys.slice(0, 3).map((k) => [String(k), products[k]]).filter(([, g]) => g && g.photos?.[0]).map(([k, g]) => ({
          name: g.name, caliber: g.caliber || "", url: `https://www.gdecollectibles.com/gun/${encodeURIComponent(k)}`,
          price: Number(String(g.price).replace(/[^0-9.]/g, "")),
          photo: `https://www.gdecollectibles.com/${String(g.photos[0]).replace(/^\//, "").replace(/-01\.jpg$/, "-01-phone.jpg")}`
        }));
      } else if (!String(b.subject || "").trim() || !String(b.body || "").trim()) return response.status(400).json({ error: "The email needs a subject and a message." });
      const list = Array.isArray(b.recipients) ? b.recipients.slice(0, 100) : [];
      const sent = [], skipped = [], failed = [], outgoing = [], seen = new Set();
      for (const r of list) {
        const email = subscribers.normEmail(r?.email);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || seen.has(email)) { skipped.push({ email, why: "bad or repeated email" }); continue; }
        seen.add(email);
        if (!b.test) {
          const sub = await subscribers.getSubscriber(email);
          if (sub?.status === "unsubscribed") { skipped.push({ email, why: "unsubscribed on the website" }); continue; }
          // Left the "Email me" box empty at sign-up (or said no when asked): no promotional email, even if they bought.
          if (sub?.status === "declined") { skipped.push({ email, why: "said no to emails on the website" }); continue; }
        }
        const content = saleEnd
          ? mail.saleEndEmail({ address, firstName: r.firstName, unsubUrl: subscribers.unsubPage(email), guns: saleGuns, variant: saleVariant })
          : mail.customerEmail({ ...b, address, firstName: r.firstName, unsubUrl: subscribers.unsubPage(email) });
        outgoing.push({ email, message: {
          to: [email], ...content, subject: (b.test ? "[Test] " : "") + content.subject,
          headers: { "List-Unsubscribe": `<${subscribers.unsubOneClick(email)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
        } });
      }
      if (outgoing.length) {
        try {
          await mail.sendBatch(outgoing.map((o) => o.message));
          sent.push(...outgoing.map((o) => o.email));
        } catch (error) {
          failed.push(...outgoing.map((o) => ({ email: o.email, error: error.message })));
        }
      }
      return response.status(200).json({ sent, skipped, failed });
    }

    if (action === "welcome-existing" && request.method === "GET") {
      const { send, skipped } = await welcomeList();
      return response.status(200).json({ willSend: send, skipped,
        counts: { accounts: send.filter((w) => w.account).length, listOnly: send.filter((w) => !w.account).length, skipped: skipped.length } });
    }
    if (action === "welcome-existing" && request.method === "POST") {
      if (!mail.configured()) return response.status(503).json({ error: "RESEND_API_KEY is not set in Vercel." });
      const b = await readBody(request);
      const address = String(b.address || "").trim();
      const exclude = new Set((Array.isArray(b.exclude) ? b.exclude : []).map((e) => subscribers.normEmail(e)));
      const resend = new Set((Array.isArray(b.resend) ? b.resend : []).map((e) => subscribers.normEmail(e)));
      const { send } = await welcomeList(resend);
      const list = send.filter((w) => !exclude.has(w.email));
      if (list.some((w) => !w.account) && address.length < 8) {
        return response.status(400).json({ error: "Add GDE's mailing address (the email-list version needs it, by law)." });
      }
      // One run at a time, so a double click can't send twice.
      if (!(await store.cmd("SET", "gde:welcome-existing:lock", "1", "EX", 300, "NX"))) {
        return response.status(409).json({ error: "A welcome send is already running. Try again in a few minutes." });
      }
      const from = process.env.MAIL_FROM || "GDE Collectibles <account@gdecollectibles.com>";
      const sent = [], failed = [];
      try {
        for (let i = 0; i < list.length; i += 100) {
          const chunk = list.slice(i, i + 100);
          const messages = chunk.map((w) => {
            const onList = w.status === "subscribed";
            const unsubUrl = onList ? subscribers.unsubPage(w.email) : "";
            const c = mail.welcomeEmail(w.firstName, { subscribed: onList, unsubUrl, account: w.account, existing: w.account, address });
            return { from, to: [w.email], subject: c.subject, html: c.html, text: c.text,
              ...(unsubUrl ? { headers: { "List-Unsubscribe": `<${subscribers.unsubOneClick(w.email)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}) };
          });
          try {
            await mail.sendBatch(messages);
            const at = new Date().toISOString();
            for (const w of chunk) { await subscribers.saveSubscriber(w.email, { welcomedAt: at }); sent.push(w.email); }
          } catch (error) {
            failed.push(...chunk.map((w) => ({ email: w.email, error: error.message })));
          }
        }
      } finally {
        await store.cmd("DEL", "gde:welcome-existing:lock");
      }
      return response.status(200).json({ sent, failed, excluded: [...exclude] });
    }

    if (action === "ffcode-reset" && request.method === "POST") {
      const code = await ffcode.clearCode((await readBody(request)).email);
      return code ? response.status(200).json({ ok: true, cleared: code }) : response.status(404).json({ error: "That account has no code." });
    }
    if (action === "promo-list" && request.method === "GET") {
      return response.status(200).json({ codes: await promo.listPromos(), environment: authorizeSetup().environment });
    }
    if (["promo-create", "promo-set", "promo-delete"].includes(action) && request.method === "POST") {
      const b = await readBody(request);
      try {
        const code = await (action === "promo-create" ? promo.createPromo(b) : action === "promo-set" ? promo.updatePromo(b) : promo.deletePromo(b));
        return response.status(200).json({ ok: true, code });
      } catch (error) {
        if (error.status) return response.status(error.status).json({ error: error.message });
        throw error;
      }
    }
    if (action === "welcome-get" && request.method === "GET") {
      return response.status(200).json({ ...(await welcomeOffer.overview()), environment: authorizeSetup().environment });
    }
    if (action === "welcome-cancel-all" && request.method === "POST") {
      return response.status(200).json({ ok: true, ...(await welcomeOffer.cancelAll()) });
    }
    if (action === "welcome-set" && request.method === "POST") {
      try {
        return response.status(200).json({ ok: true, settings: await welcomeOffer.saveSettings(await readBody(request)) });
      } catch (error) {
        if (error.status) return response.status(error.status).json({ error: error.message });
        throw error;
      }
    }
    // Demo order (user, Dec 2, 2026): a paid TEST order on someone's account (the owner's), so the account page, the app's
    // Shipping panel and the shipped email can be tried for real. environment "sandbox": the payment check skips it, the
    // app shows it as "test" and leaves it out of revenue, and collector status doesn't count it. Remove with delete-order.
    if (action === "demo-order" && request.method === "POST") {
      const body = await readBody(request);
      const email = String(body.email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return response.status(400).json({ error: "Give the account's email." });
      const products = JSON.parse(fs.readFileSync(path.join(process.cwd(), "codex-inventory.json"), "utf8")).products;
      const listing = products[body.listing] ? body.listing : "blue-scroll-engraved";
      const price = Number(String(products[listing].price).replace(/[$,]/g, "")) || 0;
      const now = new Date().toISOString();
      const order = {
        invoice: `GDE-${Date.now().toString().slice(-10)}`, createdAt: now, status: "paid", environment: "sandbox", demo: true,
        amount: price, items: [{ listing, name: products[listing].name, price }], account: email,
        form: { firstName: String(body.firstName || "Demo").slice(0, 60), lastName: String(body.lastName || "Buyer").slice(0, 60), email,
          fflBusiness: "Demo Firearms LLC (test order)", fflCity: "Miami", fflState: "FL", notes: "Demo order for the owner to try shipping. Not a real sale." },
        payment: { transId: "DEMO", status: "demo", amount: price, card: "Visa XXXX4242", at: now, name: "Demo order" }
      };
      await store.saveOrder(order, true);
      return response.status(200).json({ ok: true, order });
    }
    if (action === "delete-order" && request.method === "POST") {
      const invoice = String((await readBody(request)).invoice || "");
      if (!/^GDE-\d{6,16}$/.test(invoice)) return response.status(400).json({ error: "That is not an order number." });
      const [removed] = await store.pipeline([["DEL", `gde:order:${invoice}`], ["LREM", "gde:orders", 0, invoice]]);
      return response.status(200).json({ ok: true, removed: removed > 0 });
    }
    return response.status(404).json({ error: "Unknown action." });
  } catch (error) {
    console.error(error);
    return response.status(500).json({ error: error.message || "Admin request failed." });
  }
};
