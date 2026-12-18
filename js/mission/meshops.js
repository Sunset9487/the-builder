/* =====================================================================
 * meshops.js — 建模工具的網格運算（純計算，不碰畫面）
 * ---------------------------------------------------------------------
 *   extrude(mesh, 面, 距離)              擠出
 *   inset(mesh, 面, 厚度, 深度)          內嵌
 *   bevel(mesh, 邊, 寬度, 段數)          倒角
 *   ringOf(mesh, 邊) / loopcut(...)      環切：找出整圈的邊，再切開
 * 都回傳新的網格與操作後要選取的頂點：{ mesh, sel }，不會修改傳入的網格。
 * ===================================================================== */
(function () {
  'use strict';
  const { V, edgesOf } = window.Mini3D;

  const make = (verts, faces, src) => {
    // 移除沒有用到的頂點
    const used = new Map(), vs = [];
    const id = (k) => { if (!used.has(k)) { used.set(k, vs.length); vs.push(V.copy(verts[k])); } return used.get(k); };
    const fs = faces.map((f) => f.map(id));
    const mesh = { verts: vs, faces: fs, edges: edgesOf(fs) };
    if (src && src.open) mesh.open = true;
    return { mesh, map: used };
  };
  /** selEdges：只選取這些邊（記在 sel.edges，線模式用） */
  const done = (verts, faces, src, sel, selEdges) => {
    const { mesh, map } = make(verts, faces, src);
    const out = new Set([...sel].filter((k) => map.has(k)).map((k) => map.get(k)));
    if (selEdges) out.edges = new Set(selEdges.map((e) => e.map((k) => map.get(k)).sort((a, b) => a - b).join('_')));
    return { mesh, sel: out };
  };
  /** 面的法線（Newell 法，多邊形也適用） */
  function normalOf(verts, f) {
    const n = [0, 0, 0];
    f.forEach((k, i) => {
      const a = verts[k], b = verts[f[(i + 1) % f.length]];
      n[0] += (a[1] - b[1]) * (a[2] + b[2]);
      n[1] += (a[2] - b[2]) * (a[0] + b[0]);
      n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    });
    return V.norm(n);
  }
  const regionNormal = (mesh, faces) => V.norm(faces.reduce((s, i) => V.add(s, normalOf(mesh.verts, mesh.faces[i])), [0, 0, 0]));

  /** 選取區域的外圍邊（有方向），以及外圍頂點 */
  function boundary(mesh, faces) {
    const dir = new Map();
    faces.forEach((i) => mesh.faces[i].forEach((a, k, f) => dir.set(a + '>' + f[(k + 1) % f.length], { a, b: f[(k + 1) % f.length], face: i })));
    return [...dir.values()].filter((e) => !dir.has(e.b + '>' + e.a));
  }
  /** 沿外圍切開選取區域，並在中間補上側面；move(原頂點, 是否在外圍) 回傳新位置 */
  function split(mesh, faces, move) {
    const bd = boundary(mesh, faces), on = new Set(bd.flatMap((e) => [e.a, e.b]));
    const inside = new Set(faces), verts = mesh.verts.map(V.copy), map = new Map();
    new Set(faces.flatMap((i) => mesh.faces[i])).forEach((k) => {
      const p = move(k, on.has(k));
      if (on.has(k)) { map.set(k, verts.length); verts.push(p); } else { map.set(k, k); verts[k] = p; }
    });
    const fs = mesh.faces.map((f, i) => (inside.has(i) ? f.map((k) => map.get(k)) : f.slice()));
    bd.forEach((e) => fs.push([e.a, e.b, map.get(e.b), map.get(e.a)]));
    return done(verts, fs, mesh, map.values());
  }

  function extrude(mesh, faces, dist) {
    const d = V.mul(regionNormal(mesh, faces), dist);
    return split(mesh, faces, (k) => V.add(mesh.verts[k], d));
  }

  /** 內嵌的最大厚度，避免面翻轉 */
  function insetMax(mesh, faces) {
    let m = Infinity;
    boundary(mesh, faces).forEach((e) => {
      const n = normalOf(mesh.verts, mesh.faces[e.face]), A = mesh.verts[e.a];
      const inn = V.norm(V.cross(n, V.sub(mesh.verts[e.b], A)));
      const far = Math.max(...mesh.faces[e.face].map((k) => V.dot(V.sub(mesh.verts[k], A), inn)));
      m = Math.min(m, far / 2);
    });
    return m * 0.98;
  }
  function inset(mesh, faces, thickness, depth = 0) {
    const t = Math.max(0, Math.min(insetMax(mesh, faces), thickness));
    const up = V.mul(regionNormal(mesh, faces), depth);
    const ins = new Map(); // 頂點 → 相鄰外圍邊的向內方向
    boundary(mesh, faces).forEach((e) => {
      const n = normalOf(mesh.verts, mesh.faces[e.face]);
      const d = V.norm(V.cross(n, V.sub(mesh.verts[e.b], mesh.verts[e.a])));
      [e.a, e.b].forEach((k) => ins.set(k, (ins.get(k) || []).concat([d])));
    });
    return split(mesh, faces, (k, on) => {
      let p = V.add(mesh.verts[k], up);
      const d = ins.get(k);
      if (on && d) {
        const s = d.reduce((x, y) => V.add(x, y), [0, 0, 0]);
        p = V.add(p, V.mul(s, t / Math.max(0.2, d.length > 1 ? 1 + V.dot(d[0], d[1]) : 1)));
      }
      return p;
    });
  }

  /** 倒角的最大寬度 */
  function bevelMax(mesh, edges) {
    const vs = new Set(edges.flatMap((i) => mesh.edges[i].v));
    return 0.49 * Math.min(...mesh.edges.filter((e) => e.v.some((k) => vs.has(k))).map((e) => V.len(V.sub(mesh.verts[e.v[0]], mesh.verts[e.v[1]]))));
  }
  function bevel(mesh, edges, width, segments = 1) {
    const w = Math.max(1e-4, Math.min(bevelMax(mesh, edges), width));
    const key = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
    const bev = new Set(edges.map((i) => key(...mesh.edges[i].v)));
    const count = new Map();
    edges.forEach((i) => mesh.edges[i].v.forEach((k) => count.set(k, (count.get(k) || 0) + 1)));
    const norms = mesh.faces.map((f) => normalOf(mesh.verts, f));
    const dir = new Map();
    mesh.faces.forEach((f, i) => f.forEach((a, k) => dir.set(a + '>' + f[(k + 1) % f.length], i)));

    const verts = mesh.verts.map(V.copy), faces = [], sel = new Set();
    const add = (p) => { verts.push(p); return verts.length - 1; };
    const unit = (a, b) => V.norm(V.sub(mesh.verts[b], mesh.verts[a]));

    // 1. 沒有倒角的邊：頂點沿著邊滑開
    const slide = new Map();
    mesh.faces.forEach((f) => f.forEach((v, k) => {
      const p = f[(k + f.length - 1) % f.length], n = f[(k + 1) % f.length];
      const bi = bev.has(key(p, v)), bo = bev.has(key(v, n));
      if (bi === bo) return;
      const o = bi ? n : p, id = v + '|' + o;
      if (slide.has(id)) return;
      const sin = V.len(V.cross(unit(v, p), unit(v, n))) || 1;
      slide.set(id, add(V.add(mesh.verts[v], V.mul(unit(v, o), w / sin))));
    }));
    const at = (v, o) => {
      const id = v + '|' + o;
      if (!slide.has(id)) {
        if (!count.has(v)) return v;
        // 頂點有倒角、但這條邊不與倒角相鄰：沿著邊滑開同樣的寬度（同 Blender）
        slide.set(id, add(V.add(mesh.verts[v], V.mul(unit(v, o), w))));
      }
      return slide.get(id);
    };

    // 2. 每個面在各頂點的新角點
    const corner = new Map();
    mesh.faces.forEach((f, i) => f.forEach((v, k) => {
      const p = f[(k + f.length - 1) % f.length], n = f[(k + 1) % f.length];
      const bi = bev.has(key(p, v)), bo = bev.has(key(v, n));
      let pts;
      if (bi && bo) {
        const d1 = V.norm(V.cross(norms[i], unit(p, v))), d2 = V.norm(V.cross(norms[i], unit(v, n)));
        pts = [add(V.add(mesh.verts[v], V.mul(V.add(d1, d2), w / Math.max(0.2, 1 + V.dot(d1, d2)))))];
      } else if (bi) pts = [at(v, n)];
      else if (bo) pts = [at(v, p)];
      else pts = at(v, p) === at(v, n) ? [at(v, p)] : [at(v, p), at(v, n)];
      corner.set(i + '|' + v, pts);
    }));

    // 3. 圓角剖面：兩個角點之間的弧（同一對角點共用）
    const arcs = new Map();
    const arc = (v, o, a, b) => {
      if (segments < 2 || a === b) return [];
      const id = key(a, b);
      if (!arcs.has(id)) {
        const lo = Math.min(a, b), hi = Math.max(a, b);
        const u = unit(v, o);
        const c = count.get(v) >= 3 ? V.add(mesh.verts[v], V.mul(u, V.dot(V.sub(verts[lo], mesh.verts[v]), u))) : mesh.verts[v];
        const k = Math.SQRT1_2, out = [];
        for (let i = 1; i < segments; i++) {
          const t = i / segments, A = (1 - t) ** 2, B = 2 * t * (1 - t) * k, C = t * t, s = A + B + C;
          out.push(add(V.mul(V.add(V.add(V.mul(verts[lo], A), V.mul(c, B)), V.mul(verts[hi], C)), 1 / s)));
        }
        arcs.set(id, out);
      }
      return a < b ? arcs.get(id) : arcs.get(id).slice().reverse();
    };
    // 方向以相鄰的面為準（共用邊的方向必須相反）；沒有相鄰面時才看法線
    const used = new Set();
    const track = (g) => g.forEach((k, i) => used.add(k + '>' + g[(i + 1) % g.length]));
    const put = (f, ref) => {
      let g = f.filter((k, i) => k !== f[(i + 1) % f.length]);
      if (g.length < 3) return;
      const same = g.some((k, i) => used.has(k + '>' + g[(i + 1) % g.length]));
      const opp = g.some((k, i) => used.has(g[(i + 1) % g.length] + '>' + k));
      if (same || (!opp && V.dot(normalOf(verts, g), ref) < 0)) g = g.reverse();
      track(g);
      faces.push(g);
      g.forEach((k) => sel.add(k));
    };

    // 4. 找出哪些頂點不用補面（弧線直接併入端面），並先算好弧線
    const absorbed = new Set(), around = new Map();
    count.forEach((_, v) => {
      const start = mesh.faces.findIndex((f) => f.includes(v)), seq = [], ends = new Set(), ref = [];
      let f = start;
      do {
        const F = mesh.faces[f], n = F[(F.indexOf(v) + 1) % F.length], pts = corner.get(f + '|' + v), g = dir.get(n + '>' + v);
        pts.forEach((p) => { seq.push(p); ends.add(p); });
        ref.push(norms[f]);
        if (bev.has(key(v, n))) seq.push(...arc(v, n, pts[pts.length - 1], corner.get(g + '|' + v)[0]));
        f = g;
      } while (f !== start && f !== undefined && ref.length < 64);
      if (ends.size >= 3) around.set(v, { seq, ref: ref.reduce((x, y) => V.add(x, y), [0, 0, 0]) });
      else absorbed.add(v);
    });

    // 5. 原本的面
    const rest = mesh.faces.map((f, i) => f.flatMap((v) => {
      const pts = corner.get(i + '|' + v);
      if (pts.length === 2 && absorbed.has(v)) {
        const a = arcs.get(key(pts[0], pts[1]));
        if (a) return [pts[0], ...(pts[0] < pts[1] ? a : a.slice().reverse()), pts[1]];
      }
      return pts;
    }));
    rest.forEach(track);

    // 6. 倒角產生的面，以及頂點處的補面
    edges.forEach((i) => {
      const [a, b] = mesh.edges[i].v;
      const L = dir.get(a + '>' + b), R = dir.get(b + '>' + a);
      const chain = (v, o) => { const l = corner.get(L + '|' + v)[0], r = corner.get(R + '|' + v)[0]; return [l, ...arc(v, o, l, r), r]; };
      const c0 = chain(a, b), c1 = chain(b, a), ref = V.add(norms[L], norms[R]);
      if (c0.length === c1.length) for (let k = 0; k < c0.length - 1; k++) put([c0[k], c0[k + 1], c1[k + 1], c1[k]], ref);
      else put([...c0, ...c1.reverse()], ref);
    });
    around.forEach((x) => put(x.seq, x.ref));
    return done(verts, rest.concat(faces), mesh, sel);
  }

  /** 從一條邊出發，穿過四邊形找出整圈的邊。回傳 [{a, b, face}]，face 為通往下一條邊的面 */
  function ringOf(mesh, edgeIdx) {
    const e = mesh.edges[edgeIdx], seen = new Set();
    const across = (a, b, fi) => {
      const f = mesh.faces[fi], n = f.length, i = f.indexOf(a), j = f.indexOf(b);
      return (i + 1) % n === j ? [f[(i + 3) % 4], f[(j + 1) % 4]] : [f[(i + 1) % 4], f[(j + 3) % 4]];
    };
    const walk = (fi) => {
      const out = [];
      let [a, b] = e.v, f = fi;
      while (f !== undefined && mesh.faces[f].length === 4 && !seen.has(f)) {
        seen.add(f);
        const [c, d] = across(a, b, f);
        const ed = mesh.edges.find((x) => x.v.includes(c) && x.v.includes(d));
        out.push({ a: c, b: d, face: f });
        if (ed === e) return { out, closed: true };
        [a, b] = [c, d];
        const cur = f;
        f = ed.faces.find((x) => x !== cur);
      }
      return { out, closed: false };
    };
    const [a, b] = e.v;
    const fw = walk(e.faces[0]);
    if (fw.closed) return { edges: [{ a, b }, ...fw.out.slice(0, -1)], faces: fw.out.map((x) => x.face), closed: true };
    const bw = walk(e.faces[1]);
    const edges = [...bw.out.slice().reverse(), { a, b }, ...fw.out].map((x) => ({ a: x.a, b: x.b }));
    return { edges, faces: [...bw.out.slice().reverse(), ...fw.out].map((x) => x.face), closed: false };
  }
  /** 每一刀的位置（0–1）；factor 為滑動量（-1–1） */
  const cutAt = (cuts, factor) => Array.from({ length: cuts }, (_, i) => (i + 1 + Math.max(-0.98, Math.min(0.98, factor))) / (cuts + 1));

  function loopcut(mesh, edgeIdx, cuts, factor = 0) {
    const ring = ringOf(mesh, edgeIdx), ts = cutAt(cuts, factor);
    const verts = mesh.verts.map(V.copy), sel = new Set(), rows = new Map();
    ring.edges.forEach(({ a, b }) => {
      const mid = ts.map((t) => {
        verts.push(V.add(V.mul(mesh.verts[a], 1 - t), V.mul(mesh.verts[b], t)));
        sel.add(verts.length - 1);
        return verts.length - 1;
      });
      rows.set(a + '>' + b, mid);
      rows.set(b + '>' + a, mid.slice().reverse());
    });
    const cut = new Set(ring.faces), n = ring.edges.length, faces = [];
    mesh.faces.forEach((f, i) => {
      // 不在環上的面，共用的邊也要補上新頂點
      if (!cut.has(i)) faces.push(f.flatMap((a, k) => [a, ...(rows.get(a + '>' + f[(k + 1) % f.length]) || [])]));
    });
    ring.faces.forEach((fi, i) => {
      const p = ring.edges[i], q = ring.edges[(i + 1) % n], ref = normalOf(mesh.verts, mesh.faces[fi]);
      const r0 = [p.a, ...rows.get(p.a + '>' + p.b), p.b], r1 = [q.a, ...rows.get(q.a + '>' + q.b), q.b];
      for (let k = 0; k < r0.length - 1; k++) {
        const g = [r0[k], r0[k + 1], r1[k + 1], r1[k]];
        faces.push(V.dot(normalOf(verts, g), ref) < 0 ? g.reverse() : g);
      }
    });
    const loops = ring.faces.flatMap((_, i) => {
      const p = ring.edges[i], q = ring.edges[(i + 1) % n], a = rows.get(p.a + '>' + p.b), b = rows.get(q.a + '>' + q.b);
      return a.map((k, j) => [k, b[j]]);
    });
    return done(verts, faces, mesh, sel, loops);
  }

  window.MeshOps = { extrude, inset, bevel, ringOf, cutAt, loopcut, normalOf, regionNormal, insetMax, bevelMax };
})();
