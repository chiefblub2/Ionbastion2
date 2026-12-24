import { AdditiveBlending, Color, CylinderGeometry, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, ShaderMaterial, Vector3 } from "three";
import { TIME } from "./surface";

const ROOM = 120;
const AHEAD = new Vector3(1, 0, 0);

/** The links between towers: thin lines with light running along them, one draw call. */
export class LinkView {
  readonly group = new Group();
  private mesh: InstancedMesh<CylinderGeometry, ShaderMaterial>;
  private tint = new InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private matrix = new Matrix4();
  private turn = new Quaternion();
  private way = new Vector3();
  private mid = new Vector3();
  private size = new Vector3();
  private colour = new Color();

  constructor() {
    const shape = new CylinderGeometry(1, 1, 1, 8, 1, true).rotateZ(-Math.PI / 2);
    shape.setAttribute("tint", this.tint);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: TIME },
      vertexShader: /* glsl */ `attribute vec4 tint; varying vec4 vTint; varying float vAlong; varying float vRim;
        void main(){ vTint = tint; vAlong = position.x + .5; vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.);
          vec3 n = normalize(mat3(modelViewMatrix * instanceMatrix) * vec3(0., position.yz)); vRim = abs(dot(n, normalize(-v.xyz)));
          gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */ `uniform float uTime; varying vec4 vTint; varying float vAlong; varying float vRim;
        void main(){ float run = fract(vAlong * vTint.a * .8 - uTime * .7); float beat = smoothstep(.0, .5, run) * smoothstep(1., .92, run);
          gl_FragColor = vec4(vTint.rgb * (.4 + 1.5 * beat) * vRim, 1.); }`,
    });
    this.mesh = new InstancedMesh(shape, material, ROOM);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.group.add(this.mesh);
    this.begin();
    this.end();
  }

  begin() {
    this.mesh.count = 0;
  }

  /** From one tower to another, starting `edge` cells away from their centres. */
  put(from: Vector3, to: Vector3, colour: number, width: number, edge: number) {
    if (this.mesh.count >= ROOM) return;
    this.way.subVectors(to, from);
    const long = this.way.length() - edge * 2;
    if (long <= 0) return;
    this.mid.copy(from).add(to).multiplyScalar(0.5);
    this.turn.setFromUnitVectors(AHEAD, this.way.normalize());
    const c = this.colour.set(colour);
    this.tint.setXYZW(this.mesh.count, c.r, c.g, c.b, long);
    this.mesh.setMatrixAt(this.mesh.count++, this.matrix.compose(this.mid, this.turn, this.size.set(long, width, width)));
  }

  end() {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tint.needsUpdate = true;
  }

  dispose() {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
