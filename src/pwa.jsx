import React, { useEffect, useRef, useState } from "react";
import { Download, Maximize, Share, X } from "lucide-react";

if (
  import.meta.env.PROD &&
  import.meta.env.MODE !== "android" &&
  "serviceWorker" in navigator
) {
  navigator.serviceWorker
    .register("/sw.js", { updateViaCache: "none" })
    .catch((error) => console.warn("Offline support unavailable", error));
}

// Keep only a completed catalog. Never return saved odds as a live API response.
const snapshotCache = "marketlens-catalog-v3";
const snapshotKey = "/api/markets?catalog=complete";
export async function saveSnapshot(items, updated, scope) {
  try {
    const cache = await caches.open(snapshotCache);
    await cache.put(
      snapshotKey,
      new Response(JSON.stringify({ items, updated, scope })),
    );
  } catch {
    /* Browsing can continue without persistent storage. */
  }
}
export async function readSnapshot() {
  try {
    const response = await caches.match(snapshotKey, {
      cacheName: snapshotCache,
    });
    const data = await response?.json();
    if (Array.isArray(data?.items) && data.scope && data.updated)
      return data;
  } catch {
    /* No usable snapshot. */
  }
}

export function usePhone() {
  const [phone, setPhone] = useState(
    () => matchMedia("(max-width: 750px)").matches,
  );
  useEffect(() => {
    const media = matchMedia("(max-width: 750px)");
    const sync = () => setPhone(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return phone;
}

export function Sheet({ title, children, close }) {
  const ref = useRef();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="sheet-body">
        <div className="sheet-title">
          <strong>{title}</strong>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Install() {
  const [installed, setInstalled] = useState(
    () =>
      import.meta.env.MODE === "android" ||
      navigator.standalone ||
      matchMedia("(display-mode: standalone), (display-mode: fullscreen)")
        .matches,
  );
  const [cannotExpand, setCannotExpand] = useState(false);
  const [help, setHelp] = useState(false);
  const prompt = useRef();
  useEffect(() => {
    function ready(event) {
      if (matchMedia("(max-width:750px)").matches) event.preventDefault();
      prompt.current = event;
    }
    function complete() {
      setInstalled(true);
      setHelp(false);
    }
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", complete);
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", complete);
    };
  }, []);
  // Older Android home-screen installs can retain their previous standalone mode.
  if (installed) {
    if (
      import.meta.env.MODE === "android" ||
      cannotExpand ||
      !document.fullscreenEnabled ||
      !matchMedia("(display-mode: standalone)").matches
    )
      return null;
    return (
      <button
        className="icon expand-screen"
        aria-label="Enter fullscreen"
        title="Enter fullscreen"
        onClick={() =>
          document.documentElement
            .requestFullscreen()
            .catch(() => setCannotExpand(true))
        }
      >
        <Maximize />
      </button>
    );
  }
  async function install() {
    const event = prompt.current;
    if (event) {
      prompt.current = null;
      try {
        await event.prompt();
        return;
      } catch {}
    }
    setHelp(true);
  }
  const apple =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return (
    <>
      <button
        className="icon install"
        aria-label="Install MarketLens"
        title="Install MarketLens"
        onClick={install}
      >
        <Download />
      </button>
      {help && (
        <Sheet title="Install MarketLens" close={() => setHelp(false)}>
          <div className="instructions">
            <img src="/apple-touch-icon.png" alt="" />
            {apple ? (
              <p>
                In Safari, tap <Share /> <strong>Share</strong>, choose{" "}
                <strong>Add to Home Screen</strong>, then tap{" "}
                <strong>Add</strong>. Leave Open as Web App enabled if shown.
              </p>
            ) : (
              <p>
                Open this site in Chrome, then open the browser menu. Choose{" "}
                <strong>Add to Home screen</strong> or{" "}
                <strong>Install app</strong> and confirm.
              </p>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
