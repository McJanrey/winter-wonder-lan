// Posts a new Winter Arcade record to Discord. Discord blocks requests that come straight from Google Apps Script, so the sheet
// asks this function and this function posts as the bot. Protected by the shared DISCORD_SECRET. Send dry=1 to check the bot and
// channel without posting anything.
const crypto = require("crypto");
const API = "https://discord.com/api/v10";
const CHANNEL = "1568435037211332668";
const GAMES = { dash: "Snow Dash", catch: "Snow Catch", toss: "Snowball Toss", match: "Ornament Match", cocoa: "Cocoa Rush", stack: "Gift Stack", fish: "Ice Fishing", slalom: "Sled Slalom", snowman: "Snowman Builder", wrap: "Present Wrap", penguin: "Penguin Slide" };

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const safeName = (v) => String(v || "").replace(/[^\w .'\-]/g, "").trim().slice(0, 32);
const md = (v) => v.replace(/[_*~`|]/g, (c) => String.fromCharCode(92) + c);   // names only hold \w . ' - and space after safeName()

// Same language filter as the game page. The page's copy can be skipped by posting to the sheet directly, this one cannot.
const WORDS = JSON.parse(atob("eyJzdHJvbmciOiBbImZ1Y2siLCAicGh1Y2siLCAic2hpdCIsICJiaXRjaCIsICJjdW50IiwgIm5pZ2dlciIsICJuaWdnYSIsICJmYWdnb3QiLCAicmV0YXJkIiwgImFzc2hvbGUiLCAiZHVtYmFzcyIsICJqYWNrYXNzIiwgInNtYXJ0YXNzIiwgImZhdGFzcyIsICJraWNrYXNzIiwgImJhZGFzcyIsICJhc3N3aXBlIiwgImNvY2tzdWNrZXIiLCAiZGlja2hlYWQiLCAid2hvcmUiLCAid2Fua2VyIiwgImJvbGxvY2siLCAiZG91Y2hlIiwgImJsb3dqb2IiLCAiamVya29mZiJdLCAiZXhhY3QiOiBbImFzcyIsICJhc3NlcyIsICJhcnNlIiwgImRhbW4iLCAiZGFtbWl0IiwgImdvZGRhbW4iLCAiaGVsbCIsICJjcmFwIiwgInBpc3MiLCAicGlzc2VkIiwgInByaWNrIiwgInR3YXQiLCAid2FuayIsICJzbHV0IiwgImJhc3RhcmQiLCAicHVzc3kiLCAiZmFnIiwgImZhZ3MiLCAiZnVrIiwgImZjayIsICJmY3VrIiwgInNodCIsICJidGNoIiwgInd0ZiIsICJzdGZ1IiwgImd0Zm8iXSwgImFsbG93IjogWyJzY3VudGhvcnBlIiwgInNoaWl0YWtlIiwgInNoaXRha2UiLCAicmV0YXJkYW50Il19"));
const re = (w, anchored) => {                                   // elongation-tolerant pattern: a doubled letter must stay doubled, other letters may repeat
  let out = ""; for (const m of w.matchAll(/(.)\1*/g)) out += m[1] + (m[0].length > 1 ? "{" + m[0].length + ",}" : "+");
  return new RegExp(anchored ? "^" + out + "$" : out);
};
const STRONG = WORDS.strong.map((w) => re(w, false)), EXACT = WORDS.exact.map((w) => re(w, true)), ALLOW = new RegExp(WORDS.allow.join("|"));
const WHOLE = WORDS.strong.map((w) => re(w, true)).concat(EXACT);
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", "@": "a", "$": "s", "!": "i", "|": "i", "+": "t" };
function clean(tok) {                                           // undo disguises inside one word
  tok = tok.replace(/[*#%^~]/g, "");
  if (/[a-z]/.test(tok)) tok = tok.replace(/[013578@$!|+]/g, (c) => LEET[c]);      // pure numbers (phones, ids) are left alone
  return tok.replace(/[^a-z0-9]/g, "");
}
function hit(c) { return !!c && !ALLOW.test(c) && (EXACT.some((r) => r.test(c)) || STRONG.some((r) => r.test(c))); }
function isProfane(text) {
  const s = String(text || "").normalize("NFKD").replace(/[̀-ͯ​-‏⁠﻿­]/g, "").toLowerCase();
  const toks = s.split(/[\s._\-,/\\:;"'()\[\]{}<>?=]+/).map(clean).filter(Boolean);
  for (const t of toks) if (hit(t)) return true;
  for (let i = 0; i < toks.length; i++) {                       // "f u c k" / "f.u.c.k": runs of single letters
    let j = i, run = ""; while (j < toks.length && toks[j].length === 1) run += toks[j++];
    if (run.length >= 3 && hit(run)) return true;
  }
  for (let i = 0; i < toks.length - 1; i++) {                   // "fu ck": short pieces glued together, whole word only
    let run = ""; for (let j = i; j < Math.min(toks.length, i + 4); j++) { if (toks[j].length > 3) break; run += toks[j]; if (j > i && !ALLOW.test(run) && WHOLE.some((r) => r.test(run))) return true; }
  }
  return false;
}

// Exact Discord username -> member ID in the WWL server, or "" (not given, not in the server, or lookup failed: the post still goes out).
async function memberId(raw, auth) {
  const u = String(raw || "").trim().replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 32);
  const guild = process.env.DISCORD_GUILD_ID;
  if (!u || !guild) return "";
  try {
    const r = await fetch(`${API}/guilds/${guild}/members/search?limit=10&query=${encodeURIComponent(u)}`, { headers: auth });
    if (r.status !== 200) return "";
    const list = await r.json();
    const low = (v) => String(v || "").toLowerCase();                   // username first, then display name or server nickname ("Yoogee")
    const all = (Array.isArray(list) ? list : []).filter((m) => m.user);
    const hit = all.find((m) => low(m.user.username) === u) || all.find((m) => low(m.user.global_name) === u || low(m.nick) === u);
    return hit ? String(hit.user.id) : "";
  } catch (e) { return ""; }
}

module.exports = async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const { DISCORD_SECRET, DISCORD_BOT_TOKEN } = process.env;
  const body = req.method === "POST" ? (typeof req.body === "string" ? Object.fromEntries(new URLSearchParams(req.body)) : req.body || {}) : {};
  const send = (code, o) => { res.statusCode = code; res.end(JSON.stringify(o)); };
  if (!DISCORD_SECRET || !DISCORD_BOT_TOKEN) return send(503, { ok: false, error: "not set up" });
  if (!body.secret || !same(body.secret, DISCORD_SECRET)) return send(403, { ok: false, error: "denied" });
  const auth = { Authorization: "Bot " + DISCORD_BOT_TOKEN };
  try {
    if (body.dry) {
      const [me, ch] = await Promise.all([fetch(API + "/users/@me", { headers: auth }), fetch(`${API}/channels/${CHANNEL}`, { headers: auth })]);
      const u = me.status === 200 ? await me.json() : {}, c = ch.status === 200 ? await ch.json() : {};
      return send(200, { ok: true, bot: u.username || "", botStatus: me.status, channel: c.name || "", channelStatus: ch.status });
    }
    if (body.recap) {                                                   // Friday recap, built by the sheet script; never pings anyone
      console.log("weekly recap post");
      const content = String(body.recap).slice(0, 1900);
      const r = await fetch(`${API}/channels/${CHANNEL}/messages`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ content, allowed_mentions: { parse: [] } }) });
      return r.ok ? send(200, { ok: true }) : send(502, { ok: false, error: "discord " + r.status });
    }
    if (body.tease) {                                                   // a save that did NOT beat the record: playful nudge
      console.log("tease for game: " + String(body.game).slice(0, 20));
      const game = GAMES[body.game], name = safeName(body.name), champ = safeName(body.prev_name), score = Math.floor(Number(body.score)), top = Math.floor(Number(body.prev_score));
      if (!game || !name || !champ || !(score > 0) || !(top >= score) || name.toLowerCase() === champ.toLowerCase()) return send(400, { ok: false, error: "bad tease" });
      if (isProfane(name)) return send(200, { ok: true, skipped: "name" });
      const userId = await memberId(body.discord, auth);
      const who = `**${md(name)}**${userId ? ` (<@${userId}>)` : ""}`, s = score.toLocaleString("en-CA"), t = top.toLocaleString("en-CA"), c = md(champ);
      const ratio = score / top;
      const content = ratio >= 0.95 ? `😬 SO close. ${who} put up **${s}** in ${game}, just ${(top - score).toLocaleString("en-CA")} short of ${c}'s ${t}. maybe next time 👀`
        : ratio >= 0.75 ? `👀 ${who} took a swing at ${game} with **${s}**. ${c}'s ${t} is still standing... for now`
        : `💀 ${who} tried ${game}: **${s}**. ${c}'s ${t} didn't even flinch. not even close, try again 😭`;
      const r = await fetch(`${API}/channels/${CHANNEL}/messages`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ content: content + "\n<https://www.winterwonderlan.com/games>", allowed_mentions: { parse: [], users: userId ? [userId] : [] } }) });
      return r.ok ? send(200, { ok: true }) : send(502, { ok: false, error: "discord " + r.status });
    }
    console.log("record request for game: " + String(body.game).slice(0, 20));
    const game = GAMES[body.game], name = safeName(body.name), prev = safeName(body.prev_name), score = Math.floor(Number(body.score)), prevScore = Math.floor(Number(body.prev_score));
    const first = !prev && !(prevScore > 0);                              // the game's first saved score
    if (!game || !name || !(score > 0) || (!first && (!prev || !(score > prevScore) || !(prevScore > 0)))) return send(400, { ok: false, error: "bad record" });
    if (isProfane(name)) return send(200, { ok: true, skipped: "name" });
    const self = !first && name.toLowerCase() === prev.toLowerCase();
    const [userId, prevId] = await Promise.all([memberId(body.discord, auth), first || self ? "" : memberId(body.prev_discord, auth)]);   // ping only names found in the server
    const tag = userId ? ` (<@${userId}>)` : "";
    const beat = first ? "the first score on the board" : self ? `beating their own ${prevScore.toLocaleString("en-CA")}` : `beating ${md(prev)}${prevId && prevId !== userId ? ` (<@${prevId}>)` : ""}'s ${prevScore.toLocaleString("en-CA")}`;
    const content = `🏆 **${first ? "First" : "New"} Winter Arcade record!**\n**${md(name)}**${tag} scored **${score.toLocaleString("en-CA")}** in ${game}, ${beat}.\nThink you can beat it? <https://www.winterwonderlan.com/games>`;
    const r = await fetch(`${API}/channels/${CHANNEL}/messages`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ content, allowed_mentions: { parse: [], users: [userId, prevId].filter(Boolean) } }) });
    return r.ok ? send(200, { ok: true }) : send(502, { ok: false, error: "discord " + r.status });
  } catch (e) {
    return send(502, { ok: false, error: "post failed" });
  }
};
