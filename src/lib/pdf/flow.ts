// A simple top-to-bottom document layout on PdfDocument: wrapped paragraphs, headings, photos and page
// breaks, for progress reports and portfolio exports. Letter size, one column.
import { PdfDocument, hexColor, sanitizeText, wrapText, canEmbedImage, parseJpegDimensions, parsePngInfo, type FontName, type PdfPage, type RGB } from './pdf-writer.ts';

const dims = (b: Uint8Array) => (b[0] === 0xff && b[1] === 0xd8 ? parseJpegDimensions(b) : parsePngInfo(b));

const W = 612, H = 792, M = 54;
const INK = hexColor('#1f2a24'), MUTED = hexColor('#6b7280'), BRAND = hexColor('#2F6F5E'), RULE = hexColor('#d9e2dc');

/** Base-14 fonts only cover Latin-1: fold accents (Zoë → Zoe) and common symbols before drawing. */
export function pdfText(s: string): string {
  return sanitizeText(s.replace(/½/g, '1/2').replace(/·/g, '-').replace(/→/g, '->').replace(/✓/g, 'v')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
}

export class FlowDoc {
  private doc = new PdfDocument();
  private page!: PdfPage;
  private y = 0;
  private pageNo = 0;
  constructor(private footer: string) { this.newPage(); }

  private newPage() {
    this.page = this.doc.addPage(W, H);
    this.pageNo++;
    this.y = H - M;
    this.page.text(M, 30, pdfText(`${this.footer} - page ${this.pageNo}`), { size: 8, font: 'Helvetica', color: MUTED });
  }
  private need(h: number) { if (this.y - h < M) this.newPage(); }

  private lines(text: string, font: FontName, size: number, color: RGB, indent = 0, gap = 1.35) {
    for (const para of pdfText(text).split(/\n+/)) {
      for (const ln of wrapText(font, para, size, W - 2 * M - indent)) {
        this.need(size * gap);
        this.y -= size * gap;
        this.page.text(M + indent, this.y, ln, { size, font, color });
      }
    }
  }

  title(text: string, sub?: string) {
    this.lines(text, 'Helvetica-Bold', 20, BRAND, 0, 1.2);
    if (sub) this.lines(sub, 'Helvetica', 10, MUTED);
    this.space(6); this.rule();
  }
  heading(text: string) { this.space(12); this.need(40); this.lines(text, 'Helvetica-Bold', 13, INK, 0, 1.3); this.space(2); }
  subheading(text: string) { this.space(4); this.lines(text, 'Helvetica-Bold', 10, BRAND); }
  paragraph(text: string) { if (text.trim()) { this.lines(text, 'Helvetica', 10.5, INK, 0, 1.45); this.space(4); } }
  small(text: string, indent = 0) { if (text.trim()) this.lines(text, 'Helvetica', 9, MUTED, indent); }
  bullet(text: string) { this.lines(`- ${text}`, 'Helvetica', 10, INK, 8); }
  space(h: number) { this.y -= h; }
  rule() { this.need(8); this.y -= 4; this.page.line(M, this.y, W - M, this.y, { width: 0.7, color: RULE }); this.y -= 4; }

  /** A row of up to three photos; unsupported formats (SVG, WebP, HEIC) are skipped. */
  photos(images: Uint8Array[], caption?: string) {
    const ok = images.filter((b) => { try { return canEmbedImage(b); } catch { return false; } }).slice(0, 3);
    if (!ok.length) return;
    const gap = 10, w = (W - 2 * M - gap * 2) / 3, h = w * 0.75;
    this.need(h + 16);
    this.y -= h;
    ok.forEach((img, i) => {
      try {
        const d = dims(img), k = Math.min(w / d.width, h / d.height), iw = d.width * k, ih = d.height * k;
        this.page.image(M + i * (w + gap) + (w - iw) / 2, this.y + (h - ih) / 2, iw, ih, img);
      } catch { /* skip a broken image */ }
    });
    this.space(6);
    if (caption) this.small(caption);
  }

  /** One image (e.g. a signature) up to maxW x maxH points, left-aligned. Returns false if it can't be embedded. */
  image(bytes: Uint8Array, maxW: number, maxH: number): boolean {
    try {
      if (!canEmbedImage(bytes)) return false;
      const d = dims(bytes), k = Math.min(maxW / d.width, maxH / d.height), iw = d.width * k, ih = d.height * k;
      this.need(ih + 6);
      this.y -= ih;
      this.page.image(M, this.y, iw, ih, bytes);
      this.space(4);
      return true;
    } catch { return false; }
  }

  save(): Uint8Array { return this.doc.save(); }
}
