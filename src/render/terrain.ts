import {
  BufferAttribute,
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RGBAFormat,
  Color,
  HalfFloatType,
  DataUtils,
  Vector2,
} from "three";
import type { GameMap } from "../sim/types";
import { lookOf } from "./biome";
import { fbm, noiseTexture } from "./noise";
import { COPPER, DARK, ORANGE, PAINT, STEEL } from "./palette";
import { PATH_DEPTH, RAISED_HEIGHT, samplePath, worldX, worldZ } from "./space";
import { Parts, SOLID, TIME, box, cyl, plate, ring } from "./surface";

const MARGIN = 4;
const PIXELS = 10;
const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Distance from the board's edge, 0 inside. */
export const outside = (map: GameMap, x: number, z: number) => {
  const dx = Math.max(0, Math.abs(x) - map.width / 2);
  const dz = Math.max(0, Math.abs(z) - map.height / 2);
  return Math.sqrt(dx * dx + dz * dz);
};

/** Height of the wild ground around the board. */
export function wildHeight(map: GameMap, x: number, z: number) {
  const out = outside(map, x, z);
  if (!out) return 0;
  const rise = smoothstep(0.4, 9, out);
  const ridge = fbm(x * 0.11 + 40, z * 0.11 + 40, 5, 5);
  // Lower towards the viewer, so the near edge never hides the board.
  const near = z > map.height / 2 ? 0.25 : 1;
  return rise * near * (ridge * ridge * 11 - 0.6) + (fbm(x * 0.8, z * 0.8, 9, 3) - 0.5) * 0.35 * smoothstep(0.2, 2, out);
}

/** Per pixel: distance to the path, along the path, floor plates, open soil. */
function boardTexture(map: GameMap) {
  const w = (map.width + MARGIN * 2) * PIXELS;
  const h = (map.height + MARGIN * 2) * PIXELS;
  const samples = samplePath(map);
  const total = samples.at(-1)!.d;
  const data = new Uint16Array(w * h * 4);
  const half = DataUtils.toHalfFloat;
  const near = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = (i + 0.5) / PIXELS - MARGIN - 0.5;
      const y = (j + 0.5) / PIXELS - MARGIN - 0.5;
      let best = 99;
      let along = 0;
      for (const p of samples) {
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < best) {
          best = d;
          along = p.d;
        }
      }
      const cx = Math.round(x);
      const cy = Math.round(y);
      const inside = cx >= 0 && cy >= 0 && cx < map.width && cy < map.height;
      const cell = inside ? map.cells[cy * map.width + cx] : "rock";
      const k = j * w + i;
      near[k] = Math.sqrt(best);
      data[k * 4] = half(near[k]);
      data[k * 4 + 1] = half(along / total);
      data[k * 4 + 2] = half(cell === "rock" || cell === "deposit" ? 0 : 1);
      data[k * 4 + 3] = half(cell === "deposit" ? 1 : 0);
    }
  }
  const texture = new DataTexture(data, w, h, RGBAFormat, HalfFloatType);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  const at = (x: number, z: number) => {
    const i = Math.floor((x + map.width / 2 + MARGIN) * PIXELS);
    const j = Math.floor((z + map.height / 2 + MARGIN) * PIXELS);
    return i < 0 || j < 0 || i >= w || j >= h ? 99 : near[j * w + i];
  };
  return { texture, at };
}

const GROUND = /* glsl */ `
uniform float uTime; uniform sampler2D uNoise; uniform sampler2D uBoard; uniform vec2 uHalf; uniform float uLength; uniform float uBuild;
uniform vec3 uSoil[2]; uniform vec3 uSlab[2]; uniform vec3 uCover[2]; uniform vec3 uRock[2]; uniform float uLava; uniform vec3 uCreep[2]; uniform vec3 uVein; uniform float uCrust;
varying vec3 vWorld;
vec4 board(vec2 w){ return texture2D(uBoard, (w + uHalf + ${MARGIN.toFixed(1)}) / (uHalf * 2. + ${(MARGIN * 2).toFixed(1)})); }
float outsideBoard(vec2 w){ vec2 d = max(vec2(0.), abs(w) - uHalf); return length(d); }
struct Ground { float height; float slab; float moss; float creep; float vein; float seam; float along; float deposit; float crack; float lava; float ash; };
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
/** Distance to the seam between two broken plates, and a number per plate. */
vec2 plates(vec2 p){
  vec2 i = floor(p), f = fract(p), near; float a = 8., b = 8., id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)), h = h22(i + o), r = o + h - f; float d = dot(r, r);
    if (d < a) { a = d; near = r; id = h.x; }
  }
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)), r = o + h22(i + o) - f, q = r - near;
    if (dot(q, q) > .0001) b = min(b, dot(.5 * (near + r), normalize(q)));
  }
  return vec2(b, id);
}
Ground ground(vec2 w){
  Ground g;
  vec4 a = texture2D(uNoise, w * .035), b = texture2D(uNoise, w * .13 + .37), c = texture2D(uNoise, w * .55), f = texture2D(uNoise, w * 1.9);
  vec4 d = board(w);
  float out_ = outsideBoard(w);
  float inside = smoothstep(.35, .0, out_ + (b.r - .5) * .7);
  vec2 cell = abs(fract(w + uHalf) - .5);
  float edge = max(cell.x, cell.y);
  g.seam = smoothstep(.462, .49, edge) ;
  g.crack = smoothstep(.35, .8, b.b) * smoothstep(.45, .6, a.g);
  g.slab = d.b * inside * smoothstep(.66, .5, a.r * .45 + b.g * .55 + g.seam * .07);
  g.moss = smoothstep(.44, .62, a.g * .45 + b.a * .35 + c.r * .2 + g.seam * .13 * g.slab);
  float reach = d.r + (b.r - .5) * .42 + (c.g - .5) * .18;
  g.creep = smoothstep(.74, .5, reach) * step(out_, 2.5);
  g.vein = smoothstep(.3, .95, texture2D(uNoise, w * .21 + .11).b) * g.creep;
  float crust = 0.;
  g.ash = 0.;
  if (uCrust > 0. && reach < 1.4) {
    vec2 p = plates(w * 2.1 + (b.rg - .5) * .9);
    crust = smoothstep(.015, .09, p.x) * (.5 + .5 * p.y);
    // Not every seam is open: heat gathers where the plates have broken apart.
    g.vein = smoothstep(.03 + c.g * .11, .0, p.x) * smoothstep(.42, .66, texture2D(uNoise, w * .27 + .11).r + smoothstep(.5, .1, d.r) * .13) * g.creep;
    g.ash = smoothstep(1.15, .72, reach) * (1. - g.creep) * step(out_, 2.5);
  }
  // Molten rock: wide rivers in the wild, thin seams between the plates.
  g.lava = 0.;
  if (uLava > 0.) {
    float river = texture2D(uNoise, w * .045 + .23).b, thread = texture2D(uNoise, w * .16 + .61).b;
    float wild = smoothstep(.2, 1.6, out_ + (b.r - .5));
    g.lava = max(smoothstep(.7, .95, river + (c.r - .5) * .22) * wild, smoothstep(.72, .97, thread + (c.g - .5) * .2) * mix(.55 * (1. - g.slab * .75), .8, wild)) * (1. - g.creep) * (1. - d.a) * uLava * smoothstep(.75, 1.5, d.r);
  }
  g.along = d.g;
  g.deposit = d.a * inside;
  float slabH = (1. - g.seam) * .5 - g.crack * .35 + f.r * .12;
  float soilH = c.r * .9 + f.g * .5;
  g.height = mix(soilH, slabH, g.slab) + g.moss * (.25 + f.a * .7);
  g.height = mix(g.height, uCrust > 0. ? crust * 1.5 + c.g * .5 + f.r * .3 : .5 + c.g * .9 + g.vein * 1.1 + f.r * .15, g.creep);
  g.height = mix(g.height, .1, g.lava);
  return g;
}`;

export interface Terrain {
  group: Group;
  /** Distance to the drawn path at a world point. */
  pathDistance: (x: number, z: number) => number;
  /** 1 while building: the cell grid lights up. */
  setBuild: (on: boolean) => void;
}

export function createTerrain(map: GameMap): Terrain {
  const look = lookOf(map);
  const { texture, at } = boardTexture(map);
  const size = { x: map.width + 56, z: map.height + 48 };
  const geometry = new PlaneGeometry(size.x, size.z, size.x * 4, size.z * 4).rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const path = 1 - smoothstep(0.34, 0.6, at(x, z));
    pos.setY(i, wildHeight(map, x, z) * (1 - path) - PATH_DEPTH * path);
  }
  geometry.computeVertexNormals();
  const build = { value: 0 };
  const material = new MeshStandardMaterial();
  material.addEventListener("dispose", () => texture.dispose());
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: TIME,
      uNoise: { value: noiseTexture() },
      uBoard: { value: texture },
      uHalf: { value: new Vector2(map.width / 2, map.height / 2) },
      uLength: { value: map.path.length - 1 },
      uBuild: build,
      ...Object.fromEntries((["soil", "slab", "cover", "rock"] as const).map((k) => [`u${k[0].toUpperCase()}${k.slice(1)}`, { value: look[k].map((c) => new Color(c)) }])),
      uLava: { value: look.lava },
      uCreep: { value: look.creep.ground.map((c) => new Color(c)) },
      uVein: { value: new Color(look.creep.vein) },
      uCrust: { value: look.creep.crust },
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWorld;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWorld = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${GROUND}`)
      .replace(
        "#include <color_fragment>",
        /* glsl */ `
        vec2 w = vWorld.xz;
        Ground g = ground(w);
        vec4 fine = texture2D(uNoise, w * .8);
        vec4 broad = texture2D(uNoise, w * .02);
        
        vec3 soil = mix(uSoil[0], uSoil[1], fine.r);
        vec3 slab = mix(uSlab[0], uSlab[1], fine.g) * mix(1., .72, g.seam) * (1. - g.crack * .55);
        vec3 moss = mix(uCover[0], uCover[1], fine.a * .7 + broad.g * .4);
        vec3 rock = mix(uRock[0], uRock[1], fine.r);
        vec3 col = mix(soil, slab, g.slab);
        col = mix(col, moss, g.moss * mix(1., .8, g.slab));
        col = mix(col, rock, smoothstep(.5, 1.6, vWorld.y) * smoothstep(.62, .4, fine.a + broad.r * .3));
        vec3 creep = mix(uCreep[0], uCreep[1], fine.g);
        col = mix(col, vec3(.17,.155,.15) * (.6 + fine.r * .7), g.ash * smoothstep(.3, .6, fine.a) * .75);
        col = mix(col, creep, g.creep);
        col = mix(col, col * .45 + vec3(.01,.05,.045), g.deposit * .7);
        col = mix(col, vec3(.02,.008,.006), smoothstep(.05, .4, g.lava));
        diffuseColor.rgb = col;`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "float roughnessFactor = mix(mix(.95, .68 + fine.r * .25, g.slab * (1. - g.moss)), mix(.3, .55, uCrust) + fine.r * .35, g.creep);",
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `
        float e = .025;
        float hx = ground(w + vec2(e, 0.)).height - g.height, hz = ground(w + vec2(0., e)).height - g.height;
        vec3 tilt = vec3(-hx, 0., -hz) / e * mix(.055, .1, g.creep);
        normal = normalize(normal + (viewMatrix * vec4(tilt, 0.)).xyz);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `
        if (g.lava > 0.) {
          float flow = texture2D(uNoise, w * .3 + vec2(uTime * .012, uTime * .008)).r;
          float heat = smoothstep(.25, 1., g.lava) * (.45 + flow);
          totalEmissiveRadiance += mix(vec3(.8,.045,.0), vec3(1.5,.3,.03), smoothstep(.4, 1.15, heat)) * heat * 1.35;
        }
        float pulse = pow(.5 + .5 * sin(g.along * uLength * .8 - uTime * 2.2), 6.);
        totalEmissiveRadiance += uVein * g.vein * (mix(.16, .55, uCrust) + pulse * mix(.75, 1.9, uCrust));
        vec2 q = abs(fract(w + uHalf) - .5);
        float line = smoothstep(.455, .47, max(q.x, q.y)) * smoothstep(.5, .485, max(q.x, q.y));
        float open = step(outsideBoard(w), 0.) * board(w).b * (1. - g.creep);
        totalEmissiveRadiance += vec3(.1, .6, .75) * line * open * uBuild * .55;`,
      );
  };
  const ground = new Mesh(geometry, material);
  ground.receiveShadow = true;
  const group = new Group();
  group.add(ground, platforms(map));
  return { group, pathDistance: at, setBuild: (on) => void (build.value = on ? 1 : 0) };
}

/** Raised cells: old colony landing pads. Vents: a grate over a hot shaft. */
function platforms(map: GameMap) {
  const parts = new Parts();
  map.cells.forEach((cell, i) => {
    const x = worldX(map, i % map.width);
    const z = worldZ(map, Math.floor(i / map.width));
    if (cell === "vent") {
      parts.add(plate(0.62, 0.06, 4, 0.02, 0.33), DARK, { at: [x, -0.02, z] });
      parts.add(cyl(0.33, 0.33, 0.01, 24), { color: 0xff4a10, glow: 1.5 }, { at: [x, 0.005, z] });
      parts.add(ring(0.34, 0.025, 28), COPPER, { at: [x, 0.045, z] });
      for (const d of [-0.2, -0.1, 0, 0.1, 0.2]) parts.add(box(0.035, 0.03, 2 * Math.sqrt(0.33 ** 2 - d ** 2), 0.008), STEEL, { at: [x + d, 0.045, z] });
      for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) parts.add(box(0.12, 0.05, 0.12, 0.012), ORANGE, { at: [x + dx * 0.4, 0.035, z + dz * 0.4] });
      return;
    }
    if (cell !== "raised") return;
    const h = RAISED_HEIGHT;
    parts.add(box(0.98, h - 0.05, 0.98, 0.05), DARK, { at: [x, (h - 0.05) / 2 - 0.02, z] });
    parts.add(plate(0.67, 0.09, 4, 0.03), STEEL, { at: [x, h - 0.09, z] });
    parts.add(plate(0.52, 0.02, 8, 0.008), { ...PAINT, color: 0x5d676b }, { at: [x, h - 0.012, z] });
    for (const [dx, dz, turn] of [[0, 0.495, 0], [0, -0.495, 0], [0.495, 0, Math.PI / 2], [-0.495, 0, Math.PI / 2]]) {
      parts.add(box(0.34, 0.12, 0.03, 0.01), ORANGE, { at: [x + dx, h * 0.48, z + dz], rot: [0, turn, 0] });
      parts.add(box(0.08, h - 0.08, 0.05, 0.015), STEEL, { at: [x + dx + (dz ? 0.3 : 0), h * 0.45, z + dz + (dz ? 0 : 0.3)], rot: [0, turn, 0] });
      parts.add(box(0.08, h - 0.08, 0.05, 0.015), STEEL, { at: [x + dx - (dz ? 0.3 : 0), h * 0.45, z + dz - (dz ? 0 : 0.3)], rot: [0, turn, 0] });
    }
  });
  const mesh = new Mesh(parts.build(), SOLID);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
