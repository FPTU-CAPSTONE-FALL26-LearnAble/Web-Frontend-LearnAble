import type { Ref } from "react";
import type { FaceMatch } from "@/api/auth";
import { Button } from "@/shared/ui/primitives/button";
import { faceSignInCopy as t } from "./faceSignInCopy";

export interface FaceConfirmCardProps {
  match: FaceMatch;
  /** Receives focus, so a screen reader reads the whole question: name, student code and university. */
  headingRef: Ref<HTMLHeadingElement>;
  /** Said under the buttons once the student has answered Yes. */
  status: string | null;
  onYes: () => void;
  onNo: () => void;
}

/** The buttons stay in place while signing in, only inert, so a screen reader does not lose its position. */
export function FaceConfirmCard({ match, headingRef, status, onYes, onNo }: FaceConfirmCardProps) {
  const waiting = status !== null;
  return (
    <div className="flex flex-col gap-4 rounded-lg border-2 border-border bg-card p-5">
      <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold leading-snug outline-none">
        {t.confirmHeading(match.displayName, match.universityName, match.userCode || undefined)}
      </h2>
      <div className="flex flex-wrap gap-3">
        <Button type="button" size="xl" aria-disabled={waiting} onClick={waiting ? undefined : onYes}>
          <span className="text-lg font-bold">{t.confirmYes}</span>
        </Button>
        <Button type="button" size="xl" variant="outline" aria-disabled={waiting} onClick={waiting ? undefined : onNo}>
          <span className="text-lg font-bold">{t.confirmNo}</span>
        </Button>
      </div>
      {waiting ? <p className="font-bold">{status}</p> : null}
    </div>
  );
}
