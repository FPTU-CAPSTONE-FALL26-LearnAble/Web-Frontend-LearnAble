import type { CodingTestCaseDraft } from "./index";

export function pointUnits(value: string): number | null {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value.trim())) return null;
  const units = Math.round(Number(value) * 100);
  return Number.isSafeInteger(units) ? units : null;
}

export function displayedCasePoints(test: CodingTestCaseDraft, cases: CodingTestCaseDraft[], maximum: string) {
  if (test.points !== undefined) return test.points;
  const total = cases.reduce((sum, item) => sum + item.weight, 0);
  return total > 0 && Number(maximum) > 0 ? String(Number((Number(maximum) * test.weight / total).toFixed(2))) : "";
}

const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;

export function pointWeights(cases: CodingTestCaseDraft[]) {
  const units = cases.map((test) => pointUnits(test.points ?? "") ?? 0);
  const divisor = units.reduce(gcd, 0) || 1;
  return units.map((value) => value / divisor);
}

export function codingPointErrors(cases: CodingTestCaseDraft[], maximum: string): string[] {
  if (!cases.some((test) => test.points !== undefined)) return [];
  const max = pointUnits(maximum);
  if (max === null || max <= 0) return ["Question points must be positive and use at most 2 decimal places."];
  const units = cases.map((test) => pointUnits(test.points ?? ""));
  if (units.some((value) => value === null || value <= 0)) return ["Give every test case at least 0.01 points, using at most 2 decimal places."];
  const total = units.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  if (total !== max) return [`Test case points total ${Number((total / 100).toFixed(2))}; they must add up to ${Number(maximum)} question points.`];
  if (pointWeights(cases).some((weight) => weight > 10_000)) return ["This point split is too precise for the server. Use simpler point values."];
  return [];
}

export function distributeCasePoints(cases: CodingTestCaseDraft[], maximum: string) {
  const units = pointUnits(maximum);
  if (units === null || !cases.length) return cases;
  const each = Math.floor(units / cases.length), remainder = units % cases.length;
  return cases.map((test, index) => ({ ...test, points: String((each + (index < remainder ? 1 : 0)) / 100) }));
}
