import { useEffect, useRef, useState } from "react";
import type { PptxViewer } from "@aiden0z/pptx-renderer";
import { Button } from "@/shared/ui/primitives/button";

/** Render the original deck locally; selected slide numbers from the API are one-based. */
export function PptxSlidePreview({ url, slideNumber }: { url: string; slideNumber: number }) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<PptxViewer | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const target = host.current;
    if (!target) return;
    const controller = new AbortController();
    let instance: PptxViewer | undefined;
    setReady(false);
    setError(false);
    async function load() {
      try {
        const [module, response] = await Promise.all([
          import("@aiden0z/pptx-renderer"),
          fetch(url, { signal: controller.signal, credentials: "omit" }),
        ]);
        if (!response.ok) throw new Error("Slide file unavailable");
        const buffer = await response.arrayBuffer();
        if (controller.signal.aborted) return;
        instance = new module.PptxViewer(target!, {
          fitMode: "contain", externalMedia: "block", pdfjs: false,
          zipLimits: module.RECOMMENDED_ZIP_LIMITS,
        });
        viewer.current = instance;
        await instance.open(buffer, { renderMode: "slide", signal: controller.signal });
        if (!controller.signal.aborted) setReady(true);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void load();
    return () => {
      controller.abort();
      instance?.destroy();
      if (viewer.current === instance) viewer.current = null;
      target.replaceChildren();
    };
  }, [url, attempt]);

  useEffect(() => {
    if (!ready || !viewer.current) return;
    let active = true;
    void viewer.current.goToSlide(slideNumber - 1).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [ready, slideNumber]);

  return <div className="space-y-3">
    {!ready && !error && <p role="status" className="text-sm text-muted-foreground">Loading original slides...</p>}
    {error && <div role="alert" className="space-y-3 text-sm">
      <p>Could not load the original slides. Retry or open the original file to view it in PowerPoint.</p>
      <Button variant="outline" onClick={() => setAttempt(value => value + 1)}>Retry slide preview</Button>
    </div>}
    <div ref={host} role="region" aria-label={`Original PPTX slide ${slideNumber}`} hidden={error} className="min-h-48 w-full overflow-hidden rounded-lg border border-border bg-background" />
  </div>;
}
