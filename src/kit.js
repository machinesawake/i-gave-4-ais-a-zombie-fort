// Assets, materials and instanced drawing. Models: Kenney (www.kenney.nl), CC0. Fort pieces are drawn in code.
import * as T from "three";
import { N } from "./sim.js";

const raw = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
const hex = c => new T.Color(c);
// A painted canvas as a texture that keeps its own copy of the pixels. A canvas can live on the graphics card, and if the
// browser's graphics reset mid-game its picture is gone, so everything painted from it would come back black.
export function painted(c) { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, t = new T.DataTexture(new Uint8Array(d.buffer), c.width, c.height); t.flipY = true; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

// ---- one light map for the whole world: any number of lamps for the price of one texture read ----
export const U = {
  uLM: { value: null }, uLK: { value: 1 }, uFl: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 1, 0)) }, uFc: { value: Array.from({ length: 6 }, () => new T.Color(1, .7, .4)) },
  uBg: { value: hex("#0B2124") }, uFade: { value: new T.Vector2(30, 47) }, uMid: { value: new T.Vector2(N / 2, N / 2) }, uVD: { value: new T.Vector3(0, 1, 0) }, uRim: { value: hex("#9FD8DC") },
};
const LMN = 228;
export class LightMap {
  constructor() { this.data = new Uint8Array(LMN * LMN * 4); this.tex = new T.DataTexture(this.data, LMN, LMN); this.tex.magFilter = this.tex.minFilter = T.LinearFilter; U.uLM.value = this.tex; }
  // lamps: [x, z, radius, power, [r,g,b]]; walls (solid(tx,ty)) throw soft shadows
  bake(lamps, solid) {
    const F = new Float32Array(LMN * LMN * 3), k = N / LMN;
    for (const [lx, lz, r, p, c] of lamps) {
      const x0 = Math.max(0, ((lx - r) / k) | 0), x1 = Math.min(LMN - 1, ((lx + r) / k) | 0), z0 = Math.max(0, ((lz - r) / k) | 0), z1 = Math.min(LMN - 1, ((lz + r) / k) | 0);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const wx = (x + .5) * k, wz = (z + .5) * k, d = Math.hypot(wx - lx, wz - lz); if (d >= r) continue; let f = 1 - d / r; f = f * f * (3 - 2 * f) * p;
        const n = Math.ceil(d * 2); let sh = 1; for (let i = 1; i < n; i++) { const a = i / n, X = (lx + (wx - lx) * a) | 0, Z = (lz + (wz - lz) * a) | 0; if ((X !== (lx | 0) || Z !== (lz | 0)) && (X !== (wx | 0) || Z !== (wz | 0)) && solid(X, Z)) { sh = .5; break; } }
        const i = (z * LMN + x) * 3; f *= sh; F[i] += c[0] * f; F[i + 1] += c[1] * f; F[i + 2] += c[2] * f;
      }
    }
    for (let i = 0; i < LMN * LMN; i++) { for (let q = 0; q < 3; q++) this.data[i * 4 + q] = Math.min(255, 255 * (1 - Math.exp(-F[i * 3 + q] * .8))); this.data[i * 4 + 3] = 255; }
    this.tex.needsUpdate = true;
  }
}
const VDEC = "varying vec3 vWP; varying vec3 vWN;\n";
const VEND = `#include <project_vertex>
 { vec4 w_ = vec4(transformed, 1.0); vec3 n_ = objectNormal;
 #ifdef USE_INSTANCING
  w_ = instanceMatrix * w_; n_ = mat3(instanceMatrix) * n_;
 #endif
  vWP = (modelMatrix * w_).xyz; vWN = mat3(modelMatrix) * n_; }`;
const FDEC = `varying vec3 vWP; varying vec3 vWN; uniform sampler2D uLM; uniform float uLK; uniform vec4 uFl[6]; uniform vec3 uFc[6]; uniform vec3 uBg; uniform vec2 uFade; uniform vec2 uMid; uniform vec3 uVD; uniform vec3 uRim;\n`;
const FEND = `{ vec2 lu = vWP.xz / ${N.toFixed(1)}; vec3 wn = normalize(vWN); vec3 lm = vec3(0.0); float e_ = 1.0 / 114.0;
  if (lu.x > 0.0 && lu.y > 0.0 && lu.x < 1.0 && lu.y < 1.0) { vec2 pu = clamp(lu + wn.xz * 0.012, 0.0, 1.0); lm = texture2D(uLM, pu).rgb;
    vec2 g_ = vec2(texture2D(uLM, pu + vec2(e_, 0.0)).r - texture2D(uLM, pu - vec2(e_, 0.0)).r, texture2D(uLM, pu + vec2(0.0, e_)).r - texture2D(uLM, pu - vec2(0.0, e_)).r);
    lm *= clamp(0.5 + 0.6 * dot(wn, normalize(vec3(g_.x * 5.0, 0.8, g_.y * 5.0))), 0.12, 1.2); }
  vec3 add = lm * uLK * 2.3;
  for (int i = 0; i < 6; i++) { vec2 d_ = vWP.xz - uFl[i].xy; float f_ = max(0.0, 1.0 - length(d_) / uFl[i].z); add += uFc[i] * f_ * f_ * uFl[i].w; }
  float rim_ = pow(1.0 - clamp(dot(wn, uVD), 0.0, 1.0), 2.5); add += uRim * max(0.0, rim_ - 0.16) * (0.35 + 0.65 * max(0.0, wn.y));
  outgoingLight += diffuseColor.rgb * add;
  outgoingLight = mix(outgoingLight, uBg, smoothstep(uFade.x, uFade.y, length(vWP.xz - uMid))); }
 #include <opaque_fragment>`;
export function lit(mat, ext) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + VDEC).replace("#include <project_vertex>", VEND);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + FDEC).replace("#include <opaque_fragment>", FEND); if (ext) ext(sh);
  };
  mat.customProgramCacheKey = () => "lit" + (ext ? ext.key : ""); return mat;
}

// ---- code-drawn pieces: lists of boxes/cylinders merged into one vertex-coloured geometry ----
const shapes = { cyl: () => new T.CylinderGeometry(.5, .5, 1, 14), cone: () => new T.ConeGeometry(.5, 1, 10), tor: () => new T.TorusGeometry(.5, .045, 5, 16), ball: () => new T.IcosahedronGeometry(.5, 2) };
// a box with soft edges, at its real size
function softBox(w, h, d) {
  const r = Math.min(.05, Math.min(w, h, d) * .32), g = new T.BoxGeometry(1, 1, 1, 3, 3, 3).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, S = [w, h, d], c = [0, 0, 0], v = new T.Vector3();
  for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)], f = [n.getX(i), n.getY(i), n.getZ(i)]; v.set(0, 0, 0); for (let k = 0; k < 3; k++) { const s = Math.sign(q[k]), out = Math.abs(q[k]) > .4; c[k] = s * (S[k] / 2 - r); if (out) v.setComponent(k, f[k] ? s : s * .55); } v.normalize(); p.setXYZ(i, c[0] + v.x * r, c[1] + v.y * r, c[2] + v.z * r); n.setXYZ(i, v.x, v.y, v.z); } return g;
}
export function build(parts) {
  const P = [], Q = [], C = [], E = []; const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
  for (const [kind, [w, h, d], [x, y, z], col, rot = [0, 0, 0], glow = 0] of parts) {
    const soft = kind === "box"; let g = soft ? softBox(w, h, d) : shapes[kind](); if (g.index) g = g.toNonIndexed(); m.compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(...rot)), soft ? new T.Vector3(1, 1, 1) : new T.Vector3(w, h, d)); g.applyMatrix4(m); if (kind !== "box") { /* keep smooth normals */ }
    const p = g.attributes.position.array, n = g.attributes.normal.array, c = hex(col); for (let i = 0; i < p.length; i += 3) { P.push(p[i], p[i + 1], p[i + 2]); Q.push(n[i], n[i + 1], n[i + 2]); C.push(c.r, c.g, c.b); E.push(glow); }
  }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(Q, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); g.setAttribute("aE", new T.Float32BufferAttribute(E, 1)); return g;
}
const glowExt = sh => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aE; varying float vE;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvE = aE;"); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vE;").replace("vec3 add = lm", "outgoingLight += diffuseColor.rgb * vE; vec3 add = lm"); }; glowExt.key = "glow";
export const pieceMat = lit(new T.MeshLambertMaterial({ vertexColors: true }), glowExt);

// a refillable InstancedMesh
export class Inst {
  constructor(geo, mat, max, { shadow = true, tint = false } = {}) { this.m = new T.InstancedMesh(geo, mat, max); this.m.frustumCulled = false; this.m.castShadow = shadow; this.m.receiveShadow = shadow; this.max = max; this.n = 0; this.tint = tint; if (tint) this.m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); this.m.count = 0; }
  begin() { this.n = 0; } put(mx, c) { if (this.n >= this.max) return; this.m.setMatrixAt(this.n, mx); if (this.tint && c) this.m.setColorAt(this.n, c); this.n++; }
  end() { this.m.count = this.n; this.m.visible = this.n > 0; this.m.instanceMatrix.needsUpdate = true; if (this.tint) this.m.instanceColor.needsUpdate = true; }
}

// ---- Kenney models ----
export class Kit {
  async load(url, onp) {
    const r = await fetch(url), total = 1290000, rd = r.body.getReader(), ch = []; let got = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); got += value.length; onp && onp(Math.min(1, got / total)); }
    const A = JSON.parse(await new Blob(ch).text()); this.A = A; this.tex = {};
    await Promise.all(Object.entries(A.tex).map(async ([k, b]) => { const im = await createImageBitmap(new Blob([raw(b)], { type: "image/png" })); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; c.getContext("2d").drawImage(im, 0, 0); const t = painted(c); t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; this.tex[k] = t; }));
    this.mats = {}; for (const k in this.tex) this.mats[k] = lit(new T.MeshLambertMaterial({ map: this.tex[k] }));
    // bone matrices, one row per frame: 6 bones x 3 texels
    const f = new Float32Array(raw(A.anim)), rows = f.length / 72; this.anim = new T.DataTexture(f, 18, rows, T.RGBAFormat, T.FloatType); this.anim.needsUpdate = true; this.rows = rows; this.clips = A.clips; this.geos = {};
    return this;
  }
  geo(g) { const b = new T.BufferGeometry(), p = new Int16Array(raw(g.p)), v = p.length / 3, P = new Float32Array(v * 3); for (let i = 0; i < v * 3; i++) P[i] = p[i] / 32767 * g.s; b.setAttribute("position", new T.BufferAttribute(P, 3)); b.setAttribute("normal", new T.BufferAttribute(new Int8Array(raw(g.n)), 3, true)); b.setAttribute("uv", new T.BufferAttribute(new Uint16Array(raw(g.u)), 2, true)); b.setIndex(new T.BufferAttribute(new Uint16Array(raw(g.i)), 1)); if (g.b) b.setAttribute("aB", new T.BufferAttribute(new Float32Array(new Uint8Array(raw(g.b))), 1)); return b; }
  model(id) { return this.geos[id] ||= this.geo(this.A.st[id]); }
  mat(id) { return this.mats[id[0]]; }
  frame(clip, t, once) { const [a, n] = this.clips[clip], f = Math.floor(t * 24); return a + (once ? Math.min(n - 1, f) : ((f % n) + n) % n); }
}
const SKIN = rows => `attribute float aB; attribute vec4 iA; uniform sampler2D uAn; varying vec4 vTi;
 mat4 bone_() { float y = (iA.x + 0.5) / ${rows.toFixed(1)}; float b = aB * 3.0; vec4 a = texture2D(uAn, vec2((b + 0.5) / 18.0, y)), c = texture2D(uAn, vec2((b + 1.5) / 18.0, y)), d = texture2D(uAn, vec2((b + 2.5) / 18.0, y)); return transpose(mat4(a, c, d, vec4(0.0, 0.0, 0.0, 1.0))); }\n`;
// a crowd of one character model. iA = [frame row, tint r, g, b packed as 0..1, tint amount]
export class Crowd {
  constructor(kit, name, max) {
    const geo = kit.geo(kit.A.ch[name]); this.ia = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.ib = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); geo.setAttribute("iA", this.ia); geo.setAttribute("iB", this.ib);
    const ext = sh => { sh.uniforms.uAn = { value: kit.anim }; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 iB; " + SKIN(kit.rows)).replace("#include <beginnormal_vertex>", "mat4 B_ = bone_(); vTi = iB; vec3 objectNormal = mat3(B_) * vec3(normal);").replace("#include <begin_vertex>", "vec3 transformed = (B_ * vec4(position, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vTi;").replace("#include <map_fragment>", "#include <map_fragment>\n float lu_ = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); if (vTi.a < 0.0) diffuseColor.rgb = vMapUv.y > 0.5 && vMapUv.y < 0.75 && vMapUv.x < 0.625 ? vTi.rgb * (0.45 + 0.9 * lu_) : diffuseColor.rgb * vec3(0.86, 0.88, 0.8); else diffuseColor.rgb = mix(diffuseColor.rgb, vTi.rgb * (0.12 + 0.95 * lu_), clamp(vTi.a, 0.0, 1.0));").replace("vec3 add = lm", "outgoingLight += diffuseColor.rgb * 0.2 + vTi.rgb * max(0.0, vTi.a - 1.0); vec3 add = lm"); }; ext.key = "crowd";
    const mat = lit(new T.MeshLambertMaterial({ map: kit.tex.m }), ext), dm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    dm.onBeforeCompile = sh => { sh.uniforms.uAn = { value: kit.anim }; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + SKIN(kit.rows)).replace("#include <begin_vertex>", "vec3 transformed = (bone_() * vec4(position, 1.0)).xyz;"); }; dm.customProgramCacheKey = () => "crowdd";
    this.i = new Inst(geo, mat, max); this.i.m.customDepthMaterial = dm; this.i.m.receiveShadow = false; this.mesh = this.i.m;
  }
  begin() { this.i.begin(); } put(mx, row, r = 0, g = 0, b = 0, a = 0) { const n = this.i.n; if (n >= this.i.max) return; this.ia.array[n * 4] = row; this.ib.array.set([r, g, b, a], n * 4); this.i.put(mx); } end() { this.i.end(); this.ia.needsUpdate = this.ib.needsUpdate = true; }
}
