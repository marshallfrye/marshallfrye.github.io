/* ═══════════════════════════════════════════════════════════════
   Interactive 3D crystal models. Plain WebGL2, no libraries, no build step.

   Atom positions
   · Hf0.5Zr0.5O2, Pca2_1, both polarization states:
     Materlik, Künneth & Kersch, J. Appl. Phys. 117, 134109 (2015), Table I
     (arXiv:1507.00588), values for HfO2.
   · SnSe, Pnma, 295 K: values tabulated in arXiv:1502.04599, Table I.
   · Hexagonal ScFeO3, P6_3cm: positions of the isostructural YMnO3
     (arXiv:1008.3042, Tables II and IV) in the ScFeO3 cell, a = 5.85 Å and
     c = 11.7 Å.
   The switching in the HZO model is a simple illustration, not simulation data.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const stage = document.getElementById('crystal');
  if (!stage) return;
  const canvas = stage.querySelector('canvas');
  const $ = s => stage.querySelector(s);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mod1 = x => ((x % 1) + 1) % 1;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

  /* ─── Structures ─── */
  const COLOR = {
    metal: hex('#A3AEBD'), rest: hex('#CBD5E1'),
    up: hex('#4BA8F0'), down: hex('#2A1FD6'),
    Sn: hex('#F0762B'), Se: hex('#2B3FE0'),
    Sc: hex('#2E9E5B'), Fe: hex('#E0672A')
  };

  // Atom: p0/p1 are positions in the two end states, in Å with y pointing up.
  function atom(p0, p1, r, c0, c1) {
    return { p0, p1: p1 || p0, r, c0, c1: c1 || c0, col: 0, layer: 0 };
  }

  function buildHZO() {
    const a = 5.23, b = 5.04, c = 5.06, nx = 7, nz = 7, ny = 2;
    const ops = [
      (x, y, z) => [x, y, z], (x, y, z) => [-x, -y, z + .5],
      (x, y, z) => [x + .5, -y, z], (x, y, z) => [-x + .5, y, z + .5]
    ];
    const site = (x, y, dn, up) => ({ dn: [x, y, dn], up: [x, y, up] });
    const sites = [
      { ...site(.032, .267, .257, .243), r: .95, c: COLOR.metal },
      { ...site(.389, .068, .112, .388), r: .92, c: COLOR.down, c1: COLOR.up },
      { ...site(.267, .537, .508, .492), r: .55, c: COLOR.rest }
    ];
    const atoms = [];
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++)
      for (const s of sites) for (const op of ops) {
        const d = op(...s.dn), u = op(...s.up);
        const x = (mod1(d[0]) + i - nx / 2) * a, z = (mod1(d[1]) + k - nz / 2) * b;
        const w = Math.floor(d[2]);
        const at = atom([x, (d[2] - w + j) * c, z], [x, (u[2] - w + j) * c, z], s.r, s.c, s.c1);
        at.col = i * nz + k;
        at.layer = Math.floor((d[2] - w + j) * 2);
        atoms.push(at);
      }
    return { atoms, cut: 2.42, nx, nz, a, b, layers: 4, view: [-.62, .42] };
  }

  function buildSnSe() {
    const a = 11.501, b = 4.153, c = 4.445, n = 8, max = 8;
    const ops = [
      (x, z) => [x, .25, z], (x, z) => [-x + .5, .75, z + .5],
      (x, z) => [-x, .75, -z], (x, z) => [x + .5, .25, -z + .5]
    ];
    const atoms = [];
    for (let l = 0; l < max / 2; l++) for (let i = 0; i < n; i++) for (let k = 0; k < n; k++)
      for (const [x, z, r, col] of [[.6186, .1032, 1.12, COLOR.Sn], [.3551, .4818, .96, COLOR.Se]])
        for (const op of ops) {
          const q = op(x, z);
          const h = mod1(q[0] - .25);             // cut the cell in the van der Waals gap
          const at = atom([(q[1] + i - n / 2) * b, (h + l) * a, (mod1(q[2]) + k - n / 2) * c], null, r, col);
          at.layer = l * 2 + (h < .5 ? 0 : 1);
          atoms.push(at);
        }
    return { atoms, cut: 2.95, layers: max, view: [-.5, .24] };
  }

  function buildSFO() {
    const a = 5.85, c = 11.7, n = 4;
    const ops = [
      (x, y, z) => [x, y, z], (x, y, z) => [-y, x - y, z], (x, y, z) => [-x + y, -x, z],
      (x, y, z) => [-x, -y, z + .5], (x, y, z) => [y, -x + y, z + .5], (x, y, z) => [x - y, x, z + .5],
      (x, y, z) => [-y, -x, z + .5], (x, y, z) => [-x + y, y, z + .5], (x, y, z) => [x, x - y, z + .5],
      (x, y, z) => [y, x, z], (x, y, z) => [x - y, -y, z], (x, y, z) => [-x, -x + y, z]
    ];
    const t = 1 / 3, u = 2 / 3;                    // [polar], [non-polar parent]
    const sites = [
      [[0, 0, .2728], [0, 0, .25], 1.0, COLOR.Sc], [[t, u, .2325], [t, u, .25], 1.0, COLOR.Sc],
      [[.3177, 0, 0], [t, 0, 0], .8, COLOR.Fe],
      [[.3074, 0, .1626], [t, 0, .1644], .44, COLOR.rest], [[.6427, 0, .3355], [u, 0, .3356], .44, COLOR.rest],
      [[0, 0, .4744], [0, 0, .5], .44, COLOR.rest], [[t, u, .0169], [t, u, 0], .44, COLOR.rest]
    ];
    const atoms = [];
    for (const [pol, par, r, col] of sites) {
      const seen = [];
      for (const op of ops) {
        const q = op(...pol), p = op(...par);
        const s = q.map(v => Math.floor(v + 1e-6));
        const f = q.map((v, i) => v - s[i]);
        if (seen.some(o => o.every((v, i) => Math.abs(v - f[i]) < 1e-3))) continue;
        seen.push(f);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const pos = v => {
            const X = v[0] - s[0] + i - n / 2, Y = v[1] - s[1] + j - n / 2;
            return [(X - Y / 2) * a, (v[2] - s[2]) * c, Y * a * Math.sqrt(3) / 2];
          };
          const at = atom(pos(p), pos(q), r, col);
          at.layer = Math.floor(f[2] * 6);
          atoms.push(at);
        }
      }
    }
    return { atoms, cut: 2.3, layers: 6, view: [-.12, .09] };
  }

  // Bonds that exist in either end state. Their radius fades as they stretch.
  function addBonds(m) {
    const { atoms, cut } = m, grid = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
    const cell = p => p.map(v => Math.floor(v / 4));
    atoms.forEach((q, i) => {
      const k = key(...cell(q.p0));
      grid.has(k) ? grid.get(k).push(i) : grid.set(k, [i]);
    });
    const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    m.bonds = [];
    atoms.forEach((q, i) => {
      const [x, y, z] = cell(q.p0);
      for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++)
        for (const j of grid.get(key(x + dx, y + dy, z + dz)) || []) {
          const o = atoms[j];
          if (j <= i || o.c0 === q.c0 || (o.r < .65 && q.r < .65) || o.c0 === COLOR.down && q.r < .65 || q.c0 === COLOR.down && o.r < .65) continue;
          if (dist(q.p0, o.p0) < cut || dist(q.p1, o.p1) < cut) m.bonds.push([i, j]);
        }
    });
  }

  function finish(m) {
    addBonds(m);
    const ext = [0, 1, 2].map(k => {
      let lo = 1e9, hi = -1e9;
      for (const q of m.atoms) { lo = Math.min(lo, q.p0[k]); hi = Math.max(hi, q.p0[k]); }
      return [lo, hi];
    });
    m.ext = ext;
    const n = m.atoms.length;
    m.s = new Float32Array(n);       // structural state, 0 → p0, 1 → p1
    m.g = new Float32Array(n);       // how far the atom has landed on the film
    m.wait = new Float32Array(n);
    m.shown = m.layers;
    for (const q of m.atoms) {       // darken atoms buried inside the film
      const side = Math.min(q.p0[0] - ext[0][0], ext[0][1] - q.p0[0], q.p0[2] - ext[2][0], ext[2][1] - q.p0[2]);
      q.side = clamp(side / 5, 0, 1);
      q.rnd = Math.random();
    }
    if (m.nx) {
      const N = m.nx * m.nz;
      m.v = new Float32Array(N); m.goal = new Float32Array(N); m.hold = new Float32Array(N);
      m.ec = Array.from({ length: N }, () => .72 + Math.random() * .62);
    }
    return m;
  }
  const builders = { hzo: buildHZO, snse: buildSnSe, sfo: buildSFO }, models = {};
  const model = id => models[id] || (models[id] = finish(builders[id]()));

  /* ─── WebGL ─── */
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' });
  if (!gl) return;                    // the poster image stays in place

  const LIGHT = `
    uniform vec3 uFog; uniform vec2 uFogRange;
    vec3 shade(vec3 base, vec3 n, vec3 p, float ao){
      vec3 v = normalize(-p), l = normalize(vec3(-.45,.8,.55));
      float d = dot(n,l)*.5+.5;
      vec3 c = base*(mix(vec3(.55,.58,.72), vec3(1.14,1.12,1.08), d*d))*ao;
      c += vec3(.55)*pow(max(dot(n,normalize(l+v)),0.),48.);
      c *= mix(.62,1.,smoothstep(0.,.45,dot(n,v)));
      return mix(c, uFog, smoothstep(uFogRange.x,uFogRange.y,-p.z)*.55);
    }`;
  const SPHERE_VS = `#version 300 es
    layout(location=0) in vec2 q; layout(location=1) in vec4 aPos; layout(location=2) in vec4 aCol;
    uniform mat4 uV, uP; out vec3 vRay; flat out vec4 vS; flat out vec4 vC;
    void main(){
      vec3 c=(uV*vec4(aPos.xyz,1.)).xyz; float r=aPos.w;
      vec3 w=normalize(c), u=normalize(cross(vec3(0,1,0),w)), t=cross(w,u);
      vec3 p=c-w*r+(u*q.x+t*q.y)*r*1.08;
      vRay=p; vS=vec4(c,r); vC=aCol; gl_Position=r>0.001?uP*vec4(p,1.):vec4(2,2,2,1);
    }`;
  const SPHERE_FS = `#version 300 es
    precision highp float; in vec3 vRay; flat in vec4 vS; flat in vec4 vC;
    uniform mat4 uP; out vec4 o; ${LIGHT}
    void main(){
      vec3 d=normalize(vRay); float b=dot(d,vS.xyz);
      float m=length(vS.xyz-d*b), e=fwidth(m);
      float cov=clamp((vS.w-m)/e+.5,0.,1.); if(cov<=0.) discard;
      vec3 p=d*(b-sqrt(max(vS.w*vS.w-m*m,0.)));
      vec3 n=normalize(p-vS.xyz); vec4 h=uP*vec4(p,1.);
      gl_FragDepth=h.z/h.w*.5+.5; o=vec4(shade(vC.rgb,n,p,vC.a),cov);
    }`;
  const BOND_VS = `#version 300 es
    layout(location=0) in vec3 q; layout(location=1) in vec4 aA; layout(location=2) in vec3 aB;
    layout(location=3) in vec4 cA; layout(location=4) in vec4 cB;
    uniform mat4 uV, uP; out vec3 vN, vP; out float vT; flat out vec4 vA, vB;
    void main(){
      vec3 a=(uV*vec4(aA.xyz,1.)).xyz, b=(uV*vec4(aB,1.)).xyz, w=normalize(b-a);
      vec3 u=normalize(cross(w,abs(w.y)<.9?vec3(0,1,0):vec3(1,0,0))), t=cross(w,u);
      vN=u*q.x+t*q.y; vP=mix(a,b,q.z)+vN*aA.w; vT=q.z; vA=cA; vB=cB;
      gl_Position=aA.w>.004?uP*vec4(vP,1.):vec4(2,2,2,1);
    }`;
  const BOND_FS = `#version 300 es
    precision highp float; in vec3 vN, vP; in float vT; flat in vec4 vA, vB; out vec4 o; ${LIGHT}
    void main(){ vec4 c=vT<.5?vA:vB; o=vec4(shade(c.rgb,normalize(vN),vP,c.a),1.); }`;

  function program(vs, fs) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([t, src]) => {
      const s = gl.createShader(t);
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('crystal.js:', gl.getProgramInfoLog(p)); return null; }
    const u = {};
    ['uV', 'uP', 'uFog', 'uFogRange'].forEach(n => u[n] = gl.getUniformLocation(p, n));
    return { p, u };
  }

  let sphere, bond, atomBuf, bondBuf, atomVAO, bondVAO, bondVerts, atomData, bondData;
  function setupGL() {
    sphere = program(SPHERE_VS, SPHERE_FS);
    bond = program(BOND_VS, BOND_FS);
    if (!sphere || !bond) return false;
    const buffer = data => {
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      if (data) gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      return b;
    };
    const attr = (i, size, stride, off, div) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride * 4, off * 4);
      gl.vertexAttribDivisor(i, div);
    };
    atomVAO = gl.createVertexArray(); gl.bindVertexArray(atomVAO);
    buffer([-1, -1, 1, -1, -1, 1, 1, 1]); attr(0, 2, 2, 0, 0);
    atomBuf = buffer(); attr(1, 4, 8, 0, 1); attr(2, 4, 8, 4, 1);

    const tube = [], N = 10;
    for (let i = 0; i <= N; i++) {
      const t = i / N * Math.PI * 2;
      tube.push(Math.cos(t), Math.sin(t), 0, Math.cos(t), Math.sin(t), 1);
    }
    bondVerts = tube.length / 3;
    bondVAO = gl.createVertexArray(); gl.bindVertexArray(bondVAO);
    buffer(tube); attr(0, 3, 3, 0, 0);
    bondBuf = buffer(); attr(1, 4, 15, 0, 1); attr(2, 3, 15, 4, 1); attr(3, 4, 15, 7, 1); attr(4, 4, 15, 11, 1);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    return true;
  }
  if (!setupGL()) return;

  /* ─── View state ─── */
  let id = 'hzo', M = null;
  const view = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, leanX: 0, leanY: 0, tLeanX: 0, tLeanY: 0, cy: 0, rad: 20 };
  let field = 0, fieldAim = null, tick = 0, phase = 0;   // HZO electric field, normalized
  let distort = 1;                                        // ScFeO3 polar distortion, 0 to 1
  let W = 0, H = 0, dpr = 1, dprCap = 2, slow = 0;
  let running = false, visible = true, last = 0, camera = null;

  // Everything that moves calls wake(). When nothing moves, no frames are drawn.
  function wake() {
    if (running || !visible || document.hidden) return;
    running = true; last = 0; requestAnimationFrame(frame);
  }

  const target = () => {
    const top = M.ext[1][1] * (M.shown / M.layers);
    const half = Math.max(M.ext[0][1], M.ext[2][1]);
    return { cy: top / 2, rad: half * 1.36 };
  };

  function show(next, animate) {
    id = next; M = model(id);
    atomData = new Float32Array(M.atoms.length * 8);
    bondData = new Float32Array(M.bonds.length * 15);
    view.yaw = view.tYaw = M.view[0]; view.pitch = view.tPitch = M.view[1];
    Object.assign(view, target());
    M.atoms.forEach((q, i) => {
      M.g[i] = animate ? 0 : (q.layer < M.shown ? 1 : 0);
      M.wait[i] = animate ? (q.layer / M.shown) * 1.1 + q.rnd * .35 : 0;
    });
    if (id === 'sfo') M.s.fill(distort);
    wake();
  }

  /* ─── HZO: a small lattice of switching columns ─── */
  function neighbors(c) {
    const { nx, nz, goal } = M, i = Math.floor(c / nz), k = c % nz;
    let sum = 0, n = 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = i + a, z = k + b;
      if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
      sum += goal[x * nz + z] * 2 - 1; n++;
    }
    return sum / n;
  }
  function relax() {                   // a column flips when field + neighbors beat its threshold
    const flips = [];
    for (let c = 0; c < M.goal.length; c++) {
      const push = field * 1.9 + .3 * neighbors(c);
      if (push > M.ec[c] && !M.goal[c]) flips.push([c, 1]);
      if (push < -M.ec[c] && M.goal[c]) flips.push([c, 0]);
    }
    flips.forEach(([c, v]) => { M.goal[c] = v; });
    return flips.length > 0;
  }
  function writeDomain(c) {            // like writing with a biased AFM tip
    const { nx, nz } = M, i0 = Math.floor(c / nz), k0 = c % nz, to = M.goal[c] ? 0 : 1;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const d = Math.hypot(i - i0, k - k0);
      if (d < 2.3) { const n = i * nz + k; M.goal[n] = to; M.hold[n] = reduced.matches ? 0 : d * .09; }
    }
    wake();
  }
  const polarization = () => { let s = 0; for (const v of M.v) s += v * 2 - 1; return s / M.v.length; };

  /* ─── P–E loop ─── */
  const trace = $('.loop-trace'), dot = $('.loop-dot');
  let path = [];
  function plot(record) {
    const x = 60 + field * 46, y = 42 - (polarization() * 27 + field * 6);
    dot.setAttribute('cx', x); dot.setAttribute('cy', y);
    if (!record) return;
    const p = path[path.length - 1];
    if (p && Math.hypot(p[0] - x, p[1] - y) < .4) return;
    path.push([x, y]);
    if (path.length > 700) path.shift();
    trace.setAttribute('points', path.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' '));
  }

  /* ─── Per-frame update. Returns true while something still moves. ─── */
  function step(dt) {
    let busy = false;
    const instant = reduced.matches;
    const ease = r => instant ? 1 : 1 - Math.exp(-dt * r);
    const follow = (k, to, r, eps) => {
      const d = to - view[k];
      if (Math.abs(d) < eps) view[k] = to; else { view[k] += d * ease(r); busy = true; }
    };
    follow('yaw', view.tYaw, 14, 5e-4); follow('pitch', view.tPitch, 14, 5e-4);
    follow('leanX', view.tLeanX, 5, 5e-4); follow('leanY', view.tLeanY, 5, 5e-4);
    const t = target(); follow('cy', t.cy, 5, .01); follow('rad', t.rad, 5, .01);

    for (let i = 0; i < M.g.length; i++) {
      const to = M.atoms[i].layer < M.shown ? 1 : 0;
      if (M.g[i] === to) continue;
      busy = true;
      if (instant) { M.g[i] = to; continue; }
      if (M.wait[i] > 0) { M.wait[i] -= dt; continue; }
      M.g[i] = clamp(M.g[i] + (to ? dt / .55 : -dt / .25), 0, 1);
    }

    if (id === 'hzo') {
      if (fieldAim) {                  // running a full loop: 0 → + → − → 0
        phase = Math.min(phase + dt / 6.5, 1);
        field = phase < .2 ? phase / .2 : phase < .6 ? 1 - (phase - .2) / .2 : phase < .9 ? -1 + (phase - .6) / .15 : 1 - (phase - .9) / .1;
        slider.value = Math.round(field * 100);
        if (phase === 1) { fieldAim = null; loopBtn.disabled = false; }
        busy = true;
      }
      tick -= dt;
      if (tick <= 0) { tick = instant ? 0 : .07; if (relax()) busy = true; }
      let moving = false;
      for (let c = 0; c < M.v.length; c++) {
        const d = M.goal[c] - M.v[c];
        if (!d) continue;
        moving = busy = true;
        if (M.hold[c] > 0) { M.hold[c] -= dt; continue; }
        M.v[c] = Math.abs(d) < .004 || instant ? M.goal[c] : M.v[c] + d * ease(11);
      }
      for (let i = 0; i < M.s.length; i++) M.s[i] = M.v[M.atoms[i].col];
      plot(moving || fieldAim || dragField);
    } else if (id === 'sfo') {
      const d = distort - M.s[0];
      if (d) { M.s.fill(Math.abs(d) < .002 ? distort : M.s[0] + d * ease(12)); busy = true; }
    }
    return busy;
  }

  /* ─── Draw ─── */
  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    W = w; H = h;
    const { atoms, bonds, g, s } = M;
    const top = M.ext[1][1] * M.shown / M.layers;
    let live = 0;
    for (let i = 0, o = 0; i < atoms.length; i++, o += 8) {
      const q = atoms[i], k = s[i], e = g[i], fall = (1 - e) * (1 - e) * 16;
      atomData[o] = q.p0[0] + (q.p1[0] - q.p0[0]) * k;
      atomData[o + 1] = q.p0[1] + (q.p1[1] - q.p0[1]) * k + fall;
      atomData[o + 2] = q.p0[2] + (q.p1[2] - q.p0[2]) * k;
      atomData[o + 3] = q.r * Math.min(1, e * 2.5);
      for (let c = 0; c < 3; c++) atomData[o + 4 + c] = q.c0[c] + (q.c1[c] - q.c0[c]) * k;
      atomData[o + 7] = 1 - .3 * Math.min(q.side, clamp((top - q.p0[1]) / 5, 0, 1));
    }
    for (const [i, j] of bonds) {
      const e = Math.min(g[i], g[j]);
      if (e < .9) continue;
      const a = i * 8, b = j * 8, o = live * 15;
      const len = Math.hypot(atomData[a] - atomData[b], atomData[a + 1] - atomData[b + 1], atomData[a + 2] - atomData[b + 2]);
      const r = .13 * clamp((M.cut + .3 - len) / .3, 0, 1) * (e - .9) * 10;
      if (r < .005) continue;
      for (let c = 0; c < 3; c++) { bondData[o + c] = atomData[a + c]; bondData[o + 4 + c] = atomData[b + c]; }
      bondData[o + 3] = r;
      for (let c = 0; c < 4; c++) { bondData[o + 7 + c] = atomData[a + 4 + c]; bondData[o + 11 + c] = atomData[b + 4 + c]; }
      live++;
    }

    const fov = .42, aspect = w / h, tan = Math.tan(fov / 2);
    const yaw = view.yaw + view.leanX, pitch = clamp(view.pitch + view.leanY, -.25, 1.45);
    // Far enough back that the film fits the frame at any turn.
    const tall = view.cy * Math.cos(pitch) + view.rad * Math.abs(Math.sin(pitch));
    const dist = Math.max(view.rad / aspect, tall) * 1.06 / tan + view.rad * .55;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const V = [cy, -sy * sp, sy * cp, 0, 0, cp, sp, 0, -sy, -cy * sp, cy * cp, 0,
      0, -view.cy * cp, -view.cy * sp - dist, 1];
    const f = 1 / Math.tan(fov / 2), reach = view.rad + view.cy * 2 + 20, n = Math.max(1, dist - reach), z = dist + reach;
    const P = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0];
    camera = { cy, sy, cp, sp, dist, f, aspect };

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const use = pr => {
      gl.useProgram(pr.p);
      gl.uniformMatrix4fv(pr.u.uV, false, V); gl.uniformMatrix4fv(pr.u.uP, false, P);
      gl.uniform3f(pr.u.uFog, .975, .98, .99); gl.uniform2f(pr.u.uFogRange, dist - view.rad * .3, dist + view.rad * 1.3);
    };
    use(bond); gl.bindVertexArray(bondVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, bondBuf); gl.bufferData(gl.ARRAY_BUFFER, bondData.subarray(0, live * 15), gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, bondVerts, live);
    use(sphere); gl.bindVertexArray(atomVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, atomBuf); gl.bufferData(gl.ARRAY_BUFFER, atomData, gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, atoms.length);
  }

  function frame(now) {
    if (!visible || document.hidden || gl.isContextLost()) { running = false; return; }
    const raw = last ? (now - last) / 1000 : .016; last = now;
    if (raw > .03) { if (++slow > 24 && dprCap > 1) { dprCap = Math.max(1, dprCap - .5); slow = 0; } }   // struggling GPU: fewer pixels
    else slow = Math.max(0, slow - 1);
    const busy = step(Math.min(raw, .05));
    draw();
    if (busy) requestAnimationFrame(frame); else running = false;
  }

  /* ─── Pointer: drag to turn, tap to write a domain, hover to lean ─── */
  function columnAt(x, y) {
    const r = canvas.getBoundingClientRect(), c = camera;
    if (!c) return -1;
    const px = (x - r.left) / r.width * 2 - 1, py = 1 - (y - r.top) / r.height * 2;
    let best = -1, near = 1e9;
    for (let i = 0; i < M.atoms.length; i++) {
      const o = i * 8, X = atomData[o], Y = atomData[o + 1] - view.cy, Z = atomData[o + 2];
      const vx = X * c.cy - Z * c.sy, a = X * c.sy + Z * c.cy;
      const vy = Y * c.cp - a * c.sp, vz = a * c.cp + Y * c.sp - c.dist;
      const dx = (vx * c.f / c.aspect / -vz - px) * c.aspect, dy = vy * c.f / -vz - py;
      const d = Math.hypot(dx, dy) * -vz / c.f;            // distance from the ray, in Å
      if (d < 1.6 && -vz + d * 2 < near) { near = -vz + d * 2; best = M.atoms[i].col; }
    }
    return best;
  }
  let drag = null;
  const hint = $('.crystal-hint');
  const used = () => hint.classList.add('done');
  canvas.addEventListener('pointerdown', e => {
    if (e.button || drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false, t: e.timeStamp };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.far && Math.hypot(dx, dy) < 6) return;
    drag.far = true; drag.x = e.clientX; drag.y = e.clientY;
    canvas.classList.add('dragging'); used();
    view.tYaw += dx * .008;
    if (e.pointerType !== 'touch') view.tPitch = clamp(view.tPitch + dy * .006, -.2, 1.4);
    wake();
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (e.type === 'pointerup' && !drag.far && id === 'hzo') {
      const c = columnAt(e.clientX, e.clientY);
      if (c >= 0) { used(); writeDomain(c); }
    }
    drag = null; canvas.classList.remove('dragging');
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('keydown', e => {
    const k = { ArrowLeft: [-.2, 0], ArrowRight: [.2, 0], ArrowUp: [0, .15], ArrowDown: [0, -.15] }[e.key];
    if (k) { view.tYaw += k[0]; view.tPitch = clamp(view.tPitch + k[1], -.2, 1.4); }
    else if ((e.key === 'Enter' || e.key === ' ') && id === 'hzo') writeDomain(Math.floor(M.goal.length / 2));
    else return;
    e.preventDefault(); used(); wake();
  });
  window.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || drag || reduced.matches || !visible) return;
    view.tLeanX = (e.clientX / innerWidth - .5) * .22;
    view.tLeanY = (e.clientY / innerHeight - .5) * .12;
    wake();
  }, { passive: true });

  /* ─── Controls ─── */
  const slider = $('#field'), loopBtn = $('#run-loop'), layers = $('#layers'), polar = $('#polar');
  let dragField = false;
  slider.addEventListener('input', () => {
    fieldAim = null; loopBtn.disabled = false; dragField = true;
    field = slider.value / 100; wake();
  });
  slider.addEventListener('change', () => { dragField = false; });
  loopBtn.addEventListener('click', () => {
    loopBtn.disabled = true; path = [];
    if (reduced.matches) {             // draw the finished loop without the motion
      for (const f of [...Array(101).keys()].map(i => i < 20 ? i / 20 : i < 60 ? 1 - (i - 20) / 20 : i < 90 ? -1 + (i - 60) / 15 : 1 - (i - 90) / 10)) {
        field = f; while (relax()); M.v.set(M.goal); plot(true);
      }
      field = 0; slider.value = 0; loopBtn.disabled = false; wake(); return;
    }
    fieldAim = true; phase = 0; field = 0; wake();
  });
  layers.addEventListener('input', () => {
    const n = +layers.value, old = M.shown;
    M.shown = n;
    M.atoms.forEach((q, i) => { M.wait[i] = n > old ? Math.max(0, q.layer - old) * .12 + q.rnd * .2 : 0; });
    label(); wake();
  });
  polar.addEventListener('input', () => { distort = polar.value / 100; label(); wake(); });
  function label() {
    const n = +layers.value;
    $('#layers-out').textContent = n + (n === 1 ? ' monolayer, ' : ' monolayers, ') + (n * .575).toFixed(1) + ' nm';
    $('#polar-out').textContent = distort === 0 ? 'Non-polar' : distort === 1 ? 'Fully polar' : Math.round(distort * 100) + '%';
  }

  const tabs = [...stage.querySelectorAll('[role=tab]')];
  function select(next, animate) {
    tabs.forEach(t => {
      const on = t.dataset.model === next;
      t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1;
    });
    stage.querySelectorAll('[role=tabpanel]').forEach(p => { p.hidden = p.dataset.model !== next; });
    fieldAim = null; loopBtn.disabled = false;
    hint.textContent = next === 'hzo' ? 'Drag to turn. Tap the film to switch a region.' : 'Drag to turn.';
    canvas.setAttribute('aria-label', tabs.find(t => t.dataset.model === next).dataset.alt);
    show(next, animate && !reduced.matches);
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { if (t.dataset.model !== id) select(t.dataset.model, true); });
    t.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      const n = tabs[(i + d + tabs.length) % tabs.length];
      e.preventDefault(); n.focus(); n.click();
    });
  });

  /* ─── Research cards open the same model in a dialog ─── */
  const dialog = document.getElementById('crystal-dialog'), home = stage.parentElement;
  if (dialog && dialog.showModal) {
    document.querySelectorAll('[data-open-model]').forEach(b => {
      b.hidden = false;
      b.addEventListener('click', () => {
        home.style.minHeight = home.offsetHeight + 'px';
        dialog.querySelector('.crystal-dialog-body').appendChild(stage);
        dialog.showModal();
        document.documentElement.style.overflow = 'hidden';
        select(b.dataset.openModel, true);
      });
    });
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => {
      home.appendChild(stage); home.style.minHeight = '';
      document.documentElement.style.overflow = '';
      wake();
    });
  }

  /* ─── Only draw when there is something to see ─── */
  new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; wake(); }).observe(canvas);
  new ResizeObserver(wake).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stage.classList.remove('live'); });
  canvas.addEventListener('webglcontextrestored', () => { if (setupGL()) { stage.classList.add('live'); wake(); } });

  M = model('hzo');
  // Start with one domain already written, so the two states can be compared.
  for (let i = 0; i < 7; i++) for (let k = 0; k < 7; k++) if (Math.hypot(i - 5, k - 4.5) < 2.7) M.goal[i * 7 + k] = M.v[i * 7 + k] = 1;
  label(); select('hzo', true); plot(false);
  stage.classList.add('live');
})();
