import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateNotices } from '../../shared/publication-notices.mjs';
import { checkPublications } from '../../scripts/build-publication-notices.ts';
import { monthlySources } from '../../scripts/monthly-sources.ts';
import { buildFeed } from '../../scripts/build-feed.mjs';
import { validateBundle } from '../../scripts/monthly-bundle.mjs';
import { auditEvidence, pmcSource } from '../../scripts/audit-summaries.mjs';
import { europePmcRecord } from '../../scripts/bibliography-source.ts';
import { sourceForSummary } from '../../scripts/build-summaries.mjs';
import { buildOverlayHealth } from '../../scripts/overlay-health.ts';
import { paperKey } from '../../src/identity.ts';

const read = path => JSON.parse(readFileSync(new URL('../../' + path, import.meta.url),'utf8'));
const stamp = '2026-12-31T14:00:00.000Z';
const paper = {title:'What helps with knee pain?', year:2026, url:'https://doi.org/10.1000/abc', doi:'10.1000/abc', pmid:'555',
  source:'Journal', tldr:null, free:false, region:'膝',disease:'ACL', themes:[], populations:[]};
const record = europePmcRecord({id:'555',pmid:'555',source:'MED',title:paper.title,doi:paper.doi,pubYear:'2026',abstractText:'The evidence was uncertain.'},stamp);
const response = rows => '<PubmedArticleSet>' + rows.join('') + '</PubmedArticleSet>';
const pub = (pmid, doi, type, target, title=paper.title) => `<PubmedArticle><MedlineCitation>
  <PMID Version="1">${pmid}</PMID><Article><ArticleTitle>${title}</ArticleTitle></Article>
  ${type?`<CommentsCorrectionsList><CommentsCorrections RefType="${type}"><PMID Version="1">${target}</PMID></CommentsCorrections></CommentsCorrectionsList>`:''}
  </MedlineCitation><PubmedData><ArticleIdList><ArticleId IdType="doi">${doi}</ArticleId></ArticleIdList></PubmedData></PubmedArticle>`;
const first = pub('555',paper.doi,'ErratumIn','556');
const second = pub('556','10.1000/def','ErratumFor','555','Correction: Knee pain');
const linked = {kind:'correction', article:{pmid:'555',doi:paper.doi},notice:{pmid:'556',doi:'10.1000/def'}};
const snapshot = {version:1, checkedAt:stamp, checkedPmids:['555'],relations:[linked]};

test('XML refresh requires a complete response, matching title and DOI, and a reciprocal publication record',async()=>{
  const lookup = async ids => response(ids.map(id=>id==='555'?first:second));
  assert.deepEqual(await checkPublications([paper,paper],lookup,stamp),snapshot);
  const letter = pub('555', paper.doi).replace('</Article>', '<PublicationTypeList><PublicationType UI="D001">Letter</PublicationType></PublicationTypeList></Article>');
  assert.deepEqual((await checkPublications([paper],async()=>response([letter]),stamp)).forms,[{pmid:'555',doi:paper.doi,type:'letter'}]);
  for (const [forward,reverse,kind] of [['RetractionIn','RetractionOf','retraction'],['ExpressionOfConcernIn','ExpressionOfConcernFor','concern']]) {
    const result=await checkPublications([paper],async ids=>response(ids.map(k=>k==='555'?first.replace('ErratumIn',forward):second.replace('ErratumFor',reverse))),stamp);
    assert.equal(result.relations[0].kind,kind);
  }
  for (const bad of [response([]),response([first,first]),response([second]),response([first.replace('abc','abd')]),response([first.replace('knee','wrist')]),response([first.replace('556','')])])
    await assert.rejects(checkPublications([paper],async()=>bad,stamp));
  await assert.rejects(checkPublications([paper],async ids=>response(ids.map(id=>id==='555'?first:second.replace('ErratumFor','CommentOn'))),stamp),/needs confirmation/);
});

test('publisher only accepts bounded typed notice data and prevents silent loss of existing relations',()=>{
  for(const data of [{...snapshot,url:'https://example.com'}, {...snapshot,checkedAt:'bad'}, {...snapshot,checkedPmids:['555','555']},
    {...snapshot,checkedPmids:['999']},{...snapshot,relations:[linked,linked]},
    ...[{kind:'review'},{kind:['correction']},{notice:{pmid:'555'}},{notice:{pmid:'556',doi:'https://example.com'}},{article:{pmid:'555',html:'test'}}].map(p=>({...snapshot,relations:[{...linked,...p}]}))])
    assert.throws(()=>validateNotices(data));
  const base = 'a'.repeat(40), mode='sync', proposed=read('data/publication-notices.json'),newItems=read('public/data/new-items.json');
  const bundle = value => validateBundle({mode,base,files:{'data/publication-notices.json':JSON.stringify(value)}},{base,mode,newItems});
  assert.ok(bundle(proposed).some(([key])=>key==='public/feed.xml'));
  if(proposed.relations.length)assert.throws(()=>bundle({...proposed,relations:proposed.relations.slice(1)}));
  assert.throws(()=>bundle({...proposed,checkedPmids:[],relations:[]}));
});

test('a corrected paper in a new feed entry includes the link target and suppresses an unchecked upstream summary',()=>{
  const sample=read('public/data/new-items.json');
  sample.items=[{...paper,tldr:'未核對內容'}];sample.count=1;
  const xml=buildFeed(sample,snapshot);
  assert.match(xml,/【已有更正】/);
  assert.match(xml,/更正通知 PMID 556/);
  assert.doesNotMatch(xml,/未核對內容/);
});

test('source checks and gaps distinguish missing, excerpt, upstream, conflicted and rejected overlays',async()=>{
  const other={...paper,url:'https://doi.org/10.1000/two',doi:'10.1000/two',pmid:'557'};
  const rec2={...record,doi:other.doi,pmid:'557',sourceUrl:'https://europepmc.org/article/MED/557',
    abstract:{...record.abstract,sourceUrl:'https://europepmc.org/article/MED/557',excerptOnly:true}};
  const index={meta:{updated:'2026-12-01'},items:[paper,other,{...paper,title:'Upstream',pmid:'558',doi:'10.1000/q',url:'https://doi.org/10.1000/q',tldr:'上游'}]};
  const bib={records:[record,rec2],unresolved:[]};
  const report = (input,mode='sync')=>monthlySources(index,bib,input,'2026-12',mode,stamp,'failure');
  assert.equal(report(null).gaps.missing,null);
  const empty=report({summaries:{},generatedAt:null});
  assert.equal(empty.gaps.missing.length,2);
  assert.equal(empty.gaps.excerptsWithoutSummary.length,1);
  assert.equal(empty.checks.counts.upstreamSummaries,1);
  assert.equal(empty.checks.counts.summaryReady,1);
  assert.match(empty.markdown,/查詢失敗/);
  assert.equal(empty.paths.gaps,'2026-12-summary-gaps.json');
  assert.equal(report(null,'maintenance').paths.checks,'2026-12-maintenance-source-checks.json');
  const id='doi:'+paper.doi;
  const source=sourceForSummary(paper,bib.records,new Map([[paperKey(paper),[paper,other]]]),id);
  assert.equal(source.evidence.pmid,'555');
  assert.equal(sourceForSummary(other,bib.records).reason,'full-source-abstract-not-cached');
  const input={summaries:{[id]:'中文'},provenance:{[id]:source.evidence},generatedAt:stamp};
  const valid=report(input);
  assert.equal(valid.checks.counts.resolvedSameTitle,1);
  assert.equal(valid.checks.counts.pendingSameTitle,1);
  assert.equal(valid.gaps.missing.length,1);
  assert.deepEqual((await auditEvidence(valid.checks.papers,async()=>response([first]))).passed,[id]);
  assert.deepEqual((await auditEvidence(valid.checks.papers,async()=>response([]))).unresolved,[id]);
  assert.deepEqual((await auditEvidence(valid.checks.papers,async()=>response([first.replace('abc','abd')]))).mismatched,[id]);
  const invalid={...input,provenance:{[id]:{...source.evidence,pmid:'123'}}};
  assert.equal(report(invalid).gaps.rejected.length,1);
  const coverage=buildOverlayHealth(index.items,bib.records,{status:'ready',data:invalid},{status:'missing',data:null},index.meta.updated);
  assert.equal(coverage.summaryCount,0);
  assert.equal(coverage.tagCount,null);
});

test('PMC source lookup checks the full-text identifier and requires an actual abstract',()=>{
  const xml='<article><front><article-meta><article-id pub-id-type="pmc">123</article-id><article-id pub-id-type="doi">10.1000/Alpha</article-id><title-group><article-title>Knee pain</article-title></title-group><abstract><p>Findings.</p></abstract></article-meta></front></article>';
  assert.deepEqual(pmcSource(xml,'PMC123'),{pmcid:'PMC123',doi:'10.1000/alpha',title:'Knee pain'});
  assert.equal(pmcSource(xml,'PMC124'),undefined);
  assert.equal(pmcSource(xml.replaceAll('abstract','none'),'PMC123'),undefined);
});
