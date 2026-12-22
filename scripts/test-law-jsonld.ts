/**
 * scripts/test-law-jsonld.ts · 法規頁結構化資料、標題層級與「跳到內容」的測試
 *
 * 不引入測試框架，純 tsx 執行：node --import tsx scripts/test-law-jsonld.ts。不連資料庫、不連網。
 */
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { jsonLdString, lawJsonLd } from "../lib/law-jsonld";

const base = {
  siteUrl: "https://example.org",
  number: "2.3",
  name: "職權行使法",
  description: "說明",
  currentDate: new Date("2024-06-06T00:00:00Z"),
  currentRoc: "113.06.06",
  latestAmendmentRoc: "113.06.06",
};
const law = (over = {}) => lawJsonLd({ ...base, ...over })["@graph"][0] as Record<string, unknown>;

assert.equal(law().legislationDateVersion, "2024-06-06");
assert.equal(law().url, "https://example.org/law/2.3");
assert.equal(law({ latestAmendmentRoc: null }).legislationDateVersion, "2024-06-06", "沒有沿革就用法規資料的日期");
assert.ok(!("legislationDateVersion" in law({ latestAmendmentRoc: "112.05.17" })), "兩邊日期對不上就不寫");
assert.ok(!("legislationDateVersion" in law({ currentDate: null, currentRoc: null })), "沒有日期就不寫");

const nasty = { a: "</script><b>" };
assert.ok(!jsonLdString(nasty).includes("<"));
assert.deepEqual(JSON.parse(jsonLdString(nasty)), nasty);

// 每一頁的 <main> 都要有 id="main"，layout 的「跳到主要內容」才有地方去
const root = process.cwd();
const pages = fs
  .readdirSync(path.join(root, "app"), { recursive: true })
  .map(String)
  .filter((f) => f.endsWith(".tsx"));
let mains = 0;
for (const f of pages) {
  const src = fs.readFileSync(path.join(root, "app", f), "utf8");
  for (const tag of src.matchAll(/<main\b[^>]*>/g)) {
    mains++;
    assert.match(tag[0], /\bid="main"/, `app/${f} 的 <main> 少了 id="main"`);
  }
}
assert.ok(mains > 10, "沒有掃到 <main>，檢查寫法是不是變了");
assert.match(fs.readFileSync(path.join(root, "app/layout.tsx"), "utf8"), /href="#main"/);

console.log(`法規頁結構化資料、${mains} 個 <main>：全部通過`);
