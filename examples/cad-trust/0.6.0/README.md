# Public project comparison, 14 December 2026

[Compare the projects](../../../apps/api/public/atlas/cad-trust/projects.html) · [Download the mappings](../../../apps/api/public/atlas/cad-trust/projects.json)

The twelve case studies deliberately cover different activities, registry labels and stages. They give working examples for a conversation about CDOP. They do not estimate an error rate for any registry. These are static, read-only projects under Atlas. No record was added to the synthetic seed or submitted to a registry.

## Evidence

- [cases.json](cases.json) records the selection question, findings and follow-up for each case. The country on each card identifies the place studied. Where the observer has no location record, we have left the corresponding CDOP location empty.
- [observer.json](observer.json) contains eleven primary [observer](https://observer.climateactiondata.org/api/v2/project?page=1&limit=1) records and the separate CDM 822 comparison for Carbono 217. The matching titles and overlapping dates warrant investigation. They provide no authority to join projects, merge transactions or infer a transfer.
- [verra.json](verra.json) records selected fields from the [Verra VCS 2250 project page](https://registry.verra.org/verra/public/program/VCS/projects/2250). We used the Overview, Units and Documents sections. The registry gives aggregates. We did not turn them into individual issuances. The dates imply a 60-year crediting period. Registration and project start are separate.
- The main observer cases comprise 9 validation records, 25 verification records, 44 issuances and 115 unit rows. These counts exclude the extra CDM candidate. The observer has its own sync state. A missing row establishes only what this node returned at capture time.
- The collector omits current owner names and repeated system metadata. Narrative text is abbreviated and marked with an ellipsis. We keep excerpts separate from complete descriptions. We preserve source identifiers and joins for replay. The CAD Trust units carry the activity type, whereas CDOP’s unit descriptor expects a credit instrument. We do not guess the latter.

## How to read the field checks

The [shared comparison rules](../../../apps/api/scripts/cad-trust-fields.mjs) distinguish registry homepages, project pages and shared documents. Status matches preserve source wording provisionally at the capture date. A missing value has no field test. A rejected value failed the selected CDOP field. Review means a value fits the field but its use still needs confirmation.

We pair organisations with their explicit validation and verification roles. A single VVB object cannot hold two different organisations. Likewise, where multiple methodologies occur we show the versions alongside their own methods and keep their source links. Where one method has a version, we preserve the exact label, including leading zeroes. IDs for the version, the VVB and the verification event require separate evidence. Neither issuance figures nor balances establish an audited quantity.

## Reproduce the results

From the repository root, run `pnpm cad-trust:compare:check` for an offline replay. Run `pnpm cad-trust:compare` to regenerate the reports. The generator verifies the pinned checksums of all 18 CDOP v3.0.0 schemas. The project and each individual unit form a candidate payload. For each schema we retain only declared paths and validate distinct payloads with Ajv and format checking. Each unit fragment in the download belongs with its own project fragment. Do not aggregate status or retirement arrays across units.

An incomplete document is a failed projection of the retained source data. Errors include fields withheld because of ambiguous semantics, privacy minimisation or excerpting. They are not necessarily defects in the original registry. An empty projection is reported as **No data** regardless of whether an empty object would pass. A pass is specific to the supplied fields. For example, six primary cases supply issuance dates that satisfy the Issuances schema without batch volumes.

For a new capture use `python3 examples/cad-trust/0.6.0/capture.py /tmp/cadt-projects-new.json` with an unused filename. The script uses read-only GET requests, checks pagination, follows the observer UUIDs and retains related rows only. Compare the new records and update the written findings and regression expectations before changing the dated snapshot. Verra is a separate manual source.
