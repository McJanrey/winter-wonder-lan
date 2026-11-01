// Lets the Google Sheet script ask "is this Discord username in the WWL server?". Discord blocks requests that come straight
// from Google Apps Script, so the sheet asks this function and this function asks Discord with the bot.
// Protected by the shared DISCORD_SECRET; it only returns whether an exact username is in the server and its ID.
const crypto = require("crypto");
const API = "https://discord.com/api/v10";

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

module.exports = async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const { DISCORD_SECRET, DISCORD_BOT_TOKEN, DISCORD_GUILD_ID } = process.env;
  const body = req.method === "POST" ? (typeof req.body === "string" ? Object.fromEntries(new URLSearchParams(req.body)) : req.body || {}) : {};
  if (!DISCORD_SECRET || !DISCORD_BOT_TOKEN || !DISCORD_GUILD_ID) { res.statusCode = 503; return res.end(JSON.stringify({ ok: false, error: "not set up" })); }
  if (!body.secret || !same(body.secret, DISCORD_SECRET)) { res.statusCode = 403; return res.end(JSON.stringify({ ok: false, error: "denied" })); }
  const name = String(body.name || "").trim().replace(/^@/, "").replace(/#\d{4}$/, "").toLowerCase().slice(0, 40);
  if (!name) { res.statusCode = 400; return res.end(JSON.stringify({ ok: false, error: "no name" })); }
  try {
    const r = await fetch(`${API}/guilds/${DISCORD_GUILD_ID}/members/search?limit=10&query=${encodeURIComponent(name)}`, { headers: { Authorization: "Bot " + DISCORD_BOT_TOKEN } });
    if (r.status !== 200) { res.statusCode = 502; return res.end(JSON.stringify({ ok: false, error: "discord " + r.status })); }
    const list = await r.json();
    const hit = (Array.isArray(list) ? list : []).find((m) => m.user && String(m.user.username).toLowerCase() === name);
    return res.end(JSON.stringify({ ok: true, found: !!hit, id: hit ? hit.user.id : "" }));
  } catch (e) {
    res.statusCode = 502; return res.end(JSON.stringify({ ok: false, error: "lookup failed" }));
  }
};
