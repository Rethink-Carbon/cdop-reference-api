# CAD Trust mapping technical appendix

> **December update:** this is the historical v2.1.0 preparation. Use the [7 December v3 review](../reviews/v3-2026-12-07.md) and [example 0.3.0](../../examples/cad-trust/0.3.0/) for the current comparison. The local registry ID must not be reused as v3 global project_id.

This offline example maps a real CAD Trust dashboard observation to a CDOP 2.1.0 fragment. The review status is **proposed**, the direction is **CAD Trust to CDOP**, and the scope is **registry identity and current project status**. There is no reverse adapter, API route, database migration or live registry write.

## Reproduce

From the repository root, using its installed Node/pnpm dependencies:

```sh
pnpm cad-trust:check
pnpm --filter @cdop/api exec vitest run test/cad-trust-mapping.test.ts
```

`pnpm cad-trust:export` regenerates the three JSON outputs after a deliberate rule change. Check mode performs no writes. Both commands verify the evidence hashes, pinned CDOP schema hash/commit, nine-status dictionary coverage and emitted field validation. Tests cover unknown and missing values, ambiguous statuses, registry context, leading-zero identifiers, dates and preservation of the original input.

The three-page PDF is rendered from `briefing.md` with `python3 docs/cad-trust/render-briefing.py` (ReportLab required), then visually checked. It is saved at `output/pdf/cdop-cad-trust-briefing.pdf`. The speaking guide and unsent reply are in `speaking-guide-and-reply.md`.

## Evidence and versions

All fixtures are in [examples/cad-trust/0.1.0](../../examples/cad-trust/0.1.0/). `manifest.json` records source URLs, retrieval date, limitations and SHA-256 hashes. The complete saved dashboard response is `evidence/dashboard-project.json`. The dictionary is saved unchanged with a row-addressed JSON extract. Upstream content remains attributable to CAD Trust; it is evidence, not authored by Rethink Carbon.

| Layer                        | Pinned reference                                                                                                       |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Observed data                | Dashboard `/api/v1/projects/466051c2-f798-43be-b764-daae030fb32c`, captured 24 November 2026                           |
| Source model version         | Not asserted from the dashboard route                                                                                  |
| Vocabulary                   | Official CAD Trust data dictionary 2.0.2, Picklist Values D10:D18                                                      |
| API implementation reference | Chia-Network/cadt commit `69e4e4611cc46dda508c878bdd8b84196a0ddf07`; inspected for interface differences, not executed |
| CDOP                         | Published v2.1.0, commit `363b1944f949eb45b5dd5a22aed576621a27678b`                                                    |
| Mapping                      | Local example version 0.1.0                                                                                            |

The source was selected from the first dashboard search page sorted by registry/standard ascending. Asia Carbon Institute ID `1` was its first qualifying Registered record. This is a bounded selection, not an exhaustive sort of the whole dataset. Its title describes a methodology. The registry URL returned HTTP 200 with an application shell; the underlying details/status were not independently confirmed. This example represents what CAD Trust reports, not independent verification of registry facts.

## Three naming layers

| Meaning            | Observed dashboard   | Dictionary database / v2 API                    | CDOP 2.1.0                                            |
| ------------------ | -------------------- | ----------------------------------------------- | ----------------------------------------------------- |
| Registry-local ID  | `id`                 | `project_id` / `projectId`                      | `project.project_id`                                  |
| Registry context   | `standard`           | `project_registry_name` / `projectRegistryName` | Retained in evidence envelope for this narrow example |
| Current status     | `status`             | `project_status` / `projectStatus`              | `project.status[].project_status`                     |
| Status date        | `statusDate`         | `project_status_date` / `projectStatusDate`     | No declared destination in inspected structure        |
| CAD Trust identity | `warehouseProjectId` | `cad_trust_project_id` / `cadTrustProjectId`    | Retained under its original name in evidence          |

These are interface correspondences, not evidence that dashboard IDs equal v2 IDs. In particular, no conversion from `warehouseProjectId` to `cadTrustProjectId` is made. The implementation consumes the observed dashboard shape only. No values are injected into a fabricated v2 response.

## Status rules

| CAD Trust value | Proposed CDOP value | Reason and boundary                                                                        |
| --------------- | ------------------- | ------------------------------------------------------------------------------------------ |
| Listed          | Listed              | Preserve listing; infer neither validation nor registration.                               |
| Registered      | Registered          | Preserve registration; infer no issuance.                                                  |
| Validated       | Validated           | Preserve validation; infer no registration.                                                |
| Verified        | Unmapped            | CDOP's Verified and issuing adds a claim not established by verification alone.            |
| Certified       | Unmapped            | No same-named CDOP value or clear published definition in the inspected definitions range. |
| Completed       | Completed           | End of project lifetime; do not map to unit retirement.                                    |
| Withdrawn       | Withdrawn           | Do not equate withdrawal with deregistration.                                              |
| Inactive        | Inactive            | Do not infer withdrawal.                                                                   |
| Rejected        | Rejected            | Preserve rejection of registration.                                                        |

CAD Trust definitions for the seven proposed correspondences are in `Picklist Values Definitions!A65:B74`. CDOP's schema describes project status generically as the current status and enumerates permitted values, without defining each value. The seven same-name mappings therefore remain proposals requiring semantic review. The dictionary definitions and picklist diverge; Authorized in the alignment workbook is not silently added to the pinned nine-value list.

The existing reference API lifecycle mappings are not reused: they serve a separate purpose and can collapse distinctions such as Inactive/Withdrawn or Completed/unit retirement. No existing API behavior is changed by this work.

## Output contract and validation boundary

`cdop-fragment.json` contains only the emitted CDOP fields. `mapping-report.json` wraps that fragment with the complete original source object, mapping rationale, unresolved issues and scoped validation results. `status-mapping.json` is the machine-readable status table. These local example envelopes are not proposed CDOP schema additions.

IDs must be non-empty strings with non-empty registry context. Original text, including leading zeros, is preserved. Missing IDs are not replaced by the warehouse ID. Unsupported, blank or differently cased status values stay unmapped with an explanation; the source is retained. Source dates are never synthesized, truncated or used as retrieval dates. One current observation does not imply a history.

Ajv compiles the unchanged upstream definitions of `project_id`, `project_id_type` and `status`. Validation covers those emitted fields only. It does not relax and then validate the whole project schema, does not validate absent required project fields, and does not confer semantic endorsement. Evidence hashes detect edits; they are not signatures or proof of authenticity.

## Review and refresh

Before the 14 December meeting, check for the anticipated CDOP release and a confirmed CAD Trust v2 record. Keep 0.1.0 reproducible; put any changed source/baseline in a new versioned example directory with its own manifest. Do not overwrite the historical capture to make a live result match. Obtain agreement on vocabulary, identity context and date handling before describing the mapping as official. ICR/Eyri is deferred.

## Sources

- [CAD Trust dashboard record](https://data.climateactiondata.org/project?id=466051c2-f798-43be-b764-daae030fb32c)
- [Originating registry link](https://registry.asiacarboninstitute.org/projects/1)
- [CAD Trust dictionary 2.0.2](https://climateactiondata.org/wp-content/uploads/2026/01/CAD-Trust-Data-Dictionary-v2.0.2-27Jan.xlsx)
- [Alignment workbook, Section 2.1](https://docs.google.com/spreadsheets/d/1_u0im1M4kcfd85HME5uSuQQdw7MoCWuSy5g6l3cgGRA/edit#gid=833528013), last-updated label 5 August 2026; picklist comparison label 27 August 2026.
- [Pinned CAD Trust v2 RPC documentation](https://github.com/Chia-Network/cadt/blob/69e4e4611cc46dda508c878bdd8b84196a0ddf07/docs/cadt_rpc_api_v2.md)
- [Pinned CDOP release source](https://github.com/Carbon-Data-Open-Protocol/Carbon-Data-Open-Protocol/tree/363b1944f949eb45b5dd5a22aed576621a27678b)
