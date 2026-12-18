import { readFile } from "node:fs/promises";

const reportPath = process.argv[2] ?? ".analysis/rea-report.json";
const raw = (await readFile(reportPath, "utf8")).replace(/^\uFEFF/, "");
const report = JSON.parse(raw);
const normalized = report.normalized_result ?? {};
const graph = normalized.graph ?? {};

const pick = (value) => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return Object.keys(value);
  return value;
};

const summary = {
  evidenceId: report.evidence_id,
  operation: report.operation,
  subject: report.subject,
  normalizedKeys: Object.keys(normalized),
  inventory: normalized.inventory,
  graph: {
    schema: graph.schema,
    nodeCount: Array.isArray(graph.nodes) ? graph.nodes.length : undefined,
    edgeCount: Array.isArray(graph.edges) ? graph.edges.length : undefined,
    rootNodeIds: graph.root_node_ids,
  },
  semanticGraph: normalized.semantic_graph
    ? {
        schema: normalized.semantic_graph.schema,
        nodeCount: Array.isArray(normalized.semantic_graph.nodes)
          ? normalized.semantic_graph.nodes.length
          : undefined,
        edgeCount: Array.isArray(normalized.semantic_graph.edges)
          ? normalized.semantic_graph.edges.length
          : undefined,
      }
    : undefined,
  findings: normalized.findings,
  limitationCount: Array.isArray(normalized.limitations) ? normalized.limitations.length : undefined,
  limitations: Array.isArray(normalized.limitations)
    ? normalized.limitations.slice(0, 5)
    : normalized.limitations,
  unknowns: normalized.unknowns,
  summary: normalized.summary,
  statistics: normalized.statistics,
  digest: report.digest,
  provenance: pick(report.provenance),
};

console.log(JSON.stringify(summary, null, 2));
