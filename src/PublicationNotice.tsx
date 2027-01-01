import { correctionDetail, noticeNames, publicationMessage } from "../shared/publication-notices.mjs";
import { publicationStatus } from "./publicationStatus";
import { slugForId } from "./paperRoutes";
import type { Item } from "./types";

/** Use the current snapshot even for a paper saved before the notice was issued. */
export default function PublicationNotice({ item, detail = false }: { item: Item; detail?: boolean }) {
  const status = publicationStatus(item);
  if (!status) return null;
  const tone = status.kind === "correction"
    ? "border-caution-edge bg-caution-panel text-caution dark:border-caution-edgedark dark:bg-caution-paneldark dark:text-caution-dark"
    : "border-alert-edge bg-alert-panel text-alert dark:border-alert-edgedark dark:bg-alert-paneldark dark:text-alert-dark";
  return <aside aria-label="出版提醒" className={`my-2 space-y-1 rounded-r-lg border-l-4 px-3 py-2 text-sm leading-relaxed ${tone}`}>
    <p><strong className="mr-2">{status.label}</strong>{publicationMessage(status)}</p>
    {detail && status.pairs.map(({ role, kind, target, local }) => {
      const label = role === "article" ? noticeNames[kind] : "原研究";
      const id = target.doi ? "doi:" + target.doi : "pmid:" + target.pmid;
      return <p key={target.pmid} className="flex flex-wrap gap-x-4">
        <a className="inline-flex min-h-11 items-center underline underline-offset-4" href={`https://pubmed.ncbi.nlm.nih.gov/${target.pmid}/`} target="_blank" rel="noopener noreferrer">{label} · PMID {target.pmid}</a>
        {local && <a className="inline-flex min-h-11 items-center underline underline-offset-4" href={`/papers/${slugForId(id)}/`}>站內查看{label}</a>}
      </p>;
    })}
    {detail && status.pairs.map(correctionDetail).map(source => source &&
      <a key={source.url} className="inline-flex min-h-11 items-center underline underline-offset-4" href={source.url} target="_blank" rel="noopener noreferrer">原刊更正內容</a>)}
    {detail && status.verifiedAt && <p className="text-xs">PubMed {status.pairs.length ? "雙向核對於" : "出版類型核對於"} {status.verifiedAt.slice(0, 10)}</p>}
  </aside>;
}
