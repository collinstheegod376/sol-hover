import {
  isValidSolanaAddress,
  SOLANA_ADDRESS_CANDIDATE_REGEX,
} from "../shared/solana";
import { InspectMessageRequest } from "../shared/types";

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEXTAREA",
  "INPUT",
  "SELECT",
  "OPTION",
  "SVG",
  "CANVAS",
  "IFRAME",
]);

const HIGHLIGHT_STYLE_ID = "solpeek-page-style";
const PREFETCH_DEBOUNCE_MS = 250;
const PREFETCH_MAX_BATCH = 6;

let viewportObserver: IntersectionObserver | null = null;
const prefetchedAddresses = new Set<string>();
const pendingPrefetch = new Set<string>();
let prefetchTimer: number | null = null;

function flushPrefetchBatch() {
  prefetchTimer = null;
  if (pendingPrefetch.size === 0) return;

  const batch = Array.from(pendingPrefetch).slice(0, PREFETCH_MAX_BATCH);
  pendingPrefetch.clear();
  for (const addr of batch) {
    prefetchedAddresses.add(addr);
  }

  try {
    if (typeof chrome === "undefined" || !chrome.runtime?.id) return;
    const msg: InspectMessageRequest = {
      type: "SOLPEEK_PREFETCH",
      addresses: batch,
    };
    chrome.runtime.sendMessage(msg, () => {
      void chrome.runtime?.lastError;
    });
  } catch {
    // Ignore errors when extension context is unavailable or invalidated
  }
}

function initViewportObserver() {
  teardownViewportObserver();
  if (typeof IntersectionObserver === "undefined") return;

  viewportObserver = new IntersectionObserver(
    (entries) => {
      let added = false;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        viewportObserver?.unobserve(el);
        const addr = el.dataset?.solpeekAddr;
        if (addr && !prefetchedAddresses.has(addr)) {
          pendingPrefetch.add(addr);
          added = true;
        }
      }

      if (added) {
        if (prefetchTimer !== null) {
          window.clearTimeout(prefetchTimer);
        }
        prefetchTimer = window.setTimeout(
          flushPrefetchBatch,
          PREFETCH_DEBOUNCE_MS
        );
      }
    },
    { rootMargin: "150px" }
  );
}

function teardownViewportObserver() {
  if (viewportObserver) {
    viewportObserver.disconnect();
    viewportObserver = null;
  }
  if (prefetchTimer !== null) {
    window.clearTimeout(prefetchTimer);
    prefetchTimer = null;
  }
  pendingPrefetch.clear();
}

export function injectHighlightStyles() {
  if (document.getElementById(HIGHLIGHT_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = HIGHLIGHT_STYLE_ID;
  style.textContent = `
    .solpeek-addr {
      text-decoration: underline dotted rgba(20, 241, 149, 0.65) !important;
      text-underline-offset: 3px !important;
      cursor: pointer !important;
      border-radius: 3px;
      transition: background-color 120ms ease;
    }
    .solpeek-addr:hover {
      background-color: rgba(20, 241, 149, 0.14) !important;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
}

function shouldSkipNode(node: Node): boolean {
  let el: HTMLElement | null =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as HTMLElement)
      : node.parentElement;

  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.id === "solpeek-root") return true;
    if (el.classList?.contains("solpeek-addr")) return true;
    if (el.isContentEditable) return true;
    el = el.parentElement;
  }
  return false;
}

function processTextNode(textNode: Text) {
  const text = textNode.nodeValue;
  if (!text || text.length < 32) return;
  if (shouldSkipNode(textNode)) return;

  SOLANA_ADDRESS_CANDIDATE_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  const matches: Array<{ start: number; end: number; addr: string }> = [];

  while ((match = SOLANA_ADDRESS_CANDIDATE_REGEX.exec(text)) !== null) {
    const addr = match[1];
    if (isValidSolanaAddress(addr)) {
      matches.push({
        start: match.index,
        end: match.index + addr.length,
        addr,
      });
    }
  }

  if (matches.length === 0) return;

  const frag = document.createDocumentFragment();
  const createdSpans: HTMLSpanElement[] = [];
  let lastIdx = 0;

  for (const m of matches) {
    if (m.start > lastIdx) {
      frag.appendChild(document.createTextNode(text.slice(lastIdx, m.start)));
    }
    const span = document.createElement("span");
    span.className = "solpeek-addr";
    span.dataset.solpeekAddr = m.addr;
    span.textContent = m.addr;
    frag.appendChild(span);
    createdSpans.push(span);
    lastIdx = m.end;
  }

  if (lastIdx < text.length) {
    frag.appendChild(document.createTextNode(text.slice(lastIdx)));
  }

  if (textNode.parentNode) {
    textNode.parentNode.replaceChild(frag, textNode);
    if (viewportObserver) {
      for (const span of createdSpans) {
        viewportObserver.observe(span);
      }
    }
  }
}

export function scanSubtree(root: Node) {
  if (!root || shouldSkipNode(root)) return;

  if (root.nodeType === Node.TEXT_NODE) {
    processTextNode(root as Text);
    return;
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || node.nodeValue.length < 32) {
        return NodeFilter.FILTER_REJECT;
      }
      if (shouldSkipNode(node)) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const nodesToProcess: Text[] = [];
  let current: Node | null;
  while ((current = walker.nextNode())) {
    nodesToProcess.push(current as Text);
  }

  for (const textNode of nodesToProcess) {
    processTextNode(textNode);
  }
}

export function startDomObserver(): () => void {
  injectHighlightStyles();
  initViewportObserver();
  scanSubtree(document.body);

  let pendingNodes = new Set<Node>();
  let rafId: number | null = null;

  const flush = () => {
    rafId = null;
    const nodes = Array.from(pendingNodes);
    pendingNodes.clear();
    for (const node of nodes) {
      if (node.isConnected) {
        scanSubtree(node);
      }
    }
  };

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "childList") {
        for (const added of m.addedNodes) {
          if (
            added.nodeType === Node.ELEMENT_NODE &&
            ((added as HTMLElement).id === "solpeek-root" ||
              (added as HTMLElement).classList?.contains("solpeek-addr"))
          ) {
            continue;
          }
          pendingNodes.add(added);
        }
      } else if (m.type === "characterData" && m.target) {
        pendingNodes.add(m.target);
      }
    }
    if (pendingNodes.size > 0 && rafId === null) {
      rafId = requestAnimationFrame(flush);
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  return () => {
    observer.disconnect();
    if (rafId !== null) cancelAnimationFrame(rafId);
    teardownViewportObserver();
  };
}
