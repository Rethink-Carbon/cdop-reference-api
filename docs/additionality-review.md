# Additionality in CDOP v3

Additionality is now a published pod in v3.0.0, using the same release pin as the other 17 pods. The API exposes its schema at `/v2/schemas/Additionality.schema.json`, the unchanged upstream example at `/v2/examples/additionality`, and project facts at `/v2/projects/{id}/cdop/additionality`. Atlas presents the upstream example at `/atlas/examples.html#additionality`.

The published schema requires `project_id`, the approaches used, an explanation and a conclusion. Demo exports now include an explicitly labelled, hypothetical financial-additionality assessment: assumed carbon revenue closes a funding gap. This is illustrative example data, not an assessment of a real project. `?example_data=1` identifies each inserted field; `?examples=0` shows the original missing assessment and CDOP-FB-042. Full List contains the same illustrative assessment by default.

The upstream example validates and is clearly labelled hypothetical in Atlas, including private fields whose sample values are displayed. Validating its structure does not verify its claims or supporting evidence. Evidence review and how assessments are recorded remain questions for the working group.

The separately pinned October draft and [November review](reviews/additionality-2026-11-13.json) are historical artefacts. Their old required-field behaviour no longer describes the served API. See [ADR 0016](adr/0016-published-v3.md) for the published migration.
