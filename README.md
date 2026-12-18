# 《構築者 The Builder》序章 — 視覺小說原型

用瀏覽器打開 `index.html` 就能玩，不需要安裝套件，也不需要伺服器。
用 Claude Code 繼續開發時，專案規則與待辦請看 `CLAUDE.md`。

流程：開場標誌 → 主畫面 → 序章字卡 → Scene 01–05 → 結束畫面 → 開始教學前確認已開啟 Blender。

## 資料夾結構

```
index.html               頁面骨架（圖層、對話框、選單）
css/style.css            所有樣式（配色取自角色設定圖）
js/data/story.js         ★ 劇情與分鏡（改台詞、調節奏都在這裡）
js/data/assets.js        ★ 素材清單（檔名、佔位說明）
js/engine/loader.js      素材探測：檔案不存在就顯示佔位畫面
js/engine/rain.js        雨景（Canvas）
js/engine/view.js        畫面層：背景、角色、對話框、終端、LOG…
js/engine/engine.js      流程層：逐字、推進、AUTO、SKIP、存檔
js/main.js               啟動與滑鼠／鍵盤綁定
tools/playtest.py        自動遊玩測試（選用，需要 Playwright）
assets/                  圖片素材（放進來就會自動取代佔位畫面）
```

## 放入素材

依下列路徑放入檔案後，重新整理頁面就會套用，不需要改程式：

| 路徑 | 用途 | 建議規格 |
|---|---|---|
| `assets/backgrounds/city_rain.jpg` | Scene 01 雨夜都市 | 1920×1080 |
| `assets/backgrounds/city_arrival.jpg` | Scene 02 陌生城市 | 1920×1080 |
| `assets/backgrounds/apartment.jpg` | Scene 03 臨時住所 | 1920×1080 |
| `assets/backgrounds/terminal.jpg` | Scene 04 桌面 | 1920×1080 |
| `assets/backgrounds/blender_workspace.jpg` | Scene 05 工作桌與 Blender 畫面（放入後會取代程式繪製的預設立方體） | 1920×1080 |
| `assets/characters/protagonist_normal.png` | 一般（已提供） | 去背 PNG，直式 2:3 |
| `assets/characters/protagonist_alert.png` | 奔跑（已提供） | 同上 |
| `assets/characters/protagonist_thinking.png` | 思考（已提供） | 同上 |
| `assets/characters/protagonist_back.png` | 回眸／背影（已提供） | 同上 |
| `assets/characters/protagonist_terminal.png` | 操作終端（已提供） | 同上 |
| `assets/ui/title_screen.jpg` | 遊戲主畫面（已提供，按鈕熱區設定在 assets.js） | 16:9 |
| `assets/ui/dialogue_frame.png` | 對話框外框（選用） | 約 1690×260 |
| `assets/ui/system_panel.png` | 終端面板外框（選用） | 約 1190×560 |

角色立繪必須是**去背 PNG**，人物腳底貼齊圖片底邊。
`assets/reference/` 放的是角色設定圖與立繪參考，遊戲不會讀取。

## 操作

- 點擊畫面或對話框、Space、Enter：推進劇情；逐字顯示中再點一次會直接顯示整句
- `L` 或滾輪向上：LOG｜`A`：AUTO｜`S`：SKIP（只跳過已讀台詞）
- MENU 或 Esc：系統選單（繼續遊戲／重新開始序章／返回主選單）。進度自動保存

## 修改劇情

編輯 `js/data/story.js` 即可，檔案開頭有所有步驟類型的說明。
角色名稱目前是「主角」，正式命名後改 `characters.protagonist.name`。

## 存檔（localStorage）

- `builder.prologue.progress.v1`：目前進度
- `builder.prologue.read.v1`：已讀台詞（SKIP 用）
- `builder.prologue.completed.v1`：是否已完成序章

如果劇情大幅改動，導致舊存檔對不上，把 `engine.js` 裡的 `v1` 改成 `v2`，舊存檔就會作廢。

## 預留介面

按下「開始學習」會發出 `builder:start-mission` 事件，之後的任務系統可以直接監聽：

```js
document.addEventListener('builder:start-mission', (e) => {
  console.log(e.detail.mission); // 'blender-workspace'
});
```
