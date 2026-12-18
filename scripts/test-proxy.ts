/**
 * scripts/test-proxy.ts · proxy.ts（後台閘門＋網址編碼檢查）的測試
 *
 * 不連資料庫、不連網：node --import tsx scripts/test-proxy.ts
 *   1. 解不開的 %XX（/law/%E0%A4）回 400，不讓 Next 解動態參數時丟 500
 *   2. matcher 為了編碼檢查收進來的公開路由（/law、/meetings、/v）不能被要求登入
 *   3. /console 沒登入照舊導去 /login 並帶 next
 *   4. /ingest 照舊拿掉 cookie 與 referer
 */
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

process.env.AUTH_SECRET ??= 'test-secret-0123456789abcdef';

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const req = (path: string, headers?: Record<string, string>) =>
  new NextRequest(new URL(path, 'https://example.test'), { headers });

async function main() {
const { proxy, config, hasMalformedEncoding, isConsolePath } = await import('../proxy');

await test('hasMalformedEncoding：解不開的 %XX 才算', () => {
  assert.equal(hasMalformedEncoding('/law/%E0%A4'), true);
  assert.equal(hasMalformedEncoding('/v/%'), true);
  assert.equal(hasMalformedEncoding('/law/0.0'), false);
  assert.equal(hasMalformedEncoding('/law/%E7%B5%84'), false);
  assert.equal(hasMalformedEncoding('/law/%25'), false);
});

await test('isConsolePath：只認 /console 與底下的路徑', () => {
  assert.equal(isConsolePath('/console'), true);
  assert.equal(isConsolePath('/console/meetings'), true);
  assert.equal(isConsolePath('/consolex'), false);
  assert.equal(isConsolePath('/law/0.0'), false);
});

await test('壞編碼：公開路由與後台都回 400', async () => {
  for (const p of ['/law/%E0%A4', '/meetings/%E0%A4/live', '/v/%E0%A4', '/console/%E0%A4']) {
    const res = await proxy(req(p));
    assert.equal(res.status, 400, p);
  }
});

await test('公開路由不要求登入（不導去 /login）', async () => {
  for (const p of ['/law/0.0', '/meetings', '/meetings/abc/live', '/v/abc.def']) {
    const res = await proxy(req(p));
    assert.equal(res.headers.get('location'), null, p);
    assert.equal(res.headers.get('x-middleware-next'), '1', p);
  }
});

await test('/console 沒登入或 cookie 是假的：導去 /login?next=…', async () => {
  for (const [p, h] of [
    ['/console/meetings?tab=live', undefined],
    ['/console', { cookie: 'nttusp_session=forged' }],
  ] as const) {
    const res = await proxy(req(p, h));
    assert.equal(res.status, 307, p);
    const loc = new URL(res.headers.get('location')!);
    assert.equal(loc.pathname, '/login');
    assert.equal(loc.searchParams.get('next'), p);
  }
});

await test('/ingest：拿掉 cookie 與 referer 再放行', async () => {
  const res = await proxy(req('/ingest/e/', { cookie: 'nttusp_voter=x', referer: 'https://example.test/v/abc', 'user-agent': 'ua' }));
  assert.equal(res.headers.get('x-middleware-next'), '1');
  const overridden = res.headers.get('x-middleware-override-headers') ?? '';
  // Next 用 override 清單表示「改寫後的請求只剩這些標頭」：cookie、referer 不在清單裡就是被拿掉了。
  assert.ok(!overridden.split(',').includes('cookie'));
  assert.ok(!overridden.split(',').includes('referer'));
  assert.ok(overridden.split(',').includes('user-agent'));
});

await test('matcher 仍包含 /console 與 /ingest', () => {
  for (const m of ['/console', '/console/:path*', '/ingest/:path*']) assert.ok(config.matcher.includes(m), m);
});

console.log(`\n全部通過 · ${passed} 項`);
}

// 這個 repo 不是 ESM 套件，tsx 不允許最上層 await，所以包一層 main。
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
