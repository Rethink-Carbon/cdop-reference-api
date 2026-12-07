# ADR 0016: Adopt published CDOP v3.0.0

Date: 2026-12-07. Status: accepted for the migration branch; deployment pending review.

## Context

CDOP v3.0.0 publishes 18 pods and changes identity, metadata nesting and joins. Keeping the old projections while replacing only schema files would silently emit undeclared fields, because the upstream schemas allow additional properties. The old draft pods are now published.

## Decision

Vendor the release at `380aa0eac27876405efde5eac9d52b1408c62182` verbatim, with SHA-256 checks. Serve all 18 pods from this pin across HTTP, OpenAPI, MCP and Atlas. Recognise and expose `x-cdop-references`. Keep `/v2` as the API route prefix; advertise `3.0.0+380aa0e` as the document schema version.

Preserve each project's stored immutable `project_identifier` as its global `project_id`; it remains stable if the native registry ID changes. Keep the native ID separately in registry history and units. Registry/program IDs remain the demo's string vocabulary keys; this does not establish an international allocation authority. The separately versioned TWG identity proposal remains a proposal.

Project all validation and verification events into nested arrays. Retain their string IDs and issuance references. Standalone verification selects a requested event, otherwise the latest completed event or latest pending event. Emit actual source dates and net completed quantities only. Never substitute local modification time for a source-registry watermark.

Move standard, methodology/version/history, estimation and unit-label fields to their published paths. The legacy synthetic GS unit label `VER, CER` becomes `VER`, representing the seed's voluntary credits; it is not a general conversion rule for external CER records. VVB describes the primary organisation and its observed roles, not invented accreditation or scopes.

Report unknown additionality evidence, registration dates and audit outcomes as missing. Strict mode retains explicitly flagged supported placeholders but does not manufacture an assessment or completed audit. Validate and scan for undeclared output paths. Preserve old schema pins and fixtures for historical review; remove their obsolete projection implementation.

## Consequences

This is a breaking document contract change despite stable URLs. Clients must update field paths and inspect the schema header. No database migration or reseed is required. Full List can remain invalid when required evidence is absent; conformance headers explain those gaps. The offline CAD Trust fragment remains incomplete until global and controlled-list IDs are established. The hosted demo changes only after review and merge.

## Alternatives considered

Retaining draft endpoints as independent contracts would keep obsolete joins in circulation. Relabelling v2 projections would silently lose meaning. Filling every required field with invented values would falsely imply evidence exists. None provides a sound migration.
