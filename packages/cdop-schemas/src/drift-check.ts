import { driftReport, type DriftReport } from "./sync.js";
import type { SchemaSource } from "./types.js";

export interface DriftTarget {
  key: string;
  title: string;
  label: string;
  round: SchemaSource;
  ref?: string;
}
export const DRIFT_TARGETS: DriftTarget[] = [
  {
    key: "published",
    title: "Upstream CDOP schema drift detected",
    label: "schema-drift",
    round: 1,
    ref: "main",
  },
  {
    key: "round2",
    title: "Upstream Round 2 draft pods changed",
    label: "schema-drift-round2",
    round: 2,
  },
];
export type DriftCheck = DriftTarget &
  ({ status: "unchanged" | "changed"; report: DriftReport } | { status: "error"; error: string });
/** A failed source does not prevent the other source from being checked or alerted. */
export async function collectDriftChecks(check = driftReport): Promise<DriftCheck[]> {
  const results: DriftCheck[] = [];
  for (const target of DRIFT_TARGETS) {
    try {
      const report = await check(target.ref, target.round);
      const changed = report.changed.length + report.added.length + report.removed.length > 0;
      results.push({ ...target, status: changed ? "changed" : "unchanged", report });
    } catch (error) {
      results.push({
        ...target,
        status: "error",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return results;
}
