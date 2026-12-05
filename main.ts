// THE WORLD IN ONE DAY — a one-page newspaper for 4 December 2026.
// Dependency-free Node program: it paints a 1024x1024 front page into its
// own pixel buffer with a hand-drawn bitmap font, then encodes the buffer
// as a PNG using only node:zlib. No network, no assets, deterministic.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

function put(x, y, c) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function rect(x, y, w, h, c) {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(W, Math.round(x + w));
  const y1 = Math.min(H, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * W + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      i += 3;
    }
  }
}

function frame(x, y, w, h, t, c) {
  rect(x, y, w, t, c);
  rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c);
  rect(x + w - t, y, t, h, c);
}

function disc(cx, cy, r, c) {
  const r2 = r * r;
  for (let yy = Math.floor(cy - r); yy <= cy + r; yy++) {
    for (let xx = Math.floor(cx - r); xx <= cx + r; xx++) {
      const dx = xx - cx;
      const dy = yy - cy;
      if (dx * dx + dy * dy <= r2) put(xx, yy, c);
    }
  }
}

function ellipse(cx, cy, rx, ry, c) {
  for (let yy = Math.floor(cy - ry); yy <= cy + ry; yy++) {
    const f = 1 - ((yy - cy) * (yy - cy)) / (ry * ry);
    if (f < 0) continue;
    const half = rx * Math.sqrt(f);
    rect(cx - half, yy, half * 2, 1, c);
  }
}

function tri(x1, y1, x2, y2, x3, y3, c) {
  const minX = Math.max(0, Math.floor(Math.min(x1, x2, x3)));
  const maxX = Math.min(W - 1, Math.ceil(Math.max(x1, x2, x3)));
  const minY = Math.max(0, Math.floor(Math.min(y1, y2, y3)));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(y1, y2, y3)));
  const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
  if (d === 0) return;
  for (let yy = minY; yy <= maxY; yy++) {
    for (let xx = minX; xx <= maxX; xx++) {
      const a = ((y2 - y3) * (xx - x3) + (x3 - x2) * (yy - y3)) / d;
      const b = ((y3 - y1) * (xx - x3) + (x1 - x3) * (yy - y3)) / d;
      const g = 1 - a - b;
      if (a >= 0 && b >= 0 && g >= 0) put(xx, yy, c);
    }
  }
}

// Thick straight stroke: walk the segment and stamp a square brush.
function stroke(x1, y1, x2, y2, t, c) {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
  const half = Math.floor(t / 2);
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(x1 + ((x2 - x1) * s) / steps);
    const y = Math.round(y1 + ((y2 - y1) * s) / steps);
    rect(x - half, y - half, t, t, c);
  }
}

// ---- PNG encoding -------------------------------------------------------

const crcTable = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let v = n;
    for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
    table[n] = v;
  }
  return table;
})();

function crc32(buf) {
  let v = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    v = crcTable[(v ^ buf[i]) & 0xff] ^ (v >>> 8);
  }
  return (v ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePNG() {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    const rowStart = y * (W * 3 + 1);
    raw[rowStart] = 0; // filter: none
    Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, rowStart + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- Bitmap font --------------------------------------------------------
// Every glyph lives on a 7-row grid; widths vary per letter so the text
// feels like a real newspaper face rather than a monospace block.
// '#' marks an inked cell, anything else is paper.

const FONT = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["####", "#...", "#...", "###.", "#...", "#...", "####"],
  F: ["####", "#...", "#...", "###.", "#...", "#...", "#..."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["###", ".#.", ".#.", ".#.", ".#.", ".#.", "###"],
  J: ["..##", "...#", "...#", "...#", "...#", "#..#", ".##."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#...", "#...", "#...", "#...", "#...", "#...", "####"],
  M: ["#....#", "##..##", "# ## #", "#....#", "#....#", "#....#", "#....#"],
  N: ["#...#", "##..#", "#.#.#", "#.#.#", "#..##", "#..##", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#.....#", "#.....#", "#.....#", "#..#..#", "#.#.#.#", "#.#.#.#", ".#...#."],
  X: ["#...#", ".#.#.", ".#.#.", "..#..", ".#.#.", ".#.#.", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#..##", "#.#.#", "##..#", "#...#", "#...#", ".###."],
  "1": [".#.", "##.", ".#.", ".#.", ".#.", ".#.", "###"],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "...#.", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": ["...", "...", "...", "...", "...", "...", "..."],
  "•": ["..", "..", "..", "##", "##", "..", ".."],
  ".": ["..", "..", "..", "..", "..", "..", "##"],
  ",": ["..", "..", "..", "..", "..", "##", "#."],
  "'": ["##", "#.", "..", "..", "..", "..", ".."],
  ":": ["..", "..", "##", "..", "..", "##", ".."],
  "-": ["....", "....", "....", "####", "....", "....", "...."],
  "!": ["#", "#", "#", "#", "#", ".", "#"],
};

function glyphOf(ch) {
  return FONT[ch] || FONT[" "];
}

function textWidth(text, sx, tracking) {
  let w = 0;
  for (const ch of text) w += glyphOf(ch)[0].length * sx;
  if (text.length > 1) w += tracking * (text.length - 1);
  return w;
}

// Draw one line of text with its top-left corner at (x, y). sx/sy are the
// pixel size of one font cell horizontally/vertically; tracking is the
// extra gap, in pixels, inserted between characters.
function drawText(text, x, y, sx, sy, color, tracking) {
  let cx = x;
  for (const ch of text) {
    const g = glyphOf(ch);
    for (let row = 0; row < 7; row++) {
      const line = g[row];
      for (let col = 0; col < line.length; col++) {
        if (line[col] === "#") rect(cx + col * sx, y + row * sy, sx, sy, color);
      }
    }
    cx += g[0].length * sx + tracking;
  }
  return cx - tracking;
}

function drawTextCentered(text, cx, y, sx, sy, color, tracking) {
  const w = textWidth(text, sx, tracking);
  drawText(text, Math.round(cx - w / 2), y, sx, sy, color, tracking);
}

// ---- Palette ------------------------------------------------------------

const PAPER = [242, 236, 220];
const INK = [33, 37, 48];
const NAVY = [30, 58, 95];
const RED = [176, 49, 40];
const KICKER_BLUE = [44, 97, 146];
const KICKER_BROWN = [140, 101, 22];
const FAINT = [112, 106, 94];
const WHITE = [249, 247, 241];

// ---- Lead scene: night at the Sarov research centre ---------------------

function drawScene(x, y, w, h) {
  const SKY = [57, 52, 68];
  const DARK = [25, 25, 33];
  const GROUND = [15, 15, 19];
  const LIT = [243, 183, 62];
  const ORANGE = [235, 122, 34];
  const YELLOW = [250, 199, 66];
  rect(x, y, w, h, SKY);

  // Smoke drifting from the cooling tower.
  ellipse(x + 92, y + 22, 17, 8, [112, 106, 118]);
  ellipse(x + 116, y + 12, 12, 6, [96, 91, 104]);

  // Cooling tower silhouette: rows widen as they descend.
  const towerTop = y + 34;
  const towerBot = y + h - 26;
  for (let yy = towerTop; yy < towerBot; yy++) {
    const f = (yy - towerTop) / (towerBot - towerTop);
    const half = 15 + f * 15;
    rect(x + 78 - half, yy, half * 2, 1, DARK);
  }
  rect(x + 60, y + 30, 36, 7, DARK); // rim

  // Two office blocks with lit windows.
  const block = (bx, by, bw, bh, cols, rows) => {
    rect(bx, by, bw, bh, DARK);
    for (let r = 0; r < rows; r++) {
      for (let cix = 0; cix < cols; cix++) {
        if ((r * 7 + cix * 3) % 4 === 0) continue; // a few dark windows
        rect(bx + 8 + cix * 13, by + 9 + r * 14, 5, 6, LIT);
      }
    }
  };
  block(x + 128, y + 88, 84, 86, 5, 5);
  block(x + 282, y + 100, 58, 74, 3, 4);

  // The blast: a starburst with a hot core, over the second block.
  const bx = x + 250;
  const by = y + 82;
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    stroke(bx, by, bx + Math.cos(a) * 30, by + Math.sin(a) * 30, 5, ORANGE);
  }
  disc(bx, by, 14, YELLOW);
  disc(bx, by, 7, [255, 232, 150]);

  // Fire where the blast meets the ground.
  tri(x + 196, y + h - 26, x + 222, y + h - 62, x + 248, y + h - 26, ORANGE);
  tri(x + 208, y + h - 26, x + 222, y + h - 48, x + 236, y + h - 26, YELLOW);

  // Radiation warning sign on a pole, right of the scene.
  rect(x + 356, y + 108, 4, 66, [18, 18, 18]);
  disc(x + 358, y + 92, 16, YELLOW);
  disc(x + 358, y + 92, 3, INK);
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + (k * 2 * Math.PI) / 3;
    disc(x + 358 + Math.cos(a) * 8, y + 92 + Math.sin(a) * 8, 4, INK);
  }

  rect(x, y + h - 26, w, 26, GROUND); // ground strip
}

// ---- Small panel icons (54x54 each) -------------------------------------

function iconDiplomacy(x, y) {
  rect(x, y, 54, 54, [233, 227, 208]);
  frame(x, y, 54, 54, 3, NAVY);
  rect(x + 10, y + 17, 34, 22, WHITE);
  frame(x + 10, y + 17, 34, 22, 2, INK);
  stroke(x + 11, y + 18, x + 27, y + 30, 2, INK); // envelope flap
  stroke(x + 43, y + 18, x + 27, y + 30, 2, INK);
  stroke(x + 10, y + 10, x + 44, y + 44, 4, RED); // the red cross-out
  stroke(x + 44, y + 10, x + 10, y + 44, 4, RED);
}

function iconShip(x, y) {
  rect(x, y, 54, 54, [203, 220, 229]);
  rect(x + 15, y + 16, 22, 12, RED); // container stack
  rect(x + 19, y + 6, 4, 10, INK); // mast
  tri(x + 4, y + 30, x + 50, y + 30, x + 42, y + 42, INK); // hull
  rect(x + 4, y + 28, 46, 4, INK);
  rect(x, y + 45, 54, 9, KICKER_BLUE); // sea
  rect(x + 6, y + 48, 9, 3, WHITE);
  rect(x + 24, y + 50, 9, 3, WHITE);
  rect(x + 40, y + 48, 9, 3, WHITE);
}

function iconCandle(x, y) {
  rect(x, y, 54, 54, [34, 39, 60]);
  disc(x + 27, y + 17, 10, [74, 66, 52]); // halo
  disc(x + 27, y + 15, 5, [250, 176, 44]); // flame
  disc(x + 27, y + 17, 2, [255, 226, 130]);
  rect(x + 26, y + 21, 2, 4, INK); // wick
  rect(x + 22, y + 25, 11, 22, WHITE); // candle body
  rect(x + 18, y + 47, 19, 3, [160, 150, 130]); // base
}

function iconThermo(x, y) {
  rect(x, y, 54, 54, [235, 198, 104]);
  rect(x + 24, y + 6, 8, 32, WHITE);
  frame(x + 24, y + 6, 8, 32, 2, INK);
  rect(x + 26, y + 18, 4, 20, RED); // mercury column
  disc(x + 28, y + 43, 8, RED);
  disc(x + 28, y + 43, 8, RED);
  frame(x + 24, y + 6, 8, 32, 2, INK);
  rect(x + 36, y + 12, 7, 2, INK); // scale ticks
  rect(x + 36, y + 20, 7, 2, INK);
  rect(x + 36, y + 28, 7, 2, INK);
}

function iconChart(x, y) {
  rect(x, y, 54, 54, [240, 234, 219]);
  stroke(x + 11, y + 8, x + 11, y + 44, 3, INK); // axes
  stroke(x + 11, y + 44, x + 47, y + 44, 3, INK);
  stroke(x + 14, y + 15, x + 24, y + 21, 4, RED); // the falling line
  stroke(x + 24, y + 21, x + 31, y + 18, 4, RED);
  stroke(x + 31, y + 18, x + 43, y + 35, 4, RED);
  tri(x + 38, y + 30, x + 47, y + 40, x + 36, y + 41, RED); // arrowhead
}

function iconFlag(x, y) {
  rect(x, y, 54, 54, [34, 39, 60]);
  rect(x + 15, y + 13, 8, 28, [42, 77, 155]);
  rect(x + 23, y + 13, 8, 28, [246, 246, 246]);
  rect(x + 31, y + 13, 8, 28, [198, 54, 44]);
  frame(x + 15, y + 13, 24, 28, 2, [12, 12, 16]);
}

// ---- Page composition ---------------------------------------------------

function panel(x, y, h, icon, kickerColor, kicker, headline, sub) {
  frame(x, y, 308, h, 2, INK);
  icon(x + 14, y + 14);
  const ky = kicker.length > 1 ? y + 16 : y + 28;
  kicker.forEach((line, i) =>
    drawText(line, x + 82, ky + i * 20, 2, 2, kickerColor, 1)
  );
  headline.forEach((line, i) =>
    drawText(line, x + 14, y + 84 + i * 36, 3, 4, INK, 2)
  );
  sub.forEach((line, i) =>
    drawText(line, x + 14, y + 196 + i * 19, 2, 2, INK, 1)
  );
}

function compose() {
  rect(0, 0, W, H, PAPER);
  frame(10, 10, 1004, 1004, 3, INK);
  frame(19, 19, 986, 986, 1, INK);

  // Masthead and standfirst.
  drawTextCentered("THE WORLD IN ONE DAY", 512, 28, 9, 9, INK, 9);
  rect(28, 100, 968, 2, INK);
  rect(28, 106, 968, 1, INK);
  drawTextCentered(
    "ALL THE NEWS OF ONE DAY • ON ONE PAGE",
    512, 112, 2, 2, FAINT, 2
  );

  // Date bar.
  rect(36, 134, 952, 52, NAVY);
  drawTextCentered("FRIDAY • DECEMBER 4 • 2026", 512, 143, 5, 5, WHITE, 8);

  // Lead story.
  frame(36, 202, 952, 232, 2, INK);
  drawScene(54, 218, 372, 200);
  drawText("SAROV • RUSSIA", 448, 220, 3, 3, RED, 4);
  drawText("DEADLY BLAST AT", 448, 250, 5, 6, INK, 4);
  drawText("RUSSIA'S NUCLEAR", 448, 300, 5, 6, INK, 4);
  drawText("RESEARCH LAB", 448, 350, 5, 6, INK, 4);
  drawText("FIRE AT THE SAROV ARMS CENTRE LEAVES", 448, 400, 2, 2, INK, 1);
  drawText("FIVE DEAD. MOSCOW: NO RADIATION LEAK.", 448, 419, 2, 2, INK, 1);

  // First row of stories.
  panel(36, 448, 236, iconDiplomacy, KICKER_BLUE,
    ["EUROPE •", "DIPLOMACY"],
    ["ENVOYS CALLED IN", "OVER 'FAKE' MACRON", "TRANSCRIPT"],
    ["LONDON AND PARIS SAY", "IT IS A FORGERY"]);
  panel(358, 448, 236, iconShip, KICKER_BLUE,
    ["MIDDLE EAST •", "ENERGY"],
    ["IRAN SAYS TANKERS", "STRUCK MINES IN", "HORMUZ STRAIT"],
    ["FEARS GROW FOR THE", "WORLD'S KEY OIL ROUTE"]);
  panel(680, 448, 236, iconCandle, KICKER_BLUE,
    ["UKRAINE • WAR"],
    ["KYIV IN MOURNING", "AFTER NEW DEADLY", "STRIKES"],
    ["A CITYWIDE DAY OF", "MOURNING IS HELD"]);

  // Second row of stories.
  panel(36, 698, 232, iconThermo, KICKER_BROWN,
    ["CLIMATE • SCIENCE"],
    ["RECORD EL NINO", "WILL LAST WELL", "INTO NEXT YEAR"],
    ["THE STRONGEST EVER SEEN,", "THE UN WARNS"]);
  panel(358, 698, 232, iconChart, KICKER_BROWN,
    ["ECONOMY • AMERICA"],
    ["US JOBS SHRINK BY", "6,000 IN NOVEMBER", "AS HIRING COOLS"],
    ["THE FIGURES MISS WHAT", "FORECASTS EXPECTED"]);
  panel(680, 698, 232, iconFlag, RED,
    ["FRANCE • HISTORY"],
    ["FRANCE RETURNS", "'HUMAN ZOO' DEAD", "AFTER 134 YEARS"],
    ["SIX REMAINS GO HOME TO", "GUIANA. 'ACT OF TRUTH'"]);

  // Also today strip.
  drawText("ALSO TODAY", 36, 944, 2, 2, RED, 2);
  drawText(
    "HAITI FORCES STORM GANG BASE IN CARREFOUR • GONZALEZ ENDS 2-YEAR EXILE",
    36, 965, 2, 2, INK, 1
  );
  drawText(
    "• INDIA SPRINGS A SURPRISE RATE HIKE • EU SAYS META FAILED ON SCAM ADS",
    36, 986, 2, 2, INK, 1
  );
}

compose();

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "out";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), encodePNG());
