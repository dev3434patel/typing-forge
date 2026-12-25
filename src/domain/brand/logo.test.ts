import { describe, expect, it } from 'vitest';
import { drawLogo, groundOf, type LogoContext } from './logo';

function record(ground: 'light' | 'dark') {
  const fills: string[] = [], texts: Array<[string, string, number, number]> = [], points: number[][] = [];
  const context = {
    fillStyle: '', font: '', beginPath() {}, closePath() {},
    moveTo: (x: number, y: number) => points.push([x, y]), lineTo: (x: number, y: number) => points.push([x, y]),
    fill() { fills.push(this.fillStyle); }, fillText(text: string, x: number, y: number) { texts.push([text, this.fillStyle, x, y]); },
    measureText: () => ({ width: 100 }),
  };
  drawLogo(context as unknown as LogoContext, 70, 90, 34, ground);
  return { fills, texts, points };
}

describe('logo on a canvas', () => {
  it('draws the sparrow in front of the name in the two company blues', () => {
    const { fills, texts, points } = record('light');
    expect(fills).toEqual(['#2BAAE2', '#283895']);
    expect(texts.map(([text, color]) => [text, color])).toEqual([['Sparow', '#283895'], ['Typing', '#2BAAE2']]);
    expect(Math.min(...points.map(([x]) => x))).toBeGreaterThanOrEqual(70);
    expect(Math.max(...points.map(([x]) => x))).toBeLessThan(texts[0][2]);
  });
  it('turns the dark blue white on a dark ground', () => {
    const { fills, texts } = record('dark');
    expect(fills).toEqual(['#2BAAE2', '#FFFFFF']);
    expect(texts[0][1]).toBe('#FFFFFF');
  });
  it('reads the ground from the theme colour', () => {
    expect(groundOf('#F6F7FA')).toBe('light');
    expect(groundOf('#0B0C0E')).toBe('dark');
    expect(groundOf('')).toBe('dark');
  });
});
