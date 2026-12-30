import {
  AdditiveBlending,
  Color,
  DoubleSide,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NormalBlending,
  OrthographicCamera,
  PlaneGeometry,
  Group,
  Scene,
  ShaderMaterial,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import type { Hardship } from "../sim/types";
import type { BiomeLook } from "./biome";
import { hash01, noiseTexture } from "./noise";
import { WORLD } from "./surface";

/** Cold and dust, as light and as a cloud. */
const GUST: Record<Hardship, { light: number; body: number }> = { cold: { light: 0x9db4ff, body: 0xc4d4e6 }, dust: { light: 0xe0a860, body: 0xb08a5c } };

const DARKNESS = WORLD.uFlash.value;
/** Render-only seconds; stops with the pause. */
const CLOCK = { value: 0 };
/** Height at which sparks and splinters land. */
const FLOOR = ".03";

interface Look {
  additive: boolean;
  order: number;
  /** Lies on the ground, over what is painted there. */
  flat?: boolean;
  vertex: string;
  fragment: string;
}

/** A ring buffer of quads that live in their shader: writing one is all the script ever does, and all of them are one draw call. */
class Pool {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private next = 0;
  private attrs: InstancedBufferAttribute[];

  /** `layout`: name and size of each attribute. The first is `life`, whose first number is the time of birth. */
  constructor(private capacity: number, private layout: [string, number][], { additive, order, flat, vertex, fragment }: Look) {
    const g = new InstancedBufferGeometry();
    const quad = new PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute("position", quad.attributes.position);
    this.attrs = layout.map(([name, size], i) => {
      const a = new InstancedBufferAttribute(new Float32Array(capacity * size), size);
      if (!i) a.array.fill(-1000);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = capacity;
    const inputs = layout.map(([name, size]) => `attribute vec${size} ${name};`).join(" ");
    const material = new ShaderMaterial({
      uniforms: { uClock: CLOCK, uNoise: WORLD.uNoise, uGlow: WORLD.uGlow, uFlash: WORLD.uFlash, uSpan: WORLD.uSpan },
      transparent: true,
      depthWrite: false,
      blending: additive ? AdditiveBlending : NormalBlending,
      ...(flat ? { side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 } : {}),
      vertexShader: `${inputs}\nuniform float uClock; uniform sampler2D uGlow; uniform sampler2D uFlash; uniform vec4 uSpan; varying vec2 vQ; varying float vAge; varying vec4 vTint; varying vec4 vMore;\n${vertex}`,
      fragmentShader: `uniform sampler2D uNoise; varying vec2 vQ; varying float vAge; varying vec4 vTint; varying vec4 vMore;\n${fragment}`,
    });
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  /** Shows only what was put since the last cut, and starts over. */
  cut() {
    this.mesh.geometry.instanceCount = this.next;
    this.next = 0;
  }

  /** The numbers of one quad, in the order of the layout. */
  put(...values: number[]) {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    let from = 0;
    this.layout.forEach(([, size], k) => {
      const a = this.attrs[k];
      for (let j = 0; j < size; j++) a.array[i * size + j] = values[from + j];
      from += size;
      a.addUpdateRange(i * size, size);
      a.needsUpdate = true;
    });
  }
}

/** Leaves the vertex shader for quads that are not alive. */
const ALIVE = /* glsl */ `float t = uClock - life.x; float age = t / life.y; vAge = age; vQ = position.xy * 2.; vMore = vec4(0.);
  if (age < 0. || age >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }`;

/** Flight of a puff; `after` may change its tint. */
const fly = (after = "") => /* glsl */ `void main(){
  ${ALIVE}
  float drag = (1. - exp(-t * 2.2)) / 2.2, g = vel.w;
  vec3 p = at + vel.xyz * drag, dir = vel.xyz * exp(-t * 2.2);
  if (g > 0.) {
    // Thrown things fall in an arc and bounce once.
    float h = max(0., at.y - (${FLOOR})), speed = sqrt(vel.y * vel.y + 2. * g * h), hit = (vel.y + speed) / g;
    if (t < hit) { p.y = at.y + vel.y * t - .5 * g * t * t; dir.y = vel.y - g * t; }
    else { float up = speed * .38, s = min(t - hit, 2. * up / g); p.y = ${FLOOR} + up * s - .5 * g * s * s; dir.y = up - g * s; if (t - hit > 2. * up / g) dir = vec3(0.); }
  } else p.y = max(${FLOOR}, at.y + vel.y * drag - .5 * g * t * t);
  float size = life.z * mix(1., life.w, 1. - (1. - age) * (1. - age));
  vec4 v = viewMatrix * vec4(p, 1.);
  float kind = look.x;
  vec2 way = (viewMatrix * vec4(dir, 0.)).xy; float fast = length(way);
  if (kind > .5 && kind < 1.5 && fast > .05) {
    // Sparks are drawn out along their flight.
    way /= fast; v.xy += way * position.x * (size + fast * .075) + vec2(-way.y, way.x) * position.y * size * .8;
  } else {
    float turn = look.y * 6.28 + (look.y - .5) * t * (kind > 2.5 ? 14. : 1.1); float c = cos(turn), s = sin(turn);
    vec2 q = kind < .5 ? position.xy : mat2(c, s, -s, c) * position.xy;
    if (kind > 2.5) q.y *= .35 + .65 * abs(sin(t * 9. + look.y * 20.));
    v.xy += q * size;
  }
  // Towards the camera, so the ground does not cut soft clouds in half.
  if (kind < 2.5) v.z += size * .65;
  vTint = tint; vMore = vec4(look.y, kind, 0., 0.);
  gl_Position = projectionMatrix * v;
  ${after}
}`;

/** What kind of quad: a soft dot, a streak, a tongue of fire, a solid splinter. */
const DOT = 0;
const STREAK = 1;
const FIRE = 2;
const CHIP = 3;

/** `life`: birth, length, size, size at the end as a multiple. `look`: kind and a random number. */
const PUFF: [string, number][] = [["life", 4], ["at", 3], ["vel", 4], ["tint", 4], ["look", 2]];

const LIGHT: Look = {
  additive: true,
  order: 3,
  vertex: fly(),
  fragment: /* glsl */ `void main(){
    float r = dot(vQ, vQ); if (r > 1.) discard;
    float fade = 1. - vAge; vec3 c = vTint.rgb; float a;
    if (vMore.y > 1.5) {
      // Fire: noise eats it from the rim, the middle stays white hot for a moment.
      vec2 n = texture2D(uNoise, vQ * .11 + vMore.x * 7. + vec2(0., vAge * .06)).ra;
      float body = (1. - r) * .75 + (n.x - .5) * 1.5 + (n.y - .5) * .7 - vAge * .75;
      a = smoothstep(.02, .3, body);
      float heat = clamp(body * 1.5 - vAge * .9, 0., 1.);
      c = mix(c * vec3(.75, .32, .2), c, smoothstep(0., .45, heat)) + vec3(1., .72, .38) * smoothstep(.45, 1., heat) * 1.6;
      a *= smoothstep(0., .3, fade);
    } else a = pow(1. - r, 2.) * fade;
    gl_FragColor = vec4(c, vTint.a * a);
  }`,
};

const SMOKE: Look = {
  additive: false,
  order: 2,
  // Smoke catches the light of the ground and of blasts below it.
  vertex: fly("vec2 w = p.xz / uSpan.xy * .5 + .5; vTint.rgb += (texture2D(uGlow, w).rgb * .06 + texture2D(uFlash, w).rgb * .3) * exp(-max(0., p.y) * 1.2);"),
  fragment: /* glsl */ `void main(){
    if (vMore.y > 2.5) {
      // A splinter: an uneven shard, lit from above.
      float a = atan(vQ.y, vQ.x) + vMore.x * 9.; if (length(vQ) > .55 + .3 * sin(a * 3.) * sin(a * 2. + 1.)) discard;
      gl_FragColor = vec4(vTint.rgb * (.6 + .9 * step(0., vQ.x * .6 + vQ.y)), vTint.a * smoothstep(1., .85, vAge));
      return;
    }
    float r = dot(vQ, vQ); if (r > 1.) discard;
    vec2 n = texture2D(uNoise, vQ * .1 + vMore.x * 5. + vec2(vAge * .03, -vAge * .05)).ga;
    float body = (1. - r) + (n.x - .5) * 1.7 + (n.y - .5) * .8;
    float a = smoothstep(vAge * .6, vAge * .6 + .6, body) * smoothstep(1., .7, r);
    // Billows: thick parts are lighter on top.
    float shade = .62 + .5 * n.x + .28 * vQ.y * (1. - vAge) + (n.y - .5) * .5;
    gl_FragColor = vec4(vTint.rgb * shade, vTint.a * a * min(1., (1. - vAge) * 1.7) * smoothstep(0., .08, vAge));
  }`,
};

/** Marks on the ground. `life`: birth, length, size, heat. */
const LIE = /* glsl */ `void main(){
  ${ALIVE}
  float c = cos(at.w), s = sin(at.w);
  vec2 q = mat2(c, s, -s, c) * position.xy * life.z;
  vTint = tint; vMore = vec4(at.w, life.w, t, 0.);
  vec4 v = viewMatrix * vec4(at.x + q.x, at.y, at.z + q.y, 1.);
  gl_Position = projectionMatrix * v;
  // A little closer in depth only: marks run over the step from the way up to the cells.
  vec4 near = projectionMatrix * (v + vec4(0., 0., .24, 0.)); gl_Position.z = near.z / near.w * gl_Position.w;
}`;
const FLATS: [string, number][] = [["life", 4], ["at", 4], ["tint", 4]];

const STAIN: Look = {
  additive: false,
  order: 1,
  flat: true,
  vertex: LIE,
  fragment: /* glsl */ `void main(){
    float r = length(vQ); if (r > 1.) discard;
    vec4 n = texture2D(uNoise, vQ * .09 + vMore.x * 3.), fine = texture2D(uNoise, vQ * .31 + vMore.x);
    // Splashes run out in rays.
    float ray = texture2D(uNoise, vec2(atan(vQ.y, vQ.x) * .3979, vMore.x)).a;
    float edge = r + (n.r - .5) * .7 + (ray - .5) * .75 * r + (fine.a - .5) * .25;
    float body = smoothstep(.72, .42, edge) * smoothstep(1., .86, r);
    float hot = vMore.y * exp(-vMore.z * .9);
    // The rim and the cracks glow on and cool down.
    float ember = smoothstep(.17, .02, abs(edge - .52)) * smoothstep(.4, .62, fine.r) + smoothstep(.3, .75, fine.b) * smoothstep(.5, .15, edge) * .7;
    vec3 c = vTint.rgb * (.55 + .9 * fine.g) + mix(vec3(1.5, .16, .02), vec3(3., 1.1, .25), min(1., hot)) * ember * hot;
    gl_FragColor = vec4(c, max(vTint.a * body * (.75 + .4 * n.g), ember * min(1., hot * 1.5) * step(r, .9)) * min(1., (1. - vAge) * 3.));
  }`,
};

const RING: Look = {
  additive: true,
  order: 3,
  flat: true,
  vertex: LIE,
  fragment: /* glsl */ `void main(){
    float r = length(vQ); if (r > 1.) discard;
    float at = (1. - pow(1. - vAge, 3.)) * .93;
    vec2 n = texture2D(uNoise, vQ * .16 + vMore.x).ra;
    float d = r - at + (n.y - .5) * .05;
    // A thin bright front, torn haze behind it.
    float front = exp(-d * d * 1400.), haze = smoothstep(-.42, 0., d) * step(d, 0.) * smoothstep(.38, .68, n.x);
    gl_FragColor = vec4(vTint.rgb, (front * .9 + haze * .38) * (1. - vAge) * (1. - vAge) * vTint.a);
  }`,
};

/** A ribbon between two points that always faces the camera. `life`: birth, length, width, coil. */
const BEAM: Look = {
  additive: true,
  order: 3,
  vertex: /* glsl */ `void main(){
    ${ALIVE}
    vec3 a = (viewMatrix * vec4(at, 1.)).xyz, b = (viewMatrix * vec4(to, 1.)).xyz, along = b - a;
    vec3 p = mix(a, b, position.x + .5), side = normalize(cross(along, p) + vec3(1e-5));
    vTint = vec4(tint, 1.); vMore = vec4((position.x + .5) * length(along), life.w, t, 0.);
    gl_Position = projectionMatrix * vec4(p + side * position.y * life.z, 1.);
  }`,
  fragment: /* glsl */ `void main(){
    float d = abs(vQ.y), left = 1. - vAge;
    float core = smoothstep(.26 * left + .02, 0., d), halo = pow(1. - d, 3.);
    // Around a rail shot the air coils up.
    float coil = vMore.y * smoothstep(.16, 0., abs(vQ.y - sin(vMore.x * 9. - vMore.z * 14.) * (.35 + .5 * vAge))) * (.55 + .45 * cos(vMore.x * 9. - vMore.z * 14.));
    gl_FragColor = vec4(vTint.rgb * (halo * 1.2 * (1. - vMore.y * .5) + coil * 1.8) + vec3(1.) * core * 2.2 * mix(1., left * left, vMore.y), left * left);
  }`,
};
const LINES: [string, number][] = [["life", 4], ["at", 3], ["to", 3], ["tint", 3]];

/** Pools of light seen from above; `life`: birth, length, radius. */
const SPLAT = /* glsl */ `void main(){
  ${ALIVE}
  vTint = vec4(tint, 1.);
  gl_Position = vec4((at.xz + position.xy * 2. * life.z) / uSpan.xy, 0., 1.);
}`;
const SPOTS: [string, number][] = [["life", 3], ["at", 3], ["tint", 3]];
const GLARE: Look = {
  additive: true,
  order: 0,
  vertex: SPLAT,
  fragment: /* glsl */ `void main(){ float r = max(0., 1. - dot(vQ, vQ)); gl_FragColor = vec4(vTint.rgb * r * r * min(1., (1. - vAge) * 1.6), 1.); }`,
};

/**
 * Every light that flares or flickers, painted from above into a small picture that all materials read with their ground light.
 * Forty of them cost less than one real light, which every pixel would have to pay for.
 */
class Glare {
  private target = new WebGLRenderTarget(160, 104, { type: HalfFloatType, depthBuffer: false });
  private scene = new Scene();
  private camera = new OrthographicCamera();
  private flares = new Pool(96, SPOTS, GLARE);
  private lamps = new Pool(96, SPOTS, GLARE);
  private colour = new Color();
  private clear = new Color();

  constructor() {
    this.scene.add(this.flares.mesh, this.lamps.mesh);
    WORLD.uFlash.value = this.target.texture;
  }

  /** Flares up and dies away. */
  flare(at: Vector3, color: number, power: number, radius: number, life: number) {
    this.put(this.flares, at, color, power, radius, life);
  }

  /** Burns for this one picture. */
  lamp(at: Vector3, color: number, power: number, radius: number) {
    this.put(this.lamps, at, color, power, radius, 1e6);
  }

  private put(pool: Pool, at: Vector3, color: number, power: number, radius: number, life: number) {
    const c = this.colour.set(color).multiplyScalar(power);
    pool.put(CLOCK.value, life, radius, at.x, 0, at.z, c.r, c.g, c.b);
  }

  paint(renderer: WebGLRenderer) {
    this.lamps.cut();
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clear);
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before);
    renderer.setClearColor(this.clear, alpha);
  }

  dispose() {
    for (const { mesh } of [this.flares, this.lamps]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    WORLD.uFlash.value = DARKNESS;
    this.target.dispose();
  }
}

interface Puff {
  at: Vector3;
  velocity: Vector3;
  color: Color;
  life: number;
  size: number;
  /** Size at the end as a multiple of the start. */
  grow?: number;
  gravity?: number;
  alpha?: number;
  kind?: number;
}

/** Shots, blasts, sparks, stains and flashes. Reads events only, never the simulation's future. */
export class Effects {
  readonly group = new Group();
  private light = new Pool(4000, PUFF, LIGHT);
  private smoke = new Pool(1600, PUFF, SMOKE);
  private stains = new Pool(120, FLATS, STAIN);
  private rings = new Pool(80, FLATS, RING);
  private lines = new Pool(500, LINES, BEAM);
  private glare = new Glare();
  private roll = 0;

  constructor(private look: BiomeLook) {
    WORLD.uNoise.value ??= noiseTexture();
    this.group.add(this.stains.mesh, this.smoke.mesh, this.light.mesh, this.rings.mesh, this.lines.mesh);
  }

  private random() {
    return hash01(++this.roll, 77);
  }

  private puff(pool: Pool, p: Puff) {
    pool.put(
      CLOCK.value, p.life, p.size, p.grow ?? 1,
      p.at.x, p.at.y, p.at.z,
      p.velocity.x, p.velocity.y, p.velocity.z, p.gravity ?? 0,
      p.color.r, p.color.g, p.color.b, p.alpha ?? 1,
      p.kind ?? DOT, this.random(),
    );
  }

  private burst(n: number, at: Vector3, color: number, speed: number, over: Partial<Puff> & { smoke?: boolean; up?: number } = {}) {
    const c = new Color(color);
    const { smoke, up: lift = 1, life = 0.5, ...rest } = over;
    for (let i = 0; i < n; i++) {
      const a = this.random() * Math.PI * 2;
      const up = this.random();
      const v = speed * (0.35 + this.random() * 0.65);
      const flat = Math.sqrt(1 - up * up);
      this.puff(smoke ? this.smoke : this.light, {
        at,
        velocity: new Vector3(Math.cos(a) * flat * v, up * v * lift, Math.sin(a) * flat * v),
        color: c,
        size: 0.06,
        // What flies in an arc and shines is a spark.
        kind: smoke ? DOT : rest.gravity && rest.gravity > 0 ? STREAK : DOT,
        ...rest,
        life: life * (0.6 + this.random() * 0.6),
      });
    }
  }

  /** Splinters that fall and stay for a moment. */
  private chips(n: number, at: Vector3, color: number, speed: number, size: number) {
    this.burst(n, at, color, speed, { smoke: true, kind: CHIP, size, life: 1.3, gravity: 9, up: 1.3 });
  }

  /** Dust thrown outwards along the ground. */
  private dust(n: number, at: Vector3, radius: number, color: number, alpha = 0.4) {
    const c = new Color(color);
    for (let i = 0; i < n; i++) {
      const a = ((i + this.random()) / n) * Math.PI * 2;
      const v = radius * (1.6 + this.random() * 0.9);
      this.puff(this.smoke, {
        at: at.clone().add(new Vector3(Math.cos(a) * radius * 0.25, 0.08, Math.sin(a) * radius * 0.25)),
        velocity: new Vector3(Math.cos(a) * v, 0.12, Math.sin(a) * v),
        color: c,
        life: 0.8 + this.random() * 0.5,
        size: radius * 0.34,
        grow: 2.3,
        alpha,
      });
    }
  }

  /** Light on everything around. */
  private flash(at: Vector3, color: number, power: number, radius: number, time = 0.16) {
    this.glare.flare(at, color, power, radius, time);
  }

  /** Light for one picture: call it again for every frame. */
  lamp(at: Vector3, color: number, power: number, radius: number) {
    this.glare.lamp(at, color, power, radius);
  }

  beam(from: Vector3, to: Vector3, color: number, width: number, life = 0.2, coil = 0) {
    const c = new Color(color);
    this.lines.put(CLOCK.value, life, width * 1.25, coil, from.x, from.y, from.z, to.x, to.y, to.z, c.r, c.g, c.b);
  }

  rail(from: Vector3, to: Vector3, color: number) {
    this.beam(from, to, color, 0.26, 0.34, 1);
    this.flash(from, color, 1.6, 1.4);
    this.flash(to, color, 1.8, 1.3);
    const dir = to.clone().sub(from).normalize();
    this.puff(this.light, { at: from, velocity: dir.clone(), color: new Color(color).multiplyScalar(1.6), life: 0.1, size: 0.42, grow: 0.4 });
    this.burst(9, to, color, 3.4, { size: 0.04, life: 0.4, gravity: 7 });
    this.chips(3, to, 0x3a3440, 2, 0.06);
    for (let i = 0; i < 6; i++) {
      this.puff(this.light, {
        at: from.clone().lerp(to, this.random()),
        velocity: new Vector3(this.random() - 0.5, this.random() * 0.6, this.random() - 0.5),
        color: new Color(color),
        life: 0.5,
        size: 0.035,
      });
    }
  }

  /** Lightning through all points, with forks that lead nowhere. */
  arc(points: Vector3[], color: number) {
    this.flash(points[0], color, 1.6, 1.6);
    const jolt = (scale: number) => new Vector3(this.random() - 0.5, this.random() - 0.5, this.random() - 0.5).multiplyScalar(scale);
    for (let i = 1; i < points.length; i++) {
      let from = points[i - 1];
      const to = points[i];
      const steps = 6;
      const width = 0.16 / Math.sqrt(i);
      for (let k = 1; k <= steps; k++) {
        const next = points[i - 1].clone().lerp(to, k / steps);
        if (k < steps) next.add(jolt(0.3));
        this.beam(from, next, color, width, 0.24);
        if (this.random() < 0.4) this.beam(next, next.clone().add(jolt(0.8)), color, width * 0.45, 0.16);
        from = next;
      }
      this.flash(to, color, 1.7, 1.2, 0.22);
      this.burst(6, to, color, 2.6, { size: 0.035, life: 0.35, gravity: 5 });
    }
  }

  spray(from: Vector3, to: Vector3, radius: number, color: number) {
    const c = new Color(color).multiplyScalar(0.7);
    for (let i = 0; i < 18; i++) {
      const goal = to.clone().add(new Vector3((this.random() - 0.5) * radius, 0, (this.random() - 0.5) * radius));
      const t = 0.32 + this.random() * 0.12;
      const v = goal.sub(from);
      // The shader slows the way over the ground; the fall is free.
      const drag = (1 - Math.exp(-t * 2.2)) / 2.2;
      v.set(v.x / drag, v.y / t + 2 * t, v.z / drag);
      this.puff(this.light, { at: from, velocity: v, color: c, life: t * 1.15, size: 0.07 + this.random() * 0.06, grow: 1.4, gravity: 4, kind: STREAK });
    }
    this.flash(to, color, 0.9, radius * 1.6, 0.5);
    this.burst(7, to, 0x6c8a26, 0.7, { smoke: true, size: 0.24, grow: 2.4, life: 1, alpha: 0.42 });
    this.stain(to, radius * 2, 0x4c6a08, 0.6);
  }

  flak(from: Vector3, to: Vector3, radius: number, color: number) {
    this.flash(from, color, 1.8, 1.1);
    this.flash(to, color, 1.6, radius * 1.8);
    this.beam(from, to, color, 0.06, 0.14);
    this.puff(this.light, { at: to, velocity: new Vector3(), color: new Color(color).multiplyScalar(1.4), life: 0.12, size: radius * 1.1, grow: 1.3 });
    this.burst(4, to, 0xff8a30, 0.8, { size: radius * 0.6, grow: 1.5, life: 0.3, kind: FIRE });
    this.burst(11, to, color, 4.4 * radius, { size: 0.035, life: 0.4, gravity: 5 });
    this.burst(5, to, 0x3c3936, 0.6, { smoke: true, size: 0.36, grow: 2, life: 1.1, alpha: 0.55 });
  }

  /** A short burst from two small guns. */
  strafe(from: Vector3, to: Vector3, color: number) {
    const side = new Vector3(from.z - to.z, 0, to.x - from.x).setLength(0.05);
    for (const s of [-1, 1]) this.beam(from.clone().addScaledVector(side, s), to.clone().addScaledVector(side, s * 2.4), color, 0.06, 0.13);
    this.flash(from, color, 0.8, 0.6, 0.1);
    this.flash(to, color, 0.8, 0.6, 0.12);
    this.burst(4, to, 0xffe0a0, 2.6, { size: 0.03, life: 0.3, gravity: 7 });
  }

  /** A ball of plasma that leaves a short trail. */
  pulse(from: Vector3, to: Vector3, color: number) {
    this.beam(from, to, color, 0.13, 0.13);
    this.beam(from.clone().lerp(to, 0.55), to, 0xffffff, 0.07, 0.09);
    this.flash(from, color, 1.2, 0.9, 0.1);
    this.flash(to, color, 1.3, 1, 0.14);
    this.puff(this.light, { at: to, velocity: new Vector3(), color: new Color(color).multiplyScalar(1.2), life: 0.12, size: 0.3, grow: 1.6 });
    this.burst(6, to, color, 3, { size: 0.035, life: 0.32, gravity: 5 });
  }

  /** Heat on one spot for as long as the tower burns it. */
  burnTo(from: Vector3, to: Vector3, color: number) {
    this.beam(from, to, color, 0.2, 0.5, 1);
    this.flash(to, color, 1.1, 0.9, 0.4);
    this.burst(3, to, 0xff7a26, 0.7, { size: 0.16, grow: 1.6, life: 0.4, up: 0.8, kind: FIRE });
    this.burst(3, to, 0xffc070, 2.2, { size: 0.03, life: 0.5, gravity: 5 });
  }

  /** A tongue of fire from a hand weapon. */
  flame(from: Vector3, to: Vector3, radius: number) {
    const way = to.clone().sub(from);
    for (let i = 0; i < 9; i++) {
      const v = way.clone().multiplyScalar(2.6 + this.random() * 1.4).add(new Vector3(this.random() - 0.5, this.random() * 0.6, this.random() - 0.5).multiplyScalar(radius * 1.6));
      this.puff(this.light, { at: from, velocity: v, color: new Color(i % 3 ? 0xff6a1c : 0xffb84a), life: 0.42 + this.random() * 0.16, size: 0.13, grow: 3.4, kind: FIRE });
    }
    this.burst(2, to, 0x3a3430, 0.5, { smoke: true, size: 0.28, grow: 2, life: 0.9, alpha: 0.4, up: 0.9 });
    this.flash(from, 0xff8a30, 1.1, 0.8, 0.25);
    this.flash(to, 0xff7a26, 1.3, radius * 1.6, 0.35);
  }

  /** A bite with acid in it. */
  chomp(at: Vector3, color: number) {
    this.burst(6, at, color, 2, { size: 0.045, life: 0.4, gravity: 6 });
    this.flash(at, color, 0.7, 0.6, 0.18);
  }

  /** Acid thrown in all directions. */
  splash(at: Vector3, radius: number, color: number) {
    this.flash(at, color, 1.8, radius * 2, 0.4);
    this.shock(at, radius, color, 0.4);
    this.burst(18, at, color, 3.6 * radius, { size: 0.08, life: 0.5, gravity: 7 });
    this.burst(8, at, 0x6c8a26, 0.9, { smoke: true, size: 0.34 * radius, grow: 2.2, life: 1.1, alpha: 0.45 });
    this.stain(at, radius * 2, 0x4c6a08, 0.7);
  }

  /** A robot falls apart. */
  wreck(at: Vector3) {
    this.flash(at, 0xff9a4a, 2, 1.3, 0.3);
    this.burst(6, at, 0xff7a26, 1, { size: 0.24, grow: 1.7, life: 0.45, up: 0.9, kind: FIRE });
    this.burst(12, at, 0xffc070, 3.6, { size: 0.036, life: 0.7, gravity: 8 });
    this.chips(9, at, 0x8a9298, 2.8, 0.1);
    this.burst(5, at, 0x34312f, 0.6, { smoke: true, size: 0.3, grow: 2.2, life: 1.4, alpha: 0.55, up: 1.1 });
  }
  /** It is hit by claws. */
  struck(at: Vector3) {
    this.burst(4, at, 0xffd9a0, 2.4, { size: 0.026, life: 0.28, gravity: 7 });
    this.flash(at, 0xffc890, 0.5, 0.4, 0.1);
  }

  /** The air of the rotors blows dust away. */
  wash(at: Vector3) {
    this.dust(6, at.clone().setY(at.y + 0.08), 0.35, 0x8f8a86, 0.16);
  }

  /** A bomb on its way down. */
  falling(at: Vector3) {
    this.puff(this.light, { at, velocity: new Vector3(), color: new Color(0xff9a4a), life: 0.12, size: 0.1, grow: 0.5 });
    this.puff(this.smoke, { at, velocity: new Vector3(0, 0.1, 0), color: new Color(0x3a3836), life: 0.3, size: 0.09, grow: 1.4, alpha: 0.6 });
  }

  /** The beam of a Tractor Drone takes hold, a ring shows how far. */
  tow(from: Vector3, to: Vector3, radius: number) {
    this.shock(to, radius, 0x35e6c8, 0.5);
    this.flash(to, 0x35e6c8, 0.9, radius * 1.2, 0.4);
    this.beam(from, to, 0x35e6c8, 0.24, 0.35, 1);
  }
  towing(from: Vector3, to: Vector3) {
    this.beam(from, to, 0x35e6c8, 0.1, 0.1);
  }

  /** Something heavy leaves a launcher: a short spark and a little dust. */
  throwOff(at: Vector3) {
    this.flash(at, 0xffc27a, 0.8, 0.9, 0.12);
    this.burst(4, at, 0xffb060, 1.8, { size: 0.03, life: 0.3, gravity: 6 });
    this.burst(2, at, 0x8f8a86, 0.7, { smoke: true, life: 0.6, size: 0.14, grow: 2.2, alpha: 0.35 });
  }

  /** A blade on the ground throws sparks behind it. */
  grind(at: Vector3) {
    this.burst(1, at, 0xffb060, 2.2, { size: 0.028, life: 0.32, gravity: 7 });
  }
  glow(at: Vector3) {
    this.lamp(at, 0xff9a4a, 0.22, 0.7);
  }

  cut(at: Vector3, broken: boolean) {
    this.burst(7, at, 0xffd08a, 3.6, { size: 0.036, life: 0.4, gravity: 7 });
    this.burst(4, at, this.look.ichor.glow, 2, { size: 0.05, life: 0.45, gravity: 7 });
    this.flash(at, 0xffc27a, 1, 0.9, 0.12);
    if (broken) this.chips(6, at, 0xc9d1d6, 3, 0.09);
  }

  /** Acid gas shoots out of a chimney and settles over its place. */
  puffOut(from: Vector3, to: Vector3, radius: number, color: number) {
    this.flash(from, color, 1, 1.1, 0.25);
    for (let i = 0; i < 12; i++) {
      const goal = to.clone().add(new Vector3((this.random() - 0.5) * radius * 1.3, 0.1, (this.random() - 0.5) * radius * 1.3));
      const v = goal.sub(from);
      const drag = (1 - Math.exp(-0.5 * 2.2)) / 2.2;
      v.set(v.x / drag, v.y / drag + 0.5, v.z / drag);
      this.puff(this.smoke, { at: from, velocity: v, color: new Color(0x86b02c), life: 0.8, size: 0.16, grow: 3, alpha: 0.5 });
    }
    this.stain(to, radius * 2, 0x4c6a08, 0.45);
  }

  /** A standing cloud, one puff at a time. */
  fume(at: Vector3, radius: number) {
    const a = this.random() * 6.283;
    const r = Math.sqrt(this.random()) * radius * 0.85;
    const p = at.clone().add(new Vector3(Math.cos(a) * r, this.random() * 0.12, Math.sin(a) * r));
    this.puff(this.smoke, { at: p, velocity: new Vector3((this.random() - 0.5) * 0.2, 0.12, (this.random() - 0.5) * 0.2), color: new Color(0x7fa82a), life: 1.3, size: 0.24, grow: 1.9, alpha: 0.34 });
    if (this.random() < 0.35) this.puff(this.light, { at: p, velocity: new Vector3(0, 0.35, 0), color: new Color(0xa6ef3a), life: 0.8, size: 0.035, alpha: 0.8 });
  }

  /** A spear on its cable, and the net that opens around the target. */
  harpoon(from: Vector3, to: Vector3, radius: number) {
    this.beam(from, to, 0xbfe9ee, 0.05, 0.42);
    this.flash(from, 0x4fe0e8, 1.1, 1);
    this.flash(to, 0x4fe0e8, 1, radius * 1.4, 0.25);
    const ends = Array.from({ length: 7 }, (_, i) => to.clone().add(new Vector3(Math.cos(i * 0.8976) * radius, -0.1, Math.sin(i * 0.8976) * radius)));
    ends.forEach((end, i) => {
      this.beam(to, end, 0x9fdfe6, 0.035, 0.38);
      this.beam(end, ends[(i + 1) % ends.length], 0x9fdfe6, 0.03, 0.38);
    });
    this.burst(6, to, 0xbfe9ee, 2.4, { size: 0.03, life: 0.35, gravity: 6 });
  }

  /** Everything around rushes towards the middle. */
  pull(at: Vector3, radius: number, color: number) {
    this.flash(at, color, 1.3, radius * 1.3, 0.45);
    const c = new Color(color);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.283 + this.random() * 0.2;
      const r = radius * (0.75 + this.random() * 0.25);
      const v = r * 2.6;
      this.puff(this.light, {
        at: at.clone().add(new Vector3(Math.cos(a) * r, 0.05 + this.random() * 0.35, Math.sin(a) * r)),
        velocity: new Vector3(-Math.cos(a) * v, 0.1, -Math.sin(a) * v),
        color: c,
        life: 0.6,
        size: 0.05,
        kind: STREAK,
      });
    }
    this.shock(at, radius * 0.45, color, 0.5);
  }

  frost(at: Vector3, radius: number, color: number) {
    this.shock(at, radius, color, 0.55);
    this.flash(at, color, 1.1, radius * 1.2, 0.4);
    this.dust(9, at, radius * 0.55, 0x9fc4d6, 0.2);
    for (let i = 0; i < 16; i++) {
      const a = this.random() * 6.283;
      const r = Math.sqrt(this.random()) * radius;
      this.puff(this.light, {
        at: at.clone().add(new Vector3(Math.cos(a) * r, 0.1 + this.random() * 0.3, Math.sin(a) * r)),
        velocity: new Vector3(0, 0.25, 0),
        color: new Color(color),
        life: 0.9,
        size: 0.035,
        alpha: 0.8,
      });
    }
  }

  heal(from: Vector3, to: Vector3, color: number) {
    this.beam(from, to, color, 0.05);
    this.flash(to, color, 0.7, 0.8, 0.4);
    this.burst(4, to, color, 0.7, { size: 0.06, life: 0.7, up: 1.6 });
  }

  screech(at: Vector3, radius: number) {
    for (const k of [1, 0.7, 0.4]) this.shock(at, radius * k, 0xff4fb0);
    this.flash(at, 0xff4fb0, 3.5, radius * 1.4, 0.5);
    this.dust(14, at, radius * 0.6, 0x4a3344);
    this.burst(30, at, 0xff4fb0, radius * 2, { size: 0.08, life: 0.7 });
  }

  /** The Hive Mind takes on the colour of the damage it now resists. */
  adapt(at: Vector3, color: number) {
    const foot = at.clone().setY(0.05);
    for (const k of [2.2, 1.5]) this.shock(foot, k, color, 0.6);
    this.flash(at, color, 3, 2.6, 0.6);
    this.burst(26, at, color, 3, { size: 0.09, life: 0.8 });
  }

  /** Its shell of that colour afterwards. */
  guard(at: Vector3, color: number) {
    const a = this.random() * 6.283;
    this.puff(this.light, {
      at: at.clone().add(new Vector3(Math.cos(a) * 1.05, 0.1 + this.random() * 0.5, Math.sin(a) * 1.05)),
      velocity: new Vector3(-Math.sin(a) * 0.7, 0.9, Math.cos(a) * 0.7),
      color: new Color(color),
      life: 1.1,
      size: 0.075,
      alpha: 0.9,
    });
  }

  /** A Binder's hold on its neighbours. */
  thread(from: Vector3, to: Vector3) {
    const mid = from.clone().lerp(to, 0.5);
    mid.y += 0.22;
    for (const [a, b] of [[from, mid], [mid, to]]) this.beam(a, b, 0xb9a2ff, 0.075, 0.42);
  }

  /** The Core Shield stops an alien. */
  shielded(at: Vector3) {
    for (const k of [1.6, 1]) this.shock(at, k, 0x7fe6ff, 0.5);
    this.flash(at, 0x9fecff, 3, 2.4, 0.4);
    this.burst(18, at, 0xbff4ff, 4, { size: 0.05, life: 0.6, gravity: 4 });
  }

  /** The Tyrant's heat wave rolls over the ground. */
  heat(at: Vector3, radius: number) {
    for (const k of [1, 0.8, 0.55]) this.shock(at, radius * k, 0xff5a1c, 0.6);
    this.flash(at, 0xff6a2a, 6, radius * 1.5, 0.7);
    this.burst(16, at, 0xff6a20, radius * 1.7, { size: 0.55, grow: 1.7, life: 0.6, up: 0.25, kind: FIRE });
    this.burst(34, at, 0xff9a3a, radius * 2.6, { size: 0.05, life: 0.9, gravity: 5 });
    this.dust(18, at, radius * 0.65, 0x2a2220, 0.55);
    this.stain(at, radius * 1.7, 0x080605, 0.7, 1);
  }

  flare(at: Vector3, radius: number) {
    this.shock(at, radius, 0xffa03a);
    this.flash(at, 0xff8a3a, 3, radius * 1.5, 0.35);
    this.burst(6, at, 0xff7a2a, radius * 1.2, { size: 0.34, grow: 1.6, life: 0.4, kind: FIRE });
    this.burst(14, at, 0xffb04a, radius * 2.6, { size: 0.04, life: 0.6, gravity: 5 });
  }

  /** Chain Reaction: an alien bursts in the player's favour, so in the colours of human technology. */
  pop(at: Vector3, radius: number) {
    this.shock(at, radius, 0x7fe6ff);
    this.flash(at, 0x7fe6ff, 1.6, radius * 1.4);
    this.burst(8, at, 0x9fecff, radius * 3, { size: 0.035, life: 0.4, gravity: 4 });
  }

  /** Chips fly off a crust; many more when it breaks. */
  crust(at: Vector3, broken: boolean) {
    this.burst(broken ? 14 : 3, at, broken ? 0xff7a2a : 0xffc08a, broken ? 3.4 : 2, { size: broken ? 0.05 : 0.03, life: 0.45, gravity: 7 });
    this.chips(broken ? 14 : 2, at, 0x3a2f2a, broken ? 3 : 1.6, broken ? 0.13 : 0.06);
    if (!broken) return;
    this.flash(at, 0xff7a2a, 2.4, 1.3, 0.3);
    this.burst(5, at, 0x3a302c, 0.9, { smoke: true, size: 0.3, grow: 2, life: 0.9, alpha: 0.6 });
  }

  /** Ash drifting at the edge of a weaver's shield. */
  veil(at: Vector3, radius: number) {
    for (let i = 0; i < 2; i++) {
      const a = this.random() * 6.283;
      this.puff(this.light, {
        at: at.clone().add(new Vector3(Math.cos(a) * radius, 0.05, Math.sin(a) * radius)),
        velocity: new Vector3(-Math.sin(a) * 0.4, 0.35, Math.cos(a) * 0.4),
        color: new Color(0xffa050),
        life: 1,
        size: 0.045,
        alpha: 0.8,
      });
    }
  }

  /** What makes life hard for the towers around: snow and sand circling at the edge of it. */
  gust(at: Vector3, radius: number, what: Hardship) {
    const { light, body } = GUST[what];
    for (let i = 0; i < 3; i++) {
      const a = this.random() * 6.283;
      const from = at.clone().add(new Vector3(Math.cos(a) * radius, 0.05 + this.random() * 0.3, Math.sin(a) * radius));
      const velocity = new Vector3(-Math.sin(a) * 1.5, 0.2, Math.cos(a) * 1.5);
      if (i) this.puff(this.light, { at: from, velocity, color: new Color(light), life: 0.9, size: 0.05, alpha: 0.85 });
      else this.puff(this.smoke, { at: from, velocity, color: new Color(body), life: 1.1, size: 0.26, grow: 1.8, alpha: 0.36 });
    }
  }

  storm(at: Vector3, radius: number, what: Hardship) {
    const { light, body } = GUST[what];
    for (const k of [1, 0.7]) this.shock(at, radius * k, light, 0.6);
    this.flash(at, light, 2.4, radius * 1.4, 0.5);
    for (let i = 0; i < 12 + radius * 12; i++) {
      const a = this.random() * 6.283;
      const r = Math.sqrt(this.random()) * radius;
      const velocity = new Vector3(-Math.sin(a) * 3 + Math.cos(a), 0.7, Math.cos(a) * 3 + Math.sin(a));
      const from = at.clone().add(new Vector3(Math.cos(a) * r, 0.1 + this.random() * 0.5, Math.sin(a) * r));
      if (i % 2) this.puff(this.smoke, { at: from, velocity, color: new Color(body), life: 1.5, size: 0.4, grow: 2.2, alpha: 0.5 });
      else this.puff(this.light, { at: from, velocity, color: new Color(light), life: 1.1, size: 0.055 });
    }
  }

  /** A tower that suffers from it. */
  hampered(at: Vector3, what: Hardship) {
    this.puff(this.smoke, {
      at: at.clone().add(new Vector3((this.random() - 0.5) * 0.6, this.random() * 0.5, (this.random() - 0.5) * 0.6)),
      velocity: new Vector3(0.5, 0.15, 0.2),
      color: new Color(GUST[what].body),
      life: 0.9,
      size: 0.2,
      grow: 1.9,
      alpha: 0.5,
    });
  }

  /** An alien turns to ice, or breaks out of it. */
  ice(at: Vector3, size: number) {
    this.flash(at, 0x7f9cff, 2, 1 + size, 0.35);
    this.burst(12, at, 0xcfe4ff, 2.4, { size: 0.045, life: 0.6, gravity: 5 });
    this.chips(10, at, 0xb4d2ea, 2.2, 0.06 + size * 0.1);
    this.burst(4, at, 0xc4d6e8, 0.7, { smoke: true, size: 0.25, grow: 2.2, life: 0.9, alpha: 0.5 });
  }

  /** Something jumps off: dust, and a ring where it stood. */
  leap(at: Vector3) {
    const { haze } = this.look.ichor;
    this.shock(at, 0.8, new Color(haze).lerp(new Color(0xffffff), 0.4).getHex(), 0.35);
    this.dust(8, at, 0.35, haze, 0.45);
    this.chips(5, at, haze, 2.4, 0.07);
  }

  furnace(at: Vector3) {
    this.burst(1, at, 0xff6a20, 0.5, { size: 0.26, grow: 1.5, life: 0.5, up: 2, kind: FIRE, alpha: 0.7 });
    this.burst(2, at, 0xff8a3a, 0.9, { size: 0.04, life: 0.8, up: 2 });
    this.burst(1, at, 0x2a2220, 0.6, { smoke: true, size: 0.3, grow: 2.4, life: 1.4, alpha: 0.5, up: 2 });
  }

  /** Last Light: the core throws everything back. */
  spared(at: Vector3) {
    for (const k of [6, 4, 2]) this.shock(at, k, 0x9fecff, 0.7);
    this.flash(at, 0xbff4ff, 7, 6, 0.9);
    this.dust(20, at, 2.4, 0x7f8c90, 0.35);
    this.burst(50, at, 0xbff4ff, 8, { size: 0.06, life: 0.9, gravity: 4 });
  }

  spores(at: Vector3, radius: number) {
    this.shock(at, radius, 0x9dff6a);
    this.flash(at, 0x9dff6a, 1.2, radius * 1.3, 0.4);
    this.burst(16, at, 0x9dff6a, radius * 2.4, { size: 0.06, life: 0.7, gravity: 1.5, kind: DOT });
    this.burst(7, at, 0x4c7030, 0.8, { smoke: true, size: 0.4, grow: 2.2, life: 1.2, alpha: 0.5 });
  }

  /** Shows a hybrid's mark on an alien. */
  mark(at: Vector3, color: number) {
    this.burst(2, at, color, 1, { size: 0.05, life: 0.35, up: 1.5 });
  }

  /** A silenced tower sparks. */
  spark(at: Vector3) {
    this.burst(3, at, 0xff6fc0, 1.8, { size: 0.035, life: 0.35, gravity: 5 });
    this.flash(at, 0xff6fc0, 0.8, 0.8, 0.1);
  }

  /** A hit the hide swallowed. */
  resist(at: Vector3) {
    this.chips(1, at, 0x9aa3ab, 1.6, 0.06);
    this.burst(1, at, 0x7d858c, 0.7, { smoke: true, size: 0.12, grow: 2, life: 0.4, alpha: 0.5 });
  }

  dirt(at: Vector3) {
    this.burst(2, at, 0x4a3038, 0.9, { smoke: true, size: 0.2, grow: 2, life: 0.7, alpha: 0.65 });
    this.chips(1, at, 0x3a2c30, 1.5, 0.07);
  }

  /** The foot of something heavy comes down. */
  step(at: Vector3, weight: number) {
    this.burst(2, at, 0x6b5f5c, 0.4 + weight * 0.4, { smoke: true, size: 0.1 + weight * 0.16, grow: 2.2, life: 0.7, alpha: 0.32, up: 0.4 });
  }

  launch(at: Vector3) {
    this.flash(at, 0xff9a4a, 2, 1.5);
    this.puff(this.light, { at, velocity: new Vector3(0, 0.5, 0), color: new Color(0xffb066).multiplyScalar(1.5), life: 0.13, size: 0.6, grow: 0.5 });
    this.burst(4, at, 0xff7a26, 1.6, { size: 0.26, grow: 1.6, life: 0.25, kind: FIRE });
    this.burst(9, at, 0x8f8a86, 1.1, { smoke: true, life: 1.1, size: 0.22, grow: 2.8, alpha: 0.42 });
  }

  trail(at: Vector3) {
    this.puff(this.smoke, { at, velocity: new Vector3(0, 0.12, 0), color: new Color(0x9a928c), life: 0.8, size: 0.12, grow: 2.6, alpha: 0.4 });
    this.puff(this.light, { at, velocity: new Vector3(), color: new Color(0xff7a2a), life: 0.22, size: 0.16, grow: 0.3 });
  }
  /** The light a shell throws on its way. */
  shine(at: Vector3) {
    this.lamp(at, 0xff7a2a, 0.5, 0.9);
  }

  blast(at: Vector3, radius: number) {
    const high = at.clone().setY(at.y + 0.15);
    this.flash(at, 0xff8a3a, 3.2, radius * 2.2, 0.42);
    this.puff(this.light, { at: high, velocity: new Vector3(), color: new Color(0xffd9a0).multiplyScalar(0.9), life: 0.13, size: radius * 1.15, grow: 1.25 });
    this.burst(15, high, 0xff6a20, 2.1 * radius, { size: 0.42 * radius, grow: 1.9, life: 0.55, up: 0.9, kind: FIRE });
    this.burst(22, high, 0xffb060, 5.4 * radius, { size: 0.042, life: 0.95, gravity: 8 });
    this.chips(12, high, 0x7a716a, 3.6 * radius, 0.12);
    this.burst(12, high, 0x4b4440, 1.2 * radius, { smoke: true, size: 0.46 * radius, grow: 2.3, life: 2.1, alpha: 0.6, up: 1.5 });
    this.dust(12, at, radius * 0.75, 0x5c5450, 0.42);
    this.shock(at, radius, 0xffa25a);
    this.stain(at, radius * 1.6, 0x0a0807, 0.62, 1);
  }

  shock(at: Vector3, radius: number, color: number, life = 0.42) {
    const c = new Color(color);
    this.rings.put(CLOCK.value, life, radius * 2.35, 0, at.x, at.y + 0.06, at.z, this.random() * 6.28, c.r, c.g, c.b, 1);
  }

  /** What an alien leaves behind takes the colours of its landscape. */
  death(at: Vector3, size: number) {
    const { glow, blood, haze } = this.look.ichor;
    this.flash(at, glow, 1.4, 0.5 + size * 2, 0.35);
    this.burst(12, at, glow, 2.6, { size: 0.05 + size * 0.05, life: 0.65, gravity: 7 });
    this.chips(4 + Math.round(size * 14), at, new Color(blood).lerp(new Color(glow), 0.12).getHex(), 2 + size * 1.5, 0.06 + size * 0.17);
    this.burst(5, at, haze, 0.8, { smoke: true, size: 0.16 + size * 0.4, grow: 2.2, life: 1, alpha: 0.5 });
    this.stain(at, size * 3.6, blood, 0.7);
  }

  bite(at: Vector3) {
    this.burst(8, at, 0xffb45e, 2.6, { size: 0.035, life: 0.45, gravity: 7 });
    this.flash(at, 0xffb45e, 0.9, 0.9);
  }

  dig(at: Vector3, color: number) {
    this.burst(2, at, color, 2, { size: 0.03, life: 0.5, gravity: 7 });
    if (this.random() < 0.3) this.burst(1, at, 0x6b6660, 0.5, { smoke: true, size: 0.17, grow: 2.4, life: 1, alpha: 0.3 });
  }

  build(at: Vector3) {
    this.shock(at, 0.75, 0x59d9ff);
    this.flash(at, 0x59d9ff, 1.6, 1.3, 0.4);
    this.burst(14, at, 0x59d9ff, 2, { size: 0.035, life: 0.6, gravity: 4 });
    this.dust(8, at, 0.5, 0x8d9490, 0.34);
  }

  /** Drifting spores or embers over the board. */
  drift(at: Vector3, { color, rise, size }: { color: number; rise: number; size: number }) {
    this.puff(this.light, {
      at,
      velocity: new Vector3((this.random() - 0.3) * 0.5, rise + this.random() * rise * 1.6, (this.random() - 0.5) * 0.4),
      color: new Color(color),
      life: 5 + this.random() * 4,
      size: size * (0.7 + this.random() * 0.6),
      alpha: 0.55,
    });
  }

  /** Flakes that sink from the smoke above. */
  ash(at: Vector3, fall?: { color: number; size: number; wind: number }) {
    // Snow sinks slowly, sand flies past.
    if (fall)
      return this.puff(this.smoke, {
        at,
        velocity: new Vector3((1 + this.random() * 0.8) * fall.wind, fall.wind > 2 ? -0.5 : -0.95, (this.random() - 0.4) * fall.wind * 0.7),
        color: new Color(fall.color),
        life: 6 + this.random() * 4,
        size: fall.size * (0.6 + this.random() * 0.8),
        gravity: 0.01,
        alpha: 0.85,
      });
    this.puff(this.smoke, {
      at,
      velocity: new Vector3(1.4 + this.random() * 1.6, -1.1, (this.random() - 0.5) * 1.4),
      color: new Color(0x8a807c),
      life: 7 + this.random() * 4,
      size: 0.035 + this.random() * 0.03,
      gravity: 0.02,
      alpha: 0.6,
      kind: CHIP,
    });
  }

  /** Hot air out of a vent. */
  steam(at: Vector3) {
    this.burst(1, at, 0x6a5a55, 0.25, { smoke: true, size: 0.24, grow: 3.4, life: 2, alpha: 0.32, gravity: -0.5 });
    if (this.random() < 0.6) this.burst(1, at, 0xff8a3a, 0.5, { size: 0.03, life: 1.2, gravity: -0.6 });
  }

  private stain(at: Vector3, size: number, color: number, alpha: number, heat = 0) {
    const c = new Color(color);
    this.stains.put(CLOCK.value, 22, size * 1.25, heat, at.x, at.y + 0.02 + this.random() * 0.012, at.z, this.random() * 6.28, c.r, c.g, c.b, alpha);
  }

  update(dt: number) {
    CLOCK.value += dt;
  }

  /** Before every picture: the lights of this moment. */
  paint(renderer: WebGLRenderer) {
    this.glare.paint(renderer);
  }

  dispose() {
    this.glare.dispose();
  }
}
