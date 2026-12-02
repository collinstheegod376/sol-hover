import React, { useEffect, useRef, useState } from "react";
import { HoverCard } from "../content/HoverCard";
import { SHADOW_CARD_CSS } from "../content/styles";
import { isValidSolanaAddress } from "../shared/solana";
import { getSettings, saveSettings } from "../shared/storage";
import {
  DEFAULT_SETTINGS,
  InspectMessageResponse,
  InspectResult,
  SolPeekSettings,
} from "../shared/types";

function Toggle({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      className="pp-switch"
      data-checked={checked}
      onClick={() => onChange(!checked)}
    >
      <span className="pp-switch-thumb" />
    </button>
  );
}

export function Popup() {
  const [settings, setSettings] = useState<SolPeekSettings>(DEFAULT_SETTINGS);
  const [rpcDraft, setRpcDraft] = useState(DEFAULT_SETTINGS.rpcUrl);
  const [rpcSaved, setRpcSaved] = useState(false);

  const [query, setQuery] = useState("");
  const [lookupAddr, setLookupAddr] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupData, setLookupData] = useState<InspectResult | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    getSettings().then((s) => {
      setSettings(s);
      setRpcDraft(s.rpcUrl);
    });
  }, []);

  const updateSettings = async (next: SolPeekSettings) => {
    setSettings(next);
    await saveSettings(next);
  };

  const runInspect = (address: string, forceRefresh = false) => {
    const trimmed = address.trim();
    if (!isValidSolanaAddress(trimmed)) {
      setLookupAddr(null);
      setLookupData(null);
      setLookupError("Please enter a valid Solana Base58 address (32-44 chars).");
      return;
    }

    const requestId = ++requestSeqRef.current;
    setLookupAddr(trimmed);
    setLookupError(null);
    setLookupLoading(true);
    if (forceRefresh) setLookupData(null);

    chrome.runtime.sendMessage(
      { type: "SOLPEEK_INSPECT", address: trimmed, forceRefresh },
      (res: InspectMessageResponse | undefined) => {
        const lastErr = chrome.runtime.lastError;
        if (requestSeqRef.current !== requestId) return;

        setLookupLoading(false);
        if (lastErr) {
          setLookupError(lastErr.message || "Extension error");
          return;
        }
        if (!res || !res.ok) {
          setLookupError(res?.error || "Failed to inspect address");
          return;
        }

        const nextData = res.data ?? null;
        setLookupData(nextData);

        if (nextData && nextData.kind === "token" && nextData.safetyLoading) {
          chrome.runtime.sendMessage(
            { type: "SOLPEEK_GET_SAFETY", address: trimmed, forceRefresh },
            (safetyRes: InspectMessageResponse | undefined) => {
              void chrome.runtime.lastError;
              if (requestSeqRef.current !== requestId) return;

              setLookupData((prev) => {
                if (!prev || prev.kind !== "token" || prev.address !== trimmed) {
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
              });
            }
          );
        }
      }
    );
  };

  const handleRpcSave = async () => {
    const clean = rpcDraft.trim() || DEFAULT_SETTINGS.rpcUrl;
    await updateSettings({ ...settings, rpcUrl: clean });
    setRpcDraft(clean);
    setRpcSaved(true);
    setTimeout(() => setRpcSaved(false), 1600);
  };

  return (
    <div className="pp-wrap">
      {/* Inject card styles so quick lookup reuses HoverCard cleanly */}
      <style>{SHADOW_CARD_CSS}</style>

      <div className="pp-header">
        <div className="pp-brand">
          <img className="pp-logo" src="icons/icon48.png" alt="SolPeek" />
          <div>
            <div className="pp-title">SolPeek</div>
            <div className="pp-subtitle">Hover-to-Inspect for Solana</div>
          </div>
        </div>
        <Toggle
          checked={settings.enabled}
          ariaLabel="Enable SolPeek"
          onChange={(enabled) => updateSettings({ ...settings, enabled })}
        />
      </div>

      {/* Quick Manual Inspect */}
      <div className="pp-section">
        <div className="pp-section-title">Quick Inspect</div>
        <form
          className="pp-search-row"
          onSubmit={(e) => {
            e.preventDefault();
            runInspect(query, false);
          }}
        >
          <input
            className="pp-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Paste token CA or wallet address…"
          />
          <button className="pp-btn" type="submit">
            Peek
          </button>
        </form>
        {lookupError && !lookupAddr && (
          <div className="pp-error">{lookupError}</div>
        )}
        {lookupAddr && (
          <div className="pp-preview-wrap">
            <HoverCard
              address={lookupAddr}
              loading={lookupLoading}
              data={lookupData}
              error={lookupError}
              onRefresh={() => runInspect(lookupAddr, true)}
            />
          </div>
        )}
      </div>

      {/* Site Controls */}
      <div className="pp-section">
        <div className="pp-section-title">Active Websites</div>

        {(
          [
            ["x", "X / Twitter", "x.com, twitter.com"],
            ["discord", "Discord", "discord.com"],
            ["telegram", "Telegram Web", "web.telegram.org"],
            ["other", "All Other Websites", "Reddit, blogs, explorers, docs"],
          ] as const
        ).map(([key, label, desc]) => (
          <div className="pp-toggle-row" key={key}>
            <div className="pp-toggle-label">
              <span className="pp-toggle-name">{label}</span>
              <span className="pp-toggle-desc">{desc}</span>
            </div>
            <Toggle
              checked={settings.sites[key]}
              ariaLabel={`Toggle ${label}`}
              onChange={(val) =>
                updateSettings({
                  ...settings,
                  sites: { ...settings.sites, [key]: val },
                })
              }
            />
          </div>
        ))}
      </div>

      {/* Custom RPC */}
      <div className="pp-section">
        <div className="pp-section-title">Solana RPC (For Wallet Lookups)</div>
        <div className="pp-search-row">
          <input
            className="pp-input"
            type="url"
            value={rpcDraft}
            onChange={(e) => setRpcDraft(e.target.value)}
            placeholder="https://api.mainnet-beta.solana.com"
          />
          <button
            className="pp-btn pp-btn-ghost"
            type="button"
            onClick={handleRpcSave}
          >
            Save
          </button>
        </div>
        <div className="pp-hint">
          {rpcSaved ? (
            <span className="pp-saved">Saved!</span>
          ) : (
            "Optional: paste a free Helius or QuickNode RPC URL to avoid public rate limits."
          )}
        </div>
      </div>

      <div className="pp-footer">
        <span>Open Source · MIT License</span>
        <span>v1.0.0</span>
      </div>
    </div>
  );
}
