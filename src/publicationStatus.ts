import records from "../data/publication-notices.json";
import { indexedForm, publicationIndex, validateNotices } from "../shared/publication-notices.mjs";
import { identifiersOf } from "./identity";
import type { Item } from "./types";

export const noticeSnapshot = validateNotices(records);
const lookup = publicationIndex(noticeSnapshot);
const formOf = indexedForm(noticeSnapshot);
export function publicationForm(item: Item) {
  const type = formOf(identifiersOf(item));
  if (type === "editorial") return "社論";
  if (type === "letter") return /^\s*(?:answer|reply|response) to (?:the )?letter\b/i.test(item.title) ? "作者回覆" : "讀者來函";
}
export function publicationStatus(item: Item) {
  return lookup({ title: item.title, ...identifiersOf(item) });
}
