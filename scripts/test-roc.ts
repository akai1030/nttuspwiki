/**
 * scripts/test-roc.ts · 會議日期與可決門檻的測試
 *
 * 不引入測試框架、不連資料庫：node --import tsx scripts/test-roc.ts
 *   1. parseTaipeiLocal：表單的台北時間轉 UTC；不存在的日期（2 月 31 日、24:00）不往後滾
 *   2. toTaipeiInputValue：編輯表單預填值跟 parseTaipeiLocal 互轉一致
 *   3. 民國日期格式：台北時區、跨日邊界
 *   4. academicTermOf：8 月換學年、1 月仍是上學期
 *   5. requiredVotes：「過半數」「以上」「超過」在邊界上的票數
 */
import assert from 'node:assert/strict';
import {
  academicTermOf,
  parseTaipeiLocal,
  rocDate,
  rocDateTime,
  rocDateTimeFull,
  rocDeadline,
  toTaipeiInputValue,
} from '../lib/meetings/roc';
import { evaluate, requiredVotes } from '../lib/meetings/tally';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

test('parseTaipeiLocal：台北晚間 7 點＝UTC 上午 11 點', () => {
  assert.equal(parseTaipeiLocal('2026-07-15T19:00')?.toISOString(), '2026-07-15T11:00:00.000Z');
  assert.equal(parseTaipeiLocal('2026-01-01T00:30')?.toISOString(), '2025-12-31T16:30:00.000Z');
});

test('parseTaipeiLocal：閏年 2 月 29 日照收', () => {
  assert.equal(parseTaipeiLocal('2028-02-29T10:00')?.toISOString(), '2028-02-29T02:00:00.000Z');
});

test('parseTaipeiLocal：不存在的日期與時間回 null，不滾到別天', () => {
  for (const s of ['2026-02-29T10:00', '2026-02-31T10:00', '2026-04-31T10:00', '2026-13-01T10:00', '2026-00-10T10:00', '2026-01-01T24:00', '2026-01-01T23:60']) {
    assert.equal(parseTaipeiLocal(s), null, s);
  }
});

test('parseTaipeiLocal：空字串與亂打的字回 null', () => {
  for (const s of ['', 'abc', '2026/07/15 19:00', '115-07-15T19:00']) assert.equal(parseTaipeiLocal(s), null, s);
});

test('parseTaipeiLocal：datetime-local 帶秒數時忽略秒', () => {
  assert.equal(parseTaipeiLocal('2026-07-15T19:00:42')?.toISOString(), '2026-07-15T11:00:00.000Z');
});

test('toTaipeiInputValue 與 parseTaipeiLocal 互轉一致', () => {
  for (const s of ['2026-07-15T19:00', '2026-12-31T23:59', '2027-01-01T00:00']) {
    assert.equal(toTaipeiInputValue(parseTaipeiLocal(s)!), s);
  }
});

test('民國日期：照台北時區，UTC 前一天 16:30 是台北隔天 0:30', () => {
  const d = new Date('2026-07-31T16:30:00Z');
  assert.equal(rocDate(d), '115年8月1日（星期六）');
  assert.equal(rocDateTime(d), '115年08月01日（六）0:30');
  assert.equal(rocDateTimeFull(new Date('2026-07-15T11:00:00Z')), '115年7月15日（星期三）晚間19:00');
  assert.equal(rocDeadline(new Date('2026-07-05T15:59:00Z')), '115年07月05日（星期日）23時59分');
});

test('academicTermOf：8 月換學年，1 月仍是上學期', () => {
  assert.equal(academicTermOf(new Date('2026-08-01T00:00:00+08:00')), '115學年度第1學期');
  assert.equal(academicTermOf(new Date('2026-07-31T23:59:00+08:00')), '114學年度第2學期');
  assert.equal(academicTermOf(new Date('2026-01-31T12:00:00+08:00')), '114學年度第1學期');
  assert.equal(academicTermOf(new Date('2026-02-01T12:00:00+08:00')), '114學年度第2學期');
});

test('requiredVotes：18 人的四種門檻', () => {
  assert.equal(requiredVotes(1, 2, 'gt', 18), 10); // 過半數
  assert.equal(requiredVotes(1, 2, 'gte', 18), 9); // 二分之一以上
  assert.equal(requiredVotes(2, 3, 'gt', 18), 13); // 超過三分之二
  assert.equal(requiredVotes(2, 3, 'gte', 18), 12); // 三分之二以上
});

test('requiredVotes：除不盡時 gt 與 gte 一樣進位', () => {
  assert.equal(requiredVotes(1, 2, 'gt', 17), 9);
  assert.equal(requiredVotes(1, 2, 'gte', 17), 9);
  assert.equal(requiredVotes(2, 3, 'gte', 17), 12);
  assert.equal(requiredVotes(2, 5, 'gte', 17), 7);
});

test('requiredVotes：不超過分母人數', () => {
  assert.equal(requiredVotes(1, 1, 'gt', 18), 18);
});

test('evaluate：措辭無法判定回 unresolved，沒填人數回 missing', () => {
  assert.equal(evaluate({ base: 'present', num: 2, den: 3, comparator: null }, { present: 18 }).kind, 'unresolved');
  assert.equal(evaluate({ base: 'total', num: 1, den: 2, comparator: 'gt' }, { present: 18 }).kind, 'missing');
  assert.equal(evaluate({ base: 'present', num: 1, den: 2, comparator: 'gt' }, { present: 0 }).kind, 'missing');
  assert.deepEqual(evaluate({ base: 'present', num: 1, den: 2, comparator: 'gt' }, { present: 11 }), {
    kind: 'votes', label: undefined, base: 'present', need: 6, of: 11,
  });
});

console.log(`\n全部通過 · ${passed} 項`);
