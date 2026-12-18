import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/token";

/**
 * /ingest/*（PostHog 轉送，見 next.config.mjs 的 rewrites）：不驗登入，只拿掉兩個標頭再放行。
 *   - cookie：Next 的 rewrite 會把瀏覽器帶來的標頭原封不動轉給 PostHog，
 *     同網域的請求會帶上幹部的 nttusp_session 與議員的 nttusp_voter（投票憑證）。憑證不能出站。
 *   - referer：同網域請求帶的是完整網址。
 * IP（x-forwarded-for）與 User-Agent 照轉，PostHog 用來推估大略地區。
 */
function stripForIngest(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.delete("cookie");
  headers.delete("referer");
  return NextResponse.next({ request: { headers } });
}

/**
 * 網址裡的 %XX 解不開（例如 /law/%E0%A4）。Next 解動態路由參數時會丟例外，
 * 畫面變成一行 Internal Server Error 的 500；這種網址只會是打錯或掃描器，回 400 就好。
 */
export function hasMalformedEncoding(pathname: string): boolean {
  try {
    decodeURIComponent(pathname);
    return false;
  } catch {
    return true;
  }
}

/** 只有 /console 要驗登入；matcher 另外收進來的公開路由（見下方 config）只做編碼檢查。 */
export function isConsolePath(pathname: string): boolean {
  return pathname === "/console" || pathname.startsWith("/console/");
}

/**
 * 後台閘門 — /console/* 一律需登入。（Next 16 起 middleware.ts 改名 proxy.ts，行為相同。）未登入 → 導去 /login 並帶 next 回跳。
 * 只驗簽章 cookie（jose，edge-safe），不查 DB；角色細分交給頁面層 guard.ts。
 * 這是邊界防禦；頁面 requireUser/requireRole 仍會再擋一次（縱深防禦）。
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (hasMalformedEncoding(pathname)) return new NextResponse("Bad Request", { status: 400 });
  if (pathname.startsWith("/ingest/")) return stripForIngest(req);
  if (!isConsolePath(pathname)) return NextResponse.next();

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySession(token) : null;

  if (!session) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  // /law、/meetings、/v 底下是公開的動態路由，收進來只為了擋解不開的 %XX（不驗登入）。
  matcher: ["/console", "/console/:path*", "/ingest/:path*", "/law/:path*", "/meetings/:path*", "/v/:path*"],
};
