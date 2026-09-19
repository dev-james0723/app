/** Only these bundled art files are public; user-uploaded pet assets stay private. */
export const GARDEN_GENERATED_MODELS = {
  sakura: '/models/garden/tripo-v1/sakura.glb',
  cliff: '/models/garden/tripo-v1/cliff.glb',
  torii: '/models/garden/tripo-v2/torii.glb',
  bench: '/models/garden/tripo-v2/bench.glb',
  stoneLantern: '/models/garden/tripo-v2/stone-lantern.glb',
  roseArch: '/models/garden/tripo-v2/pergola.glb',
  waterLily: '/models/garden/tripo-v2/water-lily.glb',
} as const;

export function isGardenGeneratedModelPath(pathname: string) {
  return Object.values(GARDEN_GENERATED_MODELS).some(path => path === pathname);
}
