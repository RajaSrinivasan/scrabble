import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}

function png(width, height, pixels) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    pixels.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const S = ["01110", "10001", "10000", "01110", "00001", "10001", "01110"];
const ONE = ["010", "110", "010", "010", "111"];

function inRound(px, py, x, y, w, h, rad) {
  if (px < x || py < y || px >= x + w || py >= y + h) return false;
  const right = x + w - 1;
  const bottom = y + h - 1;
  let cx = px;
  let cy = py;
  let corner = false;
  if (px < x + rad && py < y + rad) {
    cx = x + rad;
    cy = y + rad;
    corner = true;
  } else if (px > right - rad && py < y + rad) {
    cx = right - rad;
    cy = y + rad;
    corner = true;
  } else if (px < x + rad && py > bottom - rad) {
    cx = x + rad;
    cy = bottom - rad;
    corner = true;
  } else if (px > right - rad && py > bottom - rad) {
    cx = right - rad;
    cy = bottom - rad;
    corner = true;
  }
  if (!corner) return true;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= rad * rad;
}

function blit(pixels, size, glyph, gx, gy, scale, color) {
  for (let y = 0; y < glyph.length; y++) {
    for (let x = 0; x < glyph[y].length; x++) {
      if (glyph[y][x] !== "1") continue;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const px = gx + x * scale + dx;
          const py = gy + y * scale + dy;
          if (px < 0 || py < 0 || px >= size || py >= size) continue;
          const i = (py * size + px) * 4;
          pixels[i] = color[0];
          pixels[i + 1] = color[1];
          pixels[i + 2] = color[2];
          pixels[i + 3] = color[3];
        }
      }
    }
  }
}

function draw(size, maskable) {
  const pixels = Buffer.alloc(size * size * 4);
  const wood = [92, 59, 34, 255];
  const tile = [246, 231, 193, 255];
  const ink = [42, 33, 24, 255];
  const margin = maskable ? Math.round(size * 0.18) : Math.round(size * 0.08);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const inside = maskable || inRound(x, y, 0, 0, size, size, Math.round(size * 0.18));
      if (!inside) continue;
      pixels[i] = wood[0];
      pixels[i + 1] = wood[1];
      pixels[i + 2] = wood[2];
      pixels[i + 3] = 255;
    }
  }
  const x = margin;
  const y = margin;
  const w = size - margin * 2;
  const h = size - margin * 2;
  const rad = Math.round(size * 0.08);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      if (!inRound(px, py, x, y, w, h, rad)) continue;
      const i = (py * size + px) * 4;
      pixels[i] = tile[0];
      pixels[i + 1] = tile[1];
      pixels[i + 2] = tile[2];
      pixels[i + 3] = 255;
    }
  }
  const scale = Math.max(2, Math.round(size / 28));
  const gw = 5 * scale;
  const gh = 7 * scale;
  blit(pixels, size, S, Math.round((size - gw) / 2), Math.round((size - gh) / 2 - size * 0.02), scale, ink);
  const oneScale = Math.max(1, Math.round(scale * 0.45));
  blit(
    pixels,
    size,
    ONE,
    x + w - 3 * oneScale - Math.round(size * 0.06),
    y + h - 5 * oneScale - Math.round(size * 0.05),
    oneScale,
    ink,
  );
  return png(size, size, pixels);
}

writeFileSync("public/apple-touch-icon.png", draw(180, false));
writeFileSync("public/icon-192.png", draw(192, false));
writeFileSync("public/icon-512.png", draw(512, false));
writeFileSync("public/icon-512-maskable.png", draw(512, true));
