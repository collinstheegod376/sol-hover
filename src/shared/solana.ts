const BASE58_ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const BASE58_MAP = new Map<string, number>();
for (let i = 0; i < BASE58_ALPHABET.length; i++) {
  BASE58_MAP.set(BASE58_ALPHABET[i], i);
}

/**
 * Regex for candidate Solana Base58 addresses (32-44 chars) bounded by non-Base58 characters.
 */
export const SOLANA_ADDRESS_CANDIDATE_REGEX =
  /(?<![1-9A-HJ-NP-Za-km-z])([1-9A-HJ-NP-Za-km-z]{32,44})(?![1-9A-HJ-NP-Za-km-z])/g;

/**
 * Decodes a Base58 string and returns true ONLY if it decodes to an exact 32-byte Solana public key.
 * Eliminates almost all false positives (random tokens, hashes, YouTube IDs, long words).
 */
export function isValidSolanaAddress(candidate: string): boolean {
  if (candidate.length < 32 || candidate.length > 44) return false;

  // Reject all-lowercase or all-uppercase strings that are likely normal words/hex unless valid 32-byte
  // Still decode to verify exact 32-byte length:
  const bytes: number[] = [0];
  for (let i = 0; i < candidate.length; i++) {
    const val = BASE58_MAP.get(candidate[i]);
    if (val === undefined) return false;
    let carry = val;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }

  // Count leading '1's (each represents a leading 0x00 byte)
  let leadingZeros = 0;
  for (let i = 0; i < candidate.length && candidate[i] === "1"; i++) {
    leadingZeros++;
  }

  // Exact byte length (if all zeros, bytes is [0], adjust accordingly)
  const decodedLength =
    leadingZeros === candidate.length
      ? leadingZeros
      : leadingZeros + bytes.length;

  if (decodedLength !== 32) return false;

  // Extra heuristic: reject strings that have no digits AND no uppercase (e.g., long concatenated lowercase words)
  // Real Ed25519 keys have high entropy; probability of 32 random bytes being all lowercase is < 10^-15.
  const hasUpper = /[A-Z]/.test(candidate);
  const hasLower = /[a-z]/.test(candidate);
  const hasDigit = /[1-9]/.test(candidate);
  if (
    candidate !== "11111111111111111111111111111111" &&
    (!hasDigit || (!hasUpper && !hasLower))
  ) {
    return false;
  }

  return true;
}

export function shortenAddress(addr: string, start = 4, end = 4): string {
  if (addr.length <= start + end + 3) return addr;
  return `${addr.slice(0, start)}…${addr.slice(-end)}`;
}

export function formatUsdPrice(price: number | null): string {
  if (price === null || !Number.isFinite(price)) return "—";
  if (price === 0) return "$0.00";
  if (price >= 1000) {
    return `$${price.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }
  if (price >= 1) {
    return `$${price.toFixed(2)}`;
  }
  if (price >= 0.01) {
    return `$${price.toFixed(4)}`;
  }
  if (price >= 0.0001) {
    return `$${price.toFixed(6)}`;
  }
  // Subscript-style compact notation for micro-cap tokens (e.g., $0.0₅1234)
  const str = price.toFixed(12);
  const match = str.match(/^0\.(0+)(\d{1,4})/);
  if (match) {
    const zeros = match[1].length;
    const digits = match[2];
    const subDigits = String(zeros)
      .split("")
      .map((d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)])
      .join("");
    return `$0.0${subDigits}${digits}`;
  }
  return `$${price.toExponential(2)}`;
}

export function formatCompactUsd(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${val.toFixed(0)}`;
}

export function formatCompactNumber(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  if (val >= 1_000_000_000_000) return `${(val / 1_000_000_000_000).toFixed(2)}T`;
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return val.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function formatPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  const sign = val > 0 ? "+" : "";
  if (Math.abs(val) >= 1000) return `${sign}${(val / 1000).toFixed(1)}K%`;
  return `${sign}${val.toFixed(1)}%`;
}

export function formatRelativeTime(unixMs?: number): string {
  if (!unixMs) return "—";
  const diffSec = Math.max(0, Math.floor((Date.now() - unixMs) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 365) return `${days}d ago`;
  return `${(days / 365).toFixed(1)}y ago`;
}
