/**
 * 用法規名稱或條號直接找法規（「差旅管理辦法」「1.15」「組織章程第29條」「2.3 §12」）。
 * 全文索引只有條名與條文、沒有法規名，搜法規名時那部法規本身可能排很後面或不出現。
 * 純函式，不連資料庫。測試：npm run test:search
 */
import { cn2int, normalizeLawName } from "../references/extract";
import { foldVariants } from "./variants";

export interface LawName {
  id: string;
  number: string;
  name: string;
}

export interface LawQuery {
  /** 法規名或法規編號的部分 */
  law: string;
  /** 條號，如 "29"、"3-1"；沒寫就是 null */
  article: string | null;
}

const NUM = "[零〇一二兩三四五六七八九十百\\d]+";
const RE_ARTICLE = new RegExp(`^(.*?)(?:第(${NUM})條(?:之(${NUM}))?|§第?(\\d+)(?:-(\\d+))?條?)$`);

/** 名稱太籠統（例如「學生會」對到三十幾部）就不當成在找某一部。 */
const MAX_MATCHES = 5;
const MIN_CHARS = 3;

export function parseLawQuery(raw: string): LawQuery {
  const q = foldVariants(raw).replace(/[\s《》「」]/g, "");
  const m = q.match(RE_ARTICLE);
  if (!m) return { law: q, article: null };
  const main = cn2int(m[2] ?? m[4] ?? "");
  const sub = m[3] ?? m[5];
  const subNo = sub ? cn2int(sub) : null;
  if (main == null || (sub && subNo == null)) return { law: q, article: null };
  return { law: m[1], article: subNo != null ? `${main}-${subNo}` : String(main) };
}

export function matchLaws<T extends LawName>(law: string, laws: T[]): T[] {
  if (!law) return [];
  if (/^\d+\.\d+$/.test(law)) return laws.filter((l) => l.number === law);

  const key = (s: string) => foldVariants(s).replace(/[\s《》]/g, "");
  const exact = laws.filter((l) => key(l.name) === law || normalizeLawName(key(l.name)) === normalizeLawName(law));
  if (exact.length > 0) return exact;

  if ([...law].length < MIN_CHARS) return [];
  const found = laws.filter((l) => key(l.name).includes(law));
  return found.length <= MAX_MATCHES ? found : [];
}
