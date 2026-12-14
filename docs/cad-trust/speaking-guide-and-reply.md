# CAD Trust discussion preparation

> **December update:** this is the historical v2.1.0 preparation. Use the [7 December v3 review](../reviews/v3-2026-12-07.md) and [example 0.3.0](../../examples/cad-trust/0.3.0/) for the current comparison. The local registry ID must not be reused as v3 global project_id.

## Five minute speaking guide

**Start with the workbook.** “The workbook already connects project ID and status across the two models. This example takes one real CAD Trust record and shows what those fields look like in CDOP.”

**Show the result on page 1.** “The record is from Asia Carbon Institute. Its registry ID is 1 and CAD Trust reports its status as Registered. Both carry across. The title describes a methodology, so the example is simply following the data as published.”

**Explain the direction.** “This goes one way: CAD Trust to CDOP. The original record is saved alongside the result so nothing gets lost from view. That isn't the same as having a mapping back to CAD Trust.”

**Walk through page 2.** “The registry name and CAD Trust ID stay with the source record, because ID 1 isn't unique across registries. The status date stays there too. The workbook suggests a CDOP field for it, but that field isn't in the schema version being tested.”

**Discuss the difficult cases on page 3.** “Registered is straightforward enough to try. Verified is less clear: CDOP says Verified and issuing, which adds something. Certified also needs clarification. Both are left unmapped for now, with the original values kept.”

**Finish with the next step.** “It would be useful to agree the status list, how the identifiers stay together and where the status date belongs. Then this can be tried with a confirmed v2 record, followed by Eyri.”

If asked whether it validates: “The fields shown pass their CDOP checks. This is only part of a project document, and those checks don't tell us whether everyone agrees on the meaning.”

If asked whether it works both ways: “Not yet. A reverse mapping needs separate rules for CDOP values that CAD Trust doesn't have, and for information kept outside this fragment. It would need its own examples and tests.”

If asked about versions: “The real record comes from the dashboard's v1 interface. The status comparison uses dictionary 2.0.2 and CDOP 2.1.0. A v2 API response still needs to be tested.”

## Proposed reply to Sebastian

Unsent draft, to accompany the briefing and technical appendix.

Hi Sebastian,

There's a first worked example ready for discussion, using the project ID and status fields from section 2.1 of the workbook.

It follows a real CAD Trust record into CDOP, showing the original values beside the result. The source record and checks are included so it's easy to follow how the mapping works.

Registered looks straightforward. Verified is a little trickier, since CDOP uses “Verified and issuing”, and Certified doesn't have a clear match. Those two are left unmapped for now. There are also a couple of questions about keeping the identifiers together and where the status date should go.

This first example goes one way, from CAD Trust to CDOP. It uses the dashboard's v1 interface, so a useful next step would be to try a confirmed v2 record. Could the CAD Trust colleagues confirm the status list to use and share a small public example with the registry ID, CAD Trust ID, registry name, status and status date?

That should give us something concrete to work through in December. Once those points are settled, the same approach could be used for Eyri 140.

Thanks,
Mark
