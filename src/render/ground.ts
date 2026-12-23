import { Color, DataTexture, type Texture, UnsignedByteType, Vector2, Vector4, WebGLRenderTarget, type WebGLRenderer } from "three";
import type { CellKind, GameMap } from "../sim/types";
import { type SkinTextures, TILING, exact, layerOf, paint, smooth } from "./bake";
import { type BiomeLook, SUN } from "./biome";
import { noiseTexture } from "./noise";
import { worldX, worldZ } from "./space";

/** How far the sharp picture reaches beyond the board, and how far the light from the ground is known. */
export const NEAR = 1.5;
const GLOW_REACH = 6;
export const NERVE = 0xb9a2ff;
/** Cells with a light of their own. */
const CELL_LIGHT: Partial<Record<CellKind, number>> = { vent: 0xff5a18, nerve: NERVE, ice: 0x6fb4ff, ruin: 0xffb050 };

/** Paints the whole ground at once: colour and roughness, and height, own light and openness. */
const GROUND = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray;
in vec2 vUv; layout(location = 0) out vec4 height; layout(location = 1) out vec4 colour;
uniform sampler2D uNoise; uniform sampler2D uBoard; uniform sampler2D uHills; uniform sampler2DArray uTone; uniform sampler2DArray uRelief;
uniform vec4 uArea; uniform vec2 uHalf; uniform float uMargin; uniform vec2 uWide;
uniform vec3 uSoil[2]; uniform vec3 uSlab[2]; uniform vec3 uCover[2]; uniform vec3 uRock[2]; uniform vec3 uCreep[2];
uniform float uLava; uniform float uCrust; uniform float uWet; uniform float uHive; uniform float uLength;
uniform float uFrozen; uniform vec3 uDrift[2]; uniform vec2 uDrifts; uniform vec3 uHem; uniform float uPlates;
${TILING}
float grey(vec3 c){ return dot(c, vec3(.3, .5, .2)); }
vec4 noise4(vec2 w){ return texture(uNoise, w); }
struct Skin { vec3 tone; float rough; float h; float open; };
Skin skin(int k, vec2 uv){ vec4 a = texture(uTone, vec3(uv, float(k))), b = texture(uRelief, vec3(uv, float(k))); return Skin(a.rgb * 2., a.a - .5, b.b, b.a); }
/** A second look at the same surface, turned and larger, hides that it repeats. */
Skin both(int k, vec2 w, float scale, float m){
  Skin a = skin(k, w * scale), b = skin(k, mat2(.8, -.6, .6, .8) * w * scale * .73 + .31); float t = smoothstep(.42, .58, m);
  return Skin(mix(a.tone, b.tone, t), mix(a.rough, b.rough, t), mix(a.h, b.h, t), mix(a.open, b.open, t));
}
void main(){
  vec2 w = mix(uArea.xy, uArea.zw, vUv);
  vec4 a = noise4(w * .035), b = noise4(w * .13 + .37), c = noise4(w * .55), f = noise4(w * 1.9);
  vec4 d = texture(uBoard, (w + uHalf + uMargin) / (uHalf * 2. + uMargin * 2.));
  float away = length(max(vec2(0.), abs(w) - uHalf)), near = step(away, 2.6);
  float hill = texture(uHills, w / uWide + .5).r;
  vec2 bump = vec2(texture(uHills, (w + vec2(.5, 0.)) / uWide + .5).r, texture(uHills, (w + vec2(0., .5)) / uWide + .5).r) - hill;
  float cliff = smoothstep(.16, .42, length(bump) + (b.g - .5) * .25) * step(.1, away);

  /* Soil, with rock breaking through where it is steep or high. */
  bool hive = uHive > 0.;
  Skin so = both(hive ? ${layerOf("flesh")} : ${layerOf("soil")}, w, hive ? .3 : .42, c.a), ro = both(hive ? ${layerOf("flesh")} : ${layerOf("rock")}, w, hive ? .19 : .3, b.a);
  float stony = clamp(max(cliff, smoothstep(.66, .8, a.a * .6 + b.r * .4) * .9), 0., 1.);
  stony = smoothstep(.35, .65, stony + (ro.h - so.h) * .7);
  if (hive) { so.rough -= .36; ro.rough -= .2; }
  vec3 col = mix(mix(uSoil[0], uSoil[1], smoothstep(.3, .7, b.r)) * so.tone, mix(uRock[0], uRock[1], smoothstep(.3, .7, c.r)) * ro.tone, stony);
  float rough = mix(.95 + so.rough, .84 + ro.rough, stony), h = mix(.1 + so.h * .42, .14 + ro.h * .85, stony), open = mix(so.open, ro.open, stony);

  /* The colony's floor: one cast slab per cell, some cut in two, a few of steel. Each lies a little differently, some are broken or gone. */
  vec2 p = w + uHalf, cell = floor(p); float cut = hive ? 1. : h12(cell + 3.1), sort = hive ? .5 : h12(cell + 8.3);
  vec2 parts = cut < .1 ? vec2(2., 1.) : cut < .2 ? vec2(1., 2.) : vec2(1.);
  vec2 q = (p - cell) * parts, id = cell + floor(q) / parts; q = fract(q);
  vec2 to = min(q, 1. - q) / parts; vec2 own = h22(id * 3.7 + 11.);
  float steel = step(sort, .09), border = min(to.x, to.y) + ((f.r - .5) * .016 + (c.g - .5) * .012) * (1. - steel);
  // One corner in a few is knocked off.
  vec2 knock = abs(q - step(.5, h22(id + 4.))) / parts;
  float corner = min(to.x + to.y - .045, knock.x + knock.y - .24 * step(.8, own.y) * (1. - steel)) + (f.g - .5) * .04 * (1. - steel);
  bool floor_ = d.b > .01 && away <= .001;
  vec4 split = floor_ ? cells((w + (b.rg - .5) * .6) / 8., 9., 3.) : vec4(1.);
  float broken = smoothstep(.5, .64, a.g * .5 + b.b * .3 + own.x * .32) * (1. - steel);
  float crack = smoothstep(.024, .006, split.y / 9. * 8. + (f.r - .5) * .012) * broken;
  float lost = step(.975, own.x) + smoothstep(.57, .74, a.r * .45 + b.g * .55) + broken * step(.86, split.z);
  if (hive) {
    // A scute of bone per cell, grown and not cast: round corners, a wavy hem.
    float turn = .2 + .16 * own.x; vec2 k = max(abs(q - .5) - (.485 - turn), 0.);
    border = turn - length(k) + (b.g - .5) * .05 + (c.r - .5) * .045; corner = 1.; lost = step(.985, own.x) + smoothstep(.66, .78, a.r * .45 + b.g * .55); crack *= .7;
  }
  float slab = (floor_ ? d.b : 0.) * smoothstep(.016, .026, border) * smoothstep(.0, .01, corner) * (1. - clamp(lost * (1. - steel), 0., 1.)) * (1. - crack);
  Skin co = skin(${layerOf("concrete")}, w * (hive ? .9 : .47) + own * 5.), me = skin(${layerOf("metal")}, w * .5 + own * 3.);
  float lie = .5 + (own.y - .5) * .16 + dot(q - .5, h22(id + 9.) - .5) * .14 + broken * (split.w - .5) * .2;
  float bevel = smoothstep(.016, .06, min(border, corner * .7 + .016));
  vec3 stone = mix(uSlab[0], uSlab[1], own.y * .7 + c.g * .3) * co.tone * mix(1.3, 1., bevel) * (.86 + .22 * own.x);
  // Bone grows in rings, and the flesh around it stains the hem.
  float year = hive ? smoothstep(.3, .0, abs(fract(border * 13. + b.a * 2.) - .5)) * smoothstep(.34, .06, border) : 0.;
  if (hive) stone = mix(stone, uSoil[1] * .9, smoothstep(.17, .0, border + (c.a - .5) * .16) * .7) * (1. - year * .22);
  // Faded markings of the old landing field.
  float worn = smoothstep(.4, .56, c.r * .5 + f.g * .25 + co.h * .25);
  float frame = step(.11, border) * step(border, .15) * step(.8, sort), stripes = step(.5, fract((q.x + q.y * 1.) * 4.)) * step(.91, sort) * step(border, .11) * step(.035, border);
  stone = mix(stone, vec3(.42, .17, .045) * (.7 + co.tone.g * .4), max(frame, stripes) * worn * (hive ? 0. : .8));
  // Tread plate: raised diamonds.
  vec2 dia = fract(vec2(p.x + p.y, p.x - p.y) * 5.) - .5; float tread = smoothstep(.34, .26, abs(dia.x) + abs(dia.y) * .5);
  stone = mix(stone, uSlab[0] * .8 * me.tone * (.8 + .5 * tread), steel);
  stone *= mix(1., .62, smoothstep(.13, .0, border) * smoothstep(.35, .6, c.r)) * mix(1., .7, smoothstep(.5, .7, b.r * .5 + a.b * .5));
  col = mix(col * mix(1., .5, d.b * step(away, .001)), stone, slab);
  rough = mix(rough, mix(.8 + co.rough, .5 + me.rough, steel), slab);
  h = mix(h, lie - year * .06 + mix(co.h * .1, tread * .07 * step(.09, border), steel) - (1. - bevel) * .1, slab); open = mix(open, co.open, slab);

  /* What grows: from the seams outwards. In the rifts it is ash instead. */
  Skin mo = both(hive ? ${layerOf("flesh")} : uLava + uDrifts.x > 0. ? ${layerOf("soil")} : ${layerOf("moss")}, w, uLava + uDrifts.x > 0. ? .6 : .55, b.b);
  float gap = (1. - smoothstep(.0, .16, border)) * d.b;
  float grow = a.g * .42 + b.a * .33 + c.r * .25 + gap * .12 - slab * .035 - stony * .1;
  float cover = smoothstep(.0, .06, grow - .535 + (mo.h - .5) * .16);
  vec3 green = mix(uCover[0], uCover[1], smoothstep(.35, .7, c.a * .6 + a.b * .2 + b.r * .4)) * mo.tone;
  col = mix(col, green, cover); rough = mix(rough, hive ? .6 : .96, cover); h = mix(h, max(h, .2) + mo.h * .34, cover); open = mix(open, mo.open, cover);

  /* Water stands where it is low and bare. */
  float pool = uWet * smoothstep(.57, .63, noise4(w * .06 + .7).r * .7 + c.g * .3) * (1. - cover) * smoothstep(.62, .38, h) * (1. - stony) ;
  float damp = uWet * smoothstep(.47, .6, noise4(w * .06 + .7).r * .7 + c.g * .3) * (1. - cover);
  col *= mix(1., .55, max(damp * .8, pool)); rough = mix(rough - damp * .22, .07, pool); h = mix(h, .3, pool); open = mix(open, 1., pool);

  if (uFrozen > 0.) {
    // Ice over it: dark and smooth, with pale cracks.
    vec4 sheet = pool > .01 ? cells((w + (b.rg - .5) * .8) / 8., 9., 5.) : vec4(9.); float line = smoothstep(.05, .0, sheet.y / 9. * 8. + (f.r - .5) * .03);
    col = mix(col, mix(vec3(.035, .075, .13), vec3(.12, .2, .28), c.a * .6 + sheet.z * .3) + line * .22, pool); rough = mix(rough, .09 + line * .4, pool);
  }

  /* Snow or sand the wind has laid over it: deep in the open, thin on the floor, blown off steep rock and away from the way. */
  if (uDrifts.x > 0.) {
    float lay = a.r * .32 + b.g * .38 + c.r * .22 + f.r * .08, out_ = smoothstep(.0, 1.6, away);
    float bed = lay + (uDrifts.x - .5) * .5 + gap * .07 - slab * .045 + out_ * .2 - cliff * .4 - stony * .06 - pool * .12 - d.a * .25;
    bed = mix(bed, .0, smoothstep(1.02, .66, d.r + (b.r - .5) * .4 + (c.g - .5) * .2));
    float deep = smoothstep(.5, .565, bed + (.4 - h) * .05), crest = smoothstep(.55, .75, bed);
    float wave = sin(dot(w, vec2(6.2, 10.4)) + (b.r - .5) * 13. + (c.r - .5) * 2.6) * .5 + .5; wave = mix(wave, wave * wave, .5) * uDrifts.y;
    Skin gr = both(${layerOf("soil")}, w, .7, c.g);
    vec3 fall_ = mix(uDrift[0], uDrift[1], clamp(crest * .7 + (c.r - .5) * .5 + .3 + (wave - .4) * .35 * uDrifts.y, 0., 1.)) * mix(vec3(1.), gr.tone, mix(.22, .5, uDrifts.y));
    col = mix(col, fall_, deep); rough = mix(rough, .82, deep); open = mix(open, 1., deep * .8);
    h = mix(h, max(h * .5, .3) + .3 * crest + (b.b - .5) * .25 + wave * .16 + gr.h * .05, deep);
  }

  /* The swarm's way. */
  float reach = d.r + (b.r - .5) * .4 + (c.g - .5) * .22; float heat = 0.;
  if (hive) {
    // A gullet: rings of muscle across the way that light glows between, inside a swollen lip.
    float along = d.g * uLength, ring = abs(fract(along * 1.5 + (b.r - .5) * .55 + d.r * d.r * .5) - .5) * 2.;
    float creep = smoothstep(.74, .68, reach), sore = smoothstep(1.25, .7, reach) * near;
    float lip = smoothstep(.42, .56, reach) * smoothstep(.74, .6, reach), bed = smoothstep(.56, .4, reach);
    Skin fl = both(${layerOf("flesh")}, w, .5, c.r);
    float muscle = smoothstep(.0, .6, ring);
    vec3 meat = mix(uCreep[0], uCreep[1], muscle * .75 + fl.h * .3 - .1) * mix(vec3(1.), fl.tone, .8);
    meat = mix(meat, uSoil[1] * 1.35 * fl.tone, lip * .75);
    col = mix(col * mix(1., .5, sore), meat, creep); rough = mix(rough, .3 + fl.rough * .6 + lip * .2, creep);
    h = mix(h, .16 + muscle * .42 * bed + fl.h * .2 + lip * .62, creep); open = mix(open, fl.open, creep);
    heat = (smoothstep(.13, .03, ring + (c.g - .5) * .05) + smoothstep(.5, .0, ring) * .16) * smoothstep(.56, .3, reach + (b.g - .5) * .1) * mix(.45, 1., smoothstep(.35, .6, b.a)) * creep;
  } else if (uCrust < .5) {
    // Vessels: a few thick ones that glow, thin dark ones between them.
    vec2 net = w + (b.rg - .5) * 1.5 + (c.rg - .5) * .16;
    bool here = reach < 1.1; vec4 vein = here ? cells(net / 8., 8., 8.) : vec4(9.), twig = here ? cells((net + (c.ga - .5) * .2) / 8., 21., 9.) : vec4(9.);
    float wide = mix(.025, .105, smoothstep(.38, .66, b.a)), v = 1. - vein.y / 8. * 8. / wide, t = 1. - twig.y / 21. * 8. / .028;
    v = max(0., v) * smoothstep(1.0, .72, reach); t = max(0., t) * smoothstep(.72, .5, reach) * smoothstep(.42, .55, c.r);
    float tube = sqrt(max(v, t * .5));
    // Flesh with a swollen lip; its veins creep out over the slabs.
    float creep = max(smoothstep(.66, .6, reach + (f.r - .5) * .08), step(.12, tube) * step(reach, .98));
    Skin fl = both(${layerOf("flesh")}, w, .62, c.r);
    float lip = smoothstep(.36, .56, reach) * smoothstep(.7, .58, reach);
    vec3 meat = mix(uCreep[0], uCreep[1], smoothstep(.3, .75, fl.h * .6 + b.g * .4)) * mix(vec3(1.), fl.tone, .8);
    col = mix(col * mix(1., .42, smoothstep(1.05, .62, reach) * near), mix(meat, uCreep[1] * 1.15, tube * .7), creep);
    rough = mix(rough, .4 + fl.rough * .7 - tube * .16, creep);
    h = mix(h, .28 + fl.h * .34 + lip * .3 + tube * .5, creep); open = mix(open, fl.open, creep);
    heat = smoothstep(.35, .95, sqrt(v)) * smoothstep(.4, .62, b.a) * creep;
  } else {
    float creep = smoothstep(.78, .68, reach), burnt = smoothstep(1.2, .72, reach) * near;
    vec4 floe = reach < 1.1 ? cells((w + (b.rg - .5) * .9 + (c.rg - .5) * .12) / 8., 15., 8.) : vec4(9.);
    float seam = floe.y / 15. * 8.;
    Skin cr = both(${layerOf("crust")}, w, .55, c.a);
    float gapes = mix(.004, .026, smoothstep(.42, .68, noise4(w * .27 + .11).r + smoothstep(.5, .1, d.r) * .1)) + (f.r - .5) * .012;
    float plate_ = smoothstep(gapes, gapes + .03, seam);
    col = mix(col, uHem * (.6 + c.r) * mix(vec3(1.), so.tone, .5), burnt * .82);
    col = mix(col, mix(uCreep[0], uCreep[1], floe.z * .7 + cr.h * .4) * mix(cr.tone, vec3(1.), uFrozen * .75), creep);
    rough = mix(rough, uPlates + cr.rough, creep);
    h = mix(h, plate_ * (.42 + floe.w * .3 + cr.h * .28 + smoothstep(.0, .16, seam) * .14 + dot(h22(floe.zw * 53.) - .5, vec2(floe.x)) * .3), creep);
    open = mix(open, cr.open, creep);
    heat = (1. - plate_) * creep * smoothstep(.3, .62, noise4(w * .27 + .11).r + smoothstep(.5, .1, d.r) * .14);
  }

  /* Molten rock: rivers with floes in the wild, threads between the slabs. */
  if (uLava > 0.) {
    float wild = smoothstep(.2, 1.6, away + (b.r - .5)), off = smoothstep(.8, 1.4, d.r) * (1. - d.a);
    float river = smoothstep(.62, .84, noise4(w * .045 + .23).b + (c.r - .5) * .3) * wild;
    float thread = smoothstep(.7, .95, noise4(w * .16 + .61).b + (c.g - .5) * .22) * mix(.6 * (1. - slab), .75, wild);
    vec4 floe = cells((w + (c.rg - .5) * .4) / 8., 13., 6.);
    float drift_ = smoothstep(.02, .07, floe.y / 13. * 8.) * step(.5, floe.z) * smoothstep(1., .8, river);
    float lava = max(river * (1. - drift_ * .92), thread) * off * uLava;
    float bank = max(river, thread) * off;
    col = mix(col, vec3(.016, .011, .01) * (.7 + ro.h), smoothstep(.02, .3, bank)); rough = mix(rough, .7, bank);
    h = mix(h, mix(.12, .34 + ro.h * .2, drift_), smoothstep(.1, .6, bank)); heat = max(heat, lava);
  }

  /* Deposits lie in dark, shattered ground. */
  col = mix(col, col * .4, d.a * smoothstep(1.02, .8, length(fract(p) - .5) * 2.));
  height = vec4(h, heat, open, 1.);
  colour = vec4(sqrt(clamp(col * mix(.55, 1., open), 0., 1.)), clamp(rough, .04, 1.));
}`;

const COPY = "precision highp float; in vec2 vUv; out vec4 picture; uniform sampler2D uFrom; void main(){ picture = texture(uFrom, vUv); }";

/** Slopes, own light, and how much sun and sky a spot gets behind its neighbours. */
const RELIEF = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 picture; uniform sampler2D uHeight; uniform vec2 uUnit; uniform vec3 uSun; uniform float uDeep;
float at(vec2 o){ return texture(uHeight, vUv + o * uUnit).r * uDeep; }
void main(){
  vec4 here = texture(uHeight, vUv); float h = here.r * uDeep, e = uSun.z;
  vec2 slope = vec2(at(vec2(e, 0.)) - at(vec2(-e, 0.)), at(vec2(0., e)) - at(vec2(0., -e))) / (2. * e);
  float hidden = 0.;
  for (int i = 0; i < 8; i++) { float a = float(i) * .785 + .3, r = i % 2 == 0 ? .05 : .12; hidden += clamp((at(vec2(cos(a), sin(a)) * r) - h) / r, 0., 1.2) / 8.; }
  float lit = 1.;
  for (int i = 1; i <= 10; i++) { float r = float(i) * .014; lit = min(lit, 1. - clamp((at(uSun.xy * r) - h - r * .62) / .012, 0., 1.)); }
  picture = vec4(clamp(slope * -.35 + .5, 0., 1.), here.g, clamp((1. - hidden * 1.1), .2, 1.) * mix(.5, 1., lit));
}`;

/** Light from the ground, gathered over a wide circle. */
const GLOW = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 picture;
uniform sampler2D uNear; uniform sampler2D uFar; uniform sampler2D uBoard; uniform vec4 uArea; uniform vec4 uNearArea; uniform vec4 uFarArea; uniform vec2 uHalf; uniform float uMargin;
uniform vec3 uVein; uniform vec3 uMelt; uniform vec4 uSpots[32]; uniform vec3 uTints[32]; uniform int uCount;
void main(){
  vec2 w = mix(uArea.xy, uArea.zw, vUv); vec3 sum = vec3(0.); float all = 0.;
  for (int i = 0; i < 90; i++) {
    float t = (float(i) + .5) / 90., r = t * 1.9, a = float(i) * 2.39996, k = exp(-r * r * 1.1) * r; vec2 o = w + vec2(cos(a), sin(a)) * r;
    vec2 n = (o - uNearArea.xy) / (uNearArea.zw - uNearArea.xy), m = (o - uFarArea.xy) / (uFarArea.zw - uFarArea.xy);
    bool inside = n.x > 0. && n.y > 0. && n.x < 1. && n.y < 1.;
    float heat = inside ? textureLod(uNear, n, 3.5).b : textureLod(uFar, m, 1.).b;
    float path = texture(uBoard, (o + uHalf + uMargin) / (uHalf * 2. + uMargin * 2.)).r;
    sum += heat * (path < 1.05 ? uVein : uMelt) * k; all += k;
  }
  sum /= all;
  for (int i = 0; i < uCount; i++) { vec2 o = (w - uSpots[i].xy) / uSpots[i].z; sum += uTints[i] * uSpots[i].w * exp(-dot(o, o) * 2.2); }
  picture = vec4(sum, 1.);
}`;

type Area = [left: number, top: number, right: number, bottom: number];

export interface GroundPictures {
  /** Colour and roughness; slope, own light and openness. Sharp on the board, coarse for the whole land. */
  near: [Texture, Texture];
  far: [Texture, Texture];
  nearHalf: Vector2;
  farHalf: Vector2;
  glow: Texture;
  glowHalf: Vector2;
  dispose: () => void;
}

/** Paints the ground of a mission once. Drawing it then costs a few texture reads, however rich it is. */
export function paintGround(renderer: WebGLRenderer, map: GameMap, look: BiomeLook, skins: SkinTextures, board: { texture: Texture; margin: number }, hills: { texture: DataTexture; width: number; depth: number }, sharp: number): GroundPictures {
  const half = new Vector2(map.width / 2, map.height / 2);
  const centred = (x: number, z: number): Area => [-x, -z, x, z];
  const nearArea = centred(half.x + NEAR, half.y + NEAR);
  const farArea = centred(hills.width / 2, hills.depth / 2);
  const pair = (colours: [number, number]) => ({ value: colours.map((c) => new Color(c)) });
  const about = { uBoard: { value: board.texture }, uHalf: { value: half }, uMargin: { value: board.margin } };
  const mine: WebGLRenderTarget[] = [];
  const make = (area: Area, perUnit: number): [Texture, Texture] => {
    const [w, h] = [Math.round((area[2] - area[0]) * perUnit), Math.round((area[3] - area[1]) * perUnit)];
    const uniforms = {
      ...about,
      uNoise: { value: noiseTexture() },
      uHills: { value: hills.texture },
      uWide: { value: new Vector2(hills.width, hills.depth) },
      uTone: { value: skins.tone },
      uRelief: { value: skins.relief },
      uArea: { value: new Vector4(...area) },
      uSoil: pair(look.soil),
      uSlab: pair(look.slab),
      uCover: pair(look.cover),
      uRock: pair(look.rock),
      uCreep: pair(look.creep.ground),
      uLava: { value: look.lava },
      uCrust: { value: look.creep.crust },
      uWet: { value: look.wet },
      uHive: { value: look.hive ? 1 : 0 },
      uLength: { value: map.path.length - 1 },
      uFrozen: { value: look.frozen ? 1 : 0 },
      uDrift: pair(look.drift?.color ?? [0, 0]),
      uDrifts: { value: new Vector2(look.drift?.share ?? 0, look.drift?.ripple ?? 0) },
      uHem: { value: look.creep.plates ? new Color(look.creep.plates.hem) : new Color().setRGB(0.02, 0.017, 0.016) },
      uPlates: { value: look.creep.plates?.rough ?? 0.82 },
    };
    const raw = new WebGLRenderTarget(w, h, { ...exact, count: 2 });
    raw.textures[1].type = UnsignedByteType;
    paint(renderer, raw, GROUND, uniforms);
    const [height, colour] = raw.textures;
    const tone = new WebGLRenderTarget(w, h, { ...smooth, anisotropy: 4 });
    paint(renderer, tone, COPY, { uFrom: { value: colour } });
    const relief = new WebGLRenderTarget(w, h, { ...smooth, anisotropy: 4 });
    const flat = Math.sqrt(SUN.x ** 2 + SUN.z ** 2);
    paint(renderer, relief, RELIEF, {
      uHeight: { value: height },
      uUnit: { value: new Vector2(perUnit / w, perUnit / h) },
      // The way to the sun over the ground, and the size of a step.
      uSun: { value: { x: SUN.x / flat, y: SUN.z / flat, z: Math.max(0.012, 1 / perUnit) } },
      uDeep: { value: 0.12 },
    });
    raw.dispose();
    mine.push(tone, relief);
    return [tone.texture, relief.texture];
  };
  const near = make(nearArea, sharp);
  const far = make(farArea, sharp / 5);

  const spots: { at: Vector4; tint: Color }[] = map.cells.flatMap((cell, i) =>
    CELL_LIGHT[cell] ? [{ at: new Vector4(worldX(map, i % map.width), worldZ(map, Math.floor(i / map.width)), 1.1, 0.5), tint: new Color(CELL_LIGHT[cell]) }] : [],
  );
  for (const d of map.deposits) spots.push({ at: new Vector4(worldX(map, d.x), worldZ(map, d.y), 1.05, 0.5), tint: new Color(0x25d6b0) });
  const from = map.path[0];
  const to = map.path.at(-1)!;
  spots.push({ at: new Vector4(worldX(map, from.x), worldZ(map, from.y), 2.6, 0.5), tint: new Color(look.nest.glow) });
  spots.push({ at: new Vector4(worldX(map, to.x), worldZ(map, to.y), 2.3, 0.45), tint: new Color(0x4fd9ff) });
  spots.length = Math.min(32, spots.length);
  const glowHalf = new Vector2(half.x + GLOW_REACH, half.y + GLOW_REACH);
  const glow = new WebGLRenderTarget(Math.round(glowHalf.x * 12), Math.round(glowHalf.y * 12), { ...smooth, type: exact.type });
  paint(renderer, glow, GLOW, {
    ...about,
    uNear: { value: near[1] },
    uFar: { value: far[1] },
    uArea: { value: new Vector4(...centred(glowHalf.x, glowHalf.y)) },
    uNearArea: { value: new Vector4(...nearArea) },
    uFarArea: { value: new Vector4(...farArea) },
    uVein: { value: new Color(look.creep.vein).multiplyScalar(look.creep.shine) },
    uMelt: { value: new Color(1.5, 0.26, 0.03).multiplyScalar(1.5) },
    uSpots: { value: Array.from({ length: 32 }, (_, i) => spots[i]?.at ?? new Vector4(0, 0, 1, 0)) },
    uTints: { value: Array.from({ length: 32 }, (_, i) => spots[i]?.tint ?? new Color(0)) },
    uCount: { value: spots.length },
  });
  mine.push(glow);
  return {
    near,
    far,
    nearHalf: new Vector2(nearArea[2], nearArea[3]),
    farHalf: new Vector2(farArea[2], farArea[3]),
    glow: glow.texture,
    glowHalf,
    dispose: () => mine.forEach((t) => t.dispose()),
  };
}
