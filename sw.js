// Service worker: makes the game installable and playable offline.
// Network-first, so a new deploy is picked up straight away; the cache is the fallback when offline.
const CACHE = "defender-v13";
const CORE = [
  "./",
  "index.html",
  "game.js",
  "soldier-rig.js", "vehicle-rig.js", "prop-rig.js",
  "sfx.js",
  "three.min.js",
  "manifest.webmanifest",
  "assets/fire.mp3",
  "assets/explosion.mp3",
  "assets/icon.svg",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/icon-maskable-512.png",
  "assets/apple-touch-icon.png",
  "assets/favicon-32.png",
  "assets/poster-face.jpg",
  "assets/levels/lv1.jpg", "assets/levels/lv2.jpg", "assets/levels/lv3.jpg", "assets/levels/lv4.jpg", "assets/levels/lv5.jpg"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("index.html")))
  );
});
