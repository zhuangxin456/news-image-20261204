// The World In One Day — a front page for Friday, 4 December 2026.
// Entry for the make.fun bounty "news-image-20261204" (Node 22, standard
// library only, no network, no image files): this program draws the whole
// newspaper itself, pixel by pixel, and writes it to entry.png.
//
// The day it sums up, as reported on 4 December 2026:
//   - An explosion and fire at Russia's Federal Nuclear Centre in Sarov,
//     the country's top nuclear weapons research site, kills five staff;
//     officials say radiation levels are normal and nothing leaked.
//   - Russia summons the British and French envoys over a purported
//     Macron-Burnham call transcript that London and Paris denounce as
//     a fake; deadly strikes rock Kyiv again and the city mourns.
//   - Iran says oil tankers struck mines in the Strait of Hormuz.
//   - The UN warns the strongest El Nino on record will persist well
//     into next year.
//   - US payrolls shrink by 6,000 in November, missing forecasts.
//   - France returns the remains of six Indigenous people exhibited in
//     a Paris "human zoo", 134 years on; Macron calls it an act of truth.
//   - Also: Haitian and Salvadorean forces breach a gang stronghold in
//     Carrefour; Venezuela's Edmundo Gonzalez returns from two years in
//     exile; India's central bank springs a surprise rate hike; the EU
//     accuses Meta of failing to protect users from scam ads.
//
// Layout: a classic front page. Masthead, a dark date bar that names the
// day, one lead story with a drawn scene, six panels with one bold icon
// each, and an "also today" strip along the bottom. All lettering comes
// from the hand-made 5x7 bitmap font in this file, so no text can smear.

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

// ---------------------------------------------------------------- canvas

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

type Rgb = [number, number, number];
const PAPER: Rgb = [246, 241, 229];
const INK: Rgb = [26, 26, 32];
const RED: Rgb = [172, 32, 40];
const NAVY: Rgb = [24, 52, 96];
const GOLD: Rgb = [214, 158, 44];
const SKY: Rgb = [16, 24, 52];
const SMOKE: Rgb = [88, 92, 110];
const FIRE: Rgb = [240, 120, 40];
const WHITE: Rgb = [252, 250, 244];
const PALE: Rgb = [232, 224, 205];
const BLUE: Rgb = [44, 96, 168];
const WATER: Rgb = [58, 124, 193];
const GREEN: Rgb = [38, 122, 74];
const TEAL: Rgb = [20, 110, 110];

function put(x: number, y: number, c: Rgb): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const at = (y * W + x) * 3;
  px[at] = c[0]; px[at + 1] = c[1]; px[at + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: Rgb): void {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(i, j, c);
}

function frame(x: number, y: number, w: number, h: number, t: number, c: Rgb): void {
  rect(x, y, w, t, c); rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c); rect(x + w - t, y, t, h, c);
}

function disc(cx: number, cy: number, r: number, c: Rgb): void {
  for (let j = cy - r; j <= cy + r; j++) {
    const dx = Math.floor(Math.sqrt(r * r - (j - cy) * (j - cy)));
    for (let i = cx - dx; i <= cx + dx; i++) put(i, j, c);
  }
}

function ring(cx: number, cy: number, r: number, t: number, c: Rgb): void {
  for (let j = cy - r; j <= cy + r; j++) for (let i = cx - r; i <= cx + r; i++) {
    const d = Math.sqrt((i - cx) * (i - cx) + (j - cy) * (j - cy));
    if (d <= r && d > r - t) put(i, j, c);
  }
}

// A straight thick line, drawn as a chain of discs along its length.
function line(x0: number, y0: number, x1: number, y1: number, t: number, c: Rgb): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let s = 0; s <= steps; s++) {
    disc(Math.round(x0 + (x1 - x0) * s / steps), Math.round(y0 + (y1 - y0) * s / steps), Math.floor(t / 2), c);
  }
}

function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: Rgb): void {
  const minx = Math.min(x0, x1, x2), maxx = Math.max(x0, x1, x2);
  const miny = Math.min(y0, y1, y2), maxy = Math.max(y0, y1, y2);
  const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  for (let j = miny; j <= maxy; j++) for (let i = minx; i <= maxx; i++) {
    const a = ((x1 - i) * (y2 - j) - (y1 - j) * (x2 - i)) / area;
    const b = ((x2 - i) * (y0 - j) - (y2 - j) * (x0 - i)) / area;
    const d = 1 - a - b;
    if (a >= 0 && b >= 0 && d >= 0) put(i, j, c);
  }
}

// ------------------------------------------------------------- png writer

const crcTable: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable.push(c >>> 0);
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(kind: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(kind, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(): Buffer {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4);
  head[8] = 8; head[9] = 2; // 8-bit truecolour
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let j = 0; j < H; j++) {
    raw[j * (1 + W * 3)] = 0; // filter: none
    Buffer.from(px.buffer, j * W * 3, W * 3).copy(raw, j * (1 + W * 3) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------ font
// A hand-made 5x7 bitmap font. Each glyph is seven rows of five pixels;
// '#' is ink, '.' is empty. Text is drawn uppercase only.

const FONT: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '....#', '....#', '....#', '....#', '#...#', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '.#.#.', '..#..', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '##..#', '#...#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '#####'],
  '2': ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  '3': ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '.##..', '.#...'],
  "'": ['..#..', '..#..', '..#..', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  ';': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.#...'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'],
  '$': ['..#..', '.####', '#.#..', '.###.', '..#.#', '####.', '..#..'],
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '#..##', '#..##'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '....#', '....#', '....#', '..#..', '.#...'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  '*': ['.....', '#.#.#', '.###.', '#####', '.###.', '#.#.#', '.....'],
  '·': ['.....', '.....', '.....', '.##..', '.##..', '.....', '.....'],
  '°': ['.##..', '#..#.', '.##..', '.....', '.....', '.....', '.....'],
  '"': ['.#.#.', '.#.#.', '.#.#.', '.....', '.....', '.....', '.....'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

// Width of a string at a scale: 5 px of glyph plus 1 px of tracking.
function textWidth(s: string, scale: number): number {
  return s.length === 0 ? 0 : s.length * 6 * scale - scale;
}

function drawText(x: number, y: number, s: string, scale: number, c: Rgb): void {
  let cx = x;
  for (const ch of s.toUpperCase()) {
    const glyph = FONT[ch] ?? FONT[' '];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[r][col] === '#') rect(cx + col * scale, y + r * scale, scale, scale, c);
      }
    }
    cx += 6 * scale;
  }
}

function drawCentered(cx: number, y: number, s: string, scale: number, c: Rgb): void {
  drawText(Math.round(cx - textWidth(s, scale) / 2), y, s, scale, c);
}

// Greedy word wrap to a pixel width; returns the lines.
function wrap(s: string, scale: number, maxWidth: number): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const trial = cur === '' ? w : cur + ' ' + w;
    if (textWidth(trial, scale) <= maxWidth || cur === '') cur = trial;
    else { lines.push(cur); cur = w; }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

// Draws wrapped text; returns the y just below the last line.
function drawWrapped(x: number, y: number, s: string, scale: number, c: Rgb, maxWidth: number, lineGap: number): number {
  let cy = y;
  for (const ln of wrap(s, scale, maxWidth)) {
    drawText(x, cy, ln, scale, c);
    cy += 7 * scale + lineGap;
  }
  return cy;
}

// ------------------------------------------------------------- the scenes

// The lead picture: the Sarov nuclear research centre, blast and fire.
function kyivScene(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [58, 52, 60]); // dusk sky
  const ground = y + h - 56;
  // a cooling tower, left: two slanted walls and a rim
  line(x + 36, ground, x + 50, ground - 126, 9, [30, 30, 38]);
  line(x + 92, ground, x + 78, ground - 126, 9, [30, 30, 38]);
  rect(x + 46, ground - 134, 36, 9, [30, 30, 38]);
  for (let i = 0; i < 4; i++) disc(x + 56 + i * 5, ground - 148 - i * 6, 9 - i, [150, 148, 156]); // steam
  // lab blocks with lit windows
  const blocks: Array<[number, number, number]> = [[118, 84, 62], [188, 108, 54], [248, 72, 44]];
  for (const [bx, bh, bw] of blocks) {
    rect(x + bx, ground - bh, bw, bh, [22, 22, 30]);
    for (let wy = ground - bh + 9; wy < ground - 9; wy += 15) {
      for (let wx = bx + 6; wx < bx + bw - 6; wx += 12) {
        if ((wx * 7 + wy * 13) % 5 !== 0) rect(x + wx, y + (wy - y), 5, 6, GOLD);
      }
    }
  }
  rect(x, ground, w, h - (ground - y), [16, 16, 22]); // ground band
  // the blast: burst over the middle block, flames at its base
  burst(x + 214, y + 62, 30);
  for (let i = 0; i < 5; i++) disc(x + 208 + i * 6, y + 36 - i * 9, 10 - i, [110, 106, 116]); // smoke
  tri(x + 192, ground, x + 214, ground - 44, x + 236, ground, FIRE);
  tri(x + 202, ground, x + 214, ground - 26, x + 226, ground, GOLD);
  // radiation trefoil sign on a post, right foreground, clear of the blocks
  const sx = x + w - 22, sy = ground - 62;
  rect(sx - 2, sy + 14, 4, 48, [200, 200, 200]);
  disc(sx, sy, 17, GOLD);
  ring(sx, sy, 17, 3, INK);
  disc(sx, sy, 3, INK);
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + (2 * Math.PI / 3) * k;
    const ex = sx + Math.round(Math.cos(a) * 11), ey = sy + Math.round(Math.sin(a) * 11);
    line(sx, sy, ex, ey, 6, INK);
    disc(ex, ey, 4, INK);
  }
}

function burst(cx: number, cy: number, r: number): void {
  for (let k = 0; k < 8; k++) {
    const a = (Math.PI / 4) * k;
    line(cx, cy, cx + Math.round(Math.cos(a) * r), cy + Math.round(Math.sin(a) * r), 5, FIRE);
  }
  disc(cx, cy, Math.floor(r / 2), GOLD);
  disc(cx, cy, Math.floor(r / 4), [255, 220, 130]);
}

// ------------------------------------------------------------ panel icons
// Each icon fills a 56x56 box whose top-left corner is (x, y).

function iconCapitol(x: number, y: number): void {
  // a document stamped as fake: sheet, text lines, big red X
  rect(x, y, 56, 56, NAVY);
  rect(x + 14, y + 5, 28, 46, WHITE);
  for (let i = 0; i < 5; i++) rect(x + 18, y + 11 + i * 6, 20, 2, [120, 124, 140]);
  line(x + 17, y + 10, x + 39, y + 46, 5, RED);
  line(x + 39, y + 10, x + 17, y + 46, 5, RED);
}

function iconVial(x: number, y: number): void {
  // an oil tanker at sea
  rect(x, y, 56, 56, [28, 68, 110]);
  rect(x + 6, y + 30, 44, 6, [16, 16, 20]); // deck
  tri(x + 6, y + 36, x + 50, y + 36, x + 42, y + 44, [16, 16, 20]); // hull
  rect(x + 10, y + 22, 30, 8, [196, 60, 44]); // tank body
  rect(x + 40, y + 16, 6, 14, WHITE); // bridge
  rect(x + 16, y + 17, 3, 5, INK); // funnel
  for (let i = 0; i < 4; i++) line(x + 4 + i * 13, y + 50, x + 10 + i * 13, y + 50, 2, [170, 210, 250]); // waves
}

function iconPeaks(x: number, y: number): void {
  // a memorial candle for Kyiv
  rect(x, y, 56, 56, [24, 28, 48]);
  tri(x + 23, y + 14, x + 28, y + 4, x + 33, y + 14, GOLD); // flame
  disc(x + 28, y + 15, 3, [255, 220, 130]);
  rect(x + 24, y + 18, 8, 4, [200, 200, 200]); // wick holder
  rect(x + 20, y + 22, 16, 26, WHITE); // candle body
  rect(x + 20, y + 44, 16, 4, [214, 178, 94]); // melted base
  disc(x + 12, y + 10, 2, WHITE); disc(x + 44, y + 8, 2, WHITE); disc(x + 47, y + 22, 2, WHITE); // stars
}

function iconThermo(x: number, y: number): void {
  rect(x, y, 56, 56, GOLD);
  rect(x + 24, y + 4, 8, 34, WHITE); // tube
  rect(x + 26, y + 8, 4, 28, RED); // mercury, high
  disc(x + 28, y + 42, 9, RED); // bulb
  ring(x + 28, y + 42, 10, 3, WHITE);
  for (let i = 0; i < 3; i++) rect(x + 36, y + 10 + i * 9, 6, 2, INK); // ticks
  disc(x + 47, y + 10, 5, [255, 240, 190]); // small sun
  for (let i = 0; i < 4; i++) line(x + 4 + i * 13, y + 52, x + 10 + i * 13, y + 52, 2, [24, 52, 96]); // warm sea below
}

function iconFlags(x: number, y: number): void {
  // a jobs chart sliding down
  rect(x, y, 56, 56, [240, 238, 230]);
  rect(x + 8, y + 8, 3, 38, INK); // axis
  rect(x + 8, y + 46, 42, 3, INK);
  line(x + 13, y + 16, x + 24, y + 22, 4, RED);
  line(x + 24, y + 22, x + 33, y + 20, 4, RED);
  line(x + 33, y + 20, x + 46, y + 36, 4, RED);
  tri(x + 40, y + 32, x + 50, y + 40, x + 38, y + 42, RED); // arrowhead
}

function iconChip(x: number, y: number): void {
  // a coffin draped in the French tricolour, going home
  rect(x, y, 56, 56, [36, 40, 52]);
  tri(x + 10, y + 20, x + 46, y + 20, x + 40, y + 44, [52, 56, 68]); // coffin body
  tri(x + 10, y + 20, x + 46, y + 20, x + 42, y + 32, [52, 56, 68]);
  rect(x + 14, y + 22, 9, 10, [4, 66, 150]); // blue
  rect(x + 23, y + 22, 10, 10, WHITE); // white
  rect(x + 33, y + 22, 9, 10, [222, 41, 46]); // red
  disc(x + 28, y + 10, 4, GOLD); // small star of honour above
}

// ------------------------------------------------------------ page layout

function panel(x: number, y: number, w: number, h: number,
  icon: (ix: number, iy: number) => void, kicker: string, kickerColor: Rgb,
  headline: string, sub: string): void {
  rect(x, y, w, h, WHITE);
  frame(x, y, w, h, 2, INK);
  icon(x + 14, y + 14);
  drawWrapped(x + 84, y + 22, kicker, 2, kickerColor, w - 98, 5);
  drawWrapped(x + 14, y + 84, headline, 3, INK, w - 28, 7);
  drawWrapped(x + 14, y + h - 44, sub, 2, [70, 70, 78], w - 28, 4);
}

function buildPage(): void {
  rect(0, 0, W, H, PAPER);
  frame(14, 14, W - 28, H - 28, 3, INK);
  frame(22, 22, W - 44, H - 44, 1, INK);

  // masthead
  drawCentered(W / 2, 40, 'THE WORLD IN ONE DAY', 8, INK);
  rect(44, 104, W - 88, 3, INK);
  drawCentered(W / 2, 114, 'ALL THE NEWS OF ONE DAY · ON ONE PAGE', 2, [90, 88, 80]);

  // date bar: names the day, big and unmissable
  rect(44, 140, W - 88, 48, NAVY);
  drawCentered(W / 2, 150, 'FRIDAY · DECEMBER 4 · 2026', 5, WHITE);

  // lead story
  const lx = 44, ly = 204, lw = W - 88, lh = 252;
  frame(lx, ly, lw, lh, 2, INK);
  rect(lx + 2, ly + 2, lw - 4, lh - 4, WHITE);
  kyivScene(lx + 16, ly + 16, 340, lh - 32);
  frame(lx + 16, ly + 16, 340, lh - 32, 2, INK);
  const tx = lx + 372;
  drawText(tx, ly + 22, 'SAROV · RUSSIA', 3, RED);
  drawWrapped(tx, ly + 58, "BLAST KILLS 5 AT RUSSIA'S NUCLEAR LAB", 5, INK, lw - 396, 10);
  drawWrapped(tx, ly + 198, 'FIRE AT THE SAROV ARMS RESEARCH CENTRE. MOSCOW SAYS NO RADIATION LEAKED.', 2, [70, 70, 78], lw - 396, 5);

  // six panels, two rows of three
  const pw = 301, ph = 208, gap = 17;
  const x0 = 44, y1 = 472, y2 = 472 + ph + gap;
  panel(x0, y1, pw, ph, iconCapitol, 'EUROPE · DIPLOMACY', NAVY,
    'MOSCOW SUMMONS ENVOYS OVER FAKE CALL', 'LONDON AND PARIS CALL IT A FORGERY');
  panel(x0 + pw + gap, y1, pw, ph, iconVial, 'MIDDLE EAST · ENERGY', TEAL,
    'IRAN: TANKERS HIT MINES IN HORMUZ', "FEARS GROW FOR THE WORLD'S KEY OIL ROUTE");
  panel(x0 + 2 * (pw + gap), y1, pw, ph, iconPeaks, 'UKRAINE · WAR', BLUE,
    'KYIV MOURNS AFTER DEADLY STRIKES', 'A DAY OF MOURNING IN THE CAPITAL');
  panel(x0, y2, pw, ph, iconThermo, 'CLIMATE · SCIENCE', [150, 96, 10],
    'STRONGEST EL NINO ON RECORD, UN WARNS', 'IT WILL LAST WELL INTO NEXT YEAR');
  panel(x0 + pw + gap, y2, pw, ph, iconFlags, 'ECONOMY · AMERICA', [52, 56, 68],
    'US PAYROLLS SHRINK BY 6,000 IN NOVEMBER', 'HIRING MISSES FORECASTS');
  panel(x0 + 2 * (pw + gap), y2, pw, ph, iconChip, 'FRANCE · HISTORY', RED,
    "FRANCE SENDS ITS 'HUMAN ZOO' DEAD HOME", 'SIX RETURNED HOME AFTER 134 YEARS');

  // also today strip
  const fy = y2 + ph + 16;
  rect(44, fy, W - 88, 2, INK);
  drawText(44, fy + 10, 'ALSO TODAY', 2, RED);
  drawWrapped(44, fy + 32, "HAITI FORCES BREACH GANG STRONGHOLD · GONZALEZ ENDS 2-YEAR EXILE IN VENEZUELA · INDIA SPRINGS A SURPRISE RATE HIKE · EU ACCUSES META OVER SCAM ADS", 2, INK, W - 88, 4);
}

// ------------------------------------------------------------------- main

buildPage();
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
const png = encodePng();
writeFileSync(join(outDir, 'entry.png'), png);
console.log(`entry.png written: ${png.length} bytes, ${W}x${H}`);
