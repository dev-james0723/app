import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PET_MODEL_LIMIT, validateGardenPetGlb } from '@/lib/garden/pets';
import { GARDEN_GENERATED_MODELS } from '@/lib/garden/generated-assets';

type AssetId = keyof typeof GARDEN_GENERATED_MODELS;
type Entry = { state: 'loading' | 'ready' | 'error'; model?: THREE.Group };
const specs: Record<AssetId, { url: string; height: number; triangles: number; yaw?: number }> = {
  // First tree generation is a review candidate: sparse flowers failed art review.
  sakura: { url: GARDEN_GENERATED_MODELS.sakura, height: 3.8, triangles: 30000 },
  cliff: { url: GARDEN_GENERATED_MODELS.cliff, height: 3, triangles: 8000 },
  torii: { url: GARDEN_GENERATED_MODELS.torii, height: 2.8, triangles: 7000, yaw: Math.PI / 2 },
  bench: { url: GARDEN_GENERATED_MODELS.bench, height: .5, triangles: 4500 },
  stoneLantern: { url: GARDEN_GENERATED_MODELS.stoneLantern, height: 1.45, triangles: 5000 },
  roseArch: { url: GARDEN_GENERATED_MODELS.roseArch, height: 2.95, triangles: 10000, yaw: Math.PI / 2 },
  waterLily: { url: GARDEN_GENERATED_MODELS.waterLily, height: .6, triangles: 5500 },
};
const itemAssets: Record<string, AssetId> = {
  torii: 'torii', 'tea-bench': 'bench', 'stone-lantern': 'stoneLantern',
  'rose-arch': 'roseArch', 'water-lily': 'waterLily',
};

function release(root: THREE.Object3D) {
  const geometry = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    geometry.add(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      materials.add(m);
      for (const value of Object.values(m)) if (value instanceof THREE.Texture) textures.add(value);
    }
  });
  geometry.forEach(g => g.dispose());
  materials.forEach(m => m.dispose());
  const images = new Set<unknown>();
  textures.forEach(t => { images.add(t.source.data); t.dispose(); });
  images.forEach(i => { if (i && typeof i === 'object' && 'close' in i && typeof i.close === 'function') i.close(); });
}

// One owner per live Garden session; editor and world share immutable resources.
let shared: ReturnType<typeof createCache> | undefined;
function createCache() {
  const entries = new Map<AssetId, Entry>(), abort = new AbortController();
  let disposed = false, revision = 0, owners = 0;
  const request = (id: AssetId) => {
    if (entries.has(id) || disposed) return;
    const entry: Entry = { state: 'loading' }; entries.set(id, entry);
    void (async () => {
      const response = await fetch(specs[id].url, { signal: abort.signal });
      if (!response.ok || !response.body) throw new Error('Garden asset unavailable');
      const reader = response.body.getReader(), chunks: Uint8Array[] = [];
      let length = 0;
      try {
        while (true) {
          const { value, done } = await reader.read(); if (done) break;
          length += value.length;
          if (length > PET_MODEL_LIMIT) throw new Error('Garden asset too large');
          chunks.push(value);
        }
      } finally { await reader.cancel().catch(() => {}); }
      const bytes = new Uint8Array(length); let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      validateGardenPetGlb(bytes);
      const gltf = await new GLTFLoader().parseAsync(bytes.buffer, '');
      if (disposed) { release(gltf.scene); return; }
      try {
        let triangles = 0;
        gltf.scene.traverse(o => {
          if (!(o instanceof THREE.Mesh)) return;
          if (o instanceof THREE.SkinnedMesh) throw new Error('Static props cannot contain skins');
          triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
          o.castShadow = o.receiveShadow = true;
        });
        gltf.scene.rotation.y += specs[id].yaw ?? 0;
        const bounds = new THREE.Box3().setFromObject(gltf.scene), size = bounds.getSize(new THREE.Vector3());
        if (![size.x, size.y, size.z].every(v => Number.isFinite(v) && v > .001) || triangles > specs[id].triangles)
          throw new Error('Garden asset exceeds its validated geometry budget');
        const center = bounds.getCenter(new THREE.Vector3()), scale = specs[id].height / size.y;
        const normalized = new THREE.Group(), fitting = new THREE.Group(); normalized.add(fitting); fitting.add(gltf.scene);
        // Keep the placement parent pure: the source mesh is normalized in a child.
        fitting.scale.setScalar(scale);
        fitting.position.set(-center.x * scale, -(id === 'cliff' ? bounds.max.y : bounds.min.y) * scale, -center.z * scale);
        normalized.name = `Tripo ${id}`;
        normalized.userData.gardenImportedAsset = id;
        entry.model = normalized; entry.state = 'ready'; revision++;
      } catch (error) { release(gltf.scene); throw error; }
    })().catch(() => { if (!disposed) { entry.state = 'error'; revision++; } });
  };
  return {
    retain() { owners++; },
    release() {
      if (--owners !== 0) return;
      disposed = true; abort.abort();
      entries.forEach(e => { if (e.model) release(e.model); });
      entries.clear(); shared = undefined;
    },
    get revision() { return revision; },
    statuses() { return Object.fromEntries([...entries].map(([id, e]) => [id, e.state])); },
    instance(id: AssetId, ghost = false) {
      request(id); const source = entries.get(id)?.model; if (!source) return null;
      const root = source.clone(true), overrides = new Set<THREE.Material>();
      if (ghost) root.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        const clone = (m: THREE.Material) => {
          const copy = m.clone(); copy.transparent = true; copy.opacity = .65; copy.depthWrite = false;
          overrides.add(copy); return copy;
        };
        o.material = Array.isArray(o.material) ? o.material.map(clone) : clone(o.material);
        o.castShadow = false;
      });
      let removed = false;
      return { root, dispose() { if (removed) return; removed = true; root.removeFromParent(); overrides.forEach(m => m.dispose()); } };
    },
  };
}

export function acquireGardenAssets(options: { candidatePreview?: boolean } = {}) {
  const cache = shared ??= createCache(); cache.retain(); let disposed = false;
  return {
    get revision() { return cache.revision; },
    statuses: () => cache.statuses(),
    item(kind: string, ghost = false) {
      const id = itemAssets[kind] ?? (options.candidatePreview && kind === 'sakura-tree' ? 'sakura' : undefined);
      return id ? cache.instance(id, ghost) : null;
    },
    cliff() { return cache.instance('cliff'); },
    cliffs(transforms: THREE.Matrix4[]) {
      const source=cache.instance('cliff');if(!source)return null;
      const root=new THREE.Group(),batches:THREE.InstancedMesh[]=[];
      root.name='Generated cliff wall';root.userData.instanceCount=transforms.length;
      source.root.updateMatrixWorld(true);
      source.root.traverse(o=>{
        if(!(o instanceof THREE.Mesh))return;
        const batch=new THREE.InstancedMesh(o.geometry,o.material,transforms.length);
        transforms.forEach((matrix,i)=>batch.setMatrixAt(i,new THREE.Matrix4().multiplyMatrices(matrix,o.matrixWorld)));
        batch.castShadow=batch.receiveShadow=true;batch.computeBoundingBox();batch.computeBoundingSphere();root.add(batch);batches.push(batch);
      });
      source.dispose();let removed=false;
      return {root,dispose(){if(removed)return;removed=true;root.removeFromParent();batches.forEach(b=>b.dispose());}};
    },
    dispose() { if (!disposed) { disposed = true; cache.release(); } },
  };
}
