/* =====================================================================
 * AssetLoader — 素材預先探測
 * ---------------------------------------------------------------------
 * 啟動時嘗試載入清單中的每張圖片，記錄「存在／不存在」。
 * 畫面層依結果決定顯示真圖或佔位畫面，因此永遠不會出現破圖。
 * ===================================================================== */
(function () {
  'use strict';

  const results = new Map(); // src -> true / false
  let basePath = 'assets/';

  /** 嘗試載入一張圖片；逾時或失敗都視為不存在 */
  function probe(url, timeout = 6000) {
    return new Promise((resolve) => {
      const img = new Image();
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), timeout);
      img.onload = () => finish(img.naturalWidth > 0);
      img.onerror = () => finish(false);
      img.src = url;
    });
  }

  /** 從素材清單收集所有 src */
  function collect(manifest) {
    const list = [];
    Object.values(manifest.backgrounds || {}).forEach((m) => list.push(m.src));
    Object.values(manifest.characters || {}).forEach((c) =>
      Object.values(c.poses || {}).forEach((p) => list.push(p.src))
    );
    Object.values(manifest.ui || {}).forEach((m) => list.push(m.src));
    return [...new Set(list)];
  }

  async function preloadAll(manifest) {
    basePath = manifest.basePath || 'assets/';
    const list = collect(manifest);
    await Promise.all(
      list.map(async (src) => results.set(src, await probe(basePath + src)))
    );
    const loaded = list.filter((s) => results.get(s)).length;
    return { total: list.length, loaded, missing: list.filter((s) => !results.get(s)) };
  }

  window.AssetLoader = {
    preloadAll,
    /** 該素材是否存在 */
    has: (src) => results.get(src) === true,
    /** 取得完整路徑 */
    url: (src) => basePath + src,
    /** 顯示用路徑 */
    path: (src) => basePath + src
  };
})();
