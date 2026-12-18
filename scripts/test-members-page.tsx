/**
 * scripts/test-members-page.tsx · 帳號管理頁的表單欄位都要有名稱
 *
 * node --experimental-test-module-mocks --import tsx scripts/test-members-page.tsx
 * 不連資料庫、不連網：requireAdmin、prisma、server actions 都換成假的，只把頁面畫成 HTML 檢查。
 *
 * 每位成員那一列的「角色」下拉與「重設密碼」輸入框原本沒有 <label> 也沒有 aria-label，
 * 讀螢幕軟體只唸得出「下拉選單」（WCAG 4.1.2，axe 的 select-name）。placeholder 不算標籤：
 * 打字後就不見了（WCAG 3.3.2）。
 */
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';

// 專案沒設 "type": "module"，tsx 把這支轉成 CJS：不能用 top-level await 與 import.meta，所以包進 main()。
const root = path.resolve(__dirname, '..');
const url = (p: string) => pathToFileURL(path.join(root, p)).href;

const me = { id: 'u1', email: 'admin@example.test', name: '管理員', role: 'admin' };
const users = [
  { ...me, passwordHash: 'x', lastLoginAt: new Date('2026-12-01T08:00:00Z'), createdAt: new Date() },
  { id: 'u2', email: 'officer@example.test', name: null, role: 'officer', passwordHash: null, lastLoginAt: null, createdAt: new Date() },
];

// mock 的路徑要跟 tsx 解析 "@/lib/..." 的結果一致，所以用實際檔案的 file URL。
mock.module(url('lib/auth/guard.ts'), { namedExports: { requireAdmin: async () => me } });
mock.module(url('lib/db.ts'), { namedExports: { prisma: { user: { findMany: async () => users } } } });
const noop = async () => {};
mock.module(url('app/(dashboard)/console/members/actions.ts'), {
  namedExports: { createMember: noop, resetMemberPassword: noop, setMemberRole: noop, deleteMember: noop },
});

async function main() {
const { default: MembersPage } = await import('../app/(dashboard)/console/members/page');
const { copy } = await import('../lib/copy');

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

const html = renderToStaticMarkup((await MembersPage({})) as ReactElement);
const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];
const labelFor = new Set([...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g)].map((m) => m[1]));

/** 頁面上所有看得見的欄位（select、非 hidden 的 input）。 */
const controls = [...html.matchAll(/<(select|input)\b[^>]*>/g)]
  .map((m) => m[0])
  .filter((t) => attr(t, 'type') !== 'hidden');

test('畫得出兩位成員的列（測試本身有效）', () => {
  assert.equal(html.match(/name="role"/g)?.length, 3, '新增表單 1 個 + 每位成員 1 個');
});

test('每個欄位都有 <label for> 或 aria-label', () => {
  const bad = controls.filter((t) => !(attr(t, 'aria-label') || labelFor.has(attr(t, 'id') ?? '')));
  assert.deepEqual(bad, []);
});

test('成員列的角色下拉與重設密碼用 copy 的文字當名稱', () => {
  const labels = controls.map((t) => attr(t, 'aria-label')).filter(Boolean);
  assert.equal(labels.filter((l) => l === copy.members.list.role).length, 2);
  assert.equal(labels.filter((l) => l === copy.members.list.resetLabel).length, 2);
});

console.log(failed ? `\n${failed} 項失敗` : '\n全部通過');
process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
