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
  RedFormat,
  type WebGLRenderer,
} from "three";
import type { GameMap } from "../sim/types";
import { lookOf } from "./biome";
import { layerOf } from "./bake";
import { NERVE, paintGround } from "./ground";
import { fbm } from "./noise";
import { COPPER, DARK, ORANGE, PAINT, STEEL } from "./palette";
import { PATH_DEPTH, RAISED_HEIGHT, samplePath, worldX, worldZ } from "./space";
import type { Quality } from "./quality";
import { spike } from "./bodies/kit";
import { Parts, SOLID, WORLD, atmosphere, useSkins, ball, box, cyl, limb, plate, ring, turned } from "./surface";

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
  // The hive has walls, the open land only hills.
  const wall = map.biome === "hive" ? smoothstep(3.5, 9, out) * near * 4.5 : 0;
  return wall + rise * near * (ridge * ridge * 11 - 0.6) + (fbm(x * 0.8, z * 0.8, 9, 3) - 0.5) * 0.35 * smoothstep(0.2, 2, out);
}

/** Where the swarm's maw opens, and which way it faces. */
export function nestOf(map: GameMap) {
  const [{ x, y }, next] = map.path;
  const [dx, dy] = [next.x - x, next.y - y];
  return { at: { x: worldX(map, x) - dx * 0.25, z: worldZ(map, y) - dy * 0.25 }, turn: Math.atan2(-dy, dx) };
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
  const nest = nestOf(map).at;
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
      // The maw's flesh spreads far into the wild, but leaves the cells beside it free.
      const [px, pz] = [worldX(map, x), worldZ(map, y)];
      const [ax, az] = [px - nest.x, pz - nest.z];
      const lobes = 0.8 + 0.4 * fbm(px * 0.9 + 3, pz * 0.9 + 7, 51, 2);
      const spread = (1.05 + 1.7 * smoothstep(0, 1.3, outside(map, px, pz))) * lobes;
      data[k * 4] = half(Math.min(near[k], (0.66 * Math.sqrt(ax * ax + az * az)) / spread));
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

export interface Terrain {
  group: Group;
  /** Distance to the drawn path at a world point. */
  pathDistance: (x: number, z: number) => number;
  /** 1 while building: the cell grid lights up. */
  setBuild: (on: boolean) => void;
}

/** Heights on an even grid of four points per cell, for the painter of the surface. */
function hillTexture(map: GameMap, width: number, depth: number) {
  const [across, down] = [width * 4 + 1, depth * 4 + 1];
  const data = new Uint16Array(across * down);
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) data[j * across + i] = DataUtils.toHalfFloat(wildHeight(map, i / 4 - width / 2, j / 4 - depth / 2));
  const texture = new DataTexture(data, across, down, RedFormat, HalfFloatType);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Lines of the ground mesh along one side: close together on the board and just around it, wide apart towards the horizon. */
function lines(size: number, board: number) {
  const fine = board / 2 + 3;
  const wide = Math.ceil((size / 2 - fine) / 0.8);
  const outer = Array.from({ length: wide }, (_, i) => fine + ((size / 2 - fine) * (i + 1)) / wide);
  return [...outer.map((v) => -v).reverse(), ...Array.from({ length: fine * 8 + 1 }, (_, i) => i / 4 - fine), ...outer];
}

export function createTerrain(map: GameMap, renderer: WebGLRenderer, quality: Quality): Terrain {
  const look = lookOf(map);
  const { texture, at } = boardTexture(map);
  const size = { x: map.width + 56, z: map.height + 48 };
  const [xs, zs] = [lines(size.x, map.width), lines(size.z, map.height)];
  const geometry = new PlaneGeometry(size.x, size.z, xs.length - 1, zs.length - 1).rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const [x, z] = [xs[i % xs.length], zs[Math.floor(i / xs.length)]];
    pos.setXYZ(i, x, wildHeight(map, x, z), z);
  }
  const hills = hillTexture(map, size.x, size.z);
  const nest = nestOf(map).at;
  for (let i = 0; i < pos.count; i++) {
    const path = 1 - smoothstep(0.34, 0.6, at(pos.getX(i), pos.getZ(i)));
    const [dx, dz] = [pos.getX(i) - nest.x, pos.getZ(i) - nest.z];
    // The throat goes down below the maw.
    const throat = 1 - smoothstep(0.55, 0.85, Math.sqrt(dx * dx + dz * dz));
    pos.setY(i, pos.getY(i) * (1 - path) - PATH_DEPTH * path - throat * 1.6);
  }
  geometry.computeVertexNormals();
  const pictures = paintGround(renderer, map, look, useSkins(renderer, quality.skins), { texture, margin: MARGIN }, { texture: hills, width: size.x, depth: size.z }, quality.ground);
  hills.dispose();
  WORLD.uGlow.value = pictures.glow;
  WORLD.uSpan.value.set(pictures.glowHalf.x, pictures.glowHalf.y, 1, look.canopy);
  WORLD.uHalf.value.set(map.width / 2, map.height / 2);
  WORLD.uMist.value.set(look.mist.color);
  WORLD.uIchor.value.set(look.ichor.glow);
  WORLD.uVeil.value.set(look.mist.thick * quality.mist, look.mist.high, look.mist.board, 0);

  const build = { value: 0 };
  const material = new MeshStandardMaterial();
  material.addEventListener("dispose", () => {
    texture.dispose();
    pictures.dispose();
    WORLD.uSpan.value.z = 0;
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uBoard: { value: texture },
      uNear: { value: pictures.near[0] },
      uNearRelief: { value: pictures.near[1] },
      uFar: { value: pictures.far[0] },
      uFarRelief: { value: pictures.far[1] },
      uNearHalf: { value: pictures.nearHalf },
      uFarHalf: { value: pictures.farHalf },
      uLength: { value: map.path.length - 1 },
      uBuild: build,
      uVein: { value: new Color(look.creep.vein) },
      uCrust: { value: look.creep.crust },
      uCore: { value: look.creep.plates ? new Color(look.creep.plates.core) : new Color().setRGB(1, 0.22, 0.02) },
      uRain: { value: look.frozen ? 0 : look.wet },
    });
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform sampler2D uBoard; uniform sampler2D uNear; uniform sampler2D uNearRelief; uniform sampler2D uFar; uniform sampler2D uFarRelief; uniform sampler2DArray uTone; uniform sampler2DArray uRelief;
        uniform vec2 uNearHalf; uniform vec2 uFarHalf; uniform float uLength; uniform float uBuild; uniform vec3 uVein; uniform float uCrust; uniform vec3 uCore; uniform float uRain;`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `
        vec2 w = vPlace.xz, dx = dFdx(w), dy = dFdy(w), rim = uNearHalf - abs(w);
        float sharp = smoothstep(.0, .8, min(rim.x, rim.y));
        vec4 face = vec4(0.), form = vec4(0.);
        if (sharp > 0.) {
          vec2 uv = w / uNearHalf * .5 + .5, ux = dx / uNearHalf * .5, uy = dy / uNearHalf * .5;
          face += textureGrad(uNear, uv, ux, uy) * sharp; form += textureGrad(uNearRelief, uv, ux, uy) * sharp;
        }
        if (sharp < 1.) {
          vec2 uv = w / uFarHalf * .5 + .5, ux = dx / uFarHalf * .5, uy = dy / uFarHalf * .5;
          face += textureGrad(uFar, uv, ux, uy) * (1. - sharp); form += textureGrad(uFarRelief, uv, ux, uy) * (1. - sharp);
        }
        vec4 board = texture2D(uBoard, (w + uHalf + ${MARGIN.toFixed(1)}) / (uHalf * 2. + ${(MARGIN * 2).toFixed(1)}));
        // Grain below what the picture can hold.
        float wild = 1. - sharp, kind = wild > .5 && vPlace.y > .7 ? ${layerOf("rock").toFixed(1)} : ${layerOf("soil").toFixed(1)};
        vec4 fine = texture(uRelief, vec3(w * 1.9, kind)), dust = texture(uTone, vec3(w * 1.9, kind));
        float dry = smoothstep(.12, .3, face.a);
        diffuseColor.rgb = face.rgb * face.rgb * mix(1., .5 + dust.g, mix(1., .5, sharp) * dry) * form.a;`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = face.a;")
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `
        vec2 lean = (form.xy * 2. - 1.) * 1.43 + (fine.xy * 2. - 1.) * mix(.9, .3, sharp) * dry;
        // Standing water trembles.
        if (uRain > 0. && dry < 1.) lean += (texture2D(uNoise, w * .9 + uTime * .03).rg - texture2D(uNoise, w * .9 - uTime * .026).rg) * .12 * (1. - dry);
        normal = normalize(normal + (viewMatrix * vec4(lean.x, 0., lean.y, 0.)).xyz);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `
        bool own = board.r < 1.05 && all(lessThan(abs(w), uHalf + ${(MARGIN - 0.1).toFixed(1)}));
        if (own) {
          float pulse = pow(.5 + .5 * sin(board.g * uLength * .8 - uTime * 2.2), 6.);
          totalEmissiveRadiance += mix(uVein, uCore, form.z * form.z * .55 * uCrust) * form.z * (mix(.3, .55, uCrust) + pulse * 1.1);
        } else {
          float flow = texture2D(uNoise, w * .3 + vec2(uTime * .012, uTime * .008)).r;
          float heat = smoothstep(.12, 1., form.z) * (.4 + flow);
          totalEmissiveRadiance += mix(vec3(.8,.045,.0), vec3(1.5,.3,.03), smoothstep(.4, 1.1, heat)) * heat * 1.5;
        }
        vec2 q = abs(fract(w + uHalf) - .5);
        float line = smoothstep(.455, .47, max(q.x, q.y)) * smoothstep(.5, .485, max(q.x, q.y));
        float open = step(max(abs(w.x) - uHalf.x, abs(w.y) - uHalf.y), 0.) * board.b * smoothstep(.55, .7, board.r);
        totalEmissiveRadiance += vec3(.1, .6, .75) * line * open * uBuild * .55;`,
      );
    atmosphere(shader, true);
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
    if (cell === "nerve") {
      // A bare knot of nerves; its strands run out under the bone.
      parts.add(ball(0.3, 18), { color: 0x8a5a78, rough: 0.35, skin: "flesh" }, { at: [x, -0.05, z], scale: [1, 0.4, 1] });
      for (let k = 0; k < 9; k++) {
        const a = k * 0.698 + 0.2;
        const at = (r: number, y: number, bend: number): [number, number, number] => [x + Math.cos(a + bend) * r, y, z + Math.sin(a + bend) * r];
        parts.add(limb([at(0.02, 0.09, 0), at(0.2, 0.07, 0.25), at(0.34, 0.03, -0.1), at(0.47, 0.012, 0.12)], 0.026, 0.009, 5, 8), { color: NERVE, rough: 0.3, glow: 1.3 });
      }
      return;
    }
    if (cell === "ice") {
      // A coolant plate frozen over: splinters round a hexagon of clear ice.
      parts.add(plate(0.52, 0.06, 6, 0.02), DARK, { at: [x, -0.02, z] });
      parts.add(plate(0.42, 0.03, 6, 0.012), { color: 0x2f6fb8, rough: 0.07, glow: 0.5 }, { at: [x, 0.03, z] });
      parts.add(ring(0.44, 0.02, 6), STEEL, { at: [x, 0.05, z] });
      for (let k = 0; k < 10; k++) {
        const a = k * 0.628 + x;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const tall = 0.07 + (k % 3) * 0.045;
        parts.add(spike([x + c * 0.44, 0, z + s * 0.44], [x + c * 0.5, tall, z + s * 0.5], 0.035, 5, k), { color: 0xc4def2, rough: 0.14 });
      }
      return;
    }
    if (cell === "ruin") {
      // The floor of a buried hall: worn blocks around an inlay that still glows.
      const old = { color: 0xb59a72, rough: 0.85, skin: "concrete" as const };
      for (let k = 0; k < 4; k++) for (const t of [-1, 1]) {
        const a = k * Math.PI / 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const lift = ((k * 2 + t + 1) % 3) * 0.018;
        parts.add(box(0.2, 0.1 + lift, 0.42, 0.018), old, { at: [x + c * 0.37 - s * 0.2 * t, 0.02 + lift / 2, z + s * 0.37 + c * 0.2 * t], rot: [0, -a, 0] });
      }
      parts.add(box(0.54, 0.05, 0.54, 0.02), { ...old, color: 0x8a7252 }, { at: [x, 0.02, z] });
      parts.add(ring(0.19, 0.018, 24), { color: 0xffb648, rough: 0.35, metal: 0.4, glow: 0.8 }, { at: [x, 0.05, z] });
      for (let k = 0; k < 4; k++)
        parts.add(
          box(0.1, 0.02, 0.025, 0.006),
          { color: 0xffb648, rough: 0.35, metal: 0.4, glow: 0.8 },
          { at: [x + Math.cos(k * 1.571 + 0.785) * 0.1, 0.05, z + Math.sin(k * 1.571 + 0.785) * 0.1], rot: [0, -k * 1.571 - 0.785, 0] }
        );
      return;
    }
    if (cell !== "raised") return;
    if (map.biome === "hive") {
      // The end of a bone breaks through the floor, worn flat.
      const [bone, meat] = [{ color: 0xc4bcae, rough: 0.62, skin: "concrete" as const }, { color: 0x55272a, rough: 0.45, skin: "flesh" as const }];
      const top = RAISED_HEIGHT;
      parts.add(
        turned([[0.52, -0.05], [0.49, 0.05], [0.465, 0.15], [0.46, top - 0.08], [0.45, top - 0.03], [0.42, top], [0.34, top + 0.005], [0.31, top - 0.02], [0, top - 0.02]], 28),
        bone,
        { at: [x, 0, z] }
      );
      for (let k = 0; k < 9; k++) {
        const a = k * 0.698 + x;
        const at = (r: number, y: number, bend: number): [number, number, number] => [x + Math.cos(a + bend) * r, y, z + Math.sin(a + bend) * r];
        parts.add(limb([at(0.6, -0.04, 0), at(0.53, 0.05, 0.1), at(0.47, 0.12 + (k % 3) * 0.05, 0.05), at(0.455, 0.2 + (k % 3) * 0.05, 0.12)], 0.07, 0.012, 6, 6), meat);
      }
      return;
    }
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
