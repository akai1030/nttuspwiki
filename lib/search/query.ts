/**
 * 全文查詢（關鍵字：斷詞 → tsquery('simple') → tsv @@ query，ts_rank 排序）。
 * 先 AND 精準，無果再 OR 召回（partial=true，頁面要講明只符合部分字詞）。法規名與條號另外比對，見 law-match.ts。片段（snippet）在應用端定位命中詞（ts_headline 無法切中文）。
 * 全程零 API 費、離線（CLAUDE.md 免費優先）。
 *
 * 註：語意層（pgvector + @xenova 本地模型）暫自部署切離以縮小 image（onnxruntime ~1GB）。
 *     758 條向量仍存於 `Article.embedding`（1.10 於 115.05.18 修法換條後，其 14 條待 `npm run search:embed` 補）；日後接雲端 embedding（取查詢向量）即可復用，
 *     參考保留於 `lib/search/embed.ts`（已於 tsconfig 排除、不進 build）。
 */
import { prisma } from "../db";
import { segmentForQuery } from "./segment";
import { clampQuery } from "../search-param";
import { queryForms } from "./variants";
import { matchLaws, parseLawQuery } from "./law-match";

export type SearchMode = "keyword" | "semantic" | "hybrid";

export interface SearchHit {
  lawId: string;
  lawNumber: string;
  lawName: string;
  category: string;
  articleNumber: string;
  articleName: string | null;
  snippet: string;
  matched: string[];
  score: number;
}

/** 直接對到的法規（或法規的某一條）。 */
export interface LawHit {
  lawNumber: string;
  lawName: string;
  category: string;
  articleNumber: string | null;
  articleName: string | null;
}

export interface SearchResult {
  query: string;
  tokens: string[];
  laws: LawHit[];
  /** 沒有條文同時含有全部的詞，列出的是只符合部分詞的條文 */
  partial: boolean;
  /** 結果達到筆數上限，後面可能還有 */
  capped: boolean;
  mode: SearchMode;
  hits: SearchHit[];
}

interface Scored {
  id: string;
  score: number;
}

/** token → tsquery lexeme（單引號包、跳脫內部單引號）。 */
function lexeme(tok: string): string {
  return "'" + tok.replace(/'/g, "''") + "'";
}

function makeSnippet(body: string, tokens: string[], radius = 24): { snippet: string; matched: string[] } {
  const matched = tokens.filter((t) => body.includes(t));
  let pos = -1;
  let len = 0;
  for (const t of matched) {
    const i = body.indexOf(t);
    if (i >= 0 && (pos < 0 || i < pos)) {
      pos = i;
      len = t.length;
    }
  }
  if (pos < 0) {
    const head = body.slice(0, radius * 2);
    return { snippet: head + (body.length > head.length ? "…" : ""), matched };
  }
  const start = Math.max(0, pos - radius);
  const end = Math.min(body.length, pos + len + radius);
  const snippet = (start > 0 ? "…" : "") + body.slice(start, end) + (end < body.length ? "…" : "");
  return { snippet, matched };
}

/** forms：同一個查詢的幾種寫法（秘書／祕書），各自斷好詞。任一種寫法全部命中就算。 */
async function keywordCandidates(forms: string[][], limit: number): Promise<{ rows: Scored[]; partial: boolean }> {
  const usable = forms.filter((f) => f.length > 0);
  if (usable.length === 0) return { rows: [], partial: false };
  const run = (tsquery: string) =>
    prisma.$queryRawUnsafe<Scored[]>(
      `SELECT a.id AS id, ts_rank(a.tsv, q) AS score
       FROM "Article" a JOIN "Law" l ON l.id = a."lawId" AND l."isCurrent", to_tsquery('simple', $1) q
       WHERE a.tsv @@ q ORDER BY score DESC LIMIT $2`,
      tsquery,
      limit
    );
  let rows = await run(usable.map((f) => `(${f.map(lexeme).join(" & ")})`).join(" | "));
  let partial = false;
  if (rows.length === 0 && usable.some((f) => f.length > 1)) {
    rows = await run([...new Set(usable.flat())].map(lexeme).join(" | "));
    partial = rows.length > 0;
  }
  return { rows: rows.map((r) => ({ id: r.id, score: Number(r.score) })), partial };
}

/** 查詢本身是法規名或條號時，直接找到那部法規（與那一條）。 */
async function findLaws(q: string): Promise<LawHit[]> {
  const { law, article } = parseLawQuery(q);
  if (!law) return [];
  const laws = await prisma.law.findMany({
    where: { isCurrent: true },
    select: { id: true, number: true, name: true, category: true },
  });
  const matched = matchLaws(law, laws);
  if (matched.length === 0) return [];
  const arts = article
    ? await prisma.article.findMany({
        where: { lawId: { in: matched.map((l) => l.id) }, number: article },
        select: { lawId: true, number: true, name: true },
      })
    : [];
  const byLaw = new Map(arts.map((a) => [a.lawId, a]));
  return matched.map((l) => ({
    lawNumber: l.number,
    lawName: l.name,
    category: l.category,
    articleNumber: byLaw.get(l.id)?.number ?? null,
    articleName: byLaw.get(l.id)?.name ?? null,
  }));
}

/**
 * 目前一律走關鍵字層（免費、離線、預設）。mode 參數保留供 API 相容；語意/hybrid 尚未於部署啟用，
 * 一併以關鍵字結果回應（日後接雲端 embedding 再恢復語意路徑）。
 */
export async function searchArticles(
  rawQ: string,
  limit = 30,
  mode: SearchMode = "keyword"
): Promise<SearchResult> {
  const q = clampQuery(rawQ);
  const forms = queryForms(q).map(segmentForQuery);
  const tokens = forms[0];
  const allTokens = [...new Set(forms.flat())];
  const none = { query: q, tokens, mode, laws: [], partial: false, capped: false, hits: [] };
  if (!q.trim()) return none;

  // 多取一筆，才分得出「剛好這麼多」和「還有更多」
  const [laws, found] = await Promise.all([findLaws(q), keywordCandidates(forms, limit + 1)]);
  const ordered = found.rows.slice(0, limit);
  const capped = found.rows.length > limit;
  if (ordered.length === 0) return { ...none, laws };

  const ids = ordered.map((o) => o.id);
  const arts = await prisma.article.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      number: true,
      name: true,
      body: true,
      law: { select: { id: true, number: true, name: true, category: true } },
    },
  });
  const byId = new Map(arts.map((a) => [a.id, a]));

  const hits: SearchHit[] = ordered
    .map((o) => {
      const a = byId.get(o.id);
      if (!a) return null;
      const { snippet, matched } = makeSnippet(a.body, allTokens);
      return {
        lawId: a.law.id,
        lawNumber: a.law.number,
        lawName: a.law.name,
        category: a.law.category,
        articleNumber: a.number,
        articleName: a.name,
        snippet,
        matched,
        score: o.score,
      };
    })
    .filter((h): h is SearchHit => h !== null);

  return { query: q, tokens, mode, laws, partial: found.partial, capped, hits };
}
