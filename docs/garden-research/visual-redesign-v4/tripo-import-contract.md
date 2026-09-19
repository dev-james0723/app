# Tripo GLB integration contract

Execution state (updated 2026-09-12): **two real Tripo generations completed**. The mossy cliff is locally integrated and validated; the first Sakura tree failed art/footprint review and is disabled in normal gameplay. Tripo credits consumed: 80; remaining: 520. See [the first-batch receipt](../../../artifacts/garden-tripo-v1/RECEIPT.md) for measured assets, actual game captures and validation. The contract below remains the design guidance for future props; it does not mean the whole catalog has been generated.

## Keep game objects; replace their visual children

Import individual trees, benches, lanterns, gates, and rocks. A generated model of an entire island would bake furniture into one object and would not preserve the existing placement editor. Keep the current island surface, bridges, collision rules, catalog IDs, prices, ownership, and saved `EstateItem` poses.

Each instance needs a stable parent keyed by `EstateItem.id`. Set that parent's X/Z and Y rotation from `itemWorldPose`; attach a normalized GLB beneath it. Poses are **world coordinates**, including poses returned by `previewThemeItems`, so do not add the plot center again. Use the same visual fitting function for the scene, store/theme preview, and editor ghost.

The asset manifest should identify the existing item kind, versioned local GLB URL, source/generation receipt when available, content hash, authored orientation, ground pivot, target dimensions in meters, optional seat anchor, and measured resource budgets. An unavailable or unvalidated entry must not replace a working procedural item. A manifest entry saying `ready` is not sufficient evidence without the actual validated file.

## Integration points in this checkout

| Source | Current behavior | Required integration |
| --- | --- | --- |
| [`neighborhood-world.ts`](../../../app/src/components/garden/neighborhood-world.ts), `createNeighborhoodWorld`, item loop calling `buildGardenItem` | Rebuilds and merges procedural land when a JSON key of estate contents changes. | Resolve a validated asset for each existing `definition.id`; retain procedural fallback until ready. Include the asset library's content revision in the rebuild key if fallback replacement relies on rebuilding. |
| Same file, `mergeLandscape`, `clearLandscape` | Merges only meshes with one material, applies world transforms, clears every island's children, and disposes registered procedural geometry. | Keep imported models in a separate sibling layer with its own ownership. Do not attach an asynchronous GLB inside a group that is about to be cleared or merged. |
| [`island-editor-world.ts`](../../../app/src/components/garden/island-editor-world.ts), `modelKey` / `clear(ghost)` | Rebuilds the model only when the definition ID changes; destroys every ghost mesh's geometry. | Include asset version/readiness in the model key. Separate imported ghost cleanup from procedural cleanup. Continue using the same `itemBounds` footprint plane, valid/invalid coloring, `.04` preview lift, and live pose rotation. |
| [`personal-pet-model.ts`](../../../app/src/components/garden/personal-pet-model.ts), `attachPersonalPet` | Already performs bounded fetch, GLB validation, async parsing, late-result disposal, animation mixing, and cleanup. | Reuse these lifecycle patterns, but use prop-specific fitting and shared-resource ownership described below. |
| [`island-layout.ts`](../../../app/src/lib/garden/island-layout.ts), `itemBounds` / `placementIssue`; [`neighborhood.ts`](../../../app/src/lib/garden/neighborhood.ts), `gardenLandObstacles` | Determines rotated placement rectangles, legal island area, bridge clearance, and collision proxies from catalog data. | Keep these authoritative. Do not derive gameplay collision or grid occupancy from a generated model's arbitrary bounding box. |
| [`island-seating.ts`](../../../app/src/lib/garden/island-seating.ts), `sitOnIslandSeat` | Sits at the item's X/Z center, faces its angle, and sets rest height to `.50` m for `tea-bench`, `.58` m for other seats. | Fit the imported seat to these anchors, or add one shared anchor resolver used by both import fitting and the seating function. |

## Coordinates and fitting

Use meters, Y up, an explicitly authored forward direction, and a ground contact pivot at local Y=0. A wrapper group should apply orientation and fitting transforms so the item's parent remains a pure placement transform. Preserve aspect ratio with uniform scale; adjust an asset during preparation if it cannot fit cleanly. Run `updateMatrixWorld(true)` before measuring, and reject empty, nonfinite, implausibly thin, or enormous bounds.

Current placement half-extents are `(catalog dimension × 1.7 − 0.3) / 2`. Furniture, trunks, and other solid ground-level forms must respect that envelope and their interaction approach space. Tree crowns may deliberately overhang above head height; that exception does not enlarge the saved footprint. The existing pet loader scales the longest dimension to one meter—**do not copy that rule for all props**. Benches, gates, and trees need authored target sizes, and seating must be fitted using its seat plane rather than whole-model height alone.

A generated bench whose seat is shifted or rotated inside its mesh will produce incorrect sitting even if its overall bounds look right. Prefer correcting its origin/orientation in the asset. If an anchor is necessary, define local X/Y/Z and yaw, transform it with the same placement parent, and retain the existing saved stand position and stand-up behavior. Do not create a second collision system for imported seats.

## Loading and ownership contract

Suggested interface shape, to be adapted to the staged loader:

```ts
type AssetState = 'loading' | 'ready' | 'error';
type PropHandle = {
  root: THREE.Group;
  dispose(): void; // Idempotent; cancels this consumer and prevents late attachment.
};

attachGardenProp(
  parent: THREE.Group,
  asset: ValidatedGardenAsset,
  options: {
    mode: 'world' | 'ghost';
    onState(state: AssetState): void;
  },
): PropHandle;
```

Give each world rebuild and ghost selection a generation token. Fetches can be aborted; `GLTFLoader.parseAsync` can still finish after cancellation. Check the token/disposed flag after each asynchronous boundary, release late results, and suppress stale callbacks. On a new estate revision, remove/release old instances before attaching replacements. Never allow a late load to resurrect a sold, stored, moved, or deselected item. A shared pending load requires reference counting so cancelling one ghost does not cancel a visible world instance using the same asset.

Use the pet loader's bounded streaming fetch, response checks, embedded GLB validation, and cancellation pattern. [`validateGardenPetGlb`](../../../app/src/lib/garden/pets.ts) currently accepts self-contained GLB 2.0, rejects external image/buffer URIs and required extensions, and caps bytes, nodes, materials, images, animations, and vertices. These are useful starting checks, not a complete production prop budget: also validate triangle counts, texture dimensions/decoded memory, and finite transformed geometry. Compressed or extension-dependent Tripo exports need explicit supported decoders or offline conversion; do not silently assume the existing parser supports them.

Prefer one cache owner for original geometry, materials, textures, and image bitmaps. Instances can share immutable geometry/textures; ghost materials must be cloned before changing opacity, color, depth writing, or emissive state. Dispose only those material overrides when a ghost disappears. Do not run the existing `clear(ghost)` disposer over cache-owned geometry. For a unique owned GLB, deduplicate geometry/material/texture releases with sets; close image bitmaps once. A generic `scene.clone(true)` shares geometry/material references and therefore does not establish independent ownership.

Keep procedural visuals visible through loading and failure, with the current selection/placement interaction intact. Swap only a validated ready asset, and remove the old fallback atomically. For merged fallbacks, rebuild the affected batch with a changed asset revision; simply adding the GLB would render both versions. Cache failures by asset version to avoid a request every frame. No generator calls or provider credentials belong in the browser render loop.

## Batching, animation, and performance

The current static merge path cannot safely consume arbitrary GLBs: it skips material arrays, clears their source hierarchy, and expects compatible geometry attributes. Keep multi-material imports intact initially. Later, batch compatible **static** primitives by shared geometry/material, maintaining transforms and per-instance bounds. Count each material group as a draw call; one GLB is not necessarily one draw call. Do not erase UVs, tangents, morph targets, or skin attributes merely to make a merge succeed.

Skinned characters and animated pets require their hierarchy, independent skeleton instances, and animation mixers. Use a skeleton-aware clone for repeated skinned models; do not feed them into `mergeLandscape` or the current procedural `buildCrowd` instancing path. Stop actions, uncache the mixer root, and release the correct ownership layer during teardown. Props should be static for the first integration pass; animated cloth/leaves can be a separate explicitly supported asset category.

Proposed preparation targets, **not measured Tripo results**: ordinary small props 2–10k triangles / 1–2 materials / ≤1024 px textures; hero trees or gates 15–40k triangles / ≤3 materials / ≤2048 px textures with a smaller distant variant. Treat these as per-asset ceilings subject to the existing full-world stress case, not permission to spend the ceiling on every instance. Avoid loading every catalog asset at startup; prioritize placed and previewed assets, cap concurrent downloads, and use a bounded cache. Keep shadow participation selective and verify mobile/battery behavior separately.

## Acceptance before marking a generated replacement ready

Record the real generation task ID and source receipt; validate the downloaded GLB and its bounds/material/texture budget; inspect it from all sides under the game's day/night light. In the actual game, verify move, 15-degree rotation, undo/redo, reload persistence, every applicable island size, and the same loaded geometry in the ghost. Check sitting/standing on seats and walking past their collision proxies. Exercise load failure, fast selection changes, teardown during parse, and repeated rebuilding without duplicate objects or growing resources. Run the existing complete-world placement/stress fixture and capture actual renderer screenshots and metrics. Generated art, imported art, and a successfully validated playable replacement are three distinct states.
