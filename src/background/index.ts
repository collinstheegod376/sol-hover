import { getSettings } from "../shared/storage";
import {
  InspectMessageRequest,
  InspectMessageResponse,
  InspectResult,
  RiskItem,
  SafetyLevel,
  TokenInspectResult,
  TokenSafetyInfo,
  WalletInspectResult,
} from "../shared/types";
import { fetchPumpFunBondingCurve } from "./pumpfun";

const TOKEN_TTL_MS = 45_000;
const WALLET_TTL_MS = 60_000;
const RUGCHECK_TTL_MS = 90_000;
const RUGCHECK_FAST_BUDGET_MS = 250;
const MAX_CACHE_ENTRIES = 200;
const MAX_PREFETCH_BATCH = 4;
const PREFETCH_CONCURRENCY = 2;
const SESSION_CACHE_PREFIX = "solpeek_cache:";
const SESSION_SOL_PRICE_KEY = "solpeek_sol_price";

const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const WSOL_MINT = "So11111111111111111111111111111111111111112";
const SPL_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

interface CacheEntry {
  data: InspectResult;
  expiresAt: number;
}

interface RugCheckCacheEntry {
  safety: TokenSafetyInfo;
  raw: RugCheckSummary | null;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<InspectResult>>();

const rugCheckCache = new Map<string, RugCheckCacheEntry>();
const rugCheckInFlight = new Map<
  string,
  Promise<{ safety: TokenSafetyInfo; raw: RugCheckSummary | null }>
>();

let cachedSolPrice: { price: number; expiresAt: number } | null = null;
let solPriceInFlight: Promise<number | null> | null = null;

function hasSessionStorage(): boolean {
  return typeof chrome !== "undefined" && Boolean(chrome.storage?.session);
}

async function getSessionCache(address: string): Promise<CacheEntry | null> {
  if (!hasSessionStorage()) return null;
  try {
    const key = SESSION_CACHE_PREFIX + address;
    const stored = await chrome.storage.session.get(key);
    const entry = stored?.[key] as CacheEntry | undefined;
    if (entry && entry.expiresAt > Date.now()) {
      return entry;
    }
    if (entry) {
      chrome.storage.session.remove(key).catch(() => {});
    }
  } catch {
    // Ignore session storage errors
  }
  return null;
}

function setCache(address: string, data: InspectResult) {
  if (cache.size >= MAX_CACHE_ENTRIES && !cache.has(address)) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) {
      cache.delete(oldestKey);
      if (hasSessionStorage()) {
        chrome.storage.session
          .remove(SESSION_CACHE_PREFIX + oldestKey)
          .catch(() => {});
      }
    }
  }
  const ttl = data.kind === "token" ? TOKEN_TTL_MS : WALLET_TTL_MS;
  const entry: CacheEntry = { data, expiresAt: Date.now() + ttl };
  cache.set(address, entry);

  if (hasSessionStorage()) {
    chrome.storage.session
      .set({ [SESSION_CACHE_PREFIX + address]: entry })
      .catch(() => {});
  }
}

function updateCachedTokenSafety(address: string, safety: TokenSafetyInfo) {
  const existing = cache.get(address);
  if (existing && existing.data.kind === "token") {
    const mergedSafety: TokenSafetyInfo = {
      ...safety,
      isToken2022: safety.isToken2022 || existing.data.safety.isToken2022,
    };
    const updated: TokenInspectResult = {
      ...existing.data,
      safety: mergedSafety,
      safetyLoading: false,
    };
    const entry: CacheEntry = { data: updated, expiresAt: existing.expiresAt };
    cache.set(address, entry);
    if (hasSessionStorage()) {
      chrome.storage.session
        .set({ [SESSION_CACHE_PREFIX + address]: entry })
        .catch(() => {});
    }
  }
}

async function fetchJsonWithTimeout<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 7000
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- DexScreener ---------- */
interface DexScreenerPair {
  chainId: string;
  dexId: string;
  pairAddress: string;
  pairCreatedAt?: number;
  baseToken: { address: string; name: string; symbol: string };
  quoteToken: { address: string; name: string; symbol: string };
  priceUsd?: string;
  priceChange?: { m5?: number; h1?: number; h6?: number; h24?: number };
  liquidity?: { usd?: number };
  volume?: { h24?: number };
  fdv?: number;
  marketCap?: number;
  txns?: { h24?: { buys: number; sells: number } };
  info?: { imageUrl?: string };
}

interface DexScreenerResponse {
  pairs?: DexScreenerPair[] | null;
}

async function fetchDexScreener(
  address: string
): Promise<DexScreenerPair | null> {
  const res = await fetchJsonWithTimeout<DexScreenerResponse>(
    `https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(address)}`
  );
  const solPairs = (res?.pairs ?? []).filter(
    (p) => p.chainId === "solana" && p.baseToken?.address === address
  );
  if (solPairs.length === 0) return null;

  solPairs.sort((a, b) => {
    const liqDiff = (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0);
    if (liqDiff !== 0) return liqDiff;
    return (b.volume?.h24 ?? 0) - (a.volume?.h24 ?? 0);
  });
  return solPairs[0];
}

async function getSolPriceUsd(): Promise<number | null> {
  if (cachedSolPrice && cachedSolPrice.expiresAt > Date.now()) {
    return cachedSolPrice.price;
  }

  if (solPriceInFlight) return solPriceInFlight;

  solPriceInFlight = (async (): Promise<number | null> => {
    if (hasSessionStorage()) {
      try {
        const stored = await chrome.storage.session.get(SESSION_SOL_PRICE_KEY);
        const entry = stored?.[SESSION_SOL_PRICE_KEY] as
          | { price: number; expiresAt: number }
          | undefined;
        if (entry && entry.expiresAt > Date.now()) {
          cachedSolPrice = entry;
          return entry.price;
        }
      } catch {
        // Ignore session storage errors
      }
    }

    const pair = await fetchDexScreener(WSOL_MINT);
    const price = pair?.priceUsd ? Number(pair.priceUsd) : null;
    if (price && Number.isFinite(price)) {
      cachedSolPrice = { price, expiresAt: Date.now() + 120_000 };
      if (hasSessionStorage()) {
        chrome.storage.session
          .set({ [SESSION_SOL_PRICE_KEY]: cachedSolPrice })
          .catch(() => {});
      }
      return price;
    }
    return null;
  })();

  try {
    return await solPriceInFlight;
  } finally {
    solPriceInFlight = null;
  }
}

/* ---------- RugCheck ---------- */
interface RugCheckRisk {
  name?: string;
  description?: string;
  level?: string;
  score?: number;
}

interface RugCheckSummary {
  tokenProgram?: string;
  score?: number;
  score_normalised?: number;
  risks?: RugCheckRisk[];
  lpLockedPct?: number;
  tokenMeta?: {
    name?: string;
    symbol?: string;
    uri?: string;
  };
  mintAuthority?: string | null;
  freezeAuthority?: string | null;
  topHolders?: Array<{ pct?: number }>;
}

async function fetchRugCheck(address: string): Promise<RugCheckSummary | null> {
  return fetchJsonWithTimeout<RugCheckSummary>(
    `https://api.rugcheck.xyz/v1/tokens/${encodeURIComponent(address)}/report/summary`
  );
}

function unknownSafetyInfo(isToken2022 = false): TokenSafetyInfo {
  return {
    level: "unknown",
    score: null,
    mintAuthorityRevoked: null,
    freezeAuthorityRevoked: null,
    top10HolderPct: null,
    lpLockedPct: null,
    isToken2022,
    risks: [],
  };
}

function buildSafetyInfo(rc: RugCheckSummary | null): TokenSafetyInfo {
  if (!rc) {
    return unknownSafetyInfo(false);
  }

  const risks: RiskItem[] = (rc.risks ?? []).map((r) => {
    const lvl = (r.level ?? "").toLowerCase();
    const mappedLevel: RiskItem["level"] =
      lvl === "danger" || lvl === "critical"
        ? "danger"
        : lvl === "warn" || lvl === "warning"
        ? "warn"
        : "info";
    return {
      name: r.name ?? "Risk flag",
      description: r.description,
      level: mappedLevel,
      score: r.score ?? 0,
    };
  });

  const hasMintRisk = risks.some((r) =>
    r.name.toLowerCase().includes("mintable")
  );
  const hasFreezeRisk = risks.some((r) =>
    r.name.toLowerCase().includes("freeze")
  );

  const mintAuthorityRevoked =
    rc.mintAuthority !== undefined
      ? rc.mintAuthority === null
      : rc.risks !== undefined
      ? !hasMintRisk
      : null;

  const freezeAuthorityRevoked =
    rc.freezeAuthority !== undefined
      ? rc.freezeAuthority === null
      : rc.risks !== undefined
      ? !hasFreezeRisk
      : null;

  let top10HolderPct: number | null = null;
  if (Array.isArray(rc.topHolders) && rc.topHolders.length > 0) {
    top10HolderPct = rc.topHolders
      .slice(0, 10)
      .reduce((acc, h) => acc + (h.pct ?? 0), 0);
  }

  const rawScore = rc.score_normalised ?? rc.score ?? null;
  const hasDangerRisk = risks.some((r) => r.level === "danger");
  const hasWarnRisk = risks.some((r) => r.level === "warn");

  let level: SafetyLevel = "safe";
  if (hasDangerRisk || (rawScore !== null && rawScore >= 50)) {
    level = "danger";
  } else if (hasWarnRisk || (rawScore !== null && rawScore >= 20)) {
    level = "caution";
  }

  return {
    level,
    score: rawScore,
    mintAuthorityRevoked,
    freezeAuthorityRevoked,
    top10HolderPct,
    lpLockedPct: typeof rc.lpLockedPct === "number" ? rc.lpLockedPct : null,
    isToken2022: rc.tokenProgram === TOKEN_2022_PROGRAM_ID,
    risks: risks.slice(0, 4),
  };
}

function getOrStartRugCheck(
  address: string,
  forceRefresh = false
): Promise<{ safety: TokenSafetyInfo; raw: RugCheckSummary | null }> {
  if (!forceRefresh) {
    const cached = rugCheckCache.get(address);
    if (cached && cached.expiresAt > Date.now()) {
      return Promise.resolve({ safety: cached.safety, raw: cached.raw });
    }
    const existing = rugCheckInFlight.get(address);
    if (existing) return existing;
  }

  const promise = (async () => {
    const raw = await fetchRugCheck(address);
    const safety = buildSafetyInfo(raw);

    if (rugCheckCache.size >= MAX_CACHE_ENTRIES && !rugCheckCache.has(address)) {
      const oldestKey = rugCheckCache.keys().next().value;
      if (oldestKey) rugCheckCache.delete(oldestKey);
    }

    rugCheckCache.set(address, {
      safety,
      raw,
      expiresAt: Date.now() + RUGCHECK_TTL_MS,
    });

    updateCachedTokenSafety(address, safety);
    return { safety, raw };
  })();

  rugCheckInFlight.set(address, promise);
  promise.finally(() => {
    if (rugCheckInFlight.get(address) === promise) {
      rugCheckInFlight.delete(address);
    }
  });

  return promise;
}

/* ---------- Solana RPC (Wallet Fallback) ---------- */
async function rpcCall<T>(
  rpcUrl: string,
  method: string,
  params: unknown[] | Record<string, unknown>
): Promise<T | null> {
  const res = await fetchJsonWithTimeout<{ result?: T; error?: unknown }>(
    rpcUrl,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method,
        params,
      }),
    },
    6500
  );
  if (!res || res.error) return null;
  return res.result ?? null;
}

async function inspectWallet(
  address: string,
  rpcUrl: string
): Promise<WalletInspectResult | null> {
  const [accountRes, sigsRes, solPrice] = await Promise.all([
    rpcCall<{
      value: {
        lamports: number;
        owner: string;
        executable: boolean;
      } | null;
    }>(rpcUrl, "getAccountInfo", [address, { encoding: "base64" }]),
    rpcCall<Array<{ blockTime?: number | null }>>(
      rpcUrl,
      "getSignaturesForAddress",
      [address, { limit: 10 }]
    ),
    getSolPriceUsd(),
  ]);

  if (accountRes === null && sigsRes === null) {
    return null;
  }

  const lamports = accountRes?.value?.lamports ?? 0;
  const solBalance = lamports / 1e9;
  const ownerProgram = accountRes?.value?.owner ?? null;
  const isExecutable = accountRes?.value?.executable ?? false;

  let tokenAccountCount: number | null = null;
  if (!isExecutable) {
    const tokenAccRes = await rpcCall<{ value: Array<unknown> }>(
      rpcUrl,
      "getTokenAccountsByOwner",
      [
        address,
        { programId: SPL_TOKEN_PROGRAM_ID },
        { encoding: "base64", dataSlice: { offset: 0, length: 0 } },
      ]
    );
    if (tokenAccRes?.value) {
      tokenAccountCount = tokenAccRes.value.length;
    }
  }

  const recentTxCount = Array.isArray(sigsRes) ? sigsRes.length : null;
  const lastActiveTime =
    Array.isArray(sigsRes) && sigsRes.length > 0
      ? sigsRes[0]?.blockTime ?? null
      : null;

  return {
    kind: "wallet",
    address,
    solBalance,
    solPriceUsd: solPrice,
    usdValue: solPrice !== null ? solBalance * solPrice : null,
    tokenAccountCount,
    isExecutable,
    ownerProgram,
    recentTxCount,
    lastActiveTime,
    fetchedAt: Date.now(),
  };
}

/* ---------- Helius DAS getAsset (On-Chain Token Metadata) ---------- */
interface HeliusAssetResult {
  interface?: string;
  content?: {
    metadata?: {
      name?: string;
      symbol?: string;
    };
    links?: {
      image?: string;
    };
  };
  token_info?: {
    symbol?: string;
    supply?: number;
    decimals?: number;
    token_program?: string;
    price_info?: {
      price_per_token?: number;
    };
  };
}

async function fetchHeliusAsset(
  rpcUrl: string,
  address: string
): Promise<HeliusAssetResult | null> {
  return rpcCall<HeliusAssetResult>(rpcUrl, "getAsset", { id: address });
}

function isHeliusFungibleToken(asset: HeliusAssetResult | null): boolean {
  if (!asset) return false;
  return (
    asset.interface === "FungibleToken" ||
    asset.interface === "FungibleAsset" ||
    typeof asset.token_info?.supply === "number" ||
    Boolean(asset.token_info?.token_program)
  );
}

function normalizeImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (trimmed.startsWith("ipfs://")) {
    return `https://ipfs.io/ipfs/${trimmed.slice(7)}`;
  }
  return trimmed;
}

/* ---------- Core Inspection Orchestrator ---------- */
async function inspectAddress(
  address: string,
  forceRefresh = false
): Promise<InspectResult> {
  if (!forceRefresh) {
    const cached = cache.get(address);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const sessionCached = await getSessionCache(address);
    if (sessionCached) {
      cache.set(address, sessionCached);
      return sessionCached.data;
    }
  }

  const existing = inFlight.get(address);
  if (existing && !forceRefresh) return existing;

  const task = (async (): Promise<InspectResult> => {
    const startedAt = Date.now();
    const settings = await getSettings();
    const isPumpSuffix = address.endsWith("pump");

    // Start RugCheck immediately in parallel (non-blocking)
    const rugCheckPromise = getOrStartRugCheck(address, forceRefresh);

    // Fire DexScreener, Helius getAsset, and (for pump addresses) Pump.fun bonding curve + SOL price in parallel
    const solPricePromise = isPumpSuffix ? getSolPriceUsd() : null;
    const [pair, asset, initialPumpCurve] = await Promise.all([
      fetchDexScreener(address),
      fetchHeliusAsset(settings.rpcUrl, address),
      isPumpSuffix
        ? fetchPumpFunBondingCurve(
            address,
            settings.rpcUrl,
            solPricePromise!
          )
        : Promise.resolve(null),
    ]);

    let pumpCurve = initialPumpCurve;
    const assetLooksLikeToken = isHeliusFungibleToken(asset);

    // If DexScreener returned null for a non-pump address that Helius identifies as a fungible token,
    // also check Pump.fun bonding curve cleanly (some Pump.fun tokens don't end with "pump")
    if (!pair && !isPumpSuffix && assetLooksLikeToken) {
      pumpCurve = await fetchPumpFunBondingCurve(
        address,
        settings.rpcUrl,
        getSolPriceUsd()
      );
    }

    // Check if RugCheck already finished or finishes within the remaining 250ms budget
    const remainingBudgetMs = Math.max(
      0,
      RUGCHECK_FAST_BUDGET_MS - (Date.now() - startedAt)
    );
    const fastRugCheck = await Promise.race([
      rugCheckPromise,
      new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), remainingBudgetMs)
      ),
    ]);

    const rugCheckRaw = fastRugCheck?.raw ?? null;
    const looksLikeToken =
      pair !== null ||
      pumpCurve !== null ||
      assetLooksLikeToken ||
      (rugCheckRaw !== null &&
        (Boolean(rugCheckRaw.tokenMeta?.symbol) ||
          Boolean(rugCheckRaw.tokenProgram)));

    if (looksLikeToken) {
      const rawSupply = asset?.token_info?.supply;
      const decimals = asset?.token_info?.decimals ?? 0;
      const assetSupply =
        typeof rawSupply === "number" && Number.isFinite(rawSupply)
          ? rawSupply / Math.pow(10, decimals)
          : null;
      const supply = assetSupply ?? pumpCurve?.supply ?? null;

      const dexPrice = pair?.priceUsd ? Number(pair.priceUsd) : null;
      const pumpPrice = pumpCurve?.priceUsd ?? null;
      const heliusPrice = asset?.token_info?.price_info?.price_per_token ?? null;
      const priceUsd =
        dexPrice !== null && Number.isFinite(dexPrice)
          ? dexPrice
          : pumpPrice !== null && Number.isFinite(pumpPrice)
          ? pumpPrice
          : heliusPrice !== null && Number.isFinite(heliusPrice)
          ? heliusPrice
          : null;

      const name = (
        pair?.baseToken?.name ||
        asset?.content?.metadata?.name ||
        rugCheckRaw?.tokenMeta?.name ||
        "Unknown Token"
      ).trim();

      const symbol = (
        pair?.baseToken?.symbol ||
        asset?.content?.metadata?.symbol ||
        asset?.token_info?.symbol ||
        rugCheckRaw?.tokenMeta?.symbol ||
        "TOKEN"
      ).trim();

      const imageUrl = normalizeImageUrl(
        pair?.info?.imageUrl || asset?.content?.links?.image
      );

      const isToken2022FromAsset =
        asset?.token_info?.token_program === TOKEN_2022_PROGRAM_ID;

      const safety: TokenSafetyInfo = fastRugCheck
        ? {
            ...fastRugCheck.safety,
            isToken2022: fastRugCheck.safety.isToken2022 || isToken2022FromAsset,
          }
        : unknownSafetyInfo(isToken2022FromAsset);

      const marketCap =
        pair?.marketCap ??
        pair?.fdv ??
        pumpCurve?.marketCap ??
        (priceUsd !== null && supply !== null ? priceUsd * supply : null);

      const liquidityUsd =
        pair?.liquidity?.usd ?? pumpCurve?.liquidityUsd ?? null;

      const result: TokenInspectResult = {
        kind: "token",
        address,
        name,
        symbol,
        imageUrl,
        hasDexPair: pair !== null,
        isPumpFun: isPumpSuffix || pumpCurve !== null,
        supply,
        bondingCurve: pumpCurve?.bondingCurve ?? null,
        priceUsd,
        priceChange: {
          m5: pair?.priceChange?.m5 ?? null,
          h1: pair?.priceChange?.h1 ?? null,
          h6: pair?.priceChange?.h6 ?? null,
          h24: pair?.priceChange?.h24 ?? null,
        },
        marketCap,
        fdv: pair?.fdv ?? null,
        liquidityUsd,
        volume24h: pair?.volume?.h24 ?? null,
        txns24h: pair?.txns?.h24 ?? null,
        dexId: pair?.dexId,
        pairAddress: pair?.pairAddress,
        pairCreatedAt: pair?.pairCreatedAt,
        safety,
        safetyLoading: !fastRugCheck,
        fetchedAt: Date.now(),
      };
      setCache(address, result);
      return result;
    }

    // Fallback to Solana RPC for wallet / program account inspection
    const wallet = await inspectWallet(address, settings.rpcUrl);
    if (wallet) {
      setCache(address, wallet);
      return wallet;
    }

    const unknownResult: InspectResult = {
      kind: "unknown",
      address,
      reason:
        "No DEX pair found and Solana RPC did not respond (check your RPC URL in SolPeek settings).",
      fetchedAt: Date.now(),
    };
    return unknownResult;
  })();

  inFlight.set(address, task);
  try {
    return await task;
  } finally {
    inFlight.delete(address);
  }
}

/* ---------- Prefetch Queue (Concurrency Limited) ---------- */
async function prefetchAddresses(addresses: string[]): Promise<void> {
  const uniqueUncached: string[] = [];
  const seen = new Set<string>();
  const now = Date.now();

  for (const addr of addresses) {
    if (!addr || typeof addr !== "string" || seen.has(addr)) continue;
    seen.add(addr);
    const cached = cache.get(addr);
    if (cached && cached.expiresAt > now) continue;
    if (inFlight.has(addr)) continue;
    uniqueUncached.push(addr);
    if (uniqueUncached.length >= MAX_PREFETCH_BATCH) break;
  }

  if (uniqueUncached.length === 0) return;

  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(PREFETCH_CONCURRENCY, uniqueUncached.length) },
    async () => {
      while (cursor < uniqueUncached.length) {
        const nextAddr = uniqueUncached[cursor++];
        try {
          await inspectAddress(nextAddr, false);
        } catch {
          // Prefetch is best-effort and silent
        }
      }
    }
  );

  await Promise.all(workers);
}

/* ---------- Message Listener ---------- */
chrome.runtime.onMessage.addListener(
  (
    message: InspectMessageRequest,
    _sender,
    sendResponse: (res: InspectMessageResponse) => void
  ) => {
    if (!message || typeof message !== "object") return false;

    if (message.type === "SOLPEEK_INSPECT" && message.address) {
      const hardTimeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Background lookup timed out")), 8000)
      );
      Promise.race([
        inspectAddress(message.address, Boolean(message.forceRefresh)),
        hardTimeout,
      ])
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) =>
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : "Inspection failed",
          })
        );
      return true;
    }

    if (message.type === "SOLPEEK_GET_SAFETY" && message.address) {
      getOrStartRugCheck(message.address, Boolean(message.forceRefresh))
        .then(({ safety }) => {
          updateCachedTokenSafety(message.address, safety);
          const cached = cache.get(message.address);
          const finalSafety =
            cached && cached.data.kind === "token"
              ? cached.data.safety
              : safety;
          sendResponse({ ok: true, safety: finalSafety });
        })
        .catch((err) =>
          sendResponse({
            ok: false,
            error:
              err instanceof Error ? err.message : "Safety check failed",
          })
        );
      return true;
    }

    if (
      message.type === "SOLPEEK_PREFETCH" &&
      Array.isArray(message.addresses)
    ) {
      void prefetchAddresses(message.addresses);
      sendResponse({ ok: true });
      return false;
    }

    return false;
  }
);
