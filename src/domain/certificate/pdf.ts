/**
 * Minimal PDF 1.4 writer: one page showing one JPEG image edge to edge. The certificate is drawn on a
 * canvas in the browser and saved through this, so no PDF library or server is needed.
 */
export interface PdfImagePage {
  jpeg: Uint8Array;
  /** Image size in pixels. */
  width: number;
  height: number;
  /** Page size in points (1/72 inch). Defaults to A4 in the image's orientation. */
  pageWidth?: number;
  pageHeight?: number;
  title?: string;
  /** A clickable link over the whole page, e.g. the verification URL. */
  link?: string;
}

const ascii = (text: string) => new TextEncoder().encode(text);

/** PDF string literal with non-ASCII characters escaped as UTF-16BE hex, so any title is safe. */
function pdfText(text: string): string {
  let hex = 'FEFF';
  for (const unit of text) {
    const code = unit.codePointAt(0)!;
    if (code > 0xffff) {
      const high = 0xd800 + ((code - 0x10000) >> 10);
      const low = 0xdc00 + ((code - 0x10000) & 0x3ff);
      hex += high.toString(16).padStart(4, '0') + low.toString(16).padStart(4, '0');
    } else hex += code.toString(16).padStart(4, '0');
  }
  return `<${hex.toUpperCase()}>`;
}

export function imagePdf({ jpeg, width, height, pageWidth, pageHeight, title, link }: PdfImagePage): Uint8Array {
  const landscape = width >= height;
  const pw = pageWidth ?? (landscape ? 842 : 595);
  const ph = pageHeight ?? (landscape ? 595 : 842);
  const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
  const objects: (string | Uint8Array[])[] = [];
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = '<< /Type /Pages /Kids [3 0 R] /Count 1 >>';
  objects[3] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R${link ? ' /Annots [7 0 R]' : ''} >>`;
  objects[4] = [
    ascii(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`),
    jpeg,
    ascii('\nendstream'),
  ];
  objects[5] = [ascii(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`)];
  objects[6] = `<< /Title ${pdfText(title ?? 'Certificate')} /Producer (SparowTyping) >>`;
  if (link) objects[7] = `<< /Type /Annot /Subtype /Link /Rect [0 0 ${pw} ${ph}] /Border [0 0 0] /A << /S /URI /URI (${encodeURI(decodeURI(link)).replace(/[()\\]/gu, (c) => `\\${c}`)}) >> >>`;

  // Header plus a comment of bytes above 127, which marks the file as binary.
  const chunks: Uint8Array[] = [new Uint8Array([...ascii('%PDF-1.4\n%'), 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])];
  let offset = chunks[0].length;
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id += 1) {
    const body = objects[id];
    offsets[id] = offset;
    const parts = typeof body === 'string' ? [ascii(body)] : body;
    const piece = [ascii(`${id} 0 obj\n`), ...parts, ascii('\nendobj\n')];
    for (const part of piece) {
      chunks.push(part);
      offset += part.length;
    }
  }
  const count = objects.length;
  let xref = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let id = 1; id < count; id += 1) xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  xref += `trailer\n<< /Size ${count} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${offset}\n%%EOF\n`;
  chunks.push(ascii(xref));
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let position = 0;
  for (const chunk of chunks) {
    out.set(chunk, position);
    position += chunk.length;
  }
  return out;
}
