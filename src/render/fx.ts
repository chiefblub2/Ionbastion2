import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PlaneGeometry,
  PointLight,
  RingGeometry,
  ShaderMaterial,
  Vector3,
} from "three";
import { hash01 } from "./noise";

/** Render-only seconds; stops with the pause. */
const CLOCK = { value: 0 };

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
}

/** A ring buffer of quads that move in the vertex shader: spawning is the only CPU cost. */
class Particles {
  readonly mesh: Mesh;
  private next = 0;
  private dirty: [number, number] | undefined;
  private attrs: Record<string, InstancedBufferAttribute> = {};

  constructor(private capacity: number, additive: boolean) {
    const g = new InstancedBufferGeometry();
    const quad = new PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute("position", quad.attributes.position);
    g.setAttribute("uv", quad.attributes.uv);
    for (const [name, size] of [["at", 3], ["vel", 4], ["tint", 4], ["life", 4]] as const) {
      const a = new InstancedBufferAttribute(new Float32Array(capacity * size), size);
      if (name === "life") a.array.fill(-100);
      this.attrs[name] = a;
      g.setAttribute(name, a);
    }
    g.instanceCount = capacity;
    const material = new ShaderMaterial({
      uniforms: { uClock: CLOCK },
      transparent: true,
      depthWrite: false,
      blending: additive ? AdditiveBlending : NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec3 at; attribute vec4 vel; attribute vec4 tint; attribute vec4 life;
        uniform float uClock; varying vec4 vTint; varying vec2 vUv2; varying float vAge;
        void main(){
          float t = uClock - life.x; float age = t / life.y; vAge = age;
          if (age < 0. || age >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          float drag = (1. - exp(-t * 2.2)) / 2.2;
          vec3 p = at + vel.xyz * drag; p.y -= .5 * vel.w * t * t; p.y = max(p.y, -.12);
          float size = life.z * mix(1., life.w, 1. - (1. - age) * (1. - age));
          vec4 v = viewMatrix * vec4(p, 1.);
          v.xy += position.xy * size;
          vTint = tint; vUv2 = uv * 2. - 1.;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vTint; varying vec2 vUv2; varying float vAge;
        void main(){
          float r = dot(vUv2, vUv2); if (r > 1.) discard;
          float soft = ${additive ? "pow(1. - r, 2.)" : "(1. - r) * .8"};
          gl_FragColor = vec4(vTint.rgb, vTint.a * soft * (1. - vAge) * ${additive ? "1." : "smoothstep(0., .12, vAge)"});
        }`,
    });
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 3 : 2;
  }

  spawn(p: Puff) {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    this.attrs.at.setXYZ(i, p.at.x, p.at.y, p.at.z);
    this.attrs.vel.setXYZW(i, p.velocity.x, p.velocity.y, p.velocity.z, p.gravity ?? 0);
    this.attrs.tint.setXYZW(i, p.color.r, p.color.g, p.color.b, p.alpha ?? 1);
    this.attrs.life.setXYZW(i, CLOCK.value, p.life, p.size, p.grow ?? 1);
    this.dirty = this.dirty ? [Math.min(this.dirty[0], i), Math.max(this.dirty[1], i)] : [i, i];
  }

  flush() {
    if (!this.dirty) return;
    const [from, to] = this.dirty;
    for (const a of Object.values(this.attrs)) {
      a.clearUpdateRanges();
      a.addUpdateRange(from * a.itemSize, (to - from + 1) * a.itemSize);
      a.needsUpdate = true;
    }
    this.dirty = undefined;
  }
}

interface Timed {
  mesh: Mesh<BufferGeometry, MeshBasicMaterial | ShaderMaterial>;
  born: number;
  life: number;
  update: (age: number) => void;
}

const DECALS = 96;

/** Shots, blasts, sparks, stains and flashes. Reads events only, never the simulation's future. */
export class Effects {
  readonly group = new Group();
  private light = new Particles(4000, true);
  private smoke = new Particles(1200, false);
  private timed: Timed[] = [];
  private flashes: { light: PointLight; left: number; power: number }[] = [];
  private decals: { mesh: Mesh<PlaneGeometry, ShaderMaterial>; born: number }[] = [];
  private nextDecal = 0;
  private roll = 0;

  constructor(flashLights: number) {
    this.group.add(this.light.mesh, this.smoke.mesh);
    for (let i = 0; i < flashLights; i++) {
      const light = new PointLight(0xffffff, 0, 5, 1.6);
      this.flashes.push({ light, left: 0, power: 0 });
      this.group.add(light);
    }
  }

  private random() {
    return hash01(++this.roll, 77);
  }

  private burst(n: number, at: Vector3, color: number, speed: number, over: Partial<Puff> & { smoke?: boolean; up?: number } = {}) {
    const c = new Color(color);
    for (let i = 0; i < n; i++) {
      const a = this.random() * Math.PI * 2;
      const up = this.random();
      const v = speed * (0.35 + this.random() * 0.65);
      const flat = Math.sqrt(1 - up * up);
      const { smoke, up: lift, ...rest } = over;
      (smoke ? this.smoke : this.light).spawn({
        at: at.clone(),
        velocity: new Vector3(Math.cos(a) * flat * v, up * v * (lift ?? 1), Math.sin(a) * flat * v),
        color: c,
        life: 0.5,
        size: 0.06,
        ...rest,
        ...(rest.life ? { life: rest.life * (0.6 + this.random() * 0.6) } : {}),
      });
    }
  }

  flash(at: Vector3, color: number, power: number, time = 0.14) {
    const f = this.flashes.reduce<(typeof this.flashes)[number] | undefined>((a, b) => (!a || b.left < a.left ? b : a), undefined);
    if (!f) return;
    f.light.position.copy(at);
    f.light.color.set(color);
    f.left = time;
    f.power = power;
  }

  private add(mesh: Timed["mesh"], life: number, update: (age: number) => void) {
    this.group.add(mesh);
    this.timed.push({ mesh, born: CLOCK.value, life, update });
    update(0);
  }

  beam(from: Vector3, to: Vector3, color: number, width: number) {
    const length = from.distanceTo(to);
    const c = new Color(color);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      uniforms: { uColor: { value: c }, uAge: { value: 0 } },
      vertexShader: "varying vec2 vUv2; void main(){ vUv2 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uAge; varying vec2 vUv2;
        void main(){ float d = abs(vUv2.y * 2. - 1.); float core = smoothstep(.28 * (1. - uAge), .0, d); float halo = pow(1. - d, 3.);
          gl_FragColor = vec4(uColor * (halo * 1.3) + vec3(1.) * core * 2.4, (1. - uAge) * (1. - uAge)); }`,
    });
    // Two crossed ribbons read as a beam from every side.
    const g = new BufferGeometry();
    const w = width / 2;
    g.setAttribute("position", new BufferAttribute(new Float32Array([0, -w, 0, length, -w, 0, length, w, 0, 0, w, 0, 0, 0, -w, length, 0, -w, length, 0, w, 0, 0, w]), 3));
    g.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const mesh = new Mesh(g, material);
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), to.clone().sub(from).normalize());
    mesh.renderOrder = 3;
    this.add(mesh, 0.2, (age) => void (material.uniforms.uAge.value = age));
  }

  rail(from: Vector3, to: Vector3, color: number) {
    this.beam(from, to, color, 0.15);
    this.flash(from, color, 7);
    const dir = to.clone().sub(from).normalize();
    this.light.spawn({ at: from.clone(), velocity: dir.clone(), color: new Color(color).multiplyScalar(1.6), life: 0.1, size: 0.42, grow: 0.4 });
    this.burst(7, to, color, 2.6, { size: 0.05, life: 0.35, gravity: 5 });
    for (let i = 0; i < 6; i++) {
      this.light.spawn({ at: from.clone().lerp(to, this.random()), velocity: new Vector3(this.random() - 0.5, this.random() * 0.6, this.random() - 0.5), color: new Color(color), life: 0.5, size: 0.035 });
    }
  }

  /** Lightning through all points. */
  arc(points: Vector3[], color: number) {
    this.flash(points[0], color, 9);
    for (let i = 1; i < points.length; i++) {
      let from = points[i - 1];
      const to = points[i];
      const steps = 5;
      for (let k = 1; k <= steps; k++) {
        const next = from === to ? to : points[i - 1].clone().lerp(to, k / steps);
        if (k < steps) next.add(new Vector3(this.random() - 0.5, this.random() - 0.5, this.random() - 0.5).multiplyScalar(0.26));
        this.beam(from, next, color, 0.16 / Math.sqrt(i));
        from = next;
      }
      this.burst(4, to, color, 2, { size: 0.05, life: 0.3 });
    }
  }

  spray(from: Vector3, to: Vector3, radius: number, color: number) {
    const c = new Color(color).multiplyScalar(0.8);
    for (let i = 0; i < 14; i++) {
      const goal = to.clone().add(new Vector3((this.random() - 0.5) * radius, 0, (this.random() - 0.5) * radius));
      const t = 0.32 + this.random() * 0.12;
      // The shader's drag shortens the way: divide by it, then add what gravity takes.
      const v = goal.sub(from).divideScalar((1 - Math.exp(-t * 2.2)) / 2.2);
      v.y += (4 * t * t) / 2 / ((1 - Math.exp(-t * 2.2)) / 2.2);
      this.light.spawn({ at: from.clone(), velocity: v, color: c, life: t, size: 0.11 + this.random() * 0.08, grow: 1.5, gravity: 4 });
    }
    this.burst(6, to, 0x5d7a22, 0.7, { smoke: true, size: 0.16, grow: 2.2, life: 0.9, alpha: 0.3 });
    this.stain(to, radius * 2, 0x4c6a08, 0.5);
  }

  flak(from: Vector3, to: Vector3, radius: number, color: number) {
    this.flash(from, color, 5);
    this.beam(from, to, color, 0.06);
    this.light.spawn({ at: to.clone(), velocity: new Vector3(), color: new Color(color).multiplyScalar(1.4), life: 0.12, size: radius * 1.1, grow: 1.3 });
    this.burst(9, to, color, 3.2 * radius, { size: 0.05, life: 0.35, gravity: 3 });
    this.burst(4, to, 0x4a4643, 0.5, { smoke: true, size: 0.28, grow: 2, life: 0.9, alpha: 0.4 });
  }

  frost(at: Vector3, radius: number, color: number) {
    this.shock(at, radius, color);
    for (let i = 0; i < 16; i++) {
      const a = this.random() * 6.283;
      const r = Math.sqrt(this.random()) * radius;
      this.light.spawn({ at: at.clone().add(new Vector3(Math.cos(a) * r, 0.1 + this.random() * 0.3, Math.sin(a) * r)), velocity: new Vector3(0, 0.25, 0), color: new Color(color), life: 0.9, size: 0.035, alpha: 0.8 });
    }
  }

  heal(from: Vector3, to: Vector3, color: number) {
    this.beam(from, to, color, 0.05);
    this.burst(4, to, color, 0.7, { size: 0.06, life: 0.7, up: 1.6 });
  }

  screech(at: Vector3, radius: number) {
    for (const k of [1, 0.7, 0.4]) this.shock(at, radius * k, 0xff4fb0);
    this.burst(30, at, 0xff4fb0, radius * 2, { size: 0.08, life: 0.7 });
  }

  /** The Tyrant's heat wave rolls over the ground. */
  heat(at: Vector3, radius: number) {
    for (const k of [1, 0.8, 0.55]) this.shock(at, radius * k, 0xff5a1c);
    this.flash(at.clone().setY(1), 0xff6a2a, 16, 0.35);
    this.burst(40, at, 0xff7a2a, radius * 2.4, { size: 0.1, life: 0.8, up: 0.5 });
    this.burst(14, at, 0x2a2220, radius, { smoke: true, size: 0.4, grow: 2.2, life: 1.3, alpha: 0.45 });
  }

  flare(at: Vector3, radius: number) {
    this.shock(at, radius, 0xffa03a);
    this.flash(at.clone().setY(0.5), 0xff8a3a, 7, 0.2);
    this.burst(12, at, 0xffb04a, radius * 2.2, { size: 0.06, life: 0.5, gravity: 2 });
  }

  /** Chain Reaction: an alien bursts in the player's favour, so in the colours of human technology. */
  pop(at: Vector3, radius: number) {
    this.shock(at, radius, 0x7fe6ff);
    this.burst(6, at, 0x9fecff, radius * 2.4, { size: 0.05, life: 0.35 });
  }

  /** Chips fly off a crust; many more when it breaks. */
  crust(at: Vector3, broken: boolean) {
    this.burst(broken ? 16 : 3, at, broken ? 0xff7a2a : 0xc9a88a, broken ? 3 : 1.8, { size: broken ? 0.09 : 0.045, life: 0.45, gravity: 6 });
    if (broken) this.burst(5, at, 0x3a302c, 0.9, { smoke: true, size: 0.24, grow: 2, life: 0.8, alpha: 0.5 });
  }

  /** Ash drifting at the edge of a weaver's shield. */
  veil(at: Vector3, radius: number) {
    for (let i = 0; i < 2; i++) {
      const a = this.random() * 6.283;
      this.light.spawn({ at: at.clone().add(new Vector3(Math.cos(a) * radius, 0.05, Math.sin(a) * radius)), velocity: new Vector3(-Math.sin(a) * 0.4, 0.35, Math.cos(a) * 0.4), color: new Color(0xffa050), life: 1, size: 0.045, alpha: 0.8 });
    }
  }

  furnace(at: Vector3) {
    this.burst(2, at, 0xff8a3a, 0.9, { size: 0.06, life: 0.7, up: 2 });
    this.burst(1, at, 0x2a2220, 0.6, { smoke: true, size: 0.22, grow: 2.2, life: 1.1, alpha: 0.4, up: 2 });
  }

  /** Last Light: the core throws everything back. */
  spared(at: Vector3) {
    for (const k of [6, 4, 2]) this.shock(at, k, 0x9fecff);
    this.flash(at.clone().setY(1.2), 0xbff4ff, 24, 0.6);
    this.burst(50, at, 0xbff4ff, 8, { size: 0.09, life: 0.9 });
  }

  spores(at: Vector3, radius: number) {
    this.shock(at, radius, 0x9dff6a);
    this.burst(16, at, 0x9dff6a, radius * 2.4, { size: 0.07, life: 0.7, gravity: 1.5 });
    this.burst(5, at, 0x3c5a28, 0.8, { smoke: true, size: 0.3, grow: 2, life: 1, alpha: 0.4 });
  }

  /** Shows a hybrid's mark on an alien. */
  mark(at: Vector3, color: number) {
    this.burst(2, at, color, 1, { size: 0.05, life: 0.35, up: 1.5 });
  }

  /** A silenced tower sparks. */
  spark(at: Vector3) {
    this.burst(2, at, 0xff6fc0, 1.4, { size: 0.045, life: 0.3, gravity: 4 });
  }

  dirt(at: Vector3) {
    this.burst(2, at, 0x4a3038, 0.9, { smoke: true, size: 0.15, grow: 1.9, life: 0.6, alpha: 0.6 });
  }

  launch(at: Vector3) {
    this.flash(at, 0xff9a4a, 9);
    this.light.spawn({ at: at.clone(), velocity: new Vector3(0, 0.5, 0), color: new Color(0xffb066).multiplyScalar(1.5), life: 0.13, size: 0.6, grow: 0.5 });
    this.burst(9, at, 0x8f8a86, 1.1, { smoke: true, life: 0.9, size: 0.16, grow: 2.6, alpha: 0.35 });
  }

  trail(at: Vector3) {
    this.smoke.spawn({ at: at.clone(), velocity: new Vector3(0, 0.12, 0), color: new Color(0x9a928c), life: 0.7, size: 0.09, grow: 2.6, alpha: 0.32 });
    this.light.spawn({ at: at.clone(), velocity: new Vector3(), color: new Color(0xff7a2a), life: 0.22, size: 0.13, grow: 0.3 });
  }

  blast(at: Vector3, radius: number) {
    this.flash(at.clone().setY(0.6), 0xff8a3a, 26, 0.28);
    this.light.spawn({ at: at.clone().setY(at.y + 0.15), velocity: new Vector3(), color: new Color(0xffd9a0).multiplyScalar(2), life: 0.16, size: radius * 1.7, grow: 1.25 });
    this.burst(22, at, 0xff7326, 2.6 * radius, { size: 0.34, grow: 0.15, life: 0.42, up: 0.7 });
    this.burst(20, at, 0xffc27a, 4.6 * radius, { size: 0.045, life: 0.8, gravity: 7 });
    this.burst(13, at, 0x3b3532, 1.3 * radius, { smoke: true, size: 0.3, grow: 2.6, life: 1.5, alpha: 0.42 });
    this.shock(at, radius, 0xffa25a);
    this.stain(at, radius * 1.5, 0x060505, 0.75);
  }

  shock(at: Vector3, radius: number, color: number) {
    const material = new MeshBasicMaterial({ color, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
    const mesh = new Mesh(new RingGeometry(0.86, 1, 48), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(at).setY(at.y + 0.06);
    this.add(mesh, 0.36, (age) => {
      mesh.scale.setScalar(Math.max(0.01, radius * 1.15 * (1 - (1 - age) ** 3)));
      material.opacity = (1 - age) ** 2 * 0.7;
    });
  }

  death(at: Vector3, size: number) {
    this.burst(16, at, 0xff4fb0, 2.4, { size: 0.09, grow: 0.3, life: 0.6, gravity: 7 });
    this.burst(7, at, 0x5a1f4c, 0.9, { smoke: true, size: 0.2, grow: 2.2, life: 0.9, alpha: 0.4 });
    this.stain(at, size * 3.4, 0x3d0b33, 0.75);
  }

  bite(at: Vector3) {
    this.burst(6, at, 0xffb45e, 2.2, { size: 0.045, life: 0.4, gravity: 6 });
  }

  dig(at: Vector3, color: number) {
    this.burst(2, at, color, 1.7, { size: 0.04, life: 0.45, gravity: 6 });
    if (this.random() < 0.3) this.burst(1, at, 0x6b6660, 0.5, { smoke: true, size: 0.12, grow: 2.4, life: 0.9, alpha: 0.22 });
  }

  build(at: Vector3) {
    this.shock(at, 0.75, 0x59d9ff);
    this.burst(14, at, 0x59d9ff, 1.7, { size: 0.05, life: 0.6, gravity: 3 });
    this.burst(8, at, 0x8d9490, 1, { smoke: true, size: 0.18, grow: 2.2, life: 0.8, alpha: 0.28 });
  }

  /** Drifting spores or embers over the board. */
  drift(at: Vector3, { color, rise, size }: { color: number; rise: number; size: number }) {
    this.light.spawn({ at, velocity: new Vector3((this.random() - 0.3) * 0.5, rise + this.random() * rise * 1.6, (this.random() - 0.5) * 0.4), color: new Color(color), life: 5 + this.random() * 4, size: size * (0.7 + this.random() * 0.6), alpha: 0.55 });
  }

  /** Flakes that sink from the smoke above. */
  ash(at: Vector3) {
    this.smoke.spawn({ at, velocity: new Vector3(0.5 + this.random() * 0.8, -0.25, (this.random() - 0.5) * 0.6), color: new Color(0x8a807c), life: 7 + this.random() * 4, size: 0.035 + this.random() * 0.03, gravity: 0.1, alpha: 0.6 });
  }

  /** Hot air out of a vent. */
  steam(at: Vector3) {
    this.burst(1, at, 0x6a5a55, 0.25, { smoke: true, size: 0.16, grow: 3.4, life: 1.8, alpha: 0.2, gravity: -0.5 });
    if (this.random() < 0.6) this.burst(1, at, 0xff8a3a, 0.5, { size: 0.03, life: 1.2, gravity: -0.6 });
  }

  private stain(at: Vector3, size: number, color: number, alpha: number) {
    let d = this.decals[this.nextDecal];
    if (!d) {
      const material = new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        uniforms: { uColor: { value: new Color() }, uAlpha: { value: 0 }, uSeed: { value: 0 } },
        vertexShader: "varying vec2 vUv2; void main(){ vUv2 = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uAlpha; uniform float uSeed; varying vec2 vUv2;
          void main(){ float a = atan(vUv2.y, vUv2.x); float r = length(vUv2);
            float edge = .62 + .13 * sin(a * 5. + uSeed) + .1 * sin(a * 11. + uSeed * 2.3) + .06 * sin(a * 23. + uSeed);
            gl_FragColor = vec4(uColor, smoothstep(edge, edge * .3, r) * uAlpha); }`,
      });
      d = { mesh: new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material), born: 0 };
      d.mesh.renderOrder = 1;
      this.decals[this.nextDecal] = d;
      this.group.add(d.mesh);
    }
    this.nextDecal = (this.nextDecal + 1) % DECALS;
    d.born = CLOCK.value;
    d.mesh.position.set(at.x, at.y + 0.02 + this.random() * 0.012, at.z);
    d.mesh.scale.setScalar(size);
    d.mesh.userData.alpha = alpha;
    d.mesh.material.uniforms.uColor.value.set(color);
    d.mesh.material.uniforms.uSeed.value = this.random() * 20;
  }

  update(dt: number) {
    CLOCK.value += dt;
    const now = CLOCK.value;
    this.timed = this.timed.filter((t) => {
      const age = (now - t.born) / t.life;
      if (age < 1) {
        t.update(age);
        return true;
      }
      this.group.remove(t.mesh);
      t.mesh.geometry.dispose();
      t.mesh.material.dispose();
      return false;
    });
    for (const f of this.flashes) {
      f.left = Math.max(0, f.left - dt);
      f.light.intensity = f.left > 0 ? f.power * Math.min(1, f.left / 0.12) : 0;
    }
    for (const d of this.decals) {
      const age = (now - d.born) / 22;
      d.mesh.visible = age < 1;
      d.mesh.material.uniforms.uAlpha.value = d.mesh.userData.alpha * Math.min(1, (1 - age) * 3);
    }
    this.light.flush();
    this.smoke.flush();
  }
}
