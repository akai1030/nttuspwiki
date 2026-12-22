/**
 * scripts/test-search.ts · 搜尋與條文引用的測試
 *
 * 純 tsx 執行：npm run test:search。不連資料庫、不連網，法規名與條文讀種子 JSON。
 */
import assert from 'node:assert/strict';
import { loadLaws } from '../data/shared';
import { extractRefs, resolveLawId } from '../lib/references/extract';
import { compareNumbering } from '../lib/format';
import { foldVariants, queryForms } from '../lib/search/variants';
import { matchLaws, parseLawQuery } from '../lib/search/law-match';
import { segmentForQuery } from '../lib/search/segment';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const json = loadLaws();
const laws = json.map((l) => ({ id: l.number, number: l.number, name: l.name }));
const find = (q: string) => {
  const { law, article } = parseLawQuery(q);
  return matchLaws(law, laws).map((l) => (article ? `${l.number}§${article}` : l.number));
};
const corpus = json.flatMap((l) => l.articles.map((a) => a.items.join('\n')));

test('寫法不同也查得到：秘書、台東、公佈', () => {
  assert.equal(foldVariants('秘書處'), '祕書處');
  assert.deepEqual(queryForms('預算'), ['預算']);
  for (const q of ['秘書', '祕書', '台東', '臺東', '公佈', '公布', '平台']) {
    assert.ok(queryForms(q).some((f) => corpus.some((body) => body.includes(f))), q);
  }
  // 斷詞後仍是一個詞，不會拆成「秘」「書」兩個字
  assert.ok(queryForms('秘書').some((f) => segmentForQuery(f).join('/') === '祕書'));
});

test('輸入法規名稱或編號，直接找到那部法規', () => {
  assert.deepEqual(find('會徽法'), ['0.2']);
  assert.deepEqual(find('差旅管理辦法'), ['1.15']);
  assert.deepEqual(find('《國立臺東大學學生會差旅管理辦法》'), ['1.15']);
  assert.deepEqual(find('1.15'), ['1.15']);
  assert.deepEqual(find('秘書處組織'), ['2.2']);
});

test('輸入條號', () => {
  assert.deepEqual(find('學生會組織章程第29條'), ['0.0§29']);
  assert.deepEqual(find('學生會組織章程 第二十九條'), ['0.0§29']);
  assert.deepEqual(find('2.3 §12'), ['2.3§12']);
  assert.deepEqual(parseLawQuery('顧問聘用與管理辦法第5條之1'), { law: '顧問聘用與管理辦法', article: '5-1' });
});

test('太籠統的字不當成在找法規', () => {
  assert.deepEqual(find('學生會'), []);
  assert.deepEqual(find('辦法'), []);
  assert.deepEqual(find('第12條'), []);
  assert.deepEqual(find(''), []);
});

test('條文引用：名稱寫「實行／施行」的都對到同一部', () => {
  assert.equal(resolveLawId('國立臺東大學學生行政中心組織及實行準則', laws), '1.12');
  assert.equal(resolveLawId('國立臺東大學學生行政中心組織及施行準則', laws), '1.12');
  assert.equal(resolveLawId('國立臺東大學學生議會組織及實行準則', laws), '2.0');
  assert.equal(resolveLawId('大學法', laws), null);
  assert.equal(resolveLawId('大學法施行細則', laws), null);
});

test('條文引用：「行政中心」的引用不會連到「議會」的法規，反過來也是', () => {
  for (const body of corpus) {
    for (const r of extractRefs(body)) {
      const to = laws.find((l) => l.id === resolveLawId(r.toLawName, laws));
      if (!to) continue;
      for (const org of ['行政中心', '學生議會', '評議委員會', '選舉委員會']) {
        if (r.toLawName.includes(org)) assert.ok(to.name.includes(org), `${r.toLawName} 連到 ${to.name}`);
      }
    }
  }
});

test('法規編號照數值排序', () => {
  assert.deepEqual(['1.10', '1.9', '1.1', '0.0'].sort(compareNumbering), ['0.0', '1.1', '1.9', '1.10']);
});

console.log(`\n搜尋與引用測試：${passed} 項通過`);
