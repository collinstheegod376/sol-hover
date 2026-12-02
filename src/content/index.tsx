import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { getSettings, isHostEnabled } from "../shared/storage";
import {
  DEFAULT_SETTINGS,
  InspectMessageResponse,
  InspectResult,
  SolPeekSettings,
} from "../shared/types";
import { HoverCard } from "./HoverCard";
import { startDomObserver } from "./scanner";
import { SHADOW_CARD_CSS } from "./styles";

interface ActiveHover {
  address: string;
  x: number;
  y: number;
}

interface PendingHoverFetch {
  address: string;
  requestId: number;
  loading: boolean;
  data: InspectResult | null;
  error: string | null;
}

const CARD_WIDTH = 336;
const CARD_ESTIMATED_HEIGHT = 330;

function computePosition(rect: DOMRect): { x: number; y: number } {
  const margin = 10;
  let x = rect.left;
  if (x + CARD_WIDTH + margin > window.innerWidth) {
    x = Math.max(margin, window.innerWidth - CARD_WIDTH - margin);
  }
  if (x < margin) x = margin;

  let y = rect.bottom + 8;
  if (y + CARD_ESTIMATED_HEIGHT > window.innerHeight) {
    const above = rect.top - CARD_ESTIMATED_HEIGHT - 8;
    if (above > margin) {
      y = above;
    } else {
      y = Math.max(margin, window.innerHeight - CARD_ESTIMATED_HEIGHT - margin);
    }
  }
  return { x, y };
}

function SolPeekOverlay({ hoverDelayMs }: { hoverDelayMs: number }) {
  const [hover, setHover] = useState<ActiveHover | null>(null);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<InspectResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const activeAddressRef = useRef<string | null>(null);
  const pendingAddressRef = useRef<string | null>(null);
  const requestSeqRef = useRef(0);
  const pendingFetchRef = useRef<PendingHoverFetch | null>(null);

  const clearTimers = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const hydrateSafety = useCallback(
    (address: string, requestId: number, forceRefresh = false) => {
      if (typeof chrome === "undefined" || !chrome.runtime?.id) return;
      try {
        chrome.runtime.sendMessage(
          { type: "SOLPEEK_GET_SAFETY", address, forceRefresh },
          (safetyRes: InspectMessageResponse | undefined) => {
            void chrome.runtime.lastError;
            if (requestSeqRef.current !== requestId) return;

            const patchToken = (
              prev: InspectResult | null
            ): InspectResult | null => {
              if (!prev || prev.kind !== "token" || prev.address !== address) {
                return prev;
              }
              return {
                ...prev,
                safety:
                  safetyRes?.ok && safetyRes.safety
                    ? safetyRes.safety
                    : prev.safety,
                safetyLoading: false,
              };
            };

            if (pendingFetchRef.current?.requestId === requestId) {
              pendingFetchRef.current = {
                ...pendingFetchRef.current,
                data: patchToken(pendingFetchRef.current.data),
              };
            }

            if (activeAddressRef.current === address) {
              setData((prev) => patchToken(prev));
            }
          }
        );
      } catch (err) {
        const msg =
          err instanceof Error &&
          err.message.toLowerCase().includes("context invalidated")
            ? "SolPeek was reloaded — please refresh this tab."
            : err instanceof Error
            ? err.message
            : "Extension context error — please refresh this tab.";
        pendingFetchRef.current = {
          address,
          requestId,
          loading: false,
          data: null,
          error: msg,
        };
        if (activeAddressRef.current === address) {
          setLoading(false);
          setData(null);
          setError(msg);
        }
      }
    },
    []
  );

  const fetchAddress = useCallback(
    (address: string, forceRefresh = false, syncUiNow = true) => {
      const requestId = ++requestSeqRef.current;
      pendingFetchRef.current = {
        address,
        requestId,
        loading: true,
        data: null,
        error: null,
      };

      if (syncUiNow) {
        setLoading(true);
        setError(null);
        if (forceRefresh) setData(null);
      }

      if (typeof chrome === "undefined" || !chrome.runtime?.id) {
        const msg = "SolPeek was reloaded — please refresh this tab.";
        pendingFetchRef.current = {
          address,
          requestId,
          loading: false,
          data: null,
          error: msg,
        };
        if (activeAddressRef.current === address) {
          setLoading(false);
          setError(msg);
          setData(null);
        }
        return;
      }

      let settled = false;
      const timeoutId = window.setTimeout(() => {
        if (settled || requestSeqRef.current !== requestId) return;
        settled = true;
        const msg = "Request timed out — click ↻ to retry.";
        pendingFetchRef.current = {
          address,
          requestId,
          loading: false,
          data: null,
          error: msg,
        };
        if (activeAddressRef.current === address) {
          setLoading(false);
          setError(msg);
          setData(null);
        }
      }, 12000);

      try {
        chrome.runtime.sendMessage(
          { type: "SOLPEEK_INSPECT", address, forceRefresh },
          (response: InspectMessageResponse | undefined) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timeoutId);
            const lastErr = chrome.runtime.lastError;
            if (requestSeqRef.current !== requestId) return;

            let nextError: string | null = null;
            let nextData: InspectResult | null = null;

            if (lastErr) {
              nextError = lastErr.message || "Extension error";
            } else if (!response || !response.ok) {
              nextError = response?.error || "Failed to inspect address";
            } else {
              nextData = response.data ?? null;
            }

            pendingFetchRef.current = {
              address,
              requestId,
              loading: false,
              data: nextData,
              error: nextError,
            };

            if (activeAddressRef.current === address) {
              setLoading(false);
              setError(nextError);
              setData(nextData);
            }

            if (
              nextData &&
              nextData.kind === "token" &&
              nextData.safetyLoading
            ) {
              hydrateSafety(address, requestId, forceRefresh);
            }
          }
        );
      } catch (err) {
        settled = true;
        window.clearTimeout(timeoutId);
        const msg =
          err instanceof Error &&
          err.message.toLowerCase().includes("context invalidated")
            ? "SolPeek was reloaded — please refresh this tab."
            : err instanceof Error
            ? err.message
            : "Extension context error — refresh this tab.";
        pendingFetchRef.current = {
          address,
          requestId,
          loading: false,
          data: null,
          error: msg,
        };
        if (activeAddressRef.current === address) {
          setLoading(false);
          setError(msg);
          setData(null);
        }
      }
    },
    [hydrateSafety]
  );

  useEffect(() => {
    const showDelay = Math.min(hoverDelayMs, 110);

    const onMouseOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const addrEl = target?.closest?.(".solpeek-addr") as HTMLElement | null;
      if (!addrEl) return;

      const address = addrEl.dataset.solpeekAddr;
      if (!address) return;

      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }

      if (activeAddressRef.current === address) return;
      if (pendingAddressRef.current === address) return;

      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }

      pendingAddressRef.current = address;

      // 0ms prefetch: kick off network/cache lookup immediately on hover
      fetchAddress(address, false, false);

      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null;
        pendingAddressRef.current = null;
        const rect = addrEl.getBoundingClientRect();
        const pos = computePosition(rect);
        activeAddressRef.current = address;
        setHover({ address, x: pos.x, y: pos.y });

        const snap = pendingFetchRef.current;
        if (snap && snap.address === address) {
          setLoading(snap.loading);
          setData(snap.data);
          setError(snap.error);
        } else {
          setLoading(true);
          setData(null);
          setError(null);
        }
      }, showDelay);
    };

    const onMouseOut = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest?.(".solpeek-addr")) return;

      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      pendingAddressRef.current = null;

      closeTimerRef.current = window.setTimeout(() => {
        activeAddressRef.current = null;
        setHover(null);
      }, 220);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        clearTimers();
        pendingAddressRef.current = null;
        activeAddressRef.current = null;
        setHover(null);
      }
    };

    document.addEventListener("mouseover", onMouseOver, true);
    document.addEventListener("mouseout", onMouseOut, true);
    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      clearTimers();
      document.removeEventListener("mouseover", onMouseOver, true);
      document.removeEventListener("mouseout", onMouseOut, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [hoverDelayMs, fetchAddress]);

  if (!hover) return null;

  return (
    <div
      style={{
        position: "fixed",
        left: `${hover.x}px`,
        top: `${hover.y}px`,
        zIndex: 2147483647,
      }}
      onMouseEnter={() => {
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = null;
        }
      }}
      onMouseLeave={() => {
        closeTimerRef.current = window.setTimeout(() => {
          activeAddressRef.current = null;
          setHover(null);
        }, 180);
      }}
    >
      <HoverCard
        address={hover.address}
        loading={loading}
        data={data}
        error={error}
        onRefresh={() => fetchAddress(hover.address, true)}
      />
    </div>
  );
}

let stopObserver: (() => void) | null = null;
let mountHost: HTMLDivElement | null = null;

function mount(settings: SolPeekSettings) {
  if (mountHost) return;
  stopObserver = startDomObserver();

  mountHost = document.createElement("div");
  mountHost.id = "solpeek-root";
  const shadow = mountHost.attachShadow({ mode: "open" });

  const styleEl = document.createElement("style");
  styleEl.textContent = SHADOW_CARD_CSS;
  shadow.appendChild(styleEl);

  const container = document.createElement("div");
  shadow.appendChild(container);
  document.documentElement.appendChild(mountHost);

  const root = createRoot(container);
  root.render(<SolPeekOverlay hoverDelayMs={settings.hoverDelayMs} />);
}

function unmount() {
  if (stopObserver) {
    stopObserver();
    stopObserver = null;
  }
  if (mountHost) {
    mountHost.remove();
    mountHost = null;
  }
}

async function bootstrap() {
  const settings = await getSettings();
  if (isHostEnabled(window.location.hostname, settings)) {
    mount(settings);
  }

  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area !== "sync" || !changes.solpeek_settings_v1) return;
    const next = (changes.solpeek_settings_v1.newValue ??
      DEFAULT_SETTINGS) as SolPeekSettings;
    if (isHostEnabled(window.location.hostname, next)) {
      mount(next);
    } else {
      unmount();
    }
  });
}

if (document.body) {
  bootstrap();
} else {
  window.addEventListener("DOMContentLoaded", () => bootstrap(), { once: true });
}
