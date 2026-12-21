import { AmbientLight, Box3, DirectionalLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import type { Genome, TowerKind } from "../sim/types";
import { createModel } from "./models";

const icons = new Map<string, string>();
const SIZE = 192;

/** Pictures of the real models, drawn when first asked for. */
export function modelIcons(wanted: [kind: TowerKind | "drill", genome?: Genome][]) {
  const missing = wanted.filter(([k, g]) => !icons.has(`${k}-${g}`));
  if (missing.length) {
    const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(SIZE, SIZE);
    const camera = new PerspectiveCamera(24, 1, 0.1, 20);
    for (const [kind, genome] of missing) {
      const scene = new Scene();
      const key = new DirectionalLight(0xffe6c8, 5);
      key.position.set(-2, 4, 3);
      const rim = new DirectionalLight(0x6fc8ff, 5);
      rim.position.set(3, 2, -3);
      const { root, head } = createModel(kind, 1, genome);
      head.rotation.y = -0.6;
      scene.add(key, rim, new AmbientLight(0xbfd8e0, 1.8), root);
      const c = new Box3().setFromObject(root).getCenter(new Vector3());
      camera.position.set(c.x + 1.4, c.y + 1.5, c.z + 2.4);
      camera.lookAt(c);
      renderer.render(scene, camera);
      icons.set(`${kind}-${genome}`, renderer.domElement.toDataURL());
    }
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return (kind: TowerKind | "drill", genome?: Genome) => icons.get(`${kind}-${genome}`)!;
}
