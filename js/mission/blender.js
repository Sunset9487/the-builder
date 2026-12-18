/* =====================================================================
 * blender.js — FakeBlender：簡化版 Blender 介面（練習用）
 * ---------------------------------------------------------------------
 * 負責：介面 DOM、場景狀態、滑鼠／鍵盤操作、G／R／S 變形、復原、選單。
 * 任務系統（guide.js）透過 fb.on(事件, fn) 監聽玩家的操作：
 *   view.orbit / view.pan / view.zoom {amount}   view.align {axis}  view.persp {ortho}
 *   view.frame {all}（聚焦選取／顯示全部）   cursor.set / cursor.reset（3D 游標）
 *   select {ids}   select.elem {selectMode, count}   selectmode {mode}
 *   transform.start / transform.confirm {type, axis, mode, via, numeric, selectMode}
 *   mesh.op {op, via, numeric, dir, segments, cuts}（建模工具，見 meshtools.js）
 *   transform.cancel   undo {mode}   redo   mode {mode}   tool {name}
 *   object.add {kind, via}   object.delete {count}   op.change {key, value}（新增後的設定面板）
 *   menu.open {name, via: 'key'|'header'}   file.save {name}   file.import {format}   file.export {format}
 *   shading {mode}   xray {on}   change（任何場景變化）
 * 介面上的中文提示放在 js/data/mission_workspace.js 的 ui 區塊。
 * ===================================================================== */
(function () {
  'use strict';
  const { V, M3, Cam, cubeMesh, primMesh } = window.Mini3D;
  const VP = window.FBViewport;
  const I = window.FBIcon;
  const DEG = Math.PI / 180;
  const AXES = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

  const TOOLS_OBJECT = [
    ['select', 'Select Box', 'W'], ['cursor', 'Cursor', ''], null,
    ['move', 'Move', 'G'], ['rotate', 'Rotate', 'R'], ['scale', 'Scale', 'S'], ['transform', 'Transform', ''], null,
    ['annotate', 'Annotate', ''], ['measure', 'Measure', ''], null, ['addcube', 'Add Cube', '']
  ];
  const TOOLS_EDIT = TOOLS_OBJECT.concat([null,
    ['extrude', 'Extrude Region', 'E'], ['inset', 'Inset Faces', 'I'], ['bevel', 'Bevel', 'Ctrl B'], ['loopcut', 'Loop Cut', 'Ctrl R'],
    ['knife', 'Knife', 'K'], ['polybuild', 'Poly Build', ''], ['spin', 'Spin', ''], ['smooth', 'Smooth', ''],
    ['edgeslide', 'Edge Slide', ''], ['shrink', 'Shrink/Fatten', 'Alt S'], ['shear', 'Shear', ''], ['rip', 'Rip Region', 'V']
  ]);
  const WORKING_TOOLS = ['select', 'cursor', 'move', 'rotate', 'scale', 'transform'];
  const LATER_TOOLS = ['extrude', 'inset', 'bevel', 'loopcut'];
  const WORKSPACES = ['Layout', 'Modeling', 'Sculpting', 'UV Editing', 'Texture Paint', 'Shading', 'Animation', 'Rendering', 'Compositing', 'Geometry Nodes', 'Scripting'];
  /** 匯出清單（順序同 Blender 5.3）：[名稱, 格式]；沒有格式＝練習中未開放，false＝反灰 */
  const FORMATS = [['Export All Collections', false], null, ['Alembic (.abc)'], ['Universal Scene Description (.usd*)'], ['Grease Pencil as SVG'], ['Grease Pencil as PDF'],
    ['Wavefront OBJ (.obj)', 'obj'], ['Stanford PLY (.ply)'], ['STL (.stl)', 'stl'], ['OpenTimelineIO (.otio)', false], ['Motion Capture (.bvh)', false], ['FBX (.fbx)', 'fbx'], ['glTF 2.0 (.glb/.gltf)', 'glb']];
  const FMT_NAME = { obj: 'Export OBJ', stl: 'Export STL', fbx: 'Export FBX', glb: 'Export glTF 2.0' };
  /** 圓形選單的位置：數字鍵盤方位 → [x, y]（單位 cqw） */
  const PIE_POS = { 4: [-10, 0], 6: [10, 0], 2: [0, 5.6], 8: [0, -5.6], 7: [-7.6, -3], 9: [7.6, -3], 1: [-7.6, 3], 3: [7.6, 3] };

  /** 可新增的基本模型。params：[鍵, 面板名稱, 預設值, 最小, 最大, 是否整數]（預設值同 Blender 5.3） */
  const VERTS = ['vertices', 'Vertices', 32, 3, 128, true];
  const PRIMS = {
    plane: { name: 'Plane', op: 'Add Plane', params: [['size', 'Size', 2, 0.01, 50]] },
    cube: { name: 'Cube', op: 'Add Cube', params: [['size', 'Size', 2, 0.01, 50]] },
    sphere: { name: 'Sphere', op: 'Add UV Sphere', params: [['segments', 'Segments', 32, 3, 64, true], ['rings', 'Rings', 16, 3, 32, true], ['radius', 'Radius', 1, 0.01, 50]] },
    cylinder: { name: 'Cylinder', op: 'Add Cylinder', params: [VERTS, ['radius', 'Radius', 1, 0.01, 50], ['depth', 'Depth', 2, 0.01, 50]] },
    cone: { name: 'Cone', op: 'Add Cone', params: [VERTS, ['radius1', 'Radius 1', 1, 0.01, 50], ['radius2', 'Radius 2', 0, 0, 50], ['depth', 'Depth', 2, 0.01, 50]] },
    torus: { name: 'Torus', op: 'Add Torus', params: [['major', 'Major Segments', 48, 3, 64, true], ['minor', 'Minor Segments', 12, 3, 24, true], ['radius1', 'Major Radius', 1, 0.01, 50], ['radius2', 'Minor Radius', 0.25, 0.01, 20]] }
  };
  function makePrim(id, kind, name, loc = [0, 0, 0]) {
    const params = Object.fromEntries(PRIMS[kind].params.map((p) => [p[0], p[2]]));
    return { id, name, label: kind === 'sphere' ? 'UV Sphere' : PRIMS[kind].name, type: 'mesh', loc, rot: [0, 0, 0], scale: [1, 1, 1], hidden: false, prim: { kind, params }, mesh: primMesh(kind, params), editSel: null };
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (n, d = 3) => (Math.abs(n) < 5e-4 ? 0 : n).toFixed(d).replace(/\.?0+$/, '') || '0';
  const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] !== undefined ? o[k] : ''));

  function defaultObjects() {
    return [
      { id: 'camera', name: 'Camera', type: 'camera', loc: [7.36, -6.93, 4.96], rot: [63.6 * DEG, 0, 46.7 * DEG], scale: [1, 1, 1], hidden: false },
      { id: 'cube', name: 'Cube', type: 'mesh', loc: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], hidden: false, mesh: cubeMesh(), editSel: null },
      { id: 'light', name: 'Light', type: 'light', loc: [4.08, 1.0, 5.9], rot: [0, 0, 0], scale: [1, 1, 1], hidden: false }
    ];
  }

  class FakeBlender {
    constructor(root, T) {
      this.root = root;
      this.T = T;
      this.listeners = {};
      this.cam = new Cam();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.mouse = { x: 0, y: 0, inside: false };
      this.overlay = { floor: true };
      this.fileName = null;
      this.build();
      this.reset('fresh');
      this.bind();
      new ResizeObserver(() => this.resize()).observe(this.r.wrap);
      this.resize();
    }

    /* =================== 事件 =================== */
    on(name, fn) { (this.listeners[name] = this.listeners[name] || []).push(fn); }
    emit(name, detail = {}) {
      (this.listeners[name] || []).forEach((fn) => fn(detail, name));
      (this.listeners['*'] || []).forEach((fn) => fn(detail, name));
    }

    /* =================== 場景設定（任務用） =================== */
    /** edit：方塊已在編輯模式、選取頂面、鏡頭較近（單元 5）｜fresh：全部重設｜scene：只重設物件與視角｜propTarget：加上擺放目標｜shelf：沒有模型，後排留給 shelve()｜empty：沒有模型 */
    reset(kind) {
      this.closeMenus();
      this.modal = null;
      this.objects = defaultObjects();
      this.sel = new Set(['cube']);
      this.active = 'cube';
      if (kind === 'shelf' || kind === 'empty') {
        // 後排展示時連攝影機與燈光也收起來，畫面比較單純
        this.objects = kind === 'empty' ? this.objects.filter((o) => o.type !== 'mesh') : [];
        this.sel = new Set();
        this.active = null;
      }
      this.mode = 'object';
      this.selectMode = 'vertex';
      this.selVerts = new Set();
      this.tool = 'select';
      this.box = null;
      const c = new Cam();
      c.setSize(this.cam.w, this.cam.h);
      this.cam = c;
      if (kind === 'shelf') this.shelfView();
      this.cursor = [0, 0, 0];
      this.shading = 'solid';
      this.xray = false;
      if (kind === 'fresh') {
        this.overlay = { floor: true };
      }
      this.target = kind === 'propTarget' ? { loc: [3, 2, 1.5], rot: [0, 0, 45 * DEG], scale: [1.5, 1.5, 1.5] } : null;
      if (kind === 'edit') {
        this.objects = this.objects.filter((o) => o.type === 'mesh');
        this.mode = 'edit';
        this.selectMode = 'face';
        this.selVerts = new Set(this.obj('cube').mesh.faces[1]);
        c.dist = 10; c.pitch = 0.62; c.yaw = -0.95; c.target = [0, 0, -0.9]; c.update();
      }
      this.history = [];
      this.hIndex = -1;
      this.pushUndo();
      this.refresh();
    }

    /* =================== 物件與選取 =================== */
    obj(id) { return this.objects.find((o) => o.id === id); }
    activeObj() { return this.obj(this.active); }
    unit() { return this.root.clientWidth / 100; }

    /** 目前選取內容的中心點（世界座標）；沒有選取時回傳 null */
    selectionPivot() {
      if (this.mode === 'edit') {
        const o = this.activeObj();
        if (!o || !this.selVerts.size) return null;
        return V.avg([...this.selVerts].map((k) => VP.toWorld(o, o.mesh.verts[k])));
      }
      const list = this.objects.filter((o) => this.sel.has(o.id) && !o.hidden);
      if (!list.length) return null;
      return V.avg(list.map((o) => o.loc));
    }

    /** 邊是否選取。線模式下逐條點選時，selVerts.edges 記錄真正選到的邊，避免頂點都選到就把中間的邊也算進去 */
    edgeOn(a, b) {
      if (!this.selVerts.has(a) || !this.selVerts.has(b)) return false;
      return this.selectMode !== 'edge' || !this.selVerts.edges || this.selVerts.edges.has(a < b ? a + '_' + b : b + '_' + a);
    }
    faceOn(f) { return f.every((a, i) => this.edgeOn(a, f[(i + 1) % f.length])); }
    toggleEdge(v, shift) {
      const key = (e) => e.join('_'), hit = key(v);
      const on = new Set(shift ? this.activeObj().mesh.edges.filter((e) => this.edgeOn(...e.v)).map((e) => key(e.v)) : []);
      if (on.has(hit)) on.delete(hit); else on.add(hit);
      this.selVerts = new Set([...on].flatMap((k) => k.split('_').map(Number)));
      this.selVerts.edges = on;
    }

    elementCount() {
      const o = this.activeObj();
      if (!o || !o.mesh) return 0;
      if (this.selectMode === 'vertex') return this.selVerts.size;
      if (this.selectMode === 'edge') return o.mesh.edges.filter((e) => this.edgeOn(...e.v)).length;
      return o.mesh.faces.filter((f) => f.every((k) => this.selVerts.has(k))).length;
    }

    /* =================== 復原 =================== */
    snapshot() {
      return {
        objects: this.objects.map((o) => ({
          ...o, loc: V.copy(o.loc), rot: V.copy(o.rot), scale: V.copy(o.scale),
          prim: o.prim ? { kind: o.prim.kind, params: { ...o.prim.params } } : null,
          mesh: o.mesh ? { ...o.mesh, verts: o.mesh.verts.map(V.copy) } : null, editSel: o.editSel ? new Set(o.editSel) : null
        })),
        sel: [...this.sel], active: this.active, mode: this.mode, selVerts: [...this.selVerts], selEdges: this.selVerts.edges
      };
    }
    restore(s) {
      // 物件可能被新增或刪除，所以整份清單重建（複製一份，避免之後的操作改到紀錄）
      this.objects = s.objects.map((d) => ({
        ...d, loc: V.copy(d.loc), rot: V.copy(d.rot), scale: V.copy(d.scale),
        prim: d.prim ? { kind: d.prim.kind, params: { ...d.prim.params } } : null,
        mesh: d.mesh ? { ...d.mesh, verts: d.mesh.verts.map(V.copy) } : null, editSel: d.editSel ? new Set(d.editSel) : null
      }));
      this.lastOp = null;
      this.sel = new Set(s.sel);
      this.active = s.active;
      this.mode = s.mode;
      this.selVerts = new Set(s.selVerts);
      if (s.selEdges) this.selVerts.edges = s.selEdges;
    }
    pushUndo() {
      this.lastOp = null; // 做了其他操作，新增的設定面板就會消失（同 Blender）
      this.history = this.history.slice(0, this.hIndex + 1);
      this.history.push(this.snapshot());
      if (this.history.length > 80) this.history.shift();
      this.hIndex = this.history.length - 1;
    }
    undo() {
      if (this.modal) return;
      if (this.hIndex <= 0) { this.toast(this.T.undoEmpty); return; }
      const mode = this.mode;
      this.hIndex--;
      this.restore(this.history[this.hIndex]);
      this.refresh();
      this.toast('Undo');
      this.emit('undo', { mode });
      this.emit('change');
    }
    redo() {
      if (this.modal || this.hIndex >= this.history.length - 1) return;
      this.hIndex++;
      this.restore(this.history[this.hIndex]);
      this.refresh();
      this.toast('Redo');
      this.emit('redo', {});
      this.emit('change');
    }

    /* =================== 新增與刪除 =================== */
    /** 單元有開放時，才能新增與刪除 */
    canAdd() { return !!this.allowAdd; }
    onShelf(kind) { return this.objects.some((o) => o.shelf && o.prim.kind === kind); }
    /** 展示用的正面視角 */
    shelfView() {
      const c = this.cam;
      c.yaw = -Math.PI / 2; c.pitch = 0.4; c.dist = 17; c.target = [0, 0, 0.2]; c.ortho = false; c.update();
    }
    /** 把後排還沒有的模型補齊，並回到正面視角 */
    fillShelf() {
      Object.keys(PRIMS).forEach((k) => {
        if (this.onShelf(k)) return;
        this.uid = (this.uid || 0) + 1;
        const o = makePrim('add' + this.uid, k, PRIMS[k].name);
        o.shelf = true;
        this.objects.push(o);
      });
      this.shelfView();
      this.shelve(null);
    }
    /** 把剛新增的某種模型收到後排展示；其他多餘的模型一併收掉 */
    shelve(kind) {
      // 後排已經有這一種時，就不重複收
      const item = this.onShelf(kind) ? null : this.objects.filter((o) => !o.shelf && o.prim && o.prim.kind === kind).pop();
      const from = item && V.copy(item.loc);
      if (item) { item.shelf = true; item.rot = [0, 0, 0]; item.scale = [1, 1, 1]; }
      this.closeMenus();
      this.objects = this.objects.filter((o) => o.shelf || o.type !== 'mesh');
      const order = Object.keys(PRIMS);
      this.objects.forEach((o) => { if (o.shelf) o.loc = [(order.indexOf(o.prim.kind) - 2.5) * 3.9, 7, 0]; });
      this.sel = new Set();
      this.active = null;
      this.mode = 'object';
      this.modal = null;
      this.history = []; // 收到後排不算玩家的操作，不能被復原
      this.hIndex = -1;
      this.pushUndo();
      this.refresh();
      if (!item) return;
      const to = V.copy(item.loc), t0 = performance.now();
      const tick = (now) => {
        if (this.obj(item.id) !== item || this.modal) return;
        const t = Math.max(0, Math.min(1, (now - t0) / 450)), e = 1 - (1 - t) ** 3;
        item.loc = V.add(from, V.mul(V.sub(to, from), e));
        this.refresh();
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    addPrim(kind) {
      if (!this.canAdd()) { this.toast(this.T.addLocked); return; }
      if (this.mode === 'edit') { this.toast(this.T.addInEdit); return; }
      const base = PRIMS[kind].name;
      let name = base;
      for (let i = 1; this.objects.some((o) => o.name === name); i++) name = `${base}.${String(i).padStart(3, '0')}`;
      this.uid = (this.uid || 0) + 1;
      const o = makePrim('add' + this.uid, kind, name, V.copy(this.cursor)); // 新物件出現在 3D 游標的位置
      this.objects.push(o);
      this.sel = new Set([o.id]);
      this.active = o.id;
      this.pushUndo();
      this.lastOp = { id: o.id, kind, fold: false };
      this.refresh();
      this.emit('object.add', { kind, via: this.menuVia });
      this.emit('change');
    }
    /** 修改設定面板的數值：重新產生剛新增的模型，不另外佔一步復原 */
    setOp(key, value) {
      const op = this.lastOp, o = op && this.obj(op.id);
      const def = o && this.opDef().params.find((p) => p[0] === key);
      if (!def || Number.isNaN(value)) { this.refresh(); return; }
      let v = Math.max(def[3], Math.min(def[4], value));
      if (def[5]) v = Math.round(v);
      if (op.op) { this.setMeshOp(key, Math.round(v * 1e4) / 1e4); return; }
      o.prim.params[key] = Math.round(v * 1e4) / 1e4;
      o.mesh = primMesh(op.kind, o.prim.params);
      this.history[this.hIndex] = this.snapshot();
      this.refresh();
      this.emit('op.change', { key, value: v });
      this.emit('change');
    }
    /** 目前設定面板的定義與數值 */
    opDef() { const op = this.lastOp; return op.op ? FakeBlender.MESH_OPS[op.op] : PRIMS[op.kind]; }
    opValues() { const op = this.lastOp; return op.op ? op.p : this.obj(op.id).prim.params; }
    canUse(tool) { return WORKING_TOOLS.includes(tool) || (!!this.allowModel && LATER_TOOLS.includes(tool)); }

    askDelete() {
      if (!this.canAdd()) { this.toast(this.T.addLocked); return; }
      if (this.mode === 'edit') { this.toast(this.T.addInEdit); return; }
      if (!this.sel.size) { this.toast(this.T.noSelection); return; }
      if (this.onlyShelf()) { this.toast(this.T.shelfKeep); return; }
      this.openMenuAt('Delete');
    }
    onlyShelf() { return this.objects.every((o) => !this.sel.has(o.id) || o.shelf); }
    deleteSelected() {
      if (!this.canAdd()) { this.toast(this.T.addLocked); return; }
      if (this.mode === 'edit' || !this.sel.size) { this.toast(this.mode === 'edit' ? this.T.addInEdit : this.T.noSelection); return; }
      if (this.onlyShelf()) { this.toast(this.T.shelfKeep); return; }
      const before = this.objects.length;
      this.closeMenus();
      this.objects = this.objects.filter((o) => !this.sel.has(o.id) || o.shelf);
      const count = before - this.objects.length;
      this.sel = new Set();
      this.active = null;
      this.pushUndo();
      this.refresh();
      this.toast(`Deleted ${count} object(s)`);
      this.emit('object.delete', { count });
      this.emit('change');
    }

    /* =================== 模式 =================== */
    toggleEditMode() {
      if (this.modal) return;
      if (this.mode === 'edit') { this.setMode('object'); return; }
      this.setMode('edit');
    }
    setMode(mode) {
      if (mode === this.mode) return;
      const o = this.activeObj();
      if (mode === 'edit') {
        if (!o || o.type !== 'mesh' || !this.sel.has(o.id)) { this.toast(this.T.needMesh); return; }
        this.selVerts = new Set(o.editSel || o.mesh.verts.map((_, k) => k));
      } else if (o && o.mesh) {
        o.editSel = new Set(this.selVerts);
      }
      this.mode = mode;
      if (!WORKING_TOOLS.includes(this.tool)) this.tool = 'select';
      this.pushUndo();
      this.refresh();
      this.emit('mode', { mode });
      this.emit('change');
    }
    setSelectMode(m) {
      if (this.mode !== 'edit') { this.toast(this.T.numInObject); return; }
      const o = this.activeObj();
      if (m !== 'vertex') {
        const keep = new Set();
        const groups = m === 'edge' ? o.mesh.edges.map((e) => e.v) : o.mesh.faces;
        groups.forEach((g) => { if (g.every((k, i) => this.edgeOn(k, g[(i + 1) % g.length]))) g.forEach((k) => keep.add(k)); });
        this.selVerts = keep;
      } else this.selVerts = new Set(this.selVerts);
      this.selectMode = m;
      this.refresh();
      this.emit('selectmode', { mode: m });
    }

    /* =================== 選取 =================== */
    clickSelect(x, y, shift) {
      if (this.mode === 'edit') {
        const hit = VP.pickElement(this, x, y);
        if (!hit) { if (!shift) this.selVerts.clear(); }
        else if (hit.edge !== undefined) this.toggleEdge(hit.verts, shift);
        else if (shift) {
          const all = hit.verts.every((k) => this.selVerts.has(k));
          hit.verts.forEach((k) => (all ? this.selVerts.delete(k) : this.selVerts.add(k)));
        } else this.selVerts = new Set(hit.verts);
        this.afterElemSelect();
        return;
      }
      const id = VP.pickObject(this, x, y);
      if (!id) { if (!shift) this.sel.clear(); }
      else if (shift) {
        if (this.sel.has(id) && this.active === id) this.sel.delete(id);
        else { this.sel.add(id); this.active = id; }
      } else { this.sel = new Set([id]); this.active = id; }
      this.afterObjSelect();
    }
    selectObject(id, shift) {
      if (this.mode === 'edit') { this.toast(this.T.outlinerEdit); return; }
      if (shift) { this.sel.add(id); } else this.sel = new Set([id]);
      this.active = id;
      this.afterObjSelect();
    }
    selectAll(on) {
      if (this.mode === 'edit') {
        const o = this.activeObj();
        this.selVerts = on ? new Set(o.mesh.verts.map((_, k) => k)) : new Set();
        this.afterElemSelect();
      } else {
        this.sel = on ? new Set(this.objects.filter((o) => !o.hidden).map((o) => o.id)) : new Set();
        if (on && !this.sel.has(this.active)) this.active = [...this.sel][0];
        this.afterObjSelect();
      }
    }
    invertSelection() {
      if (this.mode === 'edit') {
        const o = this.activeObj();
        this.selVerts = new Set(o.mesh.verts.map((_, k) => k).filter((k) => !this.selVerts.has(k)));
        this.afterElemSelect();
      } else {
        this.sel = new Set(this.objects.filter((o) => !o.hidden && !this.sel.has(o.id)).map((o) => o.id));
        this.afterObjSelect();
      }
    }
    afterObjSelect() {
      this.pushUndo();
      this.refresh();
      const act = this.activeObj();
        this.emit('select', { ids: [...this.sel], active: this.active, kind: act && act.prim ? act.prim.kind : null });
      this.emit('change');
    }
    afterElemSelect() {
      this.pushUndo();
      this.refresh();
      const count = this.elementCount();
      if (count) this.emit('select.elem', { selectMode: this.selectMode, count });
      this.emit('change');
    }

    /* =================== G／R／S 變形 =================== */
    startTransform(type, opts = {}) {
      if (this.modal) return;
      this.closeMenus();
      const pivot = this.selectionPivot();
      if (!pivot) { this.toast(this.mode === 'edit' ? this.T.noSelectionEdit : this.T.noSelection); return; }
      const ps = this.cam.project(pivot) || { x: this.cam.w / 2, y: this.cam.h / 2 };
      const start = [this.mouse.x, this.mouse.y];
      const orig = this.mode === 'edit'
        ? { verts: this.activeObj().mesh.verts.map(V.copy) }
        : { objs: this.objects.filter((o) => this.sel.has(o.id) && !o.hidden).map((o) => ({ o, loc: V.copy(o.loc), rot: V.copy(o.rot), scale: V.copy(o.scale) })) };
      this.modal = {
        type, axis: opts.axis || null, via: opts.via || 'key', drag: !!opts.drag,
        pivot, ps: [ps.x, ps.y], start, orig, num: '', snap: false, turn: 0,
        lastAng: Math.atan2(-(start[1] - ps.y), start[0] - ps.x)
      };
      this.emit('transform.start', { type, mode: this.mode });
      this.updateTransform();
    }

    restoreOrig() {
      const m = this.modal;
      if (m.orig.verts) this.activeObj().mesh.verts = m.orig.verts.map(V.copy);
      else m.orig.objs.forEach((d) => { d.o.loc = V.copy(d.loc); d.o.rot = V.copy(d.rot); d.o.scale = V.copy(d.scale); });
    }

    /** 依滑鼠位置（或輸入的數字）重新計算變形結果 */
    updateTransform() {
      const m = this.modal;
      if (!m) return;
      const cam = this.cam;
      this.restoreOrig();
      const dx = this.mouse.x - m.start[0], dy = this.mouse.y - m.start[1];
      const num = m.num !== '' && m.num !== '-' && m.num !== '.' ? parseFloat(m.num) : null;
      const A = m.axis ? AXES[m.axis] : null;
      const isEdit = !!m.orig.verts;
      const o = this.activeObj();
      const selWorld = isEdit ? [...this.selVerts].map((k) => [k, VP.toWorld(o, o.mesh.verts[k])]) : null;
      const setWorld = (k, w) => { o.mesh.verts[k] = VP.toLocal(o, w); };
      let head = '';

      if (m.type === 'G') {
        let d;
        if (num !== null) d = V.mul(A || [1, 0, 0], num);
        else if (A) {
          const sa = cam.screenAxis(m.pivot, A);
          let amt = sa.pxPerUnit > 2 ? (dx * sa.dir[0] + dy * sa.dir[1]) / sa.pxPerUnit : -dy * cam.unitsPerPx(cam.toCam(m.pivot)[2]);
          if (m.snap) amt = Math.round(amt);
          d = V.mul(A, amt);
        } else {
          const upp = cam.unitsPerPx(cam.toCam(m.pivot)[2]);
          d = V.add(V.mul(cam.r, dx * upp), V.mul(cam.u, -dy * upp));
          if (m.snap) d = d.map((c) => Math.round(c));
        }
        if (isEdit) selWorld.forEach(([k, w]) => setWorld(k, V.add(w, d)));
        else m.orig.objs.forEach((s) => { s.o.loc = V.add(s.loc, d); });
        head = A ? `D: ${fmt(V.dot(d, A), 4)} m  along global ${m.axis}` : `Dx: ${fmt(d[0], 4)} m   Dy: ${fmt(d[1], 4)} m   Dz: ${fmt(d[2], 4)} m`;
      } else if (m.type === 'R') {
        const a = Math.atan2(-(this.mouse.y - m.ps[1]), this.mouse.x - m.ps[0]);
        let diff = a - m.lastAng;
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        m.turn += diff; m.lastAng = a;
        const axis = A || V.mul(cam.f, -1);
        let ang = A ? m.turn * (V.dot(A, cam.f) < 0 ? 1 : -1) : m.turn;
        if (num !== null) ang = num * DEG;
        else if (m.snap) ang = Math.round(ang / DEG / 5) * 5 * DEG;
        const Rd = M3.axisAngle(axis, ang);
        if (isEdit) selWorld.forEach(([k, w]) => setWorld(k, V.add(m.pivot, M3.mulV(Rd, V.sub(w, m.pivot)))));
        else m.orig.objs.forEach((s) => {
          s.o.rot = M3.toEuler(M3.mul(Rd, M3.fromEuler(s.rot)));
          s.o.loc = V.add(m.pivot, M3.mulV(Rd, V.sub(s.loc, m.pivot)));
        });
        head = `Rot: ${fmt(ang / DEG, 2)}°${A ? '  along global ' + m.axis : ''}`;
      } else {
        const d0 = Math.max(Math.hypot(m.start[0] - m.ps[0], m.start[1] - m.ps[1]), 12);
        let f = Math.hypot(this.mouse.x - m.ps[0], this.mouse.y - m.ps[1]) / d0;
        if (num !== null) f = num;
        else if (m.snap) f = Math.round(f * 10) / 10;
        const scaleVec = (w) => (A ? V.add(w, V.mul(A, V.dot(V.sub(w, m.pivot), A) * (f - 1))) : V.add(m.pivot, V.mul(V.sub(w, m.pivot), f)));
        if (isEdit) selWorld.forEach(([k, w]) => setWorld(k, scaleVec(w)));
        else m.orig.objs.forEach((s) => {
          if (!A) s.o.scale = V.mul(s.scale, f);
          else {
            const R = M3.fromEuler(s.rot);
            const cols = [0, 1, 2].map((c) => Math.abs(V.dot([R[c], R[3 + c], R[6 + c]], A)));
            const c = cols.indexOf(Math.max(...cols));
            s.o.scale = V.copy(s.scale); s.o.scale[c] *= f;
          }
          s.o.loc = scaleVec(s.loc);
        });
        head = A ? `Scale: ${fmt(f, 3)}  along global ${m.axis}` : `Scale X: ${fmt(f, 3)}   Y: ${fmt(f, 3)}   Z: ${fmt(f, 3)}`;
      }
      if (m.num !== '') head += `   [${m.num}|]`;
      if (m.snap) head += '   (Snap)';
      this.r.modalbar.textContent = head;
      this.refresh();
    }

    confirmTransform() {
      const m = this.modal;
      if (!m) return;
      this.modal = null;
      this.pushUndo();
      this.refresh();
      this.emit('transform.confirm', {
        type: m.type, axis: m.axis, mode: this.mode, via: m.via, numeric: m.num !== '',
        selectMode: this.mode === 'edit' ? this.selectMode : null
      });
      this.emit('change');
    }
    cancelTransform() {
      if (!this.modal) return;
      this.restoreOrig();
      this.modal = null;
      this.refresh();
      this.emit('transform.cancel', {});
    }

    /* =================== 視角 =================== */
    orbit(dx, dy, via) {
      const c = this.cam;
      c.yaw -= dx * 0.008;
      c.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, c.pitch + dy * 0.008));
      if (c.viewName !== 'User') { c.viewName = 'User'; if (c.autoOrtho) { c.ortho = false; c.autoOrtho = false; } }
      c.update();
      this.refresh();
      this.emit('view.orbit', { amount: (Math.abs(dx) + Math.abs(dy)) * 0.008, via });
    }
    pan(dx, dy, via) {
      const c = this.cam;
      const upp = c.unitsPerPx(c.dist);
      c.target = V.add(c.target, V.add(V.mul(c.r, -dx * upp), V.mul(c.u, dy * upp)));
      c.update();
      this.refresh();
      this.emit('view.pan', { amount: Math.hypot(dx, dy), via });
    }
    zoom(factor, amount, via) {
      const c = this.cam;
      c.dist = Math.max(1.5, Math.min(120, c.dist * factor));
      c.update();
      this.refresh();
      this.emit('view.zoom', { amount, via });
    }
    alignView(axis, sgn) {
      const c = this.cam;
      const names = { X: ['Right', 'Left'], Y: ['Back', 'Front'], Z: ['Top', 'Bottom'] };
      if (axis === 'Z') { c.yaw = -Math.PI / 2; c.pitch = sgn > 0 ? Math.PI / 2 : -Math.PI / 2; }
      else if (axis === 'X') { c.yaw = sgn > 0 ? 0 : Math.PI; c.pitch = 0; }
      else { c.yaw = sgn > 0 ? Math.PI / 2 : -Math.PI / 2; c.pitch = 0; }
      c.viewName = names[axis][sgn > 0 ? 0 : 1];
      if (!c.ortho) { c.ortho = true; c.autoOrtho = true; }
      c.update();
      this.refresh();
      this.emit('view.align', { axis, sgn });
    }
    togglePersp() {
      const c = this.cam;
      c.ortho = !c.ortho;
      c.autoOrtho = false;
      c.update();
      this.refresh();
      this.emit('view.persp', { ortho: c.ortho });
    }
    frame(all) {
      let pts;
      if (all || !this.selectionPivot()) pts = this.objects.filter((o) => !o.hidden).map((o) => o.loc);
      else if (this.mode === 'edit') { const o = this.activeObj(); pts = [...this.selVerts].map((k) => VP.toWorld(o, o.mesh.verts[k])); }
      else pts = this.objects.filter((o) => this.sel.has(o.id)).map((o) => o.loc);
      const c = V.avg(pts);
      const r = Math.max(1.6, ...pts.map((p) => V.len(V.sub(p, c))));
      this.cam.target = c;
      this.cam.dist = Math.max(5, r * 3.2);
      this.cam.update();
      this.refresh();
      this.emit('view.frame', { all: !!all });
    }

    /** 教學用：把畫面拉得很遠，讓玩家練習聚焦模型 */
    farView() {
      this.closeMenus();
      this.sel = new Set(['cube']);
      this.active = 'cube';
      this.cam.target = [18, 12, 0];
      this.cam.dist = 110;
      this.cam.update();
      this.refresh();
    }

    /* =================== 3D 游標 =================== */
    /** 把 3D 游標放到滑鼠位置（深度沿用目前的游標，同 Blender） */
    setCursorAt(x, y) {
      const c = this.cam;
      const depth = Math.max(c.toCam(this.cursor)[2], 1);
      const upp = c.unitsPerPx(depth);
      this.cursor = V.add(V.add(c.pos, V.mul(c.f, depth)), V.add(V.mul(c.r, (x - c.w / 2) * upp), V.mul(c.u, (c.h / 2 - y) * upp)));
      this.refresh();
    }
    resetCursor() { this.cursor = [0, 0, 0]; this.refresh(); this.emit('cursor.reset', {}); }

    /* =================== 畫面設定 =================== */
    setShading(mode) { this.shading = mode; this.refresh(); this.emit('shading', { mode }); }
    toggleXray() { this.xray = !this.xray; this.refresh(); this.emit('xray', { on: this.xray }); }

    setTool(id, label) {
      if (LATER_TOOLS.includes(id) && !this.allowModel) { this.toast(fill(this.T.toolLater, { name: label })); return; }
      if (!this.canUse(id)) { this.toast(fill(this.T.toolLocked, { name: label })); return; }
      this.tool = id;
      this.refresh();
      this.emit('tool', { name: id });
    }

    /* =================== 檔案（模擬） =================== */
    save(forceDialog) {
      this.closeMenus();
      if (this.fileName && !forceDialog) {
        this.toast(fill(this.T.saved, { name: this.fileName }));
        this.emit('file.save', { name: this.fileName });
        return;
      }
      this.openSaveDialog();
    }
    doImport(fmtId) {
      this.toast(fill(this.T.importMsg, { fmt: '.' + fmtId }), 3200);
      this.emit('file.import', { format: fmtId });
    }

    /* =================== 目標（擺道具） =================== */
    computeTargetMatch() {
      if (!this.target) { this.targetMatch = null; return; }
      const o = this.obj('cube');
      const t = this.target;
      if (!o) { this.targetMatch = null; return; }
      const loc = V.len(V.sub(o.loc, t.loc)) < 0.4;
      // 立方體對稱，旋轉以 90° 為週期比較
      const mod = (a) => { const d = ((a / DEG) % 90 + 90) % 90; return Math.min(d, 90 - d); };
      const rot = mod(o.rot[0]) < 7 && mod(o.rot[1]) < 7 && mod(o.rot[2] - t.rot[2]) < 7;
      const scale = o.scale.every((s) => Math.abs(Math.abs(s) - 1.5) < 0.16);
      this.targetMatch = { loc, rot, scale, all: loc && rot && scale };
    }

    /* =================== 介面建立 =================== */
    build() {
      const T = this.T;
      this.root.classList.add('fb');
      this.root.innerHTML = `
        <header class="fb-top">
          <span class="fb-logo">${I('logo')}</span>
          <nav class="fb-menus">${['File', 'Edit', 'Render', 'Window', 'Help'].map((n) => `<button type="button" data-menu="${n}">${n}</button>`).join('')}</nav>
          <nav class="fb-tabs">${WORKSPACES.map((n, i) => `<button type="button" class="${i ? '' : 'is-on'}" data-ws="${n}">${n}</button>`).join('')}<span class="fb-plus">+</span></nav>
          <span class="fb-filename"></span>
        </header>
        <div class="fb-main">
          <section class="fb-view">
            <div class="fb-vhead">
              <span class="fb-hbtn fb-editor">${I('editor')}${I('chevron', 'sm')}</span>
              <button type="button" class="fb-hbtn fb-modebtn" data-menu="Mode">${I('object')}<span class="fb-modename">Object Mode</span>${I('chevron', 'sm')}</button>
              <span class="fb-selmodes">
                <button type="button" data-selmode="vertex" title="Vertex（1）">${I('vert')}</button><button type="button" data-selmode="edge" title="Edge（2）">${I('edge')}</button><button type="button" data-selmode="face" title="Face（3）">${I('face')}</button>
              </span>
              ${[['View'], ['Select'], ['Add'], ['Object', 'object'], ['Mesh', 'edit'], ['Vertex', 'edit'], ['Edge', 'edit'], ['Face', 'edit'], ['UV', 'edit']].map(([n, m]) => `<button type="button" class="fb-hmenu" data-menu="${n}"${m ? ` data-in="${m}"` : ''}>${n}</button>`).join('')}
              <span class="fb-spacer"></span>
              <span class="fb-hbtn">${I('global')}Global${I('chevron', 'sm')}</span>
              <span class="fb-hbtn">${I('pivot')}${I('chevron', 'sm')}</span>
              <span class="fb-hbtn">${I('magnet')}${I('chevron', 'sm')}</span>
              <span class="fb-hbtn">${I('proportional')}</span>
              <span class="fb-spacer"></span>
              <button type="button" class="fb-hbtn fb-ovbtn" data-menu="Overlays" title="Overlays">${I('overlays')}${I('chevron', 'sm')}</button>
              <button type="button" class="fb-hbtn fb-xraybtn" title="Toggle X-Ray（Alt+Z）">${I('xray')}</button>
              <span class="fb-shading">${['wire', 'solid', 'material', 'rendered'].map((s) => `<button type="button" data-shading="${s}" title="${s}">${I(s)}</button>`).join('')}</span>
              <div class="fb-modalbar" hidden></div>
            </div>
            <div class="fb-wrap">
              <canvas class="fb-canvas"></canvas>
              <div class="fb-info"><div class="fb-info-view"></div><div class="fb-info-obj"></div></div>
              <div class="fb-toolbar"></div>
              <div class="fb-navball" aria-hidden="true"></div>
              <div class="fb-navbtns">
                <button type="button" data-nav="zoom" title="Zoom（拖曳）">${I('zoom')}</button>
                <button type="button" data-nav="pan" title="Move（拖曳）">${I('hand')}</button>
                <button type="button" data-nav="camera" title="Camera">${I('camera')}</button>
                <button type="button" data-nav="persp" title="Perspective／Orthographic（Numpad 5）">${I('gridview')}</button>
              </div>
              <div class="fb-op" hidden></div>
              <div class="fb-toast" hidden></div>
            </div>
          </section>
          <aside class="fb-side">
            <section class="fb-outliner">
              <div class="fb-panelhead">${I('editor')}<span class="fb-search">${I('zoom')}Search</span></div>
              <div class="fb-tree"></div>
            </section>
            <section class="fb-props">
              <div class="fb-proptabs">${['tool', 'render', 'camera', 'scene', 'world', 'collection', 'object', 'wrench', 'mesh', 'material2'].map((n) => `<span class="${n === 'object' ? 'is-on' : ''}">${I(n)}</span>`).join('')}</div>
              <div class="fb-propbody"></div>
            </section>
          </aside>
        </div>
        <section class="fb-timeline">
          <div class="fb-tlhead">
            <span class="fb-hbtn">${I('editor')}${I('chevron', 'sm')}</span><span>View</span><span>Marker</span><span>Playback ${I('chevron', 'sm')}</span>
            <span class="fb-spacer"></span>
            <span class="fb-play">${I('prev')}${I('play')}${I('next')}</span>
            <span class="fb-spacer"></span>
            <span class="fb-field">1</span><span class="fb-field">Start <b>1</b></span><span class="fb-field">End <b>250</b></span>
          </div>
          <div class="fb-ruler">${Array.from({ length: 22 }, (_, i) => `<span>${i * 12}</span>`).join('')}<i class="fb-playhead">1</i></div>
        </section>
        <footer class="fb-status"><span class="fb-hints"></span><span class="fb-status-right">${esc(T.statusRight)}</span></footer>
        <div class="fb-menulayer"></div>
        <div class="fb-tip" hidden></div>
        <div class="fb-dialog" hidden></div>`;
      const q = (s) => this.root.querySelector(s);
      this.r = {
        wrap: q('.fb-wrap'), canvas: q('.fb-canvas'), info: q('.fb-info'), infoView: q('.fb-info-view'), infoObj: q('.fb-info-obj'),
        toolbar: q('.fb-toolbar'), tree: q('.fb-tree'), propbody: q('.fb-propbody'), modename: q('.fb-modename'),
        hmenus: [...this.root.querySelectorAll('.fb-hmenu')], selmodes: q('.fb-selmodes'), modalbar: q('.fb-modalbar'), op: q('.fb-op'), toast: q('.fb-toast'), menulayer: q('.fb-menulayer'),
        tip: q('.fb-tip'), dialog: q('.fb-dialog'), hints: q('.fb-hints'), filename: q('.fb-filename'), xraybtn: q('.fb-xraybtn'),
        shading: q('.fb-shading'), vhead: q('.fb-vhead'), top: q('.fb-top'), menus: q('.fb-menus'), tabs: q('.fb-tabs'),
        outliner: q('.fb-outliner'), props: q('.fb-props'), view: q('.fb-view'), navbtns: q('.fb-navbtns'), navball: q('.fb-navball'), timeline: q('.fb-timeline'),
        status: q('.fb-status'), modebtn: q('.fb-modebtn'), ovbtn: q('.fb-ovbtn'), fileBtn: q('[data-menu="File"]'), addBtn: q('[data-menu="Add"]')
      };
      this.ctx = this.r.canvas.getContext('2d');
      this.buildProps();
    }

    /** 給導覽框使用：名稱 → 介面元素 */
    region(name) {
      const r = this.r;
      return {
        topbar: r.top, menus: r.menus, file: r.fileBtn, workspaces: r.tabs, viewport: r.view, viewHeader: r.vhead,
        info: r.info, toolbar: r.toolbar, outliner: r.outliner, properties: r.props, mode: r.modebtn,
        selectModes: r.selmodes, shading: r.shading, xray: r.xraybtn, overlays: r.ovbtn, nav: r.navbtns,
        gizmo: r.navbtns, timeline: r.timeline, status: r.status, navball: r.navball, canvas: r.wrap, op: r.op, add: r.addBtn
      }[name] || null;
    }

    buildToolbar() {
      const list = this.mode === 'edit' ? TOOLS_EDIT : TOOLS_OBJECT;
      const key = this.mode + '|' + this.tool + '|' + !!this.allowModel;
      if (this._tbKey === key) return;
      this._tbKey = key;
      this.r.toolbar.innerHTML = list.map((t) => (t
        ? `<button type="button" class="${t[0] === this.tool ? 'is-on' : ''}${this.canUse(t[0]) ? '' : ' is-dim'}" data-tool="${t[0]}" data-label="${t[1]}" data-key="${t[2]}">${I(t[0])}</button>`
        : '<i></i>')).join('');
    }

    /** 左下方設定面板（Blender 的 Adjust Last Operation） */
    renderOp() {
      const op = this.modal ? null : this.lastOp, el = this.r.op;
      el.hidden = !op;
      if (!op) { this._opKey = null; return; }
      const def = this.opDef(), vals = this.opValues();
      const key = op.id + (op.op || '') + op.fold;
      if (this._opKey !== key) {
        this._opKey = key;
        el.innerHTML = `<button type="button" class="fb-op-h" data-opfold>${I(op.fold ? 'chevronR' : 'chevron', 'sm')}${def.op}</button>` +
          (op.fold ? '' : def.params.map((p) => `<div class="fb-oprow"><label for="op-${p[0]}">${p[1]}</label><span>
            <button type="button" data-opstep="-1" data-op="${p[0]}" aria-label="${p[1]} 減少">‹</button><input id="op-${p[0]}" data-opin="${p[0]}" spellcheck="false" autocomplete="off"><button type="button" data-opstep="1" data-op="${p[0]}" aria-label="${p[1]} 增加">›</button></span></div>`).join('') +
          (def.info || []).map(([a, b]) => `<div class="fb-oprow is-info"><label>${a}</label><span>${b}</span></div>`).join(''));
      }
      el.querySelectorAll('input').forEach((inp) => {
        if (document.activeElement === inp) return;
        const p = def.params.find((x) => x[0] === inp.dataset.opin), v = vals[p[0]];
        inp.value = p[5] ? v : fmt(v, 4) + (p[6] === undefined ? ' m' : p[6]);
      });
    }

    buildProps() {
      const row = (label, k, i) => `<div class="fb-prow"><label>${label}</label><input data-prop="${k}" data-i="${i}" spellcheck="false"><span class="fb-lock"></span></div>`;
      const fold = this.T.propFolds.map((n) => `<div class="fb-fold">${I('chevronR', 'sm')}${n}</div>`).join('');
      this.r.propbody.innerHTML = `
        <div class="fb-pname">${I('object')}<span class="fb-objname">Cube</span></div>
        <div class="fb-pname is-field">${I('object')}<span class="fb-objname">Cube</span></div>
        <div class="fb-fold is-open">${I('chevron', 'sm')}Transform</div>
        <div class="fb-transform">
          ${row('Location X', 'loc', 0)}${row('Y', 'loc', 1)}${row('Z', 'loc', 2)}
          <div class="fb-gap"></div>
          ${row('Rotation X', 'rot', 0)}${row('Y', 'rot', 1)}${row('Z', 'rot', 2)}
          <div class="fb-prow"><label>Mode</label><span class="fb-select">XYZ Euler${I('chevron', 'sm')}</span></div>
          <div class="fb-gap"></div>
          ${row('Scale X', 'scale', 0)}${row('Y', 'scale', 1)}${row('Z', 'scale', 2)}
        </div>
        ${fold}`;
      this.r.inputs = [...this.r.propbody.querySelectorAll('input')];
      this.r.objnames = [...this.r.propbody.querySelectorAll('.fb-objname')];
    }

    /* =================== 畫面更新 =================== */
    refresh() {
      this.computeTargetMatch();
      this.dirty = true;
      if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); });
    }

    render() {
      if (!this.dirty) return;
      this.dirty = false;
      const o = this.activeObj();
      const r = this.r;
      VP.draw(this);
      this.buildToolbar();
      this.renderOp();

      // 標頭
      r.hmenus.forEach((b) => { b.hidden = b.dataset.in !== undefined && b.dataset.in !== this.mode; });
      r.modename.textContent = this.mode === 'edit' ? 'Edit Mode' : 'Object Mode';
      r.selmodes.hidden = this.mode !== 'edit';
      r.selmodes.querySelectorAll('button').forEach((b) => b.classList.toggle('is-on', b.dataset.selmode === this.selectMode));
      r.shading.querySelectorAll('button').forEach((b) => b.classList.toggle('is-on', b.dataset.shading === this.shading));
      r.xraybtn.classList.toggle('is-on', this.xray);
      r.modalbar.hidden = !this.modal;
      r.vhead.classList.toggle('is-modal', !!this.modal);
      r.filename.textContent = this.fileName ? this.fileName : this.T.untitled;

      // 左上資訊
      r.infoView.textContent = `${this.cam.viewName} ${this.cam.ortho ? 'Orthographic' : 'Perspective'}`;
      r.infoObj.textContent = o ? (this.mode === 'edit' ? `(1) ${o.name} | ${o.name}` : `(1) Collection | ${o.name}`) : '(1) Collection';

      // 大綱
      r.tree.innerHTML = `
        <div class="fb-trow lvl0">${I('scene')}Scene Collection</div>
        <div class="fb-trow lvl1">${I('chevron', 'sm')}${I('collection')}Collection<span class="fb-trow-r">${I('eye')}</span></div>
        ${this.objects.slice().sort((a, b) => (a.name < b.name ? -1 : 1)).map((ob) => `
          <div class="fb-trow lvl2${this.sel.has(ob.id) ? ' is-sel' : ''}${ob.id === this.active ? ' is-active' : ''}${ob.hidden ? ' is-hidden' : ''}" data-obj="${ob.id}">
            ${I('chevronR', 'sm')}${I(ob.type === 'mesh' ? 'object' : ob.type)}<span>${ob.name}</span>
            <span class="fb-trow-r"><button type="button" data-eye="${ob.id}">${I(ob.hidden ? 'eyeOff' : 'eye')}</button>${I('camera', 'dim')}</span>
          </div>`).join('')}`;

      // 屬性
      r.props.classList.toggle('is-empty', !o);
      if (o) {
        r.objnames.forEach((n) => { n.textContent = o.name; });
        r.inputs.forEach((inp) => {
          if (document.activeElement === inp) return;
          const k = inp.dataset.prop, i = +inp.dataset.i;
          const v = o[k][i];
          inp.value = k === 'loc' ? `${fmt(v, 4)} m` : k === 'rot' ? `${fmt(v / DEG, 1)}°` : (Math.round(v * 1000) / 1000).toFixed(3);
        });
      }

      // 狀態列
      const hints = this.modal ? (this.modal.op ? this.T.status[this.modal.stage === 'pick' ? 'pick' : this.modal.op] : this.T.status.modal) : this.mode === 'edit' ? this.T.status.edit : this.T.status.normal.concat(this.canAdd() ? this.T.status.add : []);
      r.hints.innerHTML = hints.map(([k, t]) => `<span><kbd>${esc(k)}</kbd>${esc(t)}</span>`).join('');
    }

    resize() {
      const w = this.r.wrap.clientWidth, h = this.r.wrap.clientHeight;
      if (!w || !h) return;
      this.r.canvas.width = Math.round(w * this.dpr);
      this.r.canvas.height = Math.round(h * this.dpr);
      this.cam.setSize(w, h);
      this.refresh();
    }

    toast(msg, ms = 1800) {
      const t = this.r.toast;
      t.textContent = msg;
      t.hidden = false;
      t.classList.remove('is-on');
      void t.offsetWidth;
      t.classList.add('is-on');
      clearTimeout(this._toastT);
      this._toastT = setTimeout(() => { t.hidden = true; }, ms);
    }

    /* =================== 選單 =================== */
    menuItems(name) {
      const T = this.T, Z = T.zh;
      const item = (label, extra = {}) => Object.assign({ label, zh: Z[label] || '' }, extra);
      const locked = () => this.toast(T.menuLocked);
      const exportList = () => FORMATS.map((f) => (f ? item(f[0], { disabled: f[1] === false, action: () => (f[1] ? this.openExport(f[1]) : locked()) }) : { sep: true }));
      const importList = () => FORMATS.filter((f) => f && f[1]).map(([l, id]) => item(l, { action: () => this.doImport(id) }));
      const transform = () => item('Transform', { sub: [
        item('Move', { key: 'G', action: () => this.startTransform('G') }), item('Rotate', { key: 'R', action: () => this.startTransform('R') }),
        item('Scale', { key: 'S', action: () => this.startTransform('S') })
      ] });
      const model = (label, op, key) => item(label, { key, icon: op, action: () => this.startOp(op, { via: 'menu' }) });
      switch (name) {
        case 'File': return [
          item('New', { key: 'Ctrl N', icon: 'addcube', action: locked }), item('Open...', { key: 'Ctrl O', icon: 'collection', action: locked }),
          item('Open Recent', { key: 'Shift Ctrl O', sub: [item('(無最近檔案)', { disabled: true })] }), item('Revert', { disabled: true }),
          item('Recover', { sub: [item('Last Session', { action: locked }), item('Auto Save...', { action: locked })] }), { sep: true },
          item('Save', { key: 'Ctrl S', action: () => this.save() }), item('Save As...', { key: 'Shift Ctrl S', action: () => this.save(true) }),
          item('Save Copy...', { action: locked }), item('Save Incremental', { key: 'Ctrl Alt S', disabled: true }), { sep: true },
          item('Link...', { disabled: true }), item('Append...', { disabled: true }), item('Data Previews', { sub: [item('(練習中無內容)', { disabled: true })] }), { sep: true },
          item('Project', { sub: [item('(練習中無內容)', { disabled: true })] }), { sep: true },
          item('Import', { sub: importList() }), item('Export', { sub: exportList() }), { sep: true },
          item('External Data', { sub: [item('(練習中無內容)', { disabled: true })] }), item('Clean Up', { sub: [item('(練習中無內容)', { disabled: true })] }), { sep: true },
          item('Defaults', { sub: [item('(練習中無內容)', { disabled: true })] }), { sep: true },
          item('Quit', { key: 'Ctrl Q', action: () => this.toast(T.quitMsg) })
        ];
        case 'Edit': return [
          item('Undo', { key: 'Ctrl Z', action: () => this.undo() }), item('Redo', { key: 'Shift Ctrl Z', action: () => this.redo() }), { sep: true },
          item('Undo History', { disabled: true }), { sep: true }, item('Preferences...', { action: locked })
        ];
        case 'Render': return [item('Render Image', { key: 'F12', action: locked }), item('Render Animation', { key: 'Ctrl F12', action: locked })];
        case 'Window': return [item('New Window', { action: locked }), item('Toggle Window Fullscreen', { action: locked })];
        case 'Help': return [item('Manual', { key: 'F1', action: locked }), item('About Blender', { action: locked })];
        case 'View': return [
          item('Frame Selected', { key: 'Numpad .', action: () => this.frame(false) }), item('Frame All', { key: 'Home', action: () => this.frame(true) }), { sep: true },
          item('Perspective/Orthographic', { key: 'Numpad 5', action: () => this.togglePersp() }),
          item('Viewpoint', { sub: [
            item('Front', { key: 'Numpad 1', action: () => this.alignView('Y', -1) }), item('Right', { key: 'Numpad 3', action: () => this.alignView('X', 1) }),
            item('Top', { key: 'Numpad 7', action: () => this.alignView('Z', 1) })
          ] })
        ];
        // 圓形選單：dir 為數字鍵盤方位，按對應數字可直接選擇
        case 'ViewPie': {
          const view = (label, dir, axis, sgn) => item(label, { dir, icon: 'gridview', action: () => this.alignView(axis, sgn) });
          return [
            view('Left', 4, 'X', -1), view('Right', 6, 'X', 1), view('Bottom', 2, 'Z', -1), view('Top', 8, 'Z', 1), view('Front', 7, 'Y', -1), view('Back', 9, 'Y', 1),
            item('View Camera', { dir: 1, icon: 'camera', action: () => this.toast(T.camView) }), item('View Selected', { dir: 3, icon: 'zoom', action: () => this.frame(false) })
          ];
        }
        case 'ShadingPie': {
          const shade = (label, dir, id) => item(label, { dir, icon: id, action: () => this.setShading(id) });
          return [shade('Wireframe', 4, 'wire'), shade('Solid', 6, 'solid'), shade('Material Preview', 2, 'material'), shade('Rendered', 8, 'rendered')];
        }
        case 'SnapPie': return [
          ...[['Cursor to Grid', 4], ['Selection to Grid', 6], ['Selection to Cursor', 8], ['Selection to Cursor (Keep Offset)', 7], ['Selection to Active', 9], ['Cursor to Active', 3]]
            .map(([l, dir]) => item(l, { dir, icon: l.startsWith('Cursor') ? 'cursor' : 'select', action: locked })),
          item('Cursor to World Origin', { dir: 1, icon: 'cursor', action: () => this.resetCursor() }),
          item('Cursor to Selected', { dir: 2, icon: 'cursor', action: () => {
            const p = this.selectionPivot();
            if (!p) { this.toast(T.noSelection); return; }
            this.cursor = V.copy(p); this.refresh(); this.emit('cursor.set', {});
          } })
        ];
        case 'Select': return [
          item('All', { key: 'A', action: () => this.selectAll(true) }), item('None', { key: 'Alt A', action: () => this.selectAll(false) }),
          item('Invert', { key: 'Ctrl I', action: () => this.invertSelection() })
        ];
        case 'Add': {
          const add = (label, kind) => item(label, { icon: kind, action: () => this.addPrim(kind) });
          const later = (label, icon) => item(label, { icon, action: () => this.toast(fill(T.primLocked, { name: label })) });
          return [
            item('Mesh', { icon: 'mesh', sub: [
              add('Plane', 'plane'), add('Cube', 'cube'), later('Circle', 'circle'), later('Quad Sphere', 'sphere'), add('UV Sphere', 'sphere'), later('Ico Sphere', 'sphere'),
              add('Cylinder', 'cylinder'), add('Cone', 'cone'), add('Torus', 'torus'), { sep: true }, later('Grid', 'gridview'), later('Monkey', 'mesh')
            ] }),
            ...['Curve', 'Surface', 'Metaball', 'Text'].map((n) => item(n, { disabled: true })), { sep: true },
            ...['Armature', 'Lattice'].map((n) => item(n, { disabled: true })), { sep: true }, ...['Empty', 'Image'].map((n) => item(n, { disabled: true })), { sep: true },
            item('Light', { disabled: true, icon: 'light' }), item('Camera', { disabled: true, icon: 'camera' })
          ];
        }
        case 'Delete': return [
          item('Delete selected objects?', { disabled: true }), { sep: true },
          item('Delete', { key: 'Enter', action: () => this.deleteSelected() }), item('Cancel', { key: 'Esc' })
        ];
        case 'Mesh': return [transform(), { sep: true }, item('Duplicate', { key: 'Shift D', action: locked }), item('Extrude', { icon: 'extrude', sub: [model('Extrude Faces', 'extrude', 'E')] })];
        case 'Vertex': return [item('Bevel Vertices', { key: 'Shift Ctrl B', action: locked }), item('Merge', { disabled: true })];
        case 'Edge': return [model('Bevel Edges', 'bevel', 'Ctrl B'), { sep: true }, model('Loop Cut and Slide', 'loopcut', 'Ctrl R')];
        case 'Face': return [model('Extrude Faces', 'extrude', 'E'), model('Inset Faces', 'inset', 'I')];
        case 'UV': return [item('Unwrap', { key: 'U', action: locked })];
        case 'Object': return [transform(), { sep: true }, item('Delete', { key: 'X', action: () => this.askDelete() })];
        case 'Mode': return [
          item('Object Mode', { icon: 'object', action: () => this.setMode('object') }), item('Edit Mode', { key: 'Tab', icon: 'mesh', action: () => this.setMode('edit') }),
          item('Sculpt Mode', { disabled: true }), item('Vertex Paint', { disabled: true }), item('Weight Paint', { disabled: true }), item('Texture Paint', { disabled: true })
        ];
        case 'Overlays': return [
          item('Floor', { check: this.overlay.floor, action: () => { this.overlay.floor = !this.overlay.floor; this.refresh(); } })
        ];
        default: return [];
      }
    }

    openMenu(anchor, name) {
      if (this.modal) return;
      const wasOpen = this.openName === name;
      this.closeMenus();
      if (wasOpen) return;
      this.openName = name;
      anchor.classList.add('is-open');
      this._anchor = anchor;
      const rr = this.root.getBoundingClientRect();
      const ar = anchor.getBoundingClientRect();
      const s = rr.width / this.root.offsetWidth || 1;
      const el = this.renderMenu(this.menuItems(name), 0);
      el.style.left = (ar.left - rr.left) / s + 'px';
      el.style.top = (ar.bottom - rr.top) / s + 'px';
      if (name === 'Overlays') { el.style.left = ''; el.style.right = (rr.right - ar.right) / s + 'px'; }
      this.r.menulayer.appendChild(el);
      this.menuVia = 'header';
      this.emit('menu.open', { name, via: 'header' });
    }

    /** 在滑鼠位置開啟選單（Shift+A、X） */
    openMenuAt(name) {
      this.closeMenus();
      this.openName = name;
      const pie = /Pie$/.test(name);
      const el = pie ? this.renderPie(name, this.menuItems(name)) : this.renderMenu(this.menuItems(name), 0);
      this.r.menulayer.appendChild(el);
      const w = this.r.wrap, inside = this.mouse.inside;
      const x = w.offsetLeft + this.r.view.offsetLeft + (inside ? this.mouse.x : this.cam.w / 2), y = this.r.view.offsetTop + w.offsetTop + (inside ? this.mouse.y : this.cam.h / 3);
      const base = this.r.view.offsetParent === this.root ? [0, 0] : [this.r.view.offsetParent.offsetLeft, this.r.view.offsetParent.offsetTop];
      const W = this.root.clientWidth; // 高度限制在對話框上方（43cqw）
      if (pie) { // 以滑鼠為圓心，靠近邊緣時往內移
        const u = this.unit();
        el.style.left = Math.max(17 * u, Math.min(x + base[0], W - 17 * u)) + 'px';
        el.style.top = Math.max(10 * u, Math.min(y + base[1], 35 * u)) + 'px';
      } else {
        el.style.left = Math.max(0, Math.min(x + base[0], W - el.offsetWidth * 2)) + 'px';
        el.style.top = Math.max(0, Math.min(y + base[1], this.unit() * 43 - el.offsetHeight)) + 'px';
      }
      this.menuVia = 'key';
      this.emit('menu.open', { name, via: 'key' });
    }

    /** 圓形選單（` 視角、Z 檢視模式、Shift+S 吸附） */
    renderPie(name, items) {
      const el = document.createElement('div');
      el.className = 'fb-menu fb-pie';
      el.innerHTML = `<b>${esc(this.T.pies[name] || '')}</b><i></i>`;
      items.forEach((it) => {
        const b = document.createElement('button'), [x, y] = PIE_POS[it.dir];
        b.type = 'button';
        b.className = 'fb-mi';
        b.dataset.dir = it.dir;
        b.style.left = x + 'cqw';
        b.style.top = y + 'cqw';
        b.innerHTML = `<span class="fb-mi-ic">${I(it.icon)}</span><span class="fb-mi-l">${esc(it.label)}${it.zh ? `<em>${esc(it.zh)}</em>` : ''}</span><span class="fb-mi-k">${it.dir}</span>`;
        b.addEventListener('click', (e) => { e.stopPropagation(); this.closeMenus(); it.action(); });
        el.appendChild(b);
      });
      return el;
    }

    renderMenu(items, depth) {
      const el = document.createElement('div');
      el.className = 'fb-menu';
      items.forEach((it) => {
        if (it.sep) { el.insertAdjacentHTML('beforeend', '<hr>'); return; }
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fb-mi' + (it.disabled ? ' is-disabled' : '') + (it.sub ? ' has-sub' : '');
        b.innerHTML = `<span class="fb-mi-ic">${it.check !== undefined ? (it.check ? I('check') : '') : it.icon ? I(it.icon) : ''}</span>
          <span class="fb-mi-l">${esc(it.label)}${it.zh ? `<em>${esc(it.zh)}</em>` : ''}</span>
          <span class="fb-mi-k">${it.sub ? I('chevronR', 'sm') : esc(it.key || '')}</span>`;
        if (it.sub) {
          b.addEventListener('pointerenter', () => {
            el.querySelectorAll(':scope > .fb-sub').forEach((x) => x.remove());
            el.querySelectorAll(':scope > .fb-mi').forEach((x) => x.classList.remove('is-hover'));
            b.classList.add('is-hover');
            const sub = this.renderMenu(it.sub, depth + 1);
            sub.classList.add('fb-sub');
            sub.style.top = b.offsetTop + 'px';
            el.appendChild(sub);
            // 子選單會碰到對話框時往上移
            const s = this.root.getBoundingClientRect().width / this.root.offsetWidth || 1;
            const over = (sub.getBoundingClientRect().bottom - this.root.getBoundingClientRect().top) / s - this.unit() * 43;
            if (over > 0) sub.style.top = b.offsetTop - over + 'px';
          });
        } else {
          b.addEventListener('pointerenter', () => {
            el.querySelectorAll(':scope > .fb-sub').forEach((x) => x.remove());
            el.querySelectorAll(':scope > .fb-mi').forEach((x) => x.classList.remove('is-hover'));
          });
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            if (it.disabled) return;
            this.closeMenus();
            if (it.action) it.action();
          });
        }
        el.appendChild(b);
      });
      return el;
    }

    closeMenus() {
      if (!this.r) return;
      this.r.menulayer.innerHTML = '';
      if (this._anchor) this._anchor.classList.remove('is-open');
      this._anchor = null;
      this.openName = null;
    }

    /** 匯出視窗（Blender File View 的簡化版；檔案與資料夾都是虛構的） */
    openExport(fmtId) {
      const T = this.T, X = T.exportWin, d = this.r.dialog, title = FMT_NAME[fmtId];
      const base = (this.fileName || 'Untitled.blend').replace(/\.blend$/i, '');
      const row = (a, b) => `<div class="fb-fvr"><span>${a}</span><span class="fb-fvv">${b}</span></div>`;
      const sect = (t, body) => `<div class="fb-fvs"><b>${I('chevron', 'sm')}${t}</b>${body}</div>`;
      d.hidden = false;
      d.innerHTML = `<div class="fb-fv">
          <div class="fb-fv-h">${I('logo')}Blender File View</div>
          <div class="fb-fv-l">${X.side.map(([h, list]) => `<b>${I('chevron', 'sm')}${esc(h)}</b>${list.map((n, i) => `<span class="${h === 'System' && n === 'Documents' ? 'is-on' : ''}">${I('collection')}${esc(n)}</span>`).join('')}`).join('')}</div>
          <div class="fb-fv-m">
            <div class="fb-fv-path">C:\\Users\\Builder\\Documents\\</div>
            <div class="fb-fv-list"><div class="is-head"><span>Name</span><span>Date Modified</span><span>Size</span></div>${X.files.map((f) => `<div><span>${I('collection')}${esc(f)}</span><span>—</span><span></span></div>`).join('')}</div>
          </div>
          <div class="fb-fv-r">
            ${row('Operator Presets', '—')}${fmtId === 'fbx' ? row('Path Mode', 'Auto') + row('Batch Mode', 'Off') : ''}
            ${sect('Include', `<label><input type="checkbox" data-fv="sel">Selected Objects<em>${esc(X.selOnly)}</em></label>`)}
            ${sect('Transform', row('Scale', '1.00') + row('Forward', '-Z Forward') + row('Up', 'Y Up'))}
          </div>
          <div class="fb-fv-b"><input class="fb-dlg-in" value="${esc(base)}.${fmtId}" spellcheck="false" aria-label="${esc(X.name)}"><button type="button" class="is-primary" data-dlg="ok">${title}</button><button type="button" data-dlg="cancel">Cancel</button></div>
        </div>`;
      const inp = d.querySelector('.fb-dlg-in');
      setTimeout(() => inp.focus(), 30);
      const done = (ok) => {
        d.hidden = true;
        if (!ok) return;
        let n = inp.value.trim() || 'Untitled';
        if (!n.toLowerCase().endsWith('.' + fmtId)) n += '.' + fmtId;
        this.toast(fill(T.exportMsg, { name: n }), 2600);
        this.emit('file.export', { format: fmtId, selected: d.querySelector('[data-fv]').checked });
      };
      d.onclick = (e) => { const b = e.target.closest('[data-dlg]'); if (b) done(b.dataset.dlg === 'ok'); };
      inp.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') done(true);
        if (e.key === 'Escape') done(false);
      };
    }

    openSaveDialog() {
      const T = this.T;
      const d = this.r.dialog;
      d.hidden = false;
      d.innerHTML = `<div class="fb-dlg">
          <div class="fb-dlg-h">${esc(T.saveTitle)}</div>
          <div class="fb-dlg-path">C:\\Users\\Builder\\Documents\\</div>
          <label>${esc(T.saveLabel)}<input class="fb-dlg-in" value="${esc(this.fileName || 'my_first_scene.blend')}" spellcheck="false"></label>
          <div class="fb-dlg-b"><button type="button" data-dlg="cancel">${esc(T.cancel)}</button><button type="button" class="is-primary" data-dlg="ok">${esc(T.saveOk)}</button></div>
        </div>`;
      const inp = d.querySelector('input');
      setTimeout(() => { inp.focus(); inp.select(); }, 30);
      const done = (ok) => {
        d.hidden = true;
        if (!ok) return;
        let n = inp.value.trim() || 'untitled';
        if (!/\.blend$/i.test(n)) n += '.blend';
        this.fileName = n;
        this.refresh();
        this.toast(fill(T.saved, { name: n }));
        this.emit('file.save', { name: n });
      };
      d.onclick = (e) => { const b = e.target.closest('[data-dlg]'); if (b) done(b.dataset.dlg === 'ok'); };
      inp.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') done(true);
        if (e.key === 'Escape') done(false);
      };
    }

    /* =================== 操作綁定 =================== */
    local(e) {
      const rect = this.r.canvas.getBoundingClientRect();
      const s = rect.width / this.cam.w || 1;
      return { x: (e.clientX - rect.left) / s, y: (e.clientY - rect.top) / s };
    }

    bind() {
      const r = this.r;
      const cv = r.canvas;

      /* ---- 介面按鈕 ---- */
      this.root.addEventListener('click', (e) => {
        const t = e.target;
        const menu = t.closest('[data-menu]');
        if (menu) { this.openMenu(menu, menu.dataset.menu); return; }
        const ws = t.closest('[data-ws]');
        if (ws) { if (ws.dataset.ws !== 'Layout') this.toast(this.T.workspaceLocked); this.emit('workspace', { name: ws.dataset.ws }); return; }
        const sm = t.closest('[data-selmode]');
        if (sm) { this.setSelectMode(sm.dataset.selmode); return; }
        const sh = t.closest('[data-shading]');
        if (sh) { this.setShading(sh.dataset.shading); return; }
        if (t.closest('.fb-xraybtn')) { this.toggleXray(); return; }
        const tool = t.closest('[data-tool]');
        if (tool) { this.setTool(tool.dataset.tool, tool.dataset.label); return; }
        const eye = t.closest('[data-eye]');
        if (eye) {
          const o = this.obj(eye.dataset.eye);
          o.hidden = !o.hidden;
          if (o.hidden) this.sel.delete(o.id);
          if (o.hidden && this.mode === 'edit' && o.id === this.active) this.setMode('object');
          this.refresh();
          return;
        }
        const row = t.closest('[data-obj]');
        if (row) { this.selectObject(row.dataset.obj, e.shiftKey || e.ctrlKey); return; }
        const nav = t.closest('[data-nav]');
        if (nav && !this._navDragged) {
          if (nav.dataset.nav === 'persp') this.togglePersp();
          else if (nav.dataset.nav === 'camera') this.toast(this.T.camView);
        }
      });

      /* 點選單外側關閉選單 */
      document.addEventListener('pointerdown', (e) => {
        if (this.openName && !e.target.closest('.fb-menu') && !e.target.closest('[data-menu]')) this.closeMenus();
      }, true);
      /* 選單開啟時，滑到其他標題列選單直接切換（與 Blender 相同） */
      this.root.addEventListener('pointerover', (e) => {
        const m = e.target.closest('.fb-menus [data-menu], .fb-vhead .fb-hmenu');
        if (m && this.openName && this.openName !== m.dataset.menu && ['File', 'Edit', 'Render', 'Window', 'Help', 'View', 'Select', 'Add', 'Object', 'Mesh', 'Vertex', 'Edge', 'Face', 'UV'].includes(this.openName)) {
          this.openMenu(m, m.dataset.menu);
        }
      });

      /* 工具列提示 */
      r.toolbar.addEventListener('pointerover', (e) => {
        const b = e.target.closest('[data-tool]');
        if (!b) return;
        clearTimeout(this._tipT);
        this._tipT = setTimeout(() => {
          const zh = this.T.tools[b.dataset.tool] || '';
          r.tip.innerHTML = `<b>${esc(b.dataset.label)}</b>${zh ? `<em>${esc(zh)}</em>` : ''}${b.dataset.key ? `<kbd>${esc(b.dataset.key)}</kbd>` : ''}`;
          const rr = this.root.getBoundingClientRect(), br = b.getBoundingClientRect();
          const s = rr.width / this.root.offsetWidth || 1;
          r.tip.style.left = (br.right - rr.left) / s + 6 + 'px';
          r.tip.style.top = (br.top - rr.top) / s + 'px';
          r.tip.hidden = false;
        }, 350);
      });
      r.toolbar.addEventListener('pointerout', () => { clearTimeout(this._tipT); r.tip.hidden = true; });

      /* 屬性欄位 */
      r.propbody.addEventListener('focusin', (e) => { if (e.target.tagName === 'INPUT') setTimeout(() => e.target.select(), 0); });
      r.propbody.addEventListener('keydown', (e) => {
        if (e.target.tagName !== 'INPUT') return;
        e.stopPropagation();
        if (e.key === 'Enter') e.target.blur();
        if (e.key === 'Escape') { this.dirty = true; e.target.blur(); }
      });
      r.propbody.addEventListener('change', (e) => {
        const inp = e.target;
        const o = this.activeObj();
        const v = parseFloat(String(inp.value).replace(/[^\d.\-]/g, ''));
        if (!o || Number.isNaN(v)) { this.refresh(); return; }
        const k = inp.dataset.prop, i = +inp.dataset.i;
        o[k][i] = k === 'rot' ? v * DEG : v;
        this.pushUndo();
        this.refresh();
        this.emit('prop.edit', { prop: k, index: i });
        this.emit('change');
      });
      r.propbody.addEventListener('focusout', () => this.refresh());

      /* 新增後的設定面板 */
      r.op.addEventListener('click', (e) => {
        if (!this.lastOp) return;
        if (e.target.closest('[data-opfold]')) { this.lastOp.fold = !this.lastOp.fold; this.refresh(); return; }
        const b = e.target.closest('[data-opstep]');
        if (!b) return;
        const p = this.opDef().params.find((x) => x[0] === b.dataset.op);
        this.setOp(p[0], this.opValues()[p[0]] + (p[5] ? 1 : 0.1) * +b.dataset.opstep);
      });
      r.op.addEventListener('focusin', (e) => { if (e.target.tagName === 'INPUT') setTimeout(() => e.target.select(), 0); });
      r.op.addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT' && e.key === 'Enter') { e.stopPropagation(); e.target.blur(); } });
      r.op.addEventListener('change', (e) => this.setOp(e.target.dataset.opin, parseFloat(e.target.value)));
      r.op.addEventListener('focusout', () => this.refresh());

      /* ---- 3D 視窗：滑鼠 ---- */
      let drag = null;
      cv.addEventListener('contextmenu', (e) => e.preventDefault());
      this.root.addEventListener('contextmenu', (e) => { if (!e.target.closest('input')) e.preventDefault(); });

      cv.addEventListener('pointerdown', (e) => {
        const p = this.local(e);
        this.mouse.x = p.x; this.mouse.y = p.y;
        this.closeMenus();
        if (this.modal) {
          if (e.button === 0) this.confirmTransform();
          else if (e.button === 2) this.cancelTransform();
          e.preventDefault();
          return;
        }
        if (e.button === 1) {
          e.preventDefault();
          drag = { kind: e.shiftKey ? 'pan' : e.ctrlKey ? 'zoom' : 'orbit', x: e.clientX, y: e.clientY, via: 'mouse' };
          cv.setPointerCapture(e.pointerId);
          return;
        }
        if (e.button === 2 && e.shiftKey) {
          this.setCursorAt(p.x, p.y);
          drag = { kind: 'cursor' };
          cv.setPointerCapture(e.pointerId);
          return;
        }
        if (e.button !== 0) return;
        const nav = VP.pickNav(this, p.x, p.y);
        if (nav) {
          drag = { kind: 'orbit', x: e.clientX, y: e.clientY, via: 'gizmo', nav, moved: 0 };
          cv.setPointerCapture(e.pointerId);
          return;
        }
        const h = VP.pickHandle(this, p.x, p.y);
        if (h) {
          if (FakeBlender.MESH_OPS[h.kind]) this.startOp(h.kind, { via: 'gizmo', drag: true });
          else this.startTransform(h.kind, { axis: h.axis, via: 'gizmo', drag: true });
          drag = { kind: 'gizmo' };
          cv.setPointerCapture(e.pointerId);
          return;
        }
        if (this.tool === 'loopcut' && this.mode === 'edit') {
          const edge = this.hoverRing();
          if (edge !== undefined) {
            this.startOp('loopcut', { via: 'gizmo', drag: true, edge });
            drag = { kind: 'gizmo' };
            cv.setPointerCapture(e.pointerId);
            return;
          }
        }
        if (this.tool === 'cursor') {
          this.setCursorAt(p.x, p.y);
          drag = { kind: 'cursor' };
          cv.setPointerCapture(e.pointerId);
          return;
        }
        drag = { kind: 'click', x0: p.x, y0: p.y, shift: e.shiftKey };
        cv.setPointerCapture(e.pointerId);
      });

      cv.addEventListener('pointermove', (e) => {
        const p = this.local(e);
        this.mouse.x = p.x; this.mouse.y = p.y; this.mouse.inside = true;
        if (this.modal) {
          if (this.modal.snap !== e.ctrlKey) this.modal.snap = e.ctrlKey;
          this.updateTransform();
          return;
        }
        if (!drag) {
          // 滑過把手／座標軸球時的提示
          const h = VP.pickHandle(this, p.x, p.y);
          const hk = h ? h.kind + (h.axis || '') : null;
          const nh = !!VP.pickNav(this, p.x, p.y);
          if (this.tool === 'loopcut' || hk !== this.hoverHandle || nh !== this.navHover) { this.hoverHandle = hk; this.navHover = nh; this.refresh(); }
          return;
        }
        if (drag.kind === 'cursor') { this.setCursorAt(p.x, p.y); return; }
        const s = this.cam.w / this.r.canvas.getBoundingClientRect().width;
        if (drag.kind === 'orbit' || drag.kind === 'pan' || drag.kind === 'zoom') {
          const dx = (e.clientX - drag.x) * s, dy = (e.clientY - drag.y) * s;
          drag.x = e.clientX; drag.y = e.clientY;
          if (drag.nav) drag.moved = (drag.moved || 0) + Math.abs(dx) + Math.abs(dy);
          if (drag.nav && drag.moved < 3) return;
          if (drag.kind === 'orbit') this.orbit(dx, dy, drag.via);
          else if (drag.kind === 'pan') this.pan(dx, dy, drag.via);
          else this.zoom(Math.exp(dy * 0.01), Math.abs(dy) / 30, drag.via);
        } else if (drag.kind === 'click') {
          if (!this.box && Math.hypot(p.x - drag.x0, p.y - drag.y0) > 5) this.box = { x0: drag.x0, y0: drag.y0 };
          if (this.box) { this.box.x1 = p.x; this.box.y1 = p.y; this.refresh(); }
        }
      });

      cv.addEventListener('pointerup', (e) => {
        const p = this.local(e);
        if (!drag) return;
        const d = drag;
        drag = null;
        if (d.kind === 'cursor') { this.emit('cursor.set', {}); return; }
        if (d.kind === 'gizmo') { if (this.modal) this.confirmTransform(); return; }
        if (d.nav && (d.moved || 0) < 3 && d.nav.axis) { this.alignView(d.nav.axis, d.nav.sgn); return; }
        if (d.kind !== 'click') return;
        if (this.box) {
          const b = this.box;
          this.box = null;
          const hits = VP.pickBox(this, b.x0, b.y0, b.x1, b.y1);
          if (this.mode === 'edit') {
            this.selVerts = d.shift ? new Set([...this.selVerts, ...hits]) : new Set(hits);
            this.afterElemSelect();
          } else {
            this.sel = d.shift ? new Set([...this.sel, ...hits]) : new Set(hits);
            if (hits.length) this.active = hits[0];
            this.afterObjSelect();
          }
          return;
        }
        this.clickSelect(p.x, p.y, d.shift);
      });
      cv.addEventListener('pointerleave', () => {
        this.mouse.inside = false;
        if (this.navHover || this.hoverHandle) { this.navHover = false; this.hoverHandle = null; this.refresh(); }
      });

      cv.addEventListener('wheel', (e) => {
        e.preventDefault();
        if (this.modal) { if (this.modal.op) this.stepOp(e.deltaY > 0 ? -1 : 1); return; }
        this.zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12, 1, 'mouse');
      }, { passive: false });

      /* 右側導覽按鈕：拖曳縮放／平移 */
      r.navbtns.addEventListener('pointerdown', (e) => {
        const b = e.target.closest('[data-nav]');
        if (!b || e.button !== 0 || !['zoom', 'pan'].includes(b.dataset.nav)) return;
        e.preventDefault();
        this._navDragged = false;
        const kind = b.dataset.nav;
        let lx = e.clientX, ly = e.clientY;
        const move = (ev) => {
          const s = this.cam.w / this.r.canvas.getBoundingClientRect().width;
          const dx = (ev.clientX - lx) * s, dy = (ev.clientY - ly) * s;
          lx = ev.clientX; ly = ev.clientY;
          if (Math.abs(dx) + Math.abs(dy) > 0) this._navDragged = true;
          if (kind === 'zoom') this.zoom(Math.exp(dy * 0.01), Math.abs(dy) / 30, 'gizmo');
          else this.pan(dx, dy, 'gizmo');
        };
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          setTimeout(() => { this._navDragged = false; }, 0);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      });

      /* ---- 鍵盤 ---- */
      document.addEventListener('keydown', (e) => this.onKey(e));
      document.addEventListener('keyup', (e) => {
        if (this.modal && e.key === 'Control') { this.modal.snap = false; this.updateTransform(); }
      });
    }

    onKey(e) {
      if (this.disabled) return;
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (!this.r.dialog.hidden) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const ctrl = e.ctrlKey || e.metaKey;

      /* 變形中 */
      if (this.modal) {
        const m = this.modal;
        if (m.op) { this.opKey(e, k); return; }
        if (k === 'Control') { m.snap = true; this.updateTransform(); return; }
        if (k === 'Escape') { e.preventDefault(); this.cancelTransform(); return; }
        if (k === 'Enter' || k === ' ') { e.preventDefault(); e.stopImmediatePropagation(); this.confirmTransform(); return; }
        if (['x', 'y', 'z'].includes(k) && !ctrl) {
          const A = k.toUpperCase();
          m.axis = m.axis === A ? null : A;
          this.updateTransform();
          return;
        }
        if (['g', 'r', 's'].includes(k) && !ctrl && m.type !== k.toUpperCase()) {
          const type = k.toUpperCase();
          this.restoreOrig();
          this.modal = null;
          this.startTransform(type, { via: m.via });
          return;
        }
        if (/^[0-9.]$/.test(k)) { m.num += k; this.updateTransform(); return; }
        if (k === '-') { m.num = m.num.startsWith('-') ? m.num.slice(1) : '-' + m.num; this.updateTransform(); return; }
        if (k === 'Backspace') { m.num = m.num.slice(0, -1); this.updateTransform(); return; }
        return;
      }

      if (k === 'Escape') { this.closeMenus(); return; }
      if (/Pie$/.test(this.openName || '') && /^(Digit|Numpad)[1-9]$/.test(e.code || '')) {
        const b = this.r.menulayer.querySelector(`[data-dir="${e.code.slice(-1)}"]`);
        if (b) { e.preventDefault(); b.click(); return; }
      }
      if (ctrl && (k === 'r' || k === 'b')) { e.preventDefault(); this.startOp(k === 'r' ? 'loopcut' : 'bevel'); return; } // 同時避免瀏覽器重新整理
      if (this.openName === 'Delete' && k === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); this.deleteSelected(); return; }
      if (ctrl && k === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
      if (ctrl && k === 'y') { e.preventDefault(); this.redo(); return; }
      if (ctrl && k === 's') { e.preventDefault(); this.save(e.shiftKey); return; }
      if (ctrl && k === 'i') { e.preventDefault(); this.invertSelection(); return; }
      if (e.altKey && k === 'z') { e.preventDefault(); this.toggleXray(); return; }
      if (e.altKey && k === 'a') { e.preventDefault(); this.selectAll(false); return; }
      if (k === 'Tab') { e.preventDefault(); this.toggleEditMode(); return; }

      if (e.code && e.code.startsWith('Numpad')) {
        const n = e.code.slice(6);
        const map = { 1: ['Y', -1], 3: ['X', 1], 7: ['Z', 1] };
        if (map[n]) { e.preventDefault(); this.alignView(map[n][0], ctrl ? -map[n][1] : map[n][1]); return; }
        if (n === '5') { e.preventDefault(); this.togglePersp(); return; }
        if (n === 'Decimal') { e.preventDefault(); this.frame(false); return; }
      }
      if (k === 'Home') { e.preventDefault(); this.frame(true); return; }
      if (ctrl || e.altKey) return;

      if (e.shiftKey && k === 'c') { e.preventDefault(); this.resetCursor(); this.frame(true); return; }
      if (e.shiftKey && k === 's') { e.preventDefault(); this.openMenuAt('SnapPie'); return; }
      if (e.shiftKey && k === 'z') { e.preventDefault(); this.setShading(this.shading === 'wire' ? 'solid' : 'wire'); return; }
      if (k === 'z') { e.preventDefault(); this.openMenuAt('ShadingPie'); return; }
      if (e.code === 'Backquote' || k === '`') { e.preventDefault(); this.openMenuAt('ViewPie'); return; }
      if (k === 'g' || k === 'r' || k === 's') { this.startTransform(k.toUpperCase()); return; }
      if (k === 'a' && e.shiftKey) {
        e.preventDefault();
        if (!this.canAdd()) this.toast(this.T.addLocked);
        else if (this.mode === 'edit') this.toast(this.T.addInEdit);
        else this.openMenuAt('Add');
        return;
      }
      if (k === 'e') { this.startOp('extrude'); return; }
      if (k === 'i') { this.startOp('inset'); return; }
      if (k === 'x') { this.askDelete(); return; }
      if (k === 'Delete') { this.deleteSelected(); return; }
      if (k === 'a') { this.selectAll(true); return; }
      if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
        this.setSelectMode(['vertex', 'edge', 'face'][+e.code.slice(5) - 1]);
      }
    }
  }

  window.FakeBlender = FakeBlender;
})();
