import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
} from "three";
import { coverage } from "../sim/path";
import type { AlienDef, GameMap, Point } from "../sim/types";
import { FLIGHT } from "./aliens";
import { TIME } from "./surface";
import { PATH_DEPTH, cellHeight, smoothAt, worldX, worldZ } from "./space";

const BARS = 460;

/** Where the health bar of an alien is: over its back, also while it leaps, takes off or falls into a net. `low`: how far a flyer has been pulled down. */
export function barHeight({ size, layer, glide }: Pick<AlienDef, "size" | "layer" | "glide">, { y, low }: { y: number; low: number }, leaps: boolean) {
  if (layer === "air") return FLIGHT * (1 - low) + 0.25;
  const standing = size * 1.5 + 0.12;
  if (leaps) return standing + Math.max(0, y + PATH_DEPTH);
  return glide ? Math.max(standing, y + 0.25) : standing;
}

/** Rings around the cells a drill can stand on, or those that make a tower better, one draw call. */
export class SpotView {
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;

  constructor(private map: GameMap) {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      uniforms: { uTime: TIME },
      vertexShader: "varying vec2 vP; void main(){ vP = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }",
      fragmentShader: /* glsl */ `uniform float uTime; varying vec2 vP;
        void main(){ float r = length(vP); float beat = .5 + .5 * sin(uTime * 4.);
          float ring = smoothstep(.1, .02, abs(r - .78 - .08 * beat)); float fill = smoothstep(.85, .2, r) * .28;
          gl_FragColor = vec4(.35, .94, .78, ring * (.65 + .35 * beat) + fill); }`,
    });
    this.mesh = new InstancedMesh(new PlaneGeometry(1.35, 1.35).rotateX(-Math.PI / 2), material, map.width * map.height);
    this.mesh.renderOrder = 3;
    this.mesh.frustumCulled = false;
    this.show([]);
  }

  show(spots: Point[]) {
    const m = new Matrix4();
    spots.forEach((p, i) => this.mesh.setMatrixAt(i, m.makeTranslation(worldX(this.map, p.x), cellHeight(this.map, p.x, p.y) + 0.06, worldZ(this.map, p.y))));
    this.mesh.count = spots.length;
    this.mesh.visible = spots.length > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/**
 * A frame on the ground around every tower, one draw call: its line has the colour of the weapon and its corners the
 * colour of the genome, so towers side by side stay apart however much has grown on them.
 */
export class CellView {
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private line: InstancedBufferAttribute;
  private corner: InstancedBufferAttribute;
  private matrix = new Matrix4();
  private color = new Color();

  constructor(private map: GameMap) {
    const room = map.width * map.height;
    const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.line = new InstancedBufferAttribute(new Float32Array(room * 3), 3).setUsage(DynamicDrawUsage);
    this.corner = new InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(DynamicDrawUsage);
    geometry.setAttribute("aLine", this.line);
    geometry.setAttribute("aCorner", this.corner);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: "attribute vec3 aLine; attribute vec4 aCorner; varying vec2 vP; varying vec3 vLine; varying vec4 vCorner; void main(){ vP = uv - .5; vLine = aLine; vCorner = aCorner; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }",
      fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vLine; varying vec4 vCorner;
        void main(){ vec2 a = abs(vP); vec2 q = a - .39; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .075;
          float soft = fwidth(d); float inside = 1. - smoothstep(-soft, soft, d);
          float corner = vCorner.a * smoothstep(.27, .29, min(a.x, a.y));
          float line = inside * smoothstep(-.022 - .03 * corner - soft, -.022 - .03 * corner + soft, d);
          gl_FragColor = vec4(mix(vec3(.012, .02, .024), mix(vLine, vCorner.rgb, corner), line), max(line * .95, inside * .5)); }`,
    });
    this.mesh = new InstancedMesh(geometry, material, room);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
  }

  begin() {
    this.mesh.count = 0;
  }

  put(at: Point, color: number, genome?: string) {
    const i = this.mesh.count++;
    this.mesh.setMatrixAt(i, this.matrix.makeTranslation(worldX(this.map, at.x), cellHeight(this.map, at.x, at.y) + 0.035, worldZ(this.map, at.y)));
    const { r, g, b } = this.color.set(color);
    this.line.setXYZ(i, r, g, b);
    if (genome) this.color.set(genome);
    this.corner.setXYZW(i, this.color.r, this.color.g, this.color.b, genome ? 1 : 0);
  }

  end() {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = this.line.needsUpdate = this.corner.needsUpdate = true;
  }
}

/** Health bars that face the viewer, one draw call. */
export class Bars {
  readonly mesh: Mesh<InstancedBufferGeometry>;
  private at = new InstancedBufferAttribute(new Float32Array(BARS * 4), 4);
  private info = new InstancedBufferAttribute(new Float32Array(BARS * 2), 2);
  private count = 0;

  constructor() {
    const g = new InstancedBufferGeometry();
    const quad = new PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute("position", quad.attributes.position);
    g.setAttribute("uv", quad.attributes.uv);
    g.setAttribute("at", this.at.setUsage(DynamicDrawUsage));
    g.setAttribute("info", this.info.setUsage(DynamicDrawUsage));
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        vertexShader: /* glsl */ `attribute vec4 at; attribute vec2 info; varying vec2 vUv2; varying vec2 vInfo;
          void main(){ vUv2 = uv; vInfo = info; vec4 v = viewMatrix * vec4(at.xyz, 1.); v.xy += position.xy * vec2(at.w, .06); gl_Position = projectionMatrix * v; }`,
        fragmentShader: /* glsl */ `varying vec2 vUv2; varying vec2 vInfo;
          void main(){ vec2 e = min(vUv2, 1. - vUv2) * vec2(12., 1.); bool rim = e.x < .22 || e.y < .2;
            vec3 full = vInfo.y > 1.5 ? vec3(.62,.5,.4) : vInfo.y > .5 ? vec3(.08,.42,.6) : mix(vec3(.75,.02,.05), vec3(.62,.08,.3), vInfo.x);
            vec3 c = rim ? vec3(.01) : vUv2.x < vInfo.x ? full : vec3(.05,.03,.05); gl_FragColor = vec4(c, rim ? .8 : .95); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  begin() {
    this.count = 0;
  }

  put(x: number, y: number, z: number, width: number, share: number, look: "alien" | "drill" | "crust" = "alien") {
    if (this.count >= BARS) return;
    this.at.setXYZW(this.count, x, y, z, width);
    this.info.setXY(this.count++, share, look === "alien" ? 0 : look === "drill" ? 1 : 2);
  }

  end() {
    this.mesh.geometry.instanceCount = this.count;
    this.at.needsUpdate = this.info.needsUpdate = true;
  }
}

/** Range disc and the stretch of path it covers, for placing and selecting. */
export class RangeView {
  readonly group = new Group();
  private disc: Mesh<PlaneGeometry, ShaderMaterial>;
  private strip: Mesh<BufferGeometry, MeshBasicMaterial>;
  private cell: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private key = "";

  constructor(private map: GameMap) {
    const flat = () => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.disc = new Mesh(
      flat(),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: DoubleSide,
        uniforms: { uColor: { value: new Color() }, uSize: { value: 1 } },
        vertexShader: "varying vec2 vP; void main(){ vP = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uSize; varying vec2 vP;
          void main(){ float r = length(vP) * uSize; float edge = smoothstep(.055, .015, abs(r - uSize + .05)); if (r > uSize) discard;
            gl_FragColor = vec4(uColor, edge * .75 + .035 + .1 * pow(r / uSize, 6.)); }`,
      }),
    );
    this.strip = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: 0x59d9ff, transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    this.cell = new Mesh(flat(), new MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false, depthTest: false }));
    this.disc.renderOrder = 4;
    this.strip.renderOrder = this.cell.renderOrder = 5;
    this.group.add(this.disc, this.strip, this.cell);
    this.group.visible = false;
  }

  hide() {
    this.group.visible = false;
  }

  show(at: Point, range: number, ok = true) {
    this.group.visible = true;
    const color = ok ? 0x59d9ff : 0xff3b47;
    const y = cellHeight(this.map, at.x, at.y) + 0.03;
    const x = worldX(this.map, at.x);
    const z = worldZ(this.map, at.y);
    this.cell.position.set(x, y, z);
    this.cell.scale.setScalar(0.96);
    this.cell.material.color.set(color);
    this.disc.visible = this.strip.visible = range > 0;
    this.disc.position.set(x, 0.05, z);
    this.disc.scale.setScalar(Math.max(0.01, range * 2));
    this.disc.material.uniforms.uColor.value.set(color);
    this.disc.material.uniforms.uSize.value = range;
    const key = `${at.x},${at.y},${range}`;
    if (key === this.key || !range) return;
    this.key = key;
    const points: number[] = [];
    for (const [from, to] of coverage(this.map, at, range)) {
      for (let d = from; d < to - 0.05; d += 0.2) {
        const quad = [d, Math.min(d + 0.2, to)].flatMap((e) => {
          const p = smoothAt(this.map, e);
          const q = smoothAt(this.map, e + 0.05);
          const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
          const n = { x: (-(q.y - p.y) / l) * 0.3, z: ((q.x - p.x) / l) * 0.3 };
          const h = -PATH_DEPTH + 0.05;
          return [[worldX(this.map, p.x) + n.x, h, worldZ(this.map, p.y) + n.z], [worldX(this.map, p.x) - n.x, h, worldZ(this.map, p.y) - n.z]];
        });
        points.push(...quad[0], ...quad[1], ...quad[2], ...quad[1], ...quad[3], ...quad[2]);
      }
    }
    this.strip.geometry.dispose();
    this.strip.geometry = new BufferGeometry();
    this.strip.geometry.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  }
}
