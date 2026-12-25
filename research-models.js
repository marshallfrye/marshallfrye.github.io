/* ═══════════════════════════════════════════════════════════════
   Interactive models of the research. Plain WebGL2, no libraries, no build step.

   Structures (space group: source of the atom positions)
   · Hf0.5Zr0.5O2, Pca2_1, both polarization states: calculated HfO2 values,
     Materlik et al., J. Appl. Phys. 117, 134109 (2015), arXiv:1507.00588, Table I.
   · SnSe, Pnma, 295 K: arXiv:1502.04599, Table I.
   · ScFeO3, P6_3cm: idealized site positions for this structure type in the film's
     cell, a = 5.85 Å (par.nsf.gov/servlets/purl/10325576), c = 11.7 Å.
   · ScFeO3, Ia-3 bixbyite, mixed Sc/Fe: idealized site positions for this structure
     type in the ScFeO3 cell, a = 9.629 Å.
   · Wüstite interlayer, Fm-3m (111) bilayer, and Pt, Fm-3m (111): ideal close-packed
     layers. The interlayer spacing follows the 3.8% mismatch in the paper.
   · Al2O3 interlayer: amorphous, so its atoms are placed at random.

   Measured values used
   · HZO, 19 nm film and 8/3/8 nm stack: Ec 0.96 and 3.10 MV/cm, 2Pr 27.5 and
     24.7 uC/cm2 (arXiv:2609.20482). The charge crosses before the polarization flips.
   · SnSe: thickness gradient of about 1 monolayer at full mirror sweep and about 3 at
     half sweep, 7.5 cm across (Nano Lett. 2026, PMC13564916). The plume below is fitted
     to those two values. Its sweep length is a fitting parameter, not the real travel, and its prediction for a still mirror is an extrapolation.
   Everything else (loop shapes, device curves, timing) is illustrative.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const root = document.getElementById('models');
  if (!root || !window.WebGL2RenderingContext) return;
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const canvas = $('canvas'), labelBox = $('.models-labels');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const mod1 = x => ((x % 1) + 1) % 1;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  let seed = 7;                                    // repeatable randomness
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const C = {
    metal: hex('#A3AEBD'), rest: hex('#CBD5E1'), up: hex('#4BA8F0'), down: hex('#2A1FD6'),
    Al: hex('#CDB05A'), slabAl: hex('#EAD9A0'), electron: hex('#E5178F'), hole: hex('#0EA5A0'),
    gold: hex('#F5B400'), teal: hex('#12718C'), W: hex('#5B6472'),
    Sn: hex('#F0762B'), Se: hex('#2B3FE0'), Sc: hex('#2E9E5B'), Fe: hex('#E0672A'), Pt: hex('#C3C7CE'),
    plume: hex('#8B3DF5'), laser: hex('#FF9F1A'), target: hex('#3F7D4E'), mica: hex('#D9DEE6'),
    photon: hex('#FFC400'), glass: hex('#BFE3F5'), si: hex('#8FB8E8'), off: hex('#AEB6C2'), pass: hex('#1FA463')
  };

  /* ═══ Renderer: spheres, tapered rods and boxes ═══ */
  let gl = null, progs = null, cam = null;
  const buf = { atoms: new Float32Array(1 << 16), rods: new Float32Array(1 << 16), boxes: new Float32Array(1 << 12), discs: new Float32Array(1 << 8), a: 0, r: 0, b: 0, d: 0 };
  function room(k, n, size) {
    if (n + size > buf[k].length) { const b = new Float32Array(buf[k].length * 2); b.set(buf[k]); buf[k] = b; }
  }
  // glow > 1.5 in the shade slot means "draw in flat color", for light and charge
  function ball(x, y, z, r, c, ao = 1, c2 = c) {
    if (r < .02) return;
    room('atoms', buf.a, 11);
    const b = buf.atoms; let i = buf.a;
    b[i++] = x; b[i++] = y; b[i++] = z; b[i++] = r; b[i++] = c[0]; b[i++] = c[1]; b[i++] = c[2]; b[i++] = ao; b[i++] = c2[0]; b[i++] = c2[1]; b[i++] = c2[2];
    buf.a = i;
  }
  function rod(a, b, ra, rb, ca, cb = ca, ao = 1) {
    room('rods', buf.r, 16);
    buf.rods.set([a[0], a[1], a[2], ra, b[0], b[1], b[2], rb, ca[0], ca[1], ca[2], ao, cb[0], cb[1], cb[2], ao], buf.r); buf.r += 16;
  }
  function box(x0, x1, y0, y1, z0, z1, c, alpha = 1) {
    if (y1 - y0 < .01) return;
    room('boxes', buf.b, 10);
    buf.boxes.set([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, c[0], c[1], c[2], alpha], buf.b); buf.b += 10;
  }
  // Round plate. `flat` cuts the edge at that fraction of the radius, like the flat on a wafer.
  function disc(x, y, z, r, h, c, flat = 2, turn = 0) {
    room('discs', buf.d, 10);
    buf.discs.set([x, y, z, r, h, flat, turn, c[0], c[1], c[2]], buf.d); buf.d += 10;
  }
  function arrow(x, y, z, len, c, w = 1) {         // vertical arrow centered on y, sign gives direction
    const L = Math.abs(len), s = Math.sign(len);
    if (L < .8) return;
    const head = Math.min(L * .45, 3.4 * w), neck = y + s * (L / 2 - head);
    rod([x, y - len / 2, z], [x, neck, z], .75 * w, .75 * w, c);
    rod([x, y - len / 2, z], [x, y - len / 2 + s * .01, z], 0, .75 * w, c);
    rod([x, neck, z], [x, neck + s * .01, z], 1.9 * w, 0, c);
    rod([x, neck, z], [x, y + len / 2, z], 1.9 * w, .02, c);
  }

  const LIGHT = `
    uniform vec2 uFog;
    vec3 shade(vec3 base, vec3 n, vec3 p, float ao){
      if(ao>1.5) return base*(.82+.35*max(dot(n,normalize(-p)),0.));
      vec3 v=normalize(-p), l=normalize(vec3(-.45,.8,.55));
      float d=dot(n,l)*.5+.5;
      vec3 c=base*mix(vec3(.55,.58,.72),vec3(1.14,1.12,1.08),d*d)*ao;
      c+=vec3(.5)*pow(max(dot(n,normalize(l+v)),0.),48.);
      c*=mix(.62,1.,smoothstep(0.,.45,dot(n,v)));
      return mix(c,vec3(.975,.98,.99),smoothstep(uFog.x,uFog.y,-p.z)*.5);
    }`;
  const HEAD = '#version 300 es\nprecision highp float;';
  const SRC = {
    atoms: [HEAD + `
      layout(location=0) in vec2 q; layout(location=1) in vec4 aPos; layout(location=2) in vec4 aCol; layout(location=3) in vec3 aCol2;
      uniform mat4 uV,uP; out vec3 vRay; flat out vec4 vS,vC; flat out vec3 vD;
      void main(){ vec3 c=(uV*vec4(aPos.xyz,1.)).xyz; float r=aPos.w;
        vec3 w=normalize(c),u=normalize(cross(vec3(0,1,0),w)),t=cross(w,u);
        vRay=c-w*r+(u*q.x+t*q.y)*r*1.08; vS=vec4(c,r); vC=aCol; vD=aCol2; gl_Position=uP*vec4(vRay,1.); }`,
      HEAD + `in vec3 vRay; flat in vec4 vS,vC; flat in vec3 vD; uniform mat4 uP; out vec4 o; ${LIGHT}
      void main(){ vec3 d=normalize(vRay); float b=dot(d,vS.xyz), m=length(vS.xyz-d*b), e=fwidth(m);
        float cov=clamp((vS.w-m)/e+.5,0.,1.); if(cov<=0.) discard;
        vec3 p=d*(b-sqrt(max(vS.w*vS.w-m*m,0.))), n=normalize(p-vS.xyz); vec4 h=uP*vec4(p,1.);
        gl_FragDepth=h.z/h.w*.5+.5; o=vec4(shade(n.x<0.?vC.rgb:vD,n,p,vC.a),cov); }`],
    rods: [HEAD + `
      layout(location=0) in vec3 q; layout(location=1) in vec4 aA; layout(location=2) in vec4 aB;
      layout(location=3) in vec4 cA; layout(location=4) in vec4 cB;
      uniform mat4 uV,uP; out vec3 vN,vP; out float vT; flat out vec4 vA,vB;
      void main(){ vec3 a=(uV*vec4(aA.xyz,1.)).xyz,b=(uV*vec4(aB.xyz,1.)).xyz; float L=length(b-a); vec3 w=(b-a)/L;
        vec3 u=normalize(cross(w,abs(w.y)<.9?vec3(0,1,0):vec3(1,0,0))),t=cross(w,u),n=u*q.x+t*q.y;
        vP=mix(a,b,q.z)+n*mix(aA.w,aB.w,q.z); vN=normalize(n+w*(aA.w-aB.w)/L); vT=q.z; vA=cA; vB=cB; gl_Position=uP*vec4(vP,1.); }`,
      HEAD + `in vec3 vN,vP; in float vT; flat in vec4 vA,vB; out vec4 o; ${LIGHT}
      void main(){ vec4 c=vT<.5?vA:vB; o=vec4(shade(c.rgb,normalize(vN),vP,c.a),1.); }`],
    discs: [HEAD + `
      layout(location=0) in vec3 q; layout(location=1) in vec3 n; layout(location=2) in vec4 aC; layout(location=3) in vec3 aH; layout(location=4) in vec3 aCol;
      uniform mat4 uV,uP; out vec3 vN,vP; flat out vec4 vC;
      void main(){ vec3 p=q, m=n; if(p.z>aH.y){ p.z=aH.y; if(abs(n.y)<.5) m=vec3(0,0,1); }
        float c=cos(aH.z), s=sin(aH.z); mat3 T=mat3(c,0,-s,0,1,0,s,0,c);
        vP=(uV*vec4(aC.xyz+T*(p*vec3(aC.w,aH.x,aC.w)),1.)).xyz; vN=mat3(uV)*(T*m); vC=vec4(aCol,1.); gl_Position=uP*vec4(vP,1.); }`,
      null],
    boxes: [HEAD + `
      layout(location=0) in vec3 q; layout(location=1) in vec3 n; layout(location=2) in vec3 aC; layout(location=3) in vec3 aH; layout(location=4) in vec4 aCol;
      uniform mat4 uV,uP; out vec3 vN,vP; flat out vec4 vC;
      void main(){ vP=(uV*vec4(aC+q*aH,1.)).xyz; vN=mat3(uV)*n; vC=aCol; gl_Position=uP*vec4(vP,1.); }`,
      HEAD + `in vec3 vN,vP; flat in vec4 vC; out vec4 o; ${LIGHT}
      void main(){ o=vec4(shade(vC.rgb,normalize(vN),vP,1.)*vC.a,vC.a); }`]
  };

  SRC.discs[1] = SRC.boxes[1];

  function setupGL() {
    gl = gl || canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (!gl) return false;
    const tube = [], N = 14;
    for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2; tube.push(Math.cos(t), Math.sin(t), 0, Math.cos(t), Math.sin(t), 1); }
    const cube = [];
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = n[ax] = s; p[(ax + 1) % 3] = u * s; p[(ax + 2) % 3] = v; cube.push(...p, ...n);
    }
    const round = [], M = 96;
    for (let i = 0; i < M; i++) {
      const [a, b] = [i, i + 1].map(k => [Math.cos(k / M * Math.PI * 2), Math.sin(k / M * Math.PI * 2)]);
      for (const y of [0, 1]) for (const p of [[0, 0], a, b]) round.push(p[0], y, p[1], 0, y * 2 - 1, 0);
      for (const [p, y] of [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]]) round.push(p[0], y, p[1], p[0], 0, p[1]);
    }
    const spec = {
      discs: { base: round, own: [3, 3], inst: [4, 3, 3], mode: gl.TRIANGLES },
      atoms: { base: [-1, -1, 1, -1, -1, 1, 1, 1], own: [2], inst: [4, 4, 3], mode: gl.TRIANGLE_STRIP },
      rods: { base: tube, own: [3], inst: [4, 4, 4, 4], mode: gl.TRIANGLE_STRIP },
      boxes: { base: cube, own: [3, 3], inst: [3, 3, 4], mode: gl.TRIANGLES }
    };
    progs = {};
    for (const k in spec) {
      const p = gl.createProgram();
      [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach((t, i) => {
        const s = gl.createShader(t); gl.shaderSource(s, SRC[k][i]); gl.compileShader(s); gl.attachShader(p, s);
      });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('research-models.js:', gl.getProgramInfoLog(p)); return false; }
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      let loc = 0;
      const bind = (sizes, div) => {
        const stride = sizes.reduce((a, b) => a + b); let off = 0;
        for (const n of sizes) {
          gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride * 4, off * 4);
          gl.vertexAttribDivisor(loc++, div); off += n;
        }
        return stride;
      };
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spec[k].base), gl.STATIC_DRAW);
      const verts = spec[k].base.length / bind(spec[k].own, 0);
      const data = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, data);
      const stride = bind(spec[k].inst, 1);
      progs[k] = { p, vao, data, stride, verts, mode: spec[k].mode, uV: gl.getUniformLocation(p, 'uV'), uP: gl.getUniformLocation(p, 'uP'), uFog: gl.getUniformLocation(p, 'uFog') };
    }
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  }

  /* ═══ Structure helpers ═══ */
  // Bonds between atoms marked `ion: 1` (cation) and `ion: -1` (anion)
  function bondsOf(atoms, cut) {
    const out = [], grid = new Map(), cell = p => p.map(v => Math.floor(v / 4));
    atoms.forEach((q, i) => { const k = cell(q.p).join(); grid.has(k) ? grid.get(k).push(i) : grid.set(k, [i]); });
    atoms.forEach((q, i) => {
      if (q.ion !== 1) return;
      const [x, y, z] = cell(q.p);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++)
        for (const j of grid.get([x + a, y + b, z + c].join()) || [])
          if (atoms[j].ion === -1 && Math.hypot(...q.p.map((v, n) => v - atoms[j].p[n])) < cut) out.push([i, j]);
    });
    return out;
  }
  // Atoms land on a film one by one. `from(q)` gives the starting offset.
  function landing(atoms, dt, instant) {
    let busy = false;
    for (const q of atoms) {
      if (q.g >= 1) continue;
      busy = true;
      if (instant) q.g = 1; else if (q.wait > 0) q.wait -= dt; else q.g = Math.min(1, q.g + dt / .55);
    }
    return busy;
  }
  function drawLanded(atoms, bonds, y0) {
    for (const q of atoms) {
      const e = q.g, r = q.r * Math.min(1, e * 2.5);
      ball(q.p[0], q.p[1] + y0 + (1 - e) ** 2 * 18, q.p[2], r, q.c, q.ao || 1, q.c2);
    }
    for (const [i, j] of bonds) {
      const a = atoms[i], b = atoms[j];
      if (Math.min(a.g, b.g) < 1) continue;
      rod([a.p[0], a.p[1] + y0, a.p[2]], [b.p[0], b.p[1] + y0, b.p[2]], .13, .13, a.c, b.c);
    }
  }

  /* ═══ Plots (SVG) ═══ */
  const NS = 'http://www.w3.org/2000/svg';
  function plot(svg, o) {                          // o: x:[lo,hi], y:[lo,hi], xl, yl, ticks
    const X = v => 34 + (v - o.x[0]) / (o.x[1] - o.x[0]) * 256, Y = v => 150 - (v - o.y[0]) / (o.y[1] - o.y[0]) * 140;
    svg.textContent = '';
    const add = (tag, at, text) => {
      const e = document.createElementNS(NS, tag);
      for (const k in at) e.setAttribute(k, at[k]);
      if (text !== undefined) e.textContent = text;
      svg.appendChild(e); return e;
    };
    const ax = o.x[0] < 0 && !o.left ? X(0) : X(o.x[0]), ay = o.y[0] < 0 ? Y(0) : Y(o.y[0]);
    add('line', { x1: X(o.x[0]), x2: X(o.x[1]), y1: ay, y2: ay, class: 'axis' });
    add('line', { x1: ax, x2: ax, y1: Y(o.y[0]), y2: Y(o.y[1]), class: 'axis' });
    add('text', { x: 162, y: 178, 'text-anchor': 'middle' }, o.xl);
    add('text', { transform: 'translate(10 80) rotate(-90)', 'text-anchor': 'middle' }, o.yl);
    (o.xt || []).forEach(v => add('text', { x: X(v), y: 164, 'text-anchor': 'middle', class: 'tick' }, String(v).replace('-', '−')));
    (o.yt || []).forEach(v => add('text', { x: 30, y: Y(v) + 3, 'text-anchor': 'end', class: 'tick' }, String(v).replace('-', '−')));
    const pts = a => a.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ');
    return {
      line: (cls, a = []) => { const e = add('polyline', { class: cls, points: pts(a) }); return b => e.setAttribute('points', pts(b)); },
      dot: () => { const e = add('circle', { r: 4.5, class: 'dot' }); return (x, y) => { e.setAttribute('cx', X(x)); e.setAttribute('cy', Y(y)); }; },
      bar: cls => { const e = add('rect', { class: cls }); return (x0, x1, v) => { e.setAttribute('x', X(x0) + 1); e.setAttribute('width', Math.max(0, X(x1) - X(x0) - 2)); e.setAttribute('y', Y(v)); e.setAttribute('height', Math.max(0, Y(0) - Y(v))); }; },
      text: (x, y, t, cls = 'note') => add('text', { x: X(x), y: Y(y), class: cls, 'text-anchor': 'middle' }, t)
    };
  }

  /* ═══ 1. HZO with and without the Al2O3 interlayer ═══ */
  const hzo = (() => {
    const a = 5.23, b = 5.04, c = 5.06, nx = 6, nz = 4, half = 2 * c, GAP = 9.5, X = nx * a / 2, Z = nz * b / 2;
    const FILM = [{ ec: .96, pr: 13.75 }, { ec: 3.10, pr: 12.35 }];
    const spread = [], N = nx * nz;                // column thresholds, median exactly Ec
    for (let i = 0; i < N; i++) { const u = (i + .5) / N; spread.push(1 + .085 * Math.log(u / (1 - u))); }
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [spread[i], spread[j]] = [spread[j], spread[i]]; }
    const ops = [(x, y, z) => [x, y, z], (x, y, z) => [-x, -y, z + .5], (x, y, z) => [x + .5, -y, z], (x, y, z) => [-x + .5, y, z + .5]];
    // x, y, then z polarized down and up. Oxygen is negative, so it moves against the field, across the metal plane.
    const sites = [[.032, .267, .243, .257, .95, C.metal, 1], [.389, .068, .388, .112, .92, C.up, -1], [.267, .537, .492, .508, .55, C.rest, -1]];
    const atoms = [], al = [], charge = [];
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) for (let j = 0; j < 4; j++) for (const s of sites) for (const op of ops) {
      const d = op(s[0], s[1], s[2]), u = op(s[0], s[1], s[3]), w = Math.floor(d[2]);
      const p = [(mod1(d[0]) + i) * a - X, (d[2] - w + j) * c, (mod1(d[1]) + k) * b - Z];
      atoms.push({ p, y1: (u[2] - w + j) * c, upper: j > 1, col: i * nz + k, r: s[4], c: s[5], ion: s[6],
        ao: 1 - .28 * clamp(Math.min(X - Math.abs(p[0]), Z - Math.abs(p[2])) / 5, 0, 1) });
    }
    const pairs = bondsOf(atoms, 2.42).concat(bondsOf(atoms.map(q => ({ ...q, p: [q.p[0], q.y1, q.p[2]] })), 2.42));
    const bonds = [...new Map(pairs.map(p => [p.join(), p])).values()];
    for (let t = 0; t < 6000 && al.length < 210; t++) {
      const p = [(rand() * 2 - 1) * X, 1.4 + rand() * (GAP - 2.8), (rand() * 2 - 1) * Z];
      if (al.every(q => Math.hypot(p[0] - q.p[0], p[1] - q.p[1], p[2] - q.p[2]) > 1.75)) al.push({ p, metal: al.length % 5 < 2 });
    }
    for (let i = 0; i < 64; i++) {                 // interface electrons, most along the two visible edges
      const u = rand() * 2 - 1, edge = i % 8 < 4 ? [(-1 + 2 * (i + .5) / 64 + u * .03) * X, Z + .35] : i % 8 < 6 ? [X + .35, u * Z] : [u * X, (rand() * 2 - 1) * Z];
      charge.push({ x: edge[0], z: edge[1], jit: rand() * .9, th: spread[(i * 7) % N], y: 0, to: 0 });
    }
    const goal = new Float32Array(N), v = new Float32Array(N);
    let on = 1, k = 1, E = 0, sweep = 0, auto = false, live, dot, ghost, mark, trail = [], drag = false;
    const mean = () => v.reduce((s, q) => s + q, 0) / N * 2 - 1;
    const loop = f => {                            // full loop from the same thresholds
      const up = [], dn = [];
      for (let e = -5; e <= 5.001; e += .1) {
        let s = 0; for (const t of spread) s += clamp((e - f.ec * t) / .12 + .5, 0, 1);
        const p = f.pr * (s / N * 2 - 1);
        up.push([e, p + e * .55]); dn.push([-e, -p - e * .55]);
      }
      return up.concat(dn);
    };
    return {
      view: [-.34, .13], rad: 28, base: -10, height: () => half * 2 + GAP * k + 13,
      choice: ['Without interlayer', 'With Al₂O₃ interlayer'],
      start() { on = 1; k = 1; this.set(1, true); },
      set(n, first) {
        on = n; E = 0; trail = []; goal.forEach((_, i) => { goal[i] = v[i] = i < N / 2 ? 1 : 0; });
        [...charge].sort((p, q) => p.x - q.x).forEach((q, i) => { q.to = q.y = i < charge.length / 2 ? 0 : 1; });   // unpoled: half the film up, half down, zero net polarization
        if (first) k = n;
        const g = plot($('#plot-hzo'), { x: [-5, 5], y: [-20, 20], xl: 'Electric field (MV/cm)', yl: 'Polarization (µC/cm²)', xt: [-4, -2, 2, 4], yt: [-15, 15] });
        ghost = g.line('ghost', loop(FILM[1 - on])); live = g.line('trace'); dot = g.dot();
        $('#ec').textContent = FILM[on].ec.toFixed(2) + ' MV/cm';
        $('#pr').textContent = (FILM[on].pr * 2).toFixed(1) + ' µC/cm²';
        $('#hzo-say').textContent = on
          ? 'Oxygen vacancies at the HZO/Al₂O₃ interfaces trap electrons. This interface charge stabilizes the polarization, so a higher field is needed to drive the charge across the interlayer and switch the film.'
          : 'A continuous 19 nm HZO film has no internal interfaces to trap charge, so the polarization switches at a lower coercive field.';
        this.run();
      },
      run() { auto = true; sweep = -.12; trail = []; if (reduced.matches) { live(loop(FILM[on])); auto = false; } },
      field(x) { auto = false; E = x; drag = true; },
      update(dt, instant) {
        let busy = false;
        const dk = on - k;
        if (Math.abs(dk) > .002 && !instant) { k += clamp(dk, -dt / .9, dt / .9); busy = true; } else k = on;
        if (auto && k === on) {
          sweep = Math.min(1, sweep + dt / 9);
          const s = Math.max(0, sweep); E = 5 * (s < .2 ? s / .2 : s < .6 ? 1 - (s - .2) / .2 : s < .95 ? -1 + (s - .6) / .175 : 1 - (s - .95) / .05);
          $('#field').value = E * 20; busy = true;
          if (sweep === 1) { auto = false; }
        }
        const ec = FILM[on].ec; let moving = false;
        for (let i = 0; i < N; i++) {
          if (E > ec * spread[i]) goal[i] = 1; if (E < -ec * spread[i]) goal[i] = 0;
          const d = goal[i] - v[i];
          if (d) { v[i] = Math.abs(d) < .01 || instant ? goal[i] : v[i] + d * (1 - Math.exp(-dt * 13)); busy = moving = true; }
        }
        for (const q of charge) {                  // electrons cross at a lower field than the flip
          if (E > ec * q.th * .8) q.to = 0; if (E < -ec * q.th * .8) q.to = 1;
          const d = q.to - q.y;
          if (d) { q.y = instant ? q.to : q.y + clamp(d, -dt / .38, dt / .38); busy = true; }
        }
        const P = FILM[on].pr * mean() + E * .55;
        dot(E, P);
        if (auto || drag || moving) { trail.push([E, P]); if (trail.length > 900) trail.shift(); live(trail); drag = false; }
        $('#run-loop').disabled = auto;
        return busy;
      },
      draw() {
        const gap = GAP * k, top = half * 2 + gap, m = mean(), qm = charge.reduce((s, q) => s + q.y, 0) / charge.length * 2 - 1;
        const pos = atoms.map(q => [q.p[0], mix(q.p[1], q.y1, v[q.col]) + (q.upper ? gap : 0), q.p[2]]);
        atoms.forEach((q, i) => ball(...pos[i], q.r, q.c, q.ao));
        for (const [i, j] of bonds) {
          const L = Math.hypot(pos[i][0] - pos[j][0], pos[i][1] - pos[j][1], pos[i][2] - pos[j][2]), r = .13 * clamp((2.7 - L) / .3, 0, 1);
          if (r > .01) rod(pos[i], pos[j], r, r, atoms[i].c, C.rest);
        }
        box(-X - .8, X + .8, -7, -1.6, -Z - .8, Z + .8, C.W); box(-X - .8, X + .8, top + 1.2, top + 6.6, -Z - .8, Z + .8, C.W);
        if (k > .05) {
          const y = half - .3;
          al.forEach(q => ball(q.p[0], y + q.p[1] * k, q.p[2], (q.metal ? .72 : .55) * k, q.metal ? C.Al : C.rest));
          box(-X, X, y + .3, y + gap - .3, -Z, Z, C.slabAl, .5 * k);
          if (k > .9) for (const q of charge) {
            const t = smooth(q.y); ball(q.x, mix(y + .35 + q.jit, y + gap - .35 - q.jit, t), q.z, .5, C.electron, 2);
          }
        }
        for (const y of k > .3 ? [half / 2, half * 1.5 + gap] : [half]) arrow(-X - 6, y, Z, m * 8.5, C.gold, 1.15);
        if (k > .9) {
          arrow(X + 5, half / 2, Z, -qm * 6, C.teal, .85); arrow(X + 5, half * 1.5 + gap, Z, -qm * 6, C.teal, .85);
          arrow(X + 5, half + gap / 2, Z, qm * 7.5, C.teal, .85);
        }
      },
      labels() {
        const gap = GAP * k, y = half * 2 + gap, L = [['Polarization', -X - 8, -11, Z], ['W', 0, -4.3, Z + .9, 'on'], ['W', 0, y + 3.9, Z + .9, 'on']];
        return k > .9 ? L.concat([['Internal field', X + 7, -11, Z], ['Al₂O₃', -X - 7, half + gap / 2, Z]]) : L;
      }
    };
  })();

  /* ═══ 2. SnSe: pulsed laser deposition with a still or sweeping mirror ═══ */
  const HALF_CM = 3.75, SWEEP = [0, 3.25, 6.5];
  function thickness(x, z, L) {                    // monolayers at (x, z) cm, 8 at the center
    const f = (x, z) => {
      if (!L) return (1 + (x * x + z * z) / 49) ** -3;
      let s = 0; for (let i = 0; i <= 24; i++) s += (1 + ((x - L * (i / 12 - 1)) ** 2 + z * z) / 49) ** -3;
      return s / 25;
    };
    return 8 * f(x, z) / f(0, 0);
  }
  const snse = (() => {
    const a = 11.501, b = 4.153, c = 4.445, R = 56, FLAT = .94, cm = R / HALF_CM, FLOOR = -92, TARGET = 49, REACH = TARGET * .8 / SWEEP[2];   // REACH: drawn spot travel per cm of sweep
    const MAX = 10, n1 = Math.ceil(R / b), n2 = Math.ceil(R / c);
    const ops = [(x, z) => [x, .25, z], (x, z) => [-x + .5, .75, z + .5], (x, z) => [-x, .75, -z], (x, z) => [x + .5, .25, -z + .5]];
    const atoms = [];
    for (let l = 0; l < MAX / 2; l++) for (let i = -n1; i < n1; i++) for (let k = -n2; k < n2; k++)
      for (const [x, z, r, col, ion] of [[.6186, .1032, 1.12, C.Sn, 1], [.3551, .4818, .96, C.Se, -1]]) for (const op of ops) {
        const q = op(x, z), h = mod1(q[0] - .25), p = [(q[1] + i) * b, -(h + l) * a - .8, (mod1(q[2]) + k) * c], d = Math.hypot(p[0], p[2]);
        if (d > R - 1.5 || p[2] > R * FLAT - 1.5) continue;
        atoms.push({ p, r, c: col, ion, layer: l * 2 + (h < .5 ? 0 : 1), rnd: rand(), fly: rand(), g: 0, x: d / cm, rim: d > R - 7 || p[2] > R * FLAT - 7 });
      }
    const rim = atoms.filter(q => q.rim), bonds = bondsOf(rim, 2.95), sparks = Array.from({ length: 60 }, () => ({ t: rand(), a: rand() * 6.28, s: rand() }));
    // One drawn flash stands for about 5 real pulses (275 pulses gave about 6 monolayers in the paper).
    const PER_ML = 9, PERIOD = .14, FLASH = .05, PLUME = .36;
    let mode = 2, N = 8, PULSES = N * PER_ML, END = PULSES * PERIOD, turn = 0;      // N: monolayers at the center
    let T = 0, time = 0, shot = -1, hitX = 0, hits = [], L = SWEEP[2], line, ghosts;
    const spot = () => L * REACH * Math.sin(time * 2.6);
    const profile = (L, s = 1) => { const o = []; for (let x = -HALF_CM; x <= 3.76; x += .25) o.push([x, thickness(x, 0, L) * N / 8 * s]); return o; };
    return {
      view: [-.12, 0], rad: 74, fov: .95, height: () => 98, base: FLOOR - 3,
      choice: ['No mirror sweep', 'Half sweep', 'Full sweep'],
      start() { this.set(2); },
      chart() {
        const g = plot($('#plot-snse'), { x: [-4, 4], y: [0, 12], xl: 'Position across the wafer (cm)', yl: 'Thickness (monolayers)', xt: [-3, 0, 3], yt: [2, 4, 6, 8, 10], left: true });
        g.line('target', [[-4, N], [4, N]]);
        if (mode) g.line('ghost', profile(0)); line = g.line('trace');
        const drop = (thickness(0, 0, L) - thickness(HALF_CM, 0, L)) * N / 8, known = mode && N === 8, ml = known ? Math.round(drop) : drop.toFixed(1), unit = n => n + (+n === 1 ? ' monolayer' : ' monolayers');
        $('#gradient').textContent = '~' + unit(ml) + (known ? ', measured' : ', estimated');
        $('#ml').textContent = unit(N) + ' (' + (N * a / 20).toFixed(1) + ' nm)'; $('#ml-range').setAttribute('aria-valuetext', unit(N));
        $('#pulses').textContent = '~' + PULSES * 5 + ', estimated';
        $('#deposit').textContent = 'Deposit ' + unit(N);
      },
      thick(n) {                                   // show the finished film at the chosen thickness
        N = n; PULSES = N * PER_ML; END = PULSES * PERIOD; T = 1; time = END; hits = [];
        for (const q of atoms) { q.t = thicknessAt(q.x); q.g = q.layer < Math.round(q.t) ? 1 : 0; q.from = null; }
        this.chart();
      },
      set(n) {
        mode = n; L = SWEEP[n]; this.chart();
        $('#snse-say').textContent = [
          'With a stationary mirror, the laser ablates a single spot. The plume flux peaks along the target normal, so the film is thickest at the center and thins toward the edge.',
          'A half sweep rasters the ablation spot over part of the target. The flux is broader, but the edge still receives less material than the center.',
          'A full sweep rasters the ablation spot across the target while the substrate rotates. The time-averaged flux is nearly uniform over the wafer.'][n];
        this.run();
      },
      run() { T = 0; time = 0; shot = -1; hits = []; atoms.forEach(q => { q.g = 0; q.from = null; }); if (reduced.matches) { T = 1; time = END; } },
      update(dt, instant) {
        if (time < END) {
          time = Math.min(END, time + dt); turn += dt * .31;
          const n = Math.min(PULSES - 1, Math.floor(time / PERIOD));
          if (n !== shot) { shot = n; hitX = spot(); hits.push([time, hitX]); if (hits.length > 3) hits.shift(); T = (n + 1) / PULSES; }   // each pulse launches one burst of material
        }
        let busy = time < END;
        for (const q of atoms) {
          if (q.g >= 1) continue;
          const t = q.t = thicknessAt(q.x);
          if (q.layer >= Math.round(t) || T * t < q.layer + q.rnd * .9) continue;
          if (!q.from) q.from = [hitX, FLOOR + 3, 0];
          q.g = instant ? 1 : Math.min(1, q.g + dt / (.5 + .4 * q.fly)); busy = true;
        }
        line(profile(L, T));
        $('#deposit').disabled = time < END;
        return busy;
      },
      draw() {
        const firing = time < END && shot >= 0 && !reduced.matches, age = time - shot * PERIOD, s = firing && age < FLASH ? hitX : spot();
        const ct = Math.cos(turn), st = Math.sin(turn);
        const at = p => [p[0] * ct + p[2] * st, p[1], p[2] * ct - p[0] * st];
        disc(0, 0, 0, R, 2.6, C.mica, FLAT, turn);
        for (const q of atoms) {
          if (q.g <= 0 || (q.g >= 1 && !q.rim && T * q.t > q.layer + 3)) continue;   // skip atoms buried under later layers
          const x = q.p[0] * ct + q.p[2] * st, z = q.p[2] * ct - q.p[0] * st;
          if (q.g >= 1) { ball(x, q.p[1], z, q.r, q.c); continue; }
          const e = 1 - (1 - q.g) ** 1.6;
          ball(mix(q.from[0], x, e), mix(q.from[1], q.p[1], e), mix(q.from[2], z, e), q.r, q.c);
        }
        for (const [i, j] of bonds) if (rim[i].g >= 1 && rim[j].g >= 1) rod(at(rim[i].p), at(rim[j].p), .16, .16, rim[i].c, rim[j].c);
        // target, mirror, beam and plume
        const M = [72, FLOOR + 34, 22];
        disc(0, FLOOR - 5, 0, TARGET, 5, C.target);
        const hit = [s, FLOOR, 0], src = [M[0] + 6, 22, M[2]], unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
        const u = unit(hit.map((v, i) => v - M[i])), w = unit(src.map((v, i) => v - M[i])), n = unit(u.map((v, i) => v + w[i]));
        const back = M.map((v, i) => v - n[i] * 1.6);
        rod(back, M, 7, 7, C.W); rod(M, M.map((v, i) => v + n[i] * .02), 7, 0, C.glass); rod(back, back.map((v, i) => v - n[i] * .02), 7, 0, C.W);
        rod(back, [M[0] + 1, FLOOR - 5, M[2]], 1.1, 1.1, C.W);
        if (firing) {
          if (age < FLASH) {                       // the laser is on only for the pulse
            rod(src, M, .7, .7, C.laser, C.laser, 2); rod(M, hit, .7, .5, C.laser, C.laser, 2);
            ball(hitX, FLOOR + .5, 0, 3.4, C.laser, 2);
          }
          for (const [t0, x] of hits) {            // each plume bursts outward and fades while the next ones start
            const u = (time - t0) / PLUME, grow = 1 - (1 - u) ** 2.2;
            if (u < 1) for (const q of sparks) {
              const h = (.25 + .75 * q.t) * grow, wide = h * 13 * q.s;
              ball(x + Math.cos(q.a) * wide, FLOOR + 1 + h * 42, Math.sin(q.a) * wide, (2.1 - 1.1 * q.t) * (1 - u) ** .8, C.plume, 2);
            }
          }
        }
      },
      labels: () => [['Wafer', -R - 9, 8, 0], ['Target', 0, FLOOR - 2.6, TARGET, 'on'], ['Mirror', 72, FLOOR - 13, 22]]
    };
    function thicknessAt(x) { const k = mode * 1000 + Math.round((x + 4) * 20); return (cache[k] || (cache[k] = thickness(x, 0, L))) * N / 8; }
  })();
  var cache = {};

  /* ═══ 3. ScFeO3 with and without the wüstite interlayer ═══ */
  const sfo = (() => {
    const X = 12.6, Z = 10.6, keep = p => Math.abs(p[0]) < X && Math.abs(p[2]) < Z;
    const plane = (d, y, r, c, ion, shift) => {    // one close-packed layer
      const o = [];
      for (let i = -12; i < 13; i++) for (let j = -12; j < 13; j++) {
        const p = [(i + (j & 1) / 2) * d + shift * d / 2, y, (j + shift / 3) * d * Math.sqrt(3) / 2];
        if (keep(p)) o.push({ p, r, c, ion, g: 1 });
      }
      return o;
    };
    const pt = [...plane(2.775, -6.8, 1.32, C.Pt, 0, 0), ...plane(2.775, -4.53, 1.32, C.Pt, 0, 1), ...plane(2.775, -2.26, 1.32, C.Pt, 0, 2)];
    const inter = [...plane(3.25, 0, .8, C.Fe, 1, 0), ...plane(3.25, 1.25, .45, C.rest, -1, 1), ...plane(3.25, 2.5, .8, C.Fe, 1, 2), ...plane(3.25, 3.75, .45, C.rest, -1, 0)];

    const hexagonal = (() => {
      const a = 5.85, c = 11.7, n = 7;
      const ops = [
        (x, y, z) => [x, y, z], (x, y, z) => [-y, x - y, z], (x, y, z) => [-x + y, -x, z],
        (x, y, z) => [-x, -y, z + .5], (x, y, z) => [y, -x + y, z + .5], (x, y, z) => [x - y, x, z + .5],
        (x, y, z) => [-y, -x, z + .5], (x, y, z) => [-x + y, y, z + .5], (x, y, z) => [x, x - y, z + .5],
        (x, y, z) => [y, x, z], (x, y, z) => [x - y, -y, z], (x, y, z) => [-x, -x + y, z]
      ];
      const t = 1 / 3, u = 2 / 3, out = [];
      for (const [s, r, col, ion] of [[[0, 0, .2728], 1, C.Sc, 1], [[t, u, .2325], 1, C.Sc, 1], [[.3177, 0, 0], .8, C.Fe, 1],
        [[.3074, 0, .1626], .45, C.rest, -1], [[.6427, 0, .3355], .45, C.rest, -1], [[0, 0, .4744], .45, C.rest, -1], [[t, u, .0169], .45, C.rest, -1]]) {
        const seen = [];
        for (const op of ops) {
          const f = op(...s).map(v => mod1(v + 1e-6) - 1e-6);
          if (seen.some(o => o.every((v, i) => Math.abs(v - f[i]) < 1e-3))) continue;
          seen.push(f);
          for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) for (let k = 0; k < 2; k++) {
            const A = f[0] + i, B = f[1] + j, p = [(A - B / 2) * a, (f[2] + k) * c, B * a * Math.sqrt(3) / 2];
            if (keep(p) && p[1] < 15.6) out.push({ p, r, c: col, ion });
          }
        }
      }
      return out;
    })();

    const bixbyite = (() => {                      // Ia-3, turned so that [111] points up
      const a = 9.629, out = [], seen = new Set();
      const rot = (x, y, z) => [[x, y, z], [-x + .5, -y, z + .5], [-x, y + .5, -z + .5], [x + .5, -y + .5, -z]];
      const e1 = [1, -1, 0].map(v => v / Math.SQRT2), e2 = [1, 1, 1].map(v => v / Math.sqrt(3)), e3 = [1, 1, -2].map(v => v / Math.sqrt(6));
      const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
      for (const [s, r, ion] of [[[0, 0, 0], .92, 1], [[.28429, 0, .25], .92, 1], [[.14269, .13196, -.09344], .45, -1]])
        for (const [x, y, z] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]].map(o => o.map(i => s[i]))) for (const q of rot(x, y, z)) for (const inv of [1, -1]) for (const I of [0, .5]) {
          const f = q.map(v => mod1(v * inv + I + 1e-6) - 1e-6);
          for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) for (let k = -3; k < 3; k++) {
            const w = [(f[0] + i) * a, (f[1] + j) * a, (f[2] + k) * a], p = [dot(w, e1), dot(w, e2), dot(w, e3)];
            if (!keep(p) || p[1] < -.3 || p[1] > 15.6) continue;
            const id = p.map(v => Math.round(v * 20)).join();
            if (seen.has(id)) continue;
            seen.add(id);
            out.push(ion === 1 ? { p, r, c: C.Sc, c2: C.Fe, ion } : { p, r, c: C.rest, ion });
          }
        }
      return out;
    })();
    const bonds = { h: bondsOf(hexagonal, 2.3), b: bondsOf(bixbyite, 2.4), i: bondsOf(inter, 2.4) };
    let on = 1;
    const film = () => on ? hexagonal : bixbyite;
    return {
      view: [-.1, .07], rad: 23, height: () => on ? 30 : 25, base: -8,
      choice: ['Without interlayer', 'With wüstite interlayer'],
      start() { this.set(1); },
      set(n) {
        on = n;
        $('#phase').textContent = on ? 'Hexagonal, P6₃cm' : 'Cubic bixbyite, Ia3̄';
        $('#polar').textContent = on ? 'Yes, along the growth direction' : 'No, the structure is centrosymmetric';
        $('#sites').textContent = on ? 'Ordered in alternating layers' : 'Disordered on shared sites';
        $('#sfo-say').textContent = on
          ? 'A wüstite bilayer acts as an epitaxial template and stabilizes the metastable hexagonal phase. Buckling of the scandium layers breaks inversion symmetry and gives a polarization along the growth direction.'
          : 'Deposited directly on platinum, ScFeO₃ crystallizes in its ground-state bixbyite phase. Scandium and iron are disordered over the same cation sites, shown as two-color atoms, and the phase is nonpolar.';
        this.run();
      },
      run() {
        inter.forEach(q => { q.g = 0; q.wait = q.p[1] / 3.75 * .5 + rand() * .3; });
        film().forEach(q => { q.g = 0; q.wait = (on ? 1.1 : .1) + q.p[1] / 15 * 2.4 + rand() * .3; });
      },
      update: (dt, instant) => { const a = on && landing(inter, dt, instant), b = landing(film(), dt, instant); return a || b; },
      draw() {
        pt.forEach(q => ball(...q.p, q.r, q.c));
        if (on) { drawLanded(inter, bonds.i, 0); drawLanded(hexagonal, bonds.h, 5.6); const done = hexagonal.reduce((s, q) => s + (q.g >= 1), 0) / hexagonal.length; arrow(X + 4, 13, 0, 11 * smooth(done * 2 - 1), C.gold, 1); }
        else drawLanded(bixbyite, bonds.b, .3);
      },
      labels: () => [['Pt', -X - 3, -4.5, Z], on ? ['Wüstite', -X - 4, 2, Z] : null, ['ScFeO₃', -X - 3.8, on ? 13 : 8, Z], on ? ['Polarization', X + 6, 4, 0] : null].filter(Boolean)
    };
  })();

  /* ═══ 4. Devices ═══ */
  // Multibit cell: three groups of domains switch one at a time, which gives four states
  const memory = (() => {
    let on = 1, k = 1, level = 2, flow = 2 / 3, dot, live, t = 0;
    const p = [-1, -1, 1], NAMES = ['00', '01', '10', '11'], W = 34, D = 15, H = 19, S = v => 1 / (1 + Math.exp(-v * 3.2));
    const vt = n => (on ? 3.2 : 1) * (1 - 2 * n / 3);     // threshold voltage of a state; the window scales with Ec
    const curve = s => { const o = []; for (let v = -6; v <= 6.01; v += .15) o.push([v, S(v - s)]); return o; };
    return {
      view: [-.45, .24], rad: 44, height: () => 42, base: -16,
      choice: ['HZO only', 'HZO with interlayer'], actions: () => NAMES, key: [['#E5178F', 'Electron'], ['#4BA8F0', 'Polarized up'], ['#2A1FD6', 'Polarized down']], pressed: () => level,
      say: () => on ? 'Partial polarization switching sets intermediate threshold voltages. The interlayer raises the coercive field and widens the memory window, which separates these partial states and stabilizes multibit storage in a single cell.'
        : 'Partial polarization switching sets intermediate threshold voltages. With the lower coercive field of HZO alone, the memory window is narrow and the partial states overlap.',
      facts: () => [['Memory window', on ? '3.2× wider (from 2 · Ec · t)' : 'Reference'], ['Four states', on ? 'Well separated, 2 bits per cell' : 'Overlapping'], ['Stored now', NAMES[level] + ', ' + ['no domains', '1/3 of domains', '2/3 of domains', 'all domains'][level] + ' switched']],
      set(n) {
        on = n;
        const g = plot($('#plot-dev'), { x: [-6, 6], y: [0, 1.25], xl: 'Gate voltage', yl: 'Drain current', left: true });
        for (let i = 0; i < 4; i++) g.line('state', curve(vt(i)));
        live = g.line('trace'); g.line('span', [[vt(3), 1.07], [vt(0), 1.07]]); g.text(0, 1.13, 'Memory window'); dot = g.dot();
        live(curve(vt(level)));
      },
      act(n) { level = n; live(curve(vt(level))); },
      update(dt, instant) {
        let busy = false;
        const step = (v, to, r) => { const d = to - v; if (Math.abs(d) < .005 || instant) return to; busy = true; return v + d * (1 - Math.exp(-dt * r)); };
        k = step(k, on, 5); flow = step(flow, level / 3, 4);
        for (let i = 0; i < 3; i++) p[i] = step(p[i], i < level ? -1 : 1, 6);
        t += dt; dot(vt(level), .5);
        return busy || (level > 0 && !instant && running8());
      },
      draw() {
        const g = 3 * k, half = (H - g) / 2, y1 = 2 + half, y2 = y1 + g, F = D - 2;
        box(-W, W, -16, -5, -D, D, C.si); box(-W, W, -5, 0, -D, D, C.si, .45);
        box(-W, -14, -5, .6, -D - .3, D + .3, C.teal); box(14, W, -5, .6, -D - .3, D + .3, C.teal);
        const N = 36;
        for (let i = 0; i < N; i++) {
          const q = mod1(i / N + t * .16); if ((i * 7) % N / N >= flow) continue;
          ball(mix(-14, 14, q), -1.4 + Math.sin(i * 7) * .6, ((i * 11) % N / (N - 1) - .5) * 2 * D * 1.02, .8, C.electron, 2);
        }
        box(-14, 14, .6, 2, -D, D, C.rest);
        for (let i = 0; i < 3; i++) {               // one third of the domains each
          const x0 = -14 + i * 28 / 3, x1 = x0 + 28 / 3, x = (x0 + x1) / 2, c = C.up.map((v, n) => mix(C.down[n], v, p[i] * .5 + .5));
          box(x0, x1, 2, y1, -D, F, c); box(x0, x1, y2, 2 + H, -D, F, c);
          if (k > .5) { arrow(x, 2 + half / 2, D, p[i] * half * .8, C.gold, .8); arrow(x, y2 + half / 2, D, p[i] * half * .8, C.gold, .8); }
          else arrow(x, 2 + H / 2, D, p[i] * 13, C.gold, .9);
          if (k > .9) for (let e = 0; e < 7; e++) ball(x0 + (e + .6) * 28 / 21, mix(y2 - .5 + (e % 3) * .2, y1 + .5 - (e % 3) * .2, p[i] * .5 + .5), F + .3, .42, C.electron, 2);
        }
        if (g > .1) box(-14, 14, y1, y2, -D, F, C.slabAl);
        box(-14, 14, 2 + H, 8 + H, -D, F, C.W);
      },
      labels: () => [['Gate', 0, 5 + H, D - 1.6, 'on'], ['Source', -24, -2.2, D + .5, 'on'], ['Drain', 24, -2.2, D + .5, 'on'], ['HZO', -14, 2 + H / 4, -2, 'on']]
    };
  })();

  const solar = (() => {
    const X = 20, D = 13, H = 20, R = 34;
    let on = 1, up = 1, p = 1, t = 0, line, amp = 1, light = 1, li = 1;   // li: light level, eased
    const rays = Array.from({ length: 16 }, (_, i) => ({ o: i / 16, x: (rand() * 2 - 1) * X * .85, z: D * (rand() * .9 + .1), y: 4 + rand() * (H - 8), a: rand() * 6.28 }));
    return {
      view: [-.36, .16], rad: 42, height: () => 36, base: -5,
      choice: ['Cubic ScFeO₃', 'Polar ScFeO₃'], key: [['#FFC400', 'Photon'], ['#E5178F', 'Electron'], ['#0EA5A0', 'Hole']],
      actions: () => [light ? 'Turn light off' : 'Turn light on', 'Reverse polarization'],
      say: () => !light ? 'In the dark there are no photogenerated carriers, so the short-circuit current is zero' + (on ? ' even though the film stays polarized.' : '.')
        : on ? 'Photons above the band gap generate electron–hole pairs. In polar P6₃cm ScFeO₃, the bulk photovoltaic effect and the depolarization field can separate them without a p–n junction. Reversing the polarization reverses the photocurrent.'
        : 'Bixbyite ScFeO₃ is centrosymmetric, so symmetry forbids a bulk photovoltaic effect. Photogenerated electron–hole pairs recombine, with no net short-circuit current.',
      facts: () => [['Phase', on ? 'P6₃cm, polar' : 'Ia3̄, centrosymmetric'], ['Short-circuit photocurrent', !light ? 'Zero in the dark' : on ? (up > 0 ? 'Negative' : 'Positive') : 'Zero by symmetry']],
      set(n) { on = n; const g = plot($('#plot-dev'), { x: [-1, 1], y: [-1, 1], xl: 'Voltage', yl: 'Current density' });
        g.line('ghost', [[-1, -.4], [1, .4]]); g.text(.84, .2, 'Dark'); line = g.line('trace'); this.move = true; },
      act(n) { if (n) up = -up; else light = 1 - light; },
      update(dt, instant) {
        const goal = up, d = goal - p, da = on - amp;
        p = Math.abs(d) < .005 || instant ? goal : p + d * (1 - Math.exp(-dt * 5));
        amp = Math.abs(da) < .005 || instant ? on : amp + da * (1 - Math.exp(-dt * 5));
        li = Math.abs(light - li) < .005 || instant ? light : li + (light - li) * (1 - Math.exp(-dt * 7));
        t += dt; const s = -.4 * p * amp * li, m = .4 + .3 * li, at = y => [(y - s) / m, y];     // light adds photoconductivity and, if polar, an offset
        line([m + s > 1 ? at(1) : [1, m + s], s - m < -1 ? at(-1) : [-1, s - m]]);
        return p !== goal || amp !== on || li !== light || (light > 0 && !instant);
      },
      draw() {
        const film = C.Fe.map((v, i) => mix(mix(v, C.Sc[i], .5), [.55, .72, .92][i], amp)), lit = li > .05;
        box(-X, X, -5, 0, -D, D, C.Pt);
        if (amp > .5) box(-X, X, 0, 1, -D, D, C.Fe);
        box(-X, X, H, H + 2, -D, D, C.glass, .75); box(-X, X, 1, H, -D, D, film, .34);
        for (const x of [-12, 0, 12]) arrow(x, H / 2 + .5, -2, p * amp * 12, C.gold, 1.05);
        const wire = C.W, glow = li * Math.abs(p * amp);
        rod([X, H + 1, 0], [R, H + 1, 0], .5, .5, wire); rod([R, H + 1, 0], [R, -2.5, 0], .5, .5, wire); rod([R, -2.5, 0], [X, -2.5, 0], .5, .5, wire);
        ball(R, H / 2, 0, 3.4, [mix(.75, 1, glow), mix(.78, .78, glow), mix(.82, .1, glow)], glow > .3 ? 2 : 1);
        if (!lit) return;
        for (const q of rays) {
          const s = mod1(q.o + t * .22), fall = Math.min(1, s / .4), top = H + 24;
          if (s < .4) { const y = mix(top, q.y, fall), dx = (y - q.y) * .35; rod([q.x - dx, y, q.z], [q.x - dx - 1.5, y + 4.3, q.z], .3 * li, .3 * li, C.photon, C.photon, 2); continue; }
          const g = (s - .4) / .6, fade = Math.min(1, (1 - g) * 5) * 1.05 * li;
          if (amp > .5) {   // the depolarization field points against P, so electrons drift along P and holes against it
            ball(q.x - .8, clamp(q.y + g * p * 20, 1.6, H - .6), q.z, fade, C.electron, 2); ball(q.x + .8, clamp(q.y - g * p * 20, 1.6, H - .6), q.z, fade, C.hole, 2); }
          else { const w = Math.sin(g * Math.PI) * 2.6; ball(q.x + Math.cos(q.a) * w, q.y + Math.sin(q.a) * w, q.z, fade * (g < .97), C.electron, 2); ball(q.x - Math.cos(q.a) * w, q.y - Math.sin(q.a) * w, q.z, fade * (g < .97), C.hole, 2); }
        }
        if (glow > .3) for (let i = 0; i < 9; i++) {
          const L = [R - X, H + 3.5, R - X], tot = L[0] * 2 + L[1]; let s = mod1(i / 9 - t * .13 * Math.sign(p)) * tot;
          const q = s < L[0] ? [R - (L[0] - s), -2.5] : s < L[0] + L[1] ? [R, -2.5 + s - L[0]] : [R - (s - L[0] - L[1]), H + 1];
          ball(q[0], q[1], 0, .95, C.electron, 2);
        }
      },
      labels: () => [['Transparent electrode', -X + 9, H + 6, D], ['ScFeO₃', -X - 8, H / 2, D], ['Pt', -X - 6, -2.5, D]]
    };
  })();

  const array = (() => {
    const NX = 15, NZ = 15, P = 5, RW = NX * P / 2 + 3, dev = [];
    for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) {
      const x = (i + .5) / NX * 7.5 - 3.75, z = (k + .5) / NZ * 7.5 - 3.75;
      const q = Math.hypot(x, z);
      if (q > 3.75 - .22 || z > 3.4) continue;
                      // the substrate rotates, so thickness follows the radius
      dev.push({ x: (i - (NX - 1) / 2) * P, z: (k - (NZ - 1) / 2) * P, t: [thickness(q, 0, 0), thickness(q, 0, SWEEP[2])], h: 0, r: q });
    }
    const good = n => dev.filter(d => d.t[n] > 7).length;
    let on = 1, wave = 9;
    return {
      view: [-.5, .72], rad: 45, height: () => 9,
      choice: ['No mirror sweep', 'Mirror sweep'], actions: () => ['Test the wafer'], key: [['#1FA463', 'On target'], ['#AEB6C2', 'Off target']],
      say: () => on ? 'A uniform film gives every device nearly the same band gap and resistance, which is needed for wafer-scale SnSe transistors and photodetectors.'
        : 'The band gap and resistance of few-layer SnSe depend on thickness. When the film thins toward the edge, only devices near the center meet the target.',
      facts: () => [['On target (within 1 monolayer)', good(on) + ' of ' + dev.length + ' devices'], ['Wafer', '7.5 cm across']],
      set(n) {
        on = n; wave = 0; const g = plot($('#plot-dev'), { x: [2, 9], y: [0, 100], xl: 'Film thickness under the device (monolayers)', yl: 'Devices', xt: [3, 4, 5, 6, 7, 8], yt: [50, 100], left: true });
        for (let b = 2; b < 9; b += .5) { const c = dev.filter(d => Math.min(d.t[on], 7.99) >= b && Math.min(d.t[on], 7.99) < b + .5).length; g.bar(b >= 7 ? 'bar good' : 'bar')(b, b + .5, c); }
      },
      act() { wave = 0; },
      update(dt, instant) {
        wave = instant ? 9 : Math.min(9, wave + dt * 3.2); let busy = wave < 9;
        for (const d of dev) { const e = d.t[on] - d.h; if (Math.abs(e) > .01) { d.h = instant ? d.t[on] : d.h + e * (1 - Math.exp(-dt * 5)); busy = true; } }
        return busy;
      },
      draw() {
        disc(0, -2.5, 0, RW, 2.5, C.mica, .92);
        for (const d of dev) {
          const y = d.h * 1.1, deep = clamp((d.h - 2.5) / 5.5, 0, 1), lit = wave > d.r, c = lit ? (d.t[on] > 7 ? C.pass : C.off) : C.rest;
          box(d.x - 2.45, d.x + 2.45, 0, y, d.z - 2.45, d.z + 2.45, [mix(.80, .17, deep), mix(.86, .25, deep), mix(1, .88, deep)]);
          box(d.x - 1.9, d.x - .7, y, y + .9, d.z - 1.5, d.z + 1.5, C.W); box(d.x + .7, d.x + 1.9, y, y + .9, d.z - 1.5, d.z + 1.5, C.W);
          ball(d.x, y + .7, d.z, .95, c, lit && d.t[on] > 7 ? 2 : 1);
        }
      },
      labels: () => []
    };
  })();

  const devices = (() => {
    const all = [memory, solar, array]; let n = 0, on = 1;
    const cur = () => all[n];
    function text() {
      $('#dev-say').textContent = cur().say();
      const dl = $('#dev-facts'); dl.textContent = '';
      const a = cur().actions(), on = cur().pressed;
      $$('#dev-actions button').forEach((b, k) => { b.hidden = !a[k]; b.textContent = a[k] || ''; });
      $$('#dev-actions button').forEach((b, k) => { if (on) b.setAttribute('aria-pressed', on() === k); else b.removeAttribute('aria-pressed'); });
      for (const [a, b] of cur().facts()) { const w = document.createElement('div'), t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; w.append(t, d); dl.append(w); }
    }
    return {
      get view() { return cur().view; }, get rad() { return cur().rad; }, fov: .42, get base() { return cur().base; }, get choice() { return cur().choice; },
      height: () => cur().height(), start() { this.pick(n); },
      pick(i) {
        n = i; on = 1;
        $('#dev-key').replaceChildren(...cur().key.map(([c, name]) => { const l = document.createElement('li'), k = document.createElement('i'); k.style.setProperty('--k', c); l.append(k, name); return l; }));
        $('#dev-note').textContent = n === 2 ? 'Device counts are estimated from the deposition model.' : 'The curves show the expected trend, not measured device data.';
        cur().set(1); text();
      },
      set(v) { on = v; cur().set(v); text(); }, act(k) { cur().act(k); text(); },
      update: (dt, i) => cur().update(dt, i), draw: () => cur().draw(), labels: () => cur().labels()
    };
  })();

  /* ═══ View, loop and drawing ═══ */
  const scenes = { hzo, snse, sfo, devices };
  let id = 'hzo', S = null, active = 0;            // active: seconds of device animation left
  const view = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, lx: 0, ly: 0, tlx: 0, tly: 0, cy: 0, rad: 30, h: 20 };
  let running = false, visible = false, ready = false, last = 0, dprCap = 2, slow = 0;
  function running8() { return active > 0; }

  // Everything that moves calls wake(). When nothing moves, no frames are drawn.
  function wake() {
    if (running || !ready || !visible || document.hidden) return;
    running = true; last = 0; requestAnimationFrame(frame);
  }
  function aim(snap) {
    const h = S.height(), base = S.base || 0;
    view.goal = { cy: base + h / 2, h, rad: S.rad };
    if (snap) { view.yaw = view.tYaw = S.view[0]; view.pitch = view.tPitch = S.view[1]; Object.assign(view, view.goal); }
  }
  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    buf.a = buf.r = buf.b = buf.d = 0; S.draw();

    const yaw = view.yaw + view.lx, pitch = clamp(view.pitch + view.ly, -.4, 1.45), fov = S.fov || .42, tan = Math.tan(fov / 2), aspect = w / h;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const tall = view.h / 2 * cp + view.rad * .7 * Math.abs(sp) + view.rad * .16;
    const dist = Math.max(view.rad / aspect, tall) * 1.05 / tan + view.rad * .45;
    const V = [cy, -sy * sp, sy * cp, 0, 0, cp, sp, 0, -sy, -cy * sp, cy * cp, 0, 0, -view.cy * cp, -view.cy * sp - dist, 1];
    const f = 1 / tan, reach = view.rad * 1.6 + view.h + 20, n = Math.max(1, dist - reach), z = dist + reach;
    const Pm = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0];
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const pass = (k, len, data) => {
      if (!len) return;
      const g = progs[k];
      gl.useProgram(g.p); gl.bindVertexArray(g.vao);
      gl.uniformMatrix4fv(g.uV, false, V); gl.uniformMatrix4fv(g.uP, false, Pm); gl.uniform2f(g.uFog, dist - view.rad * .2, dist + view.rad * 1.5);
      gl.bindBuffer(gl.ARRAY_BUFFER, g.data); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, len), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(g.mode, 0, g.verts, len / g.stride);
    };
    // Solid boxes first, then atoms, then see-through boxes on top
    const solid = [], clear = [];
    for (let i = 0; i < buf.b; i += 10) (buf.boxes[i + 9] < 1 ? clear : solid).push(...buf.boxes.subarray(i, i + 10));
    gl.disable(gl.BLEND); gl.depthMask(true);
    pass('boxes', solid.length, new Float32Array(solid)); pass('discs', buf.d, buf.discs); pass('rods', buf.r, buf.rods);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); pass('atoms', buf.a, buf.atoms); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.enable(gl.BLEND); gl.depthMask(false); gl.enable(gl.CULL_FACE); pass('boxes', clear.length, new Float32Array(clear)); gl.disable(gl.CULL_FACE);
    gl.depthMask(true);

    const L = S.labels();
    while (labelBox.children.length < L.length) labelBox.appendChild(document.createElement('span'));
    [...labelBox.children].forEach((e, i) => {
      e.hidden = !L[i]; if (!L[i]) return;
      const [text, x, y0, zz, cls] = L[i], y = y0 - view.cy, a = x * sy + zz * cy;
      const vx = x * cy - zz * sy, vy = y * cp - a * sp, vz = dist - (a * cp + y * sp);
      if (e.textContent !== text) e.textContent = text;
      e.className = cls || '';
      const px = clamp((vx * f / aspect / vz * .5 + .5) * w, e.offsetWidth / 2 + 2, w - e.offsetWidth / 2 - 2);
      e.style.transform = `translate(-50%,-50%) translate(${px.toFixed(1)}px,${((.5 - vy * f / vz * .5) * h).toFixed(1)}px)`;
    });
  }
  function frame(now) {
    if (!visible || document.hidden || gl.isContextLost()) { running = false; return; }
    const raw = last ? (now - last) / 1000 : .016, dt = Math.min(raw, .05), still = reduced.matches; last = now;
    if (raw > .03) { if (++slow > 24 && dprCap > 1) { dprCap = Math.max(1, dprCap - .5); slow = 0; } } else slow = Math.max(0, slow - 1);   // struggling GPU: fewer pixels
    active = Math.max(0, active - dt);
    let busy = S.update(dt, still);
    aim();
    const go = (k, to, r) => { const d = to - view[k]; if (Math.abs(d) < 6e-4 || still) view[k] = to; else { view[k] += d * (1 - Math.exp(-dt * r)); busy = true; } };
    go('yaw', view.tYaw, 14); go('pitch', view.tPitch, 14); go('lx', view.tlx, 5); go('ly', view.tly, 5);
    go('cy', view.goal.cy, 5); go('h', view.goal.h, 5); go('rad', view.goal.rad, 5);
    draw();
    if (busy) requestAnimationFrame(frame); else running = false;
  }

  /* ═══ Controls ═══ */
  const seg = $('#choice');
  function choices(sel) {
    seg.textContent = '';
    S.choice.forEach((name, i) => {
      const l = document.createElement('label'), r = document.createElement('input'), s = document.createElement('span');
      r.type = 'radio'; r.name = 'model-choice'; r.checked = i === sel; s.textContent = name; l.append(r, s); seg.append(l);
      r.addEventListener('change', () => { active = 9; S.set(i); if (S === hzo) $('#field').value = 0; wake(); });
    });
  }
  const tabs = $$('[role=tab]');
  function select(next) {
    id = next; S = scenes[id]; active = 9;
    tabs.forEach(t => { const on = t.dataset.model === id; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
    $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== id; });
    $('[role=tabpanel]').setAttribute('aria-labelledby', 'tab-' + id);
    canvas.setAttribute('aria-label', tabs.find(t => t.dataset.model === id).dataset.alt);
    S.start(); choices(S.choice.length - 1); aim(true); wake();
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { if (t.dataset.model !== id) select(t.dataset.model); });
    t.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
      const n = tabs[(i + d + tabs.length) % tabs.length]; e.preventDefault(); n.focus(); n.click();
    });
  });
  $('#field').addEventListener('input', e => { hzo.field(e.target.value / 20); wake(); });
  $('#run-loop').addEventListener('click', () => { hzo.run(); wake(); });
  $('#ml-range').addEventListener('input', e => { snse.thick(+e.target.value); wake(); });
  $('#deposit').addEventListener('click', () => { snse.run(); wake(); });
  $('#regrow').addEventListener('click', () => { sfo.run(); wake(); });
  $$('input[name=device]').forEach((r, i) => r.addEventListener('change', () => { active = 9; devices.pick(i); choices(1); aim(true); wake(); }));
  $$('#dev-actions button').forEach((b, i) => b.addEventListener('click', () => { active = 9; devices.act(i); wake(); }));

  let drag = null;
  canvas.addEventListener('pointerdown', e => { if (e.button || drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (drag && e.pointerId === drag.id) {
      canvas.classList.add('dragging');
      view.tYaw += (e.clientX - drag.x) * .008;
      if (e.pointerType !== 'touch') view.tPitch = clamp(view.tPitch + (e.clientY - drag.y) * .006, -.35, 1.4);
      drag.x = e.clientX; drag.y = e.clientY; wake();
    } else if (e.pointerType === 'mouse' && !reduced.matches) {
      const r = canvas.getBoundingClientRect(); view.tlx = ((e.clientX - r.left) / r.width - .5) * .16; view.tly = ((e.clientY - r.top) / r.height - .5) * .08; wake();
    }
  });
  const end = e => { if (drag && e.pointerId === drag.id) { drag = null; canvas.classList.remove('dragging'); } };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { view.tlx = view.tly = 0; wake(); });
  canvas.addEventListener('keydown', e => {
    const k = { ArrowLeft: [-.2, 0], ArrowRight: [.2, 0], ArrowUp: [0, .15], ArrowDown: [0, -.15] }[e.key]; if (!k) return;
    view.tYaw += k[0]; view.tPitch = clamp(view.tPitch + k[1], -.35, 1.4); e.preventDefault(); wake();
  });

  /* ═══ Start only when the section comes near the screen ═══ */
  root.hidden = false;
  document.querySelectorAll('[data-open-model]').forEach(b => {
    b.hidden = false;
    b.addEventListener('click', () => {
      boot(); if (ready) select(b.dataset.openModel);
      root.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' });
      $('#tab-' + b.dataset.openModel).focus({ preventScroll: true });
    });
  });
  function fail() { root.hidden = true; document.querySelectorAll('[data-open-model]').forEach(b => { b.hidden = true; }); }
  function boot() {
    if (ready) return;
    if (!setupGL()) { fail(); return; }
    ready = true;
  }
  let shown = false;
  new IntersectionObserver(es => {
    visible = es[es.length - 1].isIntersecting;
    if (!visible) return;
    boot();
    if (ready && !shown) { shown = true; if (!S) select('hzo'); }
    wake();
  }, { threshold: .15 }).observe(canvas);
  new ResizeObserver(wake).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { if (setupGL()) wake(); });
})();
