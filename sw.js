/* Learn Alone — Offline Service Worker (PWA) */
const CACHE_NAME = "learn-alone-v28";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./static/favicon.svg",
  "./static/icon-192.png",
  "./static/icon-512.png",
  "./static/styles.css?v=28",
  "./content/manifest.js?v=28",
  "./content/manifest.json",
  "./static/js/api.js?v=28",
  "./static/js/backup.js?v=28",
  "./static/js/concept_graph.js?v=28",
  "./static/js/content_hydrator.js?v=28",
  "./static/js/dashboard.js?v=28",
  "./static/js/example_generators.js?v=28",
  "./static/js/exercises_view.js?v=28",
  "./static/js/exam_view.js?v=28",
  "./static/js/extras.js?v=28",
  "./static/js/highlighter.js?v=28",
  "./static/js/icons.js?v=28",
  "./static/js/lesson_view.js?v=28",
  "./static/js/main.js?v=28",
  "./static/js/mistakes_view.js?v=28",
  "./static/js/motion_clock.js?v=28",
  "./static/js/new_modal.js?v=28",
  "./static/js/renderer.js?v=28",
  "./static/js/schema.js?v=28",
  "./static/js/scratchpad.js?v=28",
  "./static/js/scrubbable.js?v=28",
  "./static/js/search_palette.js?v=28",
  "./static/js/settings_modal.js?v=28",
  "./static/js/srs.js?v=28",
  "./static/js/subjects.js?v=28",
  "./static/js/subject_view.js?v=28",
  "./static/js/ui_engine.js?v=28",
  "./static/js/webgl_engine.js?v=28"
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
            .then((resp) => (resp && resp.ok ? cache.put(url, resp) : null))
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

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        const networkResp = await fetch(req);
        if (networkResp && (networkResp.ok || networkResp.type === "opaque")) {
          try {
            await cache.put(req, networkResp.clone());
          } catch {
            // ignore storage quota errors
          }
        }
        return networkResp;
      } catch {
        const cached = await cache.match(req, { ignoreSearch: false });
        if (cached) return cached;
        if (sameOrigin && req.mode === "navigate") {
          const fallback = (await cache.match("./index.html")) || (await cache.match("./"));
          if (fallback) return fallback;
        }
        return new Response("Offline — nội dung này chưa được lưu đệm trên thiết bị.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }
    })
  );
});
