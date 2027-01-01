// 引用格式化。
//
// 索引若提供作者欄位便納入引用；缺少時省略，不編造作者。使用者貼進病歷討論或投影片時，
// 標題／期刊／年份／PMID／DOI 已足夠回溯原文。

import type { Item } from "./types";
import { doiOf } from "./identity";
import { articleUrl, displayTitle } from "./catalogVerification";
import { publicationStatus } from "./publicationStatus";
import { publicationReference } from "../shared/publication-notices.mjs";
export { doiOf } from "./identity";

// source 有時是來源網域（jsams.org、journals.sagepub.com）而非期刊名。
// 把網域當期刊名寫進引用會誤導，寧可缺這個欄位。
function looksLikeDomain(text: string): boolean {
  return /^[\w.-]+\.[a-z]{2,}$/i.test(text.trim());
}

function journalOf(item: Item): string {
  const journal = (item.journal || "").trim();
  if (journal && !looksLikeDomain(journal)) return journal;
  const source = (item.source || "").trim();
  return source && !looksLikeDomain(source) ? source : "";
}

function publicationTitle(item: Item) {
  return item.bibliography?.matchMethod === "publisher-url" ? item.bibliography.title : displayTitle(item);
}

// BibTeX 走 LaTeX，這些字元不跳脫會讓使用者的文件編譯失敗。
function escapeBibTeX(text: string): string {
  return text.replace(/([&%$#_{}])/g, "\\$1").replace(/~/g, "\\textasciitilde{}");
}

/** Vancouver 風格的一行引用（無作者欄位時省略作者段）。 */
export function toVancouver(item: Item): string {
  const title = publicationTitle(item).trim().replace(/\.$/, "");
  const journal = journalOf(item);
  const doi = doiOf(item);
  const authors = (item.authors ?? []).filter(Boolean);
  const parts = [...(authors.length ? [`${authors.join(", ")}.`] : []), `${title}.`];
  if (journal) parts.push(`${journal}.`);
  const online = item.bibliography?.matchMethod === "publisher-url";
  const publication = [online ? item.firstPublicationDate || item.year : item.year || "", item.volume ? `;${item.volume}` : "", item.issue ? `(${item.issue})` : "", item.pages ? `:${item.pages}` : ""].join("");
  if (publication) parts.push(`${publication}.`);
  if (item.pmid) parts.push(`PMID: ${item.pmid}.`);
  if (item.pmcid) parts.push(`PMCID: ${item.pmcid}.`);
  if (doi) parts.push(`doi:${doi}`);
  if (online) parts.push(item.url);
  const note = publicationReference(publicationStatus(item));
  if (note) parts.push(`[${note}]`);
  return parts.join(" ");
}

/** BibTeX 條目。key 用 PMID，沒有 PMID 才退回標題衍生的 slug。 */
export function toBibTeX(item: Item): string {
  const format = item.bibliography?.source === "BJSM Blog" ? "misc" : item.bibliography?.source === "AAOS" ? "techreport" : "article";
  const key =
    item.pmid ??
    publicationTitle(item)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 24) ??
    "review";
  const doi = doiOf(item);
  const fields: [string, string | number][] = [
    ["title", `{${escapeBibTeX(publicationTitle(item).trim())}}`],
  ];
  const journal = journalOf(item);
  if (item.authors?.length) {
    const names = item.authors.map(escapeBibTeX).join(" and ");
    fields.push(["author", format === "techreport" ? `{{${names}}}` : `{${names}}`]);
  }
  if (format === "techreport") fields.push(["institution", "{American Academy of Orthopaedic Surgeons}"]);
  else if (journal) fields.push([format === "misc" ? "howpublished" : "journal", `{${escapeBibTeX(journal)}}`]);
  if (item.year) fields.push(["year", item.year]);
  if (item.volume) fields.push(["volume", `{${escapeBibTeX(item.volume)}}`]);
  if (item.issue) fields.push(["number", `{${escapeBibTeX(item.issue)}}`]);
  if (item.pages) fields.push(["pages", `{${escapeBibTeX(item.pages)}}`]);
  if (doi) fields.push(["doi", `{${escapeBibTeX(doi)}}`]);
  if (item.pmid) fields.push(["pmid", `{${item.pmid}}`]);
  if (item.pmcid) fields.push(["pmcid", `{${item.pmcid}}`]);
  fields.push(["url", `{${escapeBibTeX(item.freeUrl || articleUrl(item))}}`]);
  const note = publicationReference(publicationStatus(item));
  if (note) fields.push(["note", `{${escapeBibTeX(note)}}`]);
  const body = fields.map(([k, v]) => `  ${k} = ${v},`).join("\n");
  return `@${format}{${item.pmid ? "pmid" : "review"}${key},\n${body}\n}`;
}

/**
 * 複製到剪貼簿。navigator.clipboard 需要安全來源，
 * 在 http 的區網預覽下會失敗，因此保留 execCommand 後路。
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 落到後路 */
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

/** RIS records use one physical line per field; imported text cannot inject extra tags. */
export function toRIS(item: Item): string {
  const line = (value: string | number) => String(value).replace(/[\r\n\u0000-\u001f\u007f]+/g, " ").trim();
  const type = item.bibliography?.source === "BJSM Blog" ? "ELEC" : item.bibliography?.source === "AAOS" ? "RPRT" : "JOUR";
  const fields: [string, string | number][] = [["TY", type], ["TI", publicationTitle(item)]];
  for (const author of item.authors ?? []) if (author.trim()) fields.push(["AU", author]);
  const journal = journalOf(item);
  if (journal) fields.push([type === "JOUR" ? "JO" : "T2", journal]);
  if (item.year) fields.push(["PY", item.year]);
  if (item.volume) fields.push(["VL", item.volume]);
  if (item.issue) fields.push(["IS", item.issue]);
  if (item.pages) {
    const range = item.pages.match(/^(.+?)\s*[-–—]\s*(.+)$/);
    fields.push(["SP", range ? range[1] : item.pages]);
    if (range) fields.push(["EP", range[2]]);
  }
  const doi = doiOf(item);
  if (doi) fields.push(["DO", doi]);
  if (item.pmid) fields.push(["AN", `PMID:${item.pmid}`]);
  if (item.pmcid) fields.push(["AN", item.pmcid]);
  fields.push(["UR", item.freeUrl || articleUrl(item)]);
  const note = publicationReference(publicationStatus(item));
  if (note) fields.push(["N1", note]);
  return [...fields.map(([key, value]) => `${key}  - ${line(value)}`), "ER  -"].join("\r\n");
}

export function toRISBatch(items: Item[]): string {
  return items.map(toRIS).join("\r\n\r\n") + (items.length ? "\r\n" : "");
}

/** Stable, collision-free keys within each exported collection, including non-Latin titles. */
export function toBibTeXBatch(items: Item[]): string {
  const keys = new Set<string>();
  return items.map((item, index) => {
    const original = toBibTeX(item);
    const base = original.match(/^@\w+\{([^,]*),/)?.[1]?.replace(/[^a-zA-Z0-9:_-]/g, "") || `review${index + 1}`;
    let key = base;
    let suffix = 2;
    while (keys.has(key)) key = `${base}_${suffix++}`;
    keys.add(key);
    return original.replace(/^(@\w+\{)[^,]*,/, (_, prefix) => `${prefix}${key},`);
  }).join("\n\n");
}
