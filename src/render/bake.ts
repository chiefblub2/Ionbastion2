import {
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  type IUniform,
  type RenderTarget,
  type Texture,
  WebGLArrayRenderTarget,
  type WebGLRenderer,
} from "three";

/** Surfaces every model and the ground are made of. The order is the layer in the texture arrays. */
export const SKINS = ["concrete", "soil", "moss", "rock", "flesh", "crust", "metal", "chitin", "paint"] as const;
export type Skin = (typeof SKINS)[number];
export const layerOf = (skin: Skin) => SKINS.indexOf(skin);

const plane = new PlaneGeometry(2, 2);
const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** Lets the graphics card paint one picture. The shader gets `vUv` and writes its own outputs. */
export function paint(renderer: WebGLRenderer, target: RenderTarget, fragmentShader: string, uniforms: Record<string, IUniform>, layers = 1) {
  const material = new ShaderMaterial({
    glslVersion: GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    uniforms: { ...uniforms, uLayer: { value: 0 } },
    vertexShader: "out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader,
  });
  const scene = new Scene();
  const mesh = new Mesh(plane, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const before = renderer.getRenderTarget();
  for (let i = 0; i < layers; i++) {
    material.uniforms.uLayer.value = i;
    // Smaller versions are made once, after the last layer.
    for (const t of target.textures) t.generateMipmaps = i === layers - 1 && t.minFilter === LinearMipmapLinearFilter;
    renderer.setRenderTarget(target as never, i);
    renderer.render(scene, camera);
  }
  renderer.setRenderTarget(before);
  material.dispose();
}

export const smooth = { minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false } as const;
/** Exact values between two passes. */
export const exact = { minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false, type: HalfFloatType } as const;

/** Noise that repeats after `per` cells, so every surface tiles. */
export const TILING = /* glsl */ `
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float value(vec2 p, float per, float seed){
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  vec2 a = mod(i, per) + seed * 61., b = mod(i + 1., per) + seed * 61.;
  return mix(mix(h12(a), h12(vec2(b.x, a.y)), f.x), mix(h12(vec2(a.x, b.y)), h12(b), f.x), f.y);
}
float fbm(vec2 uv, float per, float seed){
  float s = 0., a = .5;
  for (int i = 0; i < 5; i++) { s += a * value(uv * per, per, seed + float(i)); per *= 2.; a *= .5; }
  return s / .97;
}
/** Nearest cell: distance to it, distance to the border of its neighbour, and two numbers of its own. */
vec4 cells(vec2 uv, float per, float seed){
  vec2 p = uv * per, i = floor(p), f = fract(p), near = vec2(0.), own = vec2(0.); float a = 9., b = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)), c = mod(i + o, per) + seed * 37., r = o + h22(c) - f; float d = dot(r, r);
    if (d < a) { a = d; near = r; own = h22(c + 7.7); }
  }
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)), r = o + h22(mod(i + o, per) + seed * 37.) - f, q = r - near;
    if (dot(q, q) > .0001) b = min(b, dot(.5 * (near + r), normalize(q)));
  }
  return vec4(sqrt(a), b, own);
}`;

/**
 * Heights first, then two pictures per surface: `tone` (colour as a factor around .5, roughness offset around .5) and
 * `relief` (slope in x and y, height, how open the spot is to light).
 */
const SURFACE = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray;
in vec2 vUv; uniform float uLayer; uniform float uSize;
out vec4 picture; uniform int uPass; uniform sampler2DArray uHeights;
${TILING}
vec2 warp(vec2 uv, float per, float amount, float seed){ return uv + (vec2(value(uv * per, per, seed), value(uv * per, per, seed + 3.)) - .5) * amount; }
/** Seams of plates and the bolts beside them. */
vec2 panels(vec2 uv){
  vec2 c = floor(uv * 2.); float cut = h12(c + 5.);
  vec2 q = fract(uv * 2.) * (cut < .35 ? vec2(2., 1.) : cut < .6 ? vec2(1., 2.) : vec2(1.)), s = cut < .35 ? vec2(.25, .5) : cut < .6 ? vec2(.5, .25) : vec2(.5);
  vec2 e = min(fract(q), 1. - fract(q)) * s;
  float seam = 1. - smoothstep(.004, .009, min(e.x, e.y));
  float bolt = 1. - smoothstep(.007, .011, length(e - .032));
  return vec2(seam, bolt);
}
float height(vec2 uv, int k){
  if (k == 0) {
    vec4 pit = cells(uv, 26., 1.), crack = cells(warp(uv, 6., .07, 4.), 3., 2.);
    float h = .5 + (fbm(uv, 5., 1.) - .5) * .5 + (fbm(uv, 40., 2.) - .5) * .22;
    h -= smoothstep(.3, .05, pit.x) * step(.72, pit.z) * .35;
    return h - smoothstep(.022, .0, crack.y) * smoothstep(.42, .6, fbm(uv, 4., 9.)) * .5;
  }
  if (k == 1) {
    vec4 big = cells(warp(uv, 9., .03, 1.), 11., 3.), small = cells(uv, 34., 5.);
    float h = fbm(uv, 7., 4.) * .55 + fbm(uv, 48., 6.) * .16;
    h = max(h, step(.62, big.z) * (.42 + .4 * big.w) * smoothstep(.42, .12, big.x) + h * .3);
    return max(h, step(.5, small.z) * .55 * smoothstep(.4, .1, small.x) + h * .55);
  }
  if (k == 2) {
    vec4 cushion = cells(warp(uv, 8., .05, 2.), 7., 6.), tuft = cells(warp(uv, 30., .012, 5.), 38., 7.), leaf = cells(uv, 90., 8.);
    return .5 * sqrt(max(0., 1. - cushion.x * cushion.x * .9)) * (.7 + .3 * cushion.z) + .3 * (1. - tuft.x) * (.5 + .5 * tuft.z) + .2 * (1. - leaf.x);
  }
  if (k == 3) {
    vec2 w = warp(uv, 5., .09, 3.);
    vec4 a = cells(w, 4., 9.), b = cells(warp(uv, 11., .03, 1.), 13., 10.);
    float layer = abs(fract(uv.y * 7. + (value(uv * 4., 4., 8.) - .5) * 1.6) - .5);
    float h = .45 + (a.z - .5) * .5 + dot(h22(a.zw * 91.) - .5, vec2(a.x)) * .5 + (b.z - .5) * .22 + (fbm(uv, 24., 7.) - .5) * .3;
    h += dot(h22(b.zw * 37.) - .5, vec2(b.x)) * .3;
    return h - smoothstep(.05, .0, a.y) * .22 * step(.4, a.w) - smoothstep(.07, .0, layer) * .1;
  }
  if (k == 4) {
    vec2 w = warp(uv, 4., .16, 5.);
    float fold = 1. - abs(fbm(w, 5., 2.) * 2. - 1.) * 2.2, fine = 1. - abs(fbm(warp(uv, 9., .03, 6.), 15., 3.) * 2. - 1.) * 1.6;
    vec4 pore = cells(uv, 44., 11.);
    return fold * .4 + fine * .3 + .2 - smoothstep(.35, .05, pore.x) * step(.55, pore.z) * .22;
  }
  if (k == 5) {
    vec4 a = cells(warp(uv, 8., .05, 7.), 9., 12.), hole = cells(uv, 30., 13.);
    float h = .5 + (a.z - .5) * .4 + (fbm(uv, 16., 8.) - .5) * .6;
    return h - smoothstep(.05, .0, a.y) * .4 - smoothstep(.42, .15, hole.x) * step(.45, hole.z) * .35;
  }
  if (k == 6) {
    vec2 p = panels(uv);
    return .5 + (fbm(uv, 4., 5.) - .5) * .16 + (value(uv * vec2(6., 256.), 256., 1.) - .5) * .012 - p.x * .45 + p.y * .3;
  }
  if (k == 7) {
    vec2 w = warp(uv, 4., .12, 9.);
    float ridge = abs(fract(w.x * 9. + (value(uv * 5., 5., 4.) - .5) * .7) - .5) * 2.;
    vec4 pore = cells(uv, 36., 14.), scale = cells(w, 12., 15.);
    return .3 + .3 * smoothstep(.0, .5, ridge) + .1 * smoothstep(.0, .14, scale.y) + (fbm(uv, 32., 3.) - .5) * .14 - smoothstep(.3, .05, pore.x) * step(.7, pore.z) * .3;
  }
  vec2 p = panels(uv);
  return .5 + (fbm(uv, 60., 5.) - .5) * .05 - p.x * .45 + p.y * .22;
}
float known(vec2 uv){ return texture(uHeights, vec3(uv, uLayer)).r; }
void main(){
  int k = int(uLayer + .5); vec2 uv = vUv; float e = 1. / uSize;
  if (uPass == 0) { picture = vec4(height(uv, k)); return; }
  float h = known(uv);
  float steep = k == 0 ? 9. : k == 1 ? 16. : k == 2 ? 15. : k == 3 ? 20. : k == 4 ? 18. : k == 5 ? 14. : k == 6 ? 6. : k == 7 ? 11. : 6.;
  vec2 slope = vec2(known(uv + vec2(e, 0.)) - h, known(uv + vec2(0., e)) - h) / e / steep * -.5;
  slope /= max(1., length(slope));
  float wide = 0.;
  for (int i = 0; i < 6; i++) { float a = float(i) * 1.047; wide += known(uv + vec2(cos(a), sin(a)) * .012) / 6.; }
  float open = clamp(1. - (wide - h) * 2.6, .25, 1.);
  float broad = fbm(uv, 3., 21.), mid = fbm(uv, 9., 22.), fine = fbm(uv, 40., 23.);
  vec3 c = vec3(1.); float r = 0., out_ = h;
  if (k == 0) { c = vec3(.72 + .6 * mid) * mix(vec3(1.), vec3(.86, .76, .64), smoothstep(.5, .75, broad)) * (.86 + .28 * fine); r = (mid - .5) * .3; }
  else if (k == 1) { c = vec3(.5 + 1. * h) * (.7 + .6 * mid); float s = cells(warp(uv, 9., .03, 1.), 11., 3.).w; c *= mix(vec3(1.), vec3(1.12, 1.1, 1.08), step(.62, s)); }
  else if (k == 2) { c = mix(vec3(.28, .36, .3), vec3(1.35, 1.3, .8), smoothstep(.2, .85, h)) * (.65 + .7 * broad); r = .1; }
  else if (k == 3) { c = vec3(.6 + .75 * h) * (.75 + .5 * mid); c = mix(c, c * vec3(1.18, 1., .8), smoothstep(.55, .75, broad) * .7); r = (fine - .5) * .3; }
  else if (k == 4) { c = mix(vec3(.55, .42, .6), vec3(1.35, 1.12, 1.1), smoothstep(.25, .85, h)) * (.75 + .5 * mid); r = (fine - .5) * .35 - .06; }
  else if (k == 5) { c = vec3(.45 + 1.05 * h) * (.7 + .6 * mid); r = (mid - .5) * .4; }
  else if (k == 6) {
    float scratch = smoothstep(.93, 1., value(warp(uv, 3., .02, 2.) * vec2(3., 190.), 190., 8.)) * smoothstep(.45, .7, mid);
    c = vec3(.74 + .5 * mid + .5 * scratch) * (.96 + .08 * value(uv * vec2(6., 256.), 256., 1.)); r = (broad - .5) * .55 + (fine - .5) * .25 - scratch * .15;
    c *= 1. - panels(uv).x * .6;
  }
  else if (k == 7) { c = vec3(.5 + .95 * h) * (.7 + .6 * mid); r = (mid - .5) * .5 + (.5 - h) * .3; }
  else {
    // Its height says where the paint comes off first.
    float streak = value(uv * vec2(60., 5.), 60., 6.);
    c = vec3(.84 + .24 * mid) * (.93 + .14 * streak); c *= 1. - panels(uv).x * .62; r = (broad - .5) * .35 + (streak - .5) * .12; out_ = fbm(uv, 14., 31.) * .55 + fbm(uv, 5., 32.) * .45;
  }
  picture = uPass == 2 ? vec4(slope * .5 + .5, clamp(out_, 0., 1.), open) : vec4(clamp(c * .5, 0., 1.), clamp(.5 + r, 0., 1.));
}`;

export interface SkinTextures {
  tone: Texture;
  relief: Texture;
}

let made: { size: number; targets: WebGLArrayRenderTarget[] } | undefined;

/** All surfaces, painted once per session and size. */
export function skinTextures(renderer: WebGLRenderer, size: number): SkinTextures {
  if (made?.size !== size) {
    for (const t of made?.targets ?? []) t.dispose();
    const heights = new WebGLArrayRenderTarget(size, size, SKINS.length, { ...exact, wrapS: RepeatWrapping, wrapT: RepeatWrapping });
    paint(renderer, heights, SURFACE, { uSize: { value: size }, uPass: { value: 0 }, uHeights: { value: null } }, SKINS.length);
    const targets = [1, 2].map((pass) => {
      const target = new WebGLArrayRenderTarget(size, size, SKINS.length, { ...smooth, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 4 });
      paint(renderer, target, SURFACE, { uSize: { value: size }, uPass: { value: pass }, uHeights: { value: heights.texture } }, SKINS.length);
      return target;
    });
    heights.dispose();
    made = { size, targets };
  }
  const [tone, relief] = made!.targets.map((t) => t.texture);
  return { tone, relief };
}
