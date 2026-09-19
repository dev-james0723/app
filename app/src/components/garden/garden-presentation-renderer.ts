import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/** Broad outdoor bounce only: the live directional light owns the moving sun. */
function createOutdoorEnvironment(renderer: THREE.WebGLRenderer) {
  const environmentScene = new THREE.Scene();
  const geometry = new THREE.SphereGeometry(10, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    toneMapped: false,
    uniforms: {
      zenith: { value: new THREE.Color('#b8d8f1') },
      horizon: { value: new THREE.Color('#ffe8c2') },
      ground: { value: new THREE.Color('#6c7963') },
    },
    vertexShader: `varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    // PMREM consumes linear radiance; no display conversion or tone mapping here.
    fragmentShader: `varying vec3 direction;
      uniform vec3 zenith, horizon, ground;
      void main() {
        float height = normalize(direction).y;
        vec3 radiance = mix(ground, horizon, smoothstep(-.65, .02, height));
        radiance = mix(radiance, zenith, smoothstep(.02, .9, height));
        gl_FragColor = vec4(radiance, 1.);
      }`,
  });
  environmentScene.add(new THREE.Mesh(geometry, material));
  const generator = new THREE.PMREMGenerator(renderer);
  try {
    const environment = generator.fromScene(environmentScene, .025, .1, 25, { size: 128 });
    environment.texture.name = 'Garden outdoor sky and ground bounce';
    return environment;
  } finally {
    generator.dispose();
    geometry.dispose();
    material.dispose();
  }
}

/**
 * Owns presentation resources, never an animation loop. Call setSize with logical
 * CSS pixels AFTER renderer.setPixelRatio/setSize, including adaptive DPR changes.
 * The caller retains control of exposure and scene.environmentIntensity.
 */
export function createGardenPresentationRenderer(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  enhanced: boolean,
) {
  const previousEnvironment = scene.environment;
  const previousAutoReset = renderer.info.autoReset;
  const environment = createOutdoorEnvironment(renderer);
  scene.environment = environment.texture;
  renderer.info.autoReset = false;

  const composer = enhanced ? new EffectComposer(renderer) : null;
  const renderPass = composer ? new RenderPass(scene, camera) : null;
  const bloom = composer ? new UnrealBloomPass(new THREE.Vector2(1, 1), .16, .3, 1.15) : null;
  const output = composer ? new OutputPass() : null;
  let pixelRatio = renderer.getPixelRatio();
  let disposed = false;

  if (composer && renderPass && bloom && output) {
    // Offscreen rendering does not inherit the canvas's antialias option.
    // Two samples preserve leaf/rope edges without a full four-sample HDR budget.
    const samples = Math.min(2, renderer.capabilities.maxSamples);
    composer.renderTarget1.samples = samples;
    composer.renderTarget2.samples = samples;
    composer.addPass(renderPass);
    composer.addPass(bloom);
    // r180 renders intermediate targets in linear HDR. OutputPass applies the
    // renderer's ACES/exposure and sRGB conversion once, at the end of the chain.
    composer.addPass(output);
  }

  return {
    render() {
      if (disposed) return;
      // Keep diagnostics honest: include scene, shadows, bloom and output draws.
      renderer.info.reset();
      if (composer) composer.render(0);
      else renderer.render(scene, camera);
    },
    setSize(width: number, height: number) {
      if (!composer || disposed) return;
      const nextPixelRatio = renderer.getPixelRatio();
      if (nextPixelRatio !== pixelRatio) {
        pixelRatio = nextPixelRatio;
        composer.setPixelRatio(pixelRatio);
      }
      composer.setSize(Math.max(1, Math.floor(width)), Math.max(1, Math.floor(height)));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      renderPass?.dispose();
      bloom?.dispose();
      // Three r180's UnrealBloomPass.dispose omits this separately owned material.
      bloom?.materialHighPassFilter.dispose();
      output?.dispose();
      composer?.dispose();
      if (scene.environment === environment.texture) scene.environment = previousEnvironment;
      environment.dispose();
      renderer.info.autoReset = previousAutoReset;
    },
  };
}
