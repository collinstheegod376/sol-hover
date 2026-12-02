import React, { useState } from "react";
import {
  formatCompactNumber,
  formatCompactUsd,
  formatPct,
  formatRelativeTime,
  formatUsdPrice,
  shortenAddress,
} from "../shared/solana";
import {
  InspectResult,
  SafetyLevel,
  TokenInspectResult,
  WalletInspectResult,
} from "../shared/types";

interface HoverCardProps {
  address: string;
  loading: boolean;
  data: InspectResult | null;
  error: string | null;
  onRefresh: () => void;
}

function safetyLabel(level: SafetyLevel): string {
  switch (level) {
    case "safe":
      return "SAFE";
    case "caution":
      return "CAUTION";
    case "danger":
      return "HIGH RISK";
    default:
      return "UNSCORED";
  }
}

function pctClass(val: number | null): string {
  if (val === null || val === 0) return "sp-text-flat";
  return val > 0 ? "sp-text-pos" : "sp-text-neg";
}

function badgePctClass(val: number | null): string {
  if (val === null || val === 0) return "sp-flat";
  return val > 0 ? "sp-pos" : "sp-neg";
}

function MiniSparkline({
  priceChange,
}: {
  priceChange: TokenInspectResult["priceChange"];
}) {
  // Reconstruct a 5-point relative trajectory ending at 1.0 (now)
  const back = (pct: number | null) =>
    pct !== null && Number.isFinite(pct) && pct > -99
      ? 1 / (1 + pct / 100)
      : 1;

  const points = [
    back(priceChange.h24),
    back(priceChange.h6),
    back(priceChange.h1),
    back(priceChange.m5),
    1,
  ];

  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 0.01;
  const w = 82;
  const h = 26;
  const pad = 3;

  const coords = points.map((p, i) => {
    const x = pad + (i / (points.length - 1)) * (w - pad * 2);
    const y = h - pad - ((p - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const isUp = (priceChange.h24 ?? 0) >= 0;
  const stroke = isUp ? "#14F195" : "#FF5C72";

  return (
    <svg className="sp-sparkline" viewBox={`0 0 ${w} ${h}`} fill="none">
      <polyline
        points={coords.join(" ")}
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={coords[coords.length - 1].split(",")[0]}
        cy={coords[coords.length - 1].split(",")[1]}
        r="2.5"
        fill={stroke}
      />
    </svg>
  );
}

function TokenView({
  token,
  copied,
  onCopy,
  onRefresh,
}: {
  token: TokenInspectResult;
  copied: boolean;
  onCopy: () => void;
  onRefresh: () => void;
}) {
  const { safety } = token;
  const buys = token.txns24h?.buys ?? 0;
  const sells = token.txns24h?.sells ?? 0;
  const totalTx = buys + sells;
  const buyRatio = totalTx > 0 ? (buys / totalTx) * 100 : 50;

  return (
    <>
      <div className="sp-header">
        <div className="sp-identity">
          {token.imageUrl ? (
            <img
              className="sp-avatar"
              src={token.imageUrl}
              alt={token.symbol}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
          ) : (
            <div className="sp-avatar">{token.symbol.slice(0, 2)}</div>
          )}
          <div className="sp-title-wrap">
            <div className="sp-symbol-row">
              <span className="sp-symbol">${token.symbol}</span>
              {token.dexId ? (
                <span className="sp-tag">{token.dexId}</span>
              ) : token.isPumpFun ? (
                <span className="sp-tag">Pump.fun</span>
              ) : (
                <span className="sp-tag">No DEX</span>
              )}
              {safety.isToken2022 && <span className="sp-tag">T-2022</span>}
            </div>
            <div className="sp-name">
              {token.name}
              {token.pairCreatedAt
                ? ` · ${formatRelativeTime(token.pairCreatedAt)}`
                : ""}
            </div>
          </div>
        </div>
        {token.safetyLoading ? (
          <span className="sp-safety-pill sp-safety-loading">Checking…</span>
        ) : (
          <span className={`sp-safety-pill sp-safety-${safety.level}`}>
            {safetyLabel(safety.level)}
          </span>
        )}
      </div>

      <div className="sp-body">
        {token.hasDexPair ? (
          <>
            <div className="sp-price-row">
              <div className="sp-price-main">
                <span className="sp-price">
                  {formatUsdPrice(token.priceUsd)}
                </span>
                <span
                  className={`sp-change-badge ${badgePctClass(
                    token.priceChange.h24
                  )}`}
                >
                  {formatPct(token.priceChange.h24)}
                </span>
              </div>
              <MiniSparkline priceChange={token.priceChange} />
            </div>

            <div className="sp-grid">
              <div className="sp-metric">
                <div className="sp-metric-label">Market Cap</div>
                <div className="sp-metric-value">
                  {formatCompactUsd(token.marketCap)}
                </div>
              </div>
              <div className="sp-metric">
                <div className="sp-metric-label">Liquidity</div>
                <div className="sp-metric-value">
                  {formatCompactUsd(token.liquidityUsd)}
                </div>
              </div>
              <div className="sp-metric">
                <div className="sp-metric-label">24h Vol</div>
                <div className="sp-metric-value">
                  {formatCompactUsd(token.volume24h)}
                </div>
              </div>
            </div>

            <div className="sp-timeframes">
              {(
                [
                  ["5m", token.priceChange.m5],
                  ["1h", token.priceChange.h1],
                  ["6h", token.priceChange.h6],
                  ["24h", token.priceChange.h24],
                ] as const
              ).map(([label, val]) => (
                <div className="sp-tf" key={label}>
                  <span className="sp-tf-label">{label}</span>
                  <span className={`sp-tf-val ${pctClass(val)}`}>
                    {formatPct(val)}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : token.bondingCurve ? (
          (() => {
            const curve = token.bondingCurve;
            const clampedPct = Math.max(0, Math.min(100, curve.progressPct));
            return (
              <>
                <div className="sp-price-row">
                  <div className="sp-price-main">
                    <span className="sp-price">
                      {formatUsdPrice(token.priceUsd)}
                    </span>
                  </div>
                  <span className="sp-curve-pill">Bonding Curve</span>
                </div>

                <div className="sp-grid">
                  <div className="sp-metric">
                    <div className="sp-metric-label">Market Cap</div>
                    <div className="sp-metric-value">
                      {formatCompactUsd(token.marketCap)}
                    </div>
                  </div>
                  <div className="sp-metric">
                    <div className="sp-metric-label">Curve Liq</div>
                    <div className="sp-metric-value">
                      {curve.realSolReserves.toFixed(1)} SOL
                    </div>
                    {token.liquidityUsd !== null && (
                      <div className="sp-metric-sub">
                        {formatCompactUsd(token.liquidityUsd)}
                      </div>
                    )}
                  </div>
                  <div className="sp-metric">
                    <div className="sp-metric-label">Supply</div>
                    <div className="sp-metric-value">
                      {formatCompactNumber(token.supply)}
                    </div>
                  </div>
                </div>

                <div className="sp-curve-wrap">
                  <div className="sp-curve-labels">
                    <span>Bonding Curve Progress</span>
                    <span className="sp-curve-pct">
                      {curve.complete
                        ? "Graduated"
                        : `${clampedPct.toFixed(1)}%`}
                    </span>
                  </div>
                  <div className="sp-curve-track">
                    <div
                      className="sp-curve-fill"
                      style={{
                        width: `${curve.complete ? 100 : clampedPct}%`,
                      }}
                    />
                  </div>
                </div>
              </>
            );
          })()
        ) : (
          <div className="sp-nodex-box">
            <div className="sp-nodex-row">
              <span className="sp-nodex-badge">No DEX pair yet</span>
              {token.priceUsd !== null && (
                <span className="sp-metric-value">
                  {formatUsdPrice(token.priceUsd)}
                </span>
              )}
            </div>
            <div className="sp-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <div className="sp-metric">
                <div className="sp-metric-label">Total Supply</div>
                <div className="sp-metric-value">
                  {formatCompactNumber(token.supply)}
                </div>
              </div>
              <div className="sp-metric">
                <div className="sp-metric-label">RugCheck Score</div>
                <div className="sp-metric-value">
                  {safety.score !== null ? `${safety.score} / 100` : "—"}
                </div>
              </div>
            </div>
          </div>
        )}

        {totalTx > 0 && (
          <div className="sp-tx-bar-wrap">
            <div className="sp-tx-labels">
              <span>24h Buys: {buys.toLocaleString()}</span>
              <span>Sells: {sells.toLocaleString()}</span>
            </div>
            <div className="sp-tx-bar">
              <div
                className="sp-tx-bar-buys"
                style={{ width: `${buyRatio.toFixed(1)}%` }}
              />
            </div>
          </div>
        )}

        <div className="sp-safety-box">
          {token.safetyLoading ? (
            <>
              {(safety.mintAuthorityRevoked !== null ||
                safety.freezeAuthorityRevoked !== null) && (
                <div className="sp-check-list">
                  {safety.mintAuthorityRevoked !== null && (
                    <span
                      className={`sp-chip ${
                        safety.mintAuthorityRevoked
                          ? "sp-chip-ok"
                          : "sp-chip-bad"
                      }`}
                    >
                      {safety.mintAuthorityRevoked
                        ? "✓ Mint Revoked"
                        : "✕ Mintable"}
                    </span>
                  )}
                  {safety.freezeAuthorityRevoked !== null && (
                    <span
                      className={`sp-chip ${
                        safety.freezeAuthorityRevoked
                          ? "sp-chip-ok"
                          : "sp-chip-bad"
                      }`}
                    >
                      {safety.freezeAuthorityRevoked
                        ? "✓ Freeze Revoked"
                        : "✕ Freezable"}
                    </span>
                  )}
                </div>
              )}
              <div className="sp-safety-loading-row">
                <span className="sp-safety-loading-text">Checking safety…</span>
                <div className="sp-skel sp-safety-skel" />
              </div>
            </>
          ) : (
            <>
              <div className="sp-check-list">
                <span
                  className={`sp-chip ${
                    safety.mintAuthorityRevoked === true
                      ? "sp-chip-ok"
                      : safety.mintAuthorityRevoked === false
                      ? "sp-chip-bad"
                      : "sp-chip-neutral"
                  }`}
                >
                  {safety.mintAuthorityRevoked === true
                    ? "✓ Mint Revoked"
                    : safety.mintAuthorityRevoked === false
                    ? "✕ Mintable"
                    : "Mint: ?"}
                </span>
                <span
                  className={`sp-chip ${
                    safety.freezeAuthorityRevoked === true
                      ? "sp-chip-ok"
                      : safety.freezeAuthorityRevoked === false
                      ? "sp-chip-bad"
                      : "sp-chip-neutral"
                  }`}
                >
                  {safety.freezeAuthorityRevoked === true
                    ? "✓ Freeze Revoked"
                    : safety.freezeAuthorityRevoked === false
                    ? "✕ Freezable"
                    : "Freeze: ?"}
                </span>
                {safety.top10HolderPct !== null && (
                  <span
                    className={`sp-chip ${
                      safety.top10HolderPct > 40
                        ? "sp-chip-bad"
                        : safety.top10HolderPct > 25
                        ? "sp-chip-warn"
                        : "sp-chip-ok"
                    }`}
                  >
                    Top 10: {safety.top10HolderPct.toFixed(1)}%
                  </span>
                )}
                {safety.lpLockedPct !== null && (
                  <span
                    className={`sp-chip ${
                      safety.lpLockedPct >= 80 ? "sp-chip-ok" : "sp-chip-warn"
                    }`}
                  >
                    LP Locked: {safety.lpLockedPct.toFixed(0)}%
                  </span>
                )}
              </div>
              {safety.risks.length > 0 && (
                <div className="sp-check-list">
                  {safety.risks.slice(0, 2).map((r, idx) => (
                    <span
                      key={idx}
                      className={`sp-chip ${
                        r.level === "danger"
                          ? "sp-chip-bad"
                          : r.level === "warn"
                          ? "sp-chip-warn"
                          : "sp-chip-neutral"
                      }`}
                      title={r.description || r.name}
                    >
                      {r.level === "danger" ? "!" : "•"} {r.name}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <div className="sp-footer">
        <div className="sp-links">
          <button className="sp-btn sp-btn-primary" onClick={onCopy}>
            {copied ? "Copied!" : "Copy CA"}
          </button>
          {token.isPumpFun && !token.hasDexPair ? (
            <a
              className="sp-btn"
              href={`https://pump.fun/coin/${token.address}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Pump
            </a>
          ) : (
            <a
              className="sp-btn"
              href={`https://dexscreener.com/solana/${token.address}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Dex
            </a>
          )}
          <a
            className="sp-btn"
            href={`https://rugcheck.xyz/tokens/${token.address}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Rug
          </a>
          <a
            className="sp-btn"
            href={`https://jup.ag/swap/SOL-${token.address}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Jup
          </a>
          <a
            className="sp-btn"
            href={`https://solscan.io/token/${token.address}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Solscan
          </a>
        </div>
        <button
          className="sp-btn"
          onClick={onRefresh}
          title="Refresh live data"
        >
          ↻
        </button>
      </div>
    </>
  );
}

function WalletView({
  wallet,
  copied,
  onCopy,
  onRefresh,
}: {
  wallet: WalletInspectResult;
  copied: boolean;
  onCopy: () => void;
  onRefresh: () => void;
}) {
  return (
    <>
      <div className="sp-header">
        <div className="sp-identity">
          <div className="sp-avatar">{wallet.isExecutable ? "PG" : "WL"}</div>
          <div className="sp-title-wrap">
            <div className="sp-symbol-row">
              <span className="sp-symbol">
                {wallet.isExecutable ? "Solana Program" : "Solana Wallet"}
              </span>
            </div>
            <div className="sp-name">{shortenAddress(wallet.address, 6, 6)}</div>
          </div>
        </div>
        <span className="sp-safety-pill sp-safety-unknown">
          {wallet.isExecutable ? "PROGRAM" : "WALLET"}
        </span>
      </div>

      <div className="sp-body">
        <div>
          <div className="sp-wallet-bal">
            {wallet.solBalance.toLocaleString("en-US", {
              maximumFractionDigits: 4,
            })}{" "}
            SOL
          </div>
          {wallet.usdValue !== null && (
            <div className="sp-wallet-usd">
              ≈ {formatCompactUsd(wallet.usdValue)} USD
            </div>
          )}
        </div>

        <div className="sp-grid">
          <div className="sp-metric">
            <div className="sp-metric-label">SPL Tokens</div>
            <div className="sp-metric-value">
              {wallet.tokenAccountCount !== null
                ? wallet.tokenAccountCount
                : "—"}
            </div>
          </div>
          <div className="sp-metric">
            <div className="sp-metric-label">Last Active</div>
            <div className="sp-metric-value">
              {wallet.lastActiveTime
                ? formatRelativeTime(wallet.lastActiveTime * 1000)
                : "Inactive"}
            </div>
          </div>
          <div className="sp-metric">
            <div className="sp-metric-label">Recent Txs</div>
            <div className="sp-metric-value">
              {wallet.recentTxCount !== null
                ? wallet.recentTxCount >= 10
                  ? "10+"
                  : wallet.recentTxCount
                : "—"}
            </div>
          </div>
        </div>
      </div>

      <div className="sp-footer">
        <div className="sp-links">
          <button className="sp-btn sp-btn-primary" onClick={onCopy}>
            {copied ? "Copied!" : "Copy"}
          </button>
          <a
            className="sp-btn"
            href={`https://solscan.io/account/${wallet.address}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Solscan
          </a>
          <a
            className="sp-btn"
            href={`https://birdeye.so/profile/${wallet.address}?chain=solana`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Birdeye
          </a>
        </div>
        <button className="sp-btn" onClick={onRefresh} title="Refresh">
          ↻
        </button>
      </div>
    </>
  );
}

export function HoverCard({
  address,
  loading,
  data,
  error,
  onRefresh,
}: HoverCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(address).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  if (loading && !data) {
    return (
      <div className="sp-card">
        <div className="sp-skeleton-wrap">
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <div className="sp-skel" style={{ width: 32, height: 32, borderRadius: "50%" }} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="sp-skel" style={{ width: "55%", height: 14 }} />
              <div className="sp-skel" style={{ width: "35%", height: 10 }} />
            </div>
          </div>
          <div className="sp-skel" style={{ width: "60%", height: 22 }} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
            <div className="sp-skel" style={{ height: 42 }} />
            <div className="sp-skel" style={{ height: 42 }} />
            <div className="sp-skel" style={{ height: 42 }} />
          </div>
          <div className="sp-brand-foot">
            SolPeek · Inspecting {shortenAddress(address, 5, 5)}…
          </div>
        </div>
      </div>
    );
  }

  if (error || !data || data.kind === "unknown") {
    return (
      <div className="sp-card">
        <div className="sp-header">
          <div className="sp-identity">
            <div className="sp-avatar">SP</div>
            <div className="sp-title-wrap">
              <span className="sp-symbol">Solana Address</span>
              <div className="sp-name">{shortenAddress(address, 6, 6)}</div>
            </div>
          </div>
        </div>
        <div className="sp-body">
          <div className="sp-error-msg">
            {error ||
              (data?.kind === "unknown"
                ? data.reason
                : "Could not load on-chain data.")}
          </div>
        </div>
        <div className="sp-footer">
          <div className="sp-links">
            <button className="sp-btn sp-btn-primary" onClick={handleCopy}>
              {copied ? "Copied!" : "Copy"}
            </button>
            <a
              className="sp-btn"
              href={`https://solscan.io/account/${address}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Solscan
            </a>
            <a
              className="sp-btn"
              href={`https://dexscreener.com/solana/${address}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              DexScreener
            </a>
          </div>
          <button className="sp-btn" onClick={onRefresh} title="Retry">
            ↻
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="sp-card">
      {data.kind === "token" ? (
        <TokenView
          token={data}
          copied={copied}
          onCopy={handleCopy}
          onRefresh={onRefresh}
        />
      ) : (
        <WalletView
          wallet={data}
          copied={copied}
          onCopy={handleCopy}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}
