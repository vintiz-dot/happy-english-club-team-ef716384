// The app itself, imported by src/main.tsx (C16, KNOWN_ISSUES A41): on the sign-in page once its HTML first paint is
// on screen, everywhere else at once (the head script has already preloaded this file and what it imports).
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(<App />);

// Register Service Worker for PWA (Production only), on the page's load event as before. Its install downloads the
// shell's icons and index.html (about 200 kB). This module can arrive after that event (the sign-in page imports it
// after its first paint): then a few seconds later, so the install never competes with the page's own chunks (on a
// 1.6 Mb/s line it cost the bare address about a second).
const SW_DELAY_AFTER_LOAD_MS = 5000;
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  const register = () => {
    navigator.serviceWorker
      .register("/service-worker.js")
      .then((registration) => {
        console.log("ServiceWorker registered successfully with scope: ", registration.scope);
      })
      .catch((err) => {
        console.log("ServiceWorker registration failed: ", err);
      });
  };
  if (document.readyState === "complete") window.setTimeout(register, SW_DELAY_AFTER_LOAD_MS);
  else window.addEventListener("load", register);
}
