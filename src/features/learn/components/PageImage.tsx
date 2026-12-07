import { useEffect, useRef, useState } from "react";
import type { PdfDocument } from "@/features/learn/pdf/pdfDocument";
import { vi } from "@/shared/strings/vi";

/** Wider than this and a page costs more memory than it gives sharpness. */
const MAX_PIXELS_WIDE = 4096;

type Props = {
  document: PdfDocument;
  pageNumber: number;
  /** Percent of the column's width: 100 fits the page to it. */
  zoom: number;
};

/**
 * The page as it was laid out, for its figures, tables and formulas.
 *
 * It is a picture: its text is given separately underneath, where a screen
 * reader reads it and a student can make it any size. The frame scrolls in
 * both directions and takes keyboard focus, so a magnified page can be moved
 * with the arrow keys.
 */
export function PageImage({ document: pdf, pageNumber, zoom }: Props) {
  const t = vi.learn.reader;
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const key = `${pageNumber}@${zoom}`;
  const [drawn, setDrawn] = useState<{ key: string; ok: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    void (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        const target = canvas.current;
        if (cancelled || !target || !frame.current) return;
        const base = page.getViewport({ scale: 1 });
        const width = Math.max(280, frame.current.clientWidth - 8) * (zoom / 100);
        const sharpness = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({
          scale: Math.min(width * sharpness, MAX_PIXELS_WIDE) / base.width,
        });
        target.width = Math.floor(viewport.width);
        target.height = Math.floor(viewport.height);
        target.style.width = `${Math.round(width)}px`;
        const context = target.getContext("2d");
        if (!context) throw new Error("no canvas");
        const rendering = page.render({ canvasContext: context, canvas: target, viewport });
        task = rendering;
        await rendering.promise;
        if (!cancelled) setDrawn({ key, ok: true });
      } catch {
        if (!cancelled) setDrawn({ key, ok: false });
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, pageNumber, zoom, key]);

  const state = drawn?.key === key ? (drawn.ok ? "ready" : "error") : "loading";

  return (
    <div className="flex flex-col gap-2">
      {state === "loading" ? <p>{t.imageLoading}</p> : null}
      {state === "error" ? (
        <p role="alert" className="font-bold text-destructive">
          {t.imageError}
        </p>
      ) : null}
      <div
        ref={frame}
        // A scrolling area has to be reachable by keyboard.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="group"
        aria-label={t.imageLabel(pageNumber)}
        className="max-h-[80dvh] overflow-auto rounded-lg border-4 border-foreground bg-muted p-1 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        {/* A new canvas for each drawing: pdf.js refuses to draw twice on one that is still busy. */}
        <canvas key={key} ref={canvas} role="img" aria-label={t.imageLabel(pageNumber)} className="block max-w-none bg-white" />
      </div>
    </div>
  );
}
