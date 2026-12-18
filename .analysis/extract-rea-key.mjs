import { readFile } from "node:fs/promises";

const reportPath = process.argv[2] ?? ".analysis/rea-core-report.json";
const raw = (await readFile(reportPath, "utf8")).replace(/^\uFEFF/, "");
const report = JSON.parse(raw);
const graph = report.normalized_result?.graph ?? {};

const keyNodes = (graph.nodes ?? [])
  .filter((node) => ["endpoint", "storage", "event", "web-api"].includes(node.kind))
  .map((node) => ({
    kind: node.kind,
    label: node.label,
    observations: (node.observations ?? []).map((observation) => ({
      label: observation.label,
      properties: observation.properties,
      state: observation.evidence?.state,
      authority: observation.evidence?.authority,
      coverage: observation.evidence?.coverage?.status,
      limitations: observation.evidence?.limitations ?? [],
    })),
  }));

const moduleExports = (graph.nodes ?? [])
  .filter((node) => node.kind === "javascript-module")
  .flatMap((node) =>
    (node.observations ?? [])
      .filter((observation) => observation.properties?.semantic_role === "export-binding")
      .map((observation) => ({
        module: observation.properties?.module_path,
        export: observation.properties?.exported_name,
        local: observation.properties?.local_name,
      })),
  )
  .filter((item) => /score|iq|result|percent|age|track|event|store/i.test(`${item.module}.${item.export}.${item.local}`));

console.log(
  JSON.stringify(
    {
      evidenceId: report.evidence_id,
      keyNodes,
      moduleExports,
      sampleEdges: (graph.edges ?? []).slice(0, 5),
    },
    null,
    2,
  ),
);
