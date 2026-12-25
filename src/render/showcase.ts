import { AdditiveBlending, Box3, Color, type FogExp2, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from "three";
import { GENOMES } from "../content/genomes";
import type { Genes } from "../sim/mutation";
import type { TowerKind } from "../sim/types";
import { BIOMES, type BiomeLook } from "./biome";
import { type Model, type Piece, createModel, pieceOf } from "./models";
import { CONCRETE, DARK, ION, LAMP, ORANGE, STEEL } from "./palette";
import type { Quality } from "./quality";
import { Stage } from "./stage";
import { Parts, SOLID, TIME, WORLD, box, cyl, limb, ring, useSkins } from "./surface";

export interface Exhibit {
  kind: TowerKind;
  level: number;
  genes: Genes;
  /** What the player has just put on: it lights up for a moment. */
  fresh?: Piece;
}

/** Light of the workshop: warm lamps from the front, cold ones behind, darkness around. */
const HALL: BiomeLook = {
  ...BIOMES.colony,
  haze: 0x0a1114,
  // Set by the distance of the camera, see `look`.
  fog: 0.1,
  sun: { color: 0xffe2bd, power: 4.2 },
  rim: { color: 0x74c4ff, power: 2.6 },
  sky: { above: 0x9cc4d4, below: 0x20262c, power: 0.7 },
  canopy: 0,
};
/** Radians per second it turns by itself, and how long it rests after a hand has turned it. */
const TURN = 0.22;
const REST = 2.5;
const FLASH = 1.1;

/** The room: a turntable on a concrete floor, workbenches and lamps in the dark behind it. */
function hall() {
  const p = new Parts();
  p.add(cyl(9, 9, 0.1, 40), { ...CONCRETE, color: 0x363c3f, grain: 1.3 }, { at: [0, -0.17, 0] });
  // Seams of the floor.
  for (let i = -4; i <= 4; i++) if (i) for (const rot of [0, Math.PI / 2]) p.add(box(0.03, 0.012, 16, 0.004), DARK, { at: rot ? [0, -0.118, i * 1.5] : [i * 1.5, -0.118, 0], rot: [0, rot, 0] });
  p.add(cyl(1.42, 1.5, 0.11, 56), DARK, { at: [0, -0.065, 0] });
  p.add(ring(1.36, 0.013, 72), { ...ION, glow: 1.1 }, { at: [0, -0.012, 0] });
  p.around(24, box(0.07, 0.012, 0.12, 0.004), ORANGE, { radius: 1.68, at: [0, -0.114, 0] });
  // Racks and tools along the back.
  for (const [x, z, w, h] of [[-4.6, 4.4, 1.7, 1.5], [-2.3, 5.2, 1.5, 2.1], [0.1, 5.5, 1.9, 1.3], [2.6, 5.1, 1.5, 2.3], [4.8, 4.3, 1.8, 1.6]]) {
    p.add(box(w, h, 0.6, 0.04), { ...STEEL, color: 0x2c353a }, { at: [x, h / 2 - 0.2, z] });
    p.add(box(w * 0.9, 0.05, 0.04, 0.01), { ...(x > 0 ? ION : LAMP), glow: 0.5 }, { at: [x, h - 0.36, z - 0.32] });
    for (let k = 0; k < 4; k++) p.add(cyl(0.09, 0.09, 0.4 + (k % 3) * 0.12, 12), k % 2 ? ORANGE : DARK, { at: [x + (k - 1.5) * w * 0.2, h * 0.32, z - 0.36] });
    p.add(box(w * 0.96, 0.06, 0.34, 0.02), DARK, { at: [x, h * 0.12, z - 0.4] });
  }
  // Arms that hold the tools, reaching over the table from behind.
  for (const side of [-1, 1]) {
    p.add(cyl(0.2, 0.26, 0.5, 16), ORANGE, { at: [side * 2.5, 0.05, 2.1] });
    p.add(limb([[side * 2.5, 0.2, 2.1], [side * 2.75, 1.2, 2], [side * 2.2, 1.95, 1.5]], 0.11, 0.075, 10, 14), { ...ORANGE, color: 0xb8561c });
    p.add(limb([[side * 2.2, 1.95, 1.5], [side * 1.75, 1.8, 1.15], [side * 1.55, 1.5, 0.95]], 0.07, 0.05, 10, 10), STEEL);
    p.add(cyl(0.03, 0.06, 0.22, 10), DARK, { at: [side * 1.53, 1.4, 0.93] });
    p.add(cyl(0.032, 0.032, 0.02, 10), ION, { at: [side * 1.53, 1.29, 0.93] });
  }
  const mesh = new Mesh(p.build(), SOLID);
  mesh.receiveShadow = mesh.castShadow = true;
  return mesh;
}

/** The workshop: one tower, large, on a turntable. Shown instead of the board, on the same canvas and by the same renderer. */
export class Showcase {
  readonly stage: Stage;
  private camera = new PerspectiveCamera(26, 1, 0.1, 40);
  private table = new Group();
  private model?: Model;
  private flash: Mesh[] = [];
  private glow = new MeshBasicMaterial({ color: 0x59d9ff, transparent: true, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  private age = FLASH;
  /** A genome lights up in its own colour. */
  private shine = ION.color;
  /** How large the tower is: its reach around the middle and its height; `now` follows `goal`. */
  private goal = { reach: 0.8, tall: 1 };
  private now?: { reach: number; tall: number };
  private yaw = 0.7;
  private rest = 0;
  private held = { span: WORLD.uSpan.value.clone(), veil: WORLD.uVeil.value.x };

  /** `room` is the part of the page the tower may fill, in pixels of the host. */
  constructor(private host: HTMLElement, quality: Quality, private room: () => { left: number; top: number; width: number; height: number } | undefined, private calm: boolean) {
    this.stage = new Stage(host, this.camera, { ...quality, shadowMap: Math.min(2048, quality.shadowMap) }, 4, HALL);
    useSkins(this.stage.renderer, quality.skins);
    WORLD.uSpan.value.set(1, 1, 0, 0);
    WORLD.uVeil.value.x = 0;
    this.stage.scene.add(hall(), this.table);
    this.resize();
  }

  show({ kind, level, genes, fresh }: Exhibit) {
    if (this.model) this.table.remove(this.model.root);
    this.dim();
    this.model = createModel(kind, level, genes);
    const { root, base, head, barrel } = this.model;
    // Measured before it stands on the table, whose turn would change the box.
    const box = new Box3().setFromObject(root);
    this.table.add(root);
    this.goal = { reach: Math.max(0.75, ...[box.min.x, box.max.x, box.min.z, box.max.z].map(Math.abs)), tall: box.max.y };
    this.now ??= { ...this.goal };
    if (!fresh) return;
    // The same shapes once more in light only, so nothing but the new piece shines.
    const piece = pieceOf(kind, level, genes, fresh);
    for (const [where, parent] of [["base", base], ["head", head], ["barrel", barrel]] as const) {
      const shape = piece[where];
      if (!shape) continue;
      const mesh = new Mesh(shape, this.glow);
      parent.add(mesh);
      this.flash.push(mesh);
    }
    const genome = fresh === "genome" ? genes.genome : fresh === "twin" ? genes.twin : undefined;
    this.shine = genome ? new Color(GENOMES[genome].color).getHex() : ION.color;
    this.age = 0;
  }

  get filled() {
    return !!this.model;
  }

  private dim() {
    for (const mesh of this.flash) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    this.flash = [];
    this.age = FLASH;
  }

  /** Turned by hand, in radians. */
  turn(by: number) {
    this.yaw += by;
    this.rest = REST;
  }

  resize() {
    this.stage.resize(this.host.clientWidth, this.host.clientHeight);
  }

  render(real: number) {
    TIME.value += real;
    this.rest = Math.max(0, this.rest - real);
    if (!this.rest && !this.calm) this.yaw += real * TURN;
    this.table.rotation.y = this.yaw;
    if (this.age < FLASH) {
      this.age += real;
      const left = Math.max(0, 1 - this.age / FLASH);
      this.glow.color = new Color(this.shine).multiplyScalar(0.9 * left * left);
      if (!left) this.dim();
    }
    this.look(real);
    this.stage.render(real, true);
  }

  /** Puts the tower into the middle of its room, as large as it fits at every turn. */
  private look(real: number) {
    const { now, goal, camera, host } = this;
    const [w, h] = [host.clientWidth, host.clientHeight];
    const room = this.room() ?? { left: 0, top: 0, width: w, height: h };
    if (!now || !w || !h || !room.width || !room.height) return;
    const ease = 1 - Math.exp(-real * 7);
    now.reach += (goal.reach - now.reach) * ease;
    now.tall += (goal.tall - now.tall) * ease;
    // Seen from above, the table adds to the height.
    const high = now.tall * 0.95 + now.reach * 0.75;
    const scale = Math.min(room.width / (now.reach * 2.1), room.height / (high * 1.12));
    const away = h / scale / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const middle = new Vector3(0, now.tall * 0.44, 0);
    camera.position.copy(new Vector3(-0.12, 0.42, -1).normalize().multiplyScalar(away)).add(middle);
    camera.lookAt(middle);
    (this.stage.scene.fog as FogExp2).density = 0.52 / away;
    camera.aspect = w / h;
    camera.setViewOffset(w, h, w / 2 - (room.left + room.width / 2), h / 2 - (room.top + room.height / 2), w, h);
    camera.updateProjectionMatrix();
  }

  /** Gives the light and mist of the board back. */
  dispose() {
    this.dim();
    this.glow.dispose();
    this.stage.dispose();
    WORLD.uSpan.value.copy(this.held.span);
    WORLD.uVeil.value.x = this.held.veil;
  }
}
