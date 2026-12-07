/**
 * Opens a PDF with pdf.js. The library and its worker are large, so both load
 * only when a student actually opens a material.
 */

export type PdfTextItem = { str: string; hasEOL?: boolean; transform?: number[]; height?: number };

export type PdfPage = {
  getTextContent: () => Promise<{ items: unknown[] }>;
  getViewport: (options: { scale: number }) => { width: number; height: number };
  render: (options: {
    canvasContext: CanvasRenderingContext2D;
    canvas?: HTMLCanvasElement;
    viewport: unknown;
  }) => { promise: Promise<void>; cancel: () => void };
};

export type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
  destroy: () => Promise<void>;
};

export async function openPdf(url: string): Promise<PdfDocument> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ url });
  const document = await task.promise;
  return {
    numPages: document.numPages,
    getPage: (pageNumber) => document.getPage(pageNumber) as unknown as Promise<PdfPage>,
    // The loading task owns the worker and the download; destroying it releases both.
    destroy: () => task.destroy(),
  };
}
