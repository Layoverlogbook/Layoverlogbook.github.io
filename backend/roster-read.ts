// Layover Logbook: Roster Check reader (free for signed-in users).
// The app sends up to 8 roster pictures (tall screenshots are cut into pieces); this function checks the user is signed in,
// then asks Claude to turn the pictures into duties.
//
// Needs one secret, set in Supabase > Edge Functions > Secrets:
//   ANTHROPIC_API_KEY = your key from console.anthropic.com
// Optional: AERODATABOX_KEY (rapidapi.com) to look up the airports of flight numbers.
// The function checks the caller's sign-in itself, so it is deployed with JWT verification off.

const MODEL = "claude-sonnet-5-5";
const MAX_IMAGES = 8;
const MAX_IMAGE_B64 = 6_000_000; // ~4.5 MB per picture after base64
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

function clean(s: unknown, max = 40): string {
  return String(s ?? "").replace(/[^\w\s:+\-./()]/g, "").slice(0, max);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json({ error: "not_configured" }, 503);

  // Who is calling? Only signed-in users may use the reader.
  const auth = req.headers.get("authorization") ?? "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? req.headers.get("apikey") ?? "";
  if (!/^Bearer\s+\S+/.test(auth)) return json({ error: "signin" }, 401);
  const who = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, { headers: { apikey: anon, Authorization: auth } });
  if (!who.ok) return json({ error: "signin" }, 401);

  // Roster reading is free for every signed-in crew member, up to 10 reads a day (keeps the AI bill in check).
  const take = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/roster_read_take`, {
    method: "POST", headers: { apikey: anon, Authorization: auth, "Content-Type": "application/json" }, body: "{}",
  });
  if (!take.ok) return json({ error: "limit_unknown" }, 502);
  if ((await take.json()) !== true) return json({ error: "daily_limit" }, 429);
  const refund = () => fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/roster_read_refund`, {
    method: "POST", headers: { apikey: anon, Authorization: auth, "Content-Type": "application/json" }, body: "{}",
  }).catch(() => {});

  let body: any;
  try { body = await req.json(); } catch (_) { await refund(); return json({ error: "bad_json" }, 400); }
  const imgs = Array.isArray(body?.images) ? body.images.slice(0, MAX_IMAGES) : [];
  if (!imgs.length) { await refund(); return json({ error: "no_images" }, 400); }
  for (const i of imgs) {
    if (!TYPES.has(i?.type) || typeof i?.data !== "string" || i.data.length > MAX_IMAGE_B64) {
      await refund(); return json({ error: "bad_image" }, 400);
    }
  }

  const airline = clean(body.airline), base = clean(body.homeBase, 4).toUpperCase();
  const offset = Number(body.homeOffset) || 0, month = clean(body.month, 7);
  const basis = body.timeBasis === "utc" ? "UTC" : body.timeBasis === "local" ? "local time at each airport"
    : 'unknown, decide from the roster (look for "UTC", "Z", "GMT", "LT" or "local")';

  const prompt = `You are reading an airline cabin crew roster from the attached screenshot(s) or photo(s). Tall screenshots may be cut into overlapping pieces, in order from top to bottom: count each duty once. A photo of a phone screen can be tilted, cracked or have glare: read the calendar grid carefully, day by day.
Airline: ${airline}. Crew home base: ${base} (UTC${offset >= 0 ? "+" : ""}${offset}). Roster month: ${month}.
Times shown on the roster are: ${basis}.

Call the save_roster tool with every duty, in date order. Convert every time to UTC ISO 8601 ending in Z, using your knowledge of each airport's UTC offset on that date.
Each duty:
{"kind":"FLY"|"SBY-A"|"SBY-H"|"TRN"|"OFF"|"LEAVE",
 "flights":"flight numbers joined by /, or empty",
 "route":"IATA codes joined by -, e.g. DOH-LHR or DOH-KWI-DOH, or empty",
 "reportUtc":"...Z", "lastOnUtc":"...Z or null (on-blocks time of the last sector)", "releaseUtc":"...Z",
 "blockMinutes": integer (sum of sector block times, 0 if none),
 "originUtcOffset": number, "destUtcOffset": number (UTC offset of the last airport of this duty),
 "endsAtHomeBase": true|false,
 "tag": "the crew app's own word for an OFF or LEAVE day (DOFF, REST, SICK…), else empty",
 "estimated": [names of any fields you had to guess]}
Airline crew apps often show the roster as a month CALENDAR with no airports and no times (for example the Qatar Airways crew app):
- A coloured bar with a number such as "1150C", "029C", "858C", "039SC" or "027GC" is a trip number. Drop the letters after the number (C and the letters before it, such as S or G, are crew markers) and add the airline's code: "029C" for Qatar Airways is QR29, "039SC" is QR39, "1150C" is QR1150. Write flights like "QR29".
- Find each bar's days from the column(s) it covers in the grid, never from its position in the list. A bar that spans several days is a trip with a layover: the first day is the outbound flight from base, the last day (the day the bar ends) is the return flight to base (the return flight number is usually the outbound number + 1, e.g. QR29 out, QR30 back, but sometimes the number before it, e.g. QR2 out to Sydney and QR1 back: the return always flies from the layover city back to base, never to a different city). Make two FLY duties: outbound (endsAtHomeBase false) on the first day, return (endsAtHomeBase true) on the last day. This holds even for short flights: a DXB or BER bar over two days is a layover, not a turnaround.
- A bar on a single day is a turnaround (out and back the same day, e.g. QR1126/QR1127 DOH-XXX-DOH). The same number on two different single days (e.g. 221C on the 23rd and 221C on the 25th) is two separate turnarounds.
- OFF, AOFF, DOFF, DO, ADO, RDO = day off (OFF), with "tag" set to the word shown (e.g. "DOFF"). REST on its own day = OFF with tag "REST"; REST on the same day as a flight is that flight's rest: no extra duty. SICK = LEAVE with tag "SICK". AL, LV = LEAVE with tag set to the word shown. SBY, PSBY, HSBY = home standby (SBY-H); ASBY = airport standby (SBY-A). TRN, CRM, SEP, GRD = training (TRN). A code like 7468-01 is a special duty: kind TRN with flights "7468-01".
- "LOCAL" means times are local.
- If the calendar shows no airports, ALWAYS fill route with your best guess from what you know of that airline's flight numbers and network (base first, e.g. "DOH-LHR" out and "LHR-DOH" back, or "DOH-KWI-DOH" for a turnaround), and put "route" in estimated. Never leave route empty for a flight: the crew member can correct a wrong guess in the app. If there are no times, use that flight's real scheduled departure if you know it (report = departure minus 75 minutes, never the departure time itself; a late-evening return flight such as a 22:20 departure may be drawn on the next day's box, so keep the duties in order with no overlap), and put "reportUtc" and "releaseUtc" in estimated. The app then replaces these guesses with the published schedule.
Rules: a return flight on a later day is a separate duty. If report time is missing, use first departure minus 75 minutes. If release is missing, use last arrival plus 30 minutes. If a day shows only OFF/leave, make an OFF or LEAVE object covering that local day. Ignore hotel and transport lines. Don't add duties that aren't on the roster. If the pictures are not a roster, call save_roster with an empty list and notRoster true.`;

  // The reading itself (1-2 minutes). Returns [http status, answer].
  const work = async (): Promise<[number, unknown]> => {
    const content: unknown[] = imgs.map((i: any) => ({ type: "image", source: { type: "base64", media_type: i.type, data: i.data } }));
    content.push({ type: "text", text: prompt });

    // The duties come back through a tool call, so the answer is structured JSON. (This model doesn't allow forcing the tool, so it's offered and the prompt asks for it.)
    const tool = {
      name: "save_roster",
      description: "Save every duty read from the roster, in date order.",
      input_schema: {
        type: "object",
        properties: {
          duties: {
            type: "array",
            items: {
              type: "object",
              properties: {
                kind: { type: "string", enum: ["FLY", "SBY-A", "SBY-H", "TRN", "OFF", "LEAVE"] },
                flights: { type: "string" }, route: { type: "string" },
                reportUtc: { type: "string" }, lastOnUtc: { type: ["string", "null"] }, releaseUtc: { type: "string" },
                blockMinutes: { type: "integer" }, originUtcOffset: { type: "number" }, destUtcOffset: { type: "number" },
                endsAtHomeBase: { type: "boolean" }, tag: { type: "string" }, estimated: { type: "array", items: { type: "string" } },
              },
              required: ["kind", "reportUtc", "releaseUtc"],
            },
          },
          notRoster: { type: "boolean", description: "true if the pictures are not a crew roster" },
        },
        required: ["duties"],
      },
    };

    let r: Response;
    try {
      r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({
          model: MODEL, max_tokens: 16000, tools: [tool], tool_choice: { type: "auto" },
          messages: [{ role: "user", content }],
        }),
      });
    } catch (_) { await refund(); return [502, { error: "ai_unreachable" }]; }
    if (!r.ok) { console.warn("anthropic", r.status, (await r.text()).slice(0, 300)); await refund(); return [502, { error: "ai_error" }]; }

    const out = await r.json();
    const call = (out?.content ?? []).find((c: any) => c.type === "tool_use" && c.name === "save_roster");
    let duties: unknown = call?.input?.duties;
    if (!Array.isArray(duties)) {
      // Fallback: a JSON array written as text.
      const text: string = (out?.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
      const a = text.indexOf("["), b = text.lastIndexOf("]");
      try { duties = a >= 0 && b > a ? JSON.parse(text.slice(a, b + 1)) : null; } catch (_) { duties = null; }
    }
    if (!Array.isArray(duties)) {
      console.warn("unreadable", out?.stop_reason, JSON.stringify(out?.content ?? []).slice(0, 400));
      await refund();
      return [422, { error: out?.stop_reason === "max_tokens" ? "too_long" : "unreadable" }];
    }
    duties = (duties as any[]).filter((d) => d && typeof d === "object" && d.kind && d.reportUtc && d.releaseUtc);
    if (!(duties as any[]).length) { await refund(); return [200, { duties: [], notRoster: !!call?.input?.notRoster }]; }
    AIRLINE_CODE = /emirates/i.test(airline) ? "EK" : /etihad/i.test(airline) ? "EY" : /singapore/i.test(airline) ? "SQ" : "QR";
    try { await fillRoutes(duties as any[], base, auth, anon); } catch (e) { console.warn("routes", String(e)); }
    return [200, { duties: (duties as any[]).slice(0, 120) }];
  };

  // Phones drop long requests (screen locks, app in the background, weak 4G). So the app asks for a "job":
  // this answers at once with a job id, keeps reading in the background, and the app checks back for the result.
  if (body.async) {
    const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const rest = `${Deno.env.get("SUPABASE_URL")}/rest/v1/roster_jobs`;
    const srh = { apikey: SR, Authorization: `Bearer ${SR}`, "Content-Type": "application/json" };
    const uid = (await who.json())?.id;
    const mk = await fetch(rest, { method: "POST", headers: { ...srh, Prefer: "return=representation" }, body: JSON.stringify({ user_id: uid }) });
    const row = mk.ok ? (await mk.json())?.[0] : null;
    if (row?.id) {
      const finish = (http: number, result: unknown) => fetch(`${rest}?id=eq.${row.id}`, {
        method: "PATCH", headers: srh,
        body: JSON.stringify({ status: http === 200 ? "done" : "error", http, result, updated_at: new Date().toISOString() }),
      });
      const job = work().then(([s, o]) => finish(s, o)).catch(async (e) => { console.warn("job", String(e)); await refund(); await finish(500, { error: "failed" }); });
      // @ts-ignore EdgeRuntime is provided by Supabase
      (globalThis as any).EdgeRuntime?.waitUntil ? (globalThis as any).EdgeRuntime.waitUntil(job) : await job;
      // tidy old jobs
      fetch(`${rest}?created_at=lt.${new Date(Date.now() - 2 * 864e5).toISOString()}`, { method: "DELETE", headers: srh }).catch(() => {});
      return json({ job: row.id }, 202);
    }
    console.warn("job_create", mk.status);
  }
  const [status, answer] = await work();
  return json(answer, status);
});

// ---------- Airports for each flight number ----------
// 1) Routes crew have confirmed in the app (shared table flight_routes) always win.
// 2) If an AeroDataBox key is set (secret AERODATABOX_KEY, from rapidapi.com), unknown flights are looked up and cached.
// 3) Otherwise the AI's own guess stays, marked as estimated so the app shows it with a "?".
let AIRLINE_CODE = "QR";
const normFlight = (f: string) => {
  const m = String(f || "").toUpperCase().replace(/\s/g, "").match(/^([A-Z]{2}|[A-Z][0-9]|[0-9][A-Z])?0*(\d{1,4})[A-Z]?$/);
  return m ? (m[1] || AIRLINE_CODE) + String(+m[2]) : "";
};
async function fillRoutes(duties: any[], base: string, auth: string, anon: string) {
  const URL_ = Deno.env.get("SUPABASE_URL");
  const fly = duties.filter((d) => d.kind === "FLY");
  const all = [...new Set(fly.flatMap((d) => String(d.flights || "").split("/").map(normFlight).filter(Boolean)))].slice(0, 60);
  if (!all.length) return;
  const r = await fetch(`${URL_}/rest/v1/rpc/flight_routes_get`, {
    method: "POST", headers: { apikey: anon, Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify({ p_flights: all }),
  });
  const known: Record<string, { route: string; source: string }> = r.ok ? await r.json() : {};
  const key = Deno.env.get("AERODATABOX_KEY"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (key) {
    const missing = all.filter((f) => !known[f]).slice(0, 12);
    await Promise.all(missing.map(async (f) => {
      const d = fly.find((x) => String(x.flights || "").split("/").map(normFlight).includes(f));
      const date = String(d?.reportUtc || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
      try {
        const q = await fetch(`https://aerodatabox.p.rapidapi.com/flights/number/${f}/${date}?withAircraftImage=false&withLocation=false`, {
          signal: ctl.signal, headers: { "X-RapidAPI-Key": key, "X-RapidAPI-Host": "aerodatabox.p.rapidapi.com" },
        });
        if (!q.ok) return;
        const arr = await q.json(); const leg = Array.isArray(arr) ? arr[0] : null;
        const a = leg?.departure?.airport?.iata, b = leg?.arrival?.airport?.iata;
        if (/^[A-Z]{3}$/.test(a || "") && /^[A-Z]{3}$/.test(b || "")) {
          known[f] = { route: `${a}-${b}`, source: "api" };
          if (service) await fetch(`${URL_}/rest/v1/rpc/flight_route_cache`, {
            method: "POST", headers: { apikey: service, Authorization: `Bearer ${service}`, "Content-Type": "application/json" },
            body: JSON.stringify({ p_flight: f, p_route: `${a}-${b}` }),
          });
        }
      } catch (_) { /* skip */ } finally { clearTimeout(t); }
    }));
  }
  // Still unknown: look them up online (flight-lookup searches flight status sites and saves what it confirms).
  const unknown = all.filter((f) => !known[f]);
  if (unknown.length) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 90_000);
      const q = await fetch(`${URL_}/functions/v1/flight-lookup`, {
        method: "POST", signal: ctl.signal, headers: { apikey: anon, Authorization: auth, "Content-Type": "application/json" },
        body: JSON.stringify({ flights: unknown, airline: AIRLINE_CODE, base }),
      });
      clearTimeout(t);
      if (q.ok) { const j = await q.json(); for (const [f, route] of Object.entries(j?.routes ?? {})) if (!known[f]) known[f] = { route: String(route), source: "api" }; }
    } catch (e) { console.warn("lookup", String(e)); }
  }
  for (const d of fly) {
    const fs = String(d.flights || "").split("/").map(normFlight).filter(Boolean);
    if (fs.length) d.flights = fs.join("/");
    const legs = fs.map((f) => known[f]?.route).filter(Boolean) as string[];
    if (!legs.length || legs.length !== fs.length) continue;
    const codes: string[] = [];
    legs.forEach((l) => l.split("-").forEach((c) => { if (codes[codes.length - 1] !== c) codes.push(c); }));
    d.route = codes.join("-");
    d.endsAtHomeBase = codes[codes.length - 1] === base;
    d.estimated = (Array.isArray(d.estimated) ? d.estimated : []).filter((x: string) => x !== "route");
    d.routeSource = fs.every((f) => known[f]?.source === "crew") ? "crew" : "lookup";
  }
}

