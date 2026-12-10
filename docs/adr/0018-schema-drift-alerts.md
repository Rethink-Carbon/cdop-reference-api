# ADR 0018: Compare upstream JSON and report check failures

Date: 2026-12-10
Status: Accepted

## Context

The drift checker compared upstream bytes with vendored hashes. A trailing newline made all 18 v3 schemas appear changed, and a generator CSV appeared as a new schema. The scheduled workflow also relied on pnpm forwarding exit code 2. Pnpm returned a different failure code, so issue creation was skipped while the job finished green.

## Decision

Compare parsed JSON against the verified local pin. Ignore whitespace and object-key order; retain comparisons of values, types, arrays, annotations and descriptions. Array ordering remains significant because examples and tuple schemas can depend on it. Only .schema.json files in schema directories and .json files in example directories are tracked, subject to each draft pin's include list. The same selection applies when syncing. Vendored integrity verification still checks bytes against the pinned hashes.

Reject corrupt local files, malformed upstream JSON, failed requests and truncated GitHub trees as check failures. Check published main and archived Round 2 drafts independently. CLI drift accepts both a positional ref and --ref; its default for published schemas is main.

The scheduled workflow writes structured results to a file rather than interpreting pnpm exit codes or parsing console logs. A tested reporter opens or updates issues for real changes, creates missing labels, avoids duplicate comments and closes alerts after the condition clears. Check failures get separate issues and a failed workflow; they never close an unresolved drift issue. A missing or malformed result file also fails visibly. Failed alert delivery fails the workflow. Save results as an artifact and serialize scheduled/manual runs to avoid duplicate issues.

## Consequences and verification

Schema/example JSON changes still require review. This monitor never syncs files or changes the live API. Historical draft alerts explicitly say they are not the served v3 schemas.

Tests cover cosmetic changes, real changes, file additions/removals, draft includes, integrity and upstream failures, CLI refs, independent targets, issue creation/update/recovery, missing labels, duplicate suppression, invalid results and delivery failures. Live read-only checks confirm published main has no JSON drift. GitHub mutations are tested with an in-memory API rather than sending test alerts to the repository.
