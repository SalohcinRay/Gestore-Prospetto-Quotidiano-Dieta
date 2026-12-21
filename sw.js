const CACHE_NAME = "segnapunti-cache-v1.7.0";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./cards.js",
  "./app.js",
  "./manifest.json",
  "./icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        CORE_ASSETS.map((url) =>
          fetch(url, { cache: "no-store" }).then((res) => {
            if (res && res.ok) return cache.put(url, res);
          })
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
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function fetchFreshWithTimeout(req, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    fetch(req.url, {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin"
    })
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (
    url.hostname.includes("google.com") ||
    url.hostname.includes("googleusercontent.com")
  ) {
    return;
  }

  // Immagini e font: istantanei dalla memoria locale
  if (/\.(png|jpg|jpeg|svg|webp|ico|woff2?)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200 && url.origin === self.location.origin) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          }
          return res;
        });
      })
    );
    return;
  }

  // Codice (HTML, CSS, JS): prova la rete fresca entro 2.5s, altrimenti usa la copia offline
  event.respondWith(
    fetchFreshWithTimeout(req, 2500)
      .then((res) => {
        if (res && res.status === 200 && url.origin === self.location.origin) {
          const clone = res.clone();
          const cleanUrl = url.origin + url.pathname;
          caches.open(CACHE_NAME).then((c) => {
            c.put(req, clone.clone());
            c.put(cleanUrl, clone);
          });
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req))
      )
  );
});