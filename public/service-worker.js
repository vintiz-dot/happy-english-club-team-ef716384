const CACHE_NAME = "happy-class-mate-v1";
const ASSETS_TO_CACHE = [
  "/",
  "/index.html",
  "/favicon.ico",
  "/placeholder.svg",
  "/images/hec_logo.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png"
];

// Install Event
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log("[Service Worker] Caching App Shell and static assets");
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// Activate Event
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          // "hec-*" caches belong to app features, not to this worker: the voice points model
          // (hec-voiceprint-v1, 26.5 MB) is downloaded once and must survive a worker update.
          if (cache !== CACHE_NAME && !cache.startsWith("hec-")) {
            console.log("[Service Worker] Deleting old cache:", cache);
            return caches.delete(cache);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch Event
self.addEventListener("fetch", (event) => {
  // Only handle GET requests
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  // Skip supabase and database endpoints
  if (url.hostname.includes("supabase.co")) {
    return;
  }

  // Skip the file service on this site's own address (5 Dec 2026): recordings, homework videos and course media
  // are not app shell and must never be kept in this cache.
  if (url.pathname.startsWith("/hec-files/")) {
    return;
  }

  // Handle SPA client-side routing (Navigation Mode)
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(() => {
        console.log("[Service Worker] Serving /index.html as offline fallback");
        return caches.match("/index.html");
      })
    );
    return;
  }

  // Stale-While-Revalidate caching strategy for static resources
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        // Fetch a fresh version in the background to update the cache
        fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse.status === 200) {
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(event.request, networkResponse);
              });
            }
          })
          .catch(() => {
            // Ignore offline/network failures during background refresh
          });
        return cachedResponse;
      }

      // If not in cache, fetch from network and cache
      return fetch(event.request)
        .then((networkResponse) => {
          // Verify valid response before caching
          if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== "basic") {
            return networkResponse;
          }

          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });

          return networkResponse;
        })
        .catch(() => {
          // Image assets offline fallback
          if (event.request.url.match(/\.(jpe?g|png|gif|svg|ico)$/i)) {
            return caches.match("/placeholder.svg");
          }
        });
    })
  );
});

// Phone alerts for parents (owner, 9 Dec 2026; edge function parent-push). A new approved lesson report arrives as a
// push; the alert opens the child's page (/r/<token>) on this site. Only this site's own pages are opened.
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = {}; }
  const title = typeof d.title === "string" && d.title ? d.title : "Happy English Club";
  event.waitUntil(self.registration.showNotification(title, {
    body: typeof d.body === "string" ? d.body : "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: typeof d.tag === "string" ? d.tag : undefined,
    data: { url: typeof d.url === "string" ? d.url : "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let target;
  try { target = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin); } catch (e) { return; }
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url === target.href && "focus" in c) return c.focus();
      }
      return self.clients.openWindow(target.href);
    })
  );
});
