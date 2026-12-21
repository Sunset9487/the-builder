/* =====================================================================
 * panels.js — 屬性編輯器的分頁：物件、修改器、材質
 * ---------------------------------------------------------------------
 * 擴充 FakeBlender（需在 blender.js、meshtools.js 之後載入）。
 *   修改器：o.mods = [{ id, type, name, show, fold, p }]，計算在 modifiers.js
 *   材質：  o.slots = [材質或 null]，o.slot 為目前的欄位；面的編號在 mesh.fm
 *   單元的 allowMod / allowMat 為 true 時才能使用。
 * 事件：proptab {name}｜mod.add {type}｜mod.change {type, key}｜mod.show {type, on}
 *       mod.move {type, to}｜mod.apply {type}｜mod.remove {type}
 *       mat.new｜mat.change {key}｜mat.slot {count}｜mat.assign {count, slot}
 * ===================================================================== */
(function () {
  'use strict';
  const { V, cubeMesh, primMesh } = window.Mini3D;
  const O = window.MeshOps, MM = window.MeshMods, I = window.FBIcon;
  const FB = window.FakeBlender, P = FB.prototype;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v, d = 3) => String(+(+v).toFixed(d));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TAB_LOCK = { wrench: 'allowMod', material2: 'allowMat' };
  const copy = (x) => JSON.parse(JSON.stringify(x));

  /* 新增修改器的選單（分類與順序同 Blender 5.3）；[名稱, 類型]，沒有類型＝練習中未開放 */
  const only = (s) => s.split('|').map((n) => [n]);
  const ADD_MENU = [
    ['Edit', only('Data Transfer|Mesh Cache|Mesh Sequence Cache|UV Project|UV Warp|Vertex Weight Edit|Vertex Weight Mix|Vertex Weight Proximity')],
    ['Generate', [['Array', 'array'], ['Array (Legacy)'], ['Bevel', 'bevel'], ...only('Boolean|Build|Curve to Tube|Decimate|Edge Split|Mask'), ['Mirror', 'mirror'],
      ...only('Multiresolution|Remesh|Scatter on Surface|Screw|Skin'), ['Solidify', 'solidify'], ['Subdivision Surface', 'subsurf'], ...only('Triangulate|Volume to Mesh|Weld|Wireframe')]],
    ['Deform', only('Armature|Cast|Curve|Displace|Hook|Laplacian Deform|Lattice|Mesh Deform|Shrinkwrap|Simple Deform|Smooth|Smooth Corrective|Smooth Laplacian|Surface Deform|Warp|Wave')],
    ['Normals', only('Normal Edit|Weighted Normal')],
    ['Physics', only('Cloth|Collision|Dynamic Paint|Explode|Fluid|Ocean|Particle Instance|Particle System|Soft Body')]
  ];

  /* ---------- 色彩 ---------- */
  const toRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const toHex = (c) => '#' + c.map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('');
  function hsvToHex([h, s, v]) {
    const f = (n) => { const k = (n + h * 6) % 6; return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255; };
    return toHex([f(5), f(3), f(1)]);
  }
  function hexToHsv(hex) {
    const [r, g, b] = toRgb(hex).map((x) => x / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b);
    const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, v ? d / v : 0, v];
  }
  FB.toRgb = toRgb;

  const newMat = (name) => ({ name, color: '#e7e7e7', metal: 0, rough: 0.5, emit: '#ffffff', power: 0 });
  const MAT_FIELDS = { metal: ['Metallic', 0, 1], rough: ['Roughness', 0, 1], power: ['Strength', 0, 10] };

  /* =================== 修改器：計算後的網格 =================== */
  P.evalMesh = function (o) {
    if (!o.mods || !o.mods.length) return o.mesh;
    const key = JSON.stringify(o.mods.map((m) => [m.type, m.show, m.p])), c = o._ev;
    const live = this.modal && this.mode === 'edit';
    if (!live && c && c.mesh === o.mesh && c.verts === o.mesh.verts && c.fm === o.mesh.fm && c.key === key) return c.out;
    const out = MM.stack(o.mesh, o.mods);
    o._ev = live ? null : { mesh: o.mesh, verts: o.mesh.verts, fm: o.mesh.fm, key, out };
    return out;
  };

  /* =================== 場景設定（任務用） =================== */
  const box = (x, y, z) => cubeMesh().verts.map((v) => [v[0] * x / 2, v[1] * y / 2, v[2] * z / 2]);
  const picked = (r) => r.mesh.faces.findIndex((f) => f.every((k) => r.sel.has(k)));
  /** cam：[距離, 俯角, 方位, 中心] */
  const NEAR = [9.5, 0.55, -0.95, [0, 0, -0.5]];
  const SCENES = {
    /** 樓梯的一階 */
    step: () => ({ name: 'Step', mesh: MM.build(box(3, 0.7, 0.4), cubeMesh().faces), cam: [15, 0.42, -0.75, [0, 1.5, 0.4]], loc: [0, -1, 0.2] }),
    /** 半個機器人：中線那一側沒有面，另一側有手臂 */
    half: () => {
      const c = cubeMesh();
      const m = MM.build(c.verts.map((v) => [v[0] < 0 ? 0 : v[0], v[1] * 0.7, v[2]]), c.faces.filter((f, i) => i !== 5));
      let r = O.inset(m, [m.faces.findIndex((f) => O.normalOf(m.verts, f)[0] > 0.9)], 0.45);
      r = O.extrude(r.mesh, [picked(r)], 1.1);
      return { name: 'Robot', mesh: MM.build(r.mesh.verts, r.mesh.faces), cam: [10.5, 0.36, -1.1, [0, 0, -0.5]], face: picked(r) };
    },
    /** 沒有蓋子、沒有厚度的盒子 */
    openbox: () => ({ name: 'Box', mesh: MM.build(box(3, 2.2, 1.6), cubeMesh().faces.filter((f, i) => i !== 1)), cam: NEAR }),
    block: () => ({ name: 'Cube', mesh: cubeMesh(), cam: NEAR }),
    /** 順序練習：細分在上、倒角在下 */
    order: () => ({ name: 'Cube', mesh: cubeMesh(), cam: NEAR, mods: [['subsurf', { levels: 2 }], ['bevel', { width: 0.2 }]] }),
    ball: () => ({ name: 'Sphere', mesh: primMesh('sphere', { segments: 40, rings: 20, radius: 1.4 }), cam: [9, 0.3, -1.1, [0, 0, -0.4]] }),
    /** 上色用的收納箱 */
    chest: () => {
      const b = MM.build(box(3, 2.2, 1.8), cubeMesh().faces);
      let r = O.inset(b, [1], 0.25);
      r = O.extrude(r.mesh, [picked(r)], -0.9);
      return { name: 'Box', mesh: MM.build(r.mesh.verts, r.mesh.faces), cam: [9.5, 0.95, -0.95, [0, 0, -0.5]] };
    }
  };
  const reset0 = P.reset;
  P.reset = function (kind) {
    reset0.call(this, kind);
    if (!SCENES[kind]) return;
    const s = SCENES[kind]();
    const o = {
      id: 'cube', name: s.name, type: 'mesh', loc: s.loc || [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], hidden: false, mesh: s.mesh,
      editSel: new Set(s.face === undefined ? [] : s.mesh.faces[s.face]), mods: []
    };
    this.objects = [o];
    (s.mods || []).forEach(([t, p]) => o.mods.push(this.makeMod(o, t, p)));
    const c = this.cam;
    [c.dist, c.pitch, c.yaw, c.target] = [s.cam[0], s.cam[1], s.cam[2], s.cam[3].slice()];
    c.update();
    this.selectMode = 'face';
    this.history = [];
    this.hIndex = -1;
    this.pushUndo();
    this.refresh();
  };

  /* 復原紀錄：修改器與材質也要各自複製一份 */
  const extra = (list, src) => list.forEach((d, i) => {
    const o = src[i];
    delete d._ev;
    if (o.mods) d.mods = copy(o.mods);
    if (o.slots) d.slots = copy(o.slots);
  });
  const snap0 = P.snapshot, restore0 = P.restore;
  P.snapshot = function () { const s = snap0.call(this); extra(s.objects, this.objects); return s; };
  P.restore = function (s) { restore0.call(this, s); extra(this.objects, s.objects); };

  /* =================== 分頁 =================== */
  const build0 = P.build;
  P.build = function () {
    build0.call(this);
    this.propTab = 'object';
    const r = this.r;
    r.tabbar = this.root.querySelector('.fb-proptabs');
    r.propbody.insertAdjacentHTML('afterend', '<div class="fb-pbody fb-modbody" hidden></div><div class="fb-pbody fb-matbody" hidden></div>');
    r.modbody = this.root.querySelector('.fb-modbody');
    r.matbody = this.root.querySelector('.fb-matbody');
    this.bindPanels();
  };
  const region0 = P.region;
  P.region = function (name) {
    const r = this.r;
    return {
      modtab: r.tabbar.querySelector('[data-ptab="wrench"]'), mattab: r.tabbar.querySelector('[data-ptab="material2"]'),
      modbody: r.modbody, matbody: r.matbody, addmod: r.modbody.querySelector('[data-menu="AddModifier"]'),
      matslots: r.matbody.querySelector('.fb-slots'), matnew: r.matbody.querySelector('[data-mat="new"]')
    }[name] || region0.call(this, name);
  };
  P.setPropTab = function (name) {
    if (name !== 'object' && !this[TAB_LOCK[name]]) { this.toast(TAB_LOCK[name] ? this.T.tabLater[name] : this.T.tabLocked); return; }
    this.closeMenus();
    this.propTab = name;
    this.refresh();
    this.emit('proptab', { name });
  };

  const render0 = P.render;
  P.render = function () {
    const dirty = this.dirty;
    render0.call(this);
    if (dirty) this.renderPanels();
  };
  P.renderPanels = function () {
    const r = this.r, t = this.propTab, o = this.activeObj(), mesh = o && o.type === 'mesh' ? o : null;
    r.tabbar.querySelectorAll('[data-ptab]').forEach((b) => b.classList.toggle('is-on', b.dataset.ptab === t));
    r.propbody.hidden = t !== 'object';
    r.modbody.hidden = t !== 'wrench';
    r.matbody.hidden = t !== 'material2';
    const el = t === 'wrench' ? r.modbody : t === 'material2' ? r.matbody : null;
    // 正在輸入或按著按鈕時不重建，避免中斷操作
    if (!el || this._hold || (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) return;
    const html = !mesh ? '' : el === r.modbody ? this.modHtml(mesh) : this.matHtml(mesh);
    if (el._html === html) return;
    const top = el.scrollTop;
    el._html = html;
    el.innerHTML = html;
    el.scrollTop = top;
  };

  /* =================== 修改器面板 =================== */
  const STEP = { thickness: 0.05, width: 0.05, dist: 0.001, angle: 5 };
  const stepOf = (f) => (f[2] === 'int' ? 1 : STEP[f[0]] || 0.1);
  const numBox = (attr, v, unit, label) => `<span class="fb-num"><button type="button" data-step="-1" ${attr} aria-label="${label} 減少">‹</button><input ${attr} value="${num(v)}${unit || ''}" aria-label="${label}" spellcheck="false" autocomplete="off"><button type="button" data-step="1" ${attr} aria-label="${label} 增加">›</button></span>`;
  const row = (label, body) => `<div class="fb-mrow"><label>${label}</label>${body}</div>`;
  P.modHtml = function (o) {
    const field = (m, f) => {
      const at = (i) => `data-mod="${m.id}" data-key="${f[0]}"${i === undefined ? '' : ` data-i="${i}"`}`, v = m.p[f[0]];
      if (f[2] === 'bool') return row('', `<button type="button" class="fb-chk${v ? ' is-on' : ''}" ${at()} aria-pressed="${v}"><i>${v ? I('check') : ''}</i>${f[1]}</button>`);
      if (f[2] === 'axis') return row(f[1], `<span class="fb-seg">${['X', 'Y', 'Z'].map((a, i) => `<button type="button" class="${v[i] ? 'is-on' : ''}" ${at(i)} aria-pressed="${v[i]}">${a}</button>`).join('')}</span>`);
      if (f[2] === 'enum') return row(f[1], `<button type="button" class="fb-select" data-menu="ModEnum" ${at()}>${v}${I('chevron', 'sm')}</button>`);
      if (f[2] === 'vec') return ['X', 'Y', 'Z'].map((a, i) => row(i ? a : f[1] + ' X', numBox(at(i), v[i], '', f[1] + ' ' + a))).join('');
      return row(f[1], numBox(at(), v, f[6], f[1]));
    };
    return `<div class="fb-pname">${I('object')}${esc(o.name)}</div>
      <button type="button" class="fb-addmod" data-menu="AddModifier">＋ Add Modifier</button>
      ${(o.mods || []).map((m) => `<section class="fb-mod${m.show ? '' : ' is-off'}">
        <header><button type="button" data-modact="fold" data-mod="${m.id}" aria-label="收合">${I(m.fold ? 'chevronR' : 'chevron', 'sm')}</button><b>${esc(m.name)}</b>
          <button type="button" class="${m.show ? 'is-on' : ''}" data-modact="show" data-mod="${m.id}" title="Realtime（在 3D 視窗顯示）" aria-pressed="${m.show}">${I(m.show ? 'eye' : 'eyeOff')}</button>
          <button type="button" data-menu="ModMenu" data-mod="${m.id}" title="更多" aria-label="更多">${I('chevron')}</button>
          <button type="button" data-modact="remove" data-mod="${m.id}" title="移除" aria-label="移除">✕</button></header>
        ${m.fold ? '' : `<div>${MM.TYPES[m.type].fields.map((f) => field(m, f)).join('')}</div>`}</section>`).join('')}`;
  };
  P.makeMod = function (o, type, p) {
    const base = MM.TYPES[type].name;
    let name = base;
    for (let i = 1; o.mods.some((m) => m.name === name); i++) name = `${base}.${String(i).padStart(3, '0')}`;
    this.modUid = (this.modUid || 0) + 1;
    return { id: 'm' + this.modUid, type, name, show: true, fold: false, p: Object.assign(MM.defaults(type), p) };
  };
  P.modOf = function (id) { const o = this.activeObj(); return o && (o.mods || []).find((m) => m.id === id); };
  /** 完成一次修改：記錄復原、更新畫面、送出事件 */
  P.panelDone = function (name, detail) {
    this.pushUndo();
    this.refresh();
    this.emit(name, detail);
    this.emit('change');
  };
  P.addModifier = function (type) {
    const o = this.activeObj();
    if (!o || o.type !== 'mesh') { this.toast(this.T.noSelection); return; }
    if ((o.mods = o.mods || []).length >= 5) { this.toast(this.T.modMax); return; }
    o.mods.push(this.makeMod(o, type));
    this.panelDone('mod.add', { type });
  };
  P.setMod = function (id, key, value, i) {
    const m = this.modOf(id), f = m && MM.TYPES[m.type].fields.find((x) => x[0] === key);
    if (!f) return;
    if (typeof value === 'number') {
      if (Number.isNaN(value)) { this.r.modbody._html = null; this.refresh(); return; }
      value = clamp(value, f[4], f[5]);
      value = f[2] === 'int' ? Math.round(value) : Math.round(value * 1e4) / 1e4;
    }
    if (i === undefined) m.p[key] = value; else m.p[key][i] = value;
    this.r.modbody._html = null; // 輸入框的內容可能和資料不同，重新產生
    this.panelDone('mod.change', { type: m.type, key });
  };
  P.applyMod = function (id) {
    const o = this.activeObj(), i = o.mods.findIndex((m) => m.id === id), m = o.mods[i];
    if (!m) return;
    if (this.mode === 'edit') { this.toast(this.T.applyInEdit); return; }
    // 同 Blender：只用這一個修改器計算，再從清單移除
    o.mesh = MM.run(o.mesh, m.type, m.p);
    o.prim = null;
    o.editSel = new Set();
    o.mods.splice(i, 1);
    this.toast(`Applied: ${m.name}`);
    this.panelDone('mod.apply', { type: m.type });
  };
  P.moveMod = function (id, to) {
    const o = this.activeObj(), i = o.mods.findIndex((m) => m.id === id), [m] = o.mods.splice(i, 1);
    if (to === 'first') o.mods.unshift(m); else o.mods.push(m);
    this.panelDone('mod.move', { type: m.type, to });
  };

  /* =================== 材質面板 =================== */
  P.matHtml = function (o) {
    const slots = o.slots || [], k = o.slot || 0, m = slots[k];
    const slider = (key) => {
      const [label, a, b] = MAT_FIELDS[key];
      return row(label, `<span class="fb-slide" style="--p:${(m[key] - a) / (b - a)}"><input type="range" min="${a}" max="${b}" step="${b > 1 ? 0.1 : 0.01}" value="${m[key]}" data-mkey="${key}" aria-label="${label}"><em>${m[key].toFixed(b > 1 ? 1 : 2)}</em></span>`);
    };
    const color = (key, label) => row(label, `<button type="button" class="fb-color" data-color="${key}" style="background:${m[key]}" aria-label="${label}"></button>`);
    return `<div class="fb-pname">${I('object')}${esc(o.name)}</div>
      <div class="fb-slots"><div>${slots.map((s, i) => `<button type="button" class="${i === k ? 'is-on' : ''}" data-slot="${i}"><i style="background:${s ? s.color : '#777'}"></i>${s ? esc(s.name) : ''}</button>`).join('')}</div>
        <span><button type="button" data-mat="add" title="Add Material Slot">＋</button><button type="button" data-mat="del" title="Remove Material Slot">－</button></span></div>
      ${this.mode === 'edit' ? `<div class="fb-assign">${['Assign', 'Select', 'Deselect'].map((n) => `<button type="button" data-mat="${n.toLowerCase()}">${n}</button>`).join('')}</div>` : ''}
      ${m ? `<div class="fb-pname is-field">${I('material2')}<input class="fb-matname" data-mname value="${esc(m.name)}" spellcheck="false" aria-label="材質名稱"></div>
        <div class="fb-fold is-open">${I('chevron', 'sm')}Surface</div>
        <div class="fb-transform">${row('Surface', '<span class="fb-select">Principled BSDF</span>')}
        ${color('color', 'Base Color')}${slider('metal')}${slider('rough')}
        <div class="fb-msub">${I('chevron', 'sm')}Emission</div>${color('emit', 'Color')}${slider('power')}</div>`
        : '<button type="button" class="fb-addmod" data-mat="new">＋ New</button>'}`;
  };
  P.matAction = function (act) {
    const o = this.activeObj(), T = this.T;
    if (!o || o.type !== 'mesh') return;
    const slots = o.slots = o.slots || [];
    o.slot = o.slot || 0;
    if (act === 'new') {
      const used = this.objects.flatMap((x) => (x.slots || []).filter(Boolean).map((s) => s.name));
      let name = 'Material';
      for (let i = 1; used.includes(name); i++) name = 'Material.' + String(i).padStart(3, '0');
      slots[o.slot] = newMat(name);
      this.panelDone('mat.new', { slot: o.slot });
    } else if (act === 'add') {
      if (slots.length >= 6) { this.toast(T.slotMax); return; }
      slots.push(null);
      o.slot = slots.length - 1;
      this.panelDone('mat.slot', { count: slots.length });
    } else if (act === 'del') {
      if (!slots.length) return;
      if (this.mode === 'edit') { this.toast(T.slotInEdit); return; }
      const k = o.slot;
      slots.splice(k, 1);
      if (o.mesh.fm) o.mesh.fm = o.mesh.fm.map((i) => (i >= k && i > 0 ? i - 1 : i));
      o.slot = Math.max(0, Math.min(k, slots.length - 1));
      this.panelDone('mat.slot', { count: slots.length });
    } else {
      const m = o.mesh, faces = this.selectedFaces();
      if (act === 'assign') {
        if (!slots.length) { this.toast(T.needSlot); return; }
        if (!faces.length) { this.toast(T.needFace); return; }
        m.fm = m.faces.map((f, i) => (faces.includes(i) ? o.slot : m.fm ? m.fm[i] : 0));
        this.panelDone('mat.assign', { count: faces.length, slot: o.slot });
      } else {
        const hit = m.faces.map((f, i) => i).filter((i) => (m.fm ? m.fm[i] : 0) === o.slot);
        const keep = new Set(act === 'select' ? faces.concat(hit) : faces.filter((i) => !hit.includes(i)));
        this.selVerts = new Set([...keep].flatMap((i) => m.faces[i]));
        this.afterElemSelect();
      }
    }
  };
  P.curMat = function () { const o = this.activeObj(); return o && o.slots ? o.slots[o.slot || 0] : null; };

  /** 色輪：角度＝色相，離中心越遠越飽和，右側長條＝明度 */
  P.openPicker = function (btn) {
    const m = this.curMat(), key = btn.dataset.color;
    this.closeMenus();
    if (!m) return;
    let hsv = hexToHsv(m[key]), changed = false;
    const el = document.createElement('div');
    el.className = 'fb-menu fb-picker';
    el.innerHTML = '<div class="fb-wheel"><u></u><i></i></div><div class="fb-value"><i></i></div><label>Hex<input spellcheck="false" maxlength="7" aria-label="Hex"></label>';
    this.r.menulayer.appendChild(el);
    this.openName = 'Picker';
    const rr = this.root.getBoundingClientRect(), br = btn.getBoundingClientRect(), s = rr.width / this.root.offsetWidth || 1;
    el.style.right = (rr.right - br.right) / s + 'px';
    el.style.top = Math.max(0, (br.top - rr.top) / s - el.offsetHeight - 6) + 'px';
    const wheel = el.children[0], bar = el.children[1], hex = el.querySelector('input');
    const show = () => {
      const a = hsv[0] * Math.PI * 2;
      wheel.style.setProperty('--v', 1 - hsv[2]);
      Object.assign(wheel.querySelector('i').style, { left: 50 + Math.sin(a) * hsv[1] * 50 + '%', top: 50 - Math.cos(a) * hsv[1] * 50 + '%' });
      bar.style.setProperty('--c', hsvToHex([hsv[0], hsv[1], 1]));
      bar.querySelector('i').style.top = (1 - hsv[2]) * 100 + '%';
      if (document.activeElement !== hex) hex.value = m[key];
    };
    const set = (v) => { hsv = v; m[key] = hsvToHex(v); changed = true; show(); this.refresh(); };
    const commit = () => { if (!changed) return; changed = false; this.panelDone('mat.change', { key }); };
    const drag = (node, fn) => node.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      node.setPointerCapture(e.pointerId);
      const move = (ev) => { const b = node.getBoundingClientRect(); fn((ev.clientX - b.left) / b.width, (ev.clientY - b.top) / b.height); };
      move(e);
      node.onpointermove = move;
      node.onpointerup = node.onpointercancel = () => { node.onpointermove = null; commit(); };
    });
    drag(wheel, (x, y) => {
      const dx = x * 2 - 1, dy = y * 2 - 1;
      set([(Math.atan2(dx, -dy) / (Math.PI * 2) + 1) % 1, Math.min(1, Math.hypot(dx, dy)), hsv[2]]);
    });
    drag(bar, (x, y) => set([hsv[0], hsv[1], clamp(1 - y, 0, 1)]));
    hex.addEventListener('change', () => {
      const t = hex.value.trim().replace(/^#?/, '#').toLowerCase();
      if (/^#[0-9a-f]{6}$/.test(t)) { set(hexToHsv(t)); commit(); } else hex.value = m[key];
    });
    hex.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') hex.blur(); if (e.key === 'Escape') this.closeMenus(); });
    show();
  };

  /* =================== 操作綁定 =================== */
  P.bindPanels = function () {
    const r = this.r;
    r.tabbar.addEventListener('click', (e) => { const b = e.target.closest('[data-ptab]'); if (b) this.setPropTab(b.dataset.ptab); });
    const release = () => setTimeout(() => { if (this._hold) { this._hold = false; this.refresh(); } }, 0);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    [r.modbody, r.matbody].forEach((el) => {
      el.addEventListener('pointerdown', (e) => { if (e.target.type !== 'range') this._hold = true; });
      el.addEventListener('focusin', (e) => { if (e.target.tagName === 'INPUT' && e.target.type !== 'range') setTimeout(() => e.target.select(), 0); });
      el.addEventListener('focusout', () => this.refresh());
      el.addEventListener('keydown', (e) => {
        if (e.target.tagName !== 'INPUT') return;
        e.stopPropagation();
        if (e.key === 'Enter') e.target.blur();
        if (e.key === 'Escape') { e.target.value = e.target.defaultValue; e.target.blur(); }
      });
    });
    r.modbody.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || !b.dataset.mod || b.dataset.menu) return; // data-menu 由 openMenu 處理
      const m = this.modOf(b.dataset.mod), act = b.dataset.modact;
      if (!m) return;
      if (act === 'fold') { m.fold = !m.fold; this.refresh(); return; }
      if (act === 'show') { m.show = !m.show; this.panelDone('mod.show', { type: m.type, on: m.show }); return; }
      if (act === 'remove') { const o = this.activeObj(); o.mods = o.mods.filter((x) => x !== m); this.panelDone('mod.remove', { type: m.type }); return; }
      const f = MM.TYPES[m.type].fields.find((x) => x[0] === b.dataset.key), i = b.dataset.i === undefined ? undefined : +b.dataset.i;
      if (b.dataset.step) this.setMod(m.id, f[0], (i === undefined ? m.p[f[0]] : m.p[f[0]][i]) + stepOf(f) * +b.dataset.step, i);
      else if (f[2] === 'bool') this.setMod(m.id, f[0], !m.p[f[0]]);
      else if (f[2] === 'axis') this.setMod(m.id, f[0], !m.p[f[0]][i], i);
    });
    r.modbody.addEventListener('change', (e) => {
      const d = e.target.dataset;
      if (d.mod) this.setMod(d.mod, d.key, parseFloat(e.target.value), d.i === undefined ? undefined : +d.i);
    });
    r.matbody.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.mat) this.matAction(b.dataset.mat);
      else if (b.dataset.slot) { this.activeObj().slot = +b.dataset.slot; this.refresh(); }
      else if (b.dataset.color) this.openPicker(b);
    });
    r.matbody.addEventListener('input', (e) => {
      const k = e.target.dataset.mkey, m = this.curMat();
      if (!k || !m) return;
      m[k] = +e.target.value;
      const [, a, z] = MAT_FIELDS[k], wrap = e.target.parentNode;
      wrap.style.setProperty('--p', (m[k] - a) / (z - a));
      wrap.lastElementChild.textContent = m[k].toFixed(z > 1 ? 1 : 2);
      this.refresh();
    });
    r.matbody.addEventListener('change', (e) => {
      const m = this.curMat();
      if (!m) return;
      if (e.target.dataset.mname !== undefined) { m.name = e.target.value.trim() || m.name; this.panelDone('mat.change', { key: 'name' }); }
      else if (e.target.dataset.mkey) { const key = e.target.dataset.mkey; e.target.blur(); this.panelDone('mat.change', { key }); }
    });
  };

  /* =================== 選單與快捷鍵 =================== */
  const items0 = P.menuItems;
  P.menuItems = function (name) {
    const T = this.T, Z = T.zh, item = (label, x) => Object.assign({ label, zh: Z[label] || '' }, x);
    const locked = (n) => this.toast(T.modLocked.replace('{name}', n));
    if (name === 'AddModifier') {
      return ADD_MENU.map(([label, list]) => item(label, {
        sub: list.map(([n, t]) => item(n, { icon: t ? 'wrench' : undefined, action: () => (t ? this.addModifier(t) : locked(n)) }))
      })).concat([{ sep: true }, item('Geometry Nodes', { action: () => locked('Geometry Nodes') })]);
    }
    if (name === 'ModMenu') {
      const id = this._modMenu;
      return [
        item('Apply', { key: 'Ctrl A', icon: 'check', action: () => this.applyMod(id) }), { sep: true },
        item('Move to First', { action: () => this.moveMod(id, 'first') }), item('Move to Last', { action: () => this.moveMod(id, 'last') })
      ];
    }
    if (name === 'ModEnum') {
      const m = this.modOf(this._modMenu), f = MM.TYPES[m.type].fields.find((x) => x[0] === this._modKey);
      return f[4].map((n) => item(n, { action: () => (f[5].includes(n) ? this.setMod(m.id, f[0], n) : locked(n)) }));
    }
    return items0.call(this, name);
  };
  const open0 = P.openMenu;
  P.openMenu = function (anchor, name) {
    if (anchor.dataset.mod) { this._modMenu = anchor.dataset.mod; this._modKey = anchor.dataset.key; }
    open0.call(this, anchor, name);
    const el = this.r.menulayer.firstElementChild;
    if (!el || !['AddModifier', 'ModMenu', 'ModEnum'].includes(name)) return;
    // 面板靠右，選單改為對齊右側；子選單往左開
    const rr = this.root.getBoundingClientRect(), ar = anchor.getBoundingClientRect(), s = rr.width / this.root.offsetWidth || 1;
    el.classList.add('is-left');
    el.style.left = '';
    el.style.right = (rr.right - ar.right) / s + 'px';
    const over = el.offsetTop + el.offsetHeight - this.root.offsetHeight;
    if (over > 0) el.style.top = el.offsetTop - over - 4 + 'px';
  };
  const key0 = P.onKey;
  P.onKey = function (e) {
    // Ctrl+A：滑鼠停在修改器上時套用（同 Blender）；同時避免瀏覽器全選
    if (!this.modal && !this.disabled && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) {
      e.preventDefault();
      const b = this.r.modbody.querySelector('.fb-mod:hover [data-mod]');
      if (b) this.applyMod(b.dataset.mod);
      else if (this.propTab === 'wrench') this.toast(this.T.applyHover);
      return;
    }
    key0.call(this, e);
  };
})();
