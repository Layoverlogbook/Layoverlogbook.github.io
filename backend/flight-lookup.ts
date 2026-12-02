// Layover Logbook: find the airports of flight numbers online.
// POST { flights: ["QR29","QR858"], airline: "QR", base: "DOH", times: true }
//   ->  { routes: { QR29: "DOH-EDI", ... }, times: { QR29: { dep: "07:55", arr: "12:40", arrDay: 0, depOff: 3, arrOff: 0, block: 465 } } }
// "times" is only filled when asked: the scheduled local departure/arrival of each flight (shared table flight_times).
// 1) Routes already known (shared table flight_routes) come straight back.
// 2) Unknown flights are looked up with Claude + web search (flight status sites), then saved for everyone.
// Signed-in users only. Deployed with JWT verification off: the function checks the sign-in itself.

const MODEL = "claude-sonnet-5-5";
const MAX_LOOKUP = 14;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
const norm = (f: string, code: string) => {
  const m = String(f || "").toUpperCase().replace(/\s/g, "").match(/^([A-Z]{2}|[A-Z][0-9]|[0-9][A-Z])?0*(\d{1,4})[A-Z]?$/);
  return m ? (m[1] || code) + String(+m[2]) : "";
};
const IATA = /^[A-Z]{3}$/;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const URL_ = Deno.env.get("SUPABASE_URL")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  const auth = req.headers.get("authorization") ?? "", anon = Deno.env.get("SUPABASE_ANON_KEY") ?? req.headers.get("apikey") ?? "";
  if (!/^Bearer\s+\S+/.test(auth)) return json({ error: "signin" }, 401);
  const who = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: anon, Authorization: auth } });
  if (!who.ok) return json({ error: "signin" }, 401);

  let body: any; try { body = await req.json(); } catch (_) { return json({ error: "bad_json" }, 400); }
  const code = /^[A-Z0-9]{2}$/.test(String(body?.airline || "")) ? body.airline : "QR";
  const base = IATA.test(String(body?.base || "")) ? body.base : "DOH";
  const flights = [...new Set((Array.isArray(body?.flights) ? body.flights : []).map((f: string) => norm(f, code)).filter(Boolean))].slice(0, 40) as string[];
  if (!flights.length) return json({ routes: {}, times: {} });

  const db = (path: string, init: RequestInit = {}) => fetch(`${URL_}/rest/v1/${path}`, {
    ...init, headers: { apikey: service, Authorization: `Bearer ${service}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  // Times are looked up at the same time as routes, so the whole call stays within the function's time limit.
  const timesP = body?.times ? lookupTimes(flights, base, db, apiKey).catch(() => ({})) : Promise.resolve({});
  const known: Record<string, string> = {};
  const k = await db(`flight_routes?select=flight,route&flight=in.(${flights.join(",")})`);
  if (k.ok) for (const r of await k.json()) known[r.flight] = r.route;

  // Return flights are almost always the outbound number + 1 flown the other way (QR29 DOH-EDI, QR30 EDI-DOH),
  // so only outbound numbers are searched and each return is filled from its outbound.
  const num = (f: string) => +f.replace(/^\D+|^[0-9][A-Z]/, "").replace(/\D/g, "");
  const pre = (f: string) => f.slice(0, 2);
  const allMissing = flights.filter((f) => !known[f]);
  const isReturnOf = (f: string) => flights.find((g) => pre(g) === pre(f) && num(g) === num(f) - 1);
  const missing = allMissing.filter((f) => !isReturnOf(f)).slice(0, MAX_LOOKUP);
  if (missing.length && apiKey) {
    const tool = {
      name: "save_routes",
      description: "Save the departure and arrival airport of each flight number.",
      input_schema: {
        type: "object",
        properties: { routes: { type: "array", items: { type: "object", properties: {
          flight: { type: "string" }, from: { type: "string", description: "IATA code of departure airport" },
          to: { type: "string", description: "IATA code of arrival airport" }, sure: { type: "boolean" },
        }, required: ["flight", "from", "to"] } } },
        required: ["routes"],
      },
    };
    const prompt = `Find the current scheduled route of these airline flight numbers: ${missing.join(", ")}.
They are flown by crew based at ${base}. Search flight status / schedule sites (for example flightradar24, flightaware, flightstats, trip.com, airportia) to confirm each one.
Then call save_routes once with every flight you found: departure and arrival IATA airport codes. Set sure=false if the sources disagree. Leave out any flight you could not find. Don't guess.`;
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 100_000);
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", signal: ctl.signal,
        headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({
          model: MODEL, max_tokens: 4000,
          tools: [{ type: "web_search_20250305", name: "web_search", max_uses: Math.min(12, missing.length + 2) }, tool],
          messages: [{ role: "user", content: prompt }],
        }),
      });
      clearTimeout(t);
      if (!r.ok) console.warn("anthropic", r.status, (await r.text()).slice(0, 300));
      else {
        const out = await r.json();
        const call = (out?.content ?? []).find((c: any) => c.type === "tool_use" && c.name === "save_routes");
        for (const x of call?.input?.routes ?? []) {
          const f = norm(x?.flight, code), a = String(x?.from || "").toUpperCase(), b = String(x?.to || "").toUpperCase();
          if (!missing.includes(f) || !IATA.test(a) || !IATA.test(b) || a === b || x?.sure === false) continue;
          known[f] = `${a}-${b}`;
          await db("rpc/flight_route_cache", { method: "POST", body: JSON.stringify({ p_flight: f, p_route: `${a}-${b}` }) });
        }
      }
    } catch (e) { console.warn("lookup", String(e)); }
  }
  for (const f of allMissing) {
    if (known[f]) continue;
    const out = flights.find((g) => pre(g) === pre(f) && num(g) === num(f) - 1);
    const r = out && known[out];
    if (r && r.split("-").length === 2) {
      const back = r.split("-").reverse().join("-");
      known[f] = back;
      await db("rpc/flight_route_cache", { method: "POST", body: JSON.stringify({ p_flight: f, p_route: back }) });
    }
  }
  const times = await timesP;
  return json({ routes: known, times });
});

// ---------- Scheduled times ----------
// Rosters in crew apps often show only the flight number, so the reader has to guess the times. A guess like
// "BAH-DOH in the morning" when the flight really leaves at 22:20 makes the rest check wrong, so real schedules are
// looked up once and cached for everyone in flight_times.
type Times = { dep: string; arr: string; arrDay: number; depOff: number; arrOff: number; block: number };
const HHMM = /^[0-2]\d:[0-5]\d$/;
async function lookupTimes(flights: string[], base: string, db: (p: string, i?: RequestInit) => Promise<Response>, apiKey?: string) {
  const out: Record<string, Times> = {};
  const k = await db(`flight_times?select=*&flight=in.(${flights.join(",")})`);
  if (k.ok) for (const r of await k.json()) out[r.flight] = { dep: r.dep, arr: r.arr, arrDay: +r.arr_day || 0, depOff: +r.dep_off, arrOff: +r.arr_off, block: +r.block_minutes };
  const missing = flights.filter((f) => !out[f]).slice(0, 10);
  if (!missing.length || !apiKey) return out;
  const tool = {
    name: "save_times",
    description: "Save the current scheduled departure and arrival time of each flight, in local time at each airport.",
    input_schema: { type: "object", properties: { flights: { type: "array", items: { type: "object", properties: {
      flight: { type: "string" }, dep: { type: "string", description: "scheduled departure, local time HH:MM" },
      arr: { type: "string", description: "scheduled arrival, local time HH:MM" },
      arrDay: { type: "integer", description: "1 if it lands the next local calendar day, else 0" },
      depOff: { type: "number", description: "UTC offset of the departure airport, e.g. 3" },
      arrOff: { type: "number", description: "UTC offset of the arrival airport, e.g. 5" },
      block: { type: "integer", description: "scheduled gate-to-gate minutes" }, sure: { type: "boolean" },
    }, required: ["flight", "dep", "arr", "depOff", "arrOff", "block"] } } }, required: ["flights"] },
  };
  const prompt = `Find the current scheduled departure and arrival times of these airline flights: ${missing.join(", ")} (crew based at ${base}).
Search flight schedule / status sites (flightstats, flightradar24, flightaware, airportia, trip.com) and use the most recent schedule.
Call save_times once with every flight you found. Times are local at each airport. Set sure=false if sources disagree by more than 30 minutes. Leave out flights you could not find. Don't guess.`;
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 100_000);
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal: ctl.signal,
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL, max_tokens: 4000,
        tools: [{ type: "web_search_20250305", name: "web_search", max_uses: Math.min(12, missing.length + 2) }, tool],
        messages: [{ role: "user", content: prompt }],
      }),
    });
    clearTimeout(t);
    if (!r.ok) { console.warn("times", r.status); return out; }
    const res = await r.json();
    const call = (res?.content ?? []).find((c: any) => c.type === "tool_use" && c.name === "save_times");
    for (const x of call?.input?.flights ?? []) {
      const f = String(x?.flight || "").toUpperCase().replace(/\s/g, "");
      const v: Times = { dep: String(x?.dep || ""), arr: String(x?.arr || ""), arrDay: Math.max(-1, Math.min(2, Math.round(+x?.arrDay || 0))),
        depOff: +x?.depOff, arrOff: +x?.arrOff, block: Math.round(+x?.block) };
      if (!missing.includes(f) || x?.sure === false || !HHMM.test(v.dep) || !HHMM.test(v.arr)) continue;
      if (!(Math.abs(v.depOff) <= 14 && Math.abs(v.arrOff) <= 14 && v.block >= 10 && v.block <= 1200)) continue;
      out[f] = v;
      await db("flight_times", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({
        flight: f, dep: v.dep, arr: v.arr, arr_day: v.arrDay, dep_off: v.depOff, arr_off: v.arrOff, block_minutes: v.block, updated_at: new Date().toISOString() }) });
    }
  } catch (e) { console.warn("times", String(e)); }
  return out;
}
