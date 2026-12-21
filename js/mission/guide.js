/* =====================================================================
 * guide.js — MissionGuide：視覺小說式的任務導覽
 * ---------------------------------------------------------------------
 * 讀取 js/data/mission_workspace.js 的單元與步驟，顯示對話框、立繪、
 * 介面標示框與任務清單，並監聽 FakeBlender 的事件判斷任務是否完成。
 * ===================================================================== */
(function () {
  'use strict';

  /** 即時狀態條件（資料檔中 task.items[].state 使用） */
  const prims = (fb, kind) => fb.objects.filter((o) => !o.hidden && o.prim && o.prim.kind === kind);
  /** 圓柱、圓錐在場景中的實際半徑、底部與頂部高度 */
  const size = (o) => {
    const p = o.prim.params;
    return { r: (p.radius || p.radius1) * Math.max(Math.abs(o.scale[0]), Math.abs(o.scale[1])), lo: o.loc[2] - p.depth / 2 * Math.abs(o.scale[2]), hi: o.loc[2] + p.depth / 2 * Math.abs(o.scale[2]) };
  };
  const trunks = (fb) => prims(fb, 'cylinder').filter((o) => size(o).r <= 0.5);

  /** 選取物件上，正在作用的某種修改器；材質欄位 */
  const mod = (fb, t) => ((fb.activeObj() || {}).mods || []).find((m) => m.type === t && m.show);
  const modAt = (fb, t) => ((fb.activeObj() || {}).mods || []).findIndex((m) => m.type === t && m.show);
  const mat = (fb, fn) => { const m = fb.curMat(); return !!m && fn(m); };
  const mats = (fb) => (fb.activeObj() || {}).slots || [];

  const STATES = {
    /* 第二章：修改器 */
    stairDir: (fb) => { const m = mod(fb, 'array'); return !!m && Math.abs(m.p.offset[0]) < 0.05 && [1, 2].every((i) => Math.abs(m.p.offset[i] - 1) < 0.11); },
    count6: (fb) => { const m = mod(fb, 'array'); return !!m && m.p.count >= 6; },
    thick: (fb) => { const m = mod(fb, 'solidify'); return !!m && m.p.thickness >= 0.149; },
    level2: (fb) => { const m = mod(fb, 'subsurf'); return !!m && m.p.levels >= 2; },
    seg3: (fb) => { const m = mod(fb, 'bevel'); return !!m && m.p.segments >= 3; },
    bevelFirst: (fb) => modAt(fb, 'bevel') >= 0 && modAt(fb, 'bevel') < modAt(fb, 'subsurf'),
    boxThick: (fb) => { const m = mod(fb, 'solidify'); return !!m && m.p.thickness >= 0.099; },
    boxBevel: (fb) => modAt(fb, 'solidify') >= 0 && modAt(fb, 'bevel') > modAt(fb, 'solidify') && mod(fb, 'bevel').p.width > 0,
    /* 第三章：材質 */
    colored: (fb) => mat(fb, (m) => m.color !== '#e7e7e7'),
    metal: (fb) => mat(fb, (m) => m.metal >= 0.9),
    shiny: (fb) => mat(fb, (m) => m.rough <= 0.25),
    nonMetal: (fb) => mat(fb, (m) => m.metal <= 0.1),
    rough: (fb) => mat(fb, (m) => m.rough >= 0.8),
    glow: (fb) => mat(fb, (m) => m.power > 0.5),
    twoColors: (fb) => new Set(mats(fb).filter(Boolean).map((m) => m.color)).size >= 2,
    /** 至少兩種顏色真的用在面上 */
    twoMats: (fb) => { const o = fb.activeObj(); return !!o && !!o.mesh.fm && new Set(o.mesh.fm.map((i) => (mats(fb)[i] || {}).color)).size >= 2; },

    cubeGone: (fb) => !fb.obj('cube'),
    /** 後排至少有兩種模型 */
    shelf2: (fb) => fb.objects.filter((o) => o.shelf).length >= 2,
    /** 剛好同時選取圓環與圓柱 */
    torusAndCylinder: (fb) => fb.sel.size === 2 && ['torus', 'cylinder'].every((k) => prims(fb, k).some((o) => fb.sel.has(o.id))),
    cylinder8: (fb) => prims(fb, 'cylinder').some((o) => o.prim.params.vertices === 8),
    trunk: (fb) => trunks(fb).length > 0,
    crown: (fb) => prims(fb, 'cone').length > 0,
    crownOnTrunk: (fb) => !fb.modal && prims(fb, 'cone').some((c) => trunks(fb).some((t) => {
      const a = size(c), b = size(t);
      return Math.hypot(c.loc[0] - t.loc[0], c.loc[1] - t.loc[1]) < 0.4 && a.r > b.r && a.lo > b.lo + 0.5 && a.lo < b.hi + 0.1 && a.hi > b.hi;
    })),
    /** 最近一次的環切／倒角，是否達到指定刀數、段數 */
    cuts3: (fb) => !fb.modal && !!fb.lastOp && fb.lastOp.op === 'loopcut' && fb.lastOp.p.cuts >= 3,
    round4: (fb) => !fb.modal && !!fb.lastOp && fb.lastOp.op === 'bevel' && fb.lastOp.p.segments >= 4,
    /** 有朝上的面低於最高點 1 m 以上，且在模型內側＝挖出了凹槽 */
    openBox: (fb) => {
      const o = fb.obj('cube');
      if (fb.modal || !o) return false;
      const vs = o.mesh.verts, top = Math.max(...vs.map((v) => v[2])), R = Math.max(...vs.map((v) => Math.abs(v[0])));
      return o.mesh.faces.some((f) => window.MeshOps.normalOf(vs, f)[2] > 0.9 && f.every((k) => vs[k][2] < top - 0.99 && Math.abs(vs[k][0]) < R - 0.02));
    },
    xrayOn: (fb) => fb.xray,
    xrayOff: (fb) => !fb.xray,
    cubeSelected: (fb) => fb.mode === 'object' && fb.sel.has('cube'),
    editMode: (fb) => fb.mode === 'edit',
    objectMode: (fb) => fb.mode === 'object',
    propLoc: (fb) => !!(fb.targetMatch && fb.targetMatch.loc),
    propRot: (fb) => !!(fb.targetMatch && fb.targetMatch.rot),
    propScale: (fb) => !!(fb.targetMatch && fb.targetMatch.scale)
  };

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /** 把台詞拆成逐字顯示用的單位；[G] 會變成一個按鍵圖示 */
  function tokenize(text) {
    const out = [];
    const re = /\[([^\]]+)\]/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      for (const ch of text.slice(last, m.index)) out.push(esc(ch));
      out.push(`<kbd>${esc(m[1])}</kbd>`);
      last = re.lastIndex;
    }
    for (const ch of text.slice(last)) out.push(esc(ch));
    return out;
  }

  class MissionGuide {
    constructor(stage, fb, data, charBase) {
      this.stage = stage;
      this.fb = fb;
      this.D = data;
      this.U = data.guideUi;
      this.charBase = charBase;
      this.rec = new window.UnitRecords(data);
      this.unit = 0;
      this.step = -1;
      this.build();
      this.bind();
      fb.on('*', (detail, name) => this.onEvent(name, detail));
      this.spotLoop();
    }

    build() {
      const U = this.U;
      const html = `
        <div class="mg-spot" hidden></div>
        <div class="mg-bar">
          <span class="mg-bar-t"></span>
          <span class="mg-units">${this.D.units.map((u, i) => `<button type="button" data-unit="${i}" title="${esc(u.title)}">${esc(u.no)}</button>`).join('')}</span>
          <button type="button" class="mg-back" data-act="back">${esc(U.back)}</button>
        </div>
        <div class="mg-task" hidden>
          <div class="mg-task-h"><span class="mg-task-tag">${esc(U.taskLabel)}</span><span class="mg-task-t"></span><button type="button" class="mg-hintbtn" data-act="hint">${esc(U.hint)}</button></div>
          <ul class="mg-task-list"></ul>
          <p class="mg-task-hint" hidden></p>
          <button type="button" class="mg-goon" data-act="goon" hidden>${esc(U.goOn)}</button>
        </div>
        <section class="mg-dlg">
          <div class="mg-avatar"><img alt=""><span class="mg-avatar-sys"><svg viewBox="0 0 24 24"><path d="M3 5h18v11H3zM8 20h8M12 16v4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7 9l2.5 2L7 13M12 13h5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></span></div>
          <div class="mg-dlg-main">
            <div class="mg-name"></div>
            <p class="mg-text"></p>
          </div>
          <span class="mg-next" aria-hidden="true">▼</span>
          <button type="button" class="mg-fold" data-act="fold" title="${esc(U.collapse)}">–</button>
        </section>
        <div class="mg-unitcard" hidden><b></b><strong></strong><span></span><em></em></div>
        <div class="mg-finish" hidden>
          <div class="mg-finish-box">
            <em>MISSION COMPLETE</em>
            <h2>${esc(this.D.finish.title)}</h2>
            <p class="mg-finish-sub">${esc(this.D.finish.sub)}</p>
            <p class="mg-finish-next">${esc(this.D.finish.next)}</p>
            <div class="mg-finish-b">
              <button type="button" class="mg-btn" data-act="retry">${esc(this.D.finish.retry)}</button>
              <button type="button" class="mg-btn is-primary" data-act="back">${esc(this.D.finish.back)}</button>
            </div>
          </div>
        </div>`;
      this.stage.insertAdjacentHTML('beforeend', html);
      const q = (s) => this.stage.querySelector(s);
      this.r = {
        spot: q('.mg-spot'), task: q('.mg-task'), taskT: q('.mg-task-t'), list: q('.mg-task-list'), hint: q('.mg-task-hint'), goOn: q('.mg-goon'),
        hintBtn: q('.mg-hintbtn'), dlg: q('.mg-dlg'), avatar: q('.mg-avatar'), img: q('.mg-avatar img'), name: q('.mg-name'),
        text: q('.mg-text'), card: q('.mg-unitcard'), finish: q('.mg-finish'), units: q('.mg-units'), fold: q('.mg-fold')
      };
      this.r.img.addEventListener('error', () => this.r.avatar.classList.add('is-missing'));
      this.r.img.addEventListener('load', () => this.r.avatar.classList.remove('is-missing'));
    }

    bind() {
      this.stage.addEventListener('click', (e) => {
        const a = e.target.closest('[data-act]');
        if (a) {
          const act = a.dataset.act;
          if (act === 'hint') { this.r.hint.hidden = !this.r.hint.hidden; }
          else if (act === 'goon') { this.goto(this.step + 1); }
          else if (act === 'fold') { this.toggleFold(); }
          else if (act === 'retry') { this.r.finish.hidden = true; this.fb.disabled = false; this.startUnit(0); }
          else if (act === 'back') { window.location.href = this.D.backUrl; }
          return;
        }
        const qz = e.target.closest('[data-quiz]');
        if (qz) { this.answer(+qz.dataset.quiz, +qz.dataset.opt); return; }
        const u = e.target.closest('[data-unit]');
        if (u) {
          const i = +u.dataset.unit;
          if (this.rec.isUnlocked(i)) this.startUnit(i);
          else this.fb.toast(this.U.unitLocked.replace('{no}', this.D.units[i - 1].no));
          return;
        }
        if (e.target.closest('.mg-dlg')) {
          if (this.r.dlg.classList.contains('is-folded')) { this.toggleFold(); return; }
          this.advance();
        }
      });
      document.addEventListener('keydown', (e) => {
        if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
        if (e.key !== ' ' && e.key !== 'Enter') return;
        if (this.fb.modal || !this.fb.r.dialog.hidden) return;
        if (!this.r.finish.hidden) return;
        // 自由選擇的任務不接受 Enter，避免確認移動時誤跳下一步
        if (e.key === 'Enter' && this.cur && this.cur.task) return;
        e.preventDefault();
        this.fb.closeMenus(); // 選單開著時也能按空白鍵繼續
        this.advance();
      });
    }

    toggleFold() {
      const f = this.r.dlg.classList.toggle('is-folded');
      this.r.fold.textContent = f ? '+' : '–';
      this.r.fold.title = f ? this.U.expand : this.U.collapse;
    }

    /* =================== 流程 =================== */
    get steps() { return this.D.units[this.unit].steps; }
    get cur() { return this.steps[this.step]; }

    /** cleared：剛完成的單元編號（字卡上顯示「已記錄」） */
    startUnit(i, cleared) {
      clearTimeout(this._nextT);
      clearTimeout(this._cardT);
      this.unit = i;
      this.step = -1;
      this.rec.start(i);
      this.renderUnits();
      const u = this.D.units[i], ch = this.chapterOf(i);
      this.fb.allowMod = !!u.allowMod;
      this.fb.allowMat = !!u.allowMat;
      this.fb.propTab = 'object';
      this.fb.allowAdd = !!u.allowAdd;
      this.fb.allowModel = !!u.allowModel;
      const c = this.r.card;
      c.querySelector('b').textContent = `${ch.no}　UNIT ${u.no}`;
      c.querySelector('strong').textContent = u.title;
      c.querySelector('span').textContent = u.sub;
      c.querySelector('em').textContent = cleared === undefined ? '' : this.U.unitSaved.replace('{no}', this.D.units[cleared].no);
      c.hidden = false;
      c.classList.remove('is-on'); void c.offsetWidth; c.classList.add('is-on');
      this.cardOn = true;
      // 先套用第一步的場景設定，字卡結束後才開始台詞
      const first = this.steps[0];
      if (first && first.setup) this.fb.reset(first.setup);
      this.prepare(first);
      this.showTask(null);
      this.setSpot(null);
      this.r.text.innerHTML = '';
      this._cardT = setTimeout(() => { c.hidden = true; this.cardOn = false; this.goto(0, true); }, 1700);
    }

    goto(n, setupDone) {
      clearTimeout(this._nextT);
      if (n >= this.steps.length) {
        this.rec.clear(this.unit);
        this.renderUnits();
        if (this.unit < this.D.units.length - 1) this.startUnit(this.unit + 1, this.unit);
        else this.finish();
        return;
      }
      this.step = n;
      const s = this.cur;
      // 先準備任務狀態；佈置場景時觸發的事件不計入任務
      this.taskState = s.task ? s.task.items.map(() => ({ done: false, acc: 0 })) : [];
      this.taskDone = true;
      if (s.setup && !setupDone) this.fb.reset(s.setup);
      this.prepare(s);
      if (s.action === 'deselect') this.fb.selectAll(false);
      if (s.action === 'farView') this.fb.farView();
      if (s.action === 'paint') { const o = this.fb.obj('cube'); if (o) o.color = this.D.paintColor; this.fb.refresh(); }
      this.fb.allowAdd = !!this.D.units[this.unit].allowAdd && !s.lockAdd;
      if (s.shelve === 'all') this.fb.fillShelf();
      else if (s.shelve) this.fb.shelve(s.shelve === 'last' ? this.lastKind : s.shelve);
      // 選做的模型如果已經在後排，直接算完成
      if (s.task) s.task.items.forEach((it, i) => { if (it.optional && this.fb.onShelf(it.where.kind)) this.taskState[i].done = true; });
      this.setSpot(s.spot || null);
      this.say(s);
      if (s.task) {
        this.taskDone = false;
        this.showTask(s.task);
        this.evalStates();
      } else {
        this.showTask(null);
      }
    }

    /** 這一步需要先打開的分頁與檢視模式 */
    prepare(s) {
      if (s.tab) this.fb.propTab = s.tab;
      if (s.shade) this.fb.shading = s.shade;
      if (s.tab || s.shade) this.fb.refresh();
    }
    chapterOf(i) { return this.D.chapters.find((c) => i >= c.units[0] && i <= c.units[1]); }

    advance() {
      if (this.cardOn || this.step < 0) return;
      if (this.typing) { this.finishTyping(); return; }
      if (this.cur && this.cur.task && !this.canSkip()) return; // 任務步驟要完成操作才會前進
      this.goto(this.step + 1);
    }

    /** 必做項目都完成，只剩選做項目時，可以直接繼續 */
    canSkip() {
      const t = this.cur && this.cur.task;
      return !!t && !this.taskDone && t.items.some((it) => it.optional) && t.items.every((it, i) => it.optional || this.taskState[i].done);
    }

    finish() {
      this.setSpot(null);
      this.showTask(null);
      this.fb.disabled = true;
      this.fb.closeMenus();
      this.r.finish.hidden = false;
    }

    /** 上次玩到的單元（全部完成後從頭開始） */
    loadUnit() {
      if (this.rec.count() >= this.D.units.length) return 0;
      const i = this.rec.read().unit;
      return this.rec.isCleared(i) && i + 1 < this.D.units.length && !this.rec.isCleared(i + 1) ? i + 1 : i; // 新增章節後，從下一個單元接著玩
    }
    /** 上方單元按鈕：目前、已完成、未解鎖 */
    renderUnits() {
      const ch = this.chapterOf(this.unit);
      this.stage.querySelector('.mg-bar-t').textContent = `${ch.no}：${ch.title}`;
      this.r.units.querySelectorAll('button').forEach((b, k) => {
        b.hidden = k < ch.units[0] || k > ch.units[1]; // 只列出這一章的單元
        b.classList.toggle('is-on', k === this.unit);
        b.classList.toggle('is-cleared', this.rec.isCleared(k));
        b.classList.toggle('is-locked', k !== this.unit && !this.rec.isUnlocked(k));
      });
    }

    /* =================== 對話 =================== */
    say(s) {
      const who = s.who || 'system';
      const dlg = this.r.dlg;
      dlg.classList.toggle('is-system', who === 'system');
      dlg.classList.toggle('is-monologue', s.style === 'monologue');
      dlg.classList.toggle('is-task', !!s.task);
      this.r.name.textContent = this.D.names[who] || who;
      if (who === 'protagonist') {
        const src = `${this.charBase}protagonist_${s.pose || 'normal'}.png`;
        if (this.r.img.getAttribute('src') !== src) this.r.img.src = src;
      }
      let text = (s.say || '').replace('{info}', this.D.primInfo[this.lastKind] || '');
      if (s.style === 'monologue') text = '（' + text + '）';
      this.tokens = tokenize(text);
      this.shown = 0;
      this.typing = true;
      dlg.classList.remove('is-waiting');
      clearInterval(this._typeT);
      this._typeT = setInterval(() => {
        this.shown++;
        this.r.text.innerHTML = this.tokens.slice(0, this.shown).join('');
        if (this.shown >= this.tokens.length) this.finishTyping();
      }, this.D.textSpeed);
    }
    finishTyping() {
      clearInterval(this._typeT);
      this.typing = false;
      this.r.text.innerHTML = this.tokens.join('');
      if (!(this.cur && this.cur.task) || this.canSkip()) this.r.dlg.classList.add('is-waiting');
    }

    /* =================== 任務 =================== */
    showTask(task) {
      const r = this.r;
      if (!task) { r.task.hidden = true; return; }
      r.task.hidden = false;
      r.task.classList.remove('is-done');
      r.taskT.textContent = task.title;
      r.goOn.hidden = true;
      r.hintBtn.hidden = !task.hint;
      r.hint.hidden = true;
      r.hint.textContent = task.hint || '';
      this.renderTask();
    }
    renderTask() {
      const t = this.cur && this.cur.task;
      if (!t) return;
      const free = t.items.some((it) => it.optional);
      this.r.goOn.hidden = !free || this.taskDone;
      this.r.goOn.disabled = !this.canSkip();
      this.r.list.innerHTML = t.items.map((it, i) => {
        const st = this.taskState[i];
        if (it.quiz) {
          return `<li class="mg-quiz ${st.done ? 'is-done' : ''}"><span class="mg-box"></span>${esc(it.label)}<div>${it.quiz.map((q, k) =>
            `<button type="button" data-quiz="${i}" data-opt="${k}" class="${st.done && k === it.answer ? 'is-right' : (st.wrong || []).includes(k) ? 'is-wrong' : ''}" ${st.done || (st.wrong || []).includes(k) ? 'disabled' : ''}>${esc(q)}</button>`).join('')}</div></li>`;
        }
        const prog = it.min && !st.done ? `<i style="--p:${Math.min(1, st.acc / it.min)}"></i>` : '';
        return `<li class="${st.done ? 'is-done' : ''}${it.optional ? ' is-opt' : ''}"><span class="mg-box"></span>${esc(it.label)}${prog}</li>`;
      }).join('');
    }

    /** 測驗：答錯可以再選，並顯示該題的提示 */
    answer(i, k) {
      const t = this.cur && this.cur.task;
      if (!t || this.taskDone || !t.items[i].quiz) return;
      const st = this.taskState[i], it = t.items[i];
      if (k === it.answer) { st.done = true; this.r.hint.hidden = true; }
      else { st.wrong = (st.wrong || []).concat(k); this.r.hint.textContent = it.hint; this.r.hint.hidden = false; }
      this.evalStates(true);
    }

    onEvent(name, detail) {
      const t = this.cur && this.cur.task;
      if (!t || this.taskDone || this.cardOn) return;
      let changed = false;
      t.items.forEach((it, i) => {
        const st = this.taskState[i];
        if (!it.event || st.done || it.event !== name) return;
        if (it.needs !== undefined && !this.taskState[it.needs].done) return;
        if (it.where && !Object.keys(it.where).every((k) => detail[k] === it.where[k])) return;
        if (it.min) {
          st.acc += detail.amount || 0;
          changed = true;
          if (st.acc >= it.min) st.done = true;
        } else { st.done = true; changed = true; }
        if (name === 'object.add') this.lastKind = detail.kind;
      });
      // 自由新增：每加一個就收到後排，並顯示它的用途
      if (name === 'object.add' && t.items.some((it) => it.optional)) {
        if (this.fb.onShelf(detail.kind)) this.fb.toast(this.U.hasPrim);
        else this.say(Object.assign({}, this.cur, { say: '{info}' }));
        this.fb.shelve(detail.kind);
      }
      if (changed && name === 'view.align') this.setSpot(null); // 切換視角後取消壓暗，看得清楚模型
      // 開始操作後取消壓暗，看得清楚模型的變化
      if (['op.change', 'op.start', 'selectmode', 'tool'].includes(name) || /^(mod|mat)\./.test(name)) this.setSpot(null);
      this.evalStates(changed);
    }

    evalStates(force) {
      const t = this.cur && this.cur.task;
      if (!t || this.taskDone) return;
      let changed = !!force;
      t.items.forEach((it, i) => {
        if (!it.state) return;
        const v = !!(STATES[it.state] && STATES[it.state](this.fb));
        if (v !== this.taskState[i].done) { this.taskState[i].done = v; changed = true; }
      });
      if (changed) this.renderTask();
      if (changed && this.canSkip()) { this.setSpot(null); if (!this.typing) this.r.dlg.classList.add('is-waiting'); }
      if (this.taskState.every((s) => s.done)) {
        this.taskDone = true;
        this.r.goOn.hidden = true;
        this.r.task.classList.add('is-done');
        this.r.taskT.textContent = t.title + '　' + this.U.done;
        this.setSpot(null);
        this._nextT = setTimeout(() => this.goto(this.step + 1), 1100);
      }
    }

    /* =================== 介面標示框 =================== */
    setSpot(name) {
      this.spotName = name;
      this.r.spot.hidden = !name;
    }
    spotLoop() {
      const tick = () => {
        if (this.spotName) {
          const el = this.fb.region(this.spotName);
          // 選單或對話框開著時先隱藏標示框，避免把選單蓋暗
          const busy = this.fb.openName || !this.fb.r.dialog.hidden;
          if (el && el.offsetParent !== null && !busy) {
            const sr = this.stage.getBoundingClientRect();
            const s = sr.width / this.stage.offsetWidth || 1;
            const r = el.getBoundingClientRect();
            const pad = 3;
            Object.assign(this.r.spot.style, {
              left: (r.left - sr.left) / s - pad + 'px', top: (r.top - sr.top) / s - pad + 'px',
              width: r.width / s + pad * 2 + 'px', height: r.height / s + pad * 2 + 'px'
            });
            this.r.spot.hidden = false;
          } else this.r.spot.hidden = true;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  window.MissionGuide = MissionGuide;
})();
