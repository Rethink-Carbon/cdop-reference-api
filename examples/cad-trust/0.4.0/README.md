# CAD Trust project comparisons

On 14 December 2026 we used the [public dashboard](https://data.climateactiondata.org/search/projects) to select three projects from different registries with non-zero issued, retired and available quantities. This is a small, deliberate sample. The [original Asia Carbon Institute registration](../0.3.0/) remains the November baseline.

| Dashboard project                                                                                                                |    Issued | Retired | Available | Source of the review question                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------- | --------: | ------: | --------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Verra 1582, India](https://data.climateactiondata.org/project?id=000fcf27-f95c-4c4b-9811-ae19361dcb07&searchFlow=project)       | 1,224,168 | 667,013 |   557,155 | [January to June 2022 vintage](https://data.climateactiondata.org/issuance?id=1562cdb8-25ba-4b67-b32f-eb77061c2dfd) of 106,967. Six retirements total 61,629. Can the API confirm the Verra links?                                    |
| [Cercarbono 67, Colombia](https://data.climateactiondata.org/project?id=94ee745e-1543-4ba5-88b5-76151ccf0440&searchFlow=project) |   618,507 | 329,767 |   288,740 | The project table shows 31 December 2020, the period end. The [issuance detail](https://data.climateactiondata.org/issuance?id=396375e4-a236-4dc5-9b57-b5f25e5dd4b1) shows 21 September 2023. Which field records report publication? |
| [CATS P160339, Ghana](https://data.climateactiondata.org/project?id=6fb04349-7f4e-424c-97ac-94dd56b6cf0a&searchFlow=project)     | 5,702,785 |  24,882 | 5,677,903 | The [2021 issuance](https://data.climateactiondata.org/issuance?id=8460cb58-e55a-4638-a0bb-119a418a2a68) spans a two-year verification period. The dashboard says “Tracking” where CDOP v3 says “Trading”. Confirm the registry ID.   |

## What we checked

[Observations](observations.json) contain selected displayed facts in tCO2e, including every visible issuance quantity, available quantity and vintage. Each sample links to the issuance opened via **More Details**. Clicking that row on the project page revealed the corresponding retirement quantities. Dates use ISO format, null marks unavailable details, and country codes are our ISO lookups. The Colombian methodology is recorded by its displayed code prefix. The project and issuance URLs identify the evidence. The dashboard may change.

Run `pnpm cad-trust:compare:check` from the repository root to verify the 76 rows, three selected retirement breakdowns and partial mappings against the pinned v3.0.0 schema. `pnpm cad-trust:compare` rebuilds the [HTML and JSON reports](../../../apps/api/public/atlas/cad-trust/). Neither command fetches live data.

For each project, the sum of issuance quantities and the sum of available quantities match the project figures. For each selected issuance, the retirement entries plus available units equal its quantity. These checks establish arithmetic consistency only. Global identifiers, report publication dates and full API v2 coverage remain open. The batch mappings remain proposals. For Ghana, the verification report confirms the two reporting dates. The other date mappings remain proposals. No Full List document passes validation.

## Ghana Cocoa Forest P160339

The [dashboard comparison](../../../apps/api/public/atlas/cad-trust/cats-p160339.html) maps the CATS homepage to `registry.registry_website` and SCS Global Services to `vvb.name` with the role `Verification body`. Neither a VVB identifier nor a validation event can be inferred from that name. A missing source value has `fieldValid: null`. A value that fails a field check has `fieldValid: false`. The registry spelling and the methodology name fail independent lists in CDOP v3.0.0.

The [v2 observer](../0.5.0/observer.json) links verification `VER00010` to issuance `ISS00011` and methodology `01-FCPF`. It gives no version. The [FCPF verification report](https://forestcarbonpartnership.org/sites/default/files/documents/wb_fcpf_ghana_ver2_report_v1-3_030124.pdf) confirms the 2020–21 reporting period and cites framework version 3. It distinguishes 4,413,741 tCO₂e verified from 3,379,161 emission reductions after buffer allocations. The [validation report](https://forestcarbonpartnership.org/system/files/documents/fcpf_wb_ghana_validation_final_report_v1-1_081722.pdf) identifies SCS and gives a report date. We kept [these observations](ghana-reports.json) and the v2 findings under `supplementaryEvidence` in the [download](../../../apps/api/public/atlas/cad-trust/cats-p160339.json). The fragment uses dashboard values only.

## Cercarbono 67

The 2020 dashboard sample names ICONTEC in both roles. The [observer](../0.5.0/observer.json) identifies a different organisation for a 2018 event. Neither the ID nor the verifier from 2018 belongs in the 2020 extract. The dashboard uses 21 September 2023 for both validation and a report date, so we left the validation date for review.

## Verra serial numbers for project 1582

The [project monitoring report](https://carbonmeld.com/docs/wind-grouped-project-by-hero-future-energies-private-limited-b8f20b/4a04b68e4a1b369e.pdf) cites ACM0002 version 17.0. Its 271,146 tCO₂e cover April 2021 to June 2022. The sampled serials cover only January to June 2022. The [report figures](verra-1582-monitoring.json) are supplementary evidence. We kept the source methodology code and validator and withheld the verification dates pending confirmation of the audit period.

In the [Verra Registry](https://registry.verra.org/verra/public/program/VCS), filter Issuances, Retirements and Holdings by project ID 1582 and vintage 2022. The [registry observations](verra-1582.json) include both issuances, the six retirement rows and the four active holdings for the January to June period. Verra issued those 106,967 VCUs on 5 July 2023. The 72,856 credits for July to December appear separately in Verra. Only the first issuance appears in the saved CAD Trust 2022 rows.

The [comparison](https://cdop.rethinkcarbon.co.uk/atlas/cad-trust/verra-1582.html#serials) checks each inclusive range against its quantity and checks that retired and active ranges cover the original issuance exactly. The six quantities are unique within this issuance, so we can match them even though the two sites list them in different orders. The public dashboard shows no common retirement ID. The JSON report keeps the registry evidence in `registryTrace`, separate from the proposed CDOP fields.

Verra’s Retirements tab supplies Beneficial Owner, Retirement Reason and Retirement Reason Details for each serial. The dashboard showed `--` for all six notes. The [retirement comparison](https://cdop.rethinkcarbon.co.uk/atlas/cad-trust/verra-1582.html#serials) groups the two order references under CO2 Advisor (60,000 VCUs) and preserves each original string in the JSON. Only the Sunshine Coast Airport row (1,629 VCUs) names a specific scheme. The other rows identify no further client.

## UK and Verra public reports

[Public report columns](public-reports.json) records the default visible headings under Issuances, Holdings and Retirements for [VCS](https://registry.verra.org/verra/public/program/VCS), [WCC](https://registry.spglobal.com/uklandcarbonregistry/public/wcc) and [PC](https://registry.spglobal.com/uklandcarbonregistry/public/pc) on 14 December 2026. Compare the same tabs in each programme. The shared headings suggest which fields to test first. They cannot establish a shared API or database. The [UK guide](https://www.spglobal.com/content/dam/spglobal/corporate/en/documents/general/UK_Land_Registry_User_Guide.pdf#page=105) describes the two ways to record a retiree.

Data attribution belongs to the respective registries via the [CAD Trust dashboard](https://climateactiondata.org/user-terms-and-conditions/). This analysis is independent and the project records remain separate from the synthetic API.
