import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { CatalogFilters, SelfPacedPracticeGateway } from "./contract";
import { createDemoGateway } from "./demoGateway";
import { serverGateway } from "./serverGateway";

/**
 * Who is practising and where the self-paced data comes from.
 *
 * Inside the provider the source is the Backend, unless demo data is switched
 * on explicitly. Outside any provider `gateway` is `null` and the self-paced
 * parts are simply not drawn. The host passes the student id; the practice
 * feature does not read the auth store itself.
 */
export type SelfPacedScope = { studentId: string; gateway: SelfPacedPracticeGateway | null };

const NONE: SelfPacedScope = { studentId: "", gateway: null };
const Context = createContext<SelfPacedScope>(NONE);

/** `VITE_PRACTICE_SELF_PACED=demo` replaces the Backend with labelled demo data. */
export const selfPacedDemoEnabled = () => import.meta.env.VITE_PRACTICE_SELF_PACED === "demo";

const demoGateways = new Map<string, SelfPacedPracticeGateway>();

/** One demo gateway per student, so one student's demo attempts never reach another. */
function demoGatewayFor(studentId: string) {
  let gateway = demoGateways.get(studentId);
  if (!gateway) {
    gateway = createDemoGateway({
      storage: typeof sessionStorage === "undefined" ? null : sessionStorage,
      storageKey: `learnable.practice.demo.${studentId}`,
    });
    demoGateways.set(studentId, gateway);
  }
  return gateway;
}

export function SelfPacedPracticeProvider({
  studentId,
  gateway,
  children,
}: {
  studentId: string;
  /** Tests and stories pass their own; otherwise the environment decides. */
  gateway?: SelfPacedPracticeGateway | null;
  children: ReactNode;
}) {
  const value = useMemo<SelfPacedScope>(
    () => ({
      studentId,
      gateway: gateway !== undefined ? gateway : selfPacedDemoEnabled() ? demoGatewayFor(studentId) : serverGateway,
    }),
    [studentId, gateway],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useSelfPacedScope = () => useContext(Context);

/**
 * Cache keys. Every key starts with the student, so signing in as someone
 * else on the same device never reads the previous student's catalogue,
 * attempts or results.
 */
export const selfPacedKeys = {
  student: (studentId: string) => ["practice", studentId] as const,
  catalogs: (studentId: string) => ["practice", studentId, "catalog"] as const,
  catalog: (studentId: string, filters: CatalogFilters) => ["practice", studentId, "catalog", filters] as const,
  /** The paper and its attempt history: both change when an attempt starts or is submitted. */
  paperScope: (studentId: string, practiceId: string) => ["practice", studentId, practiceId] as const,
  paper: (studentId: string, practiceId: string) => ["practice", studentId, practiceId, "paper"] as const,
  progress: (studentId: string, practiceId: string) => ["practice", studentId, practiceId, "progress"] as const,
  subjects: (studentId: string) => ["practice", studentId, "subjects"] as const,
  attempts: (studentId: string, practiceId: string, page: number) =>
    ["practice", studentId, practiceId, "attempts", page] as const,
  attempt: (studentId: string, attemptId: string) => ["practice", studentId, "attempt", attemptId] as const,
  result: (studentId: string, attemptId: string) => ["practice", studentId, "result", attemptId] as const,
};

export const practicePaths = {
  catalog: "/practice",
  paper: (practiceId: string) => `/practice/papers/${encodeURIComponent(practiceId)}`,
  history: (practiceId: string) => `/practice/papers/${encodeURIComponent(practiceId)}/history`,
  attempt: (attemptId: string) => `/practice/attempts/${encodeURIComponent(attemptId)}`,
  result: (attemptId: string) => `/practice/attempts/${encodeURIComponent(attemptId)}/result`,
};
