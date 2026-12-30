// The guns people build on the GDE Armory website, saved to their GDE account (Dec 27, 2026). Used by armory-account.js
// (the owner of the gun) and admin.js (the inventory app reads them).
//   gde:armory:guns:<email>      hash, gun id -> { id, rev, name, gun, says, created, updated, sent }, or once removed
//                                { id, rev, gone } so that the person's other devices remove it too
//   gde:armory:gun:<email>:<id>  { rev, updated, data }: everything needed to open it again
//   gde:armory:lock:<email>      one change at a time per person
// rev goes up by one with each change. A device sends the rev it started from (base); if the gun changed since on
// another device the answer is 409 "changed" and nothing is overwritten: the device keeps both (src/account.js there).
const crypto = require("node:crypto");
const store = require("./_store");

const MOST = 60, MAX_BYTES = 300 * 1024, GUNS = ["1911", "cmdr", "ppk", "eagle", "python", "g43x", "cobra", "wasr", "krink"], TOMBSTONES = 100;
const ID = /^[a-z0-9]{16,32}$/;
const listKey = (email) => `gde:armory:guns:${email}`, gunKey = (email, id) => `gde:armory:gun:${email}:${id}`;
const parse = (v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
const fail = (status, message, more = {}) => { throw Object.assign(new Error(message), { status, more }); };
const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const words = (v, n) => String(v ?? "").normalize("NFC").replace(/[\u0000-\u001f<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

// Only what belongs to a gun is kept, piece by piece; anything else that was sent is left out.
function cleanGun(d) {
  const bad = () => fail(400, "This gun could not be read.");
  if (!isObject(d) || !GUNS.includes(d.gun) || !isObject(d.guns)) bad();
  const guns = {};
  for (const k of GUNS) {
    const g = Object.hasOwn(d.guns, k) ? d.guns[k] : null;
    if (!g) continue;
    if (!isObject(g) || typeof g.link !== "string" || g.link.length > 30000 || !/^#[A-Za-z0-9*._%+&=~-]*$/.test(g.link)) bad();
    const look = {};
    for (const [n, v] of Object.entries(isObject(g.look) ? g.look : {}).slice(0, 30)) {
      if (/^[a-z]{1,16}$/i.test(n) && (typeof v === "boolean" || Number.isFinite(v) || (typeof v === "string" && /^[\w-]{0,40}$/.test(v)))) look[n] = v;
    }
    guns[k] = { gun: k, link: g.link, look, gems: [], gold: { now: "", kept: {}, versions: [] }, pictures: null, design: null, says: words(g.says, 160) };
  }
  if (!guns[d.gun]) bad();
  const rooms = {};
  for (const [n, v] of Object.entries(isObject(d.rooms) ? d.rooms : {}).slice(0, 20)) {
    if (/^gde-(?!armory-|builds)[a-z0-9-]{1,40}$/.test(n) && typeof v === "string" && v.length <= 400) rooms[n] = v;
  }
  const thumb = typeof d.thumb === "string" && d.thumb.length <= 200000 && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(d.thumb) ? d.thumb : null;
  const out = { gun: d.gun, room: "studio", says: words(d.says, 160), thumb, guns, rooms };
  if (JSON.stringify(out).length > MAX_BYTES) fail(413, "This gun is too large to save.");
  return out;
}

async function locked(email, work) {
  const key = `gde:armory:lock:${email}`, mine = crypto.randomBytes(12).toString("hex");
  for (let i = 0; ; i++) {
    if ((await store.cmd("SET", key, mine, "NX", "EX", 15)) === "OK") break;
    if (i >= 20) fail(503, "Please try again in a moment.");
    await new Promise((ok) => setTimeout(ok, 100 + Math.random() * 150));
  }
  try { return await work(); } finally { if ((await store.cmd("GET", key).catch(() => null)) === mine) await store.cmd("DEL", key).catch(() => {}); }
}

const all = async (email) => ((await store.cmd("HVALS", listKey(email))) || []).map(parse).filter((m) => m && ID.test(m.id || ""));
const shown = ({ sent, ...m }) => m;
const list = async (email) => (await all(email)).map(shown);

async function read(email, id) {
  if (!ID.test(id || "")) fail(400, "Unknown gun.");
  const [meta, blob] = (await store.pipeline([["HGET", listKey(email), id], ["GET", gunKey(email, id)]])).map(parse);
  if (!meta || meta.gone || !blob) fail(404, "That gun is not there any more.");
  return { ...shown(meta), rev: blob.rev, updated: blob.updated, data: blob.data }; // rev and time of these very contents
}

async function save(email, b) {
  const id = String(b.id || ""), base = Number(b.base) || 0, sent = Number(b.updated) || 0;
  if (!ID.test(id)) fail(400, "Unknown gun.");
  const data = cleanGun(b.data), wanted = words(b.name, 76).replace(/[. ]+$/, "") || "Untitled";
  return locked(email, async () => {
    const have = await all(email), old = have.find((m) => m.id === id), now = Date.now();
    if (old?.gone) fail(409, "This gun was removed on another device.", { code: "gone", now: shown(old) });
    if (old && old.rev !== base) {
      if (old.sent === sent && old.asked === wanted && old.rev === base + 1) return shown(old); // the same save again: the first answer got lost
      fail(409, "This gun was changed on another device.", { code: "changed", now: shown(old) });
    }
    if (!old && have.filter((m) => !m.gone).length >= MOST) fail(409, `Your account holds ${MOST} guns. Remove one to save this one.`, { code: "full" });
    const taken = new Set(have.filter((m) => !m.gone && m.id !== id).map((m) => m.name.toLowerCase()));
    let name = wanted; for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${wanted} ${i}`;
    const updated = Math.min(sent > 0 ? sent : now, now); // a device whose clock is ahead does not win for that
    const meta = { id, rev: Math.max(old?.rev || 0, base) + 1, name, gun: data.gun, says: data.says, created: old?.created || now, updated, sent, asked: wanted };
    await store.pipeline([["SET", gunKey(email, id), JSON.stringify({ rev: meta.rev, updated, data })], ["HSET", listKey(email), id, JSON.stringify(meta)]]);
    return shown(meta);
  });
}

async function remove(email, id, base) {
  if (!ID.test(id || "")) fail(400, "Unknown gun.");
  return locked(email, async () => {
    const have = await all(email), old = have.find((m) => m.id === id);
    if (!old || old.gone) return { id, gone: old?.gone || Date.now() };
    if (old.rev !== (Number(base) || 0)) fail(409, "This gun was changed on another device.", { code: "changed", now: shown(old) });
    const meta = { id, rev: old.rev + 1, gone: Date.now() }, late = have.filter((m) => m.gone).sort((a, b) => b.gone - a.gone).slice(TOMBSTONES).map((m) => m.id);
    await store.pipeline([["HSET", listKey(email), id, JSON.stringify(meta)], ["DEL", gunKey(email, id)], ...(late.length ? [["HDEL", listKey(email), ...late]] : [])]);
    return meta;
  });
}

// For the inventory app: a person's guns, newest first, each with its picture and the link that opens it in 3D.
async function forApp(email) {
  const guns = (await all(email)).filter((m) => !m.gone).sort((a, b) => b.updated - a.updated);
  if (!guns.length) return [];
  const blobs = (await store.cmd("MGET", ...guns.map((m) => gunKey(email, m.id)))).map(parse);
  return guns.map((m, i) => { const d = blobs[i]?.data, link = d?.guns?.[d.gun]?.link; return { id: m.id, name: m.name, gun: m.gun, says: m.says, updated: m.updated, thumb: d?.thumb || null, open: link ? `#gun=${d.gun}&${link.slice(1)}` : null }; });
}

module.exports = { MOST, list, read, save, remove, forApp, cleanGun };
