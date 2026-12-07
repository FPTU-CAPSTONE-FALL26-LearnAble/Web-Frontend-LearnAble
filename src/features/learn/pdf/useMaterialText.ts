import { useEffect, useState } from "react";
import type { LearningMaterial } from "@/api/catalog";
import { getStudentMaterialFileUrl } from "@/api/studentLearning";
import { readPageText } from "@/features/learn/pdf/pageText";
import { openPdf, type PdfDocument } from "@/features/learn/pdf/pdfDocument";

/**
 * The material's own file, opened for its text and page images.
 *
 * - `notPdf`: the file is a kind LearnAble cannot show as text here.
 * - `unavailable`: there is no stored file to open (an older material).
 * - `error`: there is a file, but it could not be opened.
 */
export type MaterialDocument =
  | { status: "loading" | "notPdf" | "unavailable" | "error" }
  | { status: "ready"; document: PdfDocument };

export const isPdf = (material: Pick<LearningMaterial, "materialType" | "fileName">) =>
  material.materialType.toUpperCase() === "PDF" || /\.pdf$/i.test(material.fileName ?? "");

export function useMaterialDocument(material: LearningMaterial | undefined): MaterialDocument {
  const materialId = material?.materialId;
  const pdf = material ? isPdf(material) : false;
  const [opened, setOpened] = useState<{ materialId: string; result: MaterialDocument } | null>(null);

  useEffect(() => {
    if (!materialId || !pdf) return undefined;
    let cancelled = false;
    let document: PdfDocument | null = null;
    const finish = (result: MaterialDocument) => {
      if (!cancelled) setOpened({ materialId, result });
    };
    void (async () => {
      let url: string | null;
      try {
        url = await getStudentMaterialFileUrl(materialId);
      } catch {
        url = null;
      }
      if (!url) return finish({ status: "unavailable" });
      try {
        document = await openPdf(url);
        if (cancelled) void document.destroy();
        else finish({ status: "ready", document });
      } catch {
        finish({ status: "error" });
      }
      return undefined;
    })();
    return () => {
      cancelled = true;
      void document?.destroy();
    };
  }, [materialId, pdf]);

  if (!material) return { status: "loading" };
  if (!pdf) return { status: "notPdf" };
  return opened && opened.materialId === materialId ? opened.result : { status: "loading" };
}

/** Text already read, so going back to a page (or on to the next one) does not wait. */
const cache = new WeakMap<PdfDocument, Map<number, Promise<string[]>>>();

function textOf(document: PdfDocument, pageNumber: number): Promise<string[]> {
  let pages = cache.get(document);
  if (!pages) cache.set(document, (pages = new Map()));
  let text = pages.get(pageNumber);
  if (!text) {
    text = document.getPage(pageNumber).then(readPageText);
    pages.set(pageNumber, text);
    // A failed read is tried again the next time the page opens.
    text.catch(() => pages.delete(pageNumber));
  }
  return text;
}

export type PageText = { status: "loading" | "error" } | { status: "ready"; paragraphs: string[] };

/** The paragraphs of one page. The page after it is read ahead, so listening carries on without a gap. */
export function usePageText(document: PdfDocument | null, pageNumber: number | null): PageText {
  const [read, setRead] = useState<{ document: PdfDocument; pageNumber: number; text: PageText } | null>(null);

  useEffect(() => {
    if (!document || pageNumber === null) return undefined;
    let cancelled = false;
    const finish = (text: PageText) => {
      if (!cancelled) setRead({ document, pageNumber, text });
    };
    if (pageNumber > document.numPages) {
      finish({ status: "ready", paragraphs: [] });
    } else {
      textOf(document, pageNumber).then(
        (paragraphs) => {
          finish({ status: "ready", paragraphs });
          if (pageNumber < document.numPages) void textOf(document, pageNumber + 1).catch(() => undefined);
        },
        () => finish({ status: "error" }),
      );
    }
    return () => {
      cancelled = true;
    };
  }, [document, pageNumber]);

  return read && read.document === document && read.pageNumber === pageNumber ? read.text : { status: "loading" };
}
