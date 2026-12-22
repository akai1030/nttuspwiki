/**
 * 查詢字的異體寫法。法規原文不改，只在查詢時多比對幾種寫法。
 * 例：原文一律寫「祕書」，多數人輸入「秘書」，不處理就是 0 筆。
 * 原文裡同一個字也有兩種寫法（公布／公佈、臺東／公開平台），所以每種寫法都查，不是換成單一寫法。
 */
const TO_CORPUS: Record<string, string> = { 秘: "祕", 台: "臺", 佈: "布", 佔: "占" };
const BACK: Record<string, string> = Object.fromEntries(Object.entries(TO_CORPUS).map(([a, b]) => [b, a]));

function swap(text: string, table: Record<string, string>): string {
  return [...text].map((ch) => table[ch] ?? ch).join("");
}

/** 比對法規名用的單一寫法。 */
export function foldVariants(text: string): string {
  return swap(text, TO_CORPUS);
}

/** 這個查詢要試的寫法：原樣、換成原文常用字、反過來換。去重，原樣在前。 */
export function queryForms(text: string): string[] {
  return [...new Set([text, swap(text, TO_CORPUS), swap(text, BACK)])];
}
