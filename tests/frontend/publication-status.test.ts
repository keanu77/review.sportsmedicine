import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { correctionDetail, noticeFromTitle, publicationIndex, publicationMessage, validateNotices } from "../../shared/publication-notices.mjs";
import { noticeSnapshot, publicationForm, publicationStatus } from "../../src/publicationStatus.ts";
import { toBibTeX, toRIS, toVancouver } from "../../src/citation.ts";
import { haystackOf } from "../../src/search.ts";
import { studyTypeOf } from "../../src/studyType.ts";
import { createSummaryFinding, summaryFinding } from "../../src/summaryFindings.ts";
import rawFindings from "../../data/summary-findings.json" with { type: "json" };
import revisions from "../../data/summary-revisions.json" with { type: "json" };
import summaries from "../../public/data/summaries.json" with { type: "json" };
import { enrichItems } from "../../src/enrich.ts";
import { overlayIds, paperKey } from "../../src/identity.ts";
import { snapshotItem } from "../../src/libraryStorage.ts";
import PublicationNotice from "../../src/PublicationNotice.tsx";
import type { Item, SummariesData } from "../../src/types.ts";
import type { SummaryNote } from "../../src/summaryFindings.ts";

const findings = rawFindings as SummaryNote[];
const note = { category: "測試", reason: "原因" };
// Fixtures keep the matching rules covered after every real note has been resolved.
const exampleNotes: SummaryNote[] = [
  { ...note, pmid: "500", doi: "10.1000/both", original: "原句一", suggestion: "建議一" },
  { ...note, doi: "10.1000/only", original: "原句二", suggestion: "建議二" },
  { ...note, url: "https://example.org/guideline.pdf", original: "原句三", suggestion: "建議三" }];
const exampleFinding = createSummaryFinding(exampleNotes);

const paper: Item = { title: "An ACL systematic review", url: "https://example.org/test", year: 2026, source: "Test", tldr: null,
  free: false, region: "膝", disease: "ACL", themes: [], populations: [] };
const stamp = "2026-12-31T13:00:00.000Z";
const relation = { kind: "correction", article: {pmid:"200", doi:"10.1000/article"}, notice: {pmid:"201", doi:"10.1000/change"} };
const fixture = {version:1, checkedAt:stamp, checkedPmids:["200","201"], relations:[relation]};

test("notice headings precede quoted study designs without labeling unrelated research", () => {
  for (const prefix of ["CORRECTION:", "Correction to", "Corrigendum to", "ERRATUM:", "Publisher Correction:"])
    assert.equal(studyTypeOf(prefix + " A systematic review and meta-analysis"), "更正通知");
  for (const prefix of ["RETRACTION:", "Retraction of", "Notice of Retraction:"])
    assert.equal(studyTypeOf(prefix + " Guidelines: systematic review"), "撤稿通知");
  assert.equal(studyTypeOf("Editorial Expression of Concern: Systematic Review"), "關切聲明");
  for (const heading of ["Correction of knee alignment: systematic review", "Risk of retraction after rotator cuff repair", "Retraction of the scapula during exercise"])
    assert.equal(noticeFromTitle(heading), null);
});

test("status joins both ways by compatible identifier only and links the affected record", () => {
  const lookup = publicationIndex(validateNotices(fixture));
  const article = lookup({ ...paper, pmid:"200" })!;
  const notice = lookup({ ...paper, doi:"10.1000/CHANGE" })!;
  assert.equal(article.role,"article");
  assert.equal(notice.role,"notice");
  assert.equal(article.pairs[0].target.pmid, "201");
  assert.equal(notice.pairs[0].target.pmid, "200");
  assert.equal(notice.pairs[0].local, true);
  assert.equal(studyTypeOf(paper.title, undefined, notice), "更正通知");
  assert.equal(lookup({...paper, pmid:"201", doi:"10.1000/other"}),null);
  assert.equal(lookup({...paper, pmid:"202", doi:"10.1000/change"}),null);
  assert.equal(lookup({...paper, url:"https://pubmed.ncbi.nlm.nih.gov/201/"})?.label,"更正通知");
  const fallback = lookup({...paper, title:"Retraction: An ACL review"});
  assert.equal(fallback?.pairs.length,0);
  assert.match(publicationMessage(fallback), /待確認/);
});

test("publication reminders stay visible for saved research, citations and search without redirecting PMID queries", () => {
  const corrected = { ...paper, pmid:"41633803", doi:"10.1136/bjsports-2025-110239" };
  const notice = { ...paper, pmid:"41975640", doi:"10.1111/sms.70287" };
  const concern = { ...paper, pmid:"42242106" };
  assert.equal(publicationStatus(notice)?.label,"撤稿通知");
  for (const item of [corrected, notice, concern]) {
    const status = publicationStatus(item)!;
    for (const text of [toVancouver(item), toBibTeX(item), toRIS(item), haystackOf(item)]) assert.ok(text.includes(status.label));
    for (const {target} of status.pairs) {
      assert.ok(toVancouver(item).includes(target.pmid));
      assert.ok(!haystackOf(item).includes(target.pmid));
    }
    assert.match(toRIS(item), /N1  - /);
    assert.match(toBibTeX(item), /note = /);
  }
  const panel = (item: Item) => renderToStaticMarkup(createElement(PublicationNotice, {item,detail:true}));
  assert.match(panel(notice), /請勿/);
  assert.doesNotMatch(panel(notice),/站內查看原研究/);
  assert.match(panel(concern), /關切聲明/);
  for (const pmid of ["42303293","42580855"]) assert.ok(panel(corrected).includes(pmid));
});

test("same title can use two independent overlays, while a stale identifier never falls back to that title", () => {
  const entries = ["a","b"].map((letter,i) => ({ ...paper, doi:"10.1000/"+letter, pmid:String(310+i) }));
  const summaries: Record<string,string> = { [paperKey(paper)]: "不應共用", "doi:10.1000/a":"甲", "pmid:311":"乙" };
  const provenance: SummariesData["provenance"] = {};
  for (const [i,item] of entries.entries()) provenance[overlayIds(item)[i]] = {
    doi:item.doi, pmid:item.pmid, basis:"pubmed-abstract", sourceUrl:"https://pubmed.ncbi.nlm.nih.gov/"+item.pmid+"/",
    sourceVerifiedAt:stamp, trace:"retrospective"
  };
  const actual = enrichItems([...entries,paper],summaries,{safe:{label:"青少年",axis:"populations",keys:["pmid:311"]}},[],entries,provenance);
  assert.deepEqual(actual.map(p=>p.tldr),["甲","乙",null]);
  assert.deepEqual(actual.map(p=>p.populations),[[],["青少年"],[]]);
  const refresh = (item:Item) => enrichItems([item],summaries,{},[],[item],provenance)[0];
  assert.equal(refresh({...entries[0],pmid:"312"}).tldr,null);
  assert.equal(refresh({...entries[1],doi:"10.1000/changed"}).tldr,null);
  assert.equal(refresh({...entries[0],title:"A revised heading"}).tldr,"甲");
  assert.equal(refresh({...entries[0],pmid:"311"}).tldr,null);
  assert.equal(snapshotItem(actual[0]).summaryEvidence?.trace,"retrospective");
  assert.throws(()=>snapshotItem({...actual[0],pmid:"333"}));
  assert.throws(()=>snapshotItem({...actual[0],summaryEvidence:{...actual[0].summaryEvidence,sourceUrl:"https://other.org/310/"}}));
});

test("PMC-only provenance and later edits preserve source boundaries", () => {
  const item = {...paper,pmcid:"PMC321",doi:"10.1000/abc"};
  const evidence = {doi:item.doi, pmcid:item.pmcid, basis:"pmc-abstract" as const, trace:"retrospective" as const,
    sourceUrl:"https://pmc.ncbi.nlm.nih.gov/articles/PMC321/",sourceVerifiedAt:stamp};
  assert.deepEqual(snapshotItem({...item,summaryEvidence:evidence}).summaryEvidence,evidence);
  assert.throws(()=>snapshotItem({...item,summaryEvidence:{...evidence,pmcid:"PMC111"}}));
  const row = exampleNotes[0];
  const marked = { ...paper, pmid:row.pmid, doi:row.doi, tldr:row.original };
  assert.equal(exampleFinding(marked)?.suggestion,row.suggestion);
  assert.equal(exampleFinding({...marked,tldr:"已更新版本"}),undefined);
  assert.equal(exampleFinding({...marked,doi:"10.1000/changed"}),undefined);
});

test("review notes bind to DOI-only and publisher-page records without crossing papers", () => {
  const [, byDoi, byUrl] = exampleNotes;
  const doiItem = { ...paper, pmid: undefined, doi: byDoi.doi, tldr: byDoi.original };
  assert.equal(exampleFinding(doiItem)?.suggestion, byDoi.suggestion);
  assert.equal(exampleFinding({ ...doiItem, pmid: "999" })?.suggestion, byDoi.suggestion);
  const urlItem = { ...paper, pmid: undefined, doi: undefined, url: byUrl.url!, tldr: byUrl.original };
  assert.equal(exampleFinding(urlItem)?.suggestion, byUrl.suggestion);
  assert.equal(exampleFinding({ ...urlItem, url: "https://example.org/other" }), undefined);
  assert.equal(exampleFinding({ ...urlItem, doi: "10.1000/other" }), undefined);
});

test("published notes use the same matching rules", () => {
  for (const n of findings)
    assert.equal(summaryFinding({ ...paper, pmid: n.pmid, doi: n.doi, url: n.url ?? paper.url, tldr: n.original })?.suggestion, n.suggestion);
});

test("accepted wording replaced the original sentence and keeps an honest source record", () => {
  const texts: Record<string, string> = summaries.summaries;
  const sources: NonNullable<SummariesData["provenance"]> = summaries.provenance as never;
  assert.equal(new Set(revisions.map(r => r.key)).size, revisions.length);
  const open = new Set(findings.map(n => n.pmid || n.doi || n.url));
  for (const r of revisions) {
    assert.ok(!open.has(r.pmid || r.doi), r.key + " is still listed for review");
    assert.notEqual(r.accepted, r.original);
    assert.doesNotMatch(r.accepted, /—|保證|根治|一定有效/);
    assert.ok(r.category && r.reason && Number.isFinite(Date.parse(r.acceptedAt)), r.key);
    // A later edit may improve the text, but the rejected sentence must never return.
    assert.ok(texts[r.key]?.trim(), r.key);
    assert.notEqual(texts[r.key], r.original, r.key);
    const source = sources[r.key];
    assert.ok(source?.sourceEdit?.reason.includes("not clinical review"), r.key);
    assert.equal(source.trace, undefined, r.key);
  }
});

test("review notes are unique, bounded and keep the original wording for comparison", () => {
  const keys = findings.map(n => n.pmid || n.doi || n.url);
  assert.ok(keys.every(Boolean));
  assert.equal(new Set(keys).size, keys.length);
  for (const n of findings) {
    assert.notEqual(n.suggestion, n.original);
    assert.ok(n.suggestion.length <= 95 && n.reason && n.category, String(n.pmid || n.doi));
    assert.doesNotMatch(n.suggestion + n.reason, /—|保證|根治|一定有效/);
  }
});

test("correction scope is shown only for the matching notice and article pair", () => {
  const relation = noticeSnapshot.relations.find(r => r.notice.pmid === "42421824")!;
  const pair = { kind: relation.kind, role: "article" as const, here: relation.article, target: relation.notice };
  assert.match(correctionDetail(pair)!.text, /出版品/);
  assert.equal(correctionDetail({ ...pair, here: { pmid: "1", doi: null } }), undefined);
  assert.equal(correctionDetail({ ...pair, target: { ...relation.notice, doi: "10.1000/other" } }), undefined);
});

test("PubMed letter and editorial forms are kept distinct from the papers they discuss", () => {
  assert.equal(publicationForm({...paper,pmid:"34972484",doi:"10.2519/jospt.2022.0201"}),"讀者來函");
  assert.equal(publicationForm({...paper,pmid:"34972484",doi:"10.1000/mismatch"}),undefined);
  assert.equal(publicationForm({...paper,pmid:"40820113",title:"Answer to the letter to the editor"}),"作者回覆");
  assert.equal(publicationForm({...paper,pmid:"41554578"}),"社論");
  const indexed = publicationIndex(validateNotices({...fixture,relations:[],forms:[{pmid:"200",type:"retracted"}]}));
  assert.equal(indexed({...paper,pmid:"200"})?.label,"已撤稿");
});
