import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { encodeQr, reedSolomon } from '../qr';

const SAMPLES = ['y'.repeat(80), 'y'.repeat(100), 'y'.repeat(120), 'HELLO', 'https://www.darvikstore.in/verify/0123456789ABCDEFGHJK', 'प्रमाणपत्र सत्यापन', 'x'.repeat(150), `https://example.com/${'a'.repeat(190)}`];

describe('QR encoder', () => {
  it('computes Reed-Solomon codewords (ISO 18004 annex I example, version 1-M)', () => {
    const data = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
    expect(reedSolomon(data, 10)).toEqual([0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
  });

  it.each(SAMPLES)('draws a square symbol of a valid size for %s', (text) => {
    const matrix = encodeQr(text);
    expect((matrix.length - 17) % 4).toBe(0);
    expect(matrix.every((row) => row.length === matrix.length)).toBe(true);
    // Finder pattern corners are dark.
    expect(matrix[0][0] && matrix[0][matrix.length - 1] && matrix[matrix.length - 1][0]).toBe(true);
  });

  // QR_DUMP=1 writes matrices for an independent decoder check (OpenCV), see docs/hindi-upgrade-report.md.
  it.runIf(process.env.QR_DUMP === '1')('dumps matrices', () => {
    writeFileSync(process.env.QR_DUMP_FILE ?? '/tmp/qr-dump.json', JSON.stringify(SAMPLES.map((text) => ({ text, m: encodeQr(text).map((row) => row.map(Number)) }))));
  });
});
