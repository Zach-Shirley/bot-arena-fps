/**
 * The picture's last steps for medium and low quality: glow, film-like tone and edge smoothing.
 * The full version takes about fifteen passes, which integrated graphics feel; this takes six, five of them tiny, or one without glow.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const target = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false });
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false }));

export class Finish {
  private quarter = target(); private a = target(); private b = target(); private c = target(); private d = target();
  private px = { value: new THREE.Vector2() }; private src: THREE.IUniform = { value: null };
  private bright = pass(`varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx;
    vec3 g(vec2 o){ vec3 c = min(texture2D(uT, vUv + o * uPx).rgb, vec3(24.)); float l = dot(c, vec3(.299,.587,.114)); return c * smoothstep(1., 1.01, l); }
    void main(){ gl_FragColor = vec4((g(vec2(-1.)) + g(vec2(1.,-1.)) + g(vec2(-1.,1.)) + g(vec2(1.))) * .25, 1.); }`, { uT: this.src, uPx: this.px });
  private step = { value: new THREE.Vector2() }; private from: THREE.IUniform = { value: null };
  private blur = pass(`varying vec2 vUv; uniform sampler2D uT; uniform vec2 uStep;
    void main(){ vec3 c = texture2D(uT, vUv).rgb * .1784; vec4 o = vec4(1.43, 3.35, 5.28, 7.2), w = vec4(.2106, .1257, .0549, .0196);
      for (int i = 0; i < 4; i++) c += (texture2D(uT, vUv + uStep * o[i]).rgb + texture2D(uT, vUv - uStep * o[i]).rgb) * w[i]; gl_FragColor = vec4(c, 1.); }`, { uT: this.from, uStep: this.step });
  private u = { uT: this.src, uPx: this.px, uNear: { value: this.quarter.texture }, uMid: { value: this.a.texture }, uWide: { value: this.c.texture }, uGlow: { value: 0 }, toneMappingExposure: { value: 1 }, uSmooth: { value: 1 } };
  private last = pass(`varying vec2 vUv; uniform sampler2D uT, uNear, uMid, uWide; uniform vec2 uPx; uniform float uGlow, uSmooth;
    #include <tonemapping_pars_fragment>
    float lum(vec3 c){ float l = dot(c, vec3(.299,.587,.114)) * toneMappingExposure; return sqrt(l / (l + .6)); }
    vec3 at(vec2 o){ return texture2D(uT, vUv + o * uPx).rgb; }
    void main(){
      vec3 c = texture2D(uT, vUv).rgb;
      if (uSmooth > .5) {
        vec3 nw = at(vec2(-.5,.5)), ne = at(vec2(.5,.5)), sw = at(vec2(-.5,-.5)), se = at(vec2(.5,-.5));
        float m = lum(c), a = lum(nw), b = lum(ne), d = lum(sw), e = lum(se), lo = min(m, min(min(a,b), min(d,e))), hi = max(m, max(max(a,b), max(d,e)));
        if (hi - lo > max(.035, hi * .11)) {
          vec2 dir = vec2(-((a + b) - (d + e)), (a + d) - (b + e)); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + d + e) * .03125, .0078)), -8., 8.);
          vec3 r = (at(dir * -.1667) + at(dir * .1667)) * .5, s = r * .5 + (at(dir * -.5) + at(dir * .5)) * .25; float q = lum(s); c = q < lo || q > hi ? r : s;
        }
      }
      if (uGlow > 0.) c += (texture2D(uNear, vUv).rgb * .5 + texture2D(uMid, vUv).rgb * .9 + texture2D(uWide, vUv).rgb * 3.) * uGlow;
      gl_FragColor = vec4(ACESFilmicToneMapping(c), 1.);
      #include <colorspace_fragment>
    }`, this.u);
  resize(w: number, h: number): void { this.px.value.set(1 / w, 1 / h); this.quarter.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); this.a.setSize(Math.ceil(w / 8), Math.ceil(h / 8)); this.b.setSize(Math.ceil(w / 8), Math.ceil(h / 8)); for (const t of [this.c, this.d]) t.setSize(Math.ceil(w / 32), Math.ceil(h / 32)); }
  /** Glow of zero skips the glow passes. */
  draw(gl: THREE.WebGLRenderer, picture: THREE.Texture, glow: number, smooth: boolean): void {
    const clear = gl.autoClear; gl.autoClear = false; this.src.value = picture; this.u.uGlow.value = glow; this.u.uSmooth.value = smooth ? 1 : 0; this.u.toneMappingExposure.value = gl.toneMappingExposure;
    if (glow > 0) {
      gl.setRenderTarget(this.quarter); this.bright.render(gl);
      for (const [from, half, to] of [[this.quarter, this.b, this.a], [this.a, this.d, this.c]]) { const k = to === this.c ? 1.7 : 1;
        this.from.value = from.texture; this.step.value.set(k / to.width, 0); gl.setRenderTarget(half); this.blur.render(gl);
        this.from.value = half.texture; this.step.value.set(0, k / to.height); gl.setRenderTarget(to); this.blur.render(gl);
      }
    }
    gl.setRenderTarget(null); this.last.render(gl); gl.autoClear = clear;
  }
}
