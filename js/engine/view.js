/* =====================================================================
 * StageView — 畫面層
 * ---------------------------------------------------------------------
 * 只負責「把狀態畫到畫面上」：背景、角色、雨景、對話框、終端、
 * Blender 示意畫面、LOG、結束畫面、主選單與確認視窗。
 * 劇情流程（何時切換、等待點擊）由 VNEngine 控制。
 * ===================================================================== */
(function () {
  'use strict';

  /** 文字跳脫，避免資料內容被當成 HTML */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** 角色站位 */
  const POSITIONS = { left: '28%', center: '50%', right: '72%' };

  /** 角色動作對應的 CSS class：a = 整體動作，b = 步伐上下擺動 */
  const CHAR_ANIMS = {
    run:      { a: '',            b: 'bob-fast' },
    walkIn:   { a: 'a-walkIn',    b: 'bob-slow' },
    settle:   { a: '',            b: '' },
    lookBack: { a: 'a-lookBack',  b: '' },
    enter:    { a: 'a-enter',     b: '' },
    sit:      { a: 'a-sit',       b: '' },
    fadeIn:   { a: '',            b: '' }
  };

  /** 終端卡片用的簡單圖示（自繪，非任何品牌標誌） */
  const ICONS = {
    id:    '<circle cx="12" cy="9" r="3.5"/><path d="M5 20c1.2-3.6 4-5 7-5s5.8 1.4 7 5"/>',
    grid:  '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    vault: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M12 9v-1M12 16v-1"/>',
    bolt:  '<path d="M13 3 6 13h5l-1 8 7-10h-5z"/>',
    node:  '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.3 11 15.7 7M8.3 13l7.4 4"/>',
    cube:  '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M12 12 20 7.5M12 12 4 7.5M12 12v9"/>'
  };

  class StageView {
    constructor(stage, assets, story) {
      this.stage = stage;
      this.assets = assets;
      this.story = story;
      const $ = (id) => document.getElementById(id);
      this.r = {
        bg: $('layer-bg'), chars: $('layer-chars'), rain: $('layer-rain'),
        glow: $('layer-glow'), ui: $('layer-ui'), caption: $('caption'),
        label: $('scene-label'), dlg: $('dialogue'), dlgName: $('dlg-name'),
        dlgNameText: $('dlg-name-text'), dlgChip: $('dlg-name-chip'),
        dlgText: $('dlg-text'), quick: $('quickmenu'), fade: $('layer-fade'),
        toast: $('toast'), log: $('log'), logList: $('log-list'),
        end: $('end'), title: $('title'), modal: $('modal'),
        modalText: $('modal-text'), modalOk: $('modal-ok'), modalCancel: $('modal-cancel'),
        modalX: $('modal-x'), modalTitle: $('modal-title'), nameUse: $('dlg-name-use'),
        chapter: $('chapter'), sysmenu: $('sysmenu'), farewell: $('farewell'),
        titleImg: $('title-img'), titleMenu: $('title-menu'), intro: $('intro')
      };
      this.rain = new window.RainFX(this.r.rain);
      this.titleRain = new window.RainFX($('title-rain'));
      this.chars = new Map();
      this.currentBg = null;
      this.flags = { log: false, modal: false, title: false, end: false, sysmenu: false, farewell: false, prep: false, records: false };
      this.timers = new Set();
    }

    /* ============ 共用工具 ============ */
    el(tag, cls, html) {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (html != null) n.innerHTML = html;
      return n;
    }
    later(fn, ms) {
      const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms);
      this.timers.add(t);
    }
    /** 有視窗蓋在畫面上時，不接受推進劇情 */
    isBlocking() {
      const f = this.flags;
      return f.log || f.modal || f.title || f.end || f.sysmenu || f.farewell || f.prep || f.records;
    }

    /** 若 UI 外框圖片存在就套用，否則保留 CSS 面板 */
    applyUiFrames() {
      const f = this.assets.ui.dialogue_frame;
      if (f && window.AssetLoader.has(f.src)) {
        this.r.dlg.classList.add('has-frame');
        this.r.dlg.style.backgroundImage = `url("${window.AssetLoader.url(f.src)}")`;
      }
    }

    /* ============ 重設 ============ */
    /** 完全清空舞台（回主選單時使用） */
    resetStage() {
      this.timers.forEach(clearTimeout);
      this.timers.clear();
      this.r.chars.replaceChildren();
      this.chars.clear();
      this.r.ui.replaceChildren();
      this.terminal = this.splash = this.viewport = null;
      this.r.caption.classList.remove('is-on');
      this.setGlow(false, true);
      this.rain.set(false, 1, true);
      this.hideDialogue(true);
      this.hideEnd();
      this.hideChapter(true);
      this.r.label.classList.remove('is-on');
      this.r.quick.classList.add('is-hidden');
    }

    /** 每個場景開始時呼叫：清空角色與特殊畫面，並以黑幕開場 */
    resetScene(scene, index) {
      this.resetStage();
      this.fade('black', 0);
      this.r.quick.classList.remove('is-hidden');
      const no = String(index + 1).padStart(2, '0');
      this.r.label.innerHTML = `<b>SCENE ${no}</b><span>${esc(scene.title)}</span>`;
      this.r.label.classList.remove('is-on');
      void this.r.label.offsetWidth;
      this.r.label.classList.add('is-on');
    }

    /** 重播場景標籤（序章字卡結束後使用） */
    replaySceneLabel() {
      this.r.label.classList.remove('is-on');
      void this.r.label.offsetWidth;
      this.r.label.classList.add('is-on');
    }

    /* ============ 序章字卡 ============ */
    showChapter(cfg) {
      const c = this.r.chapter;
      c.querySelector('.chapter-en').textContent = cfg.en || '';
      c.querySelector('.chapter-title').textContent = cfg.title || '';
      c.querySelector('.chapter-sub').textContent = cfg.sub || '';
      c.hidden = false;
      void c.offsetWidth;
      c.classList.add('is-on');
    }
    hideChapter(instant) {
      const c = this.r.chapter;
      c.classList.remove('is-on');
      if (instant) c.hidden = true;
      else setTimeout(() => { if (!c.classList.contains('is-on')) c.hidden = true; }, 950);
    }

    /* ============ 背景 ============ */
    placeholderBg(meta) {
      const ph = this.el('div', `ph ph-bg motif-${meta.motif || 'none'}`);
      ph.style.setProperty('--ph-a', (meta.tint && meta.tint[0]) || '#1d1538');
      ph.style.setProperty('--ph-b', (meta.tint && meta.tint[1]) || '#08080f');
      ph.innerHTML = `
        <div class="ph-motif"></div>
        <div class="ph-card">
          <div class="ph-tag">BACKGROUND ・ 背景佔位</div>
          <div class="ph-title">${esc(meta.label)}</div>
          <div class="ph-hint">${esc(meta.hint || '')}</div>
          <code class="ph-path">${esc(window.AssetLoader.path(meta.src))}</code>
        </div>`;
      return ph;
    }

    makeBgNode(id) {
      const cam = this.el('div', 'bg-cam');
      const meta = this.assets.backgrounds[id];
      if (!meta) {
        cam.append(this.placeholderBg({ label: `未定義的背景：${id}`, src: '—' }));
      } else if (window.AssetLoader.has(meta.src)) {
        cam.style.backgroundImage = `url("${window.AssetLoader.url(meta.src)}")`;
      } else {
        cam.append(this.placeholderBg(meta));
      }
      return cam;
    }

    /** 切換背景（淡入淡出） */
    setBackground(id, { camera = 'static', fade = 800, instant = false } = {}) {
      const layer = this.el('div', 'bg-layer');
      const cam = this.makeBgNode(id);
      layer.append(cam);
      layer.style.setProperty('--fade', `${instant ? 0 : fade}ms`);
      this.r.bg.append(layer);
      this.applyCamera(cam, camera);
      const old = [...this.r.bg.children].filter((n) => n !== layer);
      if (instant) {
        layer.classList.add('is-on');
        old.forEach((n) => n.remove());
      } else {
        void layer.offsetWidth; // 強制重排，讓淡入轉場生效
        layer.classList.add('is-on');
        setTimeout(() => old.forEach((n) => n.remove()), fade + 80);
      }
      this.currentBg = { id, cam };
    }

    /** 鏡頭運動：pushIn 推近、panLeft/panRight 平移、drift 微晃 */
    applyCamera(node, move) {
      node.classList.remove('cam-pushIn', 'cam-panLeft', 'cam-panRight', 'cam-drift');
      if (move && move !== 'static') {
        void node.offsetWidth;
        node.classList.add(`cam-${move}`);
      }
    }
    setCamera(move) { if (this.currentBg) this.applyCamera(this.currentBg.cam, move); }

    /* ============ 雨景與光效 ============ */
    setRain(on, intensity, instant) { this.rain.set(on, intensity, instant); }
    setGlow(on, instant) {
      this.r.glow.classList.toggle('is-instant', !!instant);
      this.r.glow.classList.toggle('is-on', !!on);
    }

    /* ============ 角色 ============ */
    placeholderChar(who, poseKey, meta) {
      const name = (this.story.characters[who] || {}).name || who;
      const ph = this.el('div', 'ph ph-char');
      ph.innerHTML = `
        <svg class="ph-sil" viewBox="0 0 200 300" aria-hidden="true">
          <path d="M70 58c0-22 14-36 31-36 18 0 32 13 31 34 6 2 4 12-2 13-3 16-14 27-29 27s-26-11-29-27c-6-1-8-11-2-11z"/>
          <path d="M62 108c12-10 26-14 39-14s27 4 39 14l14 40-8 4 10 138H46l10-138-8-4z"/>
          <path class="ph-emblem" d="M86 140h30l-15 24z"/>
        </svg>
        <div class="ph-info">
          <div class="ph-tag">CHARACTER ・ 立繪佔位</div>
          <div class="ph-title">${esc(name)}／${esc(meta ? meta.label : poseKey)}</div>
          <code class="ph-path">${esc(meta ? window.AssetLoader.path(meta.src) : '未定義的表情：' + poseKey)}</code>
        </div>`;
      return ph;
    }

    makeCharNode(who, poseKey) {
      const c = this.assets.characters[who];
      const meta = c && c.poses[poseKey];
      if (meta && window.AssetLoader.has(meta.src)) {
        const img = this.el('img', 'sprite-img');
        img.alt = `${(this.story.characters[who] || {}).name || who}（${meta.label}）`;
        img.draggable = false;
        img.src = window.AssetLoader.url(meta.src);
        img.onerror = () => img.replaceWith(this.placeholderChar(who, poseKey, meta));
        return img;
      }
      return this.placeholderChar(who, poseKey, meta);
    }

    /** 顯示角色，或替已在場的角色更換表情／站位 */
    showChar(who, pose, { at, anim, fade = 600, instant = false } = {}) {
      let sp = this.chars.get(who);
      if (!sp) {
        sp = this.el('div', 'sprite');
        sp.dataset.who = who;
        sp.$anim = this.el('div', 'sprite-anim');
        sp.$bob = this.el('div', 'sprite-bob');
        sp.$anim.append(sp.$bob);
        sp.append(sp.$anim);
        sp.style.setProperty('--x', POSITIONS[at] || at || '50%');
        sp.style.setProperty('--fade', `${instant ? 0 : fade}ms`);
        this.r.chars.append(sp);
        this.chars.set(who, sp);
        void sp.offsetWidth;
        sp.classList.add('is-on');
      } else if (at) {
        sp.style.setProperty('--x', POSITIONS[at] || at);
      }
      if (pose && sp.dataset.pose !== pose) {
        sp.$bob.replaceChildren(this.makeCharNode(who, pose));
        sp.dataset.pose = pose;
      }
      if (anim) this.animChar(who, anim, instant);
    }

    animChar(who, anim, instant) {
      const sp = this.chars.get(who);
      if (!sp) return;
      const m = CHAR_ANIMS[anim] || { a: '', b: '' };
      sp.$anim.className = 'sprite-anim';
      sp.$bob.className = 'sprite-bob';
      void sp.$anim.offsetWidth;
      if (instant) sp.$anim.classList.add('is-instant');
      if (m.a) sp.$anim.classList.add(m.a);
      if (m.b) sp.$bob.classList.add(m.b);
    }

    hideChar(who, { fade = 500, instant = false } = {}) {
      const sp = this.chars.get(who);
      if (!sp) return;
      this.chars.delete(who);
      sp.style.setProperty('--fade', `${instant ? 0 : fade}ms`);
      sp.classList.remove('is-on');
      if (instant) sp.remove(); else setTimeout(() => sp.remove(), fade + 50);
    }

    /* ============ 分鏡提示與淡入淡出 ============ */
    caption(text, ms) {
      const c = this.r.caption;
      c.textContent = text;
      c.classList.add('is-on');
      this.later(() => c.classList.remove('is-on'), Math.max(400, ms - 600));
    }

    fade(to, ms) {
      const f = this.r.fade;
      f.style.transitionDuration = `${ms}ms`;
      f.classList.toggle('is-black', to === 'black');
    }

    /* ============ 對話框 ============ */
    showLine({ name, style, text }) {
      const d = this.r.dlg;
      d.classList.remove('is-hidden', 'is-monologue', 'is-dialogue', 'is-system', 'is-waiting');
      d.classList.add(`is-${style || 'dialogue'}`);
      this.r.dlgNameText.textContent = name || '';
      this.r.dlgChip.textContent = '';
      this.r.nameUse.setAttribute('href', style === 'system' ? '#i-gear' : '#i-tri');
      this.r.dlgName.hidden = !name;
      this.r.dlgText.textContent = '';
      this.lineText = text;
    }
    setLineText(t) { this.r.dlgText.textContent = t; }
    setWaiting(on) { this.r.dlg.classList.toggle('is-waiting', !!on); }
    hideDialogue(instant) {
      const d = this.r.dlg;
      d.classList.toggle('is-instant', !!instant);
      d.classList.add('is-hidden');
      d.classList.remove('is-waiting');
    }

    /* ============ Scene 04：隨身終端 ============ */
    showTerminal(cfg, instant) {
      this.hideTerminal(true);
      const t = this.el('section', 'terminal panel');
      const frame = this.assets.ui.system_panel;
      if (frame && window.AssetLoader.has(frame.src)) {
        t.classList.add('has-frame');
        t.style.backgroundImage = `url("${window.AssetLoader.url(frame.src)}")`;
      }
      if (instant) t.classList.add('is-instant');
      const cards = cfg.apps.map((app, i) => `
        <button type="button" class="app-card is-${esc(app.status)}" data-app="${esc(app.id)}"
                style="--i:${i}" ${app.status === 'available' ? '' : 'aria-disabled="true"'}>
          <svg class="app-icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[app.icon] || ICONS.grid}</svg>
          <span class="app-meta">
            <span class="app-name">${esc(app.name)}</span>
            <span class="app-desc">${esc(app.desc)}</span>
          </span>
          <span class="app-status">${app.status === 'available' ? '可使用' : '停用'}</span>
        </button>`).join('');
      t.innerHTML = `
        <header class="panel-head is-cyan term-head">
          <svg><use href="#i-cube"/></svg>${esc(cfg.title)}
          <span class="term-sub">${esc(cfg.subtitle)}</span>
          <span class="term-dot"></span>
        </header>
        <div class="term-grid">${cards}</div>`;
      this.r.ui.append(t);
      this.terminal = t;
    }

    hideTerminal(instant) {
      const t = this.terminal;
      if (!t) return;
      this.terminal = null;
      if (instant) { t.remove(); return; }
      t.classList.add('is-out');
      setTimeout(() => t.remove(), 500);
    }

    /** 讓指定的軟體卡片可以點擊；回傳解除函式 */
    enableTerminalPick(id, onPick) {
      const t = this.terminal;
      const card = t && t.querySelector(`[data-app="${id}"]`);
      if (!card) { onPick(id); return () => {}; }
      t.classList.add('is-picking');
      card.classList.add('is-target');
      const handler = (e) => { e.stopPropagation(); onPick(id); };
      card.addEventListener('click', handler);
      card.focus({ preventScroll: true });
      return () => {
        card.removeEventListener('click', handler);
        card.classList.remove('is-target');
        t.classList.remove('is-picking');
      };
    }
    flashTerminalApp(id) {
      const card = this.terminal && this.terminal.querySelector(`[data-app="${id}"]`);
      if (card) card.classList.add('is-launch');
    }

    /* ============ Scene 05：啟動畫面與預設立方體 ============ */
    showSplash(cfg, { instant = false, ms = 2400 } = {}) {
      let s = this.splash;
      if (!s) {
        s = this.el('section', 'splash');
        s.innerHTML = `
          <div class="splash-card">
            <div class="splash-title">${esc(cfg.title)}</div>
            <div class="splash-status">${esc(cfg.status)}</div>
            <div class="splash-bar"><i></i></div>
            <div class="splash-note">${esc(cfg.note)}</div>
          </div>`;
        this.r.ui.append(s);
        this.splash = s;
      }
      if (!instant) {
        s.style.setProperty('--ms', `${ms}ms`);
        void s.offsetWidth;
        s.classList.add('is-loading');
      }
    }
    hideSplash(instant) {
      const s = this.splash;
      if (!s) return;
      this.splash = null;
      if (instant) { s.remove(); return; }
      s.classList.add('is-out');
      setTimeout(() => s.remove(), 700);
    }

    /**
     * 預設立方體示意畫面。
     * onlyIfMissing：若該背景已有實際截圖，就直接讓截圖推近，不再疊加示意畫面。
     */
    showViewport({ camera = 'pushIn', onlyIfMissing, instant = false } = {}) {
      const bgMeta = onlyIfMissing && this.assets.backgrounds[onlyIfMissing];
      if (bgMeta && window.AssetLoader.has(bgMeta.src)) {
        this.setCamera(camera);
        return;
      }
      if (this.viewport) this.viewport.remove();
      const v = this.el('section', 'viewport');
      v.innerHTML = `
        <div class="vp-scene">
          <div class="vp-floor"></div>
          <div class="vp-cube"><i class="f-front"></i><i class="f-back"></i><i class="f-right"></i><i class="f-left"></i><i class="f-top"></i><i class="f-bottom"></i></div>
        </div>
        <div class="vp-label">User Perspective<br><span>(1) Collection ｜ Cube</span></div>
        <div class="vp-note">預設立方體（示意畫面，可放入 blender_workspace.jpg 取代）</div>`;
      if (instant) v.classList.add('is-instant');
      this.r.ui.append(v);
      this.viewport = v;
      this.applyCamera(v.querySelector('.vp-scene'), camera);
    }

    /* ============ 結束畫面 ============ */
    showEnd(cfg) {
      const e = this.r.end;
      e.querySelector('.end-title').textContent = cfg.title;
      e.querySelector('.end-title-en').textContent = cfg.titleEn;
      e.querySelector('.end-mission').textContent = `「${cfg.mission}」`;
      e.querySelector('[data-act="learn"]').textContent = cfg.button;
      e.hidden = false;
      void e.offsetWidth;
      e.classList.add('is-on');
      this.flags.end = true;
      this.hideDialogue();
      this.r.quick.classList.add('is-hidden');
    }
    hideEnd() {
      this.r.end.classList.remove('is-on');
      this.r.end.hidden = true;
      this.flags.end = false;
    }

    /* ============ 主選單 ============ */
    /** 依 story.titleMenu 與主畫面圖的熱區建立按鈕（只建立一次） */
    buildTitleMenu(items) {
      const art = this.assets.ui.title_screen;
      const hasArt = !!(art && window.AssetLoader.has(art.src));
      const spots = hasArt && art.hotspots;
      const t = this.r.title;
      t.classList.toggle('has-art', !!spots);
      if (hasArt) {
        this.r.titleImg.src = window.AssetLoader.url(art.src);
        this.r.titleImg.alt = art.label || '';
        if (art.titleArea) {
          const [l, tp, w, h] = art.titleArea;
          Object.assign(t.querySelector('.title-shine').style, { left: l + '%', top: tp + '%', width: w + '%', height: h + '%' });
        }
      }
      this.r.titleMenu.innerHTML = items.map((it, i) => {
        const pos = spots && spots[it.id];
        const style = pos ? `left:${pos[0]}%;top:${pos[1]}%;width:${pos[2]}%;height:${pos[3]}%;` : '';
        return `<button type="button" class="t-btn" data-act="title-${esc(it.id)}" style="${style}--i:${i}"
                  aria-label="${esc(it.label)}"><svg><use href="#i-${esc(it.icon)}"/></svg>${esc(it.label)}</button>`;
      }).join('');
    }

    /**
     * 顯示主選單。intro = true 時播放完整開場：標誌 → 主畫面揭幕 → 光帶 → 按鈕閃爍。
     * 回傳 Promise，開場結束（或被點擊略過）時完成。
     */
    showTitle({ hasSave, status, intro = false, brand = '' }) {
      this.resetStage();
      this.fade('clear', 0);
      const t = this.r.title;
      const load = t.querySelector('[data-act="title-load"]');
      if (load) load.disabled = !hasSave;
      t.querySelector('.title-status').textContent = status;
      t.classList.remove('is-reveal', 'is-shine', 'is-cascade');
      t.hidden = false;
      this.flags.title = true;
      this.titleRain.set(true, 0.6, true);
      void t.offsetWidth;
      t.classList.add('is-on');

      const finish = () => {
        const first = t.querySelector(hasSave ? '[data-act="title-load"]' : '[data-act="title-start"]');
        if (first) first.focus({ preventScroll: true });
      };
      if (!intro) { finish(); return Promise.resolve(); }

      // ---- 完整開場 ----
      const it = this.r.intro;
      it.querySelector('.intro-brand').textContent = brand;
      it.hidden = false;
      it.classList.remove('is-out');
      return new Promise((resolve) => {
        const timers = [];
        let done = false;
        const at = (ms, fn) => timers.push(setTimeout(fn, ms));
        const end = () => {
          if (done) return;
          done = true;
          timers.forEach(clearTimeout);
          it.removeEventListener('click', skip);
          it.classList.add('is-out');
          setTimeout(() => { it.hidden = true; }, 900);
          t.classList.add('is-reveal');
          setTimeout(() => t.classList.add('is-shine'), 1900);
          setTimeout(() => { t.classList.add('is-cascade'); finish(); resolve(); }, 2600);
        };
        const skip = (e) => { e.stopPropagation(); end(); };
        it.addEventListener('click', skip);
        at(3300, end);
      });
    }
    hideTitle() {
      this.r.title.classList.remove('is-on');
      this.r.title.hidden = true;
      this.r.intro.hidden = true;
      this.flags.title = false;
      this.titleRain.set(false, 1, true);
    }

    /* ============ 系統選單 ============ */
    openSysMenu() {
      this.r.sysmenu.hidden = false;
      this.flags.sysmenu = true;
      this.r.sysmenu.querySelector('[data-act="resume"]').focus({ preventScroll: true });
    }
    closeSysMenu() {
      this.r.sysmenu.hidden = true;
      this.flags.sysmenu = false;
    }

    /* ============ 載入進度（章節紀錄） ============ */
    /** chapters：[{ no, title, status, label, items }]，items：[{ id, no, title, sub, status, label, date }]；open 為預設展開的章節 */
    openRecords(title, chapters, open) {
      const el = document.getElementById('records');
      const icon = { cleared: 'tri', playing: 'play', open: 'play', locked: 'lock' };
      const row = (it) => `
        <li><button type="button" class="rec-item is-${it.status}" data-act="record" data-id="${it.id}" ${it.status === 'locked' ? 'aria-disabled="true"' : ''}>
          <span class="rec-no">${esc(it.no)}</span>
          <span class="rec-main"><b>${esc(it.title)}</b><small>${esc(it.sub)}</small></span>
          <span class="rec-st">${esc(it.label)}${it.date ? `<small>${esc(it.date)}</small>` : ''}</span>
          <svg><use href="#i-${icon[it.status]}"/></svg>
        </button></li>`;
      el.querySelector('#records-title').textContent = title;
      el.querySelector('.rec-chapters').innerHTML = chapters.map((c, i) => `
        <section class="rec-ch is-${c.status}">
          <button type="button" class="rec-head" data-act="record-chapter" data-ch="${i}" aria-expanded="false" aria-controls="rec-body-${i}">
            <span class="rec-no">${esc(c.no)}</span><b>${esc(c.title)}</b><span class="rec-st">${esc(c.label)}</span><i class="rec-arrow"></i>
          </button>
          <div class="rec-body" id="rec-body-${i}"><ol class="rec-list">${c.items.map(row).join('')}</ol></div>
        </section>`).join('');
      this.toggleRecordChapter(open);
      el.hidden = false;
      this.flags.records = true;
      const body = el.querySelector('.rec-ch.expanded');
      const go = body.querySelector('.rec-item.is-playing') || body.querySelector('.rec-item.is-open') || body.querySelector('.rec-item');
      const box = el.querySelector('.rec-chapters');
      box.scrollTop = Math.max(0, go.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom);
      go.focus({ preventScroll: true });
    }
    /** 展開／收合章節；一次只展開一個 */
    toggleRecordChapter(i) {
      document.querySelectorAll('#records .rec-ch').forEach((ch, k) => {
        const on = k === i && !ch.classList.contains('expanded');
        ch.classList.toggle('expanded', on);
        ch.querySelector('.rec-head').setAttribute('aria-expanded', String(on));
      });
    }
    closeRecords() {
      document.getElementById('records').hidden = true;
      this.flags.records = false;
    }

    /* ============ 離開遊戲 ============ */
    showFarewell() { this.r.farewell.hidden = false; this.flags.farewell = true; }
    hideFarewell() { this.r.farewell.hidden = true; this.flags.farewell = false; }

    /* ============ LOG ============ */
    renderLog(entries) {
      if (!entries.length) {
        this.r.logList.innerHTML = '<li class="log-empty">目前還沒有對話紀錄。</li>';
        return;
      }
      this.r.logList.innerHTML = entries.map((e) => `
        <li class="log-item is-${esc(e.style)}">
          <span class="log-name">${esc(e.name)}${e.style === 'monologue' ? '<small>獨白</small>' : ''}</span>
          <span class="log-text">${esc(e.text)}</span>
        </li>`).join('');
      this.r.logList.scrollTop = this.r.logList.scrollHeight;
    }
    openLog(entries) {
      this.renderLog(entries);
      this.r.log.hidden = false;
      this.flags.log = true;
      this.r.logList.scrollTop = this.r.logList.scrollHeight;
      this.r.log.querySelector('[data-act="log-close"]').focus({ preventScroll: true });
    }
    closeLog() {
      this.r.log.hidden = true;
      this.flags.log = false;
    }

    /* ============ 確認視窗（取代瀏覽器 confirm） ============ */
    confirm(message, okLabel = '確定', title = '系統提示', cancelLabel = '取消') {
      return new Promise((resolve) => {
        const m = this.r.modal;
        this.r.modalTitle.textContent = title;
        this.r.modalText.textContent = message;
        this.r.modalOk.textContent = okLabel;
        this.r.modalCancel.textContent = cancelLabel;
        m.hidden = false;
        this.flags.modal = true;
        const done = (v) => {
          m.hidden = true;
          this.flags.modal = false;
          this.r.modalOk.onclick = this.r.modalCancel.onclick = this.r.modalX.onclick = null;
          this.modalResolve = null;
          resolve(v);
        };
        this.modalResolve = done;
        this.r.modalOk.onclick = () => done(true);
        this.r.modalCancel.onclick = () => done(false);
        this.r.modalX.onclick = () => done(false);
        this.r.modalCancel.focus({ preventScroll: true });
      });
    }
    cancelModal() { if (this.modalResolve) this.modalResolve(false); }

    /* ============ 開始教學前的準備確認 ============ */
    /** 顯示準備視窗；必須勾選才能按「開始教學」。回傳 Promise<boolean> */
    openPrep(cfg) {
      const $ = (id) => document.getElementById(id);
      const box = $('prep-checkbox');
      const ok = $('prep-ok');
      $('prep-title').textContent = cfg.title;
      $('prep-text').textContent = cfg.text;
      $('prep-link').href = cfg.url;
      $('prep-link').querySelector('span').textContent = cfg.linkLabel;
      $('prep-check-text').textContent = cfg.check;
      $('prep-note').textContent = cfg.note || '';
      $('prep-cancel').textContent = cfg.cancel;
      ok.textContent = cfg.ok;
      box.checked = false;          // 每次都重新確認軟體已開啟
      ok.disabled = true;
      box.onchange = () => { ok.disabled = !box.checked; };
      $('prep').hidden = false;
      this.flags.prep = true;
      box.focus({ preventScroll: true });
      return new Promise((resolve) => { this.prepResolve = resolve; });
    }
    closePrep(result = false) {
      document.getElementById('prep').hidden = true;
      this.flags.prep = false;
      const r = this.prepResolve;
      this.prepResolve = null;
      if (r) r(result);
    }

    /* ============ 提示訊息 ============ */
    toast(msg, ms = 2400) {
      const t = this.r.toast;
      t.textContent = msg;
      t.classList.remove('is-on');
      void t.offsetWidth;
      t.classList.add('is-on');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => t.classList.remove('is-on'), ms);
    }

    /** 快捷列按鈕狀態 */
    setModes({ auto, skip }) {
      this.r.quick.querySelector('[data-act="auto"]').classList.toggle('is-active', !!auto);
      this.r.quick.querySelector('[data-act="auto"]').setAttribute('aria-pressed', !!auto);
      this.r.quick.querySelector('[data-act="skip"]').classList.toggle('is-active', !!skip);
      this.r.quick.querySelector('[data-act="skip"]').setAttribute('aria-pressed', !!skip);
    }
  }

  window.StageView = StageView;
})();
