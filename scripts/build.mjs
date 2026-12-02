import { build } from "vite";
import react from "@vitejs/plugin-react";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const distDir = resolve(root, "dist");
const isWatch = process.argv.includes("--watch");

function loadLocalRpcUrl() {
  if (process.env.SOLPEEK_DEFAULT_RPC_URL) {
    return process.env.SOLPEEK_DEFAULT_RPC_URL.trim();
  }
  const envPath = resolve(root, ".env.local");
  if (existsSync(envPath)) {
    const raw = readFileSync(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*SOLPEEK_DEFAULT_RPC_URL\s*=\s*(.+)\s*$/);
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  return "https://api.mainnet-beta.solana.com";
}

if (!isWatch && existsSync(distDir)) {
  rmSync(distDir, { recursive: true, force: true });
}
mkdirSync(distDir, { recursive: true });

// 1. Copy public/ (manifest.json, icons) into dist/
cpSync(resolve(root, "public"), distDir, { recursive: true });

const defaultRpcUrl = loadLocalRpcUrl();

const commonDefine = {
  "process.env.NODE_ENV": JSON.stringify("production"),
  __SOLPEEK_DEFAULT_RPC__: JSON.stringify(defaultRpcUrl),
};

async function runBuilds() {
  // 2. Build Popup (HTML + React)
  await build({
    configFile: false,
    root,
    base: "./",
    plugins: [react()],
    define: commonDefine,
    build: {
      outDir: distDir,
      emptyOutDir: false,
      sourcemap: false,
      rollupOptions: {
        input: {
          popup: resolve(root, "popup.html"),
        },
        output: {
          entryFileNames: "assets/[name].js",
          chunkFileNames: "assets/[name]-[hash].js",
          assetFileNames: "assets/[name].[ext]",
        },
      },
    },
  });

  // 3. Build Background Service Worker (single ESM bundle)
  await build({
    configFile: false,
    root,
    define: commonDefine,
    build: {
      outDir: distDir,
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: resolve(root, "src/background/index.ts"),
        name: "SolPeekBackground",
        formats: ["es"],
        fileName: () => "background.js",
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // 4. Build Content Script (single IIFE bundle with React + Shadow DOM card)
  await build({
    configFile: false,
    root,
    plugins: [react()],
    define: commonDefine,
    build: {
      outDir: distDir,
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: resolve(root, "src/content/index.tsx"),
        name: "SolPeekContent",
        formats: ["iife"],
        fileName: () => "content.js",
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  console.log("\n✅ SolPeek extension built to dist/");
}

runBuilds().catch((err) => {
  console.error("Build failed:", err);
  process.exit(1);
});
