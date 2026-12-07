import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { plantUmlRenderer } from "@/lib/plantUml";
import { Button } from "@/shared/ui/primitives/button";

function DiagramImage({ blob, label }: { blob: Blob; label: string }) {
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    setImage({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  if (image?.blob !== blob) return <p role="status" className="text-sm text-muted-foreground">Loading diagram…</p>;
  return <div className="space-y-3">
    <div className="max-h-[36rem] overflow-auto rounded-lg border border-border bg-white p-4"><img src={image.url} alt={label} className="mx-auto h-auto max-w-full" /></div>
    <Button size="exam-compact" variant="outline" asChild><a href={image.url} target="_blank" rel="noopener noreferrer">Open full-size diagram</a></Button>
  </div>;
}

export function PlantUmlAnswer({ source, label = "Submitted PlantUML diagram" }: { source: string; label?: string }) {
  const diagram = useQuery({
    queryKey: ["plantuml-answer-preview", source],
    queryFn: ({ signal }) => plantUmlRenderer!(source, signal),
    enabled: Boolean(source.trim() && plantUmlRenderer),
    retry: false,
    staleTime: Infinity,
    meta: { silent: true },
  });
  if (!source.trim()) return <p className="text-sm text-muted-foreground">No diagram was submitted.</p>;
  const result = diagram.data;
  const failed = !plantUmlRenderer || diagram.isError || result?.status === "unavailable" || result?.status === "error";
  return <div className="mt-3 space-y-3">
    {result?.status === "ok" ? <DiagramImage blob={result.svg} label={label} /> : failed ? <div role="status" className="rounded-lg border border-border p-4 text-sm">
      <p>{result?.status === "error" ? `Diagram could not be drawn${result.line ? ` (line ${result.line})` : ""}. Review the submitted code below.` : "Diagram preview unavailable. You can still review the code and enter a score."}</p>
      {plantUmlRenderer ? <Button size="exam-compact" variant="outline" className="mt-3" onClick={() => void diagram.refetch()}>Retry preview</Button> : null}
    </div> : <p role="status" className="text-sm text-muted-foreground">Drawing diagram…</p>}
    <details key={`${source}:${failed}`} open={failed}>
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">View PlantUML code</summary>
      <pre className="max-h-80 overflow-auto rounded-lg bg-muted p-4 text-sm"><code>{source}</code></pre>
    </details>
  </div>;
}
