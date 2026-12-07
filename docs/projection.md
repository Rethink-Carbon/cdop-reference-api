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

## Missing evidence and strict mode

The default document contains known facts. `X-CDOP-Conformance` reports validation failures, missing paths and feedback references. `?strict=1` adds supported, explicitly flagged placeholders; it is not a guarantee of validity. Neither mode manufactures additionality assessments, completed audit outcomes, accreditation expiry or potential compliance eligibility. Required unknown values can make Full List invalid even when its individual sections are correctly mapped.

Tests cover seven seeded standards, every pod and both modes, all 18 official examples, join stability, audit selection, unknown dates and label separation. PostgreSQL-backed HTTP tests exercise discovery, documents and validation. Historical v2/draft reviews remain archived; [ADR 0016](adr/0016-published-v3.md) describes the migration decisions.
