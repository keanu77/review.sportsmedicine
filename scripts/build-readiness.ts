/** Source completeness and incremental summary backlog. No network or model calls.
 * node --import tsx scripts/build-readiness.ts
 */
import { readFile, rename, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createBibliographyIndex, enrichItems, overlayConflicts, resolveSummary } from "../src/enrich.ts";
import { canonicalPaperId, identifiersOf, overlayIds, paperKey, uniquePapers } from "../src/identity.ts";
import { correspondenceGuide, displayTitle } from "../src/catalogVerification.ts";
import { summaryFinding } from "../src/summaryFindings.ts";
import { publicationStatus, noticeSnapshot } from "../src/publicationStatus.ts";
import type { BibliographyData, ReadinessData, ReadinessRecord, ReviewsData, SummariesData } from "../src/types.ts";

export function buildReadiness(index: ReviewsData, bibliography: BibliographyData, summaries: SummariesData, generatedAt = new Date().toISOString()): ReadinessData {
  const lookup = createBibliographyIndex(bibliography.records);
  const conflicts = overlayConflicts(index.items, lookup);
  const blockedTitles = new Set(conflicts.keys());
  const checked = new Set(noticeSnapshot.checkedPmids);
  // The public pages coalesce records only after the DOI/PMID enrichment.
  const items = uniquePapers(enrichItems(index.items, summaries.summaries, {}, lookup, index.items, summaries.provenance));
  const unresolved = new Map(bibliography.unresolved.map(record => [record.key, record]));
  const papers: ReadinessRecord[] = items.map(item => {
    const key = canonicalPaperId(item), titleKey = paperKey(item);
    const conflict = conflicts.has(titleKey);
    const identifiers = identifiersOf(item);
    const ids = overlayIds(item);
    const match = resolveSummary(item, summaries.summaries, summaries.provenance, blockedTitles);
    const overlay = match && match.text === item.tldr ? match : undefined;
    const evidence = overlay?.evidence;
    const status = publicationStatus(item);
    const finding = summaryFinding(item);
    const rejected = !overlay && ids.some(id => summaries.summaries[id]);
    const resolved = !!(evidence && overlay && ids.includes(overlay.key));
    const recordOnly = evidence?.basis === "pubmed-record";
    const missing = [!item.authors?.length && "authors", !Object.values(identifiersOf(item)).some(Boolean) && "identifiers",
      !item.firstPublicationDate && "publication-date", !item.abstract?.text && "abstract", !item.tldr && "summary"].filter(Boolean) as string[];
    const reasons: string[] = [];
    if (unresolved.has(key)) reasons.push(unresolved.get(key)!.reason);
    if (conflict && !resolved) reasons.push("conflicting-identifiers-for-title-overlay");
    if (rejected) reasons.push("source-identity-mismatch");
    if (recordOnly) reasons.push("citation-only-source");
    if (item.abstract?.excerptOnly) reasons.push("full-source-abstract-not-cached");
    if (!item.abstract?.text) reasons.push(item.bibliography ? "abstract-not-supplied-by-source" : "source-abstract-not-yet-verified");
    if (correspondenceGuide(item)) reasons.push("correspondence-guide-only");
    const attempt = summaries.attempts?.[key] ?? (!conflict ? summaries.attempts?.[titleKey] : undefined);
    if (!overlay && attempt?.reason && attempt.status !== "generated") reasons.push(attempt.reason.split(":")[0]);
    const reviewStatus = !!status && (status.role === "notice" || status.kind !== "correction");
    if (reviewStatus) reasons.push("publication-status-needs-review");
    const blocked = !ids.length || rejected || !item.abstract?.text || item.abstract.excerptOnly || recordOnly || reviewStatus;
    return { key, title: displayTitle(item), bibliography: item.bibliography ? "verified" : "unresolved", abstract: item.abstract?.text ? "verified" : "missing",
      summary: item.tldr ? "available" : blocked ? "blocked" : "pending",
      summaryOverlay: overlay ? "available" : blocked ? "blocked" : "pending",
      identifiers, sourceVerifiedAt: item.bibliography?.verifiedAt,
      abstractExtent: recordOnly ? "record-only" : !item.abstract?.text ? "missing" : item.abstract.excerptOnly ? "excerpt" : "full",
      summaryOrigin: recordOnly ? "record-only" : evidence?.trace === "retrospective" ? "retrospective" : evidence ? "documented" :
        overlay ? "legacy" : item.tldr ? "upstream" : "missing",
      summaryEvidence: evidence,
      summaryReview: finding && { category: finding.category, reason: finding.reason, checkNumbers: !!finding.checkNumbers },
      sameTitle: conflict ? resolved ? "resolved" : "pending" : undefined,
      publicationChecked: !!identifiers.pmid && checked.has(identifiers.pmid),
      publication: status ? { label: status.label, role: status.role, verifiedAt: status.verifiedAt, related: status.pairs.map(r => r.target.pmid) } : undefined,
      fullText: item.fullText?.status || "unknown", missing, reasons: [...new Set(reasons)], sourceUrl: item.bibliography?.sourceUrl };
  });
  const count = (predicate: (paper: ReadinessRecord) => boolean) => papers.filter(predicate).length;
  return { version: 1, generatedAt, sourceUpdated: index.meta.updated, indexUpdated: index.meta.updated, summaryGeneratedAt: summaries.generatedAt, counts: {
    total: papers.length, bibliographyVerified: count(p => p.bibliography === "verified"), bibliographyUnresolved: count(p => p.bibliography === "unresolved"),
    abstractVerified: count(p => p.abstract === "verified"), abstractMissing: count(p => p.abstract === "missing"),
    abstractFull: count(p => p.abstractExtent === "full"), abstractExcerpt: count(p => p.abstractExtent === "excerpt"),
    summariesAvailable: count(p => p.summary === "available"), summaryBacklog: count(p => p.summary !== "available"),
    summaryReady: count(p => p.summary === "pending"), summaryBlocked: count(p => p.summary === "blocked"),
    correspondenceGuides: count(p => p.reasons.includes("correspondence-guide-only")),
    overlaySummariesAvailable: count(p => p.summaryOverlay === "available"), overlaySummaryBacklog: count(p => p.summaryOverlay !== "available"),
    missingAuthors: count(p => p.missing.includes("authors")), missingIdentifiers: count(p => p.missing.includes("identifiers")), missingDate: count(p => p.missing.includes("publication-date")),
    fullTextVerified: count(p => p.fullText === "verified"), fullTextInferred: count(p => p.fullText === "inferred"), fullTextUnknown: count(p => p.fullText === "unknown"),
    conflictedTitleKeys: conflicts.size,
    resolvedSameTitle: count(p => p.sameTitle === "resolved"), pendingSameTitle: count(p => p.sameTitle === "pending"),
    rejectedSummarySources: count(p => p.reasons.includes("source-identity-mismatch")),
    summarySources: count(p => !!p.summaryEvidence), retrospectiveSources: count(p => p.summaryEvidence?.trace === "retrospective"),
    upstreamSummaries: count(p => p.summaryOrigin === "upstream"), reviewFindings: count(p => !!p.summaryReview),
    recordOnly: count(p => p.summaryOrigin === "record-only"), checkedPublications: count(p => p.publicationChecked),
    publicationNotices: count(p => p.publication?.role === "notice"), affectedPapers: count(p => p.publication?.role === "article"),
    readingSummaries: count(p => p.summary === "available" && p.summaryOrigin !== "record-only" && p.publication?.role !== "notice"),
  }, papers };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = new URL("../public/data/", import.meta.url);
  const [index, bibliography, summaries] = await Promise.all(["reviews-index.json", "bibliography.json", "summaries.json"].map(async name => JSON.parse(await readFile(new URL(name, root), "utf8"))));
  const data = buildReadiness(index, bibliography, summaries);
  const temporary = new URL("readiness.json.tmp", root);
  await writeFile(temporary, JSON.stringify(data, null, 2) + "\n");
  await rename(temporary, new URL("readiness.json", root));
  console.log(JSON.stringify(data.counts, null, 2));
}
