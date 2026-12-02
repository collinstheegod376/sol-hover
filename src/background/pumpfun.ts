import { ed25519 } from "@noble/curves/ed25519.js";
import type { BondingCurveInfo } from "../shared/types";

export const PUMP_FUN_PROGRAM_ID =
  "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";

const BASE58_ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const BASE58_MAP = new Int16Array(128).fill(-1);
for (let i = 0; i < BASE58_ALPHABET.length; i++) {
  BASE58_MAP[BASE58_ALPHABET.charCodeAt(i)] = i;
}

const INITIAL_REAL_TOKEN_RESERVES = 793_100_000; // 793.1M tokens (6 decimals)
const SEED_BONDING_CURVE = new TextEncoder().encode("bonding-curve");
const PDA_MARKER = new TextEncoder().encode("ProgramDerivedAddress");

export function base58Decode(input: string): Uint8Array | null {
  if (!input) return null;
  let zeros = 0;
  while (zeros < input.length && input[zeros] === "1") {
    zeros++;
  }

  const size = Math.ceil((input.length - zeros) * 0.733) + 1;
  const b256 = new Uint8Array(size);
  let length = 0;

  for (let i = zeros; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 128) return null;
    let carry = BASE58_MAP[code];
    if (carry === -1) return null;

    let j = 0;
    for (
      let k = size - 1;
      (carry !== 0 || j < length) && k >= 0;
      k--, j++
    ) {
      carry += 58 * b256[k];
      b256[k] = carry & 0xff;
      carry >>>= 8;
    }
    length = j;
  }

  let start = size - length;
  while (start < size && b256[start] === 0) {
    start++;
  }

  const result = new Uint8Array(zeros + (size - start));
  result.set(b256.subarray(start), zeros);
  return result;
}

export function base58Encode(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) {
    zeros++;
  }

  const size = Math.ceil((bytes.length - zeros) * 1.38) + 1;
  const b58 = new Uint8Array(size);
  let length = 0;

  for (let i = zeros; i < bytes.length; i++) {
    let carry = bytes[i];
    let j = 0;
    for (
      let k = size - 1;
      (carry !== 0 || j < length) && k >= 0;
      k--, j++
    ) {
      carry += 256 * b58[k];
      b58[k] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    length = j;
  }

  let start = size - length;
  while (start < size && b58[start] === 0) {
    start++;
  }

  let out = "1".repeat(zeros);
  for (let i = start; i < size; i++) {
    out += BASE58_ALPHABET[b58[i]];
  }
  return out;
}

const PUMP_PROGRAM_ID_BYTES = base58Decode(PUMP_FUN_PROGRAM_ID)!;

function isOnEd25519Curve(bytes: Uint8Array): boolean {
  try {
    ed25519.Point.fromBytes(bytes);
    return true;
  } catch {
    return false;
  }
}

export async function derivePumpFunBondingCurvePda(
  mintAddress: string
): Promise<string | null> {
  const mintBytes = base58Decode(mintAddress);
  if (!mintBytes || mintBytes.length !== 32) return null;

  const totalLen =
    SEED_BONDING_CURVE.length +
    mintBytes.length +
    1 +
    PUMP_PROGRAM_ID_BYTES.length +
    PDA_MARKER.length;

  const seedBuf = new Uint8Array(totalLen);
  let offset = 0;
  seedBuf.set(SEED_BONDING_CURVE, offset);
  offset += SEED_BONDING_CURVE.length;
  seedBuf.set(mintBytes, offset);
  offset += mintBytes.length;
  const bumpOffset = offset;
  offset += 1;
  seedBuf.set(PUMP_PROGRAM_ID_BYTES, offset);
  offset += PUMP_PROGRAM_ID_BYTES.length;
  seedBuf.set(PDA_MARKER, offset);

  for (let bump = 255; bump >= 0; bump--) {
    seedBuf[bumpOffset] = bump;
    const hashBuf = await crypto.subtle.digest("SHA-256", seedBuf);
    const hash = new Uint8Array(hashBuf);
    if (!isOnEd25519Curve(hash)) {
      return base58Encode(hash);
    }
  }

  return null;
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export interface DecodedBondingCurve {
  virtualTokenReserves: bigint;
  virtualSolReserves: bigint;
  realTokenReserves: bigint;
  realSolReserves: bigint;
  tokenTotalSupply: bigint;
  complete: boolean;
}

export function decodeBondingCurveData(
  base64Data: string
): DecodedBondingCurve | null {
  try {
    const bytes = base64ToBytes(base64Data);
    if (bytes.byteLength < 49) return null;

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {
      virtualTokenReserves: view.getBigUint64(8, true),
      virtualSolReserves: view.getBigUint64(16, true),
      realTokenReserves: view.getBigUint64(24, true),
      realSolReserves: view.getBigUint64(32, true),
      tokenTotalSupply: view.getBigUint64(40, true),
      complete: bytes[48] === 1,
    };
  } catch {
    return null;
  }
}

export interface PumpFunBondingCurveResult {
  pda: string;
  priceInSol: number;
  priceUsd: number | null;
  supply: number;
  marketCap: number | null;
  liquidityUsd: number | null;
  bondingCurve: BondingCurveInfo;
}

export async function fetchPumpFunBondingCurve(
  mintAddress: string,
  rpcUrl: string,
  solPriceUsdOrPromise: number | null | Promise<number | null>,
  timeoutMs = 5500
): Promise<PumpFunBondingCurveResult | null> {
  const pda = await derivePumpFunBondingCurvePda(mintAddress);
  if (!pda) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let accountValue: {
    data?: [string, string] | string;
    owner?: string;
  } | null = null;

  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [pda, { encoding: "base64" }],
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      result?: {
        value?: {
          data?: [string, string] | string;
          owner?: string;
        } | null;
      };
      error?: unknown;
    };
    if (json.error || !json.result?.value) return null;
    accountValue = json.result.value;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }

  if (accountValue.owner && accountValue.owner !== PUMP_FUN_PROGRAM_ID) {
    return null;
  }

  const base64Data = Array.isArray(accountValue.data)
    ? accountValue.data[0]
    : typeof accountValue.data === "string"
    ? accountValue.data
    : null;

  if (!base64Data) return null;

  const decoded = decodeBondingCurveData(base64Data);
  if (!decoded || decoded.virtualTokenReserves === 0n) return null;

  const solPriceUsd = await solPriceUsdOrPromise;

  const virtualSol = Number(decoded.virtualSolReserves) / 1e9;
  const virtualTokens = Number(decoded.virtualTokenReserves) / 1e6;
  const realSol = Number(decoded.realSolReserves) / 1e9;
  const realTokens = Number(decoded.realTokenReserves) / 1e6;
  const supply = Number(decoded.tokenTotalSupply) / 1e6;

  const priceInSol = virtualSol / virtualTokens;
  const priceUsd =
    solPriceUsd !== null && Number.isFinite(solPriceUsd)
      ? priceInSol * solPriceUsd
      : null;
  const marketCap = priceUsd !== null ? priceUsd * supply : null;
  const liquidityUsd =
    solPriceUsd !== null && Number.isFinite(solPriceUsd)
      ? realSol * solPriceUsd
      : null;

  const progressPct = decoded.complete
    ? 100
    : Math.max(
        0,
        Math.min(
          100,
          ((INITIAL_REAL_TOKEN_RESERVES - realTokens) /
            INITIAL_REAL_TOKEN_RESERVES) *
            100
        )
      );

  return {
    pda,
    priceInSol,
    priceUsd,
    supply,
    marketCap,
    liquidityUsd,
    bondingCurve: {
      progressPct,
      realSolReserves: realSol,
      virtualSolReserves: virtualSol,
      complete: decoded.complete,
    },
  };
}
