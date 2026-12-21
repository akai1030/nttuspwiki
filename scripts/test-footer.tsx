/**
 * scripts/test-footer.tsx · 頁尾連結的測試
 *
 * 純 tsx 執行：node --import tsx scripts/test-footer.tsx。不連資料庫、不連網。
 *
 * 頁尾說明文字裡夾的連結（更新紀錄、開放原始碼）跟旁邊的字只差顏色，對比只有 1.25:1，
 * 平常就要有底線，不能只在 hover 時出現（WCAG 1.4.1，axe 的 link-in-text-block）。
 */
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { SiteFooter } from '../components/SiteFooter';

let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${name}\n    ${(e as Error).message}`);
  }
}

/** 段落（<p>）裡的每個連結：回傳 href 與 class 字詞。 */
function linksInParagraphs(html: string): { href: string; classes: string[] }[] {
  const out: { href: string; classes: string[] }[] = [];
  for (const p of html.match(/<p\b[^>]*>[\s\S]*?<\/p>/g) ?? []) {
    for (const m of p.matchAll(/<a\b([^>]*)>/g)) {
      const href = /href="([^"]*)"/.exec(m[1])?.[1] ?? '';
      const classes = (/class="([^"]*)"/.exec(m[1])?.[1] ?? '').split(/\s+/);
      out.push({ href, classes });
    }
  }
  return out;
}

for (const detailed of [false, true]) {
  const html = renderToStaticMarkup(<SiteFooter detailed={detailed} />);
  const links = linksInParagraphs(html);

  test(`${detailed ? '後台' : '公開'}頁尾：段落裡有更新紀錄與開放原始碼兩個連結`, () => {
    assert.deepEqual(
      links.map((l) => l.href),
      ['/updates', '/open-source'],
    );
  });

  test(`${detailed ? '後台' : '公開'}頁尾：段落裡的連結平常就有底線（不是只有 hover:underline）`, () => {
    for (const l of links) {
      assert.ok(l.classes.includes('underline'), `${l.href} 沒有常駐底線：${l.classes.join(' ')}`);
    }
  });
}

if (failed) {
  console.log(`\n${failed} 項失敗`);
  process.exit(1);
}
console.log('\n全部通過');
