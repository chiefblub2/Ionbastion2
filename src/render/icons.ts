import { AmbientLight, Box3, Color, DataUtils, DirectionalLight, HalfFloatType, PerspectiveCamera, Scene, Vector3, WebGLRenderTarget } from "three";
import type { Genome, TowerKind } from "../sim/types";
import { createModel } from "./models";
import { QUALITY, loadQuality } from "./quality";
import { device } from "./stage";
import { WORLD, useSkins } from "./surface";

const icons = new Map<string, string>();
const SIZE = 192;
const keyOf = (kind: TowerKind | "drill", genome?: Genome, second = false) => `${kind}-${genome}-${second}`;

/** Pictures of the real models, drawn when first asked for, by the renderer of the board: a second one would need its own copy of every surface. */
export function modelIcons(wanted: [kind: TowerKind | "drill", genome?: Genome, second?: boolean][]) {
  const missing = wanted.filter((w) => !icons.has(keyOf(...w)));
  if (missing.length) {
    const renderer = device();
    useSkins(renderer, QUALITY[loadQuality()].skins);
    const target = new WebGLRenderTarget(SIZE, SIZE, { type: HalfFloatType, samples: 4 });
    const pixels = new Uint16Array(SIZE * SIZE * 4);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const paper = canvas.getContext("2d")!;
    const camera = new PerspectiveCamera(24, 1, 0.1, 20);
    const clear = renderer.getClearColor(new Color());
    const alpha = renderer.getClearAlpha();
    const glow = WORLD.uSpan.value.clone();
    const veil = WORLD.uVeil.value.x;
    // No mission's light or mist on a portrait.
    WORLD.uSpan.value.set(1, 1, 0, 0);
    WORLD.uVeil.value.x = 0;
    renderer.setClearColor(0, 0);
    for (const [kind, genome, second] of missing) {
      const scene = new Scene();
      const key = new DirectionalLight(0xffe6c8, 5);
      key.position.set(-2, 4, 3);
      const rim = new DirectionalLight(0x6fc8ff, 5);
      rim.position.set(3, 2, -3);
      const { root, head } = createModel(kind, 1, genome, second);
      head.rotation.y = kind === "railgun" ? 0.35 : -0.5;
      scene.add(key, rim, new AmbientLight(0xbfd8e0, 2.4), root);
      const c = new Box3().setFromObject(root).getCenter(new Vector3());
      camera.position.set(c.x + 1.4, c.y + 1.5, c.z + 2.4);
      camera.lookAt(c);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
      paper.putImageData(develop(pixels), 0, 0);
      icons.set(keyOf(kind, genome, second), canvas.toDataURL());
    }
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, alpha);
    WORLD.uSpan.value.copy(glow);
    WORLD.uVeil.value.x = veil;
    target.dispose();
  }
  return (kind: TowerKind | "drill", genome?: Genome, second?: boolean) => icons.get(keyOf(kind, genome, second))!;
}

/** Linear light, bottom row first, to a picture for the page. */
function develop(pixels: Uint16Array) {
  const image = new ImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const from = ((SIZE - 1 - y) * SIZE + x) * 4;
      const to = (y * SIZE + x) * 4;
      const a = Math.min(1, DataUtils.fromHalfFloat(pixels[from + 3]));
      for (let k = 0; k < 3; k++) {
        const v = a ? Math.min(1, DataUtils.fromHalfFloat(pixels[from + k]) / a) : 0;
        image.data[to + k] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
      }
      image.data[to + 3] = a * 255;
    }
  }
  return image;
}
