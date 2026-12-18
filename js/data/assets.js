/* =====================================================================
 * 《構築者 The Builder》序章 — 素材清單（純資料，不含邏輯）
 * ---------------------------------------------------------------------
 * - 所有路徑都相對於 assets/ 資料夾。
 * - 檔案不存在時，遊戲會自動顯示「有辨識度的佔位畫面」，不會破圖。
 * - 之後只要把正式圖片放到對應路徑，重新整理頁面即可替換，不需改程式。
 * ===================================================================== */
window.BUILDER_ASSETS = {
  basePath: 'assets/',

  /* ---------- 背景（建議 1920×1080 JPG） ---------- */
  backgrounds: {
    city_rain: {
      src: 'backgrounds/city_rain.jpg',
      label: '未來都市・雨夜',
      hint: '紫藍霓虹、雨夜、高樓遠景',
      motif: 'city',
      tint: ['#2a1660', '#0a0d26']
    },
    city_arrival: {
      src: 'backgrounds/city_arrival.jpg',
      label: '陌生城市的街道',
      hint: '較冷的藍色調、霓虹較少、雨勢漸小',
      motif: 'city',
      tint: ['#12284a', '#070b18']
    },
    apartment: {
      src: 'backgrounds/apartment.jpg',
      label: '臨時住所',
      hint: '小型未來風格住所，昏暗室內與窗外城市光',
      motif: 'room',
      tint: ['#231a3a', '#0b0a14']
    },
    terminal: {
      src: 'backgrounds/terminal.jpg',
      label: '臨時住所・桌面',
      hint: '桌面與隨身終端，終端螢幕發出微光',
      motif: 'desk',
      tint: ['#1b2040', '#08080f']
    },
    blender_workspace: {
      src: 'backgrounds/blender_workspace.jpg',
      label: '電腦工作桌與 Blender 畫面',
      hint: '若放入實際截圖，將取代程式繪製的預設立方體畫面',
      motif: 'screen',
      tint: ['#26262e', '#121216']
    }
  },

  /* ---------- 角色立繪（建議去背 PNG，直式約 2:3） ---------- */
  characters: {
    protagonist: {
      poses: {
        normal:   { src: 'characters/protagonist_normal.png',   label: '一般' },
        alert:    { src: 'characters/protagonist_alert.png',    label: '警戒／回頭' },
        thinking: { src: 'characters/protagonist_thinking.png', label: '思考' },
        back:     { src: 'characters/protagonist_back.png',     label: '背影／回眸' },
        terminal: { src: 'characters/protagonist_terminal.png', label: '操作終端' }
      }
    }
  },

  /* ---------- UI 外框（選用；不存在時使用 CSS 面板） ---------- */
  ui: {
    dialogue_frame: { src: 'ui/dialogue_frame.png', label: '對話框外框' },
    system_panel:   { src: 'ui/system_panel.png',   label: '系統面板外框' },

    /* 遊戲主畫面（標題與按鈕已畫在圖上）。
       hotspots 是按鈕在圖上的位置（左、上、寬、高，單位 %），
       程式會在這些位置放上可點擊的透明按鈕與發光效果。
       換成沒有按鈕的純背景圖時，把 hotspots 設為 null，選單會改由程式繪製。 */
    title_screen: {
      src: 'ui/title_screen.jpg',
      label: '遊戲主畫面',
      titleArea: [1.8, 4.3, 33.2, 20.7],
      hotspots: {
        start:    [5.56, 32.94, 26.74, 7.44],
        load:     [5.26, 41.76, 24.94, 7.23],
        works:    [4.78, 50.48, 23.62, 7.12],
        settings: [4.37, 59.09, 22.37, 7.01],
        exit:     [3.95, 67.80, 21.17, 7.01]
      }
    }
  }
};
