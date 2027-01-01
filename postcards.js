/* Postcards: photos of every destination, starting with something typical of that place.
   Photos come from Wikipedia, Wikivoyage and Wikimedia Commons (free licences) and are cached on the phone by sw.js.
   Places not in this list fall back to the city's own Wikipedia photo. */
(function () {
  "use strict";
  var SPOT = {
    DOH: "Museum of Islamic Art, Doha", DXB: "Burj Khalifa", LHR: "Tower Bridge", MAN: "Manchester Town Hall",
    BHX: "Selfridges Building, Birmingham", EDI: "Edinburgh Castle", DUB: "Ha'penny Bridge", CDG: "Eiffel Tower",
    NCE: "Promenade des Anglais", FRA: "Römer", MUC: "Marienplatz", BER: "Brandenburg Gate", DUS: "Rheinturm",
    AMS: "Magere Brug", BRU: "Grand-Place", ZRH: "Grossmünster", GVA: "Jet d'Eau", VIE: "Schönbrunn Palace",
    FCO: "Colosseum", MXP: "Milan Cathedral", VCE: "Grand Canal (Venice)", MAD: "Royal Palace of Madrid",
    BCN: "Sagrada Família", LIS: "Belém Tower", ATH: "Parthenon", IST: "Hagia Sophia", CPH: "Nyhavn",
    OSL: "Oslo Opera House", ARN: "Gamla stan", HEL: "Helsinki Cathedral", WAW: "Castle Square, Warsaw", PRG: "Charles Bridge",
    BUD: "Hungarian Parliament Building", OTP: "Palace of the Parliament", SOF: "Alexander Nevsky Cathedral, Sofia",
    TBS: "Narikala", GYD: "Flame Towers", EVN: "Yerevan Cascade", ALA: "Ascension Cathedral, Almaty", TAS: "Kukeldash Madrasa",
    JFK: "Statue of Liberty", BOS: "Faneuil Hall", IAD: "Lincoln Memorial", PHL: "Independence Hall", MIA: "South Beach",
    ATL: "Atlanta", ORD: "Chicago River", DFW: "Reunion Tower", IAH: "Space Center Houston",
    LAX: "Hollywood Sign", SFO: "Golden Gate Bridge", SEA: "Space Needle", YUL: "Notre-Dame Basilica (Montreal)",
    YYZ: "Toronto", GRU: "Ibirapuera Park", EZE: "Caminito", BOG: "Monserrate", CAI: "Giza pyramid complex",
    CMN: "Hassan II Mosque", RAK: "Jemaa el-Fnaa", TUN: "Sidi Bou Said", ALG: "Notre-Dame d'Afrique",
    NBO: "Nairobi National Park", ADD: "Holy Trinity Cathedral (Addis Ababa)", ZNZ: "Stone Town", EBB: "Murchison Falls",
    KGL: "Kigali Convention Centre", LOS: "Lekki-Ikoyi Link Bridge", ABV: "Aso Rock", ACC: "Independence Arch",
    JNB: "Nelson Mandela Bridge", CPT: "Table Mountain", DUR: "Moses Mabhida Stadium", MPM: "Maputo",
    WDH: "Christ Church, Windhoek", SEZ: "Anse Source d'Argent", MRU: "Le Morne Brabant", RUH: "Kingdom Centre",
    JED: "King Fahd's Fountain", MED: "Al-Masjid an-Nabawi", KWI: "Kuwait Towers", BAH: "Bahrain World Trade Center",
    MCT: "Sultan Qaboos Grand Mosque", AMM: "Amman Citadel", BEY: "Pigeons' Rock", BGW: "Al-Shaheed Monument",
    EBL: "Erbil Citadel", IKA: "Azadi Tower", KHI: "Mazar-e-Quaid", LHE: "Badshahi Mosque", ISB: "Faisal Mosque",
    DEL: "India Gate", BOM: "Gateway of India", BLR: "Bangalore Palace", MAA: "Marina Beach", HYD: "Charminar",
    COK: "Chinese fishing nets", CCU: "Howrah Bridge", CMB: "Gangaramaya Temple", KTM: "Boudhanath", DAC: "Ahsan Manzil",
    BKK: "Wat Arun", HKT: "Phang Nga Bay", KUL: "Batu Caves", SIN: "Marina Bay Sands",
    CGK: "National Monument (Indonesia)", DPS: "Tanah Lot", MNL: "Intramuros",
    SGN: "Notre-Dame Cathedral Basilica of Saigon", HAN: "Hoàn Kiếm Lake", PNH: "Royal Palace, Phnom Penh",
    HKG: "Hong Kong Island", PVG: "The Bund", PEK: "Forbidden City", CAN: "Canton Tower", TPE: "Taipei",
    ICN: "Gyeongbokgung", NRT: "Sensō-ji", KIX: "Osaka Castle", SYD: "Sydney Opera House",
    MEL: "Flinders Street railway station", BNE: "Story Bridge", PER: "Perth", ADL: "Adelaide Oval",
    AKL: "Sky Tower (Auckland)", SVO: "Saint Basil's Cathedral", LED: "Winter Palace", KZN: "Kazan Kremlin",
    AER: "Sochi Olympic Park", SVX: "Church of All Saints, Yekaterinburg", OVB: "Novosibirsk Opera and Ballet Theatre", VVO: "Russky Bridge",
    MEX: "Palacio de Bellas Artes", CUN: "Isla Mujeres", SCL: "Cerro San Cristóbal", LIM: "Plaza Mayor, Lima",
    LCA: "Church of Saint Lazarus, Larnaca", ZAG: "St. Mark's Church, Zagreb", KEF: "Hallgrímskirkja", BEG: "Belgrade Fortress",
    LAD: "Kalandula Falls", COO: "Porto-Novo", GBE: "Okavango Delta", OUA: "Ouagadougou", BJM: "Bujumbura", RAI: "Pico do Fogo",
    SID: "Santa Maria, Cape Verde", NSI: "Mount Cameroon", DLA: "Douala", BGF: "Boali", NDJ: "Ennedi Plateau", HAH: "Moroni, Comoros",
    BZV: "Brazzaville", FIH: "Mount Nyiragongo", ABJ: "Grand-Bassam", JIB: "Moucha Island", SSG: "St. Elizabeth's Cathedral, Malabo",
    ASM: "Fiat Tagliero Building", SHO: "Mlilwane Wildlife Sanctuary", LBV: "Lopé National Park", BJL: "Arch 22", CKY: "Conakry", OXB: "Bubaque",
    MSU: "Maletsunyane Falls", ROB: "Monrovia", MJI: "Leptis Magna", TNR: "Avenue of the Baobabs", LLW: "Cape Maclear", BKO: "Great Mosque of Djenné",
    NKC: "Chinguetti", NIM: "Agadez Mosque", DSS: "Gorée", TMS: "Pico Cão Grande", FNA: "Freetown", MGQ: "Mogadishu", JUB: "Juba", KRT: "Meroë",
    PZU: "Suakin", LFW: "Koutammakou", BEN: "Cyrene, Libya", KBL: "Band-e Amir National Park", PBH: "Paro Taktsang", BWN: "Omar Ali Saifuddien Mosque",
    BSZ: "Issyk-Kul", VTE: "Pha That Luang", UBN: "Gandantegchinlen Monastery", RGN: "Shwedagon Pagoda", FNJ: "Pyongyang", DAM: "Umayyad Mosque",
    DYU: "Iskanderkul", DIL: "Cristo Rei of Dili", ASB: "Darvaza gas crater", TLV: "Jaffa", "Ramallah": "Church of the Nativity", SAH: "Dar al-Hajar",
    ADE: "Aden", TIA: "Berat", "Andorra la Vella": "Ordino", MSQ: "Mir Castle Complex", SJJ: "Stari Most", TLL: "Tallinn Old Town",
    RIX: "House of the Blackheads (Riga)", "Vaduz": "Vaduz Castle", VNO: "Trakai Island Castle", LUX: "Vianden Castle", MLA: "Valletta",
    RMO: "Orheiul Vechi", "Monaco": "Port Hercules", TGD: "Sveti Stefan", TIV: "Kotor", SKP: "Ohrid", "San Marino": "Guaita", BTS: "Bratislava Castle",
    LJU: "Lake Bled", KBP: "Saint Sophia Cathedral, Kyiv", "Vatican City": "St. Peter's Basilica", PRN: "Prizren", ANU: "English Harbour",
    NAS: "Pig Beach", BGI: "Bathsheba, Barbados", BZE: "Great Blue Hole", SJO: "Arenal Volcano", HAV: "Malecón, Havana", DOM: "Trafalgar Falls",
    SDQ: "Ciudad Colonial (Santo Domingo)", PUJ: "Punta Cana", SAL: "Izalco (volcano)", GND: "St. George's, Grenada", GUA: "Tikal",
    PAP: "Citadelle Laferrière", XPL: "Roatán", KIN: "Dunn's River Falls", MBJ: "Negril", MGA: "Granada, Nicaragua", PTY: "Casco Viejo, Panama",
    SKB: "Brimstone Hill Fortress National Park", UVF: "Pitons (Saint Lucia)", SVD: "Tobago Cays", POS: "Port of Spain", VVI: "Salar de Uyuni",
    LPB: "La Paz", UIO: "Cotopaxi", GYE: "Galápagos Islands", GEO: "Kaieteur Falls", ASU: "La Santísima Trinidad de Paraná",
    PBM: "Fort Zeelandia (Paramaribo)", MVD: "Montevideo", CCS: "Angel Falls", NAN: "Mamanuca Islands", SUV: "Suva", TRW: "South Tarawa",
    MAJ: "Majuro", PNI: "Nan Madol", INU: "Buada Lagoon", ROR: "Rock Islands", POM: "Tavurvur", APW: "Lalomanu", HIR: "Honiara",
    TBU: "Haʻamonga ʻa Maui", FUN: "Funafuti", VLI: "Mount Yasur", MFM: "Ruins of Saint Paul's", SJU: "Castillo San Felipe del Morro",
    PTP: "Îles des Saintes", FDF: "Diamond Rock", CAY: "Salvation Islands", RUN: "Piton de la Fournaise", DZA: "Mamoudzou", PPT: "Mount Otemanu",
    NOU: "Amédée Lighthouse", GUM: "Two Lovers Point", SPN: "Managaha", PPG: "National Park of American Samoa", RAR: "Muri Lagoon", IUE: "Alofi",
    AUA: "Eagle Beach", CUR: "Willemstad", SXM: "Maho Beach", BON: "Kralendijk", BDA: "Horseshoe Bay, Bermuda", GCM: "Seven Mile Beach, Grand Cayman",
    PLS: "Providenciales", STT: "Trunk Bay", EIS: "The Baths", AXA: "Sandy Ground, Anguilla", MNI: "Soufrière Hills", SBH: "Gustavia",
    SFG: "Marigot, Saint Martin", GIB: "Catalan Bay", GOH: "Nuuk", FAE: "Gásadalur", JER: "Mont Orgueil", GCI: "Castle Cornet", IOM: "Peel Castle",
    MHQ: "Kastelholm Castle", LYR: "Longyearbyen", FSP: "Saint-Pierre, Saint Pierre and Miquelon", MPN: "Stanley, Falkland Islands",
    HLE: "Jamestown, Saint Helena", WLS: "Mata Utu", NLK: "Kingston, Norfolk Island", XCH: "Flying Fish Cove",
    CCK: "West Island, Cocos (Keeling) Islands", LUN: "Victoria Falls", HRE: "Great Zimbabwe", MLE: "Malé", DAR: "Serengeti National Park",
    JTR: "Oia, Greece", DBV: "Dubrovnik", GIG: "Christ the Redeemer (statue)", SAI: "Angkor Wat", JRO: "Mount Kilimanjaro", KBV: "Ko Phi Phi Le",
    ULH: "Al-Ula", CNX: "Doi Suthep", AGP: "Alcazaba of Málaga", PSA: "Leaning Tower of Pisa", NAP: "Mount Vesuvius", OPO: "Dom Luís I Bridge",
    PMI: "Palma Cathedral", KRK: "Wawel Castle", BGO: "Bryggen", HAM: "Speicherstadt", LYS: "Basilica of Notre-Dame de Fourvière",
    TLS: "Capitole de Toulouse", MRS: "Notre-Dame de la Garde", SKG: "White Tower of Thessaloniki", SPU: "Diocletian's Palace",
    CBR: "Parliament House, Canberra", LAS: "Las Vegas Strip", DEN: "Red Rocks Park", HNL: "Waikīkī", SAN: "La Jolla", MSY: "French Quarter",
    AYT: "Düden Waterfalls", BJV: "Bodrum Castle", ESB: "Anıtkabir", ADB: "İzmir Clock Tower", TZX: "Sumela Monastery", CWL: "Cardiff Castle",
    GLA: "Kelvingrove Art Gallery and Museum", ALY: "Citadel of Qaitbay", LXR: "Luxor Temple", MBA: "Fort Jesus", HGA: "Laas Geel",
    ATQ: "Golden Temple", GOI: "Basilica of Bom Jesus", JAI: "Hawa Mahal", HGH: "West Lake", CTU: "Leshan Giant Buddha", CKG: "Hongya Cave",
    XMN: "Gulangyu", PEN: "Kek Lok Si", LGK: "Langkawi Sky Bridge", DAD: "Dragon Bridge (Da Nang)", PUS: "Haedong Yonggungsa",
    CTS: "Sapporo Clock Tower", MHD: "Imam Reza Shrine", SYZ: "Nasir-ol-Molk Mosque", IFN: "Naqsh-e Jahan Square", ALP: "Citadel of Aleppo",
    AUH: "Sheikh Zayed Grand Mosque"
  };
  /* Travel guide page for the photo row, where it isn't simply the city's name */
  var VOY = {
    JFK: "New York City", IAD: "Washington, D.C.", GEO: "Georgetown (Guyana)", GCM: "Grand Cayman", KIN: "Kingston (Jamaica)",
    BDA: "Hamilton (Bermuda)", ANU: "Antigua", GND: "St. George's", SJO: "San José (Costa Rica)", SJU: "San Juan", VVI: "Santa Cruz (city, Bolivia)",
    NAS: "Nassau", MPN: "Stanley (Falkland Islands)", RUN: "Saint-Denis (Réunion)", FSP: "Saint Pierre and Miquelon", CCK: "Cocos (Keeling) Islands",
    WLS: "Wallis and Futuna", LUX: "Luxembourg (city)", JIB: "Djibouti (city)", STT: "Saint Thomas", SFG: "Saint Martin", SXM: "Saint Martin",
    SBH: "Saint-Barthélemy", AXA: "Anguilla", PPG: "Tutuila", IUE: "Niue", DZA: "Mayotte", AUA: "Aruba", CUR: "Curaçao", TBU: "Tongatapu",
    HAH: "Comoros", HLE: "Saint Helena (island)", LOS: "Lagos City", HIR: "Guadalcanal", "Vatican City": "Rome/Vatican", JRO: "Mount Kilimanjaro",
    CRK: "Angeles (Philippines)", ULH: "Al-Ula"
  };
  var API = "https://en.wikipedia.org/api/rest_v1/page/summary/", GUIDE = "https://en.wikivoyage.org/api/rest_v1/page/media-list/";
  var mem = {}, KEY = "lay.pc2.", MONTH = 30 * 864e5;
  try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf("lay.pc.") === 0) localStorage.removeItem(k); }); } catch (e) {}   /* saved with a photo size Wikimedia no longer serves */

  /* Wikimedia only serves fixed widths: 250, 330, 500, 960, 1280 */
  function big(url, w) { return url ? url.replace(/\/(\d+)px-/, "/" + w + "px-").replace(/\?.*$/, "") : url; }
  /* the widest of those that the original photo has */
  function fit(t, o, w) { var W = o && o.width || 1e5; return W > w ? big(t, w) : W > 500 && w > 500 ? big(t, 500) : t; }
  /* not a picture of the place: flags, maps, logos, plugs, stations, embassies... */
  var SKIP = /\.(svg|gif|tiff?|pdf|og[gv]|webm)(\.png)?$|(^|[^a-z])(flags?|maps?|logos?|icons?|banners?|locator|satellite|coat of arms|collage|seal|plugs?|visa|embass(y|ies)|consulate|high commission|ambassador|airports?|airlines?|airways|airbus|boeing|aircraft|terminal|runway|bus|buses|minibus|metro|subway|trams?|trains?|railways?|stations?|stn|tube|taxis?|tickets?|roundel|plaque|ministry|police|hospital|newsdesk|screenshot|protests?|demonstration|war|bomb(ing)?|cemetery|prison|riots?)([^a-z]|$)/i;
  function plainName(u) { try { return decodeURIComponent(u.split("/").pop()).replace(/^\d+px-/, "").replace(/_/g, " "); } catch (e) { return ""; } }
  function ask(title, guess) {
    return fetch(API + encodeURIComponent(title.replace(/ /g, "_")), { headers: { "Accept": "application/json" } })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) {
        var t = j.thumbnail || j.originalimage;
        if (!t || !t.source || j.type === "disambiguation" || (guess ? SKIP : /\.svg/i).test(plainName(t.source))) throw 0;
        return { img: fit(t.source, j.originalimage, 960), thumb: fit(t.source, j.originalimage, 330), title: j.title,
          link: (j.content_urls && j.content_urls.mobile && j.content_urls.mobile.page) || ("https://en.wikipedia.org/wiki/" + encodeURIComponent(j.title)) };
      });
  }
  function get(code, name) {
    var k = (code || name || "").trim(); if (!k) return Promise.reject();
    if (mem[k]) return mem[k];
    try {
      var c = JSON.parse(localStorage.getItem(KEY + k) || "null");
      if (c && Date.now() - c.at < MONTH) return (mem[k] = Promise.resolve(c));
    } catch (e) {}
    var first = SPOT[k] ? ask(SPOT[k]) : Promise.reject();
    mem[k] = first.catch(function () { return name ? ask(name, true) : Promise.reject(); }).then(function (p) {
      p.at = Date.now(); p.spot = !!SPOT[k] && p.title !== name;
      try { localStorage.setItem(KEY + k, JSON.stringify(p)); } catch (e) {}
      return p;
    });
    mem[k].catch(function () { delete mem[k]; });
    return mem[k];
  }

  /* All the photos of a place: its landmark first, then the pictures in its Wikivoyage travel guide */
  var places = {};
  function place(d) {
    var k = d.code || d.name + "-" + d.cc, title = VOY[d.code || d.name] || d.name;
    if (places[k]) return places[k];
    try {
      var c = JSON.parse(localStorage.getItem(KEY + "all." + k) || "null");
      if (c && Date.now() - c.at < MONTH) return (places[k] = Promise.resolve(c.l));
    } catch (e) {}
    var full = true;
    var head = get(d.code, d.name).then(function (p) { return [{ img: p.img, t: p.title, l: p.link, by: "Wikipedia" }]; }).catch(function () { return []; });
    var rest = fetch(GUIDE + encodeURIComponent(title.replace(/ /g, "_")), { headers: { "Accept": "application/json" } })
      .then(function (r) { if (r.status === 404) return { items: [] }; if (!r.ok) throw 0; return r.json(); })
      .then(function (j) {
        return (j.items || []).map(function (i) {
          var s = i.srcset || [], u = s[0] && s[0].src ? "https:" + s[0].src.replace(/^https?:/, "") : "", file = String(i.title || "").replace(/^File:/, "").replace(/_/g, " ");
          var cap = i.caption && i.caption.text ? String(i.caption.text).replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim() : "";
          if (i.type !== "image" || !/^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//.test(u) || SKIP.test(file) || SKIP.test(cap)) return null;
          return { img: big(u, s[1] ? 960 : 500), t: cap.length > 90 ? cap.slice(0, 88).replace(/[\s,;:.]+\S*$/, "") + "…" : cap || d.name, l: "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(file.replace(/ /g, "_")), by: "Wikimedia" };
        }).filter(Boolean);
      }).catch(function () { full = false; return []; });
    places[k] = Promise.all([head, rest]).then(function (r) {
      var l = r[0].concat(r[1]).slice(0, 10);
      if (!l.length) throw 0;
      if (full && r[0].length) try { localStorage.setItem(KEY + "all." + k, JSON.stringify({ at: Date.now(), l: l })); } catch (e) {} else delete places[k];
      return l;
    });
    places[k].catch(function () { delete places[k]; });
    return places[k];
  }

  /* A row of photos to swipe through. Each photo loads when it is about to come into view. add() puts more at the end. */
  function row(box, d, list, stamp) {
    var rail = document.createElement("div"); rail.className = "pc-rail"; rail.tabIndex = 0; rail.setAttribute("role", "group"); rail.setAttribute("aria-label", "Photos of " + d.name + ". Swipe for more.");
    var count = document.createElement("span"); count.className = "pc-count"; count.setAttribute("aria-hidden", "true");
    var seen = {};
    function slide(p) {
      var n = plainName(p.img).toLowerCase(); if (seen[n]) return; seen[n] = true;
      var first = stamp && !rail.children.length, f = document.createElement("figure"); f.className = "pc-slide" + (first ? " first" : "");
      f.innerHTML = '<img decoding="async"><figcaption>' + (first ? '<span class="pc-from"></span>' : "") + '<b class="pc-what"></b></figcaption><a class="pc-credit" target="_blank" rel="noopener"></a>'
        + (first ? '<span class="pc-stamp" aria-hidden="true"><b></b></span>' : "");
      var img = f.querySelector("img"), a = f.querySelector(".pc-credit"), small = (p.small || []).slice();
      if (first) { f.querySelector(".pc-from").textContent = "Postcard from " + d.name; f.querySelector(".pc-stamp b").textContent = d.code || (d.cc || "").toUpperCase() || "★"; }
      f.querySelector(".pc-what").textContent = p.t; a.textContent = "Photo: " + p.by; a.href = p.l;
      img.alt = p.t + ", " + d.name; img.dataset.src = p.img;
      img.onload = function () { f.classList.add("in"); };
      img.onerror = function () { if (small.length) { img.src = small.shift(); return; } if (f.parentNode) f.parentNode.removeChild(f); tell(); };
      rail.appendChild(f);
    }
    function load(f) { var m = f && f.querySelector("img"); if (m && m.dataset.src) { m.src = m.dataset.src; delete m.dataset.src; } }
    function tell() {
      var l = rail.children, n = l.length, i = 0, best = 1e9;
      box.hidden = !n; if (!n) return;
      for (var j = 0; j < n; j++) { var g = Math.abs(l[j].offsetLeft - l[0].offsetLeft - rail.scrollLeft); if (g < best) { best = g; i = j; } }
      if (n > 1 && rail.scrollLeft > 4 && rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 4) i = n - 1;
      load(l[i]); load(l[i + 1]); count.textContent = i + 1 + "/" + n; count.hidden = n < 2; rail.classList.toggle("one", n < 2);
    }
    function add(more) { more.forEach(slide); tell(); }
    var wait = 0; rail.addEventListener("scroll", function () { if (!wait) wait = requestAnimationFrame(function () { wait = 0; tell(); }); }, { passive: true });
    box.replaceChildren(rail, count); box.hidden = false; add(list);
    return { add: add };
  }

  /* Where next: the postcards under the trip card */
  var seq = 0;
  function today(d) {
    var box = document.getElementById("postcard"); if (!box || !d) return;
    var k = d.code || d.name + "-" + d.cc; if (box.dataset.k === k && !box.hidden) return;
    var my = ++seq; if (box.dataset.k !== k) box.hidden = true;
    place(d).then(function (l) { if (my !== seq) return; box.dataset.k = k; row(box, d, l, true); })
      .catch(function () { if (my === seq) box.hidden = true; });
  }

  /* Any element with data-pc="CODE" data-pcn="City" gets that place's photo as its background */
  function fill(root) {
    (root || document).querySelectorAll("[data-pc],[data-pcn]").forEach(function (el) {
      if (el.dataset.pcDone) return; el.dataset.pcDone = "1";
      get(el.dataset.pc, el.dataset.pcn).then(function (p) {
        var im = new Image();
        im.onload = function () { el.style.backgroundImage = "url(\"" + p.thumb.replace(/"/g, "%22") + "\")"; el.classList.add("in"); };
        im.src = p.thumb;
      }).catch(function () {});
    });
  }
  window.LayoverPostcard = { today: today, fill: fill, get: get, place: place, row: row };
})();
