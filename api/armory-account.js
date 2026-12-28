// Accounts on the GDE Armory website (Dec 27, 2026). It is the same account as on gdecollectibles.com: the same
// gde:subscriber and gde:pw records (see account.js), so one email and password work on both and orders stay together.
// The Armory has its own domain, so this site's cookie never reaches it. It gets a key instead that only works here:
//   gde:armory:session:<sha256 of the key>   { email, at }, 30 days after the last visit, 180 days at most. The key
//   itself is never stored. Signing out deletes it, and a new password ends every key made before it.
// Only the addresses in _armory.js (put there by the Armory's shop-change/apply.mjs) may use this. Without that file
// nobody can: then every call is refused.
//   POST ?action=register      { email, password, firstName, landing } -> { ticket }  emails a 6-digit code
//   POST ?action=verify        { email, ticket, code } -> { session, user, created }
//   POST ?action=login         { email, password } -> { session, user }
//   POST ?action=reset         { email } -> { ticket }  emails a code if there is an account
//   POST ?action=reset-finish  { email, ticket, code, password } -> { session, user }
//   signed in (Authorization: Bearer <key>):
//   GET ?action=guns  GET ?action=gun&id=  POST ?action=save  POST ?action=remove { id, base }  POST ?action=logout
// No answer says whether an email has an account. The ticket ties a code to the browser that asked for it, so a code
// can't finish a sign-up (with its password) that somebody else started for that email.
const crypto = require("node:crypto");
const store = require("./_store");
const mail = require("./_mail");
const guns = require("./_armoryguns");
const { secret } = require("./_session");
const { getSubscriber, saveSubscriber } = require("./_subscribers");
const { EMAIL_RE, normEmail, cleanName, allowed, hashPassword, checkPassword, passwordProblem, signupPlace, signupSource } = require("./account").helpers;
let home = () => "";
try { home = require("./_armory").home; } catch { /* the Armory is not connected yet */ }

const MINUTES = 15, TRIES = 5, DAY = 86400, IDLE_DAYS = 30, MOST_DAYS = 180;
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const parse = (v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const busy = () => fail(429, "Too many tries. Please wait a while.");
const sessionKey = (key) => `gde:armory:session:${sha(key)}`;

function readBody(request, most) {
  return new Promise((resolve, reject) => {
    const parts = []; let size = 0;
    request.on("data", (c) => { c = Buffer.from(c); size += c.length; if (size > most) { reject(Object.assign(new Error("That is too large."), { status: 413 })); request.destroy?.(); } else parts.push(c); });
    request.on("end", () => { const b = parse(Buffer.concat(parts).toString()); b && typeof b === "object" ? resolve(b) : reject(Object.assign(new Error("Invalid request."), { status: 400 })); });
    request.on("error", reject);
  });
}

// At most `most` an hour, counted per email here (account.js counts per address of the visitor).
async function within(what, who, most) {
  const key = `gde:rl:armory-${what}:${sha(who).slice(0, 32)}`;
  const [, n] = await store.pipeline([["SET", key, 0, "EX", 3600, "NX"], ["INCR", key]]);
  return n <= most;
}

// ---- the emailed code
const codeKey = (what, email, ticket) => `gde:armory:code:${what}:${email}:${sha(ticket).slice(0, 32)}`;
const codeHash = (email, ticket, code) => crypto.createHmac("sha256", secret()).update(`armory:${email}:${ticket}:${code}`).digest("hex");
const newTicket = () => crypto.randomBytes(24).toString("base64url");

async function startCode(what, email, ticket, extra = {}) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  await store.cmd("SET", codeKey(what, email, ticket), JSON.stringify({ ...extra, codeHash: codeHash(email, ticket, code) }), "EX", MINUTES * 60);
  return code;
}

async function useCode(what, email, ticket, code) {
  const key = codeKey(what, email, String(ticket || "")), tries = `${key}:tries`;
  const [, n, value] = await store.pipeline([["SET", tries, 0, "EX", MINUTES * 60, "NX"], ["INCR", tries], ["GET", key]]); // counted before it is looked at, so many guesses at once don't get more tries
  const pending = parse(value);
  if (!pending || n > TRIES) { if (pending) await store.cmd("DEL", key); fail(400, "That code has expired. Ask for a new one."); }
  const want = Buffer.from(pending.codeHash), got = Buffer.from(codeHash(email, String(ticket), String(code || "").replace(/\D/g, "")));
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) fail(400, "That code isn't right. Check the email and try again.");
  if (!(await store.cmd("DEL", key))) fail(400, "That code has expired. Ask for a new one."); // used once
  return pending;
}

function codeEmail(to, code, kind) {
  const why = { signup: "Enter this code in the GDE Armory to finish creating your account:", known: "You already have a GDE account with this email. Enter this code in the GDE Armory to sign in and use the password you just typed:", reset: "Enter this code in the GDE Armory to set a new password:" }[kind];
  const end = `It works for ${MINUTES} minutes. If you didn't ask for this, you can ignore this email. Your account works on the GDE Armory and on gdecollectibles.com.`;
  const subject = kind === "reset" ? `${code} is your GDE password reset code` : `${code} is your GDE Armory code`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:460px;margin:0 auto;padding:32px 24px;color:#111">
    <p style="font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#777;margin:0 0 18px">GDE Armory</p>
    <p style="font-size:15px;line-height:1.6;margin:0 0 22px">${why}</p>
    <p style="font-size:34px;letter-spacing:.3em;font-weight:bold;margin:0 0 22px">${code}</p>
    <p style="font-size:13px;line-height:1.6;color:#777;margin:0">${end}</p>
  </div>`;
  return mail.send({ to, subject, text: `${why}\n\n${code}\n\n${end}\n\nGDE Collectibles`, html });
}

// ---- signed in
// signupSite: where they first signed up, "armory" or "collectibles" (the inventory app shows it; records from before
// this have none and mean collectibles). armoryAt: first time signed in on the Armory.
async function signIn(request, email, typed = null) {
  const old = await getSubscriber(email), now = new Date().toISOString();
  const firstName = old?.firstName || cleanName(typed?.firstName), lastName = old?.lastName || "";
  await saveSubscriber(email, {
    account: true, verified: true, signedInAt: now, firstName, lastName, armoryAt: old?.armoryAt || now,
    signupSite: old?.signupSite || (old || !typed ? "collectibles" : "armory"), signupVia: old?.signupVia || (old?.account ? "google" : "password"),
    status: old?.status || "none", source: old?.source || "account", ...signupPlace(old, request),
    ...(typed && !old?.cameFrom && !old?.account ? { cameFrom: typed.cameFrom || null } : {})
  });
  const session = crypto.randomBytes(32).toString("base64url");
  await store.cmd("SET", sessionKey(session), JSON.stringify({ email, at: Date.now() }), "EX", IDLE_DAYS * DAY);
  await store.cmd("SET", "gde:armory:home", home(request)); // for the links in the inventory app
  return { ok: true, session, user: { email, name: [firstName, lastName].filter(Boolean).join(" ") }, created: !old?.account };
}

async function who(request) {
  const key = /^Bearer ([\w-]{43})$/.exec(String(request.headers.authorization || ""))?.[1];
  const s = key ? parse(await store.cmd("GET", sessionKey(key))) : null, out = () => fail(401, "Please sign in again.");
  if (!s || Date.now() - s.at > MOST_DAYS * DAY * 1000) out();
  const pw = parse(await store.cmd("GET", `gde:pw:${s.email}`));
  if (!pw || Date.parse(pw.updatedAt) > s.at) out();
  return { email: s.email, key };
}

const setPassword = async (email, made) => {
  const now = new Date().toISOString(), old = parse(await store.cmd("GET", `gde:pw:${email}`));
  await store.cmd("SET", `gde:pw:${email}`, JSON.stringify({ salt: made.salt, hash: made.hash, createdAt: old?.createdAt || now, updatedAt: now }));
};
const hasAccount = async (email) => !!(await store.cmd("EXISTS", `gde:pw:${email}`)) || !!(await getSubscriber(email))?.account; // or signed up with Google, without a password yet

module.exports = async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Vary", "Origin");
  const origin = home(request);
  if (!origin) return response.status(403).json({ error: "Not allowed." });
  response.setHeader("Access-Control-Allow-Origin", origin);
  if (request.method === "OPTIONS") {
    response.setHeader("Access-Control-Allow-Methods", "GET, POST"); response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type"); response.setHeader("Access-Control-Max-Age", "86400");
    return response.status(204).end();
  }
  const q = new URL(request.url, "http://x").searchParams, post = request.method === "POST", action = `${post ? "POST" : request.method} ${q.get("action")}`;
  if (post && !/^application\/json\b/i.test(String(request.headers["content-type"] || ""))) return response.status(415).json({ error: "Send JSON." });
  try {
    if (!store.configured() || !secret()) fail(503, "Accounts are not set up yet. Please try again later.");
    const body = post ? await readBody(request, action === "POST save" ? 400 * 1024 : 20000) : {}, email = normEmail(body.email);
    const goodEmail = () => { if (!EMAIL_RE.test(email)) fail(400, "Please check your email address."); };

    if (action === "POST register") {
      goodEmail(); const firstName = cleanName(body.firstName), problem = passwordProblem(body.password);
      if (!firstName) fail(400, "Please enter your first name.");
      if (problem) fail(400, problem);
      if (!mail.configured()) fail(503, "Accounts are not available yet. Please try again later.");
      if (!(await allowed(request, "register", 10)) || !(await within("mail", email, 5))) busy();
      const ticket = newTicket(), known = await hasAccount(email);
      const code = await startCode("signup", email, ticket, { firstName, ...(await hashPassword(body.password)), cameFrom: signupSource(body.landing, request) });
      await codeEmail(email, code, known ? "known" : "signup"); // only the owner of the mailbox learns that there is one
      return response.status(200).json({ ok: true, ticket });
    }

    if (action === "POST verify") {
      if (!(await allowed(request, "verify", 30))) busy();
      goodEmail(); const pending = await useCode("signup", email, body.ticket, body.code);
      await setPassword(email, pending);
      return response.status(200).json(await signIn(request, email, pending));
    }

    if (action === "POST login") {
      if (!(await allowed(request, "login", 20)) || !(await within("login", email, 20))) fail(429, "Too many tries. Please wait a while, or set a new password.");
      const record = EMAIL_RE.test(email) ? parse(await store.cmd("GET", `gde:pw:${email}`)) : null;
      if (!(await checkPassword(record, body.password))) fail(401, "That email and password don't match.");
      return response.status(200).json(await signIn(request, email));
    }

    if (action === "POST reset") {
      goodEmail();
      if (!mail.configured()) fail(503, "Password reset isn't available yet. Please contact us.");
      if (!(await allowed(request, "reset", 10)) || !(await within("mail", email, 5))) busy();
      const ticket = newTicket(), least = new Promise((ok) => setTimeout(ok, 1500 + Math.random() * 300)); // about as long either way
      if (await hasAccount(email)) { const code = await startCode("reset", email, ticket); await codeEmail(email, code, "reset").catch((e) => console.error("Armory reset email", e.message)); }
      await least;
      return response.status(200).json({ ok: true, ticket });
    }

    if (action === "POST reset-finish") {
      if (!(await allowed(request, "verify", 30))) busy();
      goodEmail(); const problem = passwordProblem(body.password);
      if (problem) fail(400, problem);
      await useCode("reset", email, body.ticket, body.code);
      await setPassword(email, await hashPassword(body.password));
      return response.status(200).json(await signIn(request, email));
    }

    const me = await who(request);
    if (action === "POST logout") { await store.cmd("DEL", sessionKey(me.key)); return response.status(200).json({ ok: true }); }
    if (!(await within(post ? "write" : "read", me.email, post ? 900 : 1800))) busy();
    if (action === "GET guns") {
      await store.cmd("EXPIRE", sessionKey(me.key), IDLE_DAYS * DAY);
      const s = await getSubscriber(me.email);
      return response.status(200).json({ user: { email: me.email, name: [s?.firstName, s?.lastName].filter(Boolean).join(" ") }, guns: await guns.list(me.email), most: guns.MOST });
    }
    if (action === "GET gun") return response.status(200).json(await guns.read(me.email, q.get("id")));
    if (action === "POST save") return response.status(200).json(await guns.save(me.email, body));
    if (action === "POST remove") return response.status(200).json(await guns.remove(me.email, body.id, body.base));
    fail(404, "Unknown action.");
  } catch (error) {
    if (!error.status) console.error(error);
    return response.status(error.status || 500).json({ error: error.status ? error.message : "Something went wrong. Please try again.", ...(error.more || {}) });
  }
};
