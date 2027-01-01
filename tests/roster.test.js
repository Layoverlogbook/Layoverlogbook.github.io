/* Roster reading tests: run with `node tests/roster.test.js`.
   Each case draws a crew-app month calendar as bars (where each bar sits and the code written on it) and checks
   that the app puts every duty on the right day. Every mistake a crew member has reported becomes a case here,
   so it can't come back. The cases are made-up rosters in the crew app's layout, not anyone's real roster. */
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "app.html"), "utf8");
const grab = n => { const i = src.indexOf("function " + n + "("); if (i < 0) throw new Error("missing " + n); let d = 0, j = src.indexOf("{", i);
  for (;; j++) { if (src[j] === "{") d++; else if (src[j] === "}") { d--; if (!d) break; } } return src.slice(i, j + 1); };
let MONTH = "", AUTO = false;
/* AUTO: the month picker still shows the app's default (today's month), not one the crew member picked */
const el = () => ({ value: MONTH, dataset: AUTO ? { auto: "1" } : {} });
eval(src.match(/const DEST_DATA = `[^`]*`;/)[0].replace("const ", "var "));
eval(src.match(/const DESTS = [^\n]*/)[0].replace("const ", "var "));
eval(grab("rosterCity"));
eval(grab("barsToDuties"));

/* A month grid like the Qatar Airways crew app: weeks start on Sunday, 7 columns. */
function grid(ym, bars, opt = {}) {
  MONTH = ym;
  const [Y, M] = ym.split("-").map(Number), first = new Date(Date.UTC(Y, M - 1, 1)).getUTCDay(), dim = new Date(Date.UTC(Y, M, 0)).getUTCDate();
  const L = 100, CW = 170, P = 250, TOP = 400, pos = d => { const n = d - 1 + first; return { c: n % 7, r: Math.floor(n / 7) }; };
  const words = [];
  for (let d = 1; d <= dim; d++) { const { c, r } = pos(d); words.push({ t: String(d), x: L + CW * c + 85, x0: L + CW * c + 70, y: TOP + P * r, h: 30 }); }
  if (opt.head) words.push({ t: opt.head, x: L + 85, x0: L + 80, y: TOP - 200, h: 30 });
  /* big city labels (ALG, JFK) can hide the day numbers of the first weeks; a cut-off "31" reads as "3" */
  if (opt.hide) for (let i = words.length - 1; i >= 0; i--) if (+words[i].t >= opt.hide[0] && +words[i].t <= opt.hide[1]) words.splice(i, 1);
  if (opt.cut) for (const w of words) if (w.t === String(opt.cut)) w.t = String(opt.cut).slice(0, 1);
  const rects = [];
  /* every row of the grid has a bar somewhere in the real app; make sure the outer columns are found */
  bars.forEach(([a, b, t, k]) => {
    let d = a;
    while (d <= b) { const { c, r } = pos(d); let e = d; while (e < b && pos(e + 1).r === r) e++;
      rects.push({ x1: L + CW * c + 6, x2: L + CW * pos(e).c + CW - 6, y1: TOP + P * r + 140, y2: TOP + P * r + 180, k: k || "blue", t }); d = e + 1; }
  });
  rects.push({ x1: L + 6, x2: L + CW - 6, y1: TOP - 300, y2: TOP - 260, k: "grey", t: "" }, { x1: L + CW * 6 + 6, x2: L + CW * 7 - 6, y1: TOP - 300, y2: TOP - 260, k: "grey", t: "" });
  /* opt.grey: also show the greyed day numbers of the months before and after, as the crew app does */
  if (opt.grey) { const before = new Date(Date.UTC(Y, M - 1, 0)).getUTCDate();
    for (let n = 0; n < first; n++) words.push({ t: String(before - first + 1 + n), x: L + CW * n + 85, x0: L + CW * n + 70, y: TOP, h: 30 });
    const last = pos(dim); for (let c = last.c + 1, k = 1; c < 7; c++, k++) words.push({ t: String(k), x: L + CW * c + 85, x0: L + CW * c + 70, y: TOP + P * last.r, h: 30 }); }
  AUTO = !!opt.auto; if (opt.auto) MONTH = opt.auto; if (opt.picked) MONTH = opt.picked;
  const out = barsToDuties(rects, words, opt.text || "", { homeOffset: 3 });
  AUTO = false; return out;
}
const day = d => new Date(+new Date(d.reportUtc) + 3 * 36e5).toISOString().slice(8, 10);
const show = ds => ds.map(d => day(d) + " " + d.kind + (d.flights ? " " + d.flights : "") + (!d.flights && d.route ? " " + d.route : "")).join("\n");

const cases = [
  ["Dec 2026: layovers on short flights, repeated turnarounds, DOFF/AOFF, 039SC/027GC, standby", "2026-12", [
    [1, 1, "OFF", "grey"], [2, 2, "1102C"], [3, 5, "029C"], [6, 6, "OFF", "grey"], [7, 9, "713C"], [10, 10, "OFF", "grey"], [11, 11, "OFF", "grey"],
    [12, 14, "039SC"], [14, 15, "SBY", "green"], [16, 17, "079C"], [18, 19, "1022C"], [20, 20, "OFF", "grey"], [21, 22, "027GC"],
    [23, 23, "221C"], [24, 24, "DOFF", "grey"], [25, 25, "221C"], [26, 26, "AOFF", "grey"], [27, 27, "AOFF", "grey"], [5, 5, "REST", "grey"]],
   `01 OFF
02 FLY QR1102/QR1103
03 FLY QR29
05 FLY QR30
06 OFF
07 FLY QR713
09 FLY QR714
10 OFF
11 OFF
12 FLY QR39
14 FLY QR40
14 SBY-H
15 SBY-H
16 FLY QR79
17 FLY QR80
18 FLY QR1022
19 FLY QR1023
20 OFF
21 FLY QR27
22 FLY QR28
23 FLY QR221/QR222
24 OFF
25 FLY QR221/QR222
26 OFF
27 OFF`],
  ["city names on the bars instead of trip codes (Delhi from last month, Cape Town either side of a DOFF, Oslo into next month)", "2026-12", [
    [0, 1, "Delhi"], [2, 2, "OFF", "grey"], [3, 3, "OFF", "grey"], [4, 4, "OFF", "grey"], [5, 5, "OFF", "grey"],
    [6, 6, "Cape Town"], [7, 7, "DOFF", "grey"], [8, 8, "Cape Town"], [9, 10, "Riyadh"], [10, 12, "London"], [13, 13, "OFF", "grey"],
    [14, 15, "PSBY", "green"], [15, 16, "PSBY", "green"], [16, 17, "PSBY", "green"], [17, 17, "PSBY", "green"], [18, 18, "OFF", "grey"],
    [19, 20, "Cairo"], [21, 21, "OFF", "grey"], [22, 24, "Jakarta"], [25, 25, "OFF", "grey"], [26, 28, "London"], [29, 32, "Oslo"]],
   `01 FLY DEL-DOH
02 OFF
03 OFF
04 OFF
05 OFF
06 FLY DOH-CPT
07 OFF
08 FLY CPT-DOH
09 FLY DOH-RUH
10 FLY RUH-DOH
10 FLY DOH-LHR
12 FLY LHR-DOH
13 OFF
14 SBY-H
15 SBY-H
16 SBY-H
17 SBY-H
18 OFF
19 FLY DOH-CAI
20 FLY CAI-DOH
21 OFF
22 FLY DOH-CGK
24 FLY CGK-DOH
25 OFF
26 FLY DOH-LHR
28 FLY LHR-DOH
29 FLY DOH-OSL`],
  ["the city on a bar can be read slightly wrong or cut short", "2026-12", [[3, 3, "Bahrian"], [5, 7, "Johannesbu"], [9, 9, "DXB"], [11, 11, "OFF", "grey"]],
   `03 FLY DOH-BAH-DOH
05 FLY DOH-JNB
07 FLY JNB-DOH
09 FLY DOH-DXB-DOH
11 OFF`],
  ["a trip that wraps to the next week is one trip", "2026-12", [[4, 7, "858C"], [8, 8, "OFF", "grey"], [9, 9, "OFF", "grey"]],
   `04 FLY QR858
07 FLY QR859
08 OFF
09 OFF`],
  ["first two weeks' day numbers hidden by city labels, 31 read as 3, standby stacked twice", "2026-12", [
    [1, 3, "1379C"], [4, 5, "PSBY", "green"], [5, 5, "PSBY", "green"], [6, 6, "PSBY", "green"], [7, 7, "PSBY", "green"], [8, 8, "OFF", "grey"],
    [9, 12, "703C"], [13, 16, "OFF", "grey"], [17, 19, "838C"], [20, 20, "OFF", "grey"], [21, 21, "REST", "grey"], [22, 24, "1397C"],
    [25, 27, "970C"], [28, 28, "REST", "grey"], [29, 30, "OFF", "grey"], [31, 31, "1305C"]],
   `01 FLY QR1379
03 FLY QR1380
04 SBY-H
05 SBY-H
06 SBY-H
07 SBY-H
08 OFF
09 FLY QR703
12 FLY QR704
13 OFF
14 OFF
15 OFF
16 OFF
17 FLY QR838
19 FLY QR839
20 OFF
21 OFF
22 FLY QR1397
24 FLY QR1398
25 FLY QR970
27 FLY QR971
28 OFF
29 OFF
30 OFF
31 FLY QR1305/QR1306`, { head: "S", hide: [1, 12], cut: 31 }],
  ["LVE leave over several days", "2026-11", [[10, 14, "LVE", "grey"], [15, 15, "OFF", "grey"], [16, 16, "AL", "grey"], [17, 17, "OFF", "grey"]],
   `10 LEAVE
11 LEAVE
12 LEAVE
13 LEAVE
14 LEAVE
15 OFF
16 LEAVE
17 OFF`],
  ["special duty code and training", "2026-11", [[3, 3, "7468-01", "grey"], [4, 4, "TRN", "grey"], [5, 5, "OFF", "grey"], [6, 6, "OFF", "grey"]],
   `03 TRN 7468-01
04 TRN
05 OFF
06 OFF`],
  ["May 2026 (reported): the month comes from the picture, not today's month; training and SSBY are kept; April's days are left out", "2026-05", [
    [-4, -3, "1305C"], [-2, -1, "1014-02"], [0, 0, "OFF", "grey"], [1, 1, "1152C"], [3, 5, "874C"], [6, 6, "OFF", "grey"], [8, 10, "874C"],
    [11, 13, "OFF", "grey"], [14, 15, "AOFF", "grey"], [16, 19, "OFF", "grey"], [20, 21, "F1RF", "purple"], [22, 22, "F1RF", "purple"], [22, 22, "F1QB", "purple"],
    [23, 23, "OFF", "grey"], [24, 24, "RESIT", "purple"], [24, 24, "FCDL", "purple"], [24, 24, "F1QB", "purple"], [25, 25, "OFF", "grey"], [26, 26, "239C"],
    [28, 28, "OFF", "grey"], [29, 30, "1307C"], [31, 31, "SSBY", "green"]],
   `01 FLY QR1152/QR1153
03 FLY QR874
05 FLY QR875
06 OFF
08 FLY QR874
10 FLY QR875
11 OFF
12 OFF
13 OFF
14 OFF
15 OFF
16 OFF
17 OFF
18 OFF
19 OFF
20 TRN F1RF
21 TRN F1RF
22 TRN F1RF
22 TRN F1QB
23 OFF
24 TRN RESIT
24 TRN FCDL
24 TRN F1QB
25 OFF
26 FLY QR239/QR240
28 OFF
29 FLY QR1307
30 FLY QR1308
31 SBY-H SSBY`, { auto: "2026-12", text: "Hi, Karawene\nMAY  2026\nLOCAL", grey: true }],
  ["Same May roster when the month on the picture can't be read: the grid tells the month", "2026-05", [
    [1, 1, "1152C"], [3, 5, "874C"], [6, 6, "OFF", "grey"], [8, 10, "874C"], [11, 13, "OFF", "grey"], [26, 26, "239C"], [29, 30, "1307C"]],
   `01 FLY QR1152/QR1153
03 FLY QR874
05 FLY QR875
06 OFF
08 FLY QR874
10 FLY QR875
11 OFF
12 OFF
13 OFF
26 FLY QR239/QR240
29 FLY QR1307
30 FLY QR1308`, { auto: "2026-12", grey: true }],
  ["Jan 2026: REST and SICK days kept, 002C wraps into the next week, two lanes on the 11th, 001C-01, 719C into February", "2026-01", [
    [-3, -3, "016C"], [-2, -2, "DOFF", "grey"], [-1, -1, "016C"], [0, 0, "OFF", "grey"], [1, 1, "OFF", "grey"], [2, 4, "002C"],
    [5, 5, "OFF", "grey"], [6, 6, "OFF", "grey"], [7, 7, "OFF", "grey"], [8, 8, "OFF", "grey"], [9, 9, "1152C"], [10, 11, "1124C"],
    [11, 13, "389GC"], [14, 14, "OFF", "grey"], [15, 15, "REST", "grey"], [16, 16, "SICK"], [17, 17, "SICK"], [18, 18, "SICK"],
    [19, 19, "OFF", "grey"], [20, 21, "221C"], [23, 25, "874C"], [26, 26, "OFF", "grey"], [27, 29, "001C-01"], [30, 32, "719C"]],
   `01 OFF
02 FLY QR2
04 FLY QR3
05 OFF
06 OFF
07 OFF
08 OFF
09 FLY QR1152/QR1153
10 FLY QR1124
11 FLY QR1125
11 FLY QR389
13 FLY QR390
14 OFF
15 OFF
16 LEAVE
17 LEAVE
18 LEAVE
19 OFF
20 FLY QR221
21 FLY QR222
23 FLY QR874
25 FLY QR875
26 OFF
27 FLY QR1
29 FLY QR2
30 FLY QR719`, { grey: true }],
  ["October 2026 (reported): month picker left on January 2027 and no month text read: the grid says October", "2026-10", [
    [1, 3, "826C"], [4, 4, "OFF", "grey"], [5, 7, "1435C"], [8, 10, "802C"], [11, 11, "OFF", "grey"], [26, 26, "OFF", "grey"]],
   `01 FLY QR826
03 FLY QR827
04 OFF
05 FLY QR1435
07 FLY QR1436
08 FLY QR802
10 FLY QR803
11 OFF
26 OFF`, { picked: "2027-01", grey: true, head: "S" }],
];let bad = 0;
for (const [name, ym, bars, want, opt] of cases) {
  const got = show(grid(ym, bars, opt || {}));
  if (got.trim() !== want.trim()) { bad++; console.log("FAIL " + name + "\n--- want\n" + want + "\n--- got\n" + got + "\n"); }
  else console.log("ok   " + name);
}

/* The crew app's own word for a day off or leave is kept: AOFF = advanced off, LVE = leave */
{
  const ds = grid("2026-12", [[1, 1, "AOFF", "grey"], [2, 2, "DOFF", "grey"], [3, 4, "LVE", "grey"], [5, 5, "OFF", "grey"]]);
  const tags = ds.map(d => day(d) + " " + d.kind + " " + d.tag).join(", ");
  const want = "01 OFF AOFF, 02 OFF DOFF, 03 LEAVE LVE, 04 LEAVE LVE, 05 OFF OFF";
  if (tags !== want) { bad++; console.log("FAIL day-off labels\n--- want\n" + want + "\n--- got\n" + tags); } else console.log("ok   AOFF, DOFF and LVE keep their names");
  if (!/AOFF:"Advanced off"/.test(src)) { bad++; console.log("FAIL AOFF must show as Advanced off"); }
}

/* Times a crew member typed in (Would you like to change the route or timing?) are never replaced by the database */
if (!/d\.kind!=="FLY"\|\|d\.timesSource==="crew"\) return;/.test(src)) { bad++; console.log("FAIL crew-typed times must not be overwritten"); } else console.log("ok   crew-typed times stay as typed");

/* The turnaround rule: only a short sit on the real way-back departure makes one duty. */
{
  const H = 36e5, RELEASE = 45 * 60e3, homeOff = 3;
  const at = (day, hhmm, o) => { const [h, m] = hhmm.split(":").map(Number); return Date.parse(day + "T00:00:00Z") + (h * 60 + m) * 60e3 - o * H; };
  const shiftDay = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const isTurn = (dayA, la, dayB, lb) => { const arrA = at(dayA, la.dep, la.depOff) + la.block * 60e3; let depB = null;
    for (const dd of [dayB, shiftDay(dayB, -1)]) { const t = at(dd, lb.dep, lb.depOff); if (new Date(t + lb.block * 60e3 + RELEASE + homeOff * H).toISOString().slice(0, 10) === dayB) { depB = t; break; } }
    if (depB == null) depB = at(dayB, lb.dep, lb.depOff); return !(depB < arrA || depB - arrA > 4 * H); };
  if (!/for\(const dd of \[dayB,shiftDay\(dayB,-1\)\]\)/.test(src)) { bad++; console.log("FAIL turnaround rule changed in app.html: update this test"); }
  const t = [
    ["Berlin 16th-17th is a layover", isTurn("2026-12-16", { dep: "02:50", depOff: 3, block: 360 }, "2026-12-17", { dep: "08:50", depOff: 1, block: 340 }), false],
    ["Dubai 18th-19th is a layover", isTurn("2026-12-18", { dep: "09:20", depOff: 3, block: 80 }, "2026-12-19", { dep: "13:10", depOff: 4, block: 75 }), false],
    ["Manchester 21st-22nd (QR28 back 23:55, sign-off 00:40) is a turnaround", isTurn("2026-12-21", { dep: "08:00", depOff: 3, block: 440 }, "2026-12-22", { dep: "14:05", depOff: 0, block: 410 }), true],
    ["Edinburgh 3rd-5th is a layover", isTurn("2026-12-03", { dep: "08:10", depOff: 3, block: 445 }, "2026-12-05", { dep: "14:05", depOff: 0, block: 410 }), false],
    ["Bahrain 10th, signing off after midnight, is a turnaround", isTurn("2026-12-10", { dep: "19:55", depOff: 3, block: 55 }, "2026-12-11", { dep: "22:20", depOff: 3, block: 55 }), true],
  ];
  t.forEach(([n, got, want]) => { if (got !== want) { bad++; console.log("FAIL " + n); } else console.log("ok   " + n); });
}
/* SwapSwipe (reported): asking for Paris 16-18 Jan let you give Chicago on the 2nd or Sharjah on the 20th. What you give
   is the flight on your own roster on the same dates, never one from another date. */
{
  const H = 36e5, NAMES = { LHR: "London", CDG: "Paris", ORD: "Chicago", SHJ: "Sharjah", DMM: "Dammam", KWI: "Kuwait City" };
  var window = {}, Home = { tz: "Asia/Qatar" }, destOf = c => DESTS.find(d => d.code === c) || null, apName = c => NAMES[c] || "", rosterView = () => ({ base: "DOH", off: 3 });
  eval(src.match(/const dutyLand=[^\n]*/)[0].replace("const ", "var "));
  ["layover", "legDayShift", "apOffset", "swapTrips", "tripsOnDates", "cardDates"].forEach(f => eval("globalThis." + f + "=" + grab(f)));
  /* "QR1 DOH LHR 16 07:55+3 490 +0": flight, from, to, day of January 2027, take-off and its UTC offset, minutes, offset at landing */
  const leg = t => { const [f, from, to, d, at, min, arrOff] = t.split(" "), [hm, off] = at.split("+"), [h, m] = hm.split(":").map(Number);
    const dep = Date.UTC(2027, 0, +d, h, m) - off * H, arr = dep + min * 6e4, hh = (x, o) => new Date(x + o * H).toISOString().slice(11, 16);
    return { f, from, to, dep: hm, arr: hh(arr, +arrOff), depOff: +off, arrOff: +arrOff, depUtc: new Date(dep).toISOString(), arrUtc: new Date(arr).toISOString() }; };
  const trips = duties => { window.RosterCheck = { result: { duties: duties.map(ls => { const legs = ls.map(leg), z = legs[legs.length - 1];
    return { kind: "FLY", legs, flights: legs.map(l => l.f).join("/"), route: [legs[0].from, ...legs.map(l => l.to)].join("-"), report: +new Date(legs[0].depUtc) - 110 * 6e4,
      release: +new Date(z.arrUtc) + 45 * 6e4, originUtcOffset: legs[0].depOff, destUtcOffset: z.arrOff, endsAtHomeBase: z.to === "DOH" }; }) } }; return swapTrips(); };
  /* the trip asked for, as its card comes back from SwapSwipe */
  const card = (...d) => { const t = trips(d)[0]; return { when: t.when, lines: t.lines, base: "DOH", ends: new Date(t.end).toISOString() }; };
  const CDG = ["QR41 DOH CDG 16 01:30+3 425 +1"], CDG2 = ["QR42 CDG DOH 18 08:35+1 380 +3"], ORD = ["QR725 DOH ORD 2 07:35+3 955 -6"], ORD2 = ["QR726 ORD DOH 3 18:50+-6 810 +3"],
    LHR = ["QR1 DOH LHR 16 07:55+3 490 +0"], LHR2 = ["QR2 LHR DOH 17 15:10+0 380 +3"], SHJ = ["QR1034 DOH SHJ 20 20:00+3 75 +4"], SHJ2 = ["QR1035 SHJ DOH 21 11:00+4 75 +3"];
  const turn = (city, d, out, back) => [`QR1150 DOH ${city} ${d} ${out}+3 55 +3`, `QR1151 ${city} DOH ${d} ${back}+3 60 +3`];
  const give = (o, mine) => tripsOnDates(o, trips(mine)).map(t => t.code + " " + t.when).join(" and ") || "nothing";
  const paris = card(CDG, CDG2), c = cardDates(paris), ny = cardDates({ when: "Thu 31 Dec → Fri 1 Jan 2027", lines: [] });
  [
    ["Paris 16-18 Jan: London on the 16th goes in exchange, not Chicago (2nd) or Sharjah (20th)", give(paris, [ORD, ORD2, LHR, LHR2, SHJ, SHJ2]), "LHR Sat 16 Jan → Sun 17 Jan 2027"],
    ["nothing on those dates: nothing to give", give(paris, [ORD, ORD2, SHJ, SHJ2]), "nothing"],
    ["two turnarounds on those dates", give(paris, [ORD, ORD2, turn("DMM", 16, "09:30", "11:25"), turn("KWI", 18, "18:00", "20:10")]), "DMM Sat 16 Jan 2027 and KWI Mon 18 Jan 2027"],
    ["a turnaround home at 23:50 the night before is another date", give(paris, [turn("DMM", 15, "20:40", "22:50"), SHJ, SHJ2]), "nothing"],
    ["Chicago 2-3 Jan is still flying home on the morning of the 4th", give(card(turn("DMM", 4, "09:30", "11:25")), [ORD, ORD2]), "ORD Sat 2 Jan → Sun 3 Jan 2027"],
    ["...and has landed by that evening", give(card(turn("DMM", 4, "20:00", "22:10")), [ORD, ORD2]), "nothing"],
    ["the dates and take-off are read back from the card", [c.d1, c.d2, new Date(c.start).toISOString()].join(" "), "2027-01-16 2027-01-18 2027-01-15T22:30:00.000Z"],
    ["a card over New Year", ny.d1 + " " + ny.d2, "2026-12-31 2027-01-01"],
    ["a card with no readable dates matches nothing", give({ when: "soon", lines: [], ends: paris.ends }, [LHR, LHR2]), "nothing"],
  ].forEach(([n, got, want]) => { if (got !== want) { bad++; console.log("FAIL swap: " + n + "\n  want " + want + "\n  got  " + got); } else console.log("ok   swap: " + n); });
}
/* Flights on their days: the bar of a trip runs from the day of sign-on to the day of sign-off, the timetable gives the hours.
   Each line: the flight, the day it leaves and its local time. */
{
  const method = n => { const i = src.indexOf("\n  " + n + "("); if (i < 0) throw new Error("missing " + n); let d = 0, j = src.indexOf("{", i);
    for (;; j++) { if (src[j] === "{") d++; else if (src[j] === "}") { d--; if (!d) break; } } return "(function " + src.slice(i + 3, j + 1) + ")"; };
  const line = n => src.match(new RegExp("^const " + n + "=.*$", "m"))[0].replace("const ", "var ");
  let roster = []; const rules = () => ({ homeBase: "DOH", homeOffset: 3 }), save = () => {}, run = () => {}, myCode = () => "QR";
  ["guessT", "offAt", "shiftDay", "flightsOf"].forEach(n => { eval("globalThis." + n + "=" + line(n).replace(/^var \w+=/, "").replace(/;(\s*\/\*.*)?$/, "")); });
  ["legOn", "dutyOn", "setTimes"].forEach(n => { globalThis[n] = eval("(" + grab(n) + ")"); });
  const merge = eval("(" + grab("mergeRead") + ")"), app = { placeBars: eval(method("placeBars")), applyTimes: eval(method("applyTimes")), applyLegTimes: eval(method("applyLegTimes")) };
  const T = {}, R = {};
  `QR41 DOH-CDG 01:30 06:35 3 1 425,QR42 CDG-DOH 08:35 16:55 1 3 380,QR67 DOH-FRA 09:00 13:20 3 1 380,QR68 FRA-DOH 15:15 23:30 1 3 375,QR27 DOH-MAN 08:00 12:20 3 0 440,QR28 MAN-DOH 14:05 23:55 0 3 410,
QR802 DOH-KIX 01:25 16:25 3 9 540,QR803 KIX-DOH 17:55 00:05 9 3 730,QR79 DOH-BER 02:50 06:50 3 1 360,QR80 BER-DOH 08:50 16:30 1 3 340,QR739 DOH-LAX 06:40 12:50 3 -8 1030,QR740 LAX-DOH 15:10 18:20 -8 3 970,
QR1108 DOH-BAH 19:55 20:50 3 3 55,QR1109 BAH-DOH 22:20 23:15 3 3 55,QR1150 DOH-DMM 08:15 09:20 3 3 65,QR1151 DMM-DOH 10:50 11:55 3 3 65,QR3 DOH-LHR 07:50 12:15 3 0 445,QR4 LHR-DOH 14:15 23:55 0 3 400,
QR703 DOH-JFK 01:25 08:10 3 -5 885,QR704 JFK-DOH 10:30 06:40 -5 3 730`.split(/,\s*/).forEach(l => { const [f, r, dep, arr, o, a, block] = l.split(" "); R[f] = r; T[f] = { dep, arr, depOff: +o, arrOff: +a, block: +block }; });
  const fill = ds => ds.map(d => { if (d.kind === "FLY") { const c = []; d.flights.split("/").forEach(f => R[f].split("-").forEach(x => c[c.length - 1] !== x && c.push(x))); d.route = c.join("-"); d.estimated = d.estimated.filter(x => x !== "route"); } return d; });
  const left = () => roster.filter(d => d.kind === "FLY").map(d => { const l = d.legs && d.legs[0]; return d.flights + " " + (l ? new Date(+new Date(l.depUtc) + l.depOff * 36e5).toISOString().slice(8, 16).replace("T", " ") : "time ?"); }).join(", ");
  const placed = ds => { roster = fill(ds); app.applyTimes(T); app.applyLegTimes(T); return left(); };
  const off = (a, b) => [a, b, "OFF", "grey"];
  const z = (d, h, m) => new Date(Date.UTC(2027, 0, d, h, m)).toISOString(), ai = (flights, rep, rel, est) => ({ kind: "FLY", flights, route: "", reportUtc: rep, releaseUtc: rel, lastOnUtc: null, blockMinutes: 0, originUtcOffset: 3, destUtcOffset: 3, endsAtHomeBase: R[flights].endsWith("DOH"), estimated: est ? ["reportUtc", "releaseUtc"] : [] });
  const free = d => ({ kind: "OFF", flights: "", route: "", reportUtc: z(d - 1, 21, 0), releaseUtc: z(d, 20, 59), estimated: [] });
  const halves = () => { const all = grid("2027-02", [off(1, 3), [4, 6, "027C"], off(7, 11), [12, 15, "003C"], off(16, 21), [22, 24, "067C"], off(25, 28)]); roster = JSON.parse(JSON.stringify(all)); const low = grid("2027-02", [[14, 15, "003C"], off(16, 23), [24, 24, "1150C"], off(25, 28)]);
    merge(low, new Set([...Array(15)].map((_, i) => "2027-02-" + (14 + i)))); fill(roster); app.applyTimes(T); app.applyLegTimes(T); return left(); };
  /* the lower half of a February without the month on it: 28 is followed by 1, so it isn't a month of 31 days in the same columns */
  const feb = () => { const now = new Date(), Y = now.getUTCFullYear() + (now.getUTCMonth() > 1 ? 1 : 0), ym = Y + "-02"; grid(ym, [off(1, 12), [15, 17, "003C"], off(18, 20), [22, 24, "067C"], off(25, 28)], { auto: now.toISOString().slice(0, 7), grey: true, hide: [1, 13] }); const got = barsToDuties.months.join(); return got === ym ? "right" : got + " instead of " + ym; };
  [
    ["Paris at 01:30: the bar 12-14 begins with the sign-on the evening before", placed(grid("2027-01", [off(10, 11), [12, 14, "041C"], off(15, 16)])), "QR41 13 01:30, QR42 14 08:35"],
    ["Frankfurt 14-16 signs off after midnight: home on the 15th", placed(grid("2027-01", [[14, 16, "067C"], off(17, 18)])), "QR67 14 09:00, QR68 15 15:15"],
    ["Frankfurt 14-16, then Paris 16-18: home after midnight and off again that evening", placed(grid("2027-01", [[14, 16, "067C"], [16, 18, "041C"], off(19, 20)])), "QR67 14 09:00, QR68 15 15:15, QR41 17 01:30, QR42 18 08:35"],
    ["Manchester over two days is a layover, never one duty of 14 hours flying", placed(grid("2026-12", [[21, 22, "027GC"], off(23, 24)])), "QR27 21 08:00, QR28 22 14:05"],
    ["Osaka 8-10: the day that leaves a layover crew can have", placed(grid("2026-10", [[8, 10, "802C"], off(11, 12)])), "QR802 08 01:25, QR803 09 17:55"],
    ["Berlin 16-17", placed(grid("2026-12", [[16, 17, "079C"], off(18, 19)])), "QR79 16 02:50, QR80 17 08:50"],
    ["Los Angeles 4-6 and 25-28: the way home leaves the day before it lands", placed(grid("2027-01", [[4, 6, "739C"], off(8, 20), [25, 28, "739C"]])), "QR739 04 06:40, QR740 05 15:10, QR739 25 06:40, QR740 27 15:10"],
    ["New York 25-28 at 01:25", placed(grid("2027-01", [off(20, 24), [25, 28, "703C"]])), "QR703 26 01:25, QR704 27 10:30"],
    ["Bahrain in the evening signs off at midnight: one duty over two days", placed(grid("2026-12", [[12, 13, "1108C"], off(14, 15)])), "QR1108/QR1109 12 19:55"],
    ["Bahrain with a night there", placed(grid("2026-12", [[12, 14, "1108C"], off(15, 16)])), "QR1108 12 19:55, QR1109 13 22:20"],
    ["a there-and-back on one day", placed(grid("2027-01", [off(18, 19), [20, 20, "1150C"]])), "QR1150/QR1151 20 08:15"],
    ["a standby on the same day doesn't push the flight away", placed(grid("2027-03", [[10, 10, "SBY", "green"], [10, 10, "1150C"], off(11, 12)])), "QR1150/QR1151 10 08:15"],
    ["a list without hours: nothing on the 11th, so London-Doha on the 10th stays there", placed([ai("QR3", z(9, 3, 0), z(9, 13, 0), true), ai("QR4", z(10, 12, 25), z(10, 21, 40), true), free(13), free(14)]), "QR3 09 07:50, QR4 10 14:15"],
    ["...with a day off on the 11th it was the last day of the trip: it left on the 9th", placed([ai("QR3", z(8, 3, 0), z(8, 13, 0), true), ai("QR4", z(10, 12, 25), z(10, 21, 40), true), free(11), free(12)]), "QR3 08 07:50, QR4 09 14:15"],
    ["a roster with its own times is never changed", (() => { roster = fill([ai("QR1108", z(12, 9, 0), z(12, 12, 0)), ai("QR1109", z(13, 7, 0), z(13, 9, 30))]); const was = roster.map(d => d.flights + d.reportUtc + d.releaseUtc).join(); app.applyTimes(T); app.applyLegTimes(T); return roster.map(d => d.flights + d.reportUtc + d.releaseUtc).join() === was ? "same" : "changed"; })(), "same"],
    ["the lower half of a month on its own picture: the upper half stays, London is one trip", halves(), "QR27 04 08:00, QR28 05 14:05, QR3 12 07:50, QR4 14 14:15, QR1150/QR1151 24 08:15"],
    ["the lower half of a February without its name", feb(), "right"],
  ].forEach(([n, got, want]) => { if (got !== want) { bad++; console.log("FAIL day: " + n + "\n  want " + want + "\n  got  " + got); } else console.log("ok   day: " + n); });
}
/* Ranks: the database takes 2 to 4 letters or numbers, and a code that stood for two different ranks would turn one into the other
   when someone changes airline ("PUR" is a purser everywhere) */
{
  const RANKS = eval("(" + src.match(/const RANKS=(\{[\s\S]*?\]\]\});/)[1] + ")"), seen = {};
  const wrong = Object.entries(RANKS).flatMap(([al, l]) => l.filter(([k, n = k]) => !/^[A-Z0-9]{2,4}$/.test(k) || (seen[k] = seen[k] || n).split(" ")[0] !== n.split(" ")[0]).map(r => al + " " + r[0]));
  if (wrong.length || RANKS.QR.join() !== "F1,F2,CS,CSD") { bad++; console.log("FAIL ranks: " + (wrong.join(", ") || "Qatar Airways has " + RANKS.QR.join())); } else console.log("ok   ranks: every code fits the database and stands for one rank");
}
if (bad) { console.log(bad + " failed"); process.exit(1); }
console.log("all passed");
