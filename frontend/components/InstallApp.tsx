"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Download, Share, X } from "lucide-react";
import Image from "next/image";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const InstallContext = createContext<(() => void) | null>(null);

export function InstallProvider({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [device, setDevice] = useState<"apple" | "android" | "desktop">("desktop");
  const deferred = useRef<InstallEvent | null>(null);
  const help = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const mode = window.matchMedia("(display-mode: standalone)");
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setDevice(ios ? "apple" : /Android/i.test(navigator.userAgent) ? "android" : "desktop");

    function installed() {
      deferred.current = null;
      help.current?.close();
      setVisible(false);
    }
    function syncMode() {
      if (mode.matches || (navigator as Navigator & { standalone?: boolean }).standalone) {
        installed();
      } else {
        setVisible(window.isSecureContext);
      }
    }
    function prepare(event: Event) {
      event.preventDefault();
      deferred.current = event as InstallEvent;
    }

    syncMode();
    mode.addEventListener("change", syncMode);
    window.addEventListener("beforeinstallprompt", prepare);
    window.addEventListener("appinstalled", installed);

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
        .catch(error => console.warn("OmniNexus offline page unavailable", error));
    }
    return () => {
      mode.removeEventListener("change", syncMode);
      window.removeEventListener("beforeinstallprompt", prepare);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  async function install() {
    const event = deferred.current;
    if (event) {
      deferred.current = null;
      try {
        await event.prompt();
        if ((await event.userChoice).outcome === "accepted") setVisible(false);
        return;
      } catch {
        // The browser may have expired the prompt. Offer the manual path.
      }
    }
    help.current?.showModal();
  }

  return (
    <InstallContext.Provider value={visible ? install : null}>
      {children}
      <dialog ref={help} className="omni-dialog" aria-labelledby="install-heading">
        <div className="flex items-start justify-between gap-4">
          <Image src="/omninexus-192.png" alt="" width={56} height={56} unoptimized className="rounded-2xl" />
          <button className="omni-close" aria-label="Close" onClick={() => help.current?.close()}>
            <X size={20} />
          </button>
        </div>
        <h2 id="install-heading" className="mt-5 text-2xl">Install OmniNexus</h2>
        <div className="mt-3 text-sm leading-6 text-slate-300">
          {device === "apple" ? (
            <p>Open this page in Safari. Tap <Share size={16} className="inline" /> <b>Share</b>, then <b>Add to Home Screen</b>. Turn on <b>Open as Web App</b> if shown and tap <b>Add</b>.</p>
          ) : device === "android" ? (
            <p>Open this page in Chrome. Tap <b>⋮</b>, choose <b>Install and create shortcut</b> or <b>Add to Home screen</b>, then tap <b>Install</b>.</p>
          ) : (
            <p>In Chrome or Edge, select the install icon in the address bar. In Chrome you can also open <b>⋮ → Cast, save, and share → Install page as app</b>. In Safari on Mac, choose <b>File → Add to Dock</b>.</p>
          )}
          <p className="mt-4 border-t border-slate-700 pt-4">Use your existing account. An internet connection is required.</p>
        </div>
      </dialog>
    </InstallContext.Provider>
  );
}

export default function InstallApp() {
  const install = useContext(InstallContext);
  if (!install) return null;
  return (
    <button type="button" className="omni-install" onClick={install}>
      <Download size={16} aria-hidden="true" /> Install OmniNexus
    </button>
  );
}
