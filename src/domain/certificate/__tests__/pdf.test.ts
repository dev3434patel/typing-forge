import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { imagePdf } from '../pdf';

// Any bytes work for structure checks; a real JPEG is used by the PDF_DUMP check below.
const FAKE_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);

function text(bytes: Uint8Array): string {
  return new TextDecoder('latin1').decode(bytes);
}

describe('image PDF writer', () => {
  const pdf = imagePdf({ jpeg: FAKE_JPEG, width: 1754, height: 1240, title: 'हिंदी टाइपिंग प्रमाणपत्र', link: 'https://www.darvikstore.in/verify/ABC' });
  const source = text(pdf);

  it('starts with a PDF header and ends with EOF', () => {
    expect(source.startsWith('%PDF-1.4\n')).toBe(true);
    expect(source.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('has an xref table whose offsets point at each object', () => {
    const startxref = Number(/startxref\n(\d+)/u.exec(source)?.[1]);
    expect(source.slice(startxref, startxref + 4)).toBe('xref');
    const entries = [...source.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gmu)].map((match) => Number(match[1]));
    expect(entries.length).toBe(7);
    entries.forEach((offset, index) => expect(source.slice(offset, offset + 8)).toBe(`${index + 1} 0 obj`.padEnd(8, '\n').slice(0, 8)));
  });

  it('uses A4 landscape for a wide image and stores the image length exactly', () => {
    expect(source).toContain('/MediaBox [0 0 842 595]');
    expect(source).toContain(`/Length ${FAKE_JPEG.length} >>`);
    expect(source).toContain('/URI (https://www.darvikstore.in/verify/ABC)');
  });

  it.runIf(process.env.PDF_DUMP === '1')('writes a PDF from a real JPEG', async () => {
    const { readFileSync } = await import('node:fs');
    const jpeg = new Uint8Array(readFileSync(process.env.PDF_JPEG ?? '/tmp/cert.jpg'));
    writeFileSync('/tmp/cert-test.pdf', imagePdf({ jpeg, width: 400, height: 300, title: 'Test' }));
  });
});
