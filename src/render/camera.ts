import { PerspectiveCamera, Vector3 } from "three";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** A camera on a boom over the board: pan, turn, zoom. Every input sets a goal and the view glides there. */
export class BoardCamera {
  readonly camera = new PerspectiveCamera(32, 1, 0.5, 140);
  private goal = { x: 0, z: 0, yaw: 0, zoom: 1 };
  private now = { ...this.goal };
  private fit = 24;
  private shake = 0;

  constructor(private board: { width: number; height: number }) {}

  resize(width: number, height: number) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const v = Math.tan((this.camera.fov * Math.PI) / 360);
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
    this.goal.zoom = clamp(this.goal.zoom * factor, 0.28, 1.15);
  }

  reset() {
    const turns = Math.round(this.goal.yaw / (Math.PI * 2)) * Math.PI * 2;
    this.goal = { x: 0, z: 0, yaw: turns, zoom: 1 };
  }

  look(x: number, z: number, zoom: number, yaw = 0) {
    this.goal = { x, z, zoom, yaw };
    this.now = { ...this.goal };
  }

  kick(strength: number) {
    this.shake = Math.max(this.shake, strength);
  }

  update(dt: number, time: number) {
    const k = 1 - Math.exp(-dt * 9);
    for (const key of ["x", "z", "yaw", "zoom"] as const) this.now[key] += (this.goal[key] - this.now[key]) * k;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const { x, z, yaw, zoom } = this.now;
    // Close up the view drops lower, for a look along the path.
    const pitch = 0.66 + 0.36 * clamp((zoom - 0.28) / 0.6, 0, 1);
    const d = this.fit * zoom;
    const s = this.shake * 0.14;
    const target = new Vector3(x + Math.sin(time * 61) * s, 0, z + 1.0 * zoom + Math.cos(time * 53) * s);
    this.camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, target.z + Math.cos(yaw) * Math.cos(pitch) * d);
    this.camera.lookAt(target);
  }
}
