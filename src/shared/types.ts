export type SafetyLevel = "safe" | "caution" | "danger" | "unknown";

export interface RiskItem {
  name: string;
  description?: string;
  level: "info" | "warn" | "danger";
  score: number;
}

export interface TokenSafetyInfo {
  level: SafetyLevel;
  score: number | null; // RugCheck raw score (lower = safer)
  mintAuthorityRevoked: boolean | null;
  freezeAuthorityRevoked: boolean | null;
  top10HolderPct: number | null;
  lpLockedPct: number | null;
  isToken2022: boolean;
  risks: RiskItem[];
}

export interface BondingCurveInfo {
  progressPct: number; // 0 - 100
  realSolReserves: number; // in SOL
  virtualSolReserves: number; // in SOL
  complete: boolean;
}

export interface TokenInspectResult {
  kind: "token";
  address: string;
  name: string;
  symbol: string;
  imageUrl?: string;
  hasDexPair: boolean;
  isPumpFun: boolean;
  supply: number | null;
  bondingCurve?: BondingCurveInfo | null;
  priceUsd: number | null;
  priceChange: {
    m5: number | null;
    h1: number | null;
    h6: number | null;
    h24: number | null;
  };
  marketCap: number | null;
  fdv: number | null;
  liquidityUsd: number | null;
  volume24h: number | null;
  txns24h: {
    buys: number;
    sells: number;
  } | null;
  dexId?: string;
  pairAddress?: string;
  pairCreatedAt?: number;
  safety: TokenSafetyInfo;
  safetyLoading?: boolean;
  fetchedAt: number;
}

export interface WalletInspectResult {
  kind: "wallet";
  address: string;
  solBalance: number;
  solPriceUsd: number | null;
  usdValue: number | null;
  tokenAccountCount: number | null;
  isExecutable: boolean;
  ownerProgram: string | null;
  recentTxCount: number | null;
  lastActiveTime: number | null; // unix seconds
  fetchedAt: number;
}

export interface UnknownInspectResult {
  kind: "unknown";
  address: string;
  reason: string;
  fetchedAt: number;
}

export type InspectResult =
  | TokenInspectResult
  | WalletInspectResult
  | UnknownInspectResult;

export type InspectMessageRequest =
  | {
      type: "SOLPEEK_INSPECT";
      address: string;
      forceRefresh?: boolean;
    }
  | {
      type: "SOLPEEK_GET_SAFETY";
      address: string;
      forceRefresh?: boolean;
    }
  | {
      type: "SOLPEEK_PREFETCH";
      addresses: string[];
    };

export interface InspectMessageResponse {
  ok: boolean;
  data?: InspectResult;
  safety?: TokenSafetyInfo;
  error?: string;
}

export interface SolPeekSettings {
  enabled: boolean;
  sites: {
    x: boolean;
    discord: boolean;
    telegram: boolean;
    other: boolean;
  };
  rpcUrl: string;
  hoverDelayMs: number;
}

declare const __SOLPEEK_DEFAULT_RPC__: string | undefined;

export const DEFAULT_RPC_URL =
  typeof __SOLPEEK_DEFAULT_RPC__ !== "undefined" && __SOLPEEK_DEFAULT_RPC__
    ? __SOLPEEK_DEFAULT_RPC__
    : "https://api.mainnet-beta.solana.com";

export const DEFAULT_SETTINGS: SolPeekSettings = {
  enabled: true,
  sites: {
    x: true,
    discord: true,
    telegram: true,
    other: true,
  },
  rpcUrl: DEFAULT_RPC_URL,
  hoverDelayMs: 180,
};
