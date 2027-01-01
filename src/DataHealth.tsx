import { useEffect, useState } from "react";
import type { ReadinessData } from "./types";

export default function DataHealth() {
  const [data, setData] = useState<ReadinessData | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/data/readiness.json", { signal: controller.signal }).then(r => r.ok ? r.json() : null).then(value => {
      if (value?.version === 1 && value.counts) setData(value);
    }).catch(() => {});
    return () => controller.abort();
  }, []);
  if (!data) return null;
  const c = data.counts;
  return <details className="rounded-xl border border-line bg-surface p-4 text-sm dark:border-line-dark dark:bg-surface-dark">
    <summary className="min-h-11 cursor-pointer font-medium text-ink dark:text-ink-dark">資料更新與完整度 <span className="ml-2 text-xs font-normal text-muted dark:text-muted-dark">{(c.readingSummaries ?? c.summariesAvailable).toLocaleString()}／{c.total.toLocaleString()} 篇有中文閱讀摘要</span></summary>
    <div className="mt-2 space-y-3">
      <p>索引更新：{data.indexUpdated || data.sourceUpdated || "未提供"}；摘要產生：{data.summaryGeneratedAt?.slice(0, 10) || "尚未產生"}；完整度檢查：{data.generatedAt.slice(0, 10)}。</p>
      <dl className="grid gap-3 sm:grid-cols-3">
        <div><dt className="font-medium">摘要待補</dt><dd>{c.summaryBacklog} 篇（{c.summaryReady} 篇已有來源摘要，{c.summaryBlocked} 篇需先補來源或處理衝突）{c.correspondenceGuides > 0 && <p>其中 {c.correspondenceGuides} 篇已有書信導讀，未計入中文摘要。</p>}</dd></div>
        <div><dt className="font-medium">書目待查</dt><dd>{c.bibliographyUnresolved} 篇；缺作者 {c.missingAuthors} 篇，缺識別碼 {c.missingIdentifiers} 篇。</dd></div>
        <div><dt className="font-medium">全文來源</dt><dd>{c.fullTextVerified} 篇有來源列出的免費全文；{c.fullTextInferred} 篇僅上游標示，尚待核對。</dd></div>
      </dl>
      {c.summarySources != null && <>
        <p>另列 {c.publicationNotices} 篇出版通知與 {c.recordOnly} 篇僅有引文說明的歷史來函。{c.affectedPapers} 篇原文有相關出版提醒。</p>
        <p>本站 {c.summarySources} 筆中文紀錄附逐篇來源，其中 {c.retrospectiveSources} 筆為事後回溯。另有 {c.upstreamSummaries} 筆來自上游。優先複核 {c.reviewFindings} 筆。</p>
        <p>同名不同識別碼共 {c.conflictedTitleKeys} 組，已分別核對 {c.resolvedSameTitle} 篇，尚待確認 {c.pendingSameTitle} 篇。</p>
      </>}
      <p className="text-xs text-muted dark:text-muted-dark">來源欄位查核與摘要生成不等於全文品質評讀。缺漏資料會保留狀態，不補造作者、結果或臨床建議。</p>
    </div>
  </details>;
}
