# CLAUDE.md — 《構築者 The Builder》序章

給 Claude Code 的專案說明。回覆與程式註解一律使用**繁體中文**。

## 專案是什麼

遊戲《構築者 The Builder》的序章：**視覺小說 × Blender 任務導向學習**。
目前是可在瀏覽器完整遊玩的 HTML 原型：開場標誌 → 主畫面 → 序章字卡 → 五個場景 → 結束畫面 → 開始教學前確認 Blender。

不是 RPG：沒有角色移動、地圖探索或戰鬥。**不要加入尚未規劃的系統**（RPG、戰鬥、複雜任務系統），新功能先跟使用者確認範圍。

## 執行

- 直接用瀏覽器開 `index.html` 即可（`file://` 可用，因為沒有 ES module、沒有 fetch）。
- 或：`python3 -m http.server 8000` 後開 `http://localhost:8000`。
- 沒有建置步驟、沒有 npm 套件。**維持原生 HTML／CSS／JS，避免引入套件。**

## 架構

```
index.html            圖層骨架＋共用 SVG 圖示（<symbol id="i-xxx">，以 <use href="#i-xxx"> 引用）
css/style.css         所有樣式
js/data/assets.js     素材清單（路徑、佔位說明、主畫面按鈕熱區）   ← 純資料
js/data/story.js      劇情、分鏡、主選單項目、字卡、結尾、教學準備視窗 ← 純資料
js/engine/loader.js   AssetLoader：啟動時探測圖片是否存在
js/engine/rain.js     RainFX：Canvas 雨景
js/engine/view.js     StageView：只負責畫面（背景、角色、對話框、終端、選單、LOG…）
js/engine/engine.js   VNEngine：流程（逐字、推進、AUTO、SKIP、LOG、存檔、可取消的等待）
js/engine/records.js  UnitRecords：單元完成紀錄與解鎖（主選單「載入進度」與任務頁共用）；章節分組在 mission_workspace.js 的 chapters
js/main.js            啟動、按鈕（data-act）、鍵盤、滑鼠綁定
assets/               圖片；reference/ 只是參考圖，程式不讀取
tools/playtest.py     自動遊玩測試（選用，需要 Playwright）

mission.html                 第一個任務「認識 Blender 工作區」（序章結尾按「開始學習」後進入）
css/mission.css              任務頁樣式（.fb-* 簡化版 Blender／.mg-* 導覽）
js/data/mission_workspace.js 任務台詞、單元、任務條件、介面提示文字   ← 純資料
js/mission/mini3d.js         迷你 3D 數學與軌道攝影機（Z 軸朝上，同 Blender）
js/mission/viewport.js       3D 視窗繪製（Canvas 2D）與點選
js/mission/meshops.js        擠出／內嵌／倒角／環切的網格運算（純計算，結果比對過 Blender 5.3）
js/mission/meshtools.js      上述四個工具的操作流程（E、I、Ctrl+B、Ctrl+R、把手、面板）
js/mission/modifiers.js      修改器運算：鏡像、陣列、倒角、細分、實體化（純計算，和 Blender 5.3 比對過）
js/mission/panels.js         屬性編輯器分頁：修改器與材質面板、色輪、第二三章的練習場景（SCENES）
js/mission/icons.js          介面用簡化圖示（非 Blender 原始圖示）
js/mission/blender.js        FakeBlender：介面、狀態、G/R/S、Tab、1/2/3、Ctrl+Z、選單、存檔匯出（模擬）
js/mission/guide.js          MissionGuide：對話框、標示框、任務清單；監聽 FakeBlender 事件判斷完成
```

任務頁網址加 `#unit=2` 可直接從某單元開始（主選單「載入進度」也用它；直接輸入網址可略過解鎖，方便測試）。新增任務條件：事件名稱見 `blender.js` 開頭註解，狀態條件加在 `guide.js` 的 `STATES`。

### 重要慣例

- **劇情與程式分離**：台詞、分鏡、選單文字都放 `story.js`；素材路徑放 `assets.js`。不要把文字寫死在 view/engine。
- **步驟類型**：`story.js` 開頭註解列出所有 `do:` 類型（bg, camera, rain, glow, show, anim, hide, caption, say, wait, fade, ui, choice, chapter, end）。新增類型時：在 `engine.js` 的 `exec()` 加 case，**同時處理 `instant` 模式**（續玩時會用 instant 重建場景狀態，不可等待）。
- **存檔只存在 `say` / `choice` 步驟**。續玩會從場景開頭以 instant 重播到存檔點。
- **取消機制**：所有等待都透過 `engine.track()` / `engine.sleep()`，`engine.stop()` 會拒絕全部等待中的 Promise（`Cancelled`）。新的等待不要直接用 `setTimeout` + Promise。
- **阻擋推進**：有視窗開著時 `view.isBlocking()` 為 true；新增覆蓋視窗要在 `view.flags` 加旗標並納入 `isBlocking()`。
- **按鈕**：用 `data-act="名稱"`，在 `main.js` 的 `actions` 物件加處理函式。
- **尺寸單位**：舞台是 16:9、`container-type: inline-size`，內部尺寸一律用 `cqw`。
- **圖層順序**：見 `style.css` 開頭的 z-index 清單。
- **視窗**：不要用 `alert/confirm/prompt`（在 claude.ai 預覽中會被擋），用 `view.confirm()`。
- **localStorage**：一律 try/catch。鍵名帶版本：
  - `builder.prologue.progress.v1` 進度｜`builder.prologue.read.v1` 已讀台詞（SKIP 用）
  - `builder.prologue.completed.v1` 序章完成｜`builder.blender.ready.v1` 玩家確認過已開啟 Blender
  - `builder.mission.workspace.v1` 單元紀錄（目前單元、各單元完成時間），一律透過 `records.js` 讀寫
  - 劇情結構大改導致舊存檔對不上時，把 `engine.js` 的 `v1` 改成 `v2`。
- **素材缺少時**一定顯示有辨識度的佔位畫面（標示檔名與路徑），不可破圖。
- **不要自行生成不符合角色設定的圖片**。角色外觀以 `assets/reference/character_sheet.png` 為準。

## 美術方向

日系科幻動畫、未來都市、紫藍霓虹、雨夜。介面依 `assets/reference/ui_design_sheet.png` 重製：
切角面板（`--shape`，左上與右下切角）、紫色互動色、青藍系統提示色、黑色半透明面板。簡潔，不要過度特效。

主要色：背景 `#120e1c`｜面板 `#4b2a9e`｜高亮 `#8b3dff`｜系統 `#6ee7ff`｜文字 `#cdbdf7`

對話樣式：一般對話（無引號）／內心獨白 `monologue`（（ ）括號＋聲紋）／系統 `system`（青藍＋驚嘆號）／重要對話 `important`（三角標記，已有樣式尚未使用）。

## 角色

主角名稱暫定「主角」，改 `story.js` 的 `characters.protagonist.name`。
立繪（已去背，1000×1500，腳底貼齊底邊）：

| pose | 檔案 | 用途 |
|---|---|---|
| normal | protagonist_normal.png | 自然站姿 |
| alert | protagonist_alert.png | 手握背包肩帶，奔跑 |
| back | protagonist_back.png | 回眸／背影 |
| thinking | protagonist_thinking.png | 雙手抱胸 |
| terminal | protagonist_terminal.png | 操作隨身終端 |

## 主畫面

`assets/ui/title_screen.jpg` 是完整設計圖（標題與按鈕畫在圖上）。程式在 `assets.js` 的 `title_screen.hotspots` 位置放透明按鈕＋發光效果。
改圖或按鈕位置時要重新量測熱區（%）。若換成純背景圖，把 `hotspots` 設為 `null`，選單會改由程式繪製。

## 目前狀態與待辦

- [ ] **五張場景背景尚未提供**（`assets/backgrounds/` 下的 city_rain / city_arrival / apartment / terminal / blender_workspace .jpg），目前顯示佔位畫面。
- [ ] 主選單「作品集」「設定」、系統選單「遊戲設定」為鎖定狀態（點擊顯示尚未開放）。
- [x] 第一個任務「認識 Blender 工作區」單元 1–5 已做成網頁內的練習環境（單元 3 為基本模型；單元 1 含檢視模式，單元 2 含聚焦與 3D 游標；單元 5 為擠出、內嵌、環切、倒角）（`mission.html`）。
- [x] 第二章「修改器」單元 6–8、第三章「材質」單元 9–10。Blender 5.3 的 Array 是新版（Shape／Count／Offset Method），舊版叫 Array (Legacy)。
- [ ] 結束畫面的教學準備視窗仍寫「需要開啟 Blender」，單元 1–5 其實不需要，文字待調整。
- [ ] Scene 05 的 Blender 啟動畫面與預設立方體是 CSS 示意；放入 `blender_workspace.jpg` 後會改用截圖。
- 音樂與音效尚未加入。

## 測試

修改後至少跑一次完整流程：

```bash
pip install playwright && playwright install chromium   # 第一次
python3 -m http.server 8765 &
python3 tools/playtest.py http://localhost:8765/index.html
```

腳本會從開場跑到結束畫面、測試教學準備視窗，並把截圖存到 `tools/shots/`。缺少素材造成的 404 是正常的。
