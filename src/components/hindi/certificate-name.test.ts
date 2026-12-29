import { describe, expect, it } from 'vitest';
import { nameLines } from './certificate-draw';
import { canBeBest } from './history-store';

const width = (text: string, size: number) => text.length * size * 0.5;
describe('a name on the certificate', () => {
  it('keeps its size when it is short, and gets smaller before it is split', () => {
    expect(nameLines('Asha Patel', width, 1354)).toEqual({ lines: ['Asha Patel'], size: 76 });
    expect(nameLines('A'.repeat(20) + ' ' + 'B'.repeat(20), width, 1354)).toMatchObject({ lines: { length: 1 }, size: 60 });
  });
  it('goes on two even lines when it is long, inside the page', () => {
    const { lines, size } = nameLines('Venkata Subramanian Lakshminarayanan Krishnamurthy Iyer Thiruvananth', width, 1354);
    expect(lines).toHaveLength(2);
    expect(lines.join(' ')).toContain('Iyer Thiruvananth');
    for (const line of lines) expect(width(line, size)).toBeLessThanOrEqual(1354);
  });
});
describe('a personal best', () => {
  it('needs 30 seconds and ten words', () => {
    expect(canBeBest({ typedWords: 40, durationSeconds: 3 })).toBe(false);
    expect(canBeBest({ typedWords: 9, durationSeconds: 120 })).toBe(false);
    expect(canBeBest({ typedWords: 40, durationSeconds: 30 })).toBe(true);
  });
});
