/* Learn Alone — Offline Service Worker (PWA) */
const CACHE_NAME = "learn-alone-v47";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./static/favicon.svg",
  "./static/icon-192.png",
  "./static/icon-512.png",
  "./static/styles.css?v=47",
  "./static/study.css?v=47",
  "./static/solution-guide.css?v=47",
  "./static/lake.svg?v=47",
  "./static/curve.svg?v=47",
  "./static/vectors.svg?v=47",
  "./static/js/practice.js?v=47",
  "./content/manifest.js?v=47",
  "./content/manifest.json",
  "./static/js/api.js?v=47",
  "./static/js/backup.js?v=47",
  "./static/js/concept_graph.js?v=47",
  "./static/js/content_hydrator.js?v=47",
  "./static/js/dashboard.js?v=47",
  "./static/js/example_generators.js?v=47",
  "./static/js/exercises_view.js?v=47",
  "./static/js/exam_view.js?v=47",
  "./static/js/extras.js?v=47",
  "./static/js/highlighter.js?v=47",
  "./static/js/icons.js?v=47",
  "./static/js/lesson_view.js?v=47",
  "./static/js/main.js?v=47",
  "./static/js/mistakes_view.js?v=47",
  "./static/js/motion_clock.js?v=47",
  "./static/js/new_modal.js?v=47",
  "./static/js/renderer.js?v=47",
  "./static/js/schema.js?v=47",
  "./static/js/scratchpad.js?v=47",
  "./static/js/scrubbable.js?v=47",
  "./static/js/search_palette.js?v=47",
  "./static/js/settings_modal.js?v=47",
  "./static/js/srs.js?v=47",
  "./static/js/subjects.js?v=47",
  "./static/js/subject_view.js?v=47",
  "./static/js/theory_panel.js?v=47",
  "./static/js/ui_engine.js?v=47",
  "./static/js/webgl_engine.js?v=47"
];

const CACHEABLE_EXTERNAL_HOSTS = new Set([
  "cdn.jsdelivr.net",
  "fonts.googleapis.com",
  "fonts.gstatic.com"
]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        APP_SHELL.map((url) =>
          fetch(url, { cache: "no-cache" })
            .then((resp) => (resp && resp.ok && resp.type === "basic" ? cache.put(url, resp) : null))
            .catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith("learn-alone-") && k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  const sameOrigin = url.origin === self.location.origin;
  const cacheableCdn = CACHEABLE_EXTERNAL_HOSTS.has(url.hostname);
  if (!sameOrigin && !cacheableCdn) return;

  const isHtmlNav =
    sameOrigin &&
    (req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("/index.html"));
  const isDynamicJson =
    sameOrigin &&
    ((url.pathname.includes("/content/") && url.pathname.endsWith(".json")) ||
      url.pathname.endsWith("/manifest.json"));
  const isCacheFirstAsset =
    cacheableCdn ||
    (sameOrigin &&
      (url.search.includes("v=") ||
        /\.(js|css|svg|png|jpg|jpeg|webp|ico|woff2?)$/i.test(url.pathname)));

  // Strategy 1: Network-First for HTML shell, manifest, and dynamic lesson/exam JSON
  if (isHtmlNav || isDynamicJson) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const networkResp = await fetch(req, { cache: "no-cache" });
          if (networkResp && networkResp.ok) {
            try {
              await cache.put(req, networkResp.clone());
            } catch {
              // ignore storage quota errors
            }
          }
          return networkResp;
        } catch {
          const cached = await cache.match(req, { ignoreSearch: isHtmlNav });
          if (cached) return cached;
          if (isHtmlNav) {
            const fallback = (await cache.match("./index.html")) || (await cache.match("./"));
            if (fallback) return fallback;
          }
          return new Response("Offline — nội dung này chưa được lưu đệm trên thiết bị.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })
    );
    return;
  }

  // Strategy 2: Cache-First for versioned JS/CSS/icons/fonts & immutable CDNs (KaTeX/fonts)
  if (isCacheFirstAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: false });
        if (cached) return cached;
        try {
          const networkResp = await fetch(req);
          const safeToCache = cacheableCdn
            ? Boolean(networkResp && (networkResp.ok || networkResp.type === "opaque"))
            : Boolean(networkResp && networkResp.ok && networkResp.type === "basic");
          if (safeToCache) {
            try {
              await cache.put(req, networkResp.clone());
            } catch {
              // ignore storage quota errors
            }
          }
          return networkResp;
        } catch {
          return new Response("Offline — tài nguyên tĩnh chưa được lưu đệm.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })
    );
  }
});
