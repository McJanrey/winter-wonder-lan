// Tournament lineup with timed drops. Unrevealed names live in the WWL_LINEUP env var (Vercel), not in the page or this repo,
// so nobody can read them early. WWL_LINEUP = JSON [{"name": "...", "at": "2026-11-10T14:00:00-05:00"}, ...] (Toronto times).
const ANNOUNCED = [{ name: "Valorant: Deep Freeze Duos", at: "2026-11-09T00:00:00-05:00" }];
const GAMES = (() => {
  try {
    const list = JSON.parse(process.env.WWL_LINEUP || "[]");
    return Array.isArray(list) && list.length ? list : ANNOUNCED;
  } catch (e) {
    return ANNOUNCED; // bad JSON never breaks the homepage
  }
})();

const HOLD = /smash/i;                                             // MJ 2026-11-10: hide Smash for now; it counts as "more revealed soon". Delete to bring it back
const lineup = (now) => {
  const out = GAMES.filter((g) => Date.parse(g.at) <= now && !HOLD.test(g.name)).map((g) => g.name);
  const next = GAMES.find((g) => Date.parse(g.at) > now);
  return { games: out, hidden: GAMES.length - out.length, next: next ? next.at : null };
};

module.exports = (req, res) => {
  const body = lineup(Date.now());
  // cache at the edge, but never past the next drop
  const ttl = body.next ? Math.max(0, Math.min(60, Math.floor((Date.parse(body.next) - Date.now()) / 1000))) : 300;
  res.setHeader("Cache-Control", `public, s-maxage=${ttl}, max-age=0`);
  res.status(200).json({ games: body.games, hidden: body.hidden });
};
module.exports.lineup = lineup;
