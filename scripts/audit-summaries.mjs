#!/usr/bin/env node
// npm run audit:summaries
// Compare each active overlay with the source record again. Do not infer a PMID
// from an old title cache. Exit 1 on an identity conflict and 2 on missing data.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { XMLParser } from "fast-xml-parser";
import { normalizedTitle } from "../src/identity.ts";
import { buildReadiness } from "./build-readiness.ts";
import { downloadPubmed, pubmedLinks } from "./build-publication-notices.ts";

/** 依 PubMed 取回的標題把每篇分成吻合／不吻合／未查到。 */
export function classifyAudit(risky, titles) {
  const passed = [];
  const mismatched = [];
  const unresolved = [];
  for (const record of risky) {
    const fetched = normalizedTitle(titles.get(record.pmid) ?? "");
    if (!fetched) unresolved.push(record);
    else if (fetched === normalizedTitle(record.item.title)) passed.push(record);
    else mismatched.push(record);
  }
  return { passed, mismatched, unresolved };
}

export function auditExitCode({ mismatched, unresolved }) {
  if (mismatched.length) return 1;
  if (unresolved.length) return 2;
  return 0;
}

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", parseTagValue: false,
  processEntities: false, stopNodes: ["*.article-title"] });

export function pmcSource(xml, id) {
  const meta = parser.parse(xml).article?.front?.["article-meta"];
  const ids = [meta?.["article-id"]].flat().filter(Boolean);
  const value = type => ids.find(x => x["@pub-id-type"] === type)?.["#text"];
  const pmc = String(value("pmcid") || value("pmc") || "").replace(/^PMC/i, "");
  if ("PMC" + pmc !== id || !meta?.abstract) return;
  return { pmcid: id, title: meta["title-group"]?.["article-title"], doi: value("doi")?.toLowerCase() };
}
async function readPmc(id) {
  if (!/^PMC\d+$/.test(id)) return;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
    try {
      const response = await fetch("https://www.ebi.ac.uk/europepmc/webservices/rest/" + id + "/fullTextXML", {
        signal: AbortSignal.timeout(25000)
      });
      if (response.ok) return pmcSource(await response.text(), id);
      if (response.status < 500 && response.status !== 429) return;
    } catch { /* Timeouts remain unresolved after the last retry. */ }
  }
}

export async function auditEvidence(papers, lookup = downloadPubmed, pmc = readPmc) {
  const records = new Map();
  const active = papers.filter(p => p.summaryOverlay === "available" || p.reasons.includes("source-identity-mismatch"));
  const ids = [...new Set(active.map(p => p.identifiers.pmid).filter(Boolean))];
  for (let i = 0; i < ids.length; i += 85) {
    const batch = ids.slice(i, i + 85);
    try {
      const rows = pubmedLinks(await lookup(batch));
      if (rows.length !== batch.length || new Set(rows.map(r => r.pmid)).size !== batch.length ||
          rows.some(x => !batch.includes(x.pmid))) continue;
      for (const row of rows) records.set(row.pmid, row);
    } catch { /* A failed batch is unresolved, never a pass. */ }
  }
  const result = { passed: [], mismatched: [], unresolved: [] };
  for (const paper of active) {
    const { pmid, pmcid, doi } = paper.identifiers;
    if (paper.reasons.includes("source-identity-mismatch")) { result.mismatched.push(paper.key); continue; }
    let source = records.get(pmid);
    if (!pmid && pmcid) {
      try { source = await pmc(pmcid); } catch { /* Keep unresolved below. */ }
    }
    if (!paper.summaryEvidence || !source?.title || (doi && !source.doi)) result.unresolved.push(paper.key);
    else if ((doi && doi !== source.doi) || (pmid ? pmid !== source.pmid : pmcid !== source.pmcid)
        || normalizedTitle(paper.title) !== normalizedTitle(source.title)) result.mismatched.push(paper.key);
    else result.passed.push(paper.key);
  }
  return result;
}

async function main() {
  const read = name => JSON.parse(readFileSync("public/data/" + name + ".json", "utf8"));
  const data = buildReadiness(read("reviews-index"), read("bibliography"), read("summaries"));
  const result = await auditEvidence(data.papers);
  console.log("逐篇核對摘要來源識別與篇名。吻合", result.passed.length, "不符", result.mismatched.length, "無法完成", result.unresolved.length);
  for (const group of ["mismatched", "unresolved"]) if (result[group].length) console.log(group, result[group].slice(0, 20));
  if (!result.passed.length && !result.mismatched.length) process.exitCode = 2;
  else process.exitCode = auditExitCode(result);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
