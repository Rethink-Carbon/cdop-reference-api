import fs from "node:fs";

export function loadResults(path) {
  try {
    const results = JSON.parse(fs.readFileSync(path, "utf8"));
    if (
      !Array.isArray(results) ||
      results.length !== 2 ||
      new Set(results.map((r) => r.key)).size !== 2 ||
      !results.every(
        (r) =>
          ["published", "round2"].includes(r.key) &&
          typeof r.title === "string" &&
          typeof r.label === "string" &&
          (r.status === "error"
            ? typeof r.error === "string"
            : ["changed", "unchanged"].includes(r.status) &&
              typeof r.report?.pinnedCommit === "string" &&
              typeof r.report?.upstreamCommit === "string" &&
              ["changed", "added", "removed"].every(
                (key) =>
                  Array.isArray(r.report[key]) && r.report[key].every((p) => typeof p === "string"),
              ) &&
              (r.status === "changed") ===
                [...r.report.changed, ...r.report.added, ...r.report.removed].length > 0),
      )
    )
      throw new Error("Incomplete or invalid drift results");
    return results;
  } catch (error) {
    return [
      {
        key: "monitor",
        status: "error",
        error: `Could not read the check results: ${error.message}`,
      },
    ];
  }
}

export async function reportChecks({ github, context, core, results }) {
  const repo = context.repo;
  async function find(label, title) {
    const issues = await github.paginate(github.rest.issues.listForRepo, {
      ...repo,
      state: "open",
      labels: label,
      per_page: 100,
    });
    return issues.find((issue) => !issue.pull_request && issue.title === title);
  }
  async function upsert(label, title, body) {
    const issue = await find(label, title);
    if (issue) {
      if (issue.body !== body) {
        // A comment notifies subscribers; updating the body makes repeated checks idempotent.
        await github.rest.issues.createComment({ ...repo, issue_number: issue.number, body });
        await github.rest.issues.update({ ...repo, issue_number: issue.number, body });
      }
      return;
    }
    try {
      await github.rest.issues.getLabel({ ...repo, name: label });
    } catch (error) {
      if (error.status !== 404) throw error;
      try {
        await github.rest.issues.createLabel({ ...repo, name: label, color: "d93f0b" });
      } catch (creationError) {
        // Another check may have created the same label in the meantime.
        if (creationError.status !== 422) throw creationError;
        await github.rest.issues.getLabel({ ...repo, name: label });
      }
    }
    await github.rest.issues.create({ ...repo, title, body, labels: [label] });
  }
  async function close(label, title, body) {
    const issue = await find(label, title);
    if (!issue) return;
    await github.rest.issues.createComment({ ...repo, issue_number: issue.number, body });
    await github.rest.issues.update({ ...repo, issue_number: issue.number, state: "closed" });
  }
  let hasErrors = false;
  for (const result of results) {
    try {
      const errorTitle = `CDOP upstream check failed (${result.key})`;
      if (result.status === "error") {
        hasErrors = true;
        core.setFailed(`${errorTitle}: ${result.error}`);
        await upsert(
          "schema-drift-error",
          errorTitle,
          `The upstream check could not complete. This is a check failure, not a confirmed schema change.\n\n\`\`\`text\n${result.error}\n\`\`\`\n\nCheck the workflow logs and rerun after fixing the error.`,
        );
        continue;
      }
      await close(
        "schema-drift-error",
        errorTitle,
        "The upstream check completed successfully again.",
      );
      if (result.status === "changed") {
        const scope =
          result.key === "round2"
            ? "These are archived Round 2 drafts, not the published v3 schemas served by the API. Review before updating the historical pin."
            : "Review these JSON changes against the published release before updating the reference API. No files have been updated automatically.";
        await upsert(
          result.label,
          result.title,
          `${scope}\n\n\`\`\`json\n${JSON.stringify(result.report, null, 2)}\n\`\`\``,
        );
      } else {
        await close(
          result.label,
          result.title,
          `The latest check found no JSON changes against the pin (upstream ${result.report.upstreamCommit}).`,
        );
      }
    } catch (error) {
      hasErrors = true;
      core.setFailed(`Could not report ${result.key}: ${error.message}`);
    }
  }
  if (!hasErrors) {
    await close(
      "schema-drift-error",
      "CDOP upstream check failed (monitor)",
      "The check results are available again.",
    );
  }
}
