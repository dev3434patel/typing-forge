/**
 * Minimal QR code encoder (ISO/IEC 18004): byte mode, error correction level M, versions 1–10
 * (up to 213 bytes, plenty for a verification URL). Written for the certificate so no third-party
 * service or library is needed. Returns a square matrix of booleans (true = dark module).
 */

interface VersionInfo {
  ecPerBlock: number;
  /** Data codewords of each block, in order. */
  blocks: number[];
  align: number[];
}

const VERSIONS: Record<number, VersionInfo> = {
  1: { ecPerBlock: 10, blocks: [16], align: [] },
  2: { ecPerBlock: 16, blocks: [28], align: [6, 18] },
  3: { ecPerBlock: 26, blocks: [44], align: [6, 22] },
  4: { ecPerBlock: 18, blocks: [32, 32], align: [6, 26] },
  5: { ecPerBlock: 24, blocks: [43, 43], align: [6, 30] },
  6: { ecPerBlock: 16, blocks: [27, 27, 27, 27], align: [6, 34] },
  7: { ecPerBlock: 18, blocks: [31, 31, 31, 31], align: [6, 22, 38] },
  8: { ecPerBlock: 22, blocks: [38, 38, 39, 39], align: [6, 24, 42] },
  9: { ecPerBlock: 22, blocks: [36, 36, 36, 37, 37], align: [6, 26, 46] },
  10: { ecPerBlock: 26, blocks: [43, 43, 43, 43, 44], align: [6, 28, 50] },
};

/* ---------- Galois field GF(256) with polynomial 0x11D ---------- */
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
}
const gfMul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

function generator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

/** Reed–Solomon error-correction codewords for one block. */
export function reedSolomon(data: readonly number[], degree: number): number[] {
  const gen = generator(degree);
  const remainder = new Array<number>(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ remainder[0];
    remainder.shift();
    remainder.push(0);
    for (let i = 0; i < degree; i += 1) remainder[i] ^= gfMul(gen[i + 1], factor);
  }
  return remainder;
}

function utf8(text: string): number[] {
  return Array.from(new TextEncoder().encode(text));
}

function chooseVersion(length: number): number {
  for (let version = 1; version <= 10; version += 1) {
    const capacity = VERSIONS[version].blocks.reduce((sum, n) => sum + n, 0);
    const countBits = version < 10 ? 8 : 16;
    if (4 + countBits + length * 8 <= capacity * 8) return version;
  }
  throw new Error('Text is too long for the certificate QR code.');
}

function dataCodewords(bytes: readonly number[], version: number): number[] {
  const capacity = VERSIONS[version].blocks.reduce((sum, n) => sum + n, 0);
  const bits: number[] = [];
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  put(0b0100, 4);
  put(bytes.length, version < 10 ? 8 : 16);
  for (const byte of bytes) put(byte, 8);
  put(0, Math.min(4, capacity * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const words: number[] = [];
  for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((acc, bit) => (acc << 1) | bit, 0));
  for (let pad = 0; words.length < capacity; pad += 1) words.push(pad % 2 ? 0x11 : 0xec);
  return words;
}

function interleave(words: readonly number[], version: number): number[] {
  const { blocks, ecPerBlock } = VERSIONS[version];
  const dataBlocks: number[][] = [];
  let offset = 0;
  for (const size of blocks) {
    dataBlocks.push(words.slice(offset, offset + size));
    offset += size;
  }
  const ecBlocks = dataBlocks.map((block) => reedSolomon(block, ecPerBlock));
  const out: number[] = [];
  const longest = Math.max(...blocks);
  for (let i = 0; i < longest; i += 1) for (const block of dataBlocks) if (i < block.length) out.push(block[i]);
  for (let i = 0; i < ecPerBlock; i += 1) for (const block of ecBlocks) out.push(block[i]);
  return out;
}

function bch(value: number, poly: number, polyBits: number, shift: number): number {
  let rem = value << shift;
  for (let bit = polyBits + shift - 1; bit >= shift; bit -= 1) if ((rem >>> bit) & 1) rem ^= poly << (bit - shift);
  return (value << shift) | rem;
}

type Grid = (boolean | null)[][];

function emptyGrid(size: number): Grid {
  return Array.from({ length: size }, () => new Array<boolean | null>(size).fill(null));
}

function placeFunctionPatterns(grid: Grid, reserved: boolean[][], version: number) {
  const size = grid.length;
  const set = (row: number, col: number, dark: boolean) => {
    grid[row][col] = dark;
    reserved[row][col] = true;
  };
  const finder = (row: number, col: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = row + r;
        const cc = col + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark = inside && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        set(rr, cc, dark);
      }
    }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);
  for (let i = 8; i < size - 8; i += 1) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  const align = VERSIONS[version].align;
  const last = align.length - 1;
  align.forEach((row, i) => {
    align.forEach((col, j) => {
      // Only the three positions under the finder patterns are skipped.
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let r = -2; r <= 2; r += 1) for (let c = -2; c <= 2; c += 1) set(row + r, col + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
    });
  });
  set(size - 8, 8, true); // dark module
  // Reserve format areas (filled later).
  for (let i = 0; i < 9; i += 1) {
    if (!reserved[8][i]) reserved[8][i] = true;
    if (!reserved[i][8]) reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }
  if (version >= 7) {
    const info = bch(version, 0x1f25, 13, 12);
    for (let i = 0; i < 18; i += 1) {
      const dark = ((info >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + size - 11;
      set(a, b, dark);
      set(b, a, dark);
    }
  }
}

const MASKS: ((row: number, col: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function placeData(grid: Grid, reserved: boolean[][], codewords: readonly number[]) {
  const size = grid.length;
  let bit = 0;
  const total = codewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i += 1) {
      const row = upward ? size - 1 - i : i;
      for (let j = 0; j < 2; j += 1) {
        const col = right - j;
        if (reserved[row][col]) continue;
        const dark = bit < total ? ((codewords[bit >>> 3] >>> (7 - (bit & 7))) & 1) === 1 : false;
        grid[row][col] = dark;
        bit += 1;
      }
    }
    upward = !upward;
  }
}

function placeFormat(grid: boolean[][], mask: number) {
  const size = grid.length;
  // Level M = 0b00.
  const format = bch((0b00 << 3) | mask, 0x537, 10, 10) ^ 0x5412;
  const bitAt = (i: number) => ((format >>> i) & 1) === 1;
  // Coordinates follow the standard as (row, column).
  for (let i = 0; i <= 5; i += 1) grid[i][8] = bitAt(i);
  grid[7][8] = bitAt(6);
  grid[8][8] = bitAt(7);
  grid[8][7] = bitAt(8);
  for (let i = 9; i < 15; i += 1) grid[8][14 - i] = bitAt(i);
  for (let i = 0; i < 8; i += 1) grid[8][size - 1 - i] = bitAt(i);
  for (let i = 8; i < 15; i += 1) grid[size - 15 + i][8] = bitAt(i);
  grid[size - 8][8] = true;
}

function penalty(grid: boolean[][]): number {
  const size = grid.length;
  let score = 0;
  for (let pass = 0; pass < 2; pass += 1) {
    for (let a = 0; a < size; a += 1) {
      let run = 1;
      for (let b = 1; b < size; b += 1) {
        const cur = pass ? grid[b][a] : grid[a][b];
        const prev = pass ? grid[b - 1][a] : grid[a][b - 1];
        if (cur === prev) {
          run += 1;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else run = 1;
      }
      for (let b = 0; b + 10 < size + 0 && b <= size - 11; b += 1) {
        const line = Array.from({ length: 11 }, (_, k) => (pass ? grid[b + k][a] : grid[a][b + k]));
        const pattern = [true, false, true, true, true, false, true];
        const a1 = pattern.every((v, k) => line[k] === v) && line.slice(7).every((v) => !v);
        const a2 = line.slice(0, 4).every((v) => !v) && pattern.every((v, k) => line[k + 4] === v);
        if (a1 || a2) score += 40;
      }
    }
  }
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = grid[r][c];
      if (grid[r][c + 1] === v && grid[r + 1][c] === v && grid[r + 1][c + 1] === v) score += 3;
    }
  }
  const dark = grid.flat().filter(Boolean).length;
  score += Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
  return score;
}

export function encodeQr(text: string): boolean[][] {
  const bytes = utf8(text);
  const version = chooseVersion(bytes.length);
  const size = version * 4 + 17;
  const codewords = interleave(dataCodewords(bytes, version), version);
  const base = emptyGrid(size);
  const reserved = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  placeFunctionPatterns(base, reserved, version);
  placeData(base, reserved, codewords);
  let best: boolean[][] | null = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const grid = base.map((row, r) => row.map((cell, c) => (reserved[r][c] ? Boolean(cell) : Boolean(cell) !== MASKS[mask](r, c))));
    placeFormat(grid, mask);
    const score = penalty(grid);
    if (score < bestScore) {
      bestScore = score;
      best = grid;
    }
  }
  return best!;
}
