import { copy } from "@/lib/copy";
import { versionLabel, versionShort } from "@/lib/version";

/**
 * SiteFooter — 全站頁尾：中文站名 + 版本 + EN 版權（mono, tnum）；下一行是網站使用分析的說明、更新紀錄與開放原始碼連結。
 * 公開頁只顯示版本號；detailed（後台）才加 commit 短碼與建置時間（lib/version.ts）。
 */
export function SiteFooter({ detailed = false }: { detailed?: boolean } = {}) {
  const version = detailed ? versionLabel() : versionShort();
  return (
    <footer className="border-t border-line py-12">
      <div className="mx-auto flex max-w-wrap flex-wrap items-center justify-between gap-3 px-wrap-sm hero:px-wrap">
        <span className="font-sans text-code text-meta">{copy.foot.zh}</span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {version ? (
            <span
              title={detailed ? copy.foot.versionHint : undefined}
              className="font-mono text-[11.5px] tracking-wide text-meta tnum"
            >
              {version}
            </span>
          ) : null}
          <span className="font-mono text-[11.5px] tracking-wide text-meta tnum">{copy.foot.en}</span>
        </div>
        {/* 這兩個連結夾在說明文字裡、跟旁邊的字只差顏色（對比 1.25:1），要常駐底線才分得出是連結（WCAG 1.4.1）。 */}
        <p className="w-full font-sans text-caption text-meta">
          {copy.foot.analytics}
          <a href="/updates" className="ml-2 whitespace-nowrap text-accent underline underline-offset-2 hover:no-underline">
            {copy.foot.updates}
          </a>
          <a href="/open-source" className="ml-2 whitespace-nowrap text-accent underline underline-offset-2 hover:no-underline">
            {copy.foot.openSource}
          </a>
        </p>
      </div>
    </footer>
  );
}
