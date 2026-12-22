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
  type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { shared } from "./shared";

export interface Finish {
  color: number;
  metal?: number;
  rough?: number;
  /** Own light, as a multiple of the colour. Above about 1 it blooms. */
  glow?: number;
}

export interface Placement {
  at?: [number, number, number];
  rot?: [number, number, number];
  scale?: number | [number, number, number];
  /** Animation weights of a vertex (already placed): stride phase, forward swing, lift, jaw spread. */
  limb?: (p: Vector3) => [number, number, number, number];
}

/** Collects shapes with their finish into one geometry, so a whole model is a single draw call. */
export class Parts {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private surf: number[] = [];
  private limb: number[] = [];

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
    return this;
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

  build() {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(this.color), 3));
    g.setAttribute("surf", new BufferAttribute(new Float32Array(this.surf), 3));
    if (this.limb.some((v) => v)) g.setAttribute("limb", new BufferAttribute(new Float32Array(this.limb), 4));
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

const NOISE = /* glsl */ `
float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

const MOVE: Record<Motion, { head: string; body: string }> = {
  none: { head: "", body: "" },
  // Living tissue swells and glows in a slow beat.
  pulse: { head: "", body: "transformed += normal * .009 * sin(uTime * 2.6 + position.y * 9.);" },
  // `anim`: stride phase, stride strength, bite strength, death progress.
  limb: {
    head: "attribute vec4 limb; attribute vec4 anim; attribute vec3 flash; varying vec3 vFlash; varying float vDeath;",
    body: /* glsl */ `
      vFlash = flash; vDeath = anim.w;
      float stride = anim.x + limb.x;
      transformed.x += sin(stride) * limb.y * anim.y;
      transformed.y += max(0., cos(stride)) * limb.z * anim.y;
      transformed.z += limb.w * (.35 + .65 * abs(sin(uTime * 14.))) * anim.z;
      transformed.y += sin(anim.x * 2.) * .012 * anim.y * step(limb.z, .0001);
      transformed.y *= 1. - .75 * anim.w;
      transformed.xz *= 1. + .35 * anim.w;`,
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
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = TIME;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\nuniform float uTime;\n${shaded ? "attribute vec3 surf; varying vec3 vSurf; varying vec3 vObj;" : ""}\n${move.head}`,
      )
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${shaded ? "vSurf = surf; vObj = position;" : ""}\n${move.body}`);
    if (!shaded) return;
    const limbs = motion === "limb";
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vSurf; varying vec3 vObj; uniform float uTime;\n${limbs ? "varying vec3 vFlash; varying float vDeath;" : ""}\n${NOISE}`,
      )
      // Grime and wear: large stains darken, fine grain breaks up the highlight.
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        float stain = vnoise(vObj * 7.) * .6 + vnoise(vObj * 19.) * .4;
        float grain = vnoise(vObj * 60.);
        diffuseColor.rgb *= mix(1., .55 + .7 * stain, step(vSurf.z, .01));
        ${limbs ? "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .8, .95) * (.5 + stain), vFlash.y * .42); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.35, .55, .05), vFlash.z * smoothstep(.5, .68, stain) * .6); float gone = vDeath * 1.15 - stain; if (vDeath > .0 && gone > 0.) discard;" : ""}`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(vSurf.y + (stain - .5) * .3 + (grain - .5) * .16, .06, 1.);")
      // Rough hides do not shimmer: ash and slag stay dull.
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>\n${limbs ? "material.iridescence *= smoothstep(.76, .66, vSurf.y); material.clearcoat *= smoothstep(.76, .66, vSurf.y);" : ""}`)
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vSurf.x;")
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += vColor.rgb * vSurf.z${motion === "pulse" ? " * (.75 + .35 * sin(uTime * 2.6 + vObj.y * 9.))" : ""};
        ${limbs ? "totalEmissiveRadiance += vec3(1., .75, .6) * vFlash.x * .3 + vec3(.05, .14, .2) * vFlash.y + vec3(.12, .26, .01) * vFlash.z * smoothstep(.6, .75, stain); if (vDeath > 0.) totalEmissiveRadiance += vec3(1., .3, .75) * smoothstep(-.14, 0., gone) * 3.;" : ""}`,
      );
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
  new MeshPhysicalMaterial({ vertexColors: true, iridescence: 0.85, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 420, clearcoat: 0.5, clearcoatRoughness: 0.35 }),
  "limb",
  true,
) as MeshPhysicalMaterial;
/** Shadows of moving aliens follow their legs. */
export const CHITIN_DEPTH = patch(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), "limb", false) as MeshDepthMaterial;
