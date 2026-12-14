# Public observer and UK project comparison

[Open the local comparison](../../../apps/api/public/atlas/cad-trust/v2.html) or [read the results as JSON](../../../apps/api/public/atlas/cad-trust/v2.json). Run `pnpm cad-trust:compare:check` at the repository root to replay the saved inputs offline. Run `pnpm cad-trust:compare` to regenerate the reports.

## Where the records came from

On 14 December 2026 we read the [CAD Trust v2 public observer](https://observer.climateactiondata.org/api/v2/project?page=1&limit=1). The project index returned nine pages with 8,824 distinct UUIDs. Direct lookups with all four earlier dashboard UUIDs returned “Project not found”. We compared the local project ID and normalised title together, then checked the source registry and website. The Colombian project has the same EcoRegistry link. The Ghanaian record belongs to CATS. The number-only matches for ACI and Verra were unrelated CDM projects. The observer is one node and its coverage may change.

[observer.json](observer.json) retains registry counts, candidate matches, linked source rows, and the subset of the [v2.0.2 field guide](https://github.com/Chia-Network/cadt/blob/607a7f29c47e7e8e8346cd87810c44387d9d7907/docs/cadtrust-schema-v2.0.2.json) and [observer lists](https://observer.climateactiondata.org/api/v2/governance/meta/pickList) used in the checks. The collector omits current owner names on units. It keeps the stakeholder role distinct from the developer. The earlier dashboard quantities never supply missing v2 data.

To compare a future snapshot, run `python3 capture.py /tmp/cadt-next.json --date YYYY-MM-DD` from this directory with the actual observation date and an unused filename. Review any changes to names, joins, coverage, field definitions and narrative before replacing the dated fixtures. The read-only collector uses the Python standard library. It rejects duplicate project and unit IDs during pagination.

[uk.json](uk.json) records selected public fields for [Airds of Parton NWC](https://registry.spglobal.com/uklandcarbonregistry/public/wcc/projects/104000000029190) and [Sutherland Estate Phase 1](https://registry.spglobal.com/uklandcarbonregistry/public/pc/projects/104000000029793). The project overview gives the current figures. The Projects tab identifies the validator. The public [WCC](https://registry.spglobal.com/uklandcarbonregistry/public/wcc) and [Peatland Code](https://registry.spglobal.com/uklandcarbonregistry/public/pc) Issuances tabs supply one sample PIU range each. We selected these projects for their visible pending units and different validation stages. We checked the inclusive sample quantities without extrapolating from them.

## What the checks cover

The CAD Trust JSON describes tables and fields. We checked the selected rows against the required user inputs, relevant types and live lists saved on the observation date. These local checks exclude server-generated values, submission workflows and activation checks for absent tables. No data was submitted. The UK mappings preserve unsupported values so the conflicting categories remain visible. The sample PIUs provide no basis to create a completed verification.

We used Ajv with formats to check each proposed CDOP target and the resulting partial document against the pinned CDOP v3.0.0 Full List. The report separates rejected field values from values held back for interpretation and missing required data. Project and serial identifiers stay scoped to their registry. The examples are outside the synthetic API dataset.
