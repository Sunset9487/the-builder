/* =====================================================================
 * mini3d.js — 練習視窗用的迷你 3D 數學（無套件）
 * ---------------------------------------------------------------------
 * 座標系與 Blender 相同：Z 軸朝上。
 *   V    向量運算
 *   M3   3×3 矩陣（列優先），尤拉角採 Blender 的 XYZ（R = Rz·Ry·Rx）
 *   Cam  軌道攝影機（target / dist / yaw / pitch，可切換透視與正交）
 *   cubeMesh / primMesh  建立預設立方體與基本模型（面由外側看為逆時針）
 * ===================================================================== */
(function () {
  'use strict';

  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm(a) { const l = V.len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    avg(list) {
      const s = [0, 0, 0];
      list.forEach((p) => { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; });
      const n = list.length || 1;
      return [s[0] / n, s[1] / n, s[2] / n];
    },
    copy: (a) => [a[0], a[1], a[2]]
  };

  const M3 = {
    ident: () => [1, 0, 0, 0, 1, 0, 0, 0, 1],
    mul(A, B) {
      const r = new Array(9);
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          r[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
        }
      }
      return r;
    },
    mulV: (A, v) => [
      A[0] * v[0] + A[1] * v[1] + A[2] * v[2],
      A[3] * v[0] + A[4] * v[1] + A[5] * v[2],
      A[6] * v[0] + A[7] * v[1] + A[8] * v[2]
    ],
    transpose: (A) => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]],
    rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; },
    rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; },
    rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; },
    /** Blender XYZ 尤拉角：先繞 X，再 Y，再 Z */
    fromEuler: (e) => M3.mul(M3.rotZ(e[2]), M3.mul(M3.rotY(e[1]), M3.rotX(e[0]))),
    toEuler(m) {
      const sy = Math.max(-1, Math.min(1, -m[6]));
      const y = Math.asin(sy);
      if (Math.abs(Math.cos(y)) > 1e-6) return [Math.atan2(m[7], m[8]), y, Math.atan2(m[3], m[0])];
      return [0, y, Math.atan2(-m[1], m[4])];
    },
    /** 繞任意軸旋轉（Rodrigues） */
    axisAngle(axis, a) {
      const [x, y, z] = V.norm(axis);
      const c = Math.cos(a), s = Math.sin(a), t = 1 - c;
      return [
        t * x * x + c, t * x * y - s * z, t * x * z + s * y,
        t * x * y + s * z, t * y * y + c, t * y * z - s * x,
        t * x * z - s * y, t * y * z + s * x, t * z * z + c
      ];
    }
  };

  /* ---------------- 軌道攝影機 ---------------- */
  class Cam {
    constructor() {
      this.target = [0, 0, 0];
      this.dist = 19;
      this.yaw = -0.35;      // 由 +X、-Y 方向斜看（接近 Blender 預設視角）
      this.pitch = 0.44;
      this.ortho = false;
      this.fov = 50 * Math.PI / 180;
      this.w = 800; this.h = 450;
      this.viewName = 'User';
      this.update();
    }
    update() {
      const cp = Math.cos(this.pitch);
      const dir = [cp * Math.cos(this.yaw), cp * Math.sin(this.yaw), Math.sin(this.pitch)];
      this.pos = V.add(this.target, V.mul(dir, this.dist));
      this.f = V.mul(dir, -1);                        // 視線方向
      let r = V.cross(this.f, [0, 0, 1]);
      if (V.len(r) < 1e-6) r = [-Math.sin(this.yaw), Math.cos(this.yaw), 0]; // 正上／正下視角
      this.r = V.norm(r);
      this.u = V.cross(this.r, this.f);
      this.focal = (this.h / 2) / Math.tan(this.fov / 2);
    }
    setSize(w, h) { this.w = w; this.h = h; this.update(); }
    /** 世界座標 → 攝影機座標 [右, 上, 深度] */
    toCam(p) {
      const d = V.sub(p, this.pos);
      return [V.dot(d, this.r), V.dot(d, this.u), V.dot(d, this.f)];
    }
    /** 攝影機座標 → 螢幕（CSS px） */
    camToScreen(c) {
      const k = this.ortho ? this.focal / this.dist : this.focal / Math.max(c[2], 1e-4);
      return [this.w / 2 + c[0] * k, this.h / 2 - c[1] * k];
    }
    /** 世界座標 → 螢幕；在攝影機後方時回傳 null */
    project(p) {
      const c = this.toCam(p);
      if (!this.ortho && c[2] < 0.05) return null;
      const s = this.camToScreen(c);
      return { x: s[0], y: s[1], z: c[2] };
    }
    /** 在某深度下，螢幕 1px 對應的世界長度 */
    unitsPerPx(depth) {
      return this.ortho ? this.dist / this.focal : Math.max(depth, 0.05) / this.focal;
    }
    /** 線段經近平面裁切後投影；整段在後方時回傳 null */
    projectSeg(a, b) {
      let ca = this.toCam(a), cb = this.toCam(b);
      if (!this.ortho) {
        const n = 0.05;
        if (ca[2] < n && cb[2] < n) return null;
        if (ca[2] < n || cb[2] < n) {
          const t = (n - ca[2]) / (cb[2] - ca[2]);
          const m = [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, n];
          if (ca[2] < n) ca = m; else cb = m;
        }
      }
      return [this.camToScreen(ca), this.camToScreen(cb)];
    }
    /** 世界中某方向在螢幕上的單位方向與「每單位長度的像素」 */
    screenAxis(origin, axis) {
      const a = this.project(origin);
      const b = this.project(V.add(origin, V.mul(axis, 0.01)));
      if (!a || !b) return { dir: [1, 0], pxPerUnit: 1 };
      const dx = b.x - a.x, dy = b.y - a.y;
      const l = Math.hypot(dx, dy);
      if (l < 1e-6) return { dir: [0, 0], pxPerUnit: 0 };
      return { dir: [dx / l, dy / l], pxPerUnit: l / 0.01 };
    }
    snapshot() {
      return { target: V.copy(this.target), dist: this.dist, yaw: this.yaw, pitch: this.pitch, ortho: this.ortho, viewName: this.viewName };
    }
  }

  /* ---------------- 網格 ---------------- */
  function cubeMesh() {
    const verts = [
      [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
      [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
    ];
    // 由外側看為逆時針
    const faces = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    return { verts, faces, edges: edgesOf(faces) };
  }

  /** 基本模型。p 為設定面板的數值，與 Blender 的 Add 操作相同 */
  function primMesh(kind, p) {
    const ring = (n, r, z) => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    });
    let verts = [], faces = [];
    if (kind === 'cube') {
      const m = cubeMesh();
      verts = m.verts.map((v) => V.mul(v, p.size / 2)); faces = m.faces;
    } else if (kind === 'plane') {
      const h = p.size / 2;
      verts = [[-h, -h, 0], [h, -h, 0], [h, h, 0], [-h, h, 0]]; faces = [[0, 1, 2, 3]];
    } else if (kind === 'cylinder' || kind === 'cone') {
      const n = p.vertices, h = p.depth / 2, r0 = kind === 'cone' ? p.radius1 : p.radius, r1 = kind === 'cone' ? p.radius2 : p.radius;
      const idx = ring(n, 1, 0).map((_, i) => i);
      verts = ring(n, r0, -h);
      faces.push(idx.slice().reverse());
      if (r1 > 0) {
        verts = verts.concat(ring(n, r1, h));
        idx.forEach((i) => { const j = (i + 1) % n; faces.push([i, j, n + j, n + i]); });
        faces.push(idx.map((i) => n + i));
      } else {
        verts.push([0, 0, h]);
        idx.forEach((i) => faces.push([i, (i + 1) % n, n]));
      }
    } else if (kind === 'sphere') {
      const n = p.segments, m = p.rings, r = p.radius;
      verts.push([0, 0, -r]);
      for (let k = 1; k < m; k++) { const t = -Math.PI / 2 + (k / m) * Math.PI; verts = verts.concat(ring(n, Math.cos(t) * r, Math.sin(t) * r)); }
      const top = verts.push([0, 0, r]) - 1, at = (k, i) => 1 + (k - 1) * n + (i % n);
      for (let i = 0; i < n; i++) {
        faces.push([0, at(1, i + 1), at(1, i)]);
        for (let k = 1; k < m - 1; k++) faces.push([at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i)]);
        faces.push([at(m - 1, i), at(m - 1, i + 1), top]);
      }
    } else if (kind === 'torus') {
      const n = p.major, m = p.minor, at = (i, j) => (i % n) * m + (j % m);
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const a = (i / n) * Math.PI * 2, b = (j / m) * Math.PI * 2, d = p.radius1 + Math.cos(b) * p.radius2;
        verts.push([Math.cos(a) * d, Math.sin(a) * d, Math.sin(b) * p.radius2]);
        faces.push([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
      }
    }
    return { verts, faces, edges: edgesOf(faces), open: kind === 'plane' }; // open：沒有厚度，正反面都要畫
  }

  function edgesOf(faces) {
    const seen = new Map();
    const edges = [];
    faces.forEach((f, fi) => {
      for (let i = 0; i < f.length; i++) {
        const a = f[i], b = f[(i + 1) % f.length];
        const key = a < b ? a + '_' + b : b + '_' + a;
        if (!seen.has(key)) { seen.set(key, edges.length); edges.push({ v: [Math.min(a, b), Math.max(a, b)], faces: [fi] }); }
        else edges[seen.get(key)].faces.push(fi);
      }
    });
    return edges;
  }

  /* ---------------- 2D 幾何（螢幕點選用） ---------------- */
  const G2 = {
    distSeg(p, a, b) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const l2 = dx * dx + dy * dy;
      let t = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dy * t));
    },
    inPoly(p, poly) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
        if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }
  };

  window.Mini3D = { V, M3, Cam, cubeMesh, primMesh, edgesOf, G2 };
})();
