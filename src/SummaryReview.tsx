import { summaryFinding } from "./summaryFindings";
import type { Item } from "./types";

/** Keep the historical text intact. A separate note remains explicitly pending review. */
export default function SummaryReview({ item, detail = false }: { item: Item; detail?: boolean }) {
  const finding = summaryFinding(item);
  if (!finding) return null;
  return <div className="mt-2 space-y-2 text-sm leading-relaxed">
    <p><strong className="mr-2 text-caution dark:text-caution-dark">摘要待複核 · {finding.category}</strong>{finding.suggestion}</p>
    {detail && <>
      <p className="text-xs text-muted dark:text-muted-dark">AI 核對註記　{finding.reason}</p>
      <details className="rounded-lg border border-line px-3 dark:border-line-dark">
        <summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4">查看原摘要（待確認）</summary>
        <p className="pb-3">{finding.original}</p>
      </details>
    </>}
  </div>;
}
