# CAD Trust v2 demo · 21 December 2026

[View the four mappings](../../../apps/api/public/atlas/cad-trust/v2.html#demo) or inspect `demo.results` in the [JSON report](../../../apps/api/public/atlas/cad-trust/v2.json). The top-level `results` still describe the [14 December public observer and UK trials](../0.5.0/). No demo records enter the synthetic API.

CAD Trust prepared four demo records from public registry sources. [The reduced snapshot](demo.json) preserves the supplied project references, status dates, methods, verification periods and issuance links. We checked the four source project IDs against the supplied references before reduction. Registry references stay local. The demo does not establish current public coverage or a change in the underlying registry.

| Dashboard → demo       | What the comparison shows                                                                                                                                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ACI 1 → ACI-00001      | The [dashboard](../0.3.0/cad-trust-source.json) said Registered. The demo says Listed and supplies αCC Protocol version 1.1 and three activity types. There are no validation, verification, issuance or unit rows.    |
| Verra 1582 → VCS1582   | All ten blocks in issuance 15411 match the [Verra sample](../0.4.0/verra-1582.json). Six retired ranges total 61,629 and four held ranges total 45,338. Each has its own unit fragment. Held has no exact CDOP status. |
| Cercarbono 67 → CDC-67 | Three issuances for 2018–20 share one verification and total 618,507 units. The demo also includes 2021–24. We kept the public observer’s narrower 2018 verification separate.                                         |
| CATS P160339 → P160339 | Two issuances account for 5,702,785 units. The demo distinguishes 24,882 retired, 4,326,735 held and 1,351,168 buffer units. All serials are placeholders and are excluded.                                            |

The Verra verification covers 1 April 2021 to 30 June 2022. Issuances 15410 and 15411 sum to 271,146 units, agreeing with the [monitoring breakdown](../0.4.0/verra-1582-monitoring.json). The demo supplies no verification report URL or audited quantity. We leave both fields empty. The July–December 2022 issuance belongs to another verification.

## Reproduce the comparison

Run `pnpm cad-trust:compare:check` at the repository root for offline replay, or `pnpm cad-trust:compare` to regenerate Atlas. The checks use the pinned CDOP v3.0.0 Full List schema. All four project documents are partial.

The optional [reduction script](capture.py) reads private files locally. It checks project, location, verification and issuance relationships and inclusive block lengths before summing quantities by status. It also compares the six retirement dates, beneficiaries, reasons and details against the existing public Verra sample. The offline replay uses the saved serials, quantities, dates and statuses. It draws retirement text from that public sample.

To repeat the reduction with the original exports, place the four JSON files in this directory’s ignored `private/` folder, named by demo project reference (for example `VCS1582.json`). Run `python3 capture.py | pnpm exec prettier --parser json | diff -u demo.json -` from this directory. Keep private files, service addresses, internal IDs, ownership data and other serials out of the repository and public reports.
