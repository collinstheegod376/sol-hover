import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { resolve } from "node:path";

// Minimal PNG encoder (RGBA) with zero external dependencies
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const rCorner = size * 0.24;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Rounded square SDF
      const dx = Math.max(Math.abs(x - cx) - (size / 2 - rCorner), 0);
      const dy = Math.max(Math.abs(y - cy) - (size / 2 - rCorner), 0);
      const distCorner = Math.hypot(dx, dy) - rCorner;

      if (distCorner > 0.75) {
        buf[idx + 3] = 0;
        continue;
      }

      const alphaBg = Math.min(1, Math.max(0, 0.75 - distCorner));

      // Background: deep slate-obsidian (#0B1215) with subtle teal top-left sheen
      const t = (x + y) / (2 * size);
      let r = Math.round(10 + (1 - t) * 10);
      let g = Math.round(18 + (1 - t) * 18);
      let b = Math.round(22 + (1 - t) * 20);

      // Subtle inner border
      if (distCorner > -Math.max(1.2, size * 0.045)) {
        r = 25;
        g = 211;
        b = 155;
      }

      // Normalized coords [-1, 1]
      const nx = (x - cx) / (size * 0.36);
      const ny = (y - cy) / (size * 0.36);

      // Almond "eye" outline (SolPeek)
      const eyeY = 0.58 * (1 - nx * nx);
      const inEye = Math.abs(nx) <= 1.0 && Math.abs(ny) <= eyeY;
      const onEyeRim =
        Math.abs(nx) <= 1.04 &&
        Math.abs(Math.abs(ny) - Math.max(0, eyeY)) < Math.max(0.14, 1.9 / size);

      // Iris / pupil circle
      const dCenter = Math.hypot(nx, ny);
      const onIris = dCenter <= 0.44 && dCenter >= 0.22;
      const inPupil = dCenter < 0.22;

      if (onEyeRim && Math.abs(nx) <= 1.02) {
        r = 20;
        g = 241;
        b = 149; // Solana emerald green #14F195
      } else if (inEye && onIris) {
        r = 0;
        g = 212;
        b = 170; // Crisp teal
      } else if (inEye && inPupil) {
        r = 235;
        g = 255;
        b = 248; // Bright crisp center dot
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = Math.round(alphaBg * 255);
    }
  }
  return encodePNG(size, size, buf);
}

const outDir = resolve(process.cwd(), "public/icons");
mkdirSync(outDir, { recursive: true });
for (const size of [16, 48, 128]) {
  writeFileSync(resolve(outDir, `icon${size}.png`), renderIcon(size));
}
console.log("✅ Generated icons in public/icons/");
