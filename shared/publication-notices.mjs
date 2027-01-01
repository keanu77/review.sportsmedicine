// Only fixed labels and public identifiers flow from this file into pages or Atom.
export const noticeNames = { retraction: '撤稿通知', concern: '關切聲明', correction: '更正通知' };
export const articleNames = { retraction: '已撤稿', concern: '已有關切聲明', correction: '已有更正' };

// Scope text read from each publisher notice. Both identifiers of the notice and the article must match.
const CORRECTION_SCOPES = [
  { notice: { pmid: '42333241', doi: '10.1177/23259671261460032' }, article: '41929994',
    text: '原刊更正肘關節脫臼後重返運動回顧的第三位作者姓名，正確寫法為 Nicholas R. Kiritsis。',
    url: 'https://journals.sagepub.com/doi/10.1177/23259671261460032' },
  { notice: { pmid: '41918154', doi: '10.1111/sms.70276' }, article: '41842699',
    text: '原刊更正足球員決策能力回顧中，表 1 與表 2 引用 Machado 等人研究的文獻編號。',
    url: 'https://onlinelibrary.wiley.com/doi/10.1111/sms.70276' },
  { notice: { pmid: '42421824', doi: '10.3389/fspor.2026.1903538' }, article: '42256050',
    text: '原刊將篇名與摘要中的「立場聲明」改為「出版品」，並說明由英國運動與運動醫學學院支持。',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13343320/' },
  { notice: { pmid: '43105051', doi: '10.1177/23259671261498911' }, article: '42110492',
    text: '原刊補上遺漏的第三位作者 Stijn Bogaerts，並更正前兩位作者的姓名順序。',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13812420/' },
  { notice: { pmid: '30681629', doi: '10.1097/md.0000000000014274' }, article: '30572425',
    text: '更正通知所列項目為通訊作者的電子郵件信箱。',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6358365/' },
  { notice: { pmid: '37606686', doi: '10.1001/jama.2022.14783' }, article: '35762992',
    text: '更正通知標題為插圖錯誤（Illustration Error），具體更正內容待確認。',
    url: 'https://pubmed.ncbi.nlm.nih.gov/37606686/' },
];
export function correctionDetail(pair) {
  if (pair.kind !== 'correction') return;
  const [notice, article] = pair.role === 'notice' ? [pair.here, pair.target] : [pair.target, pair.here];
  const scope = CORRECTION_SCOPES.find(row => row.notice.pmid === notice.pmid && row.notice.doi === notice.doi && row.article === article.pmid);
  return scope && { text: scope.text, url: scope.url };
}

export function publicationMessage(status) {
  if (!status) return '';
  if (!status.verifiedAt) return '依標題辨識，出版狀態待確認。引用前請查看原刊。';
  if (status.kind === 'retraction') return '原研究已撤稿，請勿以其結果作為臨床依據。';
  if (status.kind === 'concern') return '編輯部已發布關切聲明，尚未撤稿。解讀研究結果前請先查閱聲明。';
  const detail = status.pairs.length === 1 && correctionDetail(status.pairs[0]);
  if (detail) return detail.text;
  if (status.pairs.length > 1) return '本篇有多則更正通知，引用前請逐一確認受影響的內容。';
  if (status.role === 'notice' && status.pairs[0]?.here.pmid === '41927039')
    return '這則通知更正短跑間歇與同步訓練的統合分析。具體更正項目待確認，請查閱原刊。';
  return status.role === 'notice' ? '這是原研究的更正紀錄。請對照原文與更正內容。' : '引用前請對照更正通知，確認受影響的內容。';
}

export function publicationReference(status) {
  if (!status) return '';
  const targets = status.pairs.map(({role,kind,target}) =>
    (role === 'notice' ? '原文' : noticeNames[kind]) + ' PMID ' + target.pmid);
  return [status.label + (status.verifiedAt ? '' : '（待確認）'), ...targets].join('，');
}

/** A correction is a publication record. Do not present the upstream paraphrase as a research finding. */
export function hideStudySummary(status) {
  return !!status && (status.role === 'article' ? status.kind === 'retraction' : status.kind !== 'retraction');
}

export function noticeFromTitle(title) {
  const clean = String(title || '').trim().replace(/^\[\s*/, '');
  if (/^retraction of (?:the )?(?:scapulae?|rotator cuff|teeth|tendons?|muscles?|supraspinatus|gingiva|biceps)\b/i.test(clean)) return null;
  if (/^(?:notice of retraction|retraction(?: notice)?)(?:\s*[:：\].-]|\s+(?:of|for|to)\b|$)/i.test(clean)) return 'retraction';
  if (/^(?:editorial )?expression of concern(?:\s*[:：\].-]|\s+(?:about|of|for|regarding|to)\b|$)/i.test(clean)) return 'concern';
  if (/^(?:(?:publisher|author) )?(?:corrigendum|erratum|correction)(?:\s*[:：\].-]|\s+(?:to|for|in)\b|$)/i.test(clean)) return 'correction';
  return null;
}

export function indexedForm(data) {
  const byPmid = new Map(), byDoi = new Map();
  for (const row of data.forms || []) {
    byPmid.set(row.pmid, row);
    if (row.doi) byDoi.set(row.doi, row);
  }
  return ({ pmid, doi }) => {
    const row = byPmid.get(pmid) || byDoi.get(doi);
    if (row && (!pmid || row.pmid === pmid) && (!doi || !row.doi || row.doi === doi)) return row.type;
  };
}

export function publicationIndex(data) {
  const formOf = indexedForm(data);
  const present = new Set(data.checkedPmids);
  const byKey = new Map();
  for (const pair of data.relations) {
    for (const role of ['notice', 'article']) {
      const here = pair[role];
      const target = pair[role === 'notice' ? 'article' : 'notice'];
      const r = { kind: pair.kind, role, here, target, local: present.has(target.pmid) };
      for (const key of [here.pmid, here.doi].filter(Boolean)) {
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push(r);
      }
    }
  }
  return item => {
    const pmid = String(item.pmid || item.url?.match(/^https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)(?:\/|$)/i)?.[1] || '');
    const doi = String(item.doi || item.url?.match(/(?:doi\.org\/|\/doi\/(?:abs\/|full\/|pdf\/)?)(10\.\d{4,9}\/[^?#\s]+)/i)?.[1] || '').trim().toLowerCase();
    const pairs = (byKey.get(pmid) || byKey.get(doi) || []).filter(r =>
      (!pmid || r.here.pmid === pmid) && (!doi || !r.here.doi || r.here.doi === doi));
    if (pairs.length) {
      const first = [...pairs].sort((a,b) => Object.keys(noticeNames).indexOf(a.kind) - Object.keys(noticeNames).indexOf(b.kind))[0];
      return { role: first.role, kind: first.kind, label: (first.role === 'notice' ? noticeNames : articleNames)[first.kind], pairs,
        verifiedAt: data.checkedAt };
    }
    const form = formOf({pmid,doi});
    if (form === 'retracted') return { kind:'retraction', role:'article', label:articleNames.retraction, pairs:[], verifiedAt:data.checkedAt };
    if (form && Object.prototype.hasOwnProperty.call(noticeNames,form))
      return { kind:form, role:'notice', label:noticeNames[form], pairs:[], verifiedAt:data.checkedAt };
    if (form) return null;
    const kind = noticeFromTitle(item.title);
    if (kind) return { kind, role: 'notice', label: noticeNames[kind], pairs: [] };
    if (/^\s*\[?retracted(?:\s|[:：\]])/i.test(item.title)) return { kind: 'retraction', role: 'article', label: articleNames.retraction, pairs: [] };
    return null;
  };
}

// The data-only publisher rejects arbitrary URLs, markup and unbounded or contradictory relation data.
export function validateNotices(value) {
  const fail = () => { throw new Error('Invalid publication notice data'); };
  const shape = (o, names) => {
    if (!o || typeof o !== 'object' || Array.isArray(o) || Object.keys(o).some(k => !names.includes(k))) fail();
  };
  const isId = value => typeof value === 'string' && /^[1-9]\d{0,9}$/.test(value);
  shape(value, ['version','checkedAt','checkedPmids','relations','forms']);
  if (value.version !== 1 || typeof value.checkedAt !== 'string' || !Number.isFinite(Date.parse(value.checkedAt)) ||
      new Date(value.checkedAt).toISOString() !== value.checkedAt || !Array.isArray(value.checkedPmids) ||
      value.checkedPmids.length > 25000 || !value.checkedPmids.every(isId) ||
      !Array.isArray(value.relations) || value.relations.length > 5000) fail();
  const ids = new Set(value.checkedPmids), unique = new Set(), dois = new Map(), assigned = new Map();
  if (ids.size !== value.checkedPmids.length) fail();
  const validDoi = doi => doi === null || doi === undefined || (typeof doi === 'string' && doi.length <= 500 &&
    /^10\.\d{4,9}\/[a-z0-9_.();:/+%-]+$/.test(doi));
  const forms = new Map();
  if (value.forms !== undefined && (!Array.isArray(value.forms) || value.forms.length > ids.size)) fail();
  for (const entry of value.forms || []) {
    shape(entry,['pmid','doi','type']);
    if (!ids.has(entry.pmid) || !validDoi(entry.doi) || forms.has(entry.pmid) ||
        !['letter','editorial','retraction','retracted','concern','correction'].includes(entry.type)) fail();
    if (entry.doi && dois.has(entry.doi)) fail();
    if (entry.doi) dois.set(entry.doi,entry.pmid);
    forms.set(entry.pmid,entry);
  }
  for (const pair of value.relations) {
    shape(pair,['kind','article','notice']);
    if (typeof pair.kind !== 'string' || !Object.prototype.hasOwnProperty.call(noticeNames, pair.kind)) fail();
    for (const role of ['article','notice']) {
      const p = pair[role];
      shape(p,['pmid','doi']);
      if (!isId(p.pmid) || !validDoi(p.doi)) fail();
      const form = forms.get(p.pmid);
      if (form && ((form.doi || '') !== (p.doi || '') || (role === 'notice' && form.type !== pair.kind))) fail();
      if (p.doi && dois.has(p.doi) && dois.get(p.doi) !== p.pmid) fail();
      if (p.doi) dois.set(p.doi,p.pmid);
      const stamp = role + '/' + (p.doi || '');
      if (assigned.has(p.pmid) && assigned.get(p.pmid) !== stamp) fail();
      assigned.set(p.pmid,stamp);
    }
    const key = pair.article.pmid + '/' + pair.notice.pmid;
    if (unique.has(key) || pair.article.pmid === pair.notice.pmid || (!ids.has(pair.article.pmid) && !ids.has(pair.notice.pmid))) fail();
    unique.add(key);
  }
  return value;
}
