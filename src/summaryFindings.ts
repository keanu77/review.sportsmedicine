import findings from "../data/summary-findings.json";
import { identifiersOf } from "./identity";
import type { Item } from "./types";

export interface SummaryNote {
  pmid?: string; doi?: string; url?: string;
  original: string; category: string; reason: string; suggestion: string; checkNumbers?: boolean;
}

/** A review note must never follow a newly edited summary or a different paper. */
export function createSummaryFinding(notes: readonly SummaryNote[]) {
  const byPmid = new Map(notes.flatMap(note => note.pmid ? [[note.pmid, note] as const] : []));
  const byDoi = new Map(notes.flatMap(note => note.doi ? [[note.doi, note] as const] : []));
  // Publisher pages without any identifier can only be matched by their exact address.
  const byUrl = new Map(notes.flatMap(note => !note.pmid && !note.doi && note.url ? [[note.url, note] as const] : []));
  return (item: Item): SummaryNote | undefined => {
    if (!item.tldr) return;
    const { pmid, doi, pmcid } = identifiersOf(item);
    const note = (pmid && byPmid.get(pmid)) || (doi && byDoi.get(doi)) || (!pmid && !doi && !pmcid && byUrl.get(item.url)) || undefined;
    if (!note || note.original !== item.tldr) return;
    if ((note.pmid && note.pmid !== pmid) || (note.doi && note.doi !== doi)) return;
    return note;
  };
}

export const summaryFinding = createSummaryFinding(findings);
