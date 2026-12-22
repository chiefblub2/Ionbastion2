import {
  BackSide,
  Color,
  DirectionalLight,
  FogExp2,
  HalfFloatType,
  HemisphereLight,
  InstancedMesh,
  Light,
  Mesh,
  MeshBasicMaterial,
  NoToneMapping,
  PCFShadowMap,
  PMREMGenerator,
  type PerspectiveCamera,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
  type Texture,
} from "three";
import {
  BloomEffect,
  BrightnessContrastEffect,
  EffectComposer,
  EffectPass,
  HueSaturationEffect,
  RenderPass,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from "postprocessing";
import { N8AOPostPass } from "n8ao";
import type { Quality } from "./quality";
import { isShared } from "./shared";

const HAZE = 0x17303a;
const SUN = new Vector3(-9, 15, -7);

/** Light from all around, for reflections on metal and chitin: a dusk sky with a few bright clouds. */
function sky(renderer: WebGLRenderer) {
  const world = new Scene();
  world.add(
    new Mesh(
      new SphereGeometry(20, 32, 16),
      new ShaderMaterial({
        side: BackSide,
        vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: /* glsl */ `varying vec3 vP; void main(){
          vec3 c = mix(vec3(.95,.5,.28), vec3(.09,.28,.4), smoothstep(-.05,.45,vP.y));
          c = mix(c, vec3(.05,.04,.07), smoothstep(.0,-.25,vP.y));
          c += vec3(1.,.8,.55) * 5. * pow(max(0., dot(vP, normalize(vec3(-9.,8.,-7.)))), 24.);
          gl_FragColor = vec4(c, 1.); }`,
      }),
    ),
  );
  for (const [x, y, z, r] of [[8, 9, 4, 2.2], [-6, 12, 6, 1.6], [3, 13, -7, 1.8]]) {
    const cloud = new Mesh(new SphereGeometry(r, 12, 8), new MeshBasicMaterial({ color: new Color(1.8, 2.3, 2.6) }));
    cloud.position.set(x, y, z);
    world.add(cloud);
  }
  const pmrem = new PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(world, 0.03);
  pmrem.dispose();
  return texture;
}

let gpu: { renderer: WebGLRenderer; sky: Texture } | undefined;
/** One renderer for the whole session: a second one would stay in memory, held by the shared materials and models. */
function device() {
  if (gpu) return gpu;
  const renderer = new WebGLRenderer({ antialias: false, powerPreference: "high-performance", stencil: false });
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return (gpu = { renderer, sky: sky(renderer) });
}

/** Light and picture finish of one view. Knows nothing about the game. */
export class Stage {
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  private composer: EffectComposer;

  constructor(host: HTMLElement, private camera: PerspectiveCamera, private quality: Quality, reach: number) {
    const { renderer, sky } = device();
    this.renderer = renderer;
    host.append(this.renderer.domElement);
    const { scene } = this;
    scene.background = new Color(HAZE);
    scene.fog = new FogExp2(HAZE, 0.0135);
    scene.environment = sky;
    scene.environmentIntensity = 0.55;

    const sun = new DirectionalLight(0xffdcb0, 3.6);
    sun.position.copy(SUN);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(quality.shadowMap);
    sun.shadow.radius = 2.5;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 45 });
    const rim = new DirectionalLight(0x6fb4ff, 0.8);
    rim.position.set(8, 7, -12);
    scene.add(sun, rim, new HemisphereLight(0x8fd0dc, 0x2a1a30, 0.55));

    this.composer = new EffectComposer(this.renderer, { frameBufferType: HalfFloatType });
    this.composer.addPass(new RenderPass(scene, camera));
    if (quality.ambientOcclusion) {
      const ao = new N8AOPostPass(scene, camera);
      Object.assign(ao.configuration, { aoRadius: 0.9, distanceFalloff: 0.6, intensity: 2.6, halfRes: true, gammaCorrection: false });
      ao.configuration.color = new Color(0x050310);
      ao.setQualityMode("Medium");
      this.composer.addPass(ao);
    }
    this.composer.addPass(
      new EffectPass(
        camera,
        ...(quality.bloom ? [new BloomEffect({ intensity: 0.9, luminanceThreshold: 0.85, luminanceSmoothing: 0.3, mipmapBlur: true, radius: 0.72 })] : []),
        new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
        new HueSaturationEffect({ saturation: 0.1 }),
        new BrightnessContrastEffect({ brightness: 0.015, contrast: 0.07 }),
        new VignetteEffect({ offset: 0.28, darkness: 0.55 }),
      ),
    );
    this.composer.addPass(new EffectPass(camera, new SMAAEffect()));
  }

  resize(width: number, height: number) {
    // A phone has few but dense pixels: more of them stay cheap and are needed for a sharp picture.
    const small = Math.min(width, height) <= 540 ? 1.6 : 1;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.quality.pixelRatio * small));
    this.composer.setSize(width, height);
  }

  render(dt: number) {
    this.composer.render(dt);
  }

  /** Frees everything that belongs to this view; the renderer and whatever is marked as shared stay. */
  dispose() {
    this.composer.dispose();
    this.scene.traverse((o) => {
      if (o instanceof InstancedMesh || o instanceof Light) o.dispose();
      if (!(o instanceof Mesh)) return;
      for (const part of [o.geometry, o.material].flat()) if (!isShared(part)) part.dispose();
    });
    this.scene.clear();
  }

  get view() {
    return this.camera;
  }
}
