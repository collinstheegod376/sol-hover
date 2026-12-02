# SolPeek — Solana Hover-to-Inspect Browser Extension

**SolPeek** is an open-source Chrome/Brave/Arc/Edge (Manifest V3) browser extension that automatically detects Solana token contract addresses (CAs) and wallet addresses on **X (Twitter), Discord, Telegram Web, and any webpage**.

Hover over any address to see an instant floating card with live price, market cap, liquidity, 24h buy/sell pressure, a RugCheck safety verdict, and 1-click links—without opening 10 tabs.

---

## Features

- **Zero API Keys Required:** Works out of the box using public DexScreener, RugCheck, and Solana RPC endpoints (with optional custom RPC support in settings).
- **Exact 32-Byte Base58 Validation:** Decodes candidate strings to verify they are genuine 32-byte Solana public keys, eliminating false positives on normal text and URLs.
- **Token Inspection Card:**
  - Live USD price, `5m / 1h / 6h / 24h` price changes, and inline sparkline
  - Market Cap, Liquidity, 24h Volume, and 24h Buy vs. Sell bar
  - **Safety Verdict (`SAFE` / `CAUTION` / `HIGH RISK`)** with Mint Authority, Freeze Authority, Top-10 Holder %, LP Lock %, Token-2022 badge, and top RugCheck flags
  - 1-click **Copy CA**, **DexScreener**, **RugCheck**, **Jupiter Swap**, and **Solscan** links
- **Wallet & Program Inspection Card:**
  - SOL balance + live USD value, SPL token account count, recent activity, and last active timestamp
- **Shadow DOM Isolation:** Styled completely inside a Shadow DOM so X, Discord, and Telegram CSS never break the card.
- **Smart Background Caching:** Deduplicates in-flight lookups and caches results with TTL so re-hovering is instant.
- **Popup Quick-Inspect & Per-Site Toggles:** Paste any address directly in the popup, toggle X/Discord/Telegram/Other sites independently, or plug in a custom Helius/QuickNode RPC URL.

---

## Quick Start (Load Unpacked in Chrome / Brave / Arc / Edge)

```bash
npm install
npm run build
```

1. Open `chrome://extensions` (or `brave://extensions`).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the generated `dist/` folder.
4. Open `demo.html` in your browser (or visit X / Discord / Telegram Web) and hover over any Solana address!

> **Tip:** To test `demo.html` via `file://` URLs, enable **"Allow access to file URLs"** on the SolPeek card in `chrome://extensions`.

---

## Project Structure

```text
├── public/
│   ├── manifest.json          # Chrome Manifest V3 config
│   └── icons/                 # Generated 16/48/128px PNG icons
├── scripts/
│   ├── build.mjs              # Vite multi-entry builder (popup, background, content)
│   └── generate-icons.mjs     # Zero-dependency PNG icon generator
├── src/
│   ├── background/index.ts    # Service worker: DexScreener, RugCheck, Solana RPC + TTL cache
│   ├── content/
│   │   ├── index.tsx          # Shadow DOM host + hover lifecycle & viewport clamping
│   │   ├── scanner.ts         # TreeWalker + MutationObserver address detector
│   │   ├── HoverCard.tsx      # Token & Wallet card UI
│   │   └── styles.ts          # Isolated Shadow DOM CSS
│   ├── popup/
│   │   ├── Popup.tsx          # Quick Inspect, site toggles, custom RPC settings
│   │   ├── popup.css
│   │   └── main.tsx
│   └── shared/
│       ├── solana.ts          # Base58 32-byte validator & formatters
│       ├── storage.ts         # chrome.storage.sync wrapper
│       └── types.ts           # Shared TypeScript types
└── demo.html                  # Local sandbox page with sample Solana CAs & wallets
```

---

## Privacy & Security

- **100% read-only:** SolPeek never requests wallet connections, private keys, or transaction signatures.
- **No tracking or telemetry:** All API requests go directly from your browser to DexScreener, RugCheck, and your configured Solana RPC.

## License

MIT
