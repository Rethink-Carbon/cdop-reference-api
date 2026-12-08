# Projection: from the database to CDOP v3

The database stores normalised project aggregates. `cdop.ts`, `metadata.ts` and `additionality.ts` project those facts into the 18 published CDOP v3.0.0 pods. The upstream schemas are unchanged. Each pod is pruned against its own schema; tests also reject undeclared output fields rather than relying only on JSON Schema's permissive extra-property behaviour.

## Identity and joins

`project.project_id` and all declared project joins use the stored immutable `project_identifier`. Native IDs remain strings in `project_registry_history.registrations[].registry_project_id` and `unit.registry_project_id`, including leading zeroes. A native-ID change does not change global identity. Registry/program IDs use the demo's vocabulary keys. These are reference implementation identifiers, not evidence of a globally agreed identifier authority.

## Source mappings

| Aggregate source                                               | v3 output                                                           |
| -------------------------------------------------------------- | ------------------------------------------------------------------- |
| Project, lifecycle and crediting periods                       | `project` and its crediting-period/status records                   |
| Current registry and actual registration date                  | `registry`, `project_registry_history.registrations[]`              |
| Standard and crediting program                                 | Separate `standard` and `crediting_program` sections                |
| Methodology version                                            | `methodology`, `methodology_version`, `project_methodology_history` |
| Validation events and linked crediting periods                 | `project.validation[]`, retaining event IDs                         |
| Verification events                                            | `project.verification[]`, retaining event IDs and issuance joins    |
| Primary VVB and observed validation/verification roles         | `vvb`                                                               |
| Selected current estimation                                    | `estimations`, with its string ID, own status and validation join   |
| Issuances, credit blocks and vintages                          | `issuance`, `unit`, `vintage`                                       |
| Unit labels                                                    | Separate `unit.accreditation[]` and `unit.compliance[]`             |
| Known project facts                                            | `additionality`; no inferred assessment conclusion                  |
| Facilities, geometry, stakeholders, co-benefits and agreements | Their corresponding published sections                              |

Full List contains all observed audit events. The standalone Verification Metadata pod selects `verification_id` when supplied, otherwise the latest completed event, falling back to the latest pending event. Completed verified quantity is gross minus leakage, buffer and uncertainty deductions. Pending events have no invented final quantity or date. Report links resolve actual documents or recorded external URLs.

Registry history contains only the current association available in the aggregate. Listing dates do not replace missing registration dates. Local `modified_at` is not presented as the source registry's update watermark. Transfer history remains a separate worked proposal until stored source history exists.

## Synthetic demo completion and raw evidence

The HTTP demo adds reviewed synthetic values only where required fields are missing. Free-text values say `SYNTHETIC EXAMPLE`; illustrative evidence URLs use `example.invalid` and credential IDs use `did:example`. Constrained dates, quantities and enums are identified by JSON Pointer in the manifest returned by `?example_data=1`. The envelope contains `document`, its `validation` result and `example_data`; it is not itself a CDOP pod. The ordinary response remains schema-pure.

Every response has `X-CDOP-Data-Classification: synthetic`, an additions count and an alternate `Link` to the manifest. Atlas links to it beside each export. The completion profile is versioned in the ETag. Existing values and lifecycle states are preserved. Dates, quantities and reports on pending audits are illustrative only, not evidence that an audit completed. Additionality includes an explicitly hypothetical funding-gap assessment. No new fields are added to the upstream schemas.

Use `?examples=0` for the underlying projection described above. Its missing evidence remains visible in `X-CDOP-Conformance`. With `examples=0`, legacy `strict=1` adds supported placeholders but does not guarantee validity. Real CAD Trust mapping and historical proposals never enable synthetic completion.

Unit status is derived from each history row's canonical state and reason, including rows already stored in the database: buffer maps to v3 `Deposited`, and an accepted payment hold maps to `Pending Payment`. Reasons and history are retained. No reseed is needed.

Tests validate all 370 seeded projects across all applicable pods, all unit blocks and individual verification selections; every inserted value is accounted for and removing additions restores the raw document. PostgreSQL-backed HTTP tests exercise discovery, validation, labels, manifests and cache variants. See [ADR 0017](adr/0017-synthetic-v3-examples.md).
