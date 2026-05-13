const CACHE_NAME = "simbolos-v1";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/simbolos.html",
  "/download.html",
  "/UnicodeData.txt",
  "/icon-192.png",
  "/icon-512.png",
  "/manifest.json",
  "/fonts/syne-variable.ttf",
  "/fonts/dm-mono-regular.ttf",
  "/fonts/noto-music.ttf",
  "/fonts/noto-sans-math.ttf",
  "/fonts/noto-sans-symbols.ttf",
  "/fonts/noto-sans-symbols2.ttf",
  "/fonts/noto-emoji.ttf",
  "/fonts/noto-sans.ttf",
  "/fonts/stix-two-math.ttf",
];

// Fuentes y recursos externos que cacheamos en runtime
const FONT_DOMAINS = [
  "fonts.googleapis.com",
  "fonts.gstatic.com",
];

// ── INSTALL: precachear assets estáticos ────────────────────
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Cachear lo que esté disponible, ignorar fallos individuales
      return Promise.allSettled(
        STATIC_ASSETS.map((url) =>
          cache.add(url).catch((e) => console.warn("[SW] No se pudo cachear:", url, e))
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// ── ACTIVATE: limpiar caches viejos ─────────────────────────
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => {
            console.log("[SW] Eliminando cache viejo:", key);
            return caches.delete(key);
          })
      )
    ).then(() => self.clients.claim())
  );
});

// ── FETCH: estrategia cache-first para assets, network-first para HTML ──
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Ignorar peticiones no-GET
  if (event.request.method !== "GET") return;

  // Fuentes de Google: cache-first con fallback de red
  if (FONT_DOMAINS.some((d) => url.hostname.includes(d))) {
    event.respondWith(cacheFirst(event.request));
    return;
  }

  // UnicodeData.txt: cache-first (es grande y no cambia)
  if (url.pathname.endsWith("UnicodeData.txt")) {
    event.respondWith(cacheFirst(event.request));
    return;
  }

  // HTML principal: network-first para tener siempre la última versión
  if (url.pathname.endsWith(".html") || url.pathname === "/" || url.pathname.endsWith("/")) {
    event.respondWith(networkFirst(event.request));
    return;
  }

  // Imágenes e iconos: cache-first
  if (/\.(png|jpg|jpeg|webp|svg|ico)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(event.request));
    return;
  }

  // Todo lo demás: stale-while-revalidate
  event.respondWith(staleWhileRevalidate(event.request));
});

// ── ESTRATEGIAS ─────────────────────────────────────────────

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return new Response("Sin conexión y sin caché.", { status: 503 });
  }
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    return cached || new Response("Sin conexión.", { status: 503 });
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);

  const fetchPromise = fetch(request).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => null);

  return cached || (await fetchPromise) || new Response("Sin conexión.", { status: 503 });
}

// ── MENSAJE desde la app: forzar update ─────────────────────
self.addEventListener("message", (event) => {
  if (event.data === "skipWaiting") self.skipWaiting();
});
