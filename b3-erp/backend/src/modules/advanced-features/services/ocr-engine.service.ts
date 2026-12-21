import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';

/**
 * Turns an uploaded document into text, fully offline:
 *  - images (PNG/JPEG/TIFF/WebP/BMP) go through Tesseract (tesseract.js with
 *    the bundled English model, no network download);
 *  - PDFs use their text layer when they have one; scanned PDFs (no text
 *    layer) have each page rendered and OCR'd.
 *
 * One Tesseract worker is shared and jobs run one at a time, so a burst of
 * uploads cannot exhaust memory. The worker is closed after a quiet minute.
 */

export interface OcrResult {
  text: string;
  /** 0..1 */
  confidence: number;
  pages: number;
  method: 'tesseract' | 'pdf-text' | 'pdf-ocr';
}

export const OCR_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/tiff', 'image/webp', 'image/bmp'];
export const OCR_PDF_TYPE = 'application/pdf';
/** Pages OCR'd from a scanned PDF; later pages are left out and reported. */
export const OCR_MAX_PDF_PAGES = Number(process.env.OCR_MAX_PDF_PAGES ?? 10);
const IDLE_MS = 60_000;

/** Minimal shape of the tesseract.js worker we use. */
interface TesseractWorker {
  recognize(image: Buffer): Promise<{ data: { text: string; confidence: number } }>;
  terminate(): Promise<unknown>;
}

@Injectable()
export class OcrEngineService implements OnModuleDestroy {
  private readonly logger = new Logger(OcrEngineService.name);
  private worker: Promise<TesseractWorker> | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private idleTimer: NodeJS.Timeout | null = null;

  /** Queues a recognition; resolves when this document's turn has run. */
  recognize(bytes: Buffer, mimeType: string): Promise<OcrResult> {
    const run = this.chain.then(() => this.run(bytes, mimeType));
    this.chain = run.catch(() => undefined);
    return run;
  }

  async onModuleDestroy() {
    await this.closeWorker();
  }

  private async run(bytes: Buffer, mimeType: string): Promise<OcrResult> {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    try {
      if (mimeType === OCR_PDF_TYPE) return await this.pdf(bytes);
      const r = await this.image(bytes);
      return { ...r, pages: 1, method: 'tesseract' };
    } finally {
      this.idleTimer = setTimeout(() => void this.closeWorker(), IDLE_MS);
      this.idleTimer.unref?.();
    }
  }

  private async image(bytes: Buffer): Promise<{ text: string; confidence: number }> {
    const worker = await this.getWorker();
    const { data } = await worker.recognize(bytes);
    return {
      text: data.text ?? '',
      confidence: Math.max(0, Math.min(1, (data.confidence ?? 0) / 100)),
    };
  }

  private async pdf(bytes: Buffer): Promise<OcrResult> {
    // unpdf is ESM-only; Node 22 loads it through require().
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const unpdf = require('unpdf');
    const doc = await unpdf.getDocumentProxy(new Uint8Array(bytes));
    const { totalPages, text } = await unpdf.extractText(doc, { mergePages: true });
    if (String(text ?? '').replace(/\s/g, '').length >= 20) {
      return { text: String(text), confidence: 1, pages: totalPages, method: 'pdf-text' };
    }

    // Scanned PDF: render each page and OCR it.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const canvas = require('@napi-rs/canvas');
    const pages = Math.min(totalPages, OCR_MAX_PDF_PAGES);
    const texts: string[] = [];
    let confSum = 0;
    for (let p = 1; p <= pages; p++) {
      const png: ArrayBuffer = await unpdf.renderPageAsImage(new Uint8Array(bytes), p, {
        canvasImport: () => Promise.resolve(canvas),
        scale: 2,
      });
      const r = await this.image(Buffer.from(png));
      texts.push(r.text);
      confSum += r.confidence;
    }
    if (totalPages > pages) {
      this.logger.warn(
        `Scanned PDF has ${totalPages} pages; OCR'd the first ${pages} (OCR_MAX_PDF_PAGES)`,
      );
    }
    return {
      text: texts.join('\n\f\n'),
      confidence: pages ? confSum / pages : 0,
      pages: totalPages,
      method: 'pdf-ocr',
    };
  }

  private getWorker(): Promise<TesseractWorker> {
    if (!this.worker) {
      this.worker = (async () => {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { createWorker } = require('tesseract.js');
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { langPath } = require('@tesseract.js-data/eng');
        return createWorker('eng', 1, {
          langPath,
          gzip: true,
          cacheMethod: 'none',
        }) as Promise<TesseractWorker>;
      })();
      this.worker.catch(() => {
        this.worker = null;
      });
    }
    return this.worker;
  }

  private async closeWorker() {
    const w = this.worker;
    this.worker = null;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
    if (w) {
      try {
        await (await w).terminate();
      } catch {
        /* already gone */
      }
    }
  }
}
