/* =====================================================================
 * modifiers.js — 修改器的網格運算（純計算，不碰畫面）
 * ---------------------------------------------------------------------
 *   MeshMods.TYPES[類型]              面板欄位與預設值（同 Blender 5.3）
 *   MeshMods.run(mesh, 類型, 參數)    回傳新的網格，不會修改傳入的網格
 *   MeshMods.stack(mesh, mods)        由上往下依序計算（show 為 false 的略過）
 * 面的材質編號放在 mesh.fm（和 faces 同順序），會跟著面一起複製。
 * ===================================================================== */
(function () {
  'use strict';
  const { V, edgesOf } = window.Mini3D;
  const O = window.MeshOps;
  const DEG = Math.PI / 180;

  const build = (verts, faces, fm) => {
    const edges = edgesOf(faces);
    return { verts, faces, edges, fm, open: edges.some((e) => e.faces.length !== 2) };
  };
  const fmOf = (m) => m.fm || m.faces.map(() => 0);
  const range = (mesh) => [0, 1, 2].map((i) => {
    const a = mesh.verts.map((v) => v[i]);
    return [Math.min(...a), Math.max(...a)];
  });

  /** 欄位：[鍵, 名稱, 種類, 預設, 最小, 最大, 單位]
   *  種類：int 整數｜num 小數｜angle 角度｜bool 勾選｜axis XYZ 按鈕｜vec 三個數值｜enum 選項 */
  const TYPES = {
    mirror: { name: 'Mirror', fields: [['axis', 'Axis', 'axis', [true, false, false]], ['merge', 'Merge', 'bool', true], ['dist', 'Merge Distance', 'num', 0.001, 0, 1, ' m']] },
    array: { name: 'Array', fields: [['shape', 'Shape', 'enum', 'Line', ['Line', 'Circle', 'Curve', 'Transform'], ['Line']], ['count', 'Count', 'int', 3, 1, 30],
      ['method', 'Offset Method', 'enum', 'Relative', ['Relative', 'Offset', 'Endpoint'], ['Relative', 'Offset']], ['offset', 'Offset', 'vec', [1, 0, 0], -100, 100]] },
    bevel: { name: 'Bevel', fields: [['width', 'Amount', 'num', 0.1, 0, 10, ' m'], ['segments', 'Segments', 'int', 1, 1, 12], ['angle', 'Limit Angle', 'angle', 30, 0, 180, '°']] },
    subsurf: { name: 'Subdivision', menu: 'Subdivision Surface', fields: [['levels', 'Levels Viewport', 'int', 1, 0, 3], ['render', 'Render', 'int', 2, 0, 6]] },
    solidify: { name: 'Solidify', fields: [['thickness', 'Thickness', 'num', 0.01, -10, 10, ' m'], ['offset', 'Offset', 'num', -1, -1, 1, ''], ['rim', 'Fill Rim', 'bool', true]] }
  };
  const defaults = (type) => Object.fromEntries(TYPES[type].fields.map((f) => [f[0], Array.isArray(f[3]) ? f[3].slice() : f[3]]));

  function mirror(mesh, p) {
    let m = mesh;
    p.axis.forEach((on, i) => {
      if (!on) return;
      const fm = fmOf(m), verts = m.verts.map(V.copy);
      // 靠近鏡像面的點合併在中線上
      const map = m.verts.map((v, k) => {
        if (p.merge && Math.abs(v[i]) * 2 <= p.dist) { verts[k][i] = 0; return k; }
        const w = V.copy(v); w[i] = -w[i];
        return verts.push(w) - 1;
      });
      const faces = m.faces.map((f) => f.slice()).concat(m.faces.map((f) => f.map((k) => map[k]).reverse()));
      m = build(verts, faces, fm.concat(fm));
    });
    return m;
  }

  function array(mesh, p) {
    const size = p.method === 'Relative' ? range(mesh).map(([a, b]) => b - a) : [1, 1, 1];
    const verts = [], faces = [], fm = [], n = mesh.verts.length;
    for (let c = 0; c < p.count; c++) {
      mesh.verts.forEach((v) => verts.push(v.map((x, i) => x + size[i] * p.offset[i] * c)));
      mesh.faces.forEach((f) => faces.push(f.map((k) => k + n * c)));
      fm.push(...fmOf(mesh));
    }
    return build(verts, faces, fm);
  }

  /** 只處理夾角大於 Limit Angle 的邊 */
  function bevel(mesh, p) {
    const lim = Math.cos(p.angle * DEG) - 1e-6;
    const N = mesh.faces.map((f) => O.normalOf(mesh.verts, f));
    const border = new Set(mesh.edges.filter((e) => e.faces.length !== 2).flatMap((e) => e.v));
    const items = mesh.edges.map((e, i) => i).filter((i) => {
      const e = mesh.edges[i];
      return e.faces.length === 2 && !e.v.some((k) => border.has(k)) && V.dot(N[e.faces[0]], N[e.faces[1]]) < lim;
    });
    const w = items.length ? Math.min(p.width, O.bevelMax(mesh, items)) : 0;
    if (w < 1e-4) return mesh;
    const r = O.bevel(mesh, items, w, p.segments).mesh;
    // 倒角後的面依中心與方向，找回原本的材質
    const src = fmOf(mesh), C = mesh.faces.map((f) => V.avg(f.map((k) => mesh.verts[k])));
    const fm = src.some(Boolean) ? r.faces.map((f) => {
      const n = O.normalOf(r.verts, f), c = V.avg(f.map((k) => r.verts[k]));
      let best = 0, bd = Infinity;
      N.forEach((m, i) => {
        const d = Math.abs(V.dot(m, V.sub(c, C[i]))) + (1 - V.dot(m, n)) + V.len(V.sub(c, C[i])) * 0.05;
        if (d < bd) { bd = d; best = src[i]; }
      });
      return best;
    }) : r.faces.map(() => 0);
    return build(r.verts, r.faces, fm);
  }

  /** Catmull–Clark 細分一次 */
  function subdivide(mesh) {
    const { verts, faces, edges } = mesh, nv = verts.length;
    const F = faces.map((f) => V.avg(f.map((k) => verts[k])));
    const E = edges.map((e) => (e.faces.length === 2
      ? V.avg([verts[e.v[0]], verts[e.v[1]], F[e.faces[0]], F[e.faces[1]]]) : V.avg(e.v.map((k) => verts[k]))));
    const vf = verts.map(() => []), ve = verts.map(() => []), id = new Map();
    faces.forEach((f, i) => f.forEach((k) => vf[k].push(i)));
    edges.forEach((e, i) => { e.v.forEach((k) => ve[k].push(i)); id.set(e.v.join('_'), nv + i); });
    const P = verts.map((v, k) => {
      const rim = ve[k].filter((i) => edges[i].faces.length !== 2);
      if (rim.length) { // 開放邊緣：只受邊緣上的鄰點影響
        const o = rim.map((i) => verts[edges[i].v[0] === k ? edges[i].v[1] : edges[i].v[0]]);
        return V.add(V.mul(v, 0.75), V.mul(V.avg(o), 0.25));
      }
      const n = vf[k].length;
      if (!n) return V.copy(v);
      const f = V.avg(vf[k].map((i) => F[i])), r = V.avg(ve[k].map((i) => V.avg(edges[i].v.map((j) => verts[j]))));
      return V.mul(V.add(V.add(f, V.mul(r, 2)), V.mul(v, n - 3)), 1 / n);
    });
    const out = P.concat(E, F), src = fmOf(mesh), fs = [], fm = [];
    const eid = (a, b) => id.get(a < b ? a + '_' + b : b + '_' + a);
    faces.forEach((f, i) => f.forEach((k, j) => {
      fs.push([k, eid(k, f[(j + 1) % f.length]), nv + edges.length + i, eid(f[(j + f.length - 1) % f.length], k)]);
      fm.push(src[i]);
    }));
    return build(out, fs, fm);
  }
  /** 把頂點移到細分曲面的極限位置（Blender 預設開啟 Use Limit Surface） */
  function toLimit(mesh) {
    const { verts, faces, edges } = mesh;
    const nb = verts.map(() => []), rim = verts.map(() => []), dg = verts.map(() => []);
    edges.forEach((e) => {
      const [a, b] = e.v;
      nb[a].push(b); nb[b].push(a);
      if (e.faces.length !== 2) { rim[a].push(b); rim[b].push(a); }
    });
    faces.forEach((f) => f.forEach((k, j) => dg[k].push(f[(j + 2) % 4])));
    const sum = (l) => l.reduce((s, k) => V.add(s, verts[k]), [0, 0, 0]);
    const vs = verts.map((v, k) => {
      if (rim[k].length) return V.mul(V.add(V.mul(v, 4), sum(rim[k])), 1 / (4 + rim[k].length));
      const n = nb[k].length;
      return V.mul(V.add(V.add(V.mul(v, n * n), V.mul(sum(nb[k]), 4)), sum(dg[k])), 1 / (n * (n + 5)));
    });
    return build(vs, faces, mesh.fm);
  }
  function subsurf(mesh, p) {
    let m = mesh;
    for (let i = 0; i < p.levels; i++) m = subdivide(m);
    return p.levels ? toLimit(m) : m;
  }

  function solidify(mesh, p) {
    const n = mesh.verts.length, N = mesh.verts.map(() => [0, 0, 0]);
    // 頂點法線：以各面在該點的夾角加權
    mesh.faces.forEach((f) => {
      const fn = O.normalOf(mesh.verts, f);
      f.forEach((k, j) => {
        const a = V.norm(V.sub(mesh.verts[f[(j + 1) % f.length]], mesh.verts[k]));
        const b = V.norm(V.sub(mesh.verts[f[(j + f.length - 1) % f.length]], mesh.verts[k]));
        N[k] = V.add(N[k], V.mul(fn, Math.acos(Math.max(-1, Math.min(1, V.dot(a, b))))));
      });
    });
    const at = (d) => mesh.verts.map((v, k) => V.add(v, V.mul(V.norm(N[k]), d)));
    const verts = at(p.thickness * (p.offset + 1) / 2).concat(at(p.thickness * (p.offset - 1) / 2));
    const faces = mesh.faces.map((f) => f.slice()).concat(mesh.faces.map((f) => f.map((k) => k + n).reverse()));
    const src = fmOf(mesh), fm = src.concat(src);
    if (p.rim) mesh.faces.forEach((f, i) => f.forEach((a, j) => {
      const b = f[(j + 1) % f.length], e = mesh.edges.find((x) => x.v[0] === Math.min(a, b) && x.v[1] === Math.max(a, b));
      if (e.faces.length === 1) { faces.push([b, a, a + n, b + n]); fm.push(src[i]); }
    }));
    if (p.thickness < 0) faces.forEach((f) => f.reverse());
    return build(verts, faces, fm);
  }

  const RUN = { mirror, array, bevel, subsurf, solidify };
  const run = (mesh, type, p) => RUN[type](mesh, p);
  const stack = (mesh, mods) => mods.reduce((m, d) => (d.show ? run(m, d.type, d.p) : m), mesh);
  window.MeshMods = { TYPES, defaults, run, stack, build };
})();
