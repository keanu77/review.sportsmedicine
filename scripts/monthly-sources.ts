import type { BibliographyData, ReadinessRecord, ReviewsData, SummariesData } from "../src/types.ts";
import { noticeSnapshot } from "../src/publicationStatus.ts";
import { buildReadiness } from "./build-readiness.ts";

type SummaryInput = Pick<SummariesData, "generatedAt" | "summaries" | "provenance" | "attempts">;
type Mode = "sync" | "maintenance";
const clean = (value: string) => value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/[<>&|\[\](){`}_*~!@#\\]/g,
  char => "&#" + char.charCodeAt(0) + ";");
function nextStep(p: ReadinessRecord) {
  if (p.reasons.includes("source-identity-mismatch")) return "比對來源連結及各識別碼，停用有衝突的紀錄。";
  if (p.reasons.includes("correspondence-guide-only") || p.summaryOrigin === "record-only")
    return "需取得可合法閱讀的來函或回覆全文，再核對作者的具體論點。";
  if (p.bibliography === "unresolved") return "核對篇名、出版年與識別碼，先補齊書目。";
  if (p.publication) return "先回溯出版通知與原文，判定是否適合整理摘要。";
  if (p.sameTitle === "pending") return "依 DOI、PMID 或 PMCID 逐篇比對，停用共用標題。";
  if (p.summary === "pending") return "可依完整來源摘要草擬中文摘要並複核。";
  if (p.abstractExtent === "excerpt") return "取得完整來源摘要，勿依公開節錄生成。";
  return "向原刊核對完整摘要或取得授權全文。";
}
const task = (p: ReadinessRecord) => ({
  key: p.key, title: p.title, ...p.identifiers, bibliography: p.bibliography, summary: p.summary,
  sourceUrl: p.sourceUrl, abstractExtent: p.abstractExtent, reasons: p.reasons, nextStep: nextStep(p),
});
const label = (p: ReadinessRecord) => p.identifiers.pmid ? '[PMID ' + p.identifiers.pmid + '](https://pubmed.ncbi.nlm.nih.gov/' + p.identifiers.pmid + '/)' : clean(p.key);
export function monthlySources(index: ReviewsData, bibliography: BibliographyData, input: SummaryInput | null,
  month: string, mode: Mode, generatedAt: string, result?: string) {
  const prefix = month + (mode === "maintenance" ? "-maintenance" : "");
  const paths = { gaps: prefix + "-summary-gaps.json", checks: prefix + "-source-checks.json" };
  const fresh = result === "success" && mode === "sync";
  const check = fresh ? "本次已重查 PubMed" : result === "failure" ? "本次查詢失敗，保留前次快照" : "使用已保存的 PubMed 快照";
  const common = { version: 1, indexUpdated: index.meta.updated, generatedAt, mode, month, publicationCheck: check,
    publicationCheckedAt: noticeSnapshot.checkedAt, summaryOverlayReadable: !!input };
  if (!input) {
    return { paths, gaps: { ...common, missing: null }, checks: { ...common, papers: null },
      markdown: "## 摘要缺件及來源核對\n\n摘要檔缺少或無法解析，本次缺件數與來源涵蓋率無法判定。請先修復摘要檔。\n" };
  }
  const { papers, counts: c } = buildReadiness(index, bibliography, { ...input, count: Object.keys(input.summaries).length, model: "" }, generatedAt);
  const pending = papers.filter(p => p.summary !== "available");
  const recordOnly = papers.filter(p => p.summaryOrigin === "record-only");
  const rejected = papers.filter(p => p.reasons.includes("source-identity-mismatch"));
  const flagged = papers.filter(p => p.summaryReview);
  const unresolved = papers.filter(p => p.bibliography === "unresolved");
  const checkedIds = new Set(papers.flatMap(p => p.publicationChecked && p.identifiers.pmid ? [p.identifiers.pmid] : []));
  const relations = noticeSnapshot.relations.filter(r => checkedIds.has(r.article.pmid) || checkedIds.has(r.notice.pmid));
  const gaps = { ...common, missing: pending.map(task), recordOnly: recordOnly.map(task), rejected: rejected.map(task),
    unresolvedBibliography: unresolved.map(task), sameTitlePending: papers.filter(p => p.sameTitle === "pending").map(task),
    excerptsWithoutSummary: pending.filter(p => p.abstractExtent === "excerpt").map(task),
    priorityReview: flagged.map(p => ({ ...task(p), nextStep: "對照來源複核原句與註記。", review: p.summaryReview })) };
  const checks = { ...common, counts: c, relations, papers };
  const lines = [
    "## 摘要缺件及來源核對", "",
    "共 " + c.total + " 篇，書目已對應 " + c.bibliographyVerified + " 篇，待核對 " + c.bibliographyUnresolved + " 篇。",
    "中文欄位有內容 " + c.summariesAvailable + " 篇。其中一般閱讀摘要 " + c.readingSummaries + " 篇，出版通知 " + c.publicationNotices + " 篇，引文說明 " + c.recordOnly + " 篇。", "",
    "| 核對項目 | 本期結果 |", "| --- | --- |",
    "| 缺中文摘要 | " + c.summaryBacklog + " 篇，具完整來源可整理 " + c.summaryReady + " 篇，需先處理來源 " + c.summaryBlocked + " 篇 |",
    "| 其中僅有書信導讀 | " + c.correspondenceGuides + " 篇 |",
    "| 站內原始摘要欄位 | 完整 " + c.abstractFull + "，僅節錄 " + c.abstractExcerpt + "，引文說明 " + c.recordOnly + "，缺少 " + c.abstractMissing + " |",
    "| 逐篇來源 | " + c.summarySources + " 筆，其中回溯核對 " + c.retrospectiveSources + " 筆，另有上游中文 " + c.upstreamSummaries + " 筆 |",
    "| 同名文獻 | " + c.conflictedTitleKeys + " 組，已依識別碼分別對應 " + c.resolvedSameTitle + " 篇，待查 " + c.pendingSameTitle + " 篇 |",
    "| 來源不符停用 | " + rejected.length + " 篇 |",
    "| 優先複核 | " + flagged.length + " 篇，其中數值差異 " + flagged.filter(p => p.summaryReview?.checkNumbers).length + " 篇 |",
    "| 出版提醒 | " + check + "（" + noticeSnapshot.checkedAt.slice(0,10) + "），涵蓋 " + c.checkedPublications + " 篇，" + relations.length + " 組關係，站內 " + c.affectedPapers + " 篇原文受影響 |", "",
    "只比對文獻識別、來源欄位與出版關係。回溯紀錄無法證明早期生成時使用的原文。未逐篇完成臨床評讀，也未逐一測試授權全文下載。", "",
  ];
  for (const [heading, group] of [["缺中文摘要", pending], ["有中文紀錄但僅查到引文說明", recordOnly], ["已停用的來源", rejected]] as const) {
    lines.push("### " + heading + "（" + group.length + " 篇）", "");
    for (const p of group.slice(0, 25)) lines.push("* " + label(p) + "　" + clean(p.title.slice(0, 180)) + "　" + nextStep(p));
    if (group.length > 25) lines.push("本節列出前 25 篇，完整清單見缺件檔。");
    lines.push("");
  }
  const listed = (p: ReadinessRecord, parts: (string | undefined)[]) => "* " + label(p) + "　" + parts.filter(Boolean).join("　");
  const section = (heading: string, group: ReadinessRecord[], row: (p: ReadinessRecord) => string) => {
    lines.push("### " + heading + "（" + group.length + " 篇）", "", ...group.slice(0, 60).map(row));
    if (group.length > 60) lines.push("", "本節列出前 60 篇，完整清單見缺件檔與來源核對檔。");
    lines.push("");
  };
  section("出版提醒", papers.filter(p => p.publication), p => listed(p, [p.publication?.label,
    p.publication?.related.map(id => "[PMID " + id + "](https://pubmed.ncbi.nlm.nih.gov/" + id + "/)").join("、")]));
  section("摘要優先複核", flagged, p => listed(p, [p.summaryReview?.category, p.summaryReview?.reason]));
  lines.push("本次驗證附件保留完整清單與書目來源，檔名為 `" + paths.gaps + "`、`" + paths.checks + "`。", "");
  return { paths, gaps, checks, markdown: lines.join("\n") };
}
