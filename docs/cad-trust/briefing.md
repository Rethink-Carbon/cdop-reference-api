# From alignment to a worked example

> **December update:** this is the historical v2.1.0 preparation. Use the [7 December v3 review](../reviews/v3-2026-12-07.md) and [example 0.3.0](../../examples/cad-trust/0.3.0/) for the current comparison. The local registry ID must not be reused as v3 global project_id.

## CAD Trust and CDOP

Prepared by Mark Caulfield, Rethink Carbon • 24 November 2026

**For discussion: one-way mapping from CAD Trust to CDOP**

### One record makes the alignment concrete

What does a CAD Trust project look like in CDOP? This example starts with a real record and follows two fields: its registry ID and current status. It shows what carries across and what needs a closer look.

Section 2.1 of CAD Trust's alignment workbook already connects these fields. Here, that mapping is tried on actual values, with the original record saved so others can check the result.

### The example at a glance

| Source observation                     | Proposed translation             | CDOP result                       |
| -------------------------------------- | -------------------------------- | --------------------------------- |
| Asia Carbon Institute, registry ID `1` | Preserve the registry identifier | `project.project_id = "1"`        |
| Current status `Registered`            | Keep the reported status         | Current CDOP status: `Registered` |
| CAD Trust warehouse identifier         | Keep with the original record    | Kept outside the CDOP fragment    |

The source record is titled **Methodology for Early Phaseout of CFPP with Just Transition by Replacing with Clean Energy Sources**. That is the title published by CAD Trust. The example follows its ID and status; it does not assess the activity itself.

### Why this is useful

A shared field name is a useful start. Trying it on a real record makes the remaining questions easier to see. This example runs from CAD Trust to CDOP only. Keeping the original record makes the result traceable; it does not provide a reverse mapping.

**Versions used:** the record comes from CAD Trust's public dashboard `/api/v1` interface. The status comparison uses CAD Trust's official data dictionary **2.0.2** and CDOP **2.1.0**. A CAD Trust v2 API response still needs to be tested.

Sources: [CAD Trust record](https://data.climateactiondata.org/project?id=466051c2-f798-43be-b764-daae030fb32c) and [existing alignment workbook](https://docs.google.com/spreadsheets/d/1_u0im1M4kcfd85HME5uSuQQdw7MoCWuSy5g6l3cgGRA/edit#gid=833528013).

<!-- pagebreak -->

## What moves and what is preserved

### The source snapshot

| Field in the dashboard response | Observed value                       |
| ------------------------------- | ------------------------------------ |
| `id`                            | `1`                                  |
| `standard`                      | Asia Carbon Institute                |
| `status`                        | Registered                           |
| `statusDate`                    | 2024-10-07T15:29:44.000Z             |
| `warehouseProjectId`            | 466051c2-f798-43be-b764-daae030fb32c |

Retrieved on 24 November 2026. The source status date is separate from the retrieval date. The registry page loads, but its project details and status have not been independently checked.

### The resulting CDOP fragment

```json
{
  "project": {
    "project_id": "1",
    "project_id_type": "current registry project id",
    "status": [
      {
        "project_status": "Registered",
        "is_current": true
      }
    ]
  }
}
```

**Identity:** `1` identifies the record within its registry. The registry name and CAD Trust identifier stay with the saved source record, since another registry could also have a project `1`.

**Status:** CAD Trust reports `Registered` as the current status, so CDOP gets one entry marked current. That tells us nothing about earlier statuses or whether credits have been issued.

**Date:** the original status date is saved alongside the result. The workbook suggests a CDOP field for it, but that field is absent from the project-status structure in the 2.1.0 schema.

**Checks:** the three fields shown here pass their CDOP schema checks. This is only part of a project document. Passing those checks tells us the format is accepted; the meaning of the mapping still needs agreement.

Source definitions: [CAD Trust dictionary 2.0.2](https://climateactiondata.org/wp-content/uploads/2026/01/CAD-Trust-Data-Dictionary-v2.0.2-27Jan.xlsx), Data Fields rows 8, 11, 19-20; [CDOP pinned schema](https://github.com/Carbon-Data-Open-Protocol/Carbon-Data-Open-Protocol/tree/363b1944f949eb45b5dd5a22aed576621a27678b).

<!-- pagebreak -->

## What the group needs to agree

### A field match is the beginning

CAD Trust's dictionary lists nine project-status values. Seven have same-named values in CDOP 2.1.0. Those seven are reasonable starting points for review, but matching names alone do not prove that every registry uses them in the same way.

| Treatment                   | CAD Trust status                         | Proposed CDOP value                        |
| --------------------------- | ---------------------------------------- | ------------------------------------------ |
| Preserve, subject to review | Listed, Registered, Validated            | Same source value                          |
| Preserve, subject to review | Completed, Withdrawn, Inactive, Rejected | Same source value                          |
| Leave unmapped              | Verified                                 | No automatic match to Verified and issuing |
| Leave unmapped              | Certified                                | No clear equivalent                        |

`Verified` does not by itself say that a project is issuing. `Certified` has no same-named CDOP value. Both original values stay in the saved source record.

The dictionary's definitions sheet also differs from its picklist: it includes Approved, Authorized and De-registered, but omits Verified and Certified. The alignment workbook additionally marks Authorized as a CAD Trust status. It would help to confirm with CAD Trust which list applies to the version being tested.

### Three questions for review

1. **Which status list should be used?** Check the seven suggested matches and clarify what Verified and Certified mean.
2. **How should the identifiers be kept together?** Agree where the registry name and CAD Trust ID belong, so a local project ID remains unambiguous.
3. **Where should the status date go?** Check whether the next CDOP release adds a field, or whether the date should stay alongside the mapped data.

### The next practical step

The next step is to agree these points and try the mapping with a confirmed CAD Trust v2 record. The same approach can then be used for ICR's Eyri 140. A CDOP-to-CAD Trust mapping would be a separate piece of work, with its own rules and tests.

The accompanying technical appendix contains the full status table, saved source evidence and commands to reproduce the result offline. Recheck versions before the 14 December discussion; keep any changes explicit.

Prepared for technical alignment discussion. No CDOP or CAD Trust endorsement is implied.
