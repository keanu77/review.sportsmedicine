/** Recover linked errata, retractions and expressions of concern from PubMed.
 * Only checked identifier pairs are published. Never save PubMed abstracts here. */
import { readFile, rename, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { XMLParser } from "fast-xml-parser";
import { createBibliographyIndex, enrichItems } from "../src/enrich.ts";
import { identifiersOf, normalizedTitle, uniquePapers } from "../src/identity.ts";
import { validateNotices, type NoticeKind, type NoticeSnapshot, type PublicationForm, type Relation } from "../shared/publication-notices.mjs";
import type { Item } from "../src/types.ts";

const kinds: [NoticeKind, string, string][] = [
  ["correction", "ErratumIn", "ErratumFor"],
  ["concern", "ExpressionOfConcernIn", "ExpressionOfConcernFor"],
  ["retraction", "RetractionIn", "RetractionOf"],
];
const relationTypes = new Set(kinds.flatMap(([,to,from]) => [to,from]));
const publicationTypes: [string, PublicationForm][] = [
  ["Retracted Publication", "retracted"], ["Retraction of Publication", "retraction"], ["Retraction Notice", "retraction"],
  ["Expression of Concern", "concern"], ["Published Erratum", "correction"], ["Letter", "letter"], ["Editorial", "editorial"],
];
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", parseTagValue: false,
  processEntities: false, stopNodes: ["*.ArticleTitle"] });
const list = <T>(value: T | T[] | undefined): T[] => value == null ? [] : Array.isArray(value) ? value : [value];
const text = (x: unknown) => String(typeof x === "object" && x ? (x as Record<string,unknown>)["#text"] ?? "" : x ?? "").trim();
export function pubmedLinks(xml: string) {
  const results = list(parser.parse(xml).PubmedArticleSet?.PubmedArticle);
  return results.map(({ MedlineCitation: record, PubmedData }) => {
    const pmid = text(record.PMID);
    const doi = text(list(PubmedData?.ArticleIdList?.ArticleId).find(x => x["@IdType"] === "doi")).toLowerCase() || null;
    const title = text(record.Article?.ArticleTitle);
    const types = list(record.Article?.PublicationTypeList?.PublicationType).map(text);
    const form = publicationTypes.find(([name]) => types.includes(name))?.[1];
    const links = list(record.CommentsCorrectionsList?.CommentsCorrections)
      .map(x => ({ type: text(x["@RefType"]), pmid: text(x.PMID) })).filter(x => relationTypes.has(x.type));
    if (!/^\d+$/.test(pmid) || links.some(x => !/^\d+$/.test(x.pmid))) throw new Error("Unresolved PubMed identifier");
    return { pmid, doi, title, links, form };
  });
}
type Source = ReturnType<typeof pubmedLinks>[number];
type Lookup = (pmids: string[]) => Promise<string>;

export async function checkPublications(items: Item[], lookup: Lookup, stamp = new Date().toISOString()): Promise<NoticeSnapshot> {
  const bound = items.filter(item => identifiersOf(item).pmid);
  const checkedPmids = [...new Set(bound.map(item => identifiersOf(item).pmid!))].sort();
  const records = new Map<string, Source>();
  async function load(ids: string[]) {
    for (let offset = 0; offset < ids.length; offset += 85) {
      const batch = ids.slice(offset, offset + 85);
      const rows = pubmedLinks(await lookup(batch));
      if (rows.length !== batch.length || new Set(rows.map(r => r.pmid)).size !== batch.length ||
        rows.some(x => !batch.includes(x.pmid))) throw new Error("Incomplete PubMed response");
      for (const row of rows) records.set(row.pmid,row);
    }
  }
  await load(checkedPmids);
  const other = new Set<string>();
  for (const item of bound) {
    const ids = identifiersOf(item), rec = records.get(ids.pmid!)!;
    if ((ids.doi && rec.doi && ids.doi !== rec.doi) || !rec.title || normalizedTitle(item.bibliography?.title ?? item.title) !== normalizedTitle(rec.title))
      throw new Error("PubMed identity mismatch " + ids.pmid);
    for (const link of rec.links) if (!records.has(link.pmid)) other.add(link.pmid);
  }
  await load([...other].sort());
  const relations = new Map<string,Relation>();
  const ref = ({pmid,doi}: Source) => ({pmid,doi});
  for (const id of checkedPmids) {
    const a = records.get(id)!;
    for (const link of a.links) {
      const b = records.get(link.pmid)!;
      const [kind,to,from] = kinds.find(([,to,from]) => link.type === to || link.type === from)!;
      if (!b.links.some(l => l.pmid === id && l.type === (link.type === to ? from : to)))
        throw new Error("PubMed relation needs confirmation " + id + "/" + link.pmid);
      const [article,notice] = link.type === to ? [ref(a),ref(b)] : [ref(b),ref(a)];
      relations.set(article.pmid + "/" + notice.pmid, {kind,article,notice});
    }
  }
  const forms = checkedPmids.flatMap(id => {
    const row = records.get(id)!;
    return row.form ? [{ ...ref(row), type: row.form }] : [];
  });
  return validateNotices({ version: 1, checkedAt: stamp, checkedPmids, relations: [...relations.values()], ...(forms.length ? { forms } : {}) });
}

let nextRequest = 0;
export async function downloadPubmed(ids: string[]) {
  const url = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi");
  url.search = new URLSearchParams({db:"pubmed", id:ids.join(","), retmode:"xml", tool:"sportsmedicine_review"}).toString();
  for (let attempt=0; attempt<3; attempt++) {
    await new Promise(resolve => setTimeout(resolve, Math.max(0, nextRequest-Date.now())));
    nextRequest = Date.now() + 500;
    try {
      const response = await fetch(url, {signal:AbortSignal.timeout(35000)});
      if (response.ok) return await response.text();
      if (response.status < 500 && response.status !== 429) break;
    } catch { /* Retain previous snapshot on a partial network failure. */ }
    nextRequest=Date.now()+2000*(attempt+1);
  }
  throw new Error("PubMed unavailable");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = "data/publication-notices.json";
  const read = async (name:string) => JSON.parse(await readFile(name,"utf8"));
  const items = uniquePapers(enrichItems((await read("public/data/reviews-index.json")).items, {}, {},
    createBibliographyIndex((await read("public/data/bibliography.json")).records)));
  const snapshot = await checkPublications(items, downloadPubmed);
  if (items.length && !snapshot.checkedPmids.length) throw new Error("Unexpected empty PubMed catalog");
  await writeFile(path+".tmp", JSON.stringify(snapshot,null,2)+"\n");
  await rename(path+".tmp",path);
  console.log("Checked PubMed records", snapshot.checkedPmids.length, "confirmed relationships", snapshot.relations.length);
}
