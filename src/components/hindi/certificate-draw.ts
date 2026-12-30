import { drawLogo } from '@/domain/brand/logo';
import { encodeQr } from '@/domain/certificate/qr';
import { imagePdf } from '@/domain/certificate/pdf';
import { formatSpeed } from './i18n';
import { appPath, PUBLIC_SITE_URL } from '@/lib/deployment';

export interface CertificateDrawing {
  holderName: string;
  exam: string;
  layout: string;
  netWpm: number;
  grossWpm: number;
  accuracy: number;
  kdph: number;
  durationSeconds: number;
  takenAt: string;
  /** English name of the language of a normal typing test. Left out for the Hindi exam tests, which have their own wording. */
  language?: string;
  /** Verified id from the server, or null for an unverified copy (no QR). */
  id: string | null;
}

export const CERT_WIDTH = 1754;
export const CERT_HEIGHT = 1240;
const DEV = '"Noto Sans Devanagari Variable", "Noto Sans Devanagari", sans-serif';
const SERIF = '"Noto Serif Devanagari Variable", "Noto Serif Devanagari", Georgia, serif';
const UI = '"Inter Variable", "Noto Sans Devanagari Variable", system-ui, sans-serif';

export function verifyUrl(id: string): string {
  const origin = PUBLIC_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : 'https://sparowtyping.com');
  return new URL(appPath(`/verify/${id}`), origin).href;
}

/** The letters of the longest name a certificate takes. */
export const NAME_LIMIT = 60;
/** A long name gets smaller letters, and then two lines, but is never pressed together. */
export function nameLines(name: string, width: (text: string, size: number) => number, room: number): { lines: string[]; size: number } {
  for (const size of [76, 68, 60, 52]) if (width(name, size) <= room) return { lines: [name], size };
  const words = name.split(/\s+/u);
  const cut = (at: number) => [words.slice(0, at).join(' '), words.slice(at).join(' ')];
  const size = 46;
  const wide = (lines: string[]) => Math.max(...lines.map((line) => width(line, size)));
  const best = words.slice(1).map((_, index) => cut(index + 1)).sort((a, b) => wide(a) - wide(b))[0] ?? [name];
  return { lines: best, size: Math.min(size, Math.floor((size * room) / wide(best))) };
}

/** Draws the certificate (A4 landscape at 150 dpi) on a canvas. Text only, no logo mark. */
export async function drawCertificate(canvas: HTMLCanvasElement, data: CertificateDrawing): Promise<void> {
  canvas.width = CERT_WIDTH;
  canvas.height = CERT_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (document.fonts?.load) {
    await Promise.all([document.fonts.load(`600 40px ${DEV}`), document.fonts.load(`600 40px ${SERIF}`), document.fonts.load('600 40px "Chakra Petch"')]).catch(() => undefined);
  }
  const W = CERT_WIDTH;
  const H = CERT_HEIGHT;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  // Double rule border.
  ctx.strokeStyle = '#141824';
  ctx.lineWidth = 6;
  ctx.strokeRect(60, 60, W - 120, H - 120);
  ctx.strokeStyle = '#283895';
  ctx.lineWidth = 2;
  ctx.strokeRect(80, 80, W - 160, H - 160);
  // Guilloche-like band: fine sine lines, drawn once.
  ctx.strokeStyle = 'rgba(3,105,161,0.12)';
  ctx.lineWidth = 1;
  for (let k = 0; k < 14; k += 1) {
    ctx.beginPath();
    for (let x = 100; x <= W - 100; x += 6) {
      const y = 200 + Math.sin(x / 38 + k * 0.45) * 22 + k * 2;
      if (x === 100) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  drawLogo(ctx, 130, 150, 38, 'light');

  ctx.textAlign = 'center';
  ctx.fillStyle = '#141824';
  ctx.font = `600 64px ${SERIF}`;
  ctx.fillText(data.language ? 'Typing Certificate' : 'Hindi Typing Certificate', W / 2, data.language ? 375 : 340);
  if (!data.language) {
    ctx.font = `600 46px ${DEV}`;
    ctx.fillStyle = '#334155';
    ctx.fillText('हिंदी टाइपिंग प्रमाणपत्र', W / 2, 410);
  }

  const name = nameLines(data.holderName, (text, size) => {
    ctx.font = `600 ${size}px ${SERIF}`;
    return ctx.measureText(text).width;
  }, W - 400);
  ctx.font = `400 30px ${UI}`;
  ctx.fillStyle = '#475569';
  ctx.fillText('This certifies that', W / 2, name.lines.length > 1 ? 474 : 500);
  ctx.fillStyle = '#141824';
  ctx.font = `600 ${name.size}px ${SERIF}`;
  name.lines.forEach((line, index) => ctx.fillText(line, W / 2, 600 - (name.lines.length - 1 - index) * (name.size + 4), W - 400));
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 420, 630);
  ctx.lineTo(W / 2 + 420, 630);
  ctx.stroke();
  ctx.font = `400 30px ${UI}`;
  ctx.fillStyle = '#475569';
  const minutes = Math.round(data.durationSeconds / 60);
  ctx.fillText(data.language ? `completed a ${minutes}-minute ${data.language} typing test with` : `completed a ${minutes}-minute Hindi typing test (${data.exam}, ${data.layout}) with`, W / 2, 690, W - 300);

  const stats: [string, string][] = [
    [data.language ? 'Speed' : 'Net speed', `${data.language ? data.netWpm.toFixed(1) : formatSpeed(data.netWpm)} WPM`],
    [data.language ? 'With mistakes counted' : 'Gross speed', `${data.grossWpm.toFixed(1)} WPM`],
    ['Accuracy', `${data.accuracy.toFixed(1)}%`],
    ['Key depressions / hour', Math.round(data.kdph).toLocaleString('en-IN')],
  ];
  const boxW = 300;
  const gap = 30;
  const startX = W / 2 - (stats.length * boxW + (stats.length - 1) * gap) / 2;
  stats.forEach(([label, value], index) => {
    const x = startX + index * (boxW + gap);
    ctx.fillStyle = '#EEF1F7';
    ctx.fillRect(x, 740, boxW, 150);
    ctx.fillStyle = '#283895';
    ctx.fillRect(x, 740, boxW, 5);
    ctx.textAlign = 'center';
    ctx.font = `500 24px ${UI}`;
    ctx.fillStyle = '#475569';
    ctx.fillText(label, x + boxW / 2, 800);
    ctx.font = '600 46px "JetBrains Mono Variable", monospace';
    ctx.fillStyle = '#141824';
    ctx.fillText(value, x + boxW / 2, 860, boxW - 30);
  });

  ctx.textAlign = 'left';
  ctx.font = `400 24px ${UI}`;
  ctx.fillStyle = '#475569';
  const taken = new Date(data.takenAt).toLocaleDateString('en-IN', { dateStyle: 'long' });
  ctx.fillText(`Test date: ${taken}`, 130, 1010);
  if (data.id) {
    ctx.fillText(`Certificate ID: ${data.id.replace(/(.{5})(?=.)/gu, '$1-')}`, 130, 1050);
    ctx.fillText(`Verify: ${verifyUrl(data.id)}`, 130, 1090, 1100);
  } else {
    ctx.fillText('Unverified copy: made on the typist’s own device, with no ID to check online.', 130, 1050, 1100);
  }
  ctx.font = `400 20px ${UI}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText('A practice certificate from SparowTyping. It is not issued by SSC, CPCT, RRB or any examining body.', 130, 1130, 1150);

  if (data.id) {
    const matrix = encodeQr(verifyUrl(data.id));
    const size = 220;
    const cell = Math.floor(size / (matrix.length + 8));
    const qrSize = cell * (matrix.length + 8);
    const qx = W - 130 - qrSize;
    const qy = 940;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qx, qy, qrSize, qrSize);
    ctx.fillStyle = '#141824';
    matrix.forEach((row, r) => row.forEach((dark, c) => dark && ctx.fillRect(qx + (c + 4) * cell, qy + (r + 4) * cell, cell, cell)));
  }
}

function dataUrlBytes(url: string): Uint8Array {
  const binary = atob(url.slice(url.indexOf(',') + 1));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const fileName = (data: CertificateDrawing) => `sparowtyping-${data.language ? '' : 'hindi-'}certificate${data.id ? `-${data.id}` : ''}`;

export function downloadCertificatePdf(canvas: HTMLCanvasElement, data: CertificateDrawing): void {
  const jpeg = dataUrlBytes(canvas.toDataURL('image/jpeg', 0.92));
  const pdf = imagePdf({ jpeg, width: canvas.width, height: canvas.height, title: `${data.language ? 'Typing' : 'Hindi typing'} certificate: ${data.holderName}`, link: data.id ? verifyUrl(data.id) : undefined });
  download(new Blob([pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), `${fileName(data)}.pdf`);
}

export function downloadCertificatePng(canvas: HTMLCanvasElement, data: CertificateDrawing): void {
  canvas.toBlob((blob) => blob && download(blob, `${fileName(data)}.png`), 'image/png');
}
