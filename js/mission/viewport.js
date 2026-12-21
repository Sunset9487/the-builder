/* =====================================================================
 * viewport.js — 練習視窗的 3D 繪製與點選
 * ---------------------------------------------------------------------
 * 以 Canvas 2D 繪製（畫家演算法排序面）：地板格線、物件、編輯模式的
 * 點／線／面、目標虛線框、3D 游標、工具把手、右上角座標軸球。
 * 只讀取 FakeBlender 的狀態，不修改狀態。
 * ===================================================================== */
(function () {
  'use strict';
  const { V, M3, G2 } = window.Mini3D;

  const C = {
    bg: '#3d3d3d',
    grid: [255, 255, 255],
    x: '#ff3352', y: '#8bdc00', z: '#2890ff',
    xDark: '#9a2a3c', yDark: '#5a8a12', zDark: '#2a5a96',
    sel: '#ffaa40', selOther: '#e86a00', edit: '#ffa000',
    wire: 'rgba(0,0,0,.82)',
    ghost: '#6ee7ff', ghostOk: '#7dff9b'
  };
  const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const AXIS_COLORS = [C.x, C.y, C.z];

  /* ---------- 物件幾何 ---------- */
  function matrixOf(o) {
    const R = M3.fromEuler(o.rot);
    return { R, loc: o.loc, scale: o.scale };
  }
  function toWorld(o, v) {
    const R = M3.fromEuler(o.rot);
    return V.add(o.loc, M3.mulV(R, [v[0] * o.scale[0], v[1] * o.scale[1], v[2] * o.scale[2]]));
  }
  function toLocal(o, p) {
    const R = M3.fromEuler(o.rot);
    const l = M3.mulV(M3.transpose(R), V.sub(p, o.loc));
    return [l[0] / (o.scale[0] || 1e-6), l[1] / (o.scale[1] || 1e-6), l[2] / (o.scale[2] || 1e-6)];
  }

  /** 計算網格的世界座標、投影、面方向（每格繪製與點選共用） */
  /** base：true＝編輯用的原始網格，否則為套用修改器後的結果 */
  function meshInfo(fb, o, base) {
    const cam = fb.cam;
    const mesh = base ? o.mesh : fb.evalMesh(o);
    const world = mesh.verts.map((v) => toWorld(o, v));
    const proj = world.map((p) => cam.project(p));
    const faces = mesh.faces.map((f, i) => {
      const w = f.map((k) => world[k]);
      const n = window.MeshOps.normalOf(w, w.map((_, k) => k));
      const center = V.avg(w);
      const toEye = cam.ortho ? V.mul(cam.f, -1) : V.sub(cam.pos, center);
      const facing = V.dot(n, toEye) > 0;
      const front = facing || !!mesh.open;
      const pts = f.map((k) => proj[k]);
      const ok = pts.every(Boolean);
      return {
        i, idx: f, n: facing ? n : V.mul(n, mesh.open ? -1 : 1), front, ok,
        poly: ok ? pts.map((p) => [p.x, p.y]) : null,
        depth: ok ? pts.reduce((s, p) => s + p.z, 0) / pts.length : 0
      };
    });
    return { mesh, world, proj, faces };
  }

  /** 該邊是否可見（實體模式下至少屬於一個正面） */
  /** 世界座標 p 是否被模型的其他面擋住（skip：不檢查含有這些頂點的面） */
  function occluded(fb, info, p, skip) {
    const cam = fb.cam, s = cam.project(p);
    if (!s) return true;
    const eye = cam.ortho ? V.sub(p, V.mul(cam.f, 1000)) : cam.pos;
    const dir = V.sub(p, eye), len = V.len(dir);
    return info.faces.some((f) => {
      if (!f.front || !f.ok || skip.some((k) => f.idx.includes(k)) || !G2.inPoly([s.x, s.y], f.poly)) return false;
      const t = V.dot(f.n, V.sub(info.world[f.idx[0]], eye)) / (V.dot(f.n, dir) || 1e-9);
      return (1 - t) * len > 0.02;
    });
  }
  function edgeVisible(fb, info, e) {
    if (fb.xray || fb.shading === 'wire') return true;
    if (!e.faces.some((fi) => info.faces[fi].front)) return false;
    return !occluded(fb, info, V.avg(e.v.map((k) => info.world[k])), e.v);
  }
  function vertVisible(fb, info, o, vi) {
    if (fb.xray || fb.shading === 'wire') return true;
    if (!info.seen) { info.seen = new Set(); info.faces.forEach((f) => { if (f.front) f.idx.forEach((k) => info.seen.add(k)); }); }
    if (!info.seen.has(vi)) return false;
    info.hid = info.hid || new Map();
    if (!info.hid.has(vi)) info.hid.set(vi, occluded(fb, info, info.world[vi], [vi]));
    return !info.hid.get(vi);
  }

  /* ---------- 繪製 ---------- */
  function draw(fb) {
    const ctx = fb.ctx;
    const cam = fb.cam;
    const W = cam.w, H = cam.h;
    const u = fb.unit();
    ctx.save();
    ctx.setTransform(fb.dpr, 0, 0, fb.dpr, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);

    if (fb.overlay.floor) drawGrid(fb, ctx);

    /* 面（所有網格物件一起排序） */
    const infos = new Map();
    const polys = [];
    fb.objects.forEach((o) => {
      if (o.hidden || o.type !== 'mesh') return;
      const info = meshInfo(fb, o);
      infos.set(o.id, info);
      info.faces.forEach((f) => { if (f.ok) polys.push({ o, f }); });
    });
    if (fb.shading !== 'wire') {
      polys.sort((a, b) => b.f.depth - a.f.depth);
      const base = fb.shading === 'solid' ? 178 : fb.shading === 'material' ? 196 : 205;
      polys.forEach(({ o, f }) => {
        if (!f.front && !fb.xray) return;
        const light = 0.42 + 0.42 * Math.max(0, -V.dot(f.n, cam.f)) + 0.16 * Math.max(0, f.n[2]);
        let r = base * light, g = base * light, b = base * light;
        if (fb.shading === 'material') { r *= 1.02; g *= 0.98; b *= 0.94; }
        if (fb.shading === 'rendered') { r *= 1.05; g *= 1.0; b *= 0.92; }
        // 物件有材質時，只有材質預覽與算圖檢視看得到顏色
        if (o.color && (fb.shading === 'material' || fb.shading === 'rendered')) { r *= o.color[0]; g *= o.color[1]; b *= o.color[2]; }
        const mat = fb.shading !== 'solid' && o.slots && o.slots[Math.min(o.slots.length - 1, (infos.get(o.id).mesh.fm || [])[f.i] || 0)];
        if (mat) [r, g, b] = shadeMat(fb, mat, f);
        const a = fb.xray ? 0.32 : 1;
        ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${a})`;
        pathPoly(ctx, f.poly);
        ctx.fill();
        if (!fb.xray) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.6; ctx.stroke(); }
        // 編輯模式：選取中的面
        const cage = o.mods && o.mods.length; // 有修改器時，點線面改畫在原始網格上（見 drawMeshLines）
        if (!cage && fb.mode === 'edit' && o.id === fb.active && fb.faceOn(f.idx)) {
          ctx.fillStyle = fb.selectMode === 'face' ? 'rgba(255,186,120,.5)' : 'rgba(255,160,0,.28)';
          pathPoly(ctx, f.poly);
          ctx.fill();
        }
        // 編輯模式：邊跟著面一起畫，比較近的面會自然蓋住後方的邊
        if (!cage && fb.mode === 'edit' && o.id === fb.active && !fb.xray) {
          f.poly.forEach((a, k) => {
            const n = (k + 1) % f.poly.length;
            const on = fb.edgeOn(f.idx[k], f.idx[n]);
            line(ctx, a, f.poly[n], on ? (fb.selectMode === 'face' ? '#ffe3c4' : C.edit) : 'rgba(0,0,0,.9)', on ? 2.2 : 1.2);
          });
        }
      });
    }

    /* 線框、外框、編輯模式元素 */
    fb.objects.forEach((o) => {
      if (o.hidden) return;
      if (o.type === 'mesh') drawMeshLines(fb, ctx, o, infos.get(o.id));
      else if (o.type === 'camera') drawCameraObj(fb, ctx, o);
      else if (o.type === 'light') drawLightObj(fb, ctx, o);
    });

    drawLabels(fb, ctx, u);
    if (fb.target) drawGhost(fb, ctx);
    drawCursor3D(fb, ctx, u);

    // 選取物件的原點
    if (fb.mode === 'object') {
      fb.objects.forEach((o) => {
        if (o.hidden || !fb.sel.has(o.id)) return;
        const p = cam.project(o.loc);
        if (!p) return;
        dot(ctx, p.x, p.y, Math.max(2.5, u * 0.22), o.id === fb.active ? C.sel : C.selOther, 'rgba(0,0,0,.8)');
      });
    }

    drawLoopPreview(fb, ctx);
    if (fb.modal) drawModal(fb, ctx, u);
    else drawToolGizmo(fb, ctx, u);
    if (fb.box) {
      const b = fb.box;
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.min(b.x0, b.x1) + 0.5, Math.min(b.y0, b.y1) + 0.5, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
      ctx.setLineDash([]);
    }
    drawNavGizmo(fb, ctx, u);
    ctx.restore();
  }

  /** 材質的簡化打光：漫射＋反光＋環境反射＋自發光（每個面一種顏色） */
  const LIGHT = V.norm([0.35, -0.6, 0.75]);
  function shadeMat(fb, m, f) {
    const base = window.FakeBlender.toRgb(m.color).map((x) => x / 255), glow = window.FakeBlender.toRgb(m.emit).map((x) => x / 255);
    const n = f.n, eye = V.mul(fb.cam.f, -1), nl = Math.max(0, V.dot(n, LIGHT));
    const h = V.norm(V.add(LIGHT, eye)), smooth = 1 - m.rough;
    const spec = Math.pow(Math.max(0, V.dot(n, h)), 4 + 150 * smooth * smooth) * (0.12 + 1.1 * smooth * smooth);
    // 環境反射：上亮下暗的攝影棚，側面有一道柔光；越光滑對比越強
    const ref = V.sub(V.mul(n, 2 * V.dot(n, eye)), eye), w = 0.45 + 0.8 * m.rough;
    let t = Math.max(0, Math.min(1, (ref[2] + w) / (2 * w)));
    t = t * t * (3 - 2 * t);
    const sky = 0.52 - 0.2 * smooth + t * (0.2 + 0.36 * smooth) + 0.35 * smooth * Math.exp(-(((ref[0] - 0.75) / 0.22) ** 2));
    const dark = fb.shading === 'rendered' ? 0.75 : 1;
    return base.map((c, i) => {
      const diff = c * (0.34 + 0.66 * nl) * (1 - m.metal);
      const refl = (0.04 + smooth * 0.08) * sky * (1 - m.metal) + c * sky * 1.15 * m.metal;
      const s = spec * (1 - m.metal + c * m.metal);
      return Math.min(255, 255 * ((diff + refl + s) * dark + glow[i] * m.power * 0.5));
    });
  }

  function pathPoly(ctx, poly) {
    ctx.beginPath();
    poly.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
  }
  function line(ctx, a, b, color, w) {
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  function seg3(fb, ctx, a, b, color, w) {
    const s = fb.cam.projectSeg(a, b);
    if (s) line(ctx, s[0], s[1], color, w);
  }
  function dot(ctx, x, y, r, fill, stroke) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.lineWidth = 1; ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  function drawGrid(fb, ctx) {
    const cam = fb.cam;
    const N = 30, PIECES = 6;
    const cx = Math.round(cam.target[0]), cy = Math.round(cam.target[1]);
    const fadeR = Math.max(14, cam.dist * 1.6);
    ctx.lineWidth = 1;
    for (let i = -N; i <= N; i++) {
      for (const dir of [0, 1]) {
        const k = (dir ? cy : cx) + i;
        if (k === 0) continue; // 軸線另外畫
        for (let s = 0; s < PIECES; s++) {
          const t0 = -N + (2 * N * s) / PIECES, t1 = -N + (2 * N * (s + 1)) / PIECES;
          const a = dir ? [cx + t0, k, 0] : [k, cy + t0, 0];
          const b = dir ? [cx + t1, k, 0] : [k, cy + t1, 0];
          const mid = V.mul(V.add(a, b), 0.5);
          const d = Math.hypot(mid[0] - cam.target[0], mid[1] - cam.target[1]);
          const alpha = 0.13 * Math.max(0, 1 - d / fadeR);
          if (alpha < 0.01) continue;
          seg3(fb, ctx, a, b, `rgba(255,255,255,${alpha.toFixed(3)})`, 1);
        }
      }
    }
    seg3(fb, ctx, [-120, 0, 0], [120, 0, 0], 'rgba(255,51,82,.75)', 1.2);
    seg3(fb, ctx, [0, -120, 0], [0, 120, 0], 'rgba(139,220,0,.75)', 1.2);
  }

  function drawMeshLines(fb, ctx, o, info) {
    if (!info) return;
    const isEdit = fb.mode === 'edit' && o.id === fb.active;
    const selected = fb.sel.has(o.id);
    const active = o.id === fb.active;
    const p2 = (k) => info.proj[k] && [info.proj[k].x, info.proj[k].y];

    if (isEdit) {
      const cage = !!(o.mods && o.mods.length);
      let full = null;
      if (cage) {
        full = info; // 修改器的結果也會擋住後方的線
        info = meshInfo(fb, o, true);
        info.faces.forEach((f) => { // 選取中的面
          if (!f.ok || (!f.front && !fb.xray) || !fb.faceOn(f.idx)) return;
          ctx.fillStyle = 'rgba(255,186,120,.4)';
          pathPoly(ctx, f.poly);
          ctx.fill();
        });
      }
      // 未選取的邊在下、選取的邊在上
      const drawn = [];
      const flat = !cage && !fb.xray && fb.shading !== 'wire'; // 實體檢視時，邊已經跟面一起畫好
      if (!flat) o.mesh.edges.forEach((e) => {
        if (cage && (!edgeVisible(fb, info, e) || (!fb.xray && fb.shading !== 'wire' && occluded(fb, full, V.avg(e.v.map((k) => info.world[k])), [])))) return;
        const a = p2(e.v[0]), b = p2(e.v[1]);
        if (!a || !b) return;
        const on = fb.edgeOn(e.v[0], e.v[1]);
        drawn.push({ a, b, on });
      });
      drawn.filter((d) => !d.on).forEach((d) => line(ctx, d.a, d.b, 'rgba(0,0,0,.9)', 1.2));
      drawn.filter((d) => d.on).forEach((d) => line(ctx, d.a, d.b, C.edit, 2.2));
      if (fb.selectMode === 'vertex') {
        const r = Math.max(2.4, fb.unit() * 0.2);
        o.mesh.verts.forEach((v, k) => {
          if (!vertVisible(fb, info, o, k)) return;
          const p = p2(k);
          if (!p) return;
          const on = fb.selVerts.has(k);
          ctx.fillStyle = on ? C.edit : '#000';
          ctx.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
        });
      }
      return;
    }

    const wireAll = fb.shading === 'wire' || fb.xray;
    const color = selected ? (active ? C.sel : C.selOther) : C.wire;
    info.mesh.edges.forEach((e) => {
      const a = p2(e.v[0]), b = p2(e.v[1]);
      if (!a || !b) return;
      if (wireAll) { line(ctx, a, b, selected ? color : 'rgba(0,0,0,.75)', selected ? 1.6 : 1); return; }
      if (!selected) return;
      // 實體模式：選取物件只畫輪廓（一正一反的邊）
      const fr = e.faces.map((fi) => info.faces[fi].front);
      const sil = fr.length < 2 || fr[0] !== fr[1];
      if (sil && edgeVisible(fb, info, e)) line(ctx, a, b, color, 2.2);
    });
  }

  function drawCameraObj(fb, ctx, o) {
    const sel = fb.sel.has(o.id);
    const color = sel ? (o.id === fb.active ? C.sel : C.selOther) : 'rgba(0,0,0,.85)';
    const w = 0.5, h = 0.28, d = -0.9;
    const P = (v) => toWorld(o, v);
    const apex = P([0, 0, 0]);
    const cs = [[-w, -h, d], [w, -h, d], [w, h, d], [-w, h, d]].map(P);
    cs.forEach((c, i) => { seg3(fb, ctx, apex, c, color, 1.2); seg3(fb, ctx, c, cs[(i + 1) % 4], color, 1.2); });
    const tri = [[-w * 0.6, h * 1.15, d], [w * 0.6, h * 1.15, d], [0, h * 1.9, d]].map(P);
    const s = tri.map((p) => fb.cam.project(p));
    if (s.every(Boolean)) {
      ctx.fillStyle = color;
      pathPoly(ctx, s.map((p) => [p.x, p.y]));
      ctx.fill();
    }
  }

  function drawLightObj(fb, ctx, o) {
    const sel = fb.sel.has(o.id);
    const color = sel ? (o.id === fb.active ? C.sel : C.selOther) : 'rgba(0,0,0,.85)';
    const p = fb.cam.project(o.loc);
    if (!p) return;
    const r = Math.max(5, fb.unit() * 0.45);
    ctx.setLineDash([3, 3]);
    seg3(fb, ctx, o.loc, [o.loc[0], o.loc[1], 0], 'rgba(0,0,0,.55)', 1);
    ctx.setLineDash([]);
    ctx.strokeStyle = color; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.45, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      line(ctx, [p.x + Math.cos(a) * r * 1.3, p.y + Math.sin(a) * r * 1.3], [p.x + Math.cos(a) * r * 1.7, p.y + Math.sin(a) * r * 1.7], color, 1);
    }
  }

  /** 收到後排的基本模型：在上方標示名稱 */
  function drawLabels(fb, ctx, u) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
    fb.objects.forEach((o) => {
      if (o.hidden || !o.shelf) return;
      const p = fb.cam.project(V.add(o.loc, [0, 0, 1.5]));
      if (!p) return;
      const on = fb.sel.has(o.id);
      ctx.fillStyle = on ? C.sel : '#fff';
      ctx.font = `600 ${(u * 1.05).toFixed(1)}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
      ctx.fillText(fb.T.prims[o.prim.kind], p.x, p.y - u * 1.3);
      ctx.font = `${(u * 0.85).toFixed(1)}px "Segoe UI", sans-serif`;
      ctx.fillText(o.label || o.name, p.x, p.y);
    });
    ctx.restore();
  }

  function drawGhost(fb, ctx) {
    const t = fb.target;
    const ok = fb.targetMatch && fb.targetMatch.all;
    const o = { loc: t.loc, rot: t.rot, scale: t.scale };
    const m = window.Mini3D.cubeMesh();
    const w = m.verts.map((v) => toWorld(o, v));
    ctx.setLineDash([6, 4]);
    m.edges.forEach((e) => seg3(fb, ctx, w[e.v[0]], w[e.v[1]], ok ? C.ghostOk : C.ghost, 1.6));
    ctx.setLineDash([]);
    // 地面投影
    const foot = [0, 1, 2, 3].map((k) => [w[k][0], w[k][1], 0.001]);
    const s = foot.map((p) => fb.cam.project(p));
    if (s.every(Boolean)) {
      ctx.fillStyle = ok ? 'rgba(125,255,155,.14)' : 'rgba(110,231,255,.12)';
      pathPoly(ctx, s.map((p) => [p.x, p.y]));
      ctx.fill();
    }
  }

  function drawCursor3D(fb, ctx, u) {
    const p = fb.cam.project(fb.cursor);
    if (!p) return;
    const r = Math.max(7, u * 0.62);
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) {
      ctx.strokeStyle = i % 2 ? '#ffffff' : '#ff3030';
      ctx.beginPath(); ctx.arc(p.x, p.y, r, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 1;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
      ctx.beginPath(); ctx.moveTo(p.x + dx * r * 0.45, p.y + dy * r * 0.45); ctx.lineTo(p.x + dx * r * 1.5, p.y + dy * r * 1.5); ctx.stroke();
    });
  }

  /* ---------- 變形中的輔助線 ---------- */
  function drawModal(fb, ctx, u) {
    const m = fb.modal;
    const cam = fb.cam;
    if (m.axis) {
      const i = 'XYZ'.indexOf(m.axis);
      const A = AXES[i];
      seg3(fb, ctx, V.add(m.pivot, V.mul(A, -60)), V.add(m.pivot, V.mul(A, 60)), AXIS_COLORS[i], 1.4);
    }
    if (m.op ? m.op === 'inset' || m.op === 'bevel' : m.type !== 'G') {
      const p = cam.project(m.pivot);
      if (p) {
        ctx.setLineDash([4, 4]);
        line(ctx, [p.x, p.y], [fb.mouse.x, fb.mouse.y], 'rgba(255,255,255,.8)', 1);
        ctx.setLineDash([]);
      }
    }
  }

  /* ---------- 工具把手（移動／旋轉／縮放） ---------- */
  const YELLOW = '#f5d13d';
  /** 內嵌／擠出／倒角工具的把手：黃圈或沿法線的拉桿 */
  function opHandles(fb) {
    const o = fb.activeObj(), tool = fb.tool;
    if (fb.mode !== 'edit' || !fb.allowModel || !o || !o.mesh) return null;
    const pivot = fb.selectionPivot();
    const p = pivot && fb.cam.project(pivot);
    if (!p) return null;
    const u = fb.unit(), hot = [];
    if (tool !== 'bevel' && !fb.selectedFaces().length) return null;
    if (tool === 'bevel' && !fb.selectedEdges().length) return null;
    if (tool === 'inset') return [{ kind: 'inset', axis: null, color: YELLOW, circle: [p.x, p.y, u * 3] }];
    // 方向：選取的面，或選取邊相鄰面的平均法線
    const m = o.mesh;
    const faces = tool === 'extrude' ? fb.selectedFaces() : [...new Set(fb.selectedEdges().flatMap((i) => m.edges[i].faces))];
    const n = window.MeshOps.regionNormal(m, faces);
    const sa = fb.cam.screenAxis(pivot, V.norm(V.sub(toWorld(o, n), toWorld(o, [0, 0, 0]))));
    const d = sa.pxPerUnit > 4 ? sa.dir : [0, -1];
    const end = [p.x + d[0] * u * 5, p.y + d[1] * u * 5];
    if (tool === 'extrude') hot.push({ kind: 'extrude', axis: null, color: 'rgba(255,255,255,.85)', circle: [p.x, p.y, u * 3.4] });
    hot.push({ kind: tool, axis: null, color: YELLOW, poly: [[p.x, p.y], end], head: end, dir: d, ball: tool === 'extrude' ? 'plus' : 'dot' });
    return hot;
  }
  /** 環切預覽的黃線 */
  function drawLoopPreview(fb, ctx) {
    const lp = fb.loopPreview && fb.loopPreview();
    if (!lp) return;
    const o = fb.activeObj(), info = meshInfo(fb, o, true), { edges, faces } = lp.ring;
    const at = (e, t) => { const a = info.world[e.a], b = info.world[e.b]; return V.add(V.mul(a, 1 - t), V.mul(b, t)); };
    faces.forEach((fi, i) => {
      if (!info.faces[fi].front && !fb.xray && fb.shading !== 'wire') return;
      lp.ts.forEach((t) => seg3(fb, ctx, at(edges[i], t), at(edges[(i + 1) % edges.length], t), '#ffe600', 2.4));
    });
  }

  function gizmoHandles(fb) {
    const tool = fb.tool;
    if (['extrude', 'inset', 'bevel'].includes(tool)) return opHandles(fb);
    if (!['move', 'rotate', 'scale', 'transform'].includes(tool)) return null;
    const pivot = fb.selectionPivot();
    if (!pivot) return null;
    const cam = fb.cam;
    const p = cam.project(pivot);
    if (!p) return null;
    const u = fb.unit();
    const L = u * 5.2;
    const handles = [];
    if (tool === 'move' || tool === 'scale' || tool === 'transform') {
      AXES.forEach((A, i) => {
        const sa = cam.screenAxis(pivot, A);
        if (sa.pxPerUnit === 0) return;
        const end = [p.x + sa.dir[0] * L, p.y + sa.dir[1] * L];
        const start = [p.x + sa.dir[0] * L * 0.2, p.y + sa.dir[1] * L * 0.2];
        handles.push({ kind: tool === 'scale' ? 'S' : 'G', axis: 'XYZ'[i], color: AXIS_COLORS[i], poly: [start, end], head: end, dir: sa.dir });
      });
      handles.push({ kind: tool === 'scale' ? 'S' : 'G', axis: null, color: '#ffffff', circle: [p.x, p.y, u * 0.95] });
    }
    if (tool === 'rotate' || tool === 'transform') {
      const R = L * 0.8;
      const upp = cam.unitsPerPx(cam.toCam(pivot)[2]);
      AXES.forEach((A, i) => {
        const b1 = i === 2 ? [1, 0, 0] : [0, 0, 1];
        const t1 = V.norm(V.cross(A, b1));
        const t2 = V.cross(A, t1);
        const pts = [];
        for (let k = 0; k <= 48; k++) {
          const a = (k / 48) * Math.PI * 2;
          const w = V.add(pivot, V.add(V.mul(t1, Math.cos(a) * R * upp), V.mul(t2, Math.sin(a) * R * upp)));
          const s = cam.project(w);
          if (s) pts.push([s.x, s.y]);
        }
        handles.push({ kind: 'R', axis: 'XYZ'[i], color: AXIS_COLORS[i], poly: pts, ring: true });
      });
      if (tool === 'rotate') {
        const pts = [];
        for (let k = 0; k <= 48; k++) { const a = (k / 48) * Math.PI * 2; pts.push([p.x + Math.cos(a) * R * 1.18, p.y + Math.sin(a) * R * 1.18]); }
        handles.push({ kind: 'R', axis: null, color: 'rgba(255,255,255,.85)', poly: pts, ring: true });
      }
    }
    return handles;
  }

  function drawToolGizmo(fb, ctx, u) {
    const hs = gizmoHandles(fb);
    if (!hs) return;
    hs.forEach((h) => {
      const hot = fb.hoverHandle === h.kind + (h.axis || '');
      const color = hot ? '#ffffff' : h.color;
      if (h.circle) {
        ctx.strokeStyle = color; ctx.lineWidth = hot ? 2.4 : 1.6;
        ctx.beginPath(); ctx.arc(h.circle[0], h.circle[1], h.circle[2], 0, Math.PI * 2); ctx.stroke();
        return;
      }
      ctx.strokeStyle = color; ctx.lineWidth = hot ? 3.4 : 2.4;
      ctx.beginPath();
      h.poly.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.stroke();
      if (h.head) {
        const s = u * 0.55;
        const [x, y] = h.head, [dx, dy] = h.dir;
        ctx.fillStyle = color;
        if (h.ball) {
          dot(ctx, x, y, s, color);
          if (h.ball === 'plus') { line(ctx, [x - s * 0.5, y], [x + s * 0.5, y], '#222', 1.6); line(ctx, [x, y - s * 0.5], [x, y + s * 0.5], '#222', 1.6); }
        } else if (h.kind === 'S') {
          ctx.fillRect(x - s * 0.7, y - s * 0.7, s * 1.4, s * 1.4);
        } else {
          ctx.beginPath();
          ctx.moveTo(x + dx * s * 1.6, y + dy * s * 1.6);
          ctx.lineTo(x - dy * s * 0.7, y + dx * s * 0.7);
          ctx.lineTo(x + dy * s * 0.7, y - dx * s * 0.7);
          ctx.closePath(); ctx.fill();
        }
      }
    });
  }

  function pickHandle(fb, x, y) {
    const hs = gizmoHandles(fb);
    if (!hs) return null;
    const thr = Math.max(6, fb.unit() * 0.6);
    let best = null, bd = Infinity;
    hs.forEach((h) => {
      let d;
      if (h.circle) d = Math.abs(Math.hypot(x - h.circle[0], y - h.circle[1]) - h.circle[2]);
      else {
        d = Infinity;
        for (let i = 0; i < h.poly.length - 1; i++) d = Math.min(d, G2.distSeg([x, y], h.poly[i], h.poly[i + 1]));
        if (h.head) d = Math.min(d, Math.hypot(x - h.head[0], y - h.head[1]) - fb.unit() * 0.4);
      }
      if (d < thr && d < bd) { bd = d; best = h; }
    });
    return best;
  }

  /* ---------- 右上角座標軸球 ---------- */
  function navGeom(fb) {
    const u = fb.unit();
    const R = u * 2.6;
    return { cx: fb.cam.w - u * 3.6, cy: u * 3.6, R, dotR: u * 0.58 };
  }
  function navDots(fb) {
    const { cx, cy, R } = navGeom(fb);
    const cam = fb.cam;
    const dots = [];
    AXES.forEach((A, i) => {
      [1, -1].forEach((sgn) => {
        const a = V.mul(A, sgn);
        dots.push({
          axis: 'XYZ'[i], sgn, pos: sgn > 0,
          x: cx + V.dot(a, cam.r) * R * 0.78,
          y: cy - V.dot(a, cam.u) * R * 0.78,
          depth: V.dot(a, cam.f), color: sgn > 0 ? AXIS_COLORS[i] : [C.xDark, C.yDark, C.zDark][i]
        });
      });
    });
    return dots.sort((p, q) => q.depth - p.depth);
  }
  function drawNavGizmo(fb, ctx, u) {
    const g = navGeom(fb);
    if (fb.navHover) {
      ctx.fillStyle = 'rgba(255,255,255,.1)';
      ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R, 0, Math.PI * 2); ctx.fill();
    }
    navDots(fb).forEach((d) => {
      if (d.pos) line(ctx, [g.cx, g.cy], [d.x, d.y], d.color, Math.max(1.5, u * 0.14));
      ctx.beginPath(); ctx.arc(d.x, d.y, g.dotR, 0, Math.PI * 2);
      ctx.fillStyle = d.color; ctx.fill();
      if (!d.pos) { ctx.strokeStyle = [C.x, C.y, C.z]['XYZ'.indexOf(d.axis)]; ctx.lineWidth = 1; ctx.stroke(); }
      if (d.pos) {
        ctx.fillStyle = '#111';
        ctx.font = `bold ${Math.round(g.dotR * 1.25)}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(d.axis, d.x, d.y + 0.5);
      }
    });
  }
  function pickNav(fb, x, y) {
    const g = navGeom(fb);
    if (Math.hypot(x - g.cx, y - g.cy) > g.R + g.dotR) return null;
    const hit = navDots(fb).reverse().find((d) => Math.hypot(x - d.x, y - d.y) < g.dotR * 1.1);
    return hit ? { axis: hit.axis, sgn: hit.sgn } : { ball: true };
  }

  /* ---------- 點選 ---------- */
  /** 物件模式：回傳點到的物件 id */
  function pickObject(fb, x, y) {
    const cam = fb.cam;
    let best = null, bestDepth = Infinity;
    fb.objects.forEach((o) => {
      if (o.hidden) return;
      if (o.type === 'mesh') {
        const info = meshInfo(fb, o);
        info.faces.forEach((f) => {
          if (!f.ok || (!f.front && fb.shading !== 'wire' && !fb.xray)) return;
          if (G2.inPoly([x, y], f.poly) && f.depth < bestDepth) { bestDepth = f.depth; best = o.id; }
        });
      } else {
        const p = cam.project(o.loc);
        if (p && Math.hypot(p.x - x, p.y - y) < Math.max(14, fb.unit() * 1.3) && p.z - 0.5 < bestDepth) { bestDepth = p.z - 0.5; best = o.id; }
      }
    });
    return best;
  }

  /** 編輯模式：依目前選取模式回傳 { verts:[…] } */
  /** mode 預設為目前的選取模式；reach 為線模式的點選範圍（px） */
  function pickElement(fb, x, y, mode = fb.selectMode, reach = 0) {
    const o = fb.activeObj();
    if (!o || o.type !== 'mesh') return null;
    const info = meshInfo(fb, o, true);
    const thr = Math.max(10, fb.unit() * 1.0, reach);
    if (mode === 'vertex') {
      let best = null, bd = thr;
      info.proj.forEach((p, k) => {
        if (!p || !vertVisible(fb, info, o, k)) return;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bd) { bd = d; best = k; }
      });
      return best === null ? null : { verts: [best] };
    }
    if (mode === 'edge') {
      let best = null, bd = thr;
      o.mesh.edges.forEach((e) => {
        if (!edgeVisible(fb, info, e)) return;
        const a = info.proj[e.v[0]], b = info.proj[e.v[1]];
        if (!a || !b) return;
        const d = G2.distSeg([x, y], [a.x, a.y], [b.x, b.y]);
        if (d < bd) { bd = d; best = e; }
      });
      return best ? { verts: best.v.slice(), edge: o.mesh.edges.indexOf(best) } : null;
    }
    let best = null, bd = Infinity;
    info.faces.forEach((f) => {
      if (!f.ok || (!f.front && !fb.xray && fb.shading !== 'wire')) return;
      if (G2.inPoly([x, y], f.poly) && f.depth < bd) { bd = f.depth; best = f; }
    });
    return best ? { verts: best.idx.slice() } : null;
  }

  /** 框選：回傳框內的物件或頂點 */
  function pickBox(fb, x0, y0, x1, y1) {
    const inBox = (p) => p && p.x >= Math.min(x0, x1) && p.x <= Math.max(x0, x1) && p.y >= Math.min(y0, y1) && p.y <= Math.max(y0, y1);
    if (fb.mode === 'object') {
      return fb.objects.filter((o) => !o.hidden && inBox(fb.cam.project(o.loc))).map((o) => o.id);
    }
    const o = fb.activeObj();
    const info = meshInfo(fb, o, true);
    const verts = [];
    info.proj.forEach((p, k) => { if (inBox(p) && vertVisible(fb, info, o, k)) verts.push(k); });
    if (fb.selectMode === 'vertex') return verts;
    const set = new Set(verts);
    // 線／面模式：只選完整落在框內的元素
    const out = new Set();
    if (fb.selectMode === 'edge') o.mesh.edges.forEach((e) => { if (set.has(e.v[0]) && set.has(e.v[1])) e.v.forEach((k) => out.add(k)); });
    else o.mesh.faces.forEach((f) => { if (f.every((k) => set.has(k))) f.forEach((k) => out.add(k)); });
    return [...out];
  }

  window.FBViewport = { draw, pickObject, pickElement, pickBox, pickHandle, pickNav, toWorld, toLocal, matrixOf };
})();
