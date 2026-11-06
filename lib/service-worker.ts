import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

/**
 * Registers the service worker (public build only — see scripts/build-web.mjs
 * and scripts/service-worker.js). The service worker keeps a copy of the app
 * on the device so it opens without internet.
 *
 * When a new version is deployed, the browser downloads it in the background;
 * `useUpdateReady()` then becomes true so we can offer a reload.
 */

let updateReady = false;
const listeners = new Set<() => void>();

function setUpdateReady() {
  updateReady = true;
  listeners.forEach((listener) => listener());
}

export function registerServiceWorker() {
  if (
    Platform.OS !== "web" ||
    __DEV__ ||
    typeof navigator === "undefined" ||
    !("serviceWorker" in navigator)
  ) {
    return;
  }

  // If a service worker already controls the page, a later "controllerchange"
  // means a new version took over. (On the very first visit there is none.)
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController) setUpdateReady();
  });

  navigator.serviceWorker
    .register("/sw.js")
    .then((registration) => {
      // Installed apps can stay open for days; check for a new version
      // whenever the app is brought back to the foreground.
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          registration.update().catch(() => {});
        }
      });
    })
    .catch((error) => console.warn("Service worker registration failed:", error));

  // Ask the browser not to clear our saved data when storage runs low.
  navigator.storage?.persist?.().catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => updateReady,
    () => false
  );
}
