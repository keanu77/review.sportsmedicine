import { compatibleIdentifiers, identifiersOf, normalizedTitle, overlayIds, paperAliases, paperKey } from "./identity";
import type { BibliographyEntry, Item, SummariesData, TagsData } from "./types";
import { checkedCitation, reviewedLink, summaryEvidence } from "./catalogVerification";
import { publicHttpsUrl, verifiedAbstract, verifiedFullText } from "./sourceMetadata";

export type BibliographyLookup = BibliographyEntry[] | ReadonlyMap<string, readonly BibliographyEntry[]>;

/** Build once per data update. Explicit snapshots avoid stale caches when builders replace array entries. */
export function createBibliographyIndex(records: readonly BibliographyEntry[]): ReadonlyMap<string, readonly BibliographyEntry[]> {
  const index = new Map<string, BibliographyEntry[]>();
  for (const record of records) {
    const title = normalizedTitle(record.title);
    const entries = index.get(title);
    if (entries) entries.push(record); else index.set(title, [record]);
  }
  return index;
}

/** Exact source identity plus matching title/year; never resolve a conflicting identifier by title. */
export function selectBibliography(item: Item, records: BibliographyLookup): BibliographyEntry | undefined {
  const ids = identifiersOf(item);
  const link = reviewedLink(item);
  if (link === null) return;
  const title = normalizedTitle(link?.publishedTitle ?? item.title);
  const possible = Array.isArray(records) ? records : records.get(title) ?? [];
  const candidates = possible.filter(record => {
    if (!title || title !== normalizedTitle(record.title)) return false;
    const candidate = identifiersOf({ ...record, url: "" });
    if (!compatibleIdentifiers(ids, candidate)) return false;
    const check = checkedCitation(record);
    if (check && ids.doi && ids.doi !== check.doi) return false;
    const sameId = (["doi", "pmid", "pmcid"] as const).some(key => ids[key] && ids[key] === candidate[key]);
    const compatibleYear = item.year != null && record.year != null && Math.abs(item.year - record.year) <= 1;
    if (link && item.year != null && !compatibleYear) return false;
    if (link?.source || record.matchMethod === "publisher-url") {
      return !!link?.source && record.source === link.source && record.matchMethod === "publisher-url" && item.url === record.sourceUrl
        && !candidate.doi && !candidate.pmid && !candidate.pmcid && !record.abstract && !record.fullText;
    }
    if (link?.doi) {
      if (link.doi !== candidate.doi) return false;
      if (link.pmid) return link.pmid === candidate.pmid && record.source === "Europe PMC"
        && record.sourceUrl === `https://europepmc.org/article/MED/${link.pmid}`;
      return record.source === "Crossref" && record.sourceUrl === `https://api.crossref.org/works/${link.doi}`;
    }
    return (sameId && (item.year == null || record.year == null || compatibleYear)) || compatibleYear;
  });
  const exact = candidates.filter(record => {
    const candidate = identifiersOf({ ...record, url: "" });
    return (["doi", "pmid", "pmcid"] as const).some(key => ids[key] && ids[key] === candidate[key]);
  });
  const matches = exact.length ? exact : candidates;
  return matches.length === 1 ? matches[0] : undefined;
}

/** Conflicting identifiers cannot share a legacy title-keyed overlay, even for co-publications. */
export function overlayConflicts(items: readonly Item[], bibliography: BibliographyLookup = []): Map<string, Item[]> {
  const groups = new Map<string, Item[]>();
  for (const raw of items) {
    const item = enrichItem(raw, {}, {}, bibliography);
    const key = paperKey(raw);
    const group = groups.get(key);
    if (group) group.push(item); else groups.set(key, [item]);
  }
  return new Map([...groups].filter(([, group]) => group.some((item, index) =>
    group.slice(index + 1).some(other => !compatibleIdentifiers(identifiersOf(item), identifiersOf(other))))));
}

/** An active identifier key needs a compatible source. A stale key never falls
 * through to the title, even after the other paper has left the rolling index. */
export function resolveSummary(item: Item, summaries: Record<string, string>, provenance: SummariesData["provenance"], blocked: ReadonlySet<string>) {
  const keys = overlayIds(item).filter(id => Object.prototype.hasOwnProperty.call(summaries, id));
  const legacy = paperKey(item);
  if (keys.length > 1 || (!keys.length && blocked.has(legacy))) return;
  const key = keys[0] ?? legacy;
  if (!Object.prototype.hasOwnProperty.call(summaries, key) || !summaries[key]?.trim()) return;
  const source = provenance?.[key];
  const evidence = source?.basis ? summaryEvidence(item, source) : undefined;
  if ((keys.length || source?.basis) && !evidence) return;
  return { key, text: summaries[key], evidence };
}

export function tagMatches(item: Item, keys: readonly string[], blocked: ReadonlySet<string>) {
  const legacy = paperKey(item);
  return overlayIds(item).some(id => keys.includes(id)) || (!blocked.has(legacy) && keys.includes(legacy));
}

/** Use the whole catalog as context even when rendering a small subset such as new items. */
export function enrichItems(items: readonly Item[], summaries: Record<string, string>, tags: TagsData["tags"], bibliography: BibliographyLookup = [], catalog: readonly Item[] = items, provenance?: SummariesData["provenance"]): Item[] {
  const blocked = new Set(overlayConflicts(catalog === items ? items : [...catalog, ...items], bibliography).keys());
  return items.map(item => enrichItem(item, summaries, tags, bibliography, blocked, provenance));
}

/** Single-record primitive. Lists must use enrichItems to check cross-record identity conflicts. */
export function enrichItem(item: Item, summaries: Record<string, string>, tags: TagsData["tags"], bibliography: BibliographyLookup = [], blocked: ReadonlySet<string> = new Set(), provenance?: SummariesData["provenance"]): Item {
  const record = selectBibliography(item, bibliography);
  const check = checkedCitation(record);
  let next: Item = record ? { ...item, doi: record.doi || check?.doi || item.doi, pmid: record.pmid || item.pmid,
    pmcid: record.pmcid || item.pmcid, authors: check?.authors ?? (record.authors.length ? record.authors : item.authors),
    journal: record.journal || item.journal, volume: record.volume || check?.volume || item.volume,
    issue: record.issue || check?.issue || item.issue, pages: record.pages || check?.pages || item.pages, year: record.year ?? item.year,
    firstPublicationDate: reviewedLink(item)?.onlineDate ?? record.firstPublicationDate ?? item.firstPublicationDate,
    bibliography: record, identityAliases: paperAliases(item) } : item;
  const fullText = verifiedFullText(record?.fullText, record);
  const abstract = verifiedAbstract(record?.abstract, record?.sourceUrl);
  next = { ...next, abstract,
    fullText: fullText ?? { status: item.free ? "inferred" : "unknown", url: item.free ? publicHttpsUrl(item.freeUrl) : undefined,
      sourceUrl: record?.fullText?.sourceUrl, verifiedAt: record?.fullText?.verifiedAt,
      license: record?.fullText?.license,
      reason: item.free ? "upstream-free-access-heuristic" : record?.fullText?.reason || "not-yet-source-checked" },
    ...(fullText ? { free: true, freeUrl: fullText.url } : {}) };
  const summary = resolveSummary(next, summaries, provenance, blocked);
  if (summary) {
    next = { ...next, tldr: summary.text, tldrSource: summary.evidence ? "ai-source" : "local-llm", summaryEvidence: summary.evidence };
  }
  for (const tag of Object.values(tags)) {
    const current = next[tag.axis] ?? [];
    const renamed = current.map(value => tag.absorbs?.includes(value) ? tag.label : value);
    const add = tagMatches(next, tag.keys, blocked) && !renamed.includes(tag.label);
    if (add || renamed.some((value, index) => value !== current[index])) {
      next = { ...next, [tag.axis]: [...new Set(add ? [...renamed, tag.label] : renamed)] };
    }
  }
  return next;
}
