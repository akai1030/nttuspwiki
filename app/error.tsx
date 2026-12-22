"use client";

import { useEffect } from "react";
import { copy } from "@/lib/copy";

const t = copy.errorPage;

/**
 * 頁面出錯時（多半是資料庫暫時連不上）顯示的畫面。沒有這個檔時 Next 會給英文的內建錯誤頁，沒有回站內的路。
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto max-w-reader px-wrap-sm py-section-sm hero:px-wrap hero:py-section">
      <h1 className="font-serif text-h2">{t.title}</h1>
      <p className="mt-4 font-sans text-lede text-lede-ink">{t.body}</p>
      <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 font-sans text-body">
        <li>
          <button type="button" onClick={reset} className="text-accent hover:underline">
            {t.retry}
          </button>
        </li>
        <li>
          <a href="/" className="text-accent hover:underline">
            {t.toHome}
          </a>
        </li>
      </ul>
    </main>
  );
}
