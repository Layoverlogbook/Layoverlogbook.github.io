// Layover Logbook: airline news headlines.
// GET ?airline=QR&before=<ISO date>  ->  { refreshed_at, items:[{id,t,u,s,at,a}] }
// Headlines are read from public aviation news feeds at most every 3 hours and kept for 60 days.
// Only the headline, source name, date and link are stored; tapping a headline opens the source site.
// Deployed with JWT verification off: the news is public and the function needs no sign-in.

const FEEDS: { url: string; source?: string }[] = [
  { url: "https://simpleflying.com/feed/", source: "Simple Flying" },
  { url: "https://www.aerotime.aero/feed", source: "AeroTime" },
  { url: "https://airlinegeeks.com/feed/", source: "AirlineGeeks" },
  { url: "https://onemileatatime.com/feed/", source: "One Mile at a Time" },
  { url: "https://paxex.aero/feed/", source: "PaxEx.Aero" },
  // Google News searches: many sources, the source name is in each headline.
  { url: "https://news.google.com/rss/search?q=airline%20when:2d&hl=en-US&gl=US&ceid=US:en" },
  { url: "https://news.google.com/rss/search?q=%22Qatar%20Airways%22%20OR%20Emirates%20airline%20OR%20Etihad%20OR%20Saudia%20OR%20flydubai%20when:3d&hl=en-US&gl=US&ceid=US:en" },
  { url: "https://news.google.com/rss/search?q=cabin%20crew%20when:3d&hl=en-US&gl=US&ceid=US:en" },
];

// Airline names to IATA codes, used to tag each headline so crew can filter by their airline.
const AIRLINES: [RegExp, string][] = ([
  ["Qatar Airways", "QR"], ["(?<!United Arab )Emirates(?! (?:Red Crescent|Post|NBD|Islamic))", "EK"], ["Etihad", "EY"], ["Saudia", "SV"],
  ["flydubai", "FZ"], ["Air Arabia", "G9"], ["Gulf Air", "GF"], ["Oman Air", "WY"], ["Kuwait Airways", "KU"], ["Riyadh Air", "RX"],
  ["flynas", "XY"], ["Turkish Airlines", "TK"], ["Pegasus", "PC"], ["Lufthansa", "LH"], ["British Airways", "BA"], ["Air France", "AF"],
  ["KLM", "KL"], ["Virgin Atlantic", "VS"], ["Aer Lingus", "EI"], ["Iberia", "IB"], ["SWISS|Swiss International", "LX"],
  ["Austrian Airlines", "OS"], ["ITA Airways", "AZ"], ["TAP Air Portugal|TAP Portugal", "TP"], ["Finnair", "AY"], ["SAS\\b|Scandinavian Airlines", "SK"],
  ["Ryanair", "FR"], ["easyJet", "U2"], ["Wizz Air", "W6"], ["Singapore Airlines", "SQ"], ["Scoot", "TR"], ["Cathay Pacific", "CX"],
  ["Qantas", "QF"], ["Virgin Australia", "VA"], ["Air New Zealand", "NZ"], ["Malaysia Airlines", "MH"], ["Thai Airways", "TG"],
  ["Vietnam Airlines", "VN"], ["Philippine Airlines", "PR"], ["Garuda", "GA"], ["IndiGo", "6E"], ["Air India", "AI"],
  ["ANA\\b|All Nippon", "NH"], ["Japan Airlines|\\bJAL\\b", "JL"], ["Korean Air", "KE"], ["Asiana", "OZ"], ["Air China", "CA"],
  ["China Eastern", "MU"], ["China Southern", "CZ"], ["Delta Air Lines|\\bDelta\\b", "DL"], ["United Airlines", "UA"],
  ["American Airlines", "AA"], ["Southwest", "WN"], ["JetBlue", "B6"], ["Alaska Airlines", "AS"], ["Air Canada", "AC"], ["WestJet", "WS"],
  ["Aeromexico|Aeroméxico", "AM"], ["LATAM", "LA"], ["Avianca", "AV"], ["Copa Airlines", "CM"], ["EgyptAir", "MS"],
  ["Royal Air Maroc", "AT"], ["Tunisair", "TU"], ["Ethiopian Airlines", "ET"], ["Kenya Airways", "KQ"], ["RwandAir", "WB"],
  ["South African Airways", "SA"], ["Air Mauritius", "MK"], ["Royal Jordanian", "RJ"], ["Middle East Airlines", "ME"],
] as [string, string][]).map(([p, c]) => [new RegExp(p, "i"), c]);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (o: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json", ...extra } });

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function text(s: string): string {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "")
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
      if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return isFinite(n) ? String.fromCodePoint(n) : m; }
      return ENT[e.toLowerCase()] ?? m;
    }).replace(/\s+/g, " ").trim();
}
const tag = (xml: string, name: string) => { const m = xml.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i")); return m ? m[1] : ""; };

async function sha1(s: string) {
  const b = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

type Row = { id: string; title: string; link: string; source: string; published_at: string; airlines: string[] };

async function readFeed(f: { url: string; source?: string }): Promise<Row[]> {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(f.url, { signal: ctl.signal, headers: { "User-Agent": "LayoverLogbook-News/1.0 (+https://layoverlogbook.com)", Accept: "application/rss+xml, application/xml, text/xml" } });
    if (!r.ok) { console.warn("feed", f.url, r.status); return []; }
    const xml = (await r.text()).slice(0, 2_000_000);
    const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
    const out: Row[] = [];
    for (const b of blocks.slice(0, 40)) {
      let title = text(tag(b, "title"));
      let link = text(tag(b, "link"));
      if (!link) { const m = b.match(/<link\b[^>]*href="([^"]+)"/i); link = m ? m[1] : ""; }
      const when = text(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date"));
      let source = f.source ?? text(tag(b, "source"));
      if (!f.source) { // Google News: "Headline - Source"
        const m = title.match(/^(.*) - ([^-]{2,60})$/); if (m) { title = m[1].trim(); source = source || m[2].trim(); }
      }
      const at = new Date(when);
      if (!title || !/^https:\/\//.test(link) || isNaN(+at) || +at > Date.now() + 36e5) continue;
      out.push({
        id: await sha1(link), title: title.slice(0, 300), link: link.slice(0, 2000), source: (source || "News").slice(0, 60),
        published_at: at.toISOString(), airlines: [...new Set(AIRLINES.filter(([re]) => re.test(title)).map(([, c]) => c))],
      });
    }
    return out;
  } catch (e) { console.warn("feed", f.url, String(e)); return []; }
  finally { clearTimeout(timer); }
}

async function refreshIfStale() {
  // Claim the refresh: only one request every 3 hours does the work.
  const since = new Date(Date.now() - 3 * 36e5).toISOString();
  const claim = await db(`airline_news_state?id=eq.1&refreshed_at=lt.${since}`, {
    method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ refreshed_at: new Date().toISOString() }),
  });
  if (!claim.ok || !(await claim.json()).length) return;
  const rows = (await Promise.all(FEEDS.map(readFeed))).flat();
  const seen = new Set<string>(), titles = new Set<string>(), uniq: Row[] = [];
  for (const r of rows) {
    const k = r.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 80);
    if (seen.has(r.id) || titles.has(k)) continue; seen.add(r.id); titles.add(k); uniq.push(r);
  }
  if (uniq.length) {
    const w = await db("airline_news?on_conflict=id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(uniq) });
    if (!w.ok) console.warn("save", w.status, (await w.text()).slice(0, 300));
  }
  await db(`airline_news?published_at=lt.${new Date(Date.now() - 60 * 864e5).toISOString()}`, { method: "DELETE" });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET") return json({ error: "method" }, 405);
  const q = new URL(req.url).searchParams;
  const airline = (q.get("airline") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3) || null;
  const before = q.get("before"); const b = before && !isNaN(+new Date(before)) ? new Date(before).toISOString() : null;
  try { await refreshIfStale(); } catch (e) { console.warn("refresh", String(e)); }
  const r = await db("rpc/airline_news_list", { method: "POST", body: JSON.stringify({ p_airline: airline, p_before: b }) });
  if (!r.ok) return json({ error: "unavailable" }, 502);
  return json(await r.json(), 200, { "Cache-Control": "public, max-age=300" });
});
