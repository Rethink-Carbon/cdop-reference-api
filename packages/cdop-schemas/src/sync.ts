import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { loadUpstream, packageRoot, upstreamFileName } from "./index.js";
import type { SchemaSource, UpstreamPin } from "./types.js";

const RAW = "https://raw.githubusercontent.com";
const API = "https://api.github.com";

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "user-agent": "cdop-reference-api" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

async function fetchJson<T>(url: string): Promise<T> {
  return JSON.parse(await fetchText(url)) as T;
}

interface TreeEntry {
  path: string;
  type: string;
}

export async function listUpstreamFiles(repo: string, ref: string, dir: string): Promise<string[]> {
  const tree = await fetchJson<{ tree: TreeEntry[]; truncated?: boolean }>(
    `${API}/repos/${repo}/git/trees/${ref}?recursive=1`,
  );
  if (tree.truncated) throw new Error(`Upstream tree is truncated: ${repo}@${ref}`);
  return tree.tree
    .filter((t) => t.type === "blob" && t.path.startsWith(`${dir}/`))
    .map((t) => t.path.slice(dir.length + 1));
}

export async function resolveCommit(
  repo: string,
  ref: string,
): Promise<{ sha: string; date: string }> {
  const c = await fetchJson<{ sha: string; commit: { committer: { date: string } } }>(
    `${API}/repos/${repo}/commits/${ref}`,
  );
  return { sha: c.sha, date: c.commit.committer.date };
}

/** Track JSON contracts and examples, excluding generator reports and other supporting files. */
function wanted(up: UpstreamPin, names: string[], local: string): string[] {
  return names.filter(
    (name) =>
      (local.startsWith("schemas/") ? name.endsWith(".schema.json") : name.endsWith(".json")) &&
      (!up.include || up.include.includes(name)),
  );
}

/** Recompute sha256 of every vendored file and compare with UPSTREAM.json and UPSTREAM-ROUND2.json. */
export async function verifyVendored(): Promise<{ ok: boolean; mismatches: string[] }> {
  const mismatches: string[] = [];
  for (const round of [1, 2, "additionality"] as const) {
    for (const [rel, expected] of Object.entries(loadUpstream(round).files)) {
      const body = await readFile(new URL(rel, packageRoot));
      const actual = createHash("sha256").update(body).digest("hex");
      if (actual !== expected) mismatches.push(rel);
    }
  }
  return { ok: mismatches.length === 0, mismatches };
}

/**
 * Re-vendor a round's files from upstream at `ref` and rewrite its UPSTREAM file. Round 1
 * defaults to its pinned release; round 2 to the test branch it is pinned to.
 */
export async function syncFromUpstream(
  ref?: string,
  round: SchemaSource = 1,
): Promise<UpstreamPin> {
  const up = loadUpstream(round);
  const target = ref ?? up.ref;
  const { sha, date } = await resolveCommit(up.repo, target);
  const files: Record<string, string> = {};
  for (const [local, remote] of Object.entries(up.paths)) {
    const names = wanted(up, await listUpstreamFiles(up.repo, sha, remote), local);
    await mkdir(new URL(`${local}/`, packageRoot), { recursive: true });
    for (const name of names) {
      const body = await fetchText(`${RAW}/${up.repo}/${sha}/${remote}/${name}`);
      const rel = `${local}/${name}`;
      await writeFile(new URL(rel, packageRoot), body);
      files[rel] = createHash("sha256").update(body).digest("hex");
    }
  }
  const next: UpstreamPin = {
    ...up,
    ref: target,
    schema_version:
      round === 1 && /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(target)
        ? target.slice(1)
        : up.schema_version,
    commit: sha,
    commit_date: date,
    fetched_at: new Date().toISOString(),
    files,
  };
  await writeFile(
    new URL(upstreamFileName(round), packageRoot),
    JSON.stringify(next, null, 2) + "\n",
  );
  return next;
}

export interface DriftReport {
  pinnedCommit: string;
  upstreamCommit: string;
  changed: string[];
  added: string[];
  removed: string[];
}

/** Compare upstream `ref` against a round's pinned vendored copy without writing anything. */
export async function driftReport(ref?: string, round: SchemaSource = 1): Promise<DriftReport> {
  const up = loadUpstream(round);
  // Verify the local baseline before comparing parsed JSON. Integrity checks remain byte-based.
  const baseline = new Map<string, unknown>();
  for (const [rel, expected] of Object.entries(up.files)) {
    const body = await readFile(new URL(rel, packageRoot), "utf8");
    if (createHash("sha256").update(body).digest("hex") !== expected)
      throw new Error(`Vendored file does not match its pin: ${rel}`);
    baseline.set(rel, JSON.parse(body) as unknown);
  }
  const { sha } = await resolveCommit(up.repo, ref ?? (round === 1 ? "main" : up.ref));
  const changed: string[] = [];
  const added: string[] = [];
  const removed: string[] = [];
  const seen = new Set<string>();
  for (const [local, remote] of Object.entries(up.paths)) {
    const names = wanted(up, await listUpstreamFiles(up.repo, sha, remote), local);
    for (const name of names) {
      const rel = `${local}/${name}`;
      seen.add(rel);
      const body = await fetchText(`${RAW}/${up.repo}/${sha}/${remote}/${name}`);
      const value: unknown = JSON.parse(body);
      if (!baseline.has(rel)) added.push(rel);
      else if (!isDeepStrictEqual(baseline.get(rel), value)) changed.push(rel);
    }
  }
  for (const rel of baseline.keys()) if (!seen.has(rel)) removed.push(rel);
  return {
    pinnedCommit: up.commit,
    upstreamCommit: sha,
    changed: changed.sort(),
    added: added.sort(),
    removed: removed.sort(),
  };
}
