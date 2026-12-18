import { readFile } from "node:fs/promises";

const reportPath = process.argv[2] ?? ".analysis/rea-core-report.json";
const raw = (await readFile(reportPath, "utf8")).replace(/^\uFEFF/, "");
const report = JSON.parse(raw);
const graph = report.normalized_result?.graph ?? {};
const pattern = /score|iq|percent|fetch|api|result|storage|age|answer|question|test/i;
const observations = [];

for (const node of graph.nodes ?? []) {
  for (const observation of node.observations ?? []) {
    const label = observation.label ?? "";
    const properties = observation.properties ?? {};
    const searchable = JSON.stringify(properties);
    if (!pattern.test(label) && !pattern.test(searchable)) continue;
    observations.push({
      kind: node.kind,
      label,
      properties,
      state: observation.evidence?.state,
      authority: observation.evidence?.authority,
      coverage: observation.evidence?.coverage?.status,
      limitations: observation.evidence?.limitations ?? [],
    });
  }
}

const edgeKindCounts = {};
for (const edge of graph.edges ?? []) {
  const key = edge.kind ?? edge.relationship_kind ?? edge.type ?? "unknown";
  edgeKindCounts[key] = (edgeKindCounts[key] ?? 0) + 1;
}

console.log(
  JSON.stringify(
    {
      evidenceId: report.evidence_id,
      nodeCount: graph.nodes?.length ?? 0,
      edgeCount: graph.edges?.length ?? 0,
      edgeKindCounts,
      matchingObservations: observations.slice(0, 250),
      matchingObservationCount: observations.length,
    },
    null,
    2,
  ),
);
