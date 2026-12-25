import type { HindiUiLocale } from './i18n';

export interface ResultImageInput {
  locale: HindiUiLocale;
  title: string;
  exam: string;
  layout: string;
  netWpm: number;
  accuracy: number;
  kdph: number;
  minutes: number;
  passed: boolean | null;
}

const DEV = '"Noto Sans Devanagari Variable", "Noto Sans Devanagari", sans-serif';

/**
 * Draws a 1200×630 result card in the browser and downloads it as PNG. Nothing is uploaded; the
 * image holds only the summary the person chooses to share.
 */
export function drawResultImage(canvas: HTMLCanvasElement, input: ResultImageInput): void {
  const width = 1200;
  const height = 630;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#0B0C0E';
  ctx.fillRect(0, 0, width, height);
  // Quiet grid, like the app's surfaces.
  ctx.strokeStyle = 'rgba(255,237,214,0.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
    ctx.stroke();
  }
  const accent = input.passed === false ? '#FF6B6B' : input.passed ? '#3FE0D0' : '#38BDF8';
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 10, height);

  // Wordmark: the name in two colours, no logo mark.
  ctx.textBaseline = 'alphabetic';
  ctx.font = '600 34px "Chakra Petch", system-ui, sans-serif';
  ctx.fillStyle = '#F2EDE4';
  ctx.fillText('Sparow', 70, 90);
  const sparowWidth = ctx.measureText('Sparow').width;
  ctx.fillStyle = '#38BDF8';
  ctx.fillText('Type', 70 + sparowWidth, 90);

  ctx.font = `500 28px ${input.locale === 'hi' ? DEV : '"Inter Variable", system-ui, sans-serif'}`;
  ctx.fillStyle = '#A39B8E';
  ctx.fillText(`${input.exam} · ${input.layout}`, 70, 160);

  ctx.font = `700 64px ${input.locale === 'hi' ? DEV : '"Inter Variable", system-ui, sans-serif'}`;
  ctx.fillStyle = accent;
  ctx.fillText(input.title, 70, 245);

  const stats: [string, string][] = [
    [input.locale === 'hi' ? 'शुद्ध गति' : 'Net speed', `${input.netWpm.toFixed(1)} WPM`],
    [input.locale === 'hi' ? 'शुद्धता' : 'Accuracy', `${input.accuracy.toFixed(1)}%`],
    ['KDPH', Math.round(input.kdph).toLocaleString('en-IN')],
    [input.locale === 'hi' ? 'समय' : 'Time', `${input.minutes.toFixed(1)} min`],
  ];
  stats.forEach(([label, value], index) => {
    const x = 70 + index * 270;
    ctx.fillStyle = 'rgba(255,237,214,0.09)';
    ctx.fillRect(x, 330, 250, 170);
    ctx.font = `500 24px ${input.locale === 'hi' ? DEV : '"Inter Variable", system-ui, sans-serif'}`;
    ctx.fillStyle = '#A39B8E';
    ctx.fillText(label, x + 24, 378);
    ctx.font = '600 48px "JetBrains Mono Variable", monospace';
    ctx.fillStyle = '#F2EDE4';
    ctx.fillText(value, x + 24, 460, 210);
  });

  ctx.font = '400 22px "Inter Variable", system-ui, sans-serif';
  ctx.fillStyle = '#A39B8E';
  ctx.fillText(new Date().toLocaleDateString('en-IN', { dateStyle: 'long' }), 70, 575);
  ctx.textAlign = 'right';
  ctx.fillText(input.locale === 'hi' ? 'हिंदी टाइपिंग टेस्ट' : 'Hindi typing test', width - 60, 575);
  ctx.textAlign = 'left';
}

export function downloadResultImage(input: ResultImageInput): void {
  const canvas = document.createElement('canvas');
  drawResultImage(canvas, input);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sparowtyping-hindi-result-${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, 'image/png');
}
