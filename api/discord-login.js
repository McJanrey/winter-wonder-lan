// Starts "Connect Discord": sends the volunteer to Discord's login page (identify scope only).
// The volunteer's email rides along in a signed `state` so the callback can find their row without trusting the browser.
const crypto = require("crypto");

const BASE = process.env.PUBLIC_URL || "https://winterwonderlan.vercel.app";

module.exports = (req, res) => {
  const { DISCORD_CLIENT_ID, STATE_SECRET } = process.env;
  if (!DISCORD_CLIENT_ID || !STATE_SECRET) {
    res.statusCode = 503;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end("The Discord check is not switched on yet.");
  }
  const email = String((req.query && req.query.e) || "").trim().toLowerCase().slice(0, 200);
  const payload = Buffer.from(JSON.stringify({ e: email, t: Date.now() })).toString("base64url");
  const sig = crypto.createHmac("sha256", STATE_SECRET).update(payload).digest("base64url");
  const url = new URL("https://discord.com/oauth2/authorize");
  url.searchParams.set("client_id", DISCORD_CLIENT_ID);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "identify");
  url.searchParams.set("redirect_uri", BASE + "/api/discord-callback");
  url.searchParams.set("state", payload + "." + sig);
  url.searchParams.set("prompt", "none");
  res.statusCode = 302;
  res.setHeader("Location", url.toString());
  res.end();
};
