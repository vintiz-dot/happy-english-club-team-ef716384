// v2 (9 Dec 2026): v1 caches could hold a web page saved under a script's address (a network filter's page, or the
// site's "page not found" page, both answered 200). The app then asked for that script, got the page, and reloaded
// without end (Mars, 9 Dec). A new name drops every v1 cache when this worker takes over.
// v3 (11 Dec 2026): new app icons under the same addresses (/icons/icon-192.png, -512); a new name drops the old
// copies so the browser's icon check sees the new pictures, not the cached ones.
// v7 (31 Dec 2026): save only the app's own start page (/ or /index.html), never parent report (/r/...) or Reception
// TV (/reception-tv/...) pages, and never erase an old offline cache unless the new shell is cached or reachable.
const CACHE_NAME = "happy-class-mate-v7";

function isStartPagePath(pathname) {
  return pathname === "/" || pathname === "/index.html";
}

function isPrivateOrStandalonePath(pathname) {
  return (
    pathname === "/r" ||
    pathname.startsWith("/r/") ||
    pathname.startsWith("/r-manifest/") ||
    pathname === "/reception-tv" ||
    pathname.startsWith("/reception-tv/")
  );
}

function isPrivateCacheControl(response) {
  const cc = ((response && response.headers && response.headers.get("cache-control")) || "").toLowerCase();
  return cc.includes("no-store") || cc.includes("private");
}

// Is this response what the request asked for? A script or style sheet that comes back as a web page is never kept
// and never served from the cache.
function fitsRequest(request, response) {
  if (!response) return false;
  const type = (response.headers.get("content-type") || "").toLowerCase();
  const path = new URL(request.url).pathname;
  if (/\.(m?js)$/i.test(path)) return type.includes("javascript");
  if (/\.css$/i.test(path)) return type.includes("css");
  if (/\.(png|jpe?g|gif|svg|ico|webp|avif)$/i.test(path)) return !type.includes("html");
  if (/\.(woff2?|ttf|otf)$/i.test(path)) return !type.includes("html");
  if (type.includes("html") && !isStartPagePath(path)) return false;
  return true;
}
const ASSETS_TO_CACHE = [
  "/",
  "/index.html",
  "/favicon.ico",
  "/placeholder.svg",
  "/images/hec_logo.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-192.png",
  "/icons/icon-maskable-512.png",
  "/apple-touch-icon.png"
];

async function canClearOldCaches() {
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return false;
    }
    const current = await caches.open(CACHE_NAME);
    if (current && typeof current.match === "function") {
      const shell = await current.match("/index.html");
      if (shell) return true;
    }
    const probe = await fetch("/index.html?__hec_online=1", {
      method: "HEAD",
      cache: "no-store",
      credentials: "same-origin",
    });
    return !!(probe && probe.status >= 200 && probe.status < 300);
  } catch {
    return false;
  }
}

// Install Event
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        console.log("[Service Worker] Caching App Shell and static assets");
        return cache.addAll(ASSETS_TO_CACHE);
      })
      .then(() => self.skipWaiting())
  );
});

// Activate Event
self.addEventListener("activate", (event) => {
  event.waitUntil(
    canClearOldCaches()
      .then((safeToClear) => {
        if (!safeToClear) return;
        return caches.keys().then((cacheNames) => {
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
        });
      })
      .then(() => self.clients.claim())
  );
});

// Fetch Event
self.addEventListener("fetch", (event) => {
  // Only handle GET requests
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  // Explicit live-connection probe from chunkReload / service worker: always hit the real network.
  if (url.searchParams.has("__hec_online")) {
    return;
  }

  // Skip supabase and database endpoints
  if (url.hostname.includes("supabase.co") || url.pathname.startsWith("/sb/")) {
    return;
  }

  // Skip the file service on this site's own address (5 Dec 2026): recordings, homework videos and course media
  // are not app shell and must never be kept in this cache.
  if (url.pathname.startsWith("/hec-files/")) {
    return;
  }

  // Skip the voice points listening model (10 Dec 2026): 6 MB that the app keeps in its own cache
  // ("hec-voice-kws-v1"); kept here too it would be stored twice and fetched again on every visit.
  if (url.pathname.startsWith("/voice-kws/")) {
    return;
  }

  // Skip Pinky's offline speech and voiceprint models: cached once in their own "hec-*" CacheStorage.
  if (url.pathname.startsWith("/models/") || url.pathname.startsWith("/vendor/")) {
    return;
  }

  // Skip calendar links (11 Dec 2026, /cal/<token> and /cal/<token>.ics): a person's lessons are not app shell, and a
  // kept copy would go on saying a stopped link still works.
  if (url.pathname.startsWith("/cal/")) {
    return;
  }

  // Never cache or serve the app's offline copy for a child's private report page (/r/<token>, /r-manifest/<token>)
  // or the Reception TV display (/reception-tv/...).
  if (isPrivateOrStandalonePath(url.pathname)) {
    return;
  }

  // Handle SPA client-side routing (Navigation Mode): revalidate HTML against the network so a newly deployed
  // bundle's index.html is picked up immediately instead of reading stale HTML from the browser's HTTP disk cache.
  // Save ONLY the app's own start page (/ or /index.html), never report, TV or other standalone HTML pages.
  if (event.request.mode === "navigate") {
    if (/\.html?$/i.test(url.pathname) && !isStartPagePath(url.pathname)) {
      return;
    }
    const navReq =
      typeof Request === "function"
        ? new Request(event.request.url, { cache: "no-cache", credentials: "same-origin" })
        : event.request;
    event.respondWith(
      fetch(navReq)
        .then((res) => {
          if (
            isStartPagePath(url.pathname) &&
            res &&
            res.status === 200 &&
            (res.headers.get("content-type") || "").toLowerCase().includes("html") &&
            !isPrivateCacheControl(res)
          ) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/index.html", copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => {
          console.log("[Service Worker] Serving /index.html as offline fallback");
          return caches.match("/index.html");
        })
    );
    return;
  }

  // Stale-While-Revalidate caching strategy for static resources
  event.respondWith(
    caches.match(event.request).then((cached) => {
      let cachedResponse = cached;
      if (cachedResponse && !fitsRequest(event.request, cachedResponse)) {
        // A bad copy (a web page kept under a script's address): drop it and go to the network.
        caches.open(CACHE_NAME).then((cache) => cache.delete(event.request));
        cachedResponse = undefined;
      }
      if (cachedResponse) {
        // Fetch a fresh version in the background to update the cache
        fetch(event.request)
          .then((networkResponse) => {
            if (
              networkResponse &&
              networkResponse.status === 200 &&
              !isPrivateCacheControl(networkResponse) &&
              fitsRequest(event.request, networkResponse)
            ) {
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

      // If not in cache, fetch from network and cache.
      // Self-heal poisoned browser HTTP disk cache entries: if an asset request (.js/.css/image/font) comes back as
      // text/html from the browser's HTTP cache (e.g. cached during a deploy transition), re-fetch once with
      // `cache: "reload"` to bypass and overwrite the poisoned HTTP cache entry with the real asset.
      return fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && !fitsRequest(event.request, networkResponse)) {
            const reloadReq =
              typeof Request === "function"
                ? new Request(event.request.url, {
                    cache: "reload",
                    mode: event.request.mode === "navigate" ? "same-origin" : event.request.mode,
                    credentials: event.request.credentials,
                  })
                : event.request;
            return fetch(reloadReq);
          }
          return networkResponse;
        })
        .then((networkResponse) => {
          // Verify valid response before caching
          if (
            !networkResponse ||
            networkResponse.status !== 200 ||
            networkResponse.type !== "basic" ||
            isPrivateCacheControl(networkResponse) ||
            !fitsRequest(event.request, networkResponse)
          ) {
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
