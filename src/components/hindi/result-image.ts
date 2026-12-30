import { drawLogo } from '@/domain/brand/logo';
import { formatSpeed, type HindiUiLocale } from './i18n';
import { localDate } from '@/lib/local-date';

export interface ResultImageInput {
  locale: HindiUiLocale;
  title: string;
  exam: string;
  layout: string;
  /** One line under the title. */
  note?: string;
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
  ctx.fillStyle = '#0F1218';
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
  const accent = input.passed === false ? '#FF6B6B' : input.passed ? '#5BD19A' : '#2BAAE2';
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 10, height);

  const hi = input.locale === 'hi';
  const text = hi ? DEV : '"Inter Variable", system-ui, sans-serif';
  ctx.textBaseline = 'alphabetic';
  drawLogo(ctx, 70, 90, 34, 'dark');

  ctx.font = `500 28px ${text}`;
  ctx.fillStyle = '#A3ABB9';
  ctx.fillText(`${input.exam} · ${input.layout}`, 70, 160);

  ctx.font = `700 64px ${text}`;
  ctx.fillStyle = accent;
  ctx.fillText(input.title, 70, 245);

  if (input.note) {
    ctx.font = `500 28px ${text}`;
    ctx.fillStyle = '#ECEFF4';
    ctx.fillText(input.note, 70, 298);
  }

  const stats: [string, string][] = [
    [hi ? 'शुद्ध गति' : 'Net speed', `${formatSpeed(input.netWpm)} WPM`],
    [hi ? 'शुद्धता' : 'Accuracy', `${input.accuracy.toFixed(1)}%`],
    ['KDPH', Math.round(input.kdph).toLocaleString('en-IN')],
    [hi ? 'समय' : 'Time', `${Number(input.minutes.toFixed(1))} ${hi ? 'मिनट' : 'min'}`],
  ];
  stats.forEach(([label, value], index) => {
    const x = 70 + index * 270;
    ctx.fillStyle = 'rgba(255,237,214,0.09)';
    ctx.fillRect(x, 330, 250, 170);
    ctx.font = `500 24px ${text}`;
    ctx.fillStyle = '#A3ABB9';
    ctx.fillText(label, x + 24, 378);
    ctx.font = `600 48px "JetBrains Mono Variable", ${hi ? DEV : 'monospace'}`;
    ctx.fillStyle = '#ECEFF4';
    ctx.fillText(value, x + 24, 460, 210);
  });

  ctx.font = `400 22px ${text}`;
  ctx.fillStyle = '#A3ABB9';
  ctx.fillText(new Date().toLocaleDateString(hi ? 'hi-IN-u-nu-latn' : 'en-IN', { dateStyle: 'long' }), 70, 575);
  ctx.textAlign = 'right';
  ctx.fillText(`${hi ? 'हिंदी टाइपिंग टेस्ट' : 'Hindi typing test'} · sparowtyping.com`, width - 60, 575);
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
    link.download = `sparowtyping-hindi-result-${localDate()}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, 'image/png');
}
