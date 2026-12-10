import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import type { UpstreamPin } from "../src/types.js";
import { driftReport } from "../src/sync.js";
import { requestedRef } from "../src/cli-options.js";
import { collectDriftChecks } from "../src/drift-check.js";

const fixture = vi.hoisted(() => ({ pin: {} as UpstreamPin, root: new URL("file:///tmp/") }));
vi.mock("../src/index.js", () => ({
  loadUpstream: () => fixture.pin,
  get packageRoot() {
    return fixture.root;
  },
  upstreamFileName: () => "UPSTREAM.json",
}));
let directory: string;
let remote: Record<string, string>;
let truncated = false;
const source = {
  "json_schema/Test.schema.json":
    '{"type":"object","properties":{"a":{"enum":["a","b"]}},"required":["a"]}',
  "examples/test.json": '{"a":"a","values":[1,2]}',
};

beforeEach(async () => {
  directory = await mkdtemp(`${tmpdir()}/cdop-drift-`);
  fixture.root = pathToFileURL(directory + "/");
  fixture.pin = {
    repo: "test/repo",
    schema_version: "3.0.0",
    ref: "v3.0.0",
    commit: "old",
    commit_date: "2026-12-04",
    fetched_at: "2026-12-07",
    paths: { "schemas/v3": "json_schema", "examples/v3": "examples" },
    files: {},
  };
  for (const [path, body] of Object.entries(source)) {
    const local = path
      .replace("json_schema/", "schemas/v3/")
      .replace(/^examples\//, "examples/v3/");
    await mkdir(new URL(local.slice(0, local.lastIndexOf("/") + 1), fixture.root), {
      recursive: true,
    });
    await writeFile(new URL(local, fixture.root), body);
    fixture.pin.files[local] = createHash("sha256").update(body).digest("hex");
  }
  remote = { ...source };
  truncated = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/commits/"))
        return Response.json({ sha: "new", commit: { committer: { date: "2026-12-10" } } });
      if (url.includes("/git/trees/"))
        return Response.json({
          truncated,
          tree: Object.keys(remote).map((path) => ({ path, type: "blob" })),
        });
      const key = url.split("/new/")[1] ?? "";
      return key in remote ? new Response(remote[key]) : new Response("missing", { status: 404 });
    }),
  );
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

describe("upstream drift", () => {
  it("ignores whitespace, trailing newlines, object-key order and generator reports", async () => {
    remote["json_schema/Test.schema.json"] =
      JSON.stringify(
        { required: ["a"], properties: { a: { enum: ["a", "b"] } }, type: "object" },
        null,
        4,
      ) + "\n";
    remote["examples/test.json"] = '{ "values": [1, 2], "a": "a" }\r\n';
    remote["json_schema/unmatched_enum_fields.csv"] = "field,reason";
    remote["json_schema/README.md"] = "notes";
    remote["json_schema/diagnostics.json"] = "{}";
    const report = await driftReport();
    expect(report).toEqual({
      pinnedCommit: "old",
      upstreamCommit: "new",
      changed: [],
      added: [],
      removed: [],
    });
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/commits/main"), expect.anything());
  });
  it.each([
    [
      "required field",
      '{"type":"object","properties":{"a":{"enum":["a","b"]}},"required":["a","b"]}',
    ],
    ["enum value", '{"type":"object","properties":{"a":{"enum":["a","b","c"]}},"required":["a"]}'],
    [
      "description",
      '{"type":"object","properties":{"a":{"enum":["a","b"]}},"required":["a"],"description":"New meaning"}',
    ],
  ])("flags changed %s content", async (_name, content) => {
    remote["json_schema/Test.schema.json"] = content;
    expect((await driftReport("main")).changed).toEqual(["schemas/v3/Test.schema.json"]);
  });
  it("preserves example values and meaningful array ordering", async () => {
    remote["examples/test.json"] = '{"a":"b","values":[2,1]}';
    expect((await driftReport()).changed).toEqual(["examples/v3/test.json"]);
  });
  it("reports added and removed schemas and examples", async () => {
    delete remote["json_schema/Test.schema.json"];
    delete remote["examples/test.json"];
    remote["json_schema/New.schema.json"] = "{}";
    remote["examples/new.json"] = "{}";
    expect(await driftReport()).toMatchObject({
      changed: [],
      added: ["examples/v3/new.json", "schemas/v3/New.schema.json"],
      removed: ["examples/v3/test.json", "schemas/v3/Test.schema.json"],
    });
  });
  it("keeps draft includes scoped to their pin", async () => {
    fixture.pin.include = ["Test.schema.json", "test.json"];
    fixture.pin.ref = "draft-branch";
    remote["json_schema/Unrelated.schema.json"] = "{}";
    expect((await driftReport(undefined, 2)).added).toEqual([]);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/commits/draft-branch"),
      expect.anything(),
    );
  });
  it("fails on a corrupted local baseline", async () => {
    await writeFile(new URL("examples/v3/test.json", fixture.root), "{}");
    await expect(driftReport()).rejects.toThrow("does not match its pin");
  });
  it("fails on invalid upstream JSON, including newly added files", async () => {
    remote["json_schema/New.schema.json"] = "not json";
    await expect(driftReport()).rejects.toThrow();
  });
  it("rejects a truncated tree instead of reporting false removals", async () => {
    truncated = true;
    await expect(driftReport()).rejects.toThrow("tree is truncated");
  });
  it.each([404, 429, 500])("reports HTTP %s as an error, not no change", async (status) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("failed", { status })),
    );
    await expect(driftReport()).rejects.toThrow(String(status));
  });
});

describe("CLI ref selection", () => {
  it("accepts positional and documented --ref syntax", () => {
    expect(requestedRef(["main", "--fail-on-drift"])).toBe("main");
    expect(requestedRef(["--ref", "main", "--fail-on-drift"])).toBe("main");
    expect(requestedRef(["--round2"])).toBeUndefined();
    expect(requestedRef(["--ref", "v3.0.0"])).toBe("v3.0.0");
  });
  it("rejects missing and conflicting refs", () => {
    expect(() => requestedRef(["--ref"])).toThrow();
    expect(() => requestedRef(["--ref", "--round2"])).toThrow();
    expect(() => requestedRef(["main", "--ref", "v3.0.0"])).toThrow();
  });
});

it("collects each target independently and distinguishes changes from failures", async () => {
  const check = vi
    .fn<typeof driftReport>()
    .mockRejectedValueOnce(new Error("429 upstream unavailable"))
    .mockResolvedValueOnce({
      pinnedCommit: "old",
      upstreamCommit: "new",
      changed: ["examples/test.json"],
      added: [],
      removed: [],
    });
  expect(await collectDriftChecks(check)).toEqual([
    expect.objectContaining({
      key: "published",
      status: "error",
      error: "429 upstream unavailable",
    }),
    expect.objectContaining({ key: "round2", status: "changed" }),
  ]);
  expect(check).toHaveBeenNthCalledWith(1, "main", 1);
  expect(check).toHaveBeenNthCalledWith(2, undefined, 2);
});
it("returns unchanged reports without relying on a shell exit code", async () => {
  const results = await collectDriftChecks(async () => ({
    pinnedCommit: "old",
    upstreamCommit: "new",
    changed: [],
    added: [],
    removed: [],
  }));
  expect(results.map((r) => r.status)).toEqual(["unchanged", "unchanged"]);
});
