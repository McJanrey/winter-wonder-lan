// Discord sends the volunteer back here. We trade the code for their Discord identity, ask the bot whether they are in the
// WWL server, hand out the volunteer role if they are, and record the result in the Volunteer info sheet.
const crypto = require("crypto");

const BASE = process.env.PUBLIC_URL || "https://winterwonderlan.vercel.app";
// Where people land afterwards. Separate from BASE so the registered OAuth redirect never changes.
const SITE = process.env.SITE_URL || "https://www.winterwonderlan.com";
const API = "https://discord.com/api/v10";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function page(res, title, body, tone) {
  const accent = tone === "ok" ? "#74db83" : tone === "warn" ? "#ffd66b" : "#ff6060";
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>:root{color-scheme:dark}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#001e3c;color:#e9e9e9;font-family:Montserrat,system-ui,sans-serif;padding:16px}
.c{max-width:460px;width:100%;text-align:center;background:rgba(233,233,233,.07);border:1px solid ${accent};border-radius:18px;padding:30px 24px;line-height:1.6}
h1{margin:0 0 10px;color:#98c6ff;font-size:24px}a.b{display:block;margin-top:16px;padding:13px;border-radius:12px;font-weight:700;text-decoration:none;background:#57a5fc;color:#001e3c}a.d{background:#5865f2;color:#fff}a.g{background:transparent;border:1px solid rgba(152,198,255,.5);color:#e9e9e9}</style></head>
<body><main class="c">${body}</main></body></html>`);
}

function verifyState(state, secret) {
  const [payload, sig] = String(state || "").split(".");
  if (!payload || !sig) return null;
  const want = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!data.t || Date.now() - data.t > 60 * 60 * 1000) return null;
    return data;
  } catch (e) { return null; }
}

module.exports = async (req, res) => {
  const env = process.env;
  const need = ["DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET", "DISCORD_BOT_TOKEN", "DISCORD_GUILD_ID", "STATE_SECRET"];
  if (need.some((k) => !env[k])) return page(res, "Not ready", "<h1>Not switched on yet</h1><p>The Discord check is not set up. Please tell an organizer.</p>", "err");
  const invite = env.DISCORD_INVITE || "https://discord.gg/wrQWj7TkDy";
  const q = req.query || {};
  if (q.error) return page(res, "Cancelled", `<h1>No problem</h1><p>You cancelled the Discord login. You can try again whenever you like.</p><a class="b d" href="${esc(invite)}">Join the WWL Discord</a><a class="b g" href="${SITE}/volunteer">Back to the site</a>`, "warn");

  const state = verifyState(q.state, env.STATE_SECRET);
  if (!state || !q.code) return page(res, "Link expired", `<h1>That link expired</h1><p>Please go back to the form page and tap Connect Discord again.</p><a class="b" href="${SITE}/volunteer">Back to the site</a>`, "err");

  try {
    const tok = await fetch(API + "/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, client_secret: env.DISCORD_CLIENT_SECRET, grant_type: "authorization_code", code: String(q.code), redirect_uri: BASE + "/api/discord-callback" }),
    }).then((r) => r.json());
    if (!tok.access_token) throw new Error("token");
    const me = await fetch(API + "/users/@me", { headers: { Authorization: "Bearer " + tok.access_token } }).then((r) => r.json());
    if (!me.id) throw new Error("identity");
    const name = me.global_name || me.username || me.id;
    const handle = me.username || name;

    const mem = await fetch(`${API}/guilds/${env.DISCORD_GUILD_ID}/members/${me.id}`, { headers: { Authorization: "Bot " + env.DISCORD_BOT_TOKEN } });
    let inServer = false, roleOk = false;
    if (mem.status === 200) {
      inServer = true;
      if (env.DISCORD_ROLE_ID) {
        const r = await fetch(`${API}/guilds/${env.DISCORD_GUILD_ID}/members/${me.id}/roles/${env.DISCORD_ROLE_ID}`, { method: "PUT", headers: { Authorization: "Bot " + env.DISCORD_BOT_TOKEN, "X-Audit-Log-Reason": "WWL volunteer verified" } });
        roleOk = r.status === 204 || r.status === 200;
      }
    } else if (mem.status !== 404) {
      throw new Error("guild " + mem.status);
    }

    if (env.SHEET_URL && env.DISCORD_SECRET && state.e) {
      try {
        await fetch(env.SHEET_URL, { method: "POST", body: new URLSearchParams({ action: "discord", secret: env.DISCORD_SECRET, email: state.e, discord_user: handle, discord_id: me.id, discord_status: inServer ? "In server" : "Not in server yet" }) });
      } catch (e) { /* the volunteer still sees their result; the row can be re-checked */ }
    }

    if (inServer) {
      return page(res, "You're in", `<h1>You're in, ${esc(name)}!</h1><p>We checked and you are in the Winter Wonder-LAN Discord${roleOk ? ", and we gave you the volunteer role" : ""}. Watch it for shift info and reminders.</p><a class="b" href="${SITE}/volunteer">Back to the site</a>`, "ok");
    }
    const retry = `${BASE}/api/discord-login?e=${encodeURIComponent(state.e || "")}`;
    return page(res, "Join the Discord", `<h1>One more step, ${esc(name)}</h1><p>You are not in the Winter Wonder-LAN Discord yet. Join, then tap the button below to check again.</p><a class="b d" href="${esc(invite)}" target="_blank" rel="noopener">Join the WWL Discord</a><a class="b" href="${esc(retry)}">I joined, check again</a>`, "warn");
  } catch (e) {
    return page(res, "Something went wrong", `<h1>Something went wrong</h1><p>We could not check Discord just now. Please try again in a minute, or join the server directly.</p><a class="b d" href="${esc(invite)}">Join the WWL Discord</a><a class="b g" href="${SITE}/volunteer">Back to the site</a>`, "err");
  }
};
