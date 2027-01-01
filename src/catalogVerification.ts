import links from "../data/catalog-links.json";
import letters from "../data/correspondence.json";
import checks from "../data/citation-checks.json";
import { compatibleIdentifiers, identifiersOf, normalizedTitle } from "./identity";
import { publicHttpsUrl } from "./sourceMetadata";
import type { BibliographyEntry, Item, SummaryEvidence } from "./types";

// A reviewed URL identifies a specific issue/page, publisher item (PII), DOI or
// web document. It never licenses fuzzy matching on other titles or URLs.
type CatalogLink = {
  url: string; title: string; publishedTitle?: string;
  doi?: string; pmid?: string; source?: string; onlineDate?: string;
};
const byUrl = new Map<string, CatalogLink>(links.map(link => [link.url, link]));
const byPmid = new Map(letters.map(note => [note.pmid, note]));
const byCitation = new Map(checks.map(check => [check.pmid, check]));

/** Keep the Europe PMC record intact. Supplement only the checked DOI or
 * exact affected byline. Two different authors can legitimately share initials. */
export function checkedCitation(record?: BibliographyEntry) {
  if (!record?.pmid || record.source !== "Europe PMC" || record.sourceUrl !== `https://europepmc.org/article/MED/${record.pmid}`) return;
  const check = byCitation.get(record.pmid);
  if (!check || normalizedTitle(record.title) !== normalizedTitle(check.title) || (record.doi && record.doi !== check.doi)) return;
  if (check.pmcid) return record.pmcid === check.pmcid ? check : undefined;
  if (record.doi !== check.doi || !check.originalAuthors ||
    record.authors.length !== check.originalAuthors.length || !check.originalAuthors.every((name, i) => record.authors[i] === name)) return;
  return check;
}

/** undefined = ordinary matcher, null = changed or conflicting known source. */
export function reviewedLink(item: Item) {
  const link = byUrl.get(item.url);
  if (!link) return undefined;
  const title = normalizedTitle(item.title);
  if (title !== normalizedTitle(link.title) && title !== normalizedTitle(link.publishedTitle ?? link.title)) return null;
  const ids = identifiersOf(item);
  if (!compatibleIdentifiers(ids, identifiersOf({ ...link, url: "" }))) return null;
  if (link.source && (ids.doi || ids.pmid || ids.pmcid)) return null;
  return link;
}

export function correspondenceGuide(item: Item) {
  if (item.tldr || !item.pmid) return undefined;
  const note = byPmid.get(item.pmid);
  return note && identifiersOf(item).doi === note.doi && normalizedTitle(item.title) === normalizedTitle(note.title) ? note : undefined;
}

export const isAiSummary = (item: Item) => item.tldrSource === "ai-source" || item.tldrSource === "local-llm";

export function articleUrl(item: Item) {
  // Legacy BMJ RSS links use HTTP. Keep the original URL as the matching key.
  const doi = reviewedLink(item)?.doi;
  return doi && item.bibliography?.doi === doi ? `https://doi.org/${doi}` : item.url;
}

export function displayTitle(item: Item) {
  return item.bibliography && reviewedLink(item)?.doi ? item.bibliography.title : item.title;
}

/** Reject conflicting identifiers or unverifiable source links after a rolling update. */
export function summaryEvidence(item: Item, source: Partial<SummaryEvidence>): SummaryEvidence | undefined {
  const { pmid, pmcid, doi, basis, sourceUrl, sourceVerifiedAt, trace } = source;
  if ((pmid !== undefined && (typeof pmid !== "string" || !/^[1-9]\d{0,9}$/.test(pmid))) ||
      (pmcid !== undefined && (typeof pmcid !== "string" || !/^PMC[1-9]\d{0,9}$/.test(pmcid))) ||
      (doi !== undefined && (typeof doi !== "string" || !/^10\.\d{4,9}\/[^\s?#]+$/.test(doi))) ||
      (trace !== undefined && trace !== "retrospective") ||
      typeof sourceUrl !== "string" || !publicHttpsUrl(sourceUrl) || typeof sourceVerifiedAt !== "string" ||
      !Number.isFinite(Date.parse(sourceVerifiedAt))) return;
  const ids = identifiersOf(item);
  const reported = { pmid: pmid ?? null, pmcid: pmcid ?? null, doi: doi ?? null };
  if (!compatibleIdentifiers(ids, reported) || !(["pmid","pmcid","doi"] as const).some(k => ids[k] && ids[k] === reported[k])) return;
  if (basis === "pubmed-abstract" || basis === "pubmed-record") {
    if (!pmid || sourceUrl !== `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`) return;
  } else if (basis === "pmc-abstract" || basis === "pmc-text") {
    if (!pmcid || sourceUrl !== `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/`) return;
  } else if (basis === "europepmc-abstract") {
    if (!(pmid && sourceUrl === `https://europepmc.org/article/MED/${pmid}`) &&
        !(pmcid && sourceUrl === `https://europepmc.org/article/PMC/${pmcid}`)) return;
  } else if (basis === "publisher-abstract") {
    if (!doi || !pmid) return;
    const url = new URL(sourceUrl);
    const doiPage = (url.hostname === "link.springer.com" && url.pathname === "/article/" + doi)
      || (url.hostname === "www.nejm.org" && url.pathname.toLowerCase() === "/doi/abs/" + doi);
    if (!doiPage || url.search || url.hash) return;
  } else if (basis === "publisher-text") {
    // This appraisal has a PII in its URL rather than a DOI.
    if (!pmid || doi !== "10.1016/j.jphys.2026.01.007" || sourceUrl !== "https://www.sciencedirect.com/science/article/pii/S1836955326000093") return;
  } else return;
  return { ...(pmid && {pmid}), ...(pmcid && {pmcid}), ...(doi && {doi}), ...(trace && {trace}), basis, sourceUrl, sourceVerifiedAt };
}

export const evidenceLabels: Record<SummaryEvidence["basis"],string> = {
  "pubmed-record": "PubMed 來函紀錄",
  "pubmed-abstract": "PubMed 摘要", "pmc-abstract": "PMC 原文摘要", "pmc-text": "PMC 全文", "europepmc-abstract": "Europe PMC 摘要",
  "publisher-abstract": "原刊摘要", "publisher-text": "原刊評析",
};
