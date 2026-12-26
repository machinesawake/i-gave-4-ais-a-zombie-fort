// Finishing pass: soft contact shadows, a glow around lamps, gentle contrast. One picture in, one picture out.
import * as T from "three";
const VS = "varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const mat = (uniforms, fs) => new T.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false });
export class Post {
  constructor(r) {
    this.r = r; const hf = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
    this.full = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType) }); this.a = new T.WebGLRenderTarget(4, 4, hf); this.b = new T.WebGLRenderTarget(4, 4, hf); this.o = new T.WebGLRenderTarget(4, 4, hf); this.o2 = new T.WebGLRenderTarget(4, 4, hf);
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new T.Mesh(new T.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc = new T.Scene(); this.sc.add(this.q);
    // corners and feet get darker: compare the depth on both sides of a point, so flat ground never does
    this.ao = mat({ d: null, z: new T.Vector2(), px: new T.Vector2() }, `varying vec2 u; uniform sampler2D d; uniform vec2 z, px; float D(vec2 p) { return texture2D(d, p).r * 219.0; }
      void main() { float c = D(u), n = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))), o = 0.0;
      for (int i = 0; i < 7; i++) { float f = float(i), a = (f + n) * 0.4488, r = 0.62 * (0.25 + 0.75 * fract(f * 0.618 + n)); vec2 p = vec2(cos(a), sin(a)) * r / z; float x = c - D(u + p), y = c - D(u - p); o += clamp((x + y) / (r * 1.1) - 0.06, 0.0, 1.0) * smoothstep(2.6, 0.9, max(abs(x), abs(y))); }
      gl_FragColor = vec4(1.0 - o / 7.0); }`);
    this.box = mat({ t: null, px: new T.Vector2() }, `varying vec2 u; uniform sampler2D t; uniform vec2 px; void main() { float s = 0.0; for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) s += texture2D(t, u + (vec2(float(x), float(y)) + 0.5) * px).r; gl_FragColor = vec4(s / 16.0); }`);
    this.bright = mat({ t: null }, `varying vec2 u; uniform sampler2D t; void main() { vec3 c = min(texture2D(t, u).rgb, vec3(6.0)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.85, 1.9, l), 1.0); }`);
    this.blur = mat({ t: null, px: new T.Vector2() }, `varying vec2 u; uniform sampler2D t; uniform vec2 px; void main() { vec3 s = vec3(0.0); float w = 0.0; for (int i = -7; i <= 7; i++) { float k = exp(-float(i * i) / 18.0); s += texture2D(t, u + px * float(i)).rgb * k; w += k; } gl_FragColor = vec4(s / w, 1.0); }`);
    this.mix = mat({ t: null, b: null, o: null, k: 1 }, `varying vec2 u; uniform sampler2D t, b, o; uniform float k;
      vec3 tone(vec3 x) { x *= 1.08; vec3 h = 1.0 - exp(-(x - 0.62) / 0.55); return mix(x, 0.62 + 0.38 * h, step(0.62, x)); }
      void main() { vec3 c = texture2D(t, u).rgb; float a = texture2D(o, u).r; c *= mix(vec3(0.34, 0.36, 0.44), vec3(1.0), pow(a, 1.7)); c += texture2D(b, u).rgb * 0.34 * k; c = tone(c); float l = dot(c, vec3(0.25, 0.65, 0.1)); c = max(vec3(0.0), mix(vec3(l), c, 1.04)); gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
      }`); this.mix.toneMapped = false;
  }
  size(w, h, pr) { const W = Math.max(4, Math.round(w * pr)), H = Math.max(4, Math.round(h * pr)); if (W === this.W && H === this.H) return; this.W = W; this.H = H; this.full.setSize(W, H); const q = v => Math.max(2, Math.round(v)); this.a.setSize(q(W / 4), q(H / 4)); this.b.setSize(q(W / 4), q(H / 4)); this.o.setSize(q(W / 2), q(H / 2)); this.o2.setSize(q(W / 2), q(H / 2)); }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  render(scene, cam, glow) {
    const { r, full, a, b, o, o2 } = this; r.setRenderTarget(full); r.render(scene, cam); const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    this.ao.uniforms.d.value = full.depthTexture; this.ao.uniforms.z.value.set(cam.right - cam.left, cam.top - cam.bottom); this.pass(this.ao, o); this.box.uniforms.t.value = o.texture; this.box.uniforms.px.value.set(1 / o.width, 1 / o.height); this.pass(this.box, o2);
    this.bright.uniforms.t.value = full.texture; this.pass(this.bright, a); for (let i = 1; i < 3; i++) { this.blur.uniforms.t.value = a.texture; this.blur.uniforms.px.value.set(i / a.width, 0); this.pass(this.blur, b); this.blur.uniforms.t.value = b.texture; this.blur.uniforms.px.value.set(0, i / a.height); this.pass(this.blur, a); }
    const u = this.mix.uniforms; u.t.value = full.texture; u.b.value = a.texture; u.o.value = o2.texture; u.k.value = glow; this.pass(this.mix, null); r.shadowMap.autoUpdate = auto;
  }
}
