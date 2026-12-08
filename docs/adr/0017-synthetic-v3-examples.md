# ADR 0017: Labelled synthetic examples for complete v3 demo exports

Date: 2026-12-08
Status: Accepted

## Context

The demo contains synthetic projects but its aggregates omit evidence required by published CDOP v3. The user requested fully validating examples and clear labels for anything added. Completing these examples must not obscure missing evidence in the real CAD Trust comparison.

## Decision

Add an explicit projection option for synthetic completion, enabled by the demo HTTP routes. A schema-guided walker inserts only reviewed required-field values into a copy of the raw document. Unknown completion rules fail rather than guessing. Existing values and lifecycle states are unchanged. No database reseed or schema modification is needed.

Prose identifies synthetic examples; evidence links use example.invalid and credentials use did:example. A separate manifest records every addition by JSON Pointer, value and reason, including constrained enum/date/number fields that cannot carry inline prose. Headers, Atlas and MCP expose the classification and manifest. Normal CDOP documents stay schema-pure. ETags distinguish raw, completed and manifest responses and include the completion-profile version.

Raw projections remain available with examples=0. Legacy strict placeholders apply only in raw mode. CAD Trust source mapping and historical proposal generation do not enable this option. Pending audit example dates and quantities demonstrate required schema fields; they do not assert completed audit outcomes. Schema validity is not evidence validation.

Correct unit vocabulary derives from canonical history state/reason, so old persisted labels also render as valid v3 values: buffer becomes Deposited and accepted_pending_payment becomes Pending Payment.

## Verification

Validate all 370 generated projects through every applicable pod, all blocks and individual verification selections. Verify additions are complete, traceable and reversible, and raw evidence remains incomplete. HTTP tests cover provenance, conformance and distinct cache variants. Reproduce the real CAD Trust mapping unchanged.
