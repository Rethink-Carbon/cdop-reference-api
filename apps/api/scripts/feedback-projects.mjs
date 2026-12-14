// A link explains the relevance of a case. It never changes the original review's verdict.
export const projectExamples = {
  3: {
    baudo:
      "The spelling of block_start is fixed. Preserving letters in a range is a separate question.",
  },
  5: {
    rice: "The project is listed and has a validation, but no issuance was linked.",
    lindero: "The solar and storage project has a validation and no linked verification or units.",
  },
  8: {
    lindero:
      "The registry uses a single industrial efficiency category for a plant with solar generation and storage.",
  },
  10: {
    colorados:
      "Two registries use different IDs for the same title. The title alone cannot establish a match.",
  },
  12: {
    cooking: "The source marks rows as Held even when the balance is zero.",
    icraft:
      "The registry gives retransfer as the reason for holdings. That is different from a retirement.",
  },
  13: {
    pet: "The source says Verified. No linked issuance supports the stronger label Verified and issuing.",
    bangkok: "The project is Listed and the units have a separate Article 6 authorisation label.",
  },
  14: {
    baudo:
      "Five issuances refer to one verification. The old status clash is resolved, but the link remains optional.",
  },
  15: {
    bangkok:
      "Both retirements have status dates in the source. CDOP unit status has no corresponding date.",
  },
  16: {
    baudo: "Nine unit rows span several vintages. Five record retirements.",
    sihwa: "Nineteen issuances need to stay linked to the right verification period.",
  },
  17: {
    sahbio:
      "The point supplied for a Colombian project is east of Greenwich. A point also cannot identify a project boundary.",
  },
  19: {
    bangkok:
      "The public beneficiary names who the retirement was for. It cannot substitute for an owner account ID.",
  },
  21: {
    cooking:
      "The registry says Carbon Assets Tracking System. The CDOP list says Carbon Assets Trading System.",
    sahbio: "BioCarbon Standard fits the standard list but is not an exact registry label.",
  },
  22: {
    sahbio: "The project cites two methodologies. Both links need to survive the exchange.",
    delta: "Verra names VM0033 and shows NA for its version.",
  },
  23: {
    delta:
      "The registry shows a cumulative buffer contribution. It does not explain the difference between project totals.",
  },
  29: {
    bangkok:
      "The Swiss authorisation label and international transfer references need to follow the units.",
  },
  31: {
    sihwa:
      "The source links each verification to its project. The standalone CDOP verification document has no project ID.",
  },
  33: {
    colorados:
      "The records have overlapping periods. Neither proves that the project transferred registries.",
  },
  34: {
    sihwa:
      "The initial validation and renewal have separate event records. A receiver needs to preserve both.",
  },
  35: {
    rice: "The public record illustrates the stage before verification. It does not establish that an audit is pending.",
  },
  40: {
    kima: "A period end does not establish a verified quantity. The source distinguishes N₂O from the reporting unit tCO₂e.",
    icraft:
      "One verification spans two years. A vintage year cannot replace its start and end dates.",
  },
};
export const projectTopics = [
  {
    id: "CDOP-PF-001",
    title: "What should an issuance record tell us?",
    cases: ["baudo", "sihwa", "bangkok", "colorados", "cooking", "icraft"],
    related: [5, 14, 16, 34],
  },
  {
    id: "CDOP-PF-002",
    title: "Does the quantity match the serial range?",
    cases: ["cooking", "icraft"],
    related: [3, 12, 16, 40],
  },
  {
    id: "CDOP-PF-003",
    title: "What if the registry only gives a vintage year?",
    cases: ["icraft", "sihwa"],
    related: [5, 16, 40],
  },
  {
    id: "CDOP-PF-004",
    title: "How do we keep the letters in a serial range?",
    cases: ["baudo", "colorados"],
    related: [3, 16],
  },
];
export const feedbackId = (n) => "CDOP-FB-" + String(n).padStart(3, "0");
export function linksFor(key) {
  return [
    ...Object.entries(projectExamples)
      .filter(([, examples]) => examples[key])
      .map(([n, examples]) => ({ id: feedbackId(n), text: examples[key] })),
    ...projectTopics.filter((t) => t.cases.includes(key)).map((t) => ({ id: t.id, text: t.title })),
  ];
}
