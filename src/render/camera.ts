import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from "three";
import { CALM } from "../ui/device";

const GROUND = new Plane(new Vector3(0, 1, 0), 0);
const MIN_ZOOM = 0.28;
const MAX_ZOOM = 1.15;

/** Pixels at the sides that belong to the interface; `tight` lets the board fill the rest. */
export interface Insets {
  left: number;
  right: number;
  tight: boolean;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** A camera on a boom over the board: pan, turn, zoom. Every input sets a goal and the view glides there. */
export class BoardCamera {
  readonly camera = new PerspectiveCamera(32, 1, 0.5, 140);
  private goal = { x: 0, z: 0, yaw: 0, zoom: 1 };
  private now = { ...this.goal };
  private fit = 24;
  private shake = 0;
  /** How far the view looks below the middle of the board, so a toolbar at the bottom hides none of it. */
  private low = 1;

  constructor(private board: { width: number; height: number }) {}

  resize(width: number, height: number, { left, right, tight }: Insets = { left: 0, right: 0, tight: false }) {
    this.camera.aspect = width / height;
    // The board is centred between the columns of the interface.
    if (left || right) this.camera.setViewOffset(width, height, (right - left) / 2, 0, width, height);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    const v = Math.tan((this.camera.fov * Math.PI) / 360);
    this.low = tight ? 0.25 : 1;
    if (tight) {
      this.fit = Math.max((this.board.width / 2 + 0.3) / (v * ((width - left - right) / height)) + 3.2, (this.board.height * 0.46) / v + 2.6);
      return;
    }
    // The whole board plus the interface around it fits at zoom 1.
    this.fit = Math.max((this.board.width / 2 + 0.6) / (v * this.camera.aspect) + 4.5, (this.board.height * 0.56) / v + 3);
  }

  pan(right: number, down: number) {
    const { yaw } = this.goal;
    const k = this.now.zoom;
    this.goal.x = clamp(this.goal.x + (right * Math.cos(yaw) + down * Math.sin(yaw)) * k, -this.board.width / 2, this.board.width / 2);
    this.goal.z = clamp(this.goal.z + (down * Math.cos(yaw) - right * Math.sin(yaw)) * k, -this.board.height / 2, this.board.height / 2);
  }

  turn(angle: number) {
    this.goal.yaw += angle;
  }

  zoom(factor: number) {
    this.goal.zoom = clamp(this.goal.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  }

  reset() {
    const turns = Math.round(this.goal.yaw / (Math.PI * 2)) * Math.PI * 2;
    this.goal = { x: 0, z: 0, yaw: turns, zoom: 1 };
  }

  look(x: number, z: number, zoom: number, yaw = 0) {
    this.goal = { x, z, zoom, yaw };
    this.now = { ...this.goal };
  }

  get zoomed() {
    return this.goal.zoom;
  }

  /** Whether the view left its starting place. */
  get moved() {
    const { x, z, zoom } = this.goal;
    return Math.abs(zoom - 1) > 0.05 || Math.abs(x) + Math.abs(z) > 0.5;
  }

  /** The ground under a screen point given in device coordinates (-1 to 1). */
  ground(at: Vector2) {
    const ray = new Raycaster();
    ray.setFromCamera(at, this.camera);
    return ray.ray.intersectPlane(GROUND, new Vector3()) ?? undefined;
  }

  /** Follows the fingers without delay: the ground point they took hold of stays under them. */
  drag(hold: Vector3, at: Vector2, zoom: number) {
    this.goal.zoom = clamp(zoom, MIN_ZOOM, 1);
    this.now = { ...this.goal };
    this.place();
    const under = this.ground(at);
    if (!under) return;
    // The further out, the less there is to move; the whole board always returns to the middle.
    const room = clamp((1 - this.goal.zoom) * 1.7, 0, 1) / 2;
    this.goal.x = clamp(this.goal.x + hold.x - under.x, -this.board.width * room, this.board.width * room);
    this.goal.z = clamp(this.goal.z + hold.z - under.z, -this.board.height * room, this.board.height * room);
    this.now = { ...this.goal };
    this.place();
  }

  kick(strength: number) {
    if (CALM.matches) return;
    this.shake = Math.max(this.shake, strength);
  }

  update(dt: number, time: number) {
    const k = 1 - Math.exp(-dt * 9);
    for (const key of ["x", "z", "yaw", "zoom"] as const) this.now[key] += (this.goal[key] - this.now[key]) * k;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const s = this.shake * 0.14;
    this.place(Math.sin(time * 61) * s, Math.cos(time * 53) * s);
  }

  private place(shakeX = 0, shakeZ = 0) {
    const { x, z, yaw, zoom } = this.now;
    // Close up the view drops lower, for a look along the path.
    const pitch = 0.66 + 0.36 * clamp((zoom - 0.28) / 0.6, 0, 1);
    const d = this.fit * zoom;
    const target = new Vector3(x + shakeX, 0, z + this.low * zoom + shakeZ);
    this.camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, target.z + Math.cos(yaw) * Math.cos(pitch) * d);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
  }
}
