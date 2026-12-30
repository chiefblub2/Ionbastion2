import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  MeshDepthMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Path,
  Quaternion,
  RGBADepthPacking,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  Texture,
  ShaderChunk,
  Vector4,
  type IUniform,
  type WebGLRenderer,
  type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { type Skin, layerOf, skinTextures } from "./bake";
import { noiseTexture } from "./noise";
import { shared } from "./shared";

export interface Finish {
  color: number;
  metal?: number;
  rough?: number;
  /** Own light, as a multiple of the colour. Above about 1 it blooms. */
  glow?: number;
  /** What it is made of; follows from the metal when absent. */
  skin?: Skin;
  /** How often the surface repeats per unit. */
  grain?: number;
}

const skinOf = ({ skin, metal = 0 }: Finish): Skin => skin ?? (metal >= 0.5 ? "metal" : metal > 0 ? "paint" : "rock");
const GRAIN: Record<Skin, number> = { concrete: 0.8, soil: 0.8, moss: 0.9, rock: 0.75, flesh: 1.5, crust: 1.4, metal: 1.1, chitin: 1.9, paint: 1.1 };
/** Bevels and rods thinner than this lose their paint first. */
const WORN = 0.032;

export interface Placement {
  at?: [number, number, number];
  rot?: [number, number, number];
  scale?: number | [number, number, number];
  /** Animation weights of a vertex (already placed): stride phase, forward swing, lift, jaw spread. */
  limb?: (p: Vector3) => [number, number, number, number];
}

/** Triangles share equal corners, so the graphics card works each one out once. */
function weld(g: BufferGeometry) {
  const from = Object.values(g.attributes) as BufferAttribute[];
  const bits = from.map((a) => new Uint32Array(a.array.buffer));
  const count = from[0].count;
  const slots = new Int32Array(2 ** Math.ceil(Math.log2(count * 2 + 2))).fill(-1);
  const index = new Uint32Array(count);
  const kept: number[] = [];
  const same = (a: number, b: number) => bits.every((d, k) => { const n = from[k].itemSize; for (let o = 0; o < n; o++) if (d[a * n + o] !== d[b * n + o]) return false; return true; });
  for (let i = 0; i < count; i++) {
    let h = 2166136261;
    for (let k = 0; k < bits.length; k++) for (let n = from[k].itemSize, o = 0; o < n; o++) h = Math.imul(h ^ bits[k][i * n + o], 16777619);
    let slot = (h ^ (h >>> 15)) & (slots.length - 1);
    while (slots[slot] >= 0 && !same(kept[slots[slot]], i)) slot = (slot + 1) & (slots.length - 1);
    if (slots[slot] < 0) slots[slot] = kept.push(i) - 1;
    index[i] = slots[slot];
  }
  for (const [name, a] of Object.entries(g.attributes) as [string, BufferAttribute][]) {
    const n = a.itemSize;
    const out = new Float32Array(kept.length * n);
    kept.forEach((i, to) => out.set((a.array as Float32Array).subarray(i * n, i * n + n), to * n));
    g.setAttribute(name, new BufferAttribute(out, n));
  }
  g.setIndex(new BufferAttribute(kept.length < 65536 ? new Uint16Array(index) : index, 1));
}

/** Collects shapes with their finish into one geometry, so a whole model is a single draw call. */
export class Parts {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private surf: number[] = [];
  private limb: number[] = [];
  /** Place on the surface (two), its layer, and how exposed an edge is. */
  private skin: number[] = [];

  add(source: BufferGeometry, finish: Finish, place: Placement = {}) {
    const g = source.index ? source.toNonIndexed() : source;
    const s = place.scale ?? 1;
    const m = new Matrix4().compose(
      new Vector3(...(place.at ?? [0, 0, 0])),
      new Quaternion().setFromEuler(new Euler(...(place.rot ?? [0, 0, 0]))),
      typeof s === "number" ? new Vector3(s, s, s) : new Vector3(...s),
    );
    const p = new Vector3();
    const n = new Vector3();
    const c = new Color(finish.color);
    const normals = m.clone().invert().transpose();
    const flip = m.determinant() < 0;
    const count = g.attributes.position.count;
    const skin = skinOf(finish);
    const layer = layerOf(skin);
    const grain = finish.grain ?? GRAIN[skin];
    // Neighbouring parts must not repeat each other.
    const shift = this.position.length * 0.0137;
    for (let i = 0; i < count; i++) {
      // A mirrored part needs its winding turned back.
      const v = flip ? i - (i % 3) + (2 - (i % 3)) : i;
      p.fromBufferAttribute(g.attributes.position, v).applyMatrix4(m);
      n.fromBufferAttribute(g.attributes.normal, v).transformDirection(normals);
      this.position.push(p.x, p.y, p.z);
      this.normal.push(n.x, n.y, n.z);
      this.color.push(c.r, c.g, c.b);
      this.surf.push(finish.metal ?? 0, finish.rough ?? 0.6, finish.glow ?? 0);
      this.limb.push(...(place.limb?.(p) ?? [0, 0, 0, 0]));
    }
    for (let i = this.position.length - count * 3; i < this.position.length; i += 9) this.wrap(i, grain, layer, shift);
    return this;
  }

  /** Lays the surface onto one triangle from the side it faces most, and finds out whether it belongs to an edge. */
  private wrap(i: number, grain: number, layer: number, shift: number) {
    const [a, b, c] = [0, 3, 6].map((o) => new Vector3().fromArray(this.position, i + o));
    const face = b.clone().sub(a).cross(c.clone().sub(a));
    const doubled = face.length();
    const [x, y, z] = [Math.abs(face.x), Math.abs(face.y), Math.abs(face.z)];
    const [u, v] = y >= x && y >= z ? [0, 2] : x > z ? [2, 1] : [0, 1];
    const sides = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)];
    const long = Math.max(...sides);
    // The turn of the normals over a side gives the radius of the curve it lies on.
    const n = [0, 3, 6].map((o) => new Vector3().fromArray(this.normal, i + o));
    const radius = Math.min(...sides.map((s, k) => s / Math.max(1e-6, n[k].distanceTo(n[(k + 1) % 3]))));
    const strip = long > 0 && doubled / long < WORN * 0.55 && long > (doubled / long) * 2.2;
    const edge = radius < WORN || strip ? 1 : 0;
    for (const o of [0, 3, 6]) this.skin.push(this.position[i + o + u] * grain + shift, this.position[i + o + v] * grain + shift * 0.7, layer, edge);
  }

  /** The same part several times around the vertical axis. */
  around(count: number, source: BufferGeometry, finish: Finish, place: Placement & { radius: number; start?: number }) {
    for (let i = 0; i < count; i++) {
      const a = (place.start ?? 0) + (i / count) * Math.PI * 2;
      const [x, y, z] = place.at ?? [0, 0, 0];
      const spin = new Quaternion().setFromEuler(new Euler(0, -a, 0));
      const own = new Quaternion().setFromEuler(new Euler(...(place.rot ?? [0, 0, 0])));
      const e = new Euler().setFromQuaternion(spin.multiply(own));
      const r = place.radius + x;
      this.add(source, finish, {
        ...place,
        at: [Math.cos(a) * r - Math.sin(a) * z, y, Math.sin(a) * r + Math.cos(a) * z],
        rot: [e.x, e.y, e.z],
      });
    }
    return this;
  }

  /** How many corners it has so far: what is added later starts there. */
  get length() {
    return this.position.length / 3;
  }

  /** The largest value over all corners, such as how far it reaches in a direction. */
  reach(of: (x: number, y: number, z: number) => number) {
    let most = 0;
    for (let i = 0; i < this.position.length; i += 3) most = Math.max(most, of(this.position[i], this.position[i + 1], this.position[i + 2]));
    return most;
  }

  /** Moves every corner, as when something is made shorter. */
  reshape(axis: 0 | 1 | 2, move: (v: number) => number) {
    for (let i = axis; i < this.position.length; i += 3) this.position[i] = move(this.position[i]);
    return this;
  }

  /** Two narrower ones side by side (or, along axis 1, on top of each other) in place of what is here. */
  double(apart: number, squeeze: number, axis: 1 | 2 = 2) {
    const { position, normal, color, surf, limb, skin } = this;
    for (const list of [position, normal, color, surf, limb, skin]) for (const v of list.slice()) list.push(v);
    for (let i: number = axis; i < position.length; i += 3) position[i] = position[i] * squeeze + (i < position.length / 2 ? apart : -apart);
    return this;
  }

  /** Turned half round, front to back. */
  half() {
    for (const list of [this.position, this.normal]) for (let i = 0; i < list.length; i += 3) {
      list[i] *= -1;
      list[i + 2] *= -1;
    }
    return this;
  }

  /** Everything of another one, moved. */
  join(other: Parts, at: [number, number, number]) {
    for (const key of ["position", "normal", "color", "surf", "limb", "skin"] as const) for (const v of other[key]) this[key].push(v);
    for (let i = this.position.length - other.position.length; i < this.position.length; i++) this.position[i] += at[i % 3];
    return this;
  }

  /** Only what lies between two lengths. */
  slice(from: number, to: number) {
    const part = new Parts();
    for (const [key, n] of [["position", 3], ["normal", 3], ["color", 3], ["surf", 3], ["limb", 4], ["skin", 4]] as const) part[key] = this[key].slice(from * n, to * n);
    return part;
  }

  /** `faceted`: hard faces instead of the normals of the shapes. */
  build(faceted = false) {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(this.color), 3));
    g.setAttribute("surf", new BufferAttribute(new Float32Array(this.surf), 3));
    g.setAttribute("skin", new BufferAttribute(new Float32Array(this.skin), 4));
    if (this.limb.some((v) => v)) g.setAttribute("limb", new BufferAttribute(new Float32Array(this.limb), 4));
    if (faceted) g.computeVertexNormals();
    weld(g);
    g.computeBoundingSphere();
    return g;
  }
}

/* Shapes. Everything has bevels: edges that catch the light make simple forms read as built objects. */
export const box = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const cyl = (top: number, bottom: number, h: number, sides = 20) => new CylinderGeometry(top, bottom, h, sides);
export const ball = (r: number, detail = 16) => new SphereGeometry(r, detail, Math.ceil(detail * 0.7));
export const gem = (r: number, detail = 0) => new IcosahedronGeometry(r, detail);
export const ring = (r: number, tube: number, sides = 28) => new TorusGeometry(r, tube, 8, sides).rotateX(Math.PI / 2);
export const turned = (points: [number, number][], sides = 24) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), sides);
/** A bevelled plate with `sides` corners lying on y = 0; `hole` cuts a round opening. */
export function plate(radius: number, h: number, sides: number, bevel = 0.025, hole = 0) {
  const shape = new Shape();
  for (let i = 0; i < sides; i++) {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    const x = Math.cos(a) * (radius - bevel);
    const y = Math.sin(a) * (radius - bevel);
    if (i) shape.lineTo(x, y);
    else shape.moveTo(x, y);
  }
  shape.closePath();
  if (hole) shape.holes.push(new Path().absarc(0, 0, hole, 0, Math.PI * 2, true));
  return new ExtrudeGeometry(shape, { depth: h - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 24 })
    .rotateX(-Math.PI / 2)
    .translate(0, bevel, 0);
}
/** A side profile (x forward, y up) given a width; the usual way to shape armour. */
export function slab(points: [number, number][], width: number, bevel = 0.02) {
  const shape = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  return new ExtrudeGeometry(shape, { depth: Math.max(0.001, width - bevel * 2), bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 }).translate(
    0,
    0,
    -width / 2 + bevel,
  );
}
/** A tapering tube through points, for legs, roots and cables. */
export function limb(points: [number, number, number][], from: number, to: number, sides = 7, steps = 10) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const g = new TubeGeometry(curve, steps, 1, sides);
  const pos = g.attributes.position;
  const p = new Vector3();
  for (let i = 0; i <= steps; i++) {
    const c = curve.getPointAt(i / steps);
    const r = from + (to - from) * (i / steps);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      p.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, p.x, p.y, p.z);
    }
  }
  return g;
}

/** Seconds, shared by every shader. */
export const TIME = { value: 0 };

type Motion = "none" | "pulse" | "limb" | "sway";

const black = new Texture();
/** What the landscape does to everything in it. The view of a mission sets the values. */
export const WORLD = {
  uTime: TIME,
  uTone: { value: black as Texture },
  uRelief: { value: black as Texture },
  uNoise: { value: undefined as Texture | undefined },
  /** Light that comes from the ground: veins, molten rock, deposits. Seen from above. */
  uGlow: { value: black as Texture },
  /** The same for lights that flare and flicker, painted anew for every picture. */
  uFlash: { value: black as Texture },
  /** Half the size of that picture, its strength, and the strength of light patches under the canopy. */
  uSpan: { value: new Vector4(1, 1, 0, 0) },
  uMist: { value: new Color() },
  /** Mist: how thick, up to which height, and how much of it lies on the board. */
  uVeil: { value: new Vector4(0, 1, 0, 0) },
  uHalf: { value: new Vector2(1, 1) },
  /** The glow in which aliens dissolve. */
  uIchor: { value: new Color() },
  /** The colour of what slows aliens here: every builder has another way. */
  uSlow: { value: new Color() },
};

/** Gives every material its surfaces. Paints them the first time. */
export function useSkins(renderer: WebGLRenderer, size: number) {
  const { tone, relief } = skinTextures(renderer, size);
  WORLD.uTone.value = tone;
  WORLD.uRelief.value = relief;
  return { tone, relief };
}

/** Declares what `glowAt` and `haze` need. Call it for every material in the scene. */
const AIR = /* glsl */ `
uniform float uTime; uniform sampler2D uNoise; uniform sampler2D uGlow; uniform sampler2D uFlash; uniform vec4 uSpan; uniform vec3 uMist; uniform vec4 uVeil; uniform vec2 uHalf;
varying vec3 vPlace;
vec3 glowAt(vec2 w){ vec2 p = w / uSpan.xy * .5 + .5; return (texture2D(uGlow, p).rgb + texture2D(uFlash, p).rgb) * uSpan.z; }
float canopy(vec2 w){ vec4 n = textureLod(uNoise, w * .021 + vec2(uTime * .004, uTime * .0025), 0.); return mix(1., smoothstep(.38, .6, n.r * .6 + n.g * .4) * 1.1 + .1, uSpan.w); }`;

/** Light patches, light from the ground, and mist. `ground`: the material is the ground itself. */
export function atmosphere(shader: { uniforms: Record<string, IUniform>; vertexShader: string; fragmentShader: string }, ground = false) {
  WORLD.uNoise.value ??= noiseTexture();
  Object.assign(shader.uniforms, WORLD);
  shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPlace;").replace(
    "#include <project_vertex>",
    /* glsl */ `#include <project_vertex>
    {
      vec4 place = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        place = instanceMatrix * place;
      #endif
      vPlace = (modelMatrix * place).xyz;
    }`,
  );
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${AIR}`)
    // Only the sun, the first light, comes through the canopy.
    .replace(
      "#include <lights_fragment_begin>",
      ShaderChunk.lights_fragment_begin.replace(
        "getDirectionalLightInfo( directionalLight, directLight );",
        "getDirectionalLightInfo( directionalLight, directLight );\n\t\tif (UNROLLED_LOOP_INDEX == 0) directLight.color *= canopy(vPlace.xz);",
      ),
    )
    .replace(
      "#include <opaque_fragment>",
      /* glsl */ `
      vec3 lit;
      {
        ${
          ground
            ? "lit = glowAt(vPlace.xz);\n        outgoingLight += lit * diffuseColor.rgb * .8;"
            : `vec3 facing = inverseTransformDirection(normal, viewMatrix);
        // Sides and undersides catch it, more so close to the ground.
        float reach = exp(-max(0., vPlace.y + .1) * 1.5) * (.62 - .38 * facing.y);
        lit = glowAt(vPlace.xz + facing.xz * .55);
        outgoingLight += lit * (diffuseColor.rgb + .05) * reach * 2.6;`
        }
      }
      #include <opaque_fragment>`,
    )
    .replace(
      "#include <fog_fragment>",
      /* glsl */ `
      {
        vec2 w = vPlace.xz, away = max(vec2(0.), abs(w) - uHalf);
        float wild = smoothstep(0., 5., length(away));
        float low = clamp(1. - (vPlace.y + .16) / (uVeil.y * (.35 + .65 * wild)), 0., 1.);
        if (low > 0.) {
          vec4 puff = textureLod(uNoise, w * .03 + vec2(uTime * .0045, uTime * .002), 0.);
          float mist = clamp(low * smoothstep(.3, .72, puff.r * .6 + puff.a * .4) * uVeil.x * mix(uVeil.z, 1., wild), 0., .85);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uMist + lit * .32, mist);
        }
      }
      #include <fog_fragment>`,
    );
}

const MOVE: Record<Motion, { head: string; body: string }> = {
  none: { head: "", body: "" },
  // Living tissue swells and glows in a slow beat; what is still metal keeps its shape.
  pulse: { head: "", body: "transformed += normal * .009 * sin(uTime * 2.6 + position.y * 9.) * step(surf.x, .01);" },
  // `anim`: stride phase, stride strength, bite strength, death progress (negative: half there, without falling).
  limb: {
    head: "attribute vec4 limb; attribute vec4 anim; attribute vec3 flash; varying vec3 vFlash; varying float vDeath;",
    body: /* glsl */ `
      vFlash = flash; vDeath = abs(anim.w);
      float sink = max(0., anim.w);
      float stride = anim.x + limb.x;
      transformed.x += sin(stride) * limb.y * anim.y;
      transformed.y += max(0., cos(stride)) * limb.z * anim.y;
      transformed.z += limb.w * (.35 + .65 * abs(sin(uTime * 14.))) * anim.z;
      transformed.y += sin(anim.x * 2.) * .012 * anim.y * step(limb.z, .0001);
      transformed.y *= 1. - .75 * sink;
      transformed.xz *= 1. + .35 * sink;`,
  },
  sway: {
    head: "",
    body: /* glsl */ `
      #ifdef USE_INSTANCING
        vec3 root = instanceMatrix[3].xyz;
      #else
        vec3 root = modelMatrix[3].xyz;
      #endif
      float gust = sin(uTime * 1.1 + root.x * .6 + root.z * .4) + .5 * sin(uTime * 2.7 + root.x * 2.1);
      transformed.xz += vec2(.05, .03) * gust * position.y * position.y;`,
  },
};

/** The materials made here serve every view. */
function patch(material: Material, motion: Motion, shaded: boolean) {
  const move = MOVE[motion];
  const limbs = motion === "limb";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = TIME;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\nuniform float uTime;\n${shaded ? "attribute vec3 surf; attribute vec4 skin; varying vec3 vSurf; varying vec3 vObj; varying vec4 vSkin;" : ""}\n${move.head}`,
      )
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${shaded ? "vSurf = surf; vObj = position; vSkin = skin;" : ""}\n${move.body}`);
    if (!shaded) return;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vSurf; varying vec3 vObj; varying vec4 vSkin; uniform sampler2DArray uTone; uniform sampler2DArray uRelief;\n${limbs ? "uniform vec3 uIchor; uniform vec3 uSlow; varying vec3 vFlash; varying float vDeath;" : ""}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        float layer = floor(vSkin.z + .5);
        vec4 tone = texture(uTone, vec3(vSkin.xy, layer)), relief = texture(uRelief, vec3(vSkin.xy, layer));
        float plain = 1. - step(.01, vSurf.z);
        float stain = relief.b, rough = clamp(vSurf.y + (tone.a - .5) * 1.1, .05, 1.), metal = vSurf.x;
        vec3 worn = mix(vec3(1.), tone.rgb * 2. * mix(.35, 1., relief.a), plain);
        diffuseColor.rgb *= worn;
        ${
          limbs
            ? `// Ridges of a shell are rubbed pale.
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.9 + .035, plain * vSkin.w * smoothstep(.35, .7, stain));
        // Bare skin between the plates is wet.
        if (layer == ${layerOf("flesh").toFixed(1)}) rough *= .45;
        diffuseColor.rgb = mix(diffuseColor.rgb, uSlow * (.5 + stain), vFlash.y * .42);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.35, .55, .05), vFlash.z * smoothstep(.42, .66, stain) * .6);
        float gone = vDeath * 1.15 - stain; if (vDeath > .0 && gone > 0.) discard;`
            : `if (layer > 5.5) {
          // Paint leaves the edges first, then in flakes; bare steel shows below.
          float isPaint = step(7.5, layer), bare = plain * isPaint * max(vSkin.w * smoothstep(.36, .5, stain), smoothstep(.69, .71, stain));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .27, .28) * (.6 + .8 * tone.g), bare);
          metal = mix(metal, .9, bare); rough = mix(rough, .42, bare);
          float bright = plain * (1. - isPaint) * vSkin.w * smoothstep(.4, .75, tone.g);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 2.1 + .05, bright); rough = mix(rough, .28, bright);
          // Dust and mud climb up from the ground.
          float mud = plain * smoothstep(.2, .0, vObj.y - (tone.r - .5) * .22) * .75;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .062, .05) * (.6 + tone.g), mud);
          metal *= 1. - mud; rough = mix(rough, .92, mud);
        }`
        }`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `#include <normal_fragment_maps>
        {
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(vSkin.xy), uy = dFdy(vSkin.xy);
          vec3 a = cross(py, normal), b = cross(normal, px), t = a * ux.x + b * uy.x, s = a * ux.y + b * uy.y;
          float size = max(dot(t, t), dot(s, s));
          vec2 slope = (relief.xy * 2. - 1.) * plain * ${limbs ? "1.1" : "1.25"};
          if (size > 0.) normal = normalize(normal + (t * slope.x + s * slope.y) / sqrt(size));
        }`,
      )
      // Rough hides do not shimmer: ash and slag stay dull.
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>\n${limbs ? "material.iridescence *= smoothstep(.76, .66, vSurf.y); material.clearcoat *= smoothstep(.76, .66, vSurf.y);" : ""}`)
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        ${
          limbs
            ? `// Organs glow from within: deep in the middle, dark along their veins and rim, in a slow beat.
        float inward = abs(dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += vColor.rgb * vSurf.z * (.3 + .95 * inward * inward) * (1. - .62 * smoothstep(.5, .72, stain)) * (.88 + .2 * sin(uTime * 2.3 + vObj.x * 7.));`
            : `totalEmissiveRadiance += vColor.rgb * vSurf.z${motion === "pulse" ? " * (.75 + .35 * sin(uTime * 2.6 + vObj.y * 9.))" : ""};`
        }
        ${limbs ? "totalEmissiveRadiance += vec3(1., .75, .6) * vFlash.x * .3 + uSlow * uSlow * .22 * vFlash.y + vec3(.12, .26, .01) * vFlash.z * smoothstep(.5, .7, stain); if (vDeath > 0.) totalEmissiveRadiance += uIchor * smoothstep(-.09, 0., gone) * 3.;" : ""}`,
      );
    atmosphere(shader);
  };
  material.customProgramCacheKey = () => `${motion}-${shaded}`;
  return shared(material);
}

const standard = () => new MeshStandardMaterial({ vertexColors: true });

/** Built things and rocks. */
export const SOLID = patch(standard(), "none", true) as MeshStandardMaterial;
/** Alien tissue on hybrid towers. */
export const TISSUE = patch(standard(), "pulse", true) as MeshStandardMaterial;
/** Plants that move in the wind. */
export const PLANT = patch(standard(), "sway", true) as MeshStandardMaterial;
/** Aliens: chitin that shifts its colour with the angle. */
export const CHITIN = patch(
  new MeshPhysicalMaterial({
    vertexColors: true, iridescence: 0.85, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 420, clearcoat: 0.5,
    clearcoatRoughness: 0.35,
  }),
  "limb",
  true,
) as MeshPhysicalMaterial;
/** Shadows of moving aliens follow their legs. */
export const CHITIN_DEPTH = patch(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), "limb", false) as MeshDepthMaterial;

/**
 * Ore: dark glass. The eye looks through a side into cloudy light that is strongest at the foot; cracks catch it, edges shine.
 * `facet`: nearness to the left and right edge of a side, to its shoulder, and the height on the crystal.
 */
function glass() {
  const material = new MeshStandardMaterial({ color: 0x0d3a38, roughness: 0.2, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 facet; varying vec4 vFacet;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFacet = facet;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        varying vec4 vFacet;
        float cloud(vec3 q){ return texture2D(uNoise, q.xz * .55 + q.y * vec2(.31, -.22)).r * .6 + texture2D(uNoise, q.zy * 1.3 + q.x * .7).a * .4; }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        {
          vec3 face = inverseTransformDirection(normal, viewMatrix), eye = normalize(cameraPosition - vPlace);
          vec3 into = refract(-eye, face, .62);
          float near = cloud(vPlace + into * .05), deep = cloud(vPlace + into * .16 + 3.7);
          float foot = pow(1. - vFacet.w, 1.6), body = smoothstep(.36, .62, near * .45 + deep * .55);
          // Flaws: thin planes inside that light up where the light from the foot meets them.
          vec3 q = vPlace + into * .09; float flaw = abs(fract(dot(q, vec3(5.3, 8.1, -6.7)) + near * 1.4) - .5) * 2.;
          float edge = min(min(vFacet.x, vFacet.y), vFacet.z * 1.4);
          // Worn edges catch light in places only.
          float rim = smoothstep(.09, .0, edge) * smoothstep(.42, .62, cloud(vPlace * 2.3 + 1.3)), straight = max(0., dot(face, eye));
          vec3 light = mix(vec3(.01, .24, .23), vec3(.14, .9, .64), body * foot + foot * .25) * (.2 + body) * (.38 + foot * 3.1) * (.35 + .65 * straight);
          light += vec3(.35, .95, .75) * smoothstep(.13, .0, flaw) * (.12 + foot * .7) * body;
          light += vec3(.3, .72, .62) * rim * (.1 + .3 * foot);
          totalEmissiveRadiance += light;
        }`,
      );
    atmosphere(shader);
  };
  material.customProgramCacheKey = () => "glass";
  return shared(material);
}
export const GLASS = glass();
