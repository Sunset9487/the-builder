/* =====================================================================
 * 《構築者 The Builder》序章 — 劇情與分鏡資料（純資料，不含邏輯）
 * ---------------------------------------------------------------------
 * 每個場景由 steps 陣列組成，引擎會依序執行。可用的步驟（do）：
 *
 *   bg       切換背景     { id, camera, fade, instant }
 *            camera: 'static' | 'pushIn'(緩慢推近) | 'panLeft' | 'panRight' | 'drift'
 *   camera   更換目前背景的鏡頭運動 { move }
 *   rain     雨景開關     { on, intensity(0~1) }
 *   glow     終端微光     { on }
 *   show     顯示角色／換表情 { who, pose, at:'left'|'center'|'right', anim, fade }
 *            anim: 'run' | 'walkIn' | 'settle' | 'lookBack' | 'enter' | 'sit'
 *   anim     只播放角色動作 { who, anim, ms }
 *   hide     隱藏角色     { who, fade }
 *   caption  畫面上方的分鏡動作提示（不需點擊）{ text, ms }
 *   say      台詞         { who, style:'monologue'|'dialogue'|'system', text }
 *   wait     等待         { ms }
 *   fade     全畫面淡入淡出 { to:'black'|'clear', ms }
 *   ui       特殊畫面     { name:'terminal'|'splash'|'viewport', show, ms, camera, onlyIfMissing }
 *   choice   等待玩家點擊終端上的軟體 { pick, hint }
 *   chapter  序章字卡（內容見下方 chapterCard）
 *   end      序章結束畫面
 *
 * 進度只會存在 say / choice 步驟，續玩時會自動重建該場景的畫面狀態。
 * ===================================================================== */
window.PROLOGUE = {
  meta: {
    title: '構築者',
    titleEn: 'THE BUILDER',
    chapter: '序章',
    chapterEn: 'PROLOGUE'
  },

  /* 開場與序章字卡 */
  opening: {
    brand: 'THE BUILDER',          // 開場標誌下方的文字
    tagline: '重新構築你的世界——'
  },
  chapterCard: {
    en: 'PROLOGUE',
    title: '序章',
    sub: '重新構築你的世界——'
  },

  /* 主選單按鈕：hotspots 對應 assets.js 的 title_screen；locked 代表尚未開放 */
  titleMenu: [
    { id: 'start',    label: '開始遊戲', icon: 'play' },
    { id: 'load',     label: '載入進度', icon: 'folder' },
    { id: 'works',    label: '作品集',   icon: 'cube',  locked: '作品集將在學習任務完成後開放。' },
    { id: 'settings', label: '設定',     icon: 'gear',  locked: '設定功能將在下一個版本加入。' },
    { id: 'exit',     label: '離開遊戲', icon: 'power' }
  ],

  /* 載入進度：章節下拉選單（單元名稱取自 mission_workspace.js）
     chapters 的 units 為該章包含的單元 [第一個, 最後一個]，從 0 起算；序章沒有 units */
  records: {
    title: '載入進度',
    chapters: [
      { no: '序章', title: '重新構築你的世界' },
      { no: '第一章', title: '認識 Blender 工作區', units: [0, 4] }
    ],
    count: '已完成 {n}／{total}',
    prologue: { open: '開始觀看', playing: '繼續觀看', cleared: '重新觀看' },
    unitNo: '單元 {no}',
    status: { cleared: '已完成', playing: '進行中', open: '可以開始', locked: '未解鎖' },
    lockedFirst: '完成序章後開放。',
    lockedUnit: '先完成單元 {no}，才會開放這個單元。',
    replay: '要重新觀看序章嗎？\n單元的完成紀錄會保留。'
  },

  settings: {
    textSpeed: 42 // 每個字的顯示間隔（毫秒）
  },

  /* 角色名稱集中管理：正式命名後只需改這裡 */
  characters: {
    protagonist: { name: '主角' }
  },

  scenes: [
    /* ------------------------------------------------------------- */
    {
      id: 's01',
      title: '雨夜逃亡',
      steps: [
        // 序章字卡（續玩時不會重播）
        { do: 'chapter' },

        // 分鏡 1：城市遠景＋緩慢推近
        { do: 'bg', id: 'city_rain', camera: 'pushIn', instant: true },
        { do: 'rain', on: true, intensity: 1 },
        { do: 'fade', to: 'clear', ms: 1800 },
        { do: 'wait', ms: 900 },
        { do: 'say', who: 'protagonist', style: 'monologue', text: '……不能再待在這裡了。' },

        // 分鏡 2：主角奔跑＋輕微水平移動
        { do: 'bg', id: 'city_rain', camera: 'panLeft', fade: 700 },
        { do: 'show', who: 'protagonist', pose: 'alert', at: 'center', anim: 'run', fade: 500 },
        { do: 'say', who: 'protagonist', style: 'monologue', text: '必須先離開這座城市。' },

        // 分鏡 3：回頭確認後方，畫面逐漸淡出
        { do: 'show', who: 'protagonist', pose: 'back', anim: 'lookBack', fade: 200 },
        { do: 'wait', ms: 1500 },
        { do: 'fade', to: 'black', ms: 2000 },
        { do: 'wait', ms: 500 }
      ]
    },

    /* ------------------------------------------------------------- */
    {
      id: 's02',
      title: '抵達陌生城市',
      steps: [
        // 分鏡 1：城市遠景＋緩慢淡入
        { do: 'bg', id: 'city_arrival', camera: 'drift', instant: true },
        { do: 'rain', on: true, intensity: 0.3 },
        { do: 'fade', to: 'clear', ms: 2800 },
        { do: 'wait', ms: 900 },

        // 分鏡 2：主角背影出現在街道
        { do: 'show', who: 'protagonist', pose: 'back', at: 'center', anim: 'walkIn', fade: 1200 },
        { do: 'say', who: 'protagonist', style: 'monologue', text: '總算……暫時安全了。' },

        // 分鏡 3：主角停下腳步
        { do: 'anim', who: 'protagonist', anim: 'settle', ms: 700 },
        { do: 'say', who: 'protagonist', style: 'monologue', text: '接下來，只能靠自己了。' },
        { do: 'fade', to: 'black', ms: 1800 },
        { do: 'wait', ms: 400 }
      ]
    },

    /* ------------------------------------------------------------- */
    {
      id: 's03',
      title: '臨時住所',
      steps: [
        // 分鏡 1：進入房間、放下背包、坐到桌前
        { do: 'bg', id: 'apartment', camera: 'static', instant: true },
        { do: 'fade', to: 'clear', ms: 1200 },
        { do: 'show', who: 'protagonist', pose: 'normal', at: 'center', anim: 'enter', fade: 700 },
        { do: 'wait', ms: 500 },
        { do: 'caption', text: '放下背包，坐到桌前。', ms: 2200 },
        { do: 'show', who: 'protagonist', pose: 'thinking', anim: 'sit', fade: 300 },
        { do: 'say', who: 'protagonist', style: 'dialogue', text: '帳號已經不能用了……' },

        // 分鏡 2：開啟隨身終端
        { do: 'caption', text: '開啟隨身終端。', ms: 1800 },
        { do: 'show', who: 'protagonist', pose: 'terminal', anim: 'settle', fade: 300 },
        { do: 'glow', on: true },
        { do: 'say', who: 'protagonist', style: 'dialogue', text: '以前累積的作品、資源，現在也都拿不回來了。' },
        { do: 'fade', to: 'black', ms: 1200 }
      ]
    },

    /* ------------------------------------------------------------- */
    {
      id: 's04',
      title: '確認剩餘資源',
      steps: [
        { do: 'bg', id: 'terminal', camera: 'static', instant: true },
        { do: 'glow', on: true },
        { do: 'fade', to: 'clear', ms: 1000 },
        { do: 'say', who: 'protagonist', style: 'dialogue', text: '先確認一下，現在還剩下什麼能用。' },
        { do: 'ui', name: 'terminal', ms: 1400 },
        { do: 'say', who: 'protagonist', style: 'dialogue', text: '……Blender？' },
        // 玩家操作：點擊 Blender 圖示
        { do: 'choice', pick: 'blender', hint: '點擊終端上的 Blender 圖示以啟動。' },
        { do: 'fade', to: 'black', ms: 900 }
      ]
    },

    /* ------------------------------------------------------------- */
    {
      id: 's05',
      title: '重新開始',
      steps: [
        { do: 'bg', id: 'blender_workspace', camera: 'static', instant: true },
        { do: 'ui', name: 'splash', instant: true },
        { do: 'fade', to: 'clear', ms: 700 },
        { do: 'ui', name: 'splash', ms: 2600 },            // 啟動畫面（進度條）
        { do: 'ui', name: 'viewport', camera: 'pushIn', onlyIfMissing: 'blender_workspace' },
        { do: 'ui', name: 'splash', show: false, ms: 700 },
        { do: 'wait', ms: 900 },
        { do: 'say', who: 'protagonist', style: 'dialogue', text: '雖然跟以前的系統差很多，不過至少還能使用。' },
        { do: 'say', who: 'protagonist', style: 'dialogue', text: '看來只能先從最基本的東西重新做起了。' },
        { do: 'end' }
      ]
    }
  ],

  /* 特殊畫面的內容（文字與清單），與畫面程式分離 */
  ui: {
    terminal: {
      title: 'PERSONAL TERMINAL',
      subtitle: '可用資源確認',
      apps: [
        { id: 'nexus',   name: 'NEXUS ID',       desc: '雲端帳號・已停用',         status: 'disabled', icon: 'id' },
        { id: 'atelier', name: 'ATELIER STUDIO', desc: '創作套件・授權綁定帳號',   status: 'disabled', icon: 'grid' },
        { id: 'vault',   name: 'VAULT',          desc: '作品資料庫・無法存取',     status: 'disabled', icon: 'vault' },
        { id: 'forge',   name: 'FORGE RENDER',   desc: '算圖服務・已停用',         status: 'disabled', icon: 'bolt' },
        { id: 'synapse', name: 'SYNAPSE',        desc: '輔助工具・已停用',         status: 'disabled', icon: 'node' },
        { id: 'blender', name: 'Blender',        desc: '開源 3D 創作軟體・本機可用', status: 'available', icon: 'cube' }
      ]
    },
    splash: {
      title: 'Blender',
      status: '正在啟動…',
      note: '啟動畫面（示意）'
    }
  },

  ending: {
    title: '構築者',
    titleEn: 'The Builder',
    mission: '第一個任務：認識 Blender 工作區',
    button: '開始學習',
    pendingMessage: '「第一個任務」將在下一個開發階段加入。',

    /* 開始教學前的準備確認：必須勾選才能開始 */
    prep: {
      title: '教學提示',
      text: '接下來的任務需要在你的電腦上操作 Blender。\n請先下載並開啟軟體，再開始教學。',
      check: '我已經下載 Blender，並已開啟軟體',
      linkLabel: '前往 Blender 官方網站下載',
      url: 'https://www.blender.org/download/',
      note: 'Blender 是免費的開源軟體。手機與平板無法使用，請改用電腦。',
      cancel: '稍後再說',
      ok: '開始教學'
    }
  }
};
