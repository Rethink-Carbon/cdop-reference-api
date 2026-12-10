import { describe, expect, it, vi } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { loadResults, reportChecks } from "../../../.github/scripts/report-schema-drift.mjs";
const published = {
  key: "published",
  title: "Upstream CDOP schema drift detected",
  label: "schema-drift",
  status: "changed",
  report: {
    pinnedCommit: "old",
    upstreamCommit: "new",
    changed: ["schemas/v3/Test.schema.json"],
    added: [],
    removed: [],
  },
};
const unchanged = {
  ...published,
  status: "unchanged",
  report: { ...published.report, changed: [] },
};
function harness(existing = []) {
  const issues = globalThis.structuredClone(existing);
  const labels = new Set();
  const api = {
    listForRepo: vi.fn(),
    getLabel: vi.fn(async ({ name }) => {
      if (!labels.has(name)) throw Object.assign(new Error("missing"), { status: 404 });
    }),
    createLabel: vi.fn(async ({ name }) => labels.add(name)),
    create: vi.fn(async (issue) => {
      issues.push({ ...issue, number: issues.length + 1, state: "open" });
    }),
    createComment: vi.fn(async () => {}),
    update: vi.fn(async ({ issue_number, ...patch }) =>
      Object.assign(
        issues.find((i) => i.number === issue_number),
        patch,
      ),
    ),
  };
  const github = {
    rest: { issues: api },
    paginate: vi.fn(async (_fn, params) =>
      issues.filter((i) => i.state !== "closed" && i.labels.includes(params.labels)),
    ),
  };
  const core = { setFailed: vi.fn() };
  return {
    issues,
    api,
    core,
    run: (results) =>
      reportChecks({
        github,
        core,
        context: { repo: { owner: "Rethink-Carbon", repo: "cdop-reference-api" } },
        results,
      }),
  };
}
describe("GitHub drift alerts", () => {
  it("creates a missing label and a real-change issue, without marking the check as broken", async () => {
    const h = harness();
    await h.run([published]);
    expect(h.api.createLabel).toHaveBeenCalledWith(
      expect.objectContaining({ name: "schema-drift" }),
    );
    expect(h.api.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: published.title,
        body: expect.stringContaining("Test.schema.json"),
      }),
    );
    expect(h.core.setFailed).not.toHaveBeenCalled();
  });
  it("does not duplicate unchanged alerts, but comments when the detected changes differ", async () => {
    const h = harness();
    await h.run([published]);
    await h.run([published]);
    expect(h.api.create).toHaveBeenCalledTimes(1);
    expect(h.api.createComment).not.toHaveBeenCalled();
    await h.run([
      {
        ...published,
        report: { ...published.report, upstreamCommit: "next", added: ["new.json"] },
      },
    ]);
    expect(h.api.createComment).toHaveBeenCalledTimes(1);
    expect(h.api.update).toHaveBeenCalledTimes(1);
  });
  it("does not open an issue for no change and closes resolved drift alerts", async () => {
    const h = harness();
    await h.run([unchanged]);
    expect(h.api.create).not.toHaveBeenCalled();
    await h.run([published]);
    await h.run([unchanged]);
    expect(h.issues[0].state).toBe("closed");
  });
  it("fails visibly and opens an error issue while still reporting another target's changes", async () => {
    const h = harness();
    await h.run([
      { key: "published", status: "error", error: "429 upstream unavailable" },
      { ...published, key: "round2", title: "Draft changes", label: "schema-drift-round2" },
    ]);
    expect(h.core.setFailed).toHaveBeenCalledWith(expect.stringContaining("429"));
    expect(h.issues).toHaveLength(2);
    expect(h.issues[0].labels).toEqual(["schema-drift-error"]);
    expect(h.issues[1].body).toContain("archived Round 2 drafts");
    await h.run([unchanged]);
    expect(h.issues[0].state).toBe("closed");
  });
  it("leaves existing drift alerts open when a source cannot be checked", async () => {
    const h = harness();
    await h.run([published]);
    await h.run([{ key: "published", status: "error", error: "network failure" }]);
    expect(h.issues[0].state).toBe("open");
  });
  it("marks failed issue delivery as a failed workflow", async () => {
    const h = harness();
    h.api.create.mockRejectedValueOnce(new Error("403 denied"));
    await h.run([published]);
    expect(h.core.setFailed).toHaveBeenCalledWith(expect.stringContaining("403 denied"));
  });
  it("ignores unrelated issues sharing a label", async () => {
    const h = harness([
      {
        number: 1,
        title: "Some other issue",
        body: "untouched",
        labels: ["schema-drift"],
        state: "open",
      },
    ]);
    await h.run([published]);
    expect(h.issues).toHaveLength(2);
    expect(h.issues[0].body).toBe("untouched");
  });
  it("turns missing or malformed result files into an operational alert", async () => {
    const dir = mkdtempSync(`${tmpdir()}/cdop-alerts-`);
    const path = dir + "/result.json";
    try {
      for (const content of [null, "not JSON", "[]", JSON.stringify([published, published])]) {
        if (content !== null) writeFileSync(path, content);
        const results = loadResults(path);
        expect(results[0].status).toBe("error");
        const h = harness();
        await h.run(results);
        expect(h.core.setFailed).toHaveBeenCalled();
        expect(h.api.create).toHaveBeenCalled();
      }
      const valid = [unchanged, { ...unchanged, key: "round2" }];
      writeFileSync(path, JSON.stringify(valid));
      expect(loadResults(path)).toEqual(valid);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
