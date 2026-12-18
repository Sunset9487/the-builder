/* =====================================================================
 * meshtools.js — 編輯模式的四個建模工具：擠出、內嵌、倒角、環切
 * ---------------------------------------------------------------------
 * 擴充 FakeBlender（需在 blender.js 之後載入），網格計算在 meshops.js。
 *   startOp(工具, {via, drag})   開始操作（E／I／Ctrl+B／Ctrl+R、工具把手、選單）
 *   完成時送出事件 mesh.op {op, via, numeric, dir, segments, cuts}
 *   之後可在左下角面板修改數值（lastOp），會從操作前的網格重新計算
 * 只有 fb.allowModel 為 true 的單元可以使用。
 * ===================================================================== */
(function () {
  'use strict';
  const { V } = window.Mini3D;
  const O = window.MeshOps;
  const VP = window.FBViewport;
  const FB = window.FakeBlender;
  const P = FB.prototype;
  const fmt = (n, d = 4) => (Math.abs(n) < 5e-5 ? 0 : n).toFixed(d);

  /** 面板參數：[鍵, 名稱, 預設, 最小, 最大, 整數, 單位] */
  const OPS = {
    extrude: { op: 'Extrude Region and Move', need: 'face', params: [['dist', 'Move Z', 0, -50, 50, false, ' m']], info: [['Orientation', 'Normal']] },
    inset: { op: 'Inset Faces', need: 'face', params: [['thickness', 'Thickness', 0, 0, 50, false, ' m'], ['depth', 'Depth', 0, -50, 50, false, ' m']] },
    bevel: { op: 'Bevel', need: 'edge', params: [['width', 'Width', 0, 0, 50, false, ' m'], ['segments', 'Segments', 1, 1, 12, true]], info: [['Affect', 'Edges']] },
    loopcut: { op: 'Loop Cut and Slide', params: [['cuts', 'Number of Cuts', 1, 1, 12, true], ['factor', 'Factor', 0, -1, 1, false, '']] }
  };
  FB.MESH_OPS = OPS;

  /** 依參數計算結果並套用到物件 */
  function apply(fb, d) {
    const o = fb.obj(d.id), p = d.p;
    let r;
    if (d.op === 'extrude') r = O.extrude(d.base, d.items, p.dist);
    else if (d.op === 'inset') r = O.inset(d.base, d.items, p.thickness, p.depth);
    else if (d.op === 'bevel') r = p.width > 1e-4 ? O.bevel(d.base, d.items, p.width, p.segments) : { mesh: d.base, sel: d.baseSel };
    else r = O.loopcut(d.base, d.items[0], p.cuts, p.factor);
    o.mesh = r.mesh;
    fb.selVerts = r.sel;
  }

  P.selectedFaces = function () {
    return this.activeObj().mesh.faces.map((f, i) => i).filter((i) => this.faceOn(this.activeObj().mesh.faces[i]));
  };
  /** 可以倒角的選取邊（平面外圍的開放邊不能倒角） */
  P.selectedEdges = function () {
    const m = this.activeObj().mesh, open = new Set(m.edges.filter((e) => e.faces.length !== 2).flatMap((e) => e.v));
    return m.edges.map((e, i) => i).filter((i) => m.edges[i].v.every((k) => !open.has(k)) && this.edgeOn(...m.edges[i].v));
  };

  P.startOp = function (op, opts = {}) {
    if (this.modal) return;
    this.closeMenus();
    const T = this.T;
    if (!this.allowModel) { this.toast(T.toolLater.replace('{name}', T.tools[op] || op)); return; }
    if (this.mode !== 'edit') { this.toast(T.opNeedEdit); return; }
    const o = this.activeObj(), mesh = o.mesh;
    let items = [];
    if (OPS[op].need === 'face') {
      items = this.selectedFaces();
      if (!items.length) { this.toast(T.opNeedFace); return; }
      if (items.length === mesh.faces.length && !mesh.open) { this.toast(T.opAllFaces); return; }
    } else if (OPS[op].need === 'edge') {
      items = this.selectedEdges();
      if (!items.length) { this.toast(T.opNeedEdge); return; }
    }
    const pivot = this.selectionPivot() || o.loc;
    const ps = this.cam.project(pivot) || { x: this.cam.w / 2, y: this.cam.h / 2 };
    const start = [this.mouse.x, this.mouse.y];
    const m = this.modal = {
      type: 'OP', op, id: o.id, via: opts.via || 'key', drag: !!opts.drag, pivot, ps: [ps.x, ps.y], start, last: start.slice(), num: '', snap: false,
      base: mesh, baseSel: this.selVerts, baseMode: this.selectMode, items, acc: 0,
      p: Object.fromEntries(OPS[op].params.map((x) => [x[0], x[2]]))
    };
    if (op === 'extrude') {
      const n = O.regionNormal(mesh, items), c = VP.toWorld(o, [0, 0, 0]);
      m.normal = V.norm(V.sub(VP.toWorld(o, n), c));
    }
    if (op === 'loopcut') {
      m.stage = 'pick';
      if (opts.edge !== undefined) { m.items = [opts.edge]; this.beginSlide(); return; }
      m.items = [];
    }
    this.emit('op.start', { op });
    this.updateOp();
  };

  /** 環切第二階段：已選定位置，移動滑鼠滑動切線 */
  P.beginSlide = function () {
    const m = this.modal;
    if (!m.items.length) { this.toast(this.T.opNeedRing); return; }
    m.stage = 'slide';
    m.num = '';
    m.start = [this.mouse.x, this.mouse.y];
    this.selectMode = this.selectMode === 'face' ? 'edge' : this.selectMode; // 與 Blender 相同：面模式會切到線模式
    const o = this.obj(m.id), v = m.base.edges[m.items[0]].v.map((k) => this.cam.project(VP.toWorld(o, m.base.verts[k])));
    m.axis2 = v[0] && v[1] ? [v[1].x - v[0].x, v[1].y - v[0].y] : [100, 0];
    this.updateOp();
  };

  /** 滑鼠附近可以環切的邊 */
  P.hoverRing = function () {
    const hit = VP.pickElement(this, this.mouse.x, this.mouse.y, 'edge', 70);
    if (!hit) return undefined;
    return O.ringOf(this.activeObj().mesh, hit.edge).faces.length ? hit.edge : undefined;
  };

  P.updateOp = function () {
    const m = this.modal, p = m.p, cam = this.cam;
    const x = this.mouse.x, y = this.mouse.y, dx = x - m.start[0], dy = y - m.start[1];
    const num = /\d/.test(m.num) ? parseFloat(m.num) : null;
    const upp = cam.unitsPerPx(cam.toCam(m.pivot)[2]);
    const dist = (a, b) => Math.hypot(a - m.ps[0], b - m.ps[1]);
    let head = '';
    if (m.op === 'extrude') {
      const sa = cam.screenAxis(m.pivot, m.normal);
      let d = sa.pxPerUnit > 4 ? (dx * sa.dir[0] + dy * sa.dir[1]) / sa.pxPerUnit : -dy * upp;
      if (m.snap) d = Math.round(d * 10) / 10;
      p.dist = num !== null ? num : d;
      head = `D: ${fmt(p.dist)} m  along normal`;
    } else if (m.op === 'inset') {
      // 往中心移動增加厚度；按住 Ctrl 改調深度
      if (m.snap) p.depth -= (y - m.last[1]) * upp;
      else m.acc += (dist(...m.last) - dist(x, y)) * upp;
      m.last = [x, y];
      p.thickness = Math.min(O.insetMax(m.base, m.items), num !== null ? Math.abs(num) : Math.max(0, m.acc));
      head = `Thickness: ${fmt(p.thickness)} m,  Depth (Ctrl): ${fmt(p.depth)} m`;
    } else if (m.op === 'bevel') {
      const w = (dist(x, y) - dist(...m.start)) * upp;
      p.width = Math.min(O.bevelMax(m.base, m.items), num !== null ? Math.abs(num) : Math.max(0, w));
      head = `Width: ${fmt(p.width)} m,  Segments (滾輪): ${p.segments}`;
    } else if (m.stage === 'pick') {
      if (num !== null) p.cuts = Math.max(1, Math.min(12, Math.round(num)));
      const e = this.hoverRing();
      m.items = e === undefined ? [] : [e];
      this.r.modalbar.textContent = `Number of Cuts (滾輪): ${p.cuts}`;
      this.refresh();
      return;
    } else {
      const l2 = m.axis2[0] ** 2 + m.axis2[1] ** 2 || 1;
      const f = ((dx * m.axis2[0] + dy * m.axis2[1]) / l2) * (p.cuts + 1);
      p.factor = Math.max(-1, Math.min(1, num !== null ? num : f));
      head = `Edge Slide: ${fmt(p.factor, 3)}`;
    }
    if (m.num !== '') head += `   [${m.num}|]`;
    apply(this, m);
    this.r.modalbar.textContent = head;
    this.refresh();
  };

  P.confirmOp = function () {
    const m = this.modal;
    if (m.stage === 'pick') { this.beginSlide(); return; }
    // 沒有移動就確定：不留下看不見的重疊面
    const flat = { extrude: m.p.dist, inset: m.p.thickness + Math.abs(m.p.depth), bevel: m.p.width }[m.op];
    if (flat !== undefined && Math.abs(flat) < 0.005) { this.cancelOp(); this.toast(this.T.opNoMove); return; }
    this.modal = null;
    this.pushUndo();
    this.lastOp = { op: m.op, id: m.id, base: m.base, baseSel: m.baseSel, items: m.items, p: m.p, fold: false };
    this.refresh();
    this.emit('mesh.op', {
      op: m.op, via: m.via, numeric: m.num !== '', dir: m.op === 'extrude' ? (m.p.dist > 0 ? 'out' : 'in') : null,
      segments: m.p.segments || 0, cuts: m.p.cuts || 0
    });
    this.emit('change');
  };
  P.cancelOp = function () {
    const m = this.modal;
    if (m.stage === 'slide' && !m.drag) { // 右鍵：切線留在正中央（同 Blender）
      m.p.factor = 0;
      apply(this, m);
      this.confirmOp();
      return;
    }
    this.modal = null;
    this.obj(m.id).mesh = m.base;
    this.selVerts = m.baseSel;
    this.selectMode = m.baseMode;
    this.refresh();
    this.emit('transform.cancel', {});
  };
  /** 滾輪：倒角段數、環切刀數 */
  P.stepOp = function (n) {
    const m = this.modal, key = m.op === 'bevel' ? 'segments' : m.stage === 'pick' ? 'cuts' : null;
    if (!key) return;
    m.num = m.stage === 'pick' ? '' : m.num;
    m.p[key] = Math.max(1, Math.min(12, m.p[key] + n));
    this.updateOp();
  };
  P.opKey = function (e, k) {
    const m = this.modal;
    if (k === 'Control') { m.snap = true; return; }
    if (e.ctrlKey && ['r', 'b'].includes(k)) { e.preventDefault(); return; }
    if (k === 'Escape') { e.preventDefault(); this.cancelOp(); return; }
    if (k === 'Enter' || k === ' ') { e.preventDefault(); e.stopImmediatePropagation(); this.confirmOp(); return; }
    if (/^[0-9.]$/.test(k)) m.num += k;
    else if (k === '+' || k === '=' || k === 'PageUp') { this.stepOp(1); return; }
    else if (k === 'PageDown' || (k === '-' && m.stage === 'pick')) { this.stepOp(-1); return; }
    else if (k === '-') m.num = m.num.startsWith('-') ? m.num.slice(1) : '-' + m.num;
    else if (k === 'Backspace') m.num = m.num.slice(0, -1);
    else return;
    this.updateOp();
  };

  /** 左下角面板改數值：從操作前的網格重新計算，不另外佔一步復原 */
  P.setMeshOp = function (key, v) {
    const op = this.lastOp;
    op.p[key] = v;
    if (op.op === 'inset') op.p.thickness = Math.min(op.p.thickness, O.insetMax(op.base, op.items));
    if (op.op === 'bevel') op.p.width = Math.min(op.p.width, O.bevelMax(op.base, op.items));
    apply(this, op);
    this.history[this.hIndex] = this.snapshot();
    this.refresh();
    this.emit('op.change', { key, value: op.p[key], op: op.op });
    this.emit('change');
  };

  /** 環切預覽：回傳 { ring, ts }（viewport.js 繪製黃線用） */
  P.loopPreview = function () {
    if (this.mode !== 'edit') return null;
    const m = this.modal;
    let edge, cuts = 1;
    if (m) { if (m.stage !== 'pick') return null; edge = m.items[0]; cuts = m.p.cuts; }
    else if (this.tool === 'loopcut' && this.mouse.inside && !this.navHover) edge = this.hoverRing();
    if (edge === undefined) return null;
    return { ring: O.ringOf(this.activeObj().mesh, edge), ts: O.cutAt(cuts, 0) };
  };

  /* ---- 讓原本的滑鼠／鍵盤流程也能處理這些操作 ---- */
  [['updateTransform', 'updateOp'], ['confirmTransform', 'confirmOp'], ['cancelTransform', 'cancelOp']].forEach(([a, b]) => {
    const orig = P[a];
    P[a] = function () { return this.modal && this.modal.op ? this[b]() : orig.call(this); };
  });
})();
