import test from "node:test";
import assert from "node:assert/strict";
import links from "../../data/catalog-links.json" with { type: "json" };
import letters from "../../data/correspondence.json" with { type: "json" };
import { evidenceLabels, articleUrl, correspondenceGuide, displayTitle, reviewedLink, summaryEvidence } from "../../src/catalogVerification.ts";
import { createBibliographyIndex, enrichItems, selectBibliography } from "../../src/enrich.ts";
import { paperKey, canonicalPaperId, uniquePapers } from "../../src/identity.ts";
import { emptyLibrary, parseLibraryBackup, refreshLibrarySnapshots, serializeLibraryBackup, snapshotItem, updateLibraryEntry } from "../../src/libraryStorage.ts";
import { toBibTeX, toRIS, toVancouver } from "../../src/citation.ts";
import { studyTypeOf } from "../../src/studyType.ts";
import { haystackOf } from "../../src/search.ts";
import { resolveCandidates } from "../../scripts/bibliography-source.ts";
import type { BibliographyEntry, Item, SummaryEvidence } from "../../src/types.ts";

const stamp = "2026-12-31T00:00:00.000Z";
const makeItem = ({ title, url }: { title: string; url: string }): Item =>
  ({ title, url, source: "", year: null, tldr: null, free: false, region: "", disease: "", themes: [], populations: [] });
const bmj = links.find(link => link.url.includes("/60/1/28?"))!;
const med = { id: bmj.pmid!, pmid: bmj.pmid!, doi: bmj.doi!, source: "MED", title: bmj.title, pubYear: "2026", firstPublicationDate: "2026-01-01" };

test("verified issue and PII matches are pinned to title, source and compatible identifiers", () => {
  assert.equal(new Set(links.map(link => link.url)).size, links.length);
  for (const link of links) {
    const item = makeItem(link);
    assert.deepEqual(reviewedLink(item), link);
    assert.equal(reviewedLink({ ...item, title: "Different study" }), null);
    assert.equal(reviewedLink({ ...item, doi: "10.1234/wrong" }), null);
    assert.equal(reviewedLink({ ...item, url: item.url + "#other" }), undefined);
    if (link.pmid) {
      const found = resolveCandidates(item, [{ id: link.pmid, source: "MED", pmid: link.pmid, doi: link.doi,
        title: link.publishedTitle || link.title, pubYear: "2026" }], stamp);
      assert.equal(found.record?.pmid, link.pmid);
      assert.equal(found.record?.matchMethod, "identifier");
    }
  }
});

test("rechecking a reviewed paper rejects a different DOI, PMID, year or source page", () => {
  const item = makeItem(bmj);
  const b = resolveCandidates(item, [med], stamp).record!;
  for (const change of [{ doi: "10.1136/wrong" }, { pmid: "9" }, { sourceUrl: "https://europepmc.org/article/MED/9" }]) {
    assert.equal(selectBibliography(item, [{ ...b, ...change }]), undefined);
  }
  assert.equal(selectBibliography({ ...item, year: 2014 }, [b]), undefined);
  const [paper] = enrichItems([item], {}, {}, createBibliographyIndex([b]));
  assert.equal(paper.firstPublicationDate, bmj.onlineDate);
  assert.equal(paper.year, 2026);
  assert.equal(articleUrl(paper), "https://doi.org/" + bmj.doi);
});

test("issue page and DOI aliases collapse once, preserving older starred and read entries", () => {
  const pair = links.filter(x => x.pmid === "41708276");
  assert.equal(pair.length, 2);
  const items = pair.map(makeItem);
  const b = resolveCandidates(items[0], [{ ...med, id: pair[0].pmid!, pmid: pair[0].pmid!, doi: pair[0].doi,
    title: pair[0].publishedTitle || pair[0].title }], stamp).record!;
  const before = uniquePapers(items);
  assert.equal(before.length, 2);
  let library = emptyLibrary();
  for (const [ix, item] of before.entries()) {
    library = updateLibraryEntry(library, canonicalPaperId(item), [], item, ix ? "read" : "toggle-star", ix + 1);
  }
  const catalog = uniquePapers(enrichItems(items, {}, {}, [b]));
  assert.equal(catalog.length, 1);
  for (const x of items) assert.ok(catalog[0].identityAliases?.includes(paperKey(x)));
  assert.equal(displayTitle(catalog[0]), b.title);
  const saved = refreshLibrarySnapshots(library, catalog, 4);
  assert.equal(saved.entries.length, 1);
  assert.equal(saved.entries[0].readStatus, "read");
  assert.equal(saved.entries[0].starred, true);
  assert.equal(saved.entries[0].id, "doi:" + pair[0].doi);
});

test("web articles and AAOS guidelines retain original bylines and citations without borrowing research DOIs", () => {
  for (const link of links.filter(r => r.source)) {
    const item = makeItem(link);
    const b: BibliographyEntry = { title: link.publishedTitle || link.title, source: link.source as "BJSM Blog" | "AAOS",
      sourceUrl: link.url, authors: ["Publisher"], year: 2025, matchMethod: "publisher-url", verifiedAt: stamp };
    const [paper] = enrichItems([item], {}, {}, [b]);
    assert.equal(paper.bibliography, b);
    assert.equal(studyTypeOf(paper.title, b.source), link.source === "AAOS" ? "指引" : "期刊部落格");
    assert.equal(selectBibliography({ ...item, url: item.url + "?wrong" }, [b]), undefined);
    assert.equal(selectBibliography(item, [{ ...b, doi: "10.1000/related" }]), undefined);
    assert.ok(toVancouver(paper).includes(b.title) && toVancouver(paper).includes(item.url));
    assert.ok(toBibTeX(paper).startsWith(link.source === "AAOS" ? "@techreport" : "@misc"));
    assert.ok(toRIS(paper).startsWith(link.source === "AAOS" ? "TY  - RPRT" : "TY  - ELEC"));
    assert.ok(!toRIS(paper).includes("DO  - "));
    assert.ok(haystackOf(paper).includes(b.title.toLowerCase()));
    assert.equal(snapshotItem(paper).bibliography?.title, b.title);
    assert.throws(() => snapshotItem({ ...paper, bibliography: { ...b, doi: "10.1000/wrong" } }));
  }
});

test("a source-grounded overlay is suppressed when the source URL or paper identity changes", () => {
  const paper = { ...makeItem(bmj), pmid: med.pmid, doi: med.doi };
  const evidence: SummaryEvidence = { pmid: med.pmid, doi: med.doi, basis: "pubmed-abstract",
    sourceUrl: "https://pubmed.ncbi.nlm.nih.gov/" + med.pmid + "/", sourceVerifiedAt: stamp };
  const key = paperKey(paper);
  const apply = (e: SummaryEvidence) => enrichItems([paper], { [key]: "閱讀摘要" }, {}, [], [paper], {
    [key]: { ...e, generatedAt: stamp, model: "test" } })[0];
  assert.equal(apply(evidence).tldrSource, "ai-source");
  for (const change of [{ pmid: "5" }, { doi: "10.1234/new" }, { sourceUrl: "https://pubmed.ncbi.nlm.nih.gov/5/" },
    { sourceVerifiedAt: "invalid" }]) assert.equal(apply({ ...evidence, ...change }).tldr, null);
  const paperWithSummary = apply(evidence);
  const merged = uniquePapers([paper, paperWithSummary])[0];
  assert.equal(merged.tldrSource, "ai-source");
  assert.deepEqual(merged.summaryEvidence, evidence);
  const saved = updateLibraryEntry(emptyLibrary(), key, [], merged, "read");
  assert.deepEqual(parseLibraryBackup(serializeLibraryBackup(saved)).entries[0].snapshot?.summaryEvidence, evidence);
  assert.throws(() => snapshotItem({ ...merged, pmid: "8" }));
});

test("publisher abstracts link only to the checked publication and do not become full text", () => {
  const paper = { ...makeItem(bmj), url: "https://doi.org/10.1007/s00586-026-09835-y", pmid: "123" };
  const evidence: SummaryEvidence = { pmid: paper.pmid, doi: "10.1007/s00586-026-09835-y", basis: "publisher-abstract",
    sourceUrl: "https://link.springer.com/article/10.1007/s00586-026-09835-y", sourceVerifiedAt: stamp };
  assert.deepEqual(summaryEvidence(paper, evidence), evidence);
  assert.equal(summaryEvidence(paper, { ...evidence, basis: "publisher-text" }), undefined);
  for (const sourceUrl of [evidence.sourceUrl + "x", evidence.sourceUrl + "?other", evidence.sourceUrl.replace("springer.com", "springer.com.invalid")]) {
    assert.equal(summaryEvidence(paper, { ...evidence, sourceUrl }), undefined);
  }
});

test("PMC full text is a separate basis and needs the matching PMC page", () => {
  const paper = { ...makeItem(bmj), url: "https://doi.org/10.26603/001c.25754", pmid: "34386275", pmcid: "PMC8329326" };
  const evidence: SummaryEvidence = { pmid: paper.pmid, pmcid: paper.pmcid, doi: "10.26603/001c.25754", basis: "pmc-text",
    sourceUrl: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8329326/", sourceVerifiedAt: stamp };
  assert.deepEqual(summaryEvidence(paper, evidence), evidence);
  assert.notEqual(evidenceLabels["pmc-text"], evidenceLabels["pmc-abstract"]);
  for (const change of [{ pmcid: undefined }, { pmcid: "PMC1" }, { sourceUrl: "https://pubmed.ncbi.nlm.nih.gov/34386275/" }])
    assert.equal(summaryEvidence(paper, { ...evidence, ...change }), undefined);
});

test("correspondence guides are searchable, are not reading summaries and yield to later source-backed text", () => {
  for (const note of letters) {
    const x = { ...makeItem({ title: note.title, url: "https://doi.org/" + note.doi }), pmid: note.pmid };
    assert.equal(correspondenceGuide(x)?.text, note.text);
    assert.equal(x.tldr, null);
    assert.ok(haystackOf(x).includes(note.text.toLowerCase()));
    assert.equal(studyTypeOf(x.title), x.title.startsWith("Answer") ? "作者回覆" : "讀者來函");
    for (const change of [{ title: "wrong" }, { doi: "10.1000/wrong" }, { pmid: "9" }, { tldr: "有摘要" }]) {
      assert.equal(correspondenceGuide({ ...x, ...change }), undefined);
    }
  }
  assert.equal(studyTypeOf("Appraisal of clinical practice guideline: knee pain"), "指引評析");
});

test("supplemental PubMed DOIs and bylines preserve the original matching record", async () => {
  const { default: checks } = await import("../../data/citation-checks.json", { with: { type: "json" } });
  for (const c of checks) {
    const record: BibliographyEntry = { source: "Europe PMC", sourceUrl: "https://europepmc.org/article/MED/" + c.pmid, pmid: c.pmid,
      year: 2021, title: c.title, authors: c.originalAuthors ?? [], pmcid: c.pmcid, doi: c.authors ? c.doi : null,
      matchMethod: "identifier", verifiedAt: stamp };
    const item = { ...makeItem({ url: "https://pubmed.ncbi.nlm.nih.gov/" + c.pmid + "/", title: c.title }), pmid: c.pmid };
    const [paper] = enrichItems([item], {}, {}, [record]);
    assert.equal(paper.bibliography, record);
    assert.equal(paper.doi, c.doi);
    assert.equal(paper.volume, c.volume);
    assert.ok(toVancouver(paper).includes(c.doi));
    assert.equal(selectBibliography({ ...item, doi: "10.1000/wrong" }, [record]), undefined);
    if (c.authors) {
      assert.deepEqual(paper.authors, c.authors);
      const other = ["Smith J", "Smith J"];
      assert.deepEqual(enrichItems([item], {}, {}, [{ ...record, authors: other }])[0].authors, other);
    } else {
      assert.ok(!enrichItems([item], {}, {}, [{ ...record, pmcid: "PMC90" }])[0].doi);
    }
  }
});
