/* Cookieless audience measurement for layoverlogbook.github.io.
   Sends one anonymous record per page view to the site's own Supabase database:
   the page path, the referring website (domain only), the browser language (2 letters),
   the type of device, and whether this view started a visit.
   and how long the page stayed on screen.
   No cookies, no IP address, no identifier, nothing shared with third parties.
   Also notes whether the page was opened as an installed app, and marks the first open of each install.
   Respects "Do Not Track" and "Global Privacy Control". */
(function () {
  try {
    if (navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl) return;
    if (!/(^|\.)(github\.io|layoverlogbook\.com)$/.test(location.hostname)) return; // only the live site, never local tests
    if (/bot|crawl|spider|headless|lighthouse/i.test(navigator.userAgent)) return;
    // The owner's own visits don't count: a device is marked once she signs in as the owner or opens her private /admin page.
    try {
      if (/(^|\/)admin(\/|\.html|$)/.test(location.pathname) || /[?&](admin|owner)\b/.test(location.search)) localStorage.setItem("lv_me", "1");
      // signed in on this phone or computer with either of the owner's two accounts (any page of the site)
      var me = JSON.parse(localStorage.getItem("lay.session") || "null"), uid = me && me.user && me.user.id;
      if (uid === "fe7fdf52-55b1-4dac-b2bd-3aafe479b3cf" || uid === "8a3644fa-9a14-47d0-8efe-17fee8c638c9") localStorage.setItem("lv_me", "1");
      if (localStorage.getItem("lv_me") === "1" || localStorage.getItem("lay.ownerDevice") === "1") return;
    } catch (e) {}

    var entry = false;
    try { if (!sessionStorage.getItem("lv")) { entry = true; sessionStorage.setItem("lv", "1"); } } catch (e) { entry = true; }

    var ref = null;
    try { if (document.referrer) { var h = new URL(document.referrer).hostname; if (h !== location.hostname) ref = h; } } catch (e) {}

    var w = Math.min(screen.width || 0, screen.height || 0) || window.innerWidth;
    var device = w < 600 ? "phone" : w < 1024 && (navigator.maxTouchPoints || 0) > 0 ? "tablet" : "desktop";

    // Opened as an installed app (home screen, Android app or desktop app)? The first open of each install is marked once.
    var app = null;
    try {
      if (/LayoverLogbookAndroid/.test(navigator.userAgent)) app = "android";
      else if (/Electron/.test(navigator.userAgent)) app = "desktop";
      else if (navigator.standalone || matchMedia("(display-mode: standalone)").matches) app = "home_screen";
    } catch (e) {}
    var install = false;
    if (app) { try { if (!localStorage.getItem("lv_inst")) { install = true; localStorage.setItem("lv_inst", "1"); } } catch (e) {} }

    var body = JSON.stringify({
      p_path: location.pathname,
      p_ref: ref,
      p_lang: (navigator.language || "").slice(0, 2).toLowerCase(),
      p_device: device,
      p_entry: entry,
      p_app: app,
      p_install: install
    });
    var url = "https://zzgtxastnmxzffygdkrg.supabase.co/rest/v1/rpc/track_view";
    var key = "sb_publishable_zdlCSLo3OOHr7GdWQmCHng_hpQCiYT-"; // public key, safe in the browser
    var headers = { "Content-Type": "application/json", apikey: key };
    // Time on page: only the seconds the page is actually on screen, sent when it is hidden or closed.
    var viewId = null, shown = 0, since = document.visibilityState === "visible" ? Date.now() : 0, sent = 0;
    function secs() { return Math.round((shown + (since ? Date.now() - since : 0)) / 1000); }
    function sendTime() {
      var s = secs();
      if (!viewId || s < 1 || s === sent) return;
      sent = s;
      try {
        fetch("https://zzgtxastnmxzffygdkrg.supabase.co/rest/v1/rpc/track_time", {
          method: "POST", keepalive: true, credentials: "omit", headers: headers,
          body: JSON.stringify({ p_id: viewId, p_secs: s })
        }).catch(function () {});
      } catch (e) {}
    }
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") { if (since) { shown += Date.now() - since; since = 0; } sendTime(); }
      else if (!since) since = Date.now();
    });
    window.addEventListener("pagehide", function () { if (since) { shown += Date.now() - since; since = 0; } sendTime(); });
    setInterval(sendTime, 60000); // long visits are saved as they go, in case the phone kills the page

    fetch(url, {
      method: "POST", keepalive: true, credentials: "omit",
      headers: headers,
      body: body
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (id) { if (typeof id === "number") viewId = id; }).catch(function () {});
  } catch (e) {}
})();
