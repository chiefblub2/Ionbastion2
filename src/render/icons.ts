import { AmbientLight, Box3, DirectionalLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import type { TowerKind } from "../sim/types";
import { createModel } from "./models";

/** Pictures of the real models for the build bar. */
export function modelIcons(kinds: (TowerKind | "drill")[], size = 192) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size);
  const camera = new PerspectiveCamera(24, 1, 0.1, 20);
  const icons = new Map<string, string>();
  for (const kind of kinds) {
    const scene = new Scene();
    const key = new DirectionalLight(0xffe6c8, 5);
    key.position.set(-2, 4, 3);
    const rim = new DirectionalLight(0x6fc8ff, 5);
    rim.position.set(3, 2, -3);
    const { root, head } = createModel(kind, 1);
    head.rotation.y = -0.6;
    scene.add(key, rim, new AmbientLight(0xbfd8e0, 1.8), root);
    const box = new Box3().setFromObject(root);
    const c = box.getCenter(new Vector3());
    camera.position.set(c.x + 1.4, c.y + 1.5, c.z + 2.4);
    camera.lookAt(c);
    renderer.render(scene, camera);
    icons.set(kind, renderer.domElement.toDataURL());
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return icons;
}
