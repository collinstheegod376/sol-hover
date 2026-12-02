import { DEFAULT_RPC_URL, DEFAULT_SETTINGS, SolPeekSettings } from "./types";

const STORAGE_KEY = "solpeek_settings_v1";
const LEGACY_PUBLIC_RPC = "https://api.mainnet-beta.solana.com";

export async function getSettings(): Promise<SolPeekSettings> {
  try {
    if (typeof chrome === "undefined" || !chrome.storage?.sync) {
      return DEFAULT_SETTINGS;
    }
    const result = await chrome.storage.sync.get(STORAGE_KEY);
    const stored = result[STORAGE_KEY] as Partial<SolPeekSettings> | undefined;
    if (!stored) return DEFAULT_SETTINGS;
    const rpcUrl =
      !stored.rpcUrl || stored.rpcUrl === LEGACY_PUBLIC_RPC
        ? DEFAULT_RPC_URL
        : stored.rpcUrl;
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      rpcUrl,
      sites: {
        ...DEFAULT_SETTINGS.sites,
        ...(stored.sites ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(
  next: SolPeekSettings
): Promise<SolPeekSettings> {
  if (typeof chrome !== "undefined" && chrome.storage?.sync) {
    await chrome.storage.sync.set({ [STORAGE_KEY]: next });
  }
  return next;
}

export function isHostEnabled(
  hostname: string,
  settings: SolPeekSettings
): boolean {
  if (!settings.enabled) return false;
  const host = hostname.toLowerCase();
  if (
    host === "x.com" ||
    host.endsWith(".x.com") ||
    host === "twitter.com" ||
    host.endsWith(".twitter.com")
  ) {
    return settings.sites.x;
  }
  if (host === "discord.com" || host.endsWith(".discord.com")) {
    return settings.sites.discord;
  }
  if (host === "web.telegram.org" || host.endsWith(".telegram.org")) {
    return settings.sites.telegram;
  }
  return settings.sites.other;
}
