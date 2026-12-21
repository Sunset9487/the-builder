/* =====================================================================
 * main.js — 啟動與操作綁定
 * ---------------------------------------------------------------------
 * 1. 預先探測素材 → 2. 建立畫面與引擎 → 3. 綁定滑鼠／鍵盤 → 4. 顯示主選單
 * ===================================================================== */
(async function () {
  'use strict';

  const story = window.PROLOGUE;
  const assets = window.BUILDER_ASSETS;
  const stage = document.getElementById('stage');

  const stat = await window.AssetLoader.preloadAll(assets);
  if (stat.missing.length) {
    console.info('[構築者] 以下素材尚未提供，目前顯示佔位畫面：\n' +
      stat.missing.map((s) => '  ' + assets.basePath + s).join('\n'));
  }

  const view = new window.StageView(stage, assets, story);
  const engine = new window.VNEngine(story, view);
  view.applyUiFrames();
  view.buildTitleMenu(story.titleMenu);
  document.getElementById('boot').remove();
  const mission = window.MISSION_WORKSPACE;
  const records = new window.UnitRecords(mission);
  // 從任務頁返回時：略過開場標誌，直接顯示章節紀錄
  const fromMission = location.hash === '#records';
  let introPlayed = fromMission;

  /* ---------- 主選單 ---------- */
  function goTitle() {
    engine.stop();
    view.closeLog();
    view.closeSysMenu();
    view.hideFarewell();
    view.cancelModal();
    view.closeRecords();
    const saved = engine.getSavedProgress();
    let status = `素材 ${stat.loaded}／${stat.total} 已就緒`;
    if (stat.loaded < stat.total) status += '・其餘以佔位畫面顯示';
    if (saved) status += `　｜　存檔：Scene ${String(saved.scene + 1).padStart(2, '0')}`;
    else if (engine.isCompleted()) status += '　｜　序章已完成';
    if (records.count()) status += `　｜　單元完成 ${records.count()}／${records.total}`;
    view.showTitle({ hasSave: hasRecords(), status, intro: !introPlayed, brand: story.opening.brand });
    introPlayed = true;
  }

  /** 主選單 → 淡出 → 開始播放（序章字卡由劇情資料的 chapter 步驟負責） */
  function leaveTitleThen(fn) {
    view.fade('black', 0);
    view.r.title.classList.remove('is-on');   // 主選單本身淡出（.8 秒）
    setTimeout(() => { view.hideTitle(); fn(); }, 850);
  }

  async function startNew() {
    if (engine.getSavedProgress()) {
      const ok = await view.confirm('從頭開始會覆蓋目前的序章進度，確定嗎？', '從頭開始');
      if (!ok) return;
    }
    engine.clearProgress();
    leaveTitleThen(() => engine.play(0, 0));
  }

  /* ---------- 載入進度：序章與各單元的紀錄 ---------- */
  function hasRecords() { return !!engine.getSavedProgress() || engine.isCompleted() || records.hasAny(); }
  /** 單元要先看完序章才開放；已經玩過單元的也算 */
  const unitStatus = (i) => (engine.isCompleted() || records.hasAny() ? records.status(i) : 'locked');

  function openRecords() {
    const R = story.records;
    const p = engine.getSavedProgress();
    const day = (t) => { const d = new Date(t); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
    const pro = p ? 'playing' : engine.isCompleted() || records.hasAny() ? 'cleared' : 'open';
    const prologue = {
      id: 'prologue', no: `Scene ${String(p ? p.scene + 1 : 1).padStart(2, '0')}`, title: R.prologue[pro], sub: p ? story.scenes[p.scene].title : '',
      status: pro, label: R.status[pro], date: p && p.at ? day(p.at) : ''
    };
    const unit = (u, i) => {
      const st = unitStatus(i), t = records.clearedAt(i);
      return { id: i, no: R.unitNo.replace('{no}', u.no), title: u.title, sub: u.sub, status: st, label: R.status[st], date: st === 'cleared' && t ? day(t) : '' };
    };
    const chapters = R.chapters.concat(mission.chapters).map((c) => {
      if (!c.units) return { no: c.no, title: c.title, status: pro, label: R.status[pro], items: [prologue] };
      const items = mission.units.map(unit).slice(c.units[0], c.units[1] + 1);
      const n = items.filter((it) => it.status === 'cleared').length;
      const status = n === items.length ? 'cleared' : items.every((it) => it.status === 'locked') ? 'locked' : 'playing';
      return { no: c.no, title: c.title, status, label: status === 'locked' ? R.status.locked : R.count.replace('{n}', n).replace('{total}', items.length), items };
    });
    // 預設展開最後一個已開放的章節
    const last = chapters.reduce((k, c, i) => (c.status === 'locked' ? k : i), 0);
    view.openRecords(R.title, chapters, last);
  }

  async function pickRecord(id) {
    const R = story.records;
    if (id === 'prologue') {
      const p = engine.getSavedProgress();
      if (!p && !(await view.confirm(R.replay, '從頭觀看'))) return;
      view.closeRecords();
      leaveTitleThen(() => (p ? engine.play(p.scene, p.step) : engine.play(0, 0)));
      return;
    }
    const i = +id;
    if (unitStatus(i) === 'locked') {
      view.toast(i ? R.lockedUnit.replace('{no}', mission.units[i - 1].no) : R.lockedFirst);
      return;
    }
    view.closeRecords();
    leaveTitleThen(() => { window.location.href = `mission.html#unit=${i + 1}`; });
  }

  async function exitGame() {
    const ok = await view.confirm('要離開遊戲嗎？\n目前進度已自動保存。', '離開遊戲');
    if (!ok) return;
    view.hideTitle();
    view.showFarewell();
  }

  function openSysMenu() {
    if (!engine.running || view.isBlocking()) return;
    view.openSysMenu();
  }

  async function restartPrologue() {
    view.closeSysMenu();
    const wasAuto = engine.auto;
    engine.setAuto(false);
    const ok = await view.confirm('要重新開始序章嗎？\n目前進度會清除；已讀紀錄會保留，可以用 SKIP 快速跳過。', '重新開始');
    if (!ok) { engine.setAuto(wasAuto); return; }
    engine.clearProgress();
    engine.play(0, 0);
  }

  function toggleLog() {
    if (view.flags.log) { view.closeLog(); return; }
    if (view.flags.title || view.flags.end || view.flags.modal) return;
    view.openLog(engine.logEntries);
  }

  function toggleSkip() {
    if (!engine.running) return;
    if (!engine.skip && !engine.hasReadAny()) {
      view.toast('目前沒有已讀劇情可以跳過。');
      return;
    }
    engine.setSkip(!engine.skip);
  }

  /* ---------- 按鈕（以 data-act 統一處理） ---------- */
  const lockedMsg = (id) => (story.titleMenu.find((m) => m.id === id) || {}).locked || '尚未開放。';
  const actions = {
    'title-start': startNew,
    'title-load': openRecords,
    'records-close': () => view.closeRecords(),
    'record-chapter': (btn) => view.toggleRecordChapter(+btn.dataset.ch),
    record: (btn) => pickRecord(btn.dataset.id),
    'title-works': () => view.toast(lockedMsg('works')),
    'title-settings': () => view.toast(lockedMsg('settings')),
    'title-exit': exitGame,
    sysmenu: openSysMenu,
    resume: () => view.closeSysMenu(),
    'locked-settings': () => view.toast(lockedMsg('settings')),
    log: toggleLog,
    'log-close': () => view.closeLog(),
    auto: () => engine.running && engine.setAuto(!engine.auto),
    skip: toggleSkip,
    restart: restartPrologue,
    menu: goTitle,
    'end-menu': goTitle,
    'prep-cancel': () => view.closePrep(false),
    'prep-ok': () => {
      if (!document.getElementById('prep-checkbox').checked) return;
      view.closePrep(true);
    },
    learn: async () => {
      // 開始教學前：確認玩家已下載並開啟 Blender
      const ready = await view.openPrep(story.ending.prep);
      if (!ready) return;
      try { localStorage.setItem('builder.blender.ready.v1', String(Date.now())); } catch (e) { /* 忽略 */ }
      // 預留給下一階段的任務系統使用
      document.dispatchEvent(new CustomEvent('builder:start-mission', {
        detail: { mission: 'blender-workspace' }
      }));
    }
  };

  stage.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (btn) {
      e.stopPropagation();
      const fn = actions[btn.dataset.act];
      if (fn && !btn.disabled) fn(btn);
      return;
    }
    if (view.flags.farewell) { goTitle(); return; }
    if (view.flags.records && e.target.id === 'records') { view.closeRecords(); return; }
    // 點擊系統選單外側：關閉選單
    if (view.flags.sysmenu && e.target === view.r.sysmenu) { view.closeSysMenu(); return; }
    // 其他按鈕（終端卡片等）與視窗內的點擊不推進劇情
    if (e.target.closest('button, a, label, .log, .modal, .title, .end, .sysmenu')) return;
    engine.advance();
  });

  /* 滾輪向上開啟 LOG（視覺小說常見操作） */
  stage.addEventListener('wheel', (e) => {
    if (e.deltaY < 0 && engine.running && !view.isBlocking()) view.openLog(engine.logEntries);
  }, { passive: true });

  /* 右鍵關閉 LOG，避免跳出瀏覽器選單打斷遊戲 */
  stage.addEventListener('contextmenu', (e) => {
    if (view.flags.log) { e.preventDefault(); view.closeLog(); }
  });

  /* ---------- 鍵盤 ---------- */
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // 焦點在按鈕、勾選框或連結上時，Space／Enter 交給該元件本身處理
    const onButton = !!document.activeElement && ['BUTTON', 'INPUT', 'A'].includes(document.activeElement.tagName);
    switch (e.key) {
      case ' ':
      case 'Enter':
        if (onButton && (view.isBlocking() || engine.choice)) return; // 讓按鈕自行處理
        if (onButton) document.activeElement.blur();
        e.preventDefault();
        engine.advance();
        break;
      case 'Escape':
        if (view.flags.modal) view.cancelModal();
        else if (view.flags.records) view.closeRecords();
        else if (view.flags.prep) view.closePrep(false);
        else if (view.flags.log) view.closeLog();
        else if (view.flags.sysmenu) view.closeSysMenu();
        else openSysMenu();
        break;
      case 'l': case 'L':
        if (engine.running || view.flags.log) toggleLog();
        break;
      case 'a': case 'A':
        actions.auto();
        break;
      case 's': case 'S':
        toggleSkip();
        break;
      default:
    }
  });

  /* ---------- 任務：進入 Blender 練習環境 ---------- */
  const MISSION_PAGES = { 'blender-workspace': 'mission.html' };
  document.addEventListener('builder:start-mission', (e) => {
    const page = MISSION_PAGES[e.detail && e.detail.mission];
    if (!page) { view.toast(story.ending.pendingMessage, 3200); return; }
    view.fade('black', 600);
    setTimeout(() => { window.location.href = page; }, 650);
  });

  /* ---------- 引擎事件 ---------- */
  engine.on('mode', (m) => view.setModes(m));
  engine.on('toast', (msg) => view.toast(msg));
  engine.on('log', () => { if (view.flags.log) view.renderLog(engine.logEntries); });

  goTitle();
  if (fromMission && hasRecords()) {
    history.replaceState(null, '', location.pathname); // 重新整理時照常從開場開始
    openRecords();
  }
})();
