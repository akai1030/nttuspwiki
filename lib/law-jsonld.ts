/**
 * 法規頁給搜尋引擎和 AI 讀的結構化資料（schema.org Legislation）：這是哪一部法規、編號、最近修正日、在網站的哪一層。
 *
 * 資料保真：只放頁面上看得到的事實。修正日期只在「法規資料」和「沿革最新一筆」一致時才寫，
 * 對不上就整個不寫（不替議會判斷哪一個對）。純函式、不連資料庫。
 */
export interface LawLdInput {
  siteUrl: string;
  number: string;
  name: string;
  description: string;
  /** 法規資料的現行版日期 */
  currentDate: Date | null;
  /** 同一個日期的民國寫法（lib/format.ts 的 formatROC），用來跟沿革比 */
  currentRoc: string | null;
  /** 沿革最新一筆的民國日期 */
  latestAmendmentRoc: string | null;
}

export function lawJsonLd(law: LawLdInput) {
  const url = `${law.siteUrl}/law/${encodeURIComponent(law.number)}`;
  const dateAgrees = law.latestAmendmentRoc === null || law.latestAmendmentRoc === law.currentRoc;
  const version = law.currentDate && dateAgrees ? law.currentDate.toISOString().slice(0, 10) : null;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Legislation",
        "@id": `${url}#law`,
        name: law.name,
        legislationIdentifier: law.number,
        description: law.description,
        inLanguage: "zh-Hant-TW",
        ...(version ? { legislationDateVersion: version } : {}),
        url,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "法規總覽", item: `${law.siteUrl}/law` },
          { "@type": "ListItem", position: 2, name: law.name, item: url },
        ],
      },
    ],
  };
}

/** 放進 <script> 的字串：把 < 換掉，內容裡就算有 </script> 也不會提早結束標籤 */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
