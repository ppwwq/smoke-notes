import { useEffect, useRef, useState } from "react";

export type WebBackground = "default" | "paper" | "glass";
export type UiSkin = "classic" | "apple-glass-clear" | "apple-glass-light";

const storageKey = "smoke-notes:web-background";
const skinStorageKey = "smoke-notes:ui-skin";
const reducedKey = "smoke-notes:web-reduced-transparency";
const appearanceChannelName = "smoke-notes:appearance";

function parseBackground(value: string | null): WebBackground {
  return value === "paper" || value === "glass" ? value : "default";
}

function parseUiSkin(value: string | null): UiSkin {
  return value === "apple-glass-clear" || value === "apple-glass-light"
    ? value
    : "classic";
}

function readPreference<T>(
  enabled: boolean,
  key: string,
  parse: (value: string | null) => T,
): T {
  if (!enabled) return parse(null);
  try {
    return parse(localStorage.getItem(key));
  } catch {
    return parse(null);
  }
}

export function useWebBackground(enabled: boolean) {
  const [background, setBackground] = useState<WebBackground>(() =>
    readPreference(enabled, storageKey, parseBackground),
  );
  const [uiSkin, setUiSkin] = useState<UiSkin>(() =>
    readPreference(enabled, skinStorageKey, parseUiSkin),
  );
  const [reduceTransparency, setReduceTransparency] = useState(() =>
    readPreference(enabled, reducedKey, (value) => value === "true"),
  );
  const [systemReduced, setSystemReduced] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (!enabled || typeof window.matchMedia !== "function") return;
    const reducedQueries = [
      window.matchMedia("(prefers-reduced-transparency: reduce)"),
      window.matchMedia("(forced-colors: active)"),
    ];
    const contrastQuery = window.matchMedia("(prefers-contrast: more)");
    const update = () => {
      setSystemReduced(reducedQueries.some((query) => query.matches));
      setHighContrast(contrastQuery.matches);
    };
    update();
    reducedQueries.forEach((query) => query.addEventListener("change", update));
    contrastQuery.addEventListener("change", update);
    return () => {
      reducedQueries.forEach((query) =>
        query.removeEventListener("change", update),
      );
      contrastQuery.removeEventListener("change", update);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const syncFromStorage = (event?: StorageEvent) => {
      if (!event || event.key === null || event.key === storageKey)
        setBackground(readPreference(true, storageKey, parseBackground));
      if (!event || event.key === null || event.key === skinStorageKey)
        setUiSkin(readPreference(true, skinStorageKey, parseUiSkin));
      if (!event || event.key === null || event.key === reducedKey)
        setReduceTransparency(
          readPreference(true, reducedKey, (value) => value === "true"),
        );
    };
    window.addEventListener("storage", syncFromStorage);
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(appearanceChannelName);
        channel.onmessage = (event: MessageEvent) => {
          const payload = event.data as
            | {
                background?: WebBackground;
                uiSkin?: UiSkin;
                reduceTransparency?: boolean;
              }
            | undefined;
          if (!payload) return;
          if (payload.background) setBackground(payload.background);
          if (payload.uiSkin) setUiSkin(payload.uiSkin);
          if (typeof payload.reduceTransparency === "boolean")
            setReduceTransparency(payload.reduceTransparency);
        };
      } catch {
        channel = null;
      }
    }
    channelRef.current = channel;
    return () => {
      window.removeEventListener("storage", syncFromStorage);
      channel?.close();
      if (channelRef.current === channel) channelRef.current = null;
    };
  }, [enabled]);

  const reducedTransparency = enabled && (reduceTransparency || systemReduced);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!enabled) return;
    // Paint browser safe areas too, and restore the host document on teardown.
    const elements = [document.documentElement, document.body];
    const previous = elements.map((element) => ({
      background: element.dataset.webBackground,
      skin: element.dataset.uiSkin,
      reduced: element.dataset.reducedTransparency,
      contrast: element.dataset.highContrast,
    }));
    elements.forEach((element) => {
      element.dataset.webBackground = background;
      element.dataset.uiSkin = uiSkin;
      element.dataset.reducedTransparency = String(reducedTransparency);
      if (highContrast) element.dataset.highContrast = "true";
      else delete element.dataset.highContrast;
    });
    return () => {
      elements.forEach((element, index) => {
        const value = previous[index].background;
        if (value === undefined) delete element.dataset.webBackground;
        else element.dataset.webBackground = value;
        const skin = previous[index].skin;
        if (skin === undefined) delete element.dataset.uiSkin;
        else element.dataset.uiSkin = skin;
        const reduced = previous[index].reduced;
        if (reduced === undefined) delete element.dataset.reducedTransparency;
        else element.dataset.reducedTransparency = reduced;
        const contrast = previous[index].contrast;
        if (contrast === undefined) delete element.dataset.highContrast;
        else element.dataset.highContrast = contrast;
      });
    };
  }, [background, uiSkin, enabled, reducedTransparency, highContrast]);

  function broadcast(patch: {
    background?: WebBackground;
    uiSkin?: UiSkin;
    reduceTransparency?: boolean;
  }) {
    try {
      channelRef.current?.postMessage(patch);
    } catch {
      /* BroadcastChannel failure must never block UI preference updates. */
    }
  }

  function changeBackground(value: WebBackground) {
    if (!enabled) return;
    setBackground(value);
    broadcast({ background: value });
    try {
      localStorage.setItem(storageKey, value);
      setNotice("");
    } catch {
      setNotice("背景已应用，本次有效；暂时无法保存此设置。");
    }
  }

  function changeUiSkin(value: UiSkin) {
    if (!enabled) return;
    setUiSkin(value);
    broadcast({ uiSkin: value });
    try {
      localStorage.setItem(skinStorageKey, value);
      setNotice("");
    } catch {
      setNotice("外观已应用，本次有效；暂时无法保存此设置。");
    }
  }

  function changeReduceTransparency(value: boolean) {
    if (!enabled) return;
    setReduceTransparency(value);
    broadcast({ reduceTransparency: value });
    try {
      localStorage.setItem(reducedKey, String(value));
      setNotice("");
    } catch {
      setNotice("外观已应用，本次有效；暂时无法保存此设置。");
    }
  }

  return {
    background,
    changeBackground,
    uiSkin,
    changeUiSkin,
    notice,
    reduceTransparency,
    reducedTransparency,
    systemReduced,
    highContrast,
    changeReduceTransparency,
  };
}
