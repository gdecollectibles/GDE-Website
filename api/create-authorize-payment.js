const fs = require("node:fs");
const path = require("node:path");
const store = require("./_store");
const { readSession } = require("./_session");
const promo = require("./_promo");
const welcomeOffer = require("./_welcome");
const { cardFee } = require("./_cardfee");
const personalize = require("./_personalize");
const armory = require("./_armory");
const armoryBuild = require("./_armorybuild");

const AUTHORIZE_ENDPOINTS = {
  sandbox: "https://apitest.authorize.net/xml/v1/request.api",
  production: "https://api.authorize.net/xml/v1/request.api"
};

function readInventory() {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "codex-inventory.json"), "utf8")).products;
}

// The listings with the prices and sold-out flags the inventory app last sent (the built-in ones if it never has).
async function liveInventory() {
  const inventory = readInventory();
  // Sold on the site itself counts even if the app never sent the flag (user, Dec 13, 2026).
  for (const p of Object.values(inventory)) p.soldOut = String(p.availability || "").includes("Sold");
  let catalog = null;
  try { catalog = await store.getCatalog(); } catch (error) { console.error(error); }
  for (const [id, live] of Object.entries(catalog?.listings || {})) {
    if (!inventory[id]) continue;
    if (Number.isFinite(live.price) && live.price > 0) inventory[id].price = `$${live.price.toLocaleString("en-US")}`;
    inventory[id].soldOut = inventory[id].soldOut || !!live.soldOut;
  }
  return inventory;
}

// Everything the buyer typed at checkout, kept for the order in the inventory app.
function cleanForm(customer) {
  const form = {};
  for (const [key, value] of Object.entries(customer || {}).slice(0, 60)) {
    if (/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(key)) form[key] = String(value ?? "").trim().slice(0, 2000);
  }
  return form;
}

function priceNumber(value) {
  return Number(String(value).replace(/[$,]/g, ""));
}

// "$2,678" or "$2,628.50"
const dollars = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

// The order's words on Authorize.net's payment page (255 letters at most); the fee always stays readable at the end.
function withFee(text, fee, tax) {
  const end = `. Includes ${tax?.amount ? `${tax.name.toLowerCase()}: ${dollars(tax.amount)}, ` : ""}${fee.name.toLowerCase()}: ${dollars(fee.amount)}`;
  return text.slice(0, 255 - end.length) + end;
}

function cleanText(value, maxLength = 255) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

// US only (user, Nov 18, 2026: "people can only purchase if they are in the US"). Decided by address, not by where the
// buyer is browsing from (the user's choice, so a US buyer travelling abroad can still pay): the billing address and the
// FFL dealer's address must both be a US state (or DC) with a US ZIP code. The checkout page lists only these states.
const US_STATES = ["Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware",
  "District of Columbia", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky",
  "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana",
  "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio",
  "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah",
  "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming"].map(s => s.toLowerCase());
const NO_SHIP_STATES = ["alaska", "hawaii"];
const US_ZIP = /^\d{5}(-?\d{4})?$/;
const isUSCountry = (value) => !value || /^(united states( of america)?|us|usa)$/i.test(value);
const inUS = (country, state, zip) => isUSCountry(country) && US_STATES.includes(String(state || "").toLowerCase()) && US_ZIP.test(zip || "");

// The buyer's details, trimmed, and a plain message for anything that would stop the checkout further on.
function checkCustomer(customer) {
  const clean = {};
  for (const [key, value] of Object.entries(customer || {})) clean[key] = String(value ?? "").trim();
  if (clean.email) clean.email = clean.email.replace(/\s+/g, "");
  if (!EMAIL_PATTERN.test(clean.email || "")) {
    return { error: "Please check your email address. It should look like name@example.com." };
  }
  if (!inUS(clean.country, clean.state, clean.zip)) {
    return { error: "GDE Collectibles sells only to buyers in the United States. Please enter a US billing address with its state and 5-digit ZIP code. Questions? Call us at 1-786-473-9020." };
  }
  if (!inUS(clean.fflCountry, clean.fflState, clean.fflZip)) {
    return { error: "Firearms ship only to a licensed FFL dealer in the United States. Please enter the dealer's US address with its state and 5-digit ZIP code." };
  }
  // Terms of Service (Nov 18, 2026): no shipping to Alaska or Hawaii. The checkout's FFL state list leaves them out too.
  if (NO_SHIP_STATES.includes(clean.fflState.toLowerCase())) {
    return { error: "We do not currently ship to Alaska or Hawaii. Please choose an FFL dealer in another US state, or call us at 1-786-473-9020." };
  }
  return { customer: clean };
}

function siteOrigin(request) {
  const proto = request.headers["x-forwarded-proto"] || "https";
  const host = request.headers["x-forwarded-host"] || request.headers.host;
  return process.env.SITE_URL || `${Array.isArray(proto) ? proto[0] : proto}://${Array.isArray(host) ? host[0] : host}`;
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", chunk => {
      body += chunk;
      if (body.length > 3500000) { // personalized guns come with their preview pictures
        reject(new Error("Request body is too large."));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON request."));
      }
    });
    request.on("error", reject);
  });
}

module.exports = async function handler(request, response) {
  if (require("./_armory")(request, response)) return; // the GDE Armory website may send here too
  // The country the visitor is browsing from (Vercel's IP location), for the checkout page's US-only notice.
  // Only a notice: what decides a purchase is the billing and FFL address (checkCustomer).
  if (request.method === "GET") {
    const country = String(request.headers["x-vercel-ip-country"] || "").toUpperCase();
    response.setHeader("Cache-Control", "no-store");
    return response.status(200).json({ country: /^[A-Z]{2}$/.test(country) ? country : null });
  }
  if (request.method !== "POST") {
    return response.status(405).json({ error: "Use POST to create a payment session." });
  }

  const loginId = process.env.AUTHORIZE_LOGIN_ID;
  const transactionKey = process.env.AUTHORIZE_TRANSACTION_KEY;
  const environment = process.env.AUTHORIZE_ENV === "production" ? "production" : "sandbox";

  if (!loginId || !transactionKey) {
    return response.status(500).json({ error: "Authorize.net credentials are not configured in Vercel." });
  }

  try {
    const body = await readBody(request);
    const inventory = await liveInventory();
    // Personalized guns (user, Dec 14, 2026) are in the cart as "pz-…" with their choices in body.designs. Each becomes a
    // line of its own: the listing it is made on, plus the extras worked out here (_personalize.js), never the page's price.
    const personal = {}, pictures = {};
    for (const id of new Set((Array.isArray(body.cart) ? body.cart : []).filter(personalize.isPersonal))) {
      const sent = body.designs && Object.hasOwn(body.designs, id) ? body.designs[id] : null, checked = personalize.checkDesign(sent);
      if (checked.error || !inventory[checked.gun]) return response.status(400).json({ error: checked.error || "That gun is no longer available. Please remove it from your cart." });
      personal[id] = checked; pictures[id] = sent.pictures;
      const gun = inventory[checked.gun], extra = checked.personal.addOns.reduce((s, a) => s + a.price, 0);
      checked.personal.gunPrice = priceNumber(gun.price);
      inventory[id] = { ...gun, name: `${gun.name}, Personalized`, price: String(checked.personal.gunPrice + extra) };
    }
    // Guns built in the GDE Armory are in the cart as "ab-…", with their choices in body.designs; the price is worked out in _armorybuild.js.
    for (const id of new Set((Array.isArray(body.cart) ? body.cart : []).filter(armoryBuild.isBuild))) {
      const sent = body.designs && Object.hasOwn(body.designs, id) ? body.designs[id] : null, built = armoryBuild.checkBuild(sent, armory.home(request) || armory.SITE);
      if (built.error) return response.status(built.status).json({ error: built.status === 409 && !armory.home(request) ? "A gun you built on GDE Design has a new price or can no longer be bought online. Please open your cart on gdedesign.com and press Checkout there again." : built.error });
      personal[id] = built; pictures[id] = sent.pictures;
      inventory[id] = { name: built.name, price: String(built.price), platform: built.platform, finish: built.finish, availability: "Made to order", soldOut: false };
    }
    if (Object.keys(personal).length > personalize.MOST_PER_ORDER) return response.status(400).json({ error: `Please order up to ${personalize.MOST_PER_ORDER} personalized guns at a time, or call us at 1-786-473-9020.` });
    const cart = [...new Set(Array.isArray(body.cart) ? body.cart : [])]
      .filter(id => inventory[id] && !inventory[id].availability.includes("Archive"));
    const soldOut = cart.filter(id => inventory[id].soldOut);
    if (soldOut.length) {
      return response.status(409).json({ error: `Sorry, ${soldOut.map(id => inventory[id].name).join(" and ")} just sold out. Please remove it from your cart.` });
    }

    if (!cart.length) {
      return response.status(400).json({ error: "No valid cart items were provided." });
    }

    // The collector clubs (3+ guns 5% off, 5+ guns 10% off), their friends and family codes and the share links that
    // counted toward them were removed (user, Dec 8, 2026). The only discounts left are GDE's own codes (_promo.js) and
    // the welcome codes (_welcome.js), one per order.
    const session = readSession(request);
    const listPrices = cart.map(id => priceNumber(inventory[id].price));
    const sum = (prices) => Math.round(prices.reduce((s, p) => s + p, 0) * 100) / 100;
    let promoCode = null;
    let unitPrices = listPrices;
    if (body.code) {
      const orders = await store.listOrders();
      const promoCheck = (await promo.checkPromo(body.code, orders))
        || (await welcomeOffer.checkWelcome(body.code, [session?.email, body.customer?.email || "-"], orders));
      if (!promoCheck) return response.status(400).json({ error: "That code isn't valid." });
      if (!promoCheck.ok) return response.status(400).json({ error: promoCheck.error });
      const withCode = promo.applyTo(listPrices, promoCheck);
      if (sum(withCode) <= 0) return response.status(400).json({ error: "That code is worth more than this order. Please call us at 1-786-473-9020." });
      if (sum(withCode) < sum(unitPrices)) { promoCode = promoCheck; unitPrices = withCode; }
    }
    const items = cart.map((id, i) => ({ id, product: inventory[id], listPrice: listPrices[i], unitPrice: unitPrices[i] }));
    // The guns after any discount, the card processing fee on that (_cardfee.js), and both together: what the card is charged.
    const gunsTotal = sum(unitPrices);
    const fee = cardFee(gunsTotal);
    // The tax (user, Jan 1, 2027: "add 7% taxes", on this checkout for every gun), on the guns after any discount, not on the
    // card fee. Rate and rule in _armorybuild.js (TAX, TAX_STATES); the pages get them from api/catalog.js.
    const tax = armoryBuild.taxOn(gunsTotal, String(body.customer?.fflState ?? "").trim());
    const amount = sum([gunsTotal, fee.amount, tax.amount]);
    const savedAmount = Math.round((sum(listPrices) - gunsTotal) * 100) / 100;
    const discount = promoCode
      ? { type: promoCode.welcome ? "welcome" : "promo", name: promoCode.welcome ? `Welcome code ${promoCode.code}` : `Code ${promoCode.code}`, code: promoCode.code, kind: promoCode.kind, value: promoCode.value,
          ...(promoCode.kind === "percent" ? { percent: promoCode.value } : {}), label: promoCode.label, amount: savedAmount }
      : null;
    if (!Number.isFinite(amount) || amount <= 0) {
      return response.status(400).json({ error: "The cart total could not be calculated." });
    }

    const origin = armory.home(request) || siteOrigin(request);
    const unfit = Object.values(personal).some((p) => p.personal?.kind === "build") && armoryBuild.checkBuyer(body.customer);
    if (unfit) return response.status(400).json({ error: unfit });
    const checked = checkCustomer(body.customer);
    if (checked.error) return response.status(400).json({ error: checked.error });
    const customer = checked.customer;
    // The buyer must have seen the total with the fee before paying: the page sends the total it shows, and a different one
    // (or none, from a page left open since before the fee) stops here. script.js then shows the right total.
    if (!(Math.abs(Number(body.total ?? NaN) - amount) < 0.01)) {
      return response.status(409).json({ error: `The total for this order is ${dollars(amount)}, including the ${fee.name.toLowerCase()} of ${dollars(fee.amount)}${tax.amount ? ` and ${tax.name.toLowerCase()} of ${dollars(tax.amount)}` : ""}. Please refresh the page to see it, then continue.`,
        amount: amount.toFixed(2), cardFee: fee, tax: { percent: tax.percent, name: tax.name, states: armoryBuild.TAX_STATES } });
    }
    const embedded = body.embedded === true;
    const invoiceNumber = `GDE-${Date.now().toString().slice(-10)}`;
    // Saved for the inventory app, which checks the payment and files the buyer. This is GDE's only copy of the order
    // (the Formspree email was disconnected Nov 13, 2026), so the checkout stops if it can't be saved.
    const pictureCounts = await personalize.savePictures(request, invoiceNumber, items.map(item => pictures[item.id]));
    const order = {
      invoice: invoiceNumber,
      createdAt: new Date().toISOString(),
      status: "awaiting_payment",
      environment,
      amount,
      cardFee: fee,
      ...(tax.amount ? { tax } : {}),
      items: items.map((item, i) => ({ listing: personal[item.id]?.gun || item.id, name: item.product.name, price: item.unitPrice, ...(discount ? { listPrice: item.listPrice } : {}),
        ...(personal[item.id] ? { personal: { ...personal[item.id].personal, pictures: pictureCounts[i] } } : {}) })),
      ...(discount ? { discount } : {}),
      ...(promoCode ? { promoCode: promoCode.code } : {}),
      ...(session ? { account: session.email } : {}),
      form: cleanForm(customer)
    };
    const saveOrder = async (changes, isNew) => {
      if (!store.configured()) return false;
      try { await store.saveOrder(Object.assign(order, changes), isNew); return true; } catch (error) { console.error(error); return false; }
    };
    if (!(await saveOrder({}, true))) {
      return response.status(503).json({ error: "Your checkout details could not be saved. Please try again in a minute, or call us at 1-786-473-9020." });
    }
    const authorizeRequest = {
      getHostedPaymentPageRequest: {
        merchantAuthentication: { name: loginId, transactionKey },
        transactionRequest: {
          transactionType: "authCaptureTransaction",
          amount: amount.toFixed(2),
          order: {
            invoiceNumber,
            description: withFee(`GDE Collectibles order: ${items.map(item => item.product.name).join(", ")}${discount ? ` (${discount.name}, ${discount.label || `${discount.percent}% off`})` : ""}`, fee, tax)
          },
          lineItems: {
            lineItem: [...items.map(item => ({
              itemId: cleanText(item.id, 31),
              name: cleanText(item.product.name, 31),
              description: cleanText(personal[item.id] ? `${personal[item.id].personal.text}, ${personal[item.id].personal.details}` : `${item.product.platform} ${item.product.finish}`, 255),
              quantity: "1",
              unitPrice: item.unitPrice.toFixed(2)
            })), { itemId: "card-fee", name: fee.name, description: `${fee.percent}% of ${dollars(gunsTotal)}`, quantity: "1", unitPrice: fee.amount.toFixed(2) },
              ...(tax.amount ? [{ itemId: "tax", name: tax.name, description: `${tax.percent}% of ${dollars(gunsTotal)}`, quantity: "1", unitPrice: tax.amount.toFixed(2) }] : [])]
          },
          customer: { email: cleanText(customer.email, 255) },
          billTo: {
            firstName: cleanText(customer.firstName, 50),
            lastName: cleanText(customer.lastName, 50),
            address: cleanText(customer.address, 60),
            city: cleanText(customer.city, 40),
            state: cleanText(customer.state, 40),
            zip: cleanText(customer.zip, 20),
            phoneNumber: cleanText(customer.phone, 25)
          }
        },
        hostedPaymentSettings: {
          // Embedded (the checkout page shows Authorize.net's form in a frame): only the card fields show, since the
          // page already has the buyer's details and order (they are still sent above, for the address check and receipt);
          // the result comes back through iframe-communicator.html. Otherwise the full page opens on its own, as before.
          setting: embedded ? [
            {
              settingName: "hostedPaymentReturnOptions",
              settingValue: JSON.stringify({ showReceipt: false, url: `${origin}/payment-success`, urlText: "Continue", cancelUrl: `${origin}/payment-cancel`, cancelUrlText: "Cancel" })
            },
            { settingName: "hostedPaymentIFrameCommunicatorUrl", settingValue: JSON.stringify({ url: `${origin}/iframe-communicator` }) },
            { settingName: "hostedPaymentButtonOptions", settingValue: JSON.stringify({ text: `Pay ${dollars(amount)}` }) },
            { settingName: "hostedPaymentStyleOptions", settingValue: JSON.stringify({ bgColor: "#0a0a0a" }) },
            { settingName: "hostedPaymentOrderOptions", settingValue: JSON.stringify({ show: false, merchantName: "GDE Collectibles" }) },
            { settingName: "hostedPaymentBillingAddressOptions", settingValue: JSON.stringify({ show: false, required: false }) },
            { settingName: "hostedPaymentCustomerOptions", settingValue: JSON.stringify({ showEmail: false, requiredEmail: false }) },
            { settingName: "hostedPaymentSecurityOptions", settingValue: JSON.stringify({ captcha: false }) }
          ] : [
            {
              settingName: "hostedPaymentReturnOptions",
              settingValue: JSON.stringify({
                showReceipt: true,
                url: `${origin}/payment-success`,
                urlText: "Return to GDE Collectibles",
                cancelUrl: `${origin}/payment-cancel`,
                cancelUrlText: "Cancel payment"
              })
            },
            { settingName: "hostedPaymentButtonOptions", settingValue: JSON.stringify({ text: "Pay" }) },
            { settingName: "hostedPaymentBillingAddressOptions", settingValue: JSON.stringify({ show: true, required: false }) },
            { settingName: "hostedPaymentCustomerOptions", settingValue: JSON.stringify({ showEmail: true, requiredEmail: true }) },
            { settingName: "hostedPaymentSecurityOptions", settingValue: JSON.stringify({ captcha: false }) }
          ]
        }
      }
    };

    const authorizeResponse = await fetch(AUTHORIZE_ENDPOINTS[environment], {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(authorizeRequest)
    });
    const result = await authorizeResponse.json();
    const messages = result?.messages;

    if (!authorizeResponse.ok || messages?.resultCode !== "Ok" || !result.token) {
      const errorText = messages?.message?.map(message => message.text).join(" ") || "Authorize.net did not return a payment token.";
      await saveOrder({ status: "payment_error", error: errorText.slice(0, 500) });
      return response.status(502).json({ error: errorText, code: messages?.message?.[0]?.code });
    }

    return response.status(200).json({
      token: result.token,
      paymentUrl: environment === "production" ? "https://accept.authorize.net/payment/payment" : "https://test.authorize.net/payment/payment",
      amount: amount.toFixed(2),
      invoiceNumber,
      cardFee: fee,
      discount
    });
  } catch (error) {
    return response.status(500).json({ error: error.message || "Unable to create payment session." });
  }
};
