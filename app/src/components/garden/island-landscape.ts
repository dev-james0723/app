import { gardenGrassTuft } from './garden-scenery';
import { gardenFern, gardenHangingVine, gardenLeafRosette, gardenWildflowers } from './garden-groundcover';
import type { GardenSurface } from './garden-surfaces';
import * as THREE from 'three';
import { type gardenPlots, type EstateItem } from '@/lib/garden/neighborhood';
import { itemBounds, boundsOverlap, type islandThemes } from '@/lib/garden/island-layout';
import type { buildNeighborhoodFurniture } from './neighborhood-furniture';

const plantingPalettes: Record<string, { grass: string; sun: string; leaf: string; young: string; flower: string; accent: string }> = {
  meadow: { grass: '#86a64e', sun: '#b2bf71', leaf: '#638a47', young: '#91aa58', flower: '#f3f1d8', accent: '#e8c16d' },
  woodland: { grass: '#62894e', sun: '#94aa66', leaf: '#466f48', young: '#7f9a59', flower: '#e4eacb', accent: '#ac9cb9' },
  cottage: { grass: '#8ba657', sun: '#b8c57a', leaf: '#67854c', young: '#99ac64', flower: '#f3e9d9', accent: '#c39ac6' },
  sakura: { grass: '#91aa52', sun: '#b5c776', leaf: '#658749', young: '#95ad5b', flower: '#f7f2df', accent: '#eab6c8' },
  mediterranean: { grass: '#9ca56f', sun: '#c3c48c', leaf: '#748a65', young: '#a2af7c', flower: '#f3eddc', accent: '#ad9fc0' },
  moon: { grass: '#85a69b', sun: '#b3c5b5', leaf: '#5e8981', young: '#95b0a0', flower: '#e7eede', accent: '#b5bfd7' },
};

/** Nonblocking, meter-scale planting: rich irregular edges around a clear buildable interior. */
export function buildIslandLandscape(root: THREE.Group, p: typeof gardenPlots[number], theme: typeof islandThemes[number], items: EstateItem[], build: Parameters<typeof buildNeighborhoodFurniture>[3], tint: (color: string) => THREE.Material, surface?: (kind: GardenSurface, color: string) => THREE.Material) {
  const { mesh, box } = build;
  const make = surface ?? ((_kind: GardenSurface, color: string) => tint(color));
  const palette = plantingPalettes[theme.id] ?? plantingPalettes.meadow;
  const grass = [make('blade', palette.grass), make('blade', palette.sun)];
  const leaves = [make('leaf', palette.leaf), make('leaf', palette.young)];
  const flowers = [make('leaf', palette.flower), make('leaf', palette.accent)];
  const path = make('stone', theme.path), stoneMaterial = make('stone', '#8d9b8b');
  const occupied = items.filter(i => i.plot === p.id).map(itemBounds).filter(b => b !== null);
  const empty = (x: number, z: number, r = .3) => !occupied.some(b => boundsOverlap({ x, z, halfX: r, halfZ: r, angle: 0 }, b));
  const seed = p.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const rand = (n: number) => { const f = Math.sin(n * 127.1 + seed * 31.7) * 43758.5453; return f - Math.floor(f); };
  const dx = p.x - p.entry.x, dz = p.z - p.entry.z, length = Math.max(.001, Math.hypot(dx, dz));
  const onRoute = (x: number, z: number, margin: number) => Math.abs((x - p.entry.x) * dz - (z - p.entry.z) * dx) / length < .9 + margin;
  const hasSand = ['sakura', 'cottage', 'mediterranean'].includes(theme.id);
  const sandX = p.x + p.radius * .38, sandZ = p.z - p.radius * .32;
  const ponds = theme.id === 'moon' ? Array.from({ length: 7 }, (_, i) => ({ x: p.x + Math.cos(.3 + i * .1) * (p.radius - .5), z: p.z + Math.sin(.3 + i * .1) * (p.radius - .5) })) : [];
  const plantable = (x: number, z: number, r: number) => empty(x, z, r) && !onRoute(x, z, r)
    && (!hasSand || Math.hypot((x - sandX) / (p.radius * .28 + r), (z - sandZ) / (p.radius * .28 * .72 + r)) > 1)
    && !ponds.some(pond => Math.hypot((x - pond.x) / (.85 + r), (z - pond.z) / (.51 + r)) < 1)
    && (theme.id !== 'moon' || Math.abs(x - p.x - p.radius * .62) > .75 + r || z < p.z + 1.1 - r || z > p.z + 2.84 + r);
  const place = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, angle = 0) => {
    const part = mesh(geometry, material, root, x, y, z); part.rotation.y = angle; return part;
  };
  const addFlowers = (x: number, z: number, n: number, accent: boolean) => {
    if (!plantable(x, z, .38)) return;
    const cluster = gardenWildflowers(seed + n, 3);
    place(cluster.foliage, leaves[0], x, 0, z);
    place(cluster.petals, flowers[accent ? 1 : 0], x, 0, z);
    place(cluster.centers, path, x, 0, z);
  };

  // Irregular stepping stones lead into the clearing without raising the collision surface.
  for (let i = 0; i < length; i += .7) {
    const x = p.entry.x + dx * i / length, z = p.entry.z + dz * i / length;
    if (Math.hypot(x - p.x, z - p.z) > p.radius - .2 || !empty(x, z, .48)) continue;
    const stone = place(new THREE.CylinderGeometry(.47, .43, .055, 7), path, x, .025, z, i);
    stone.scale.z = .7;
  }

  // Counts follow circumference; a large island gains length, never oversized plants.
  const clusters = Math.ceil(p.radius * 7.2);
  for (let i = 0; i < clusters; i++) {
    const angle = (i + rand(i * 13) * .7) / clusters * Math.PI * 2;
    const variation = .5 + .5 * Math.sin(angle * 5 + seed) * Math.cos(angle * 3 - .7);
    const radius = p.radius - .64 - variation * .56;
    const x = p.x + Math.cos(angle) * radius, z = p.z + Math.sin(angle) * radius;
    // Low grass makes a ragged lip; broader leaves collect in irregular patches.
    for (let j = 0; j < 5; j++) {
      const a = angle + (rand(i * 43 + j * 3) - .5) * .1;
      const r = p.radius - .46 - rand(i * 29 + j * 7) * (variation * .85 + .65);
      const gx = p.x + Math.cos(a) * r, gz = p.z + Math.sin(a) * r;
      if (!plantable(gx, gz, .25)) continue;
      place(gardenGrassTuft(.15 + rand(i * 17 + j) * .22), grass[(i + j) % 4 === 0 ? 1 : 0], gx, -.012, gz, a + j);
    }
    if (!plantable(x, z, .48)) continue;
    if (variation > .22 || i % 3 === 0) {
      place(gardenLeafRosette(seed + i, .75 + variation * .22), leaves[i % 3 === 0 ? 1 : 0], x, 0, z, angle);
      const innerX = x - Math.cos(angle) * .48, innerZ = z - Math.sin(angle) * .48;
      if (i % 3 === 0 && plantable(innerX, innerZ, .58)) place(gardenFern(seed + i), leaves[1], innerX, 0, innerZ, angle);
    }
    if (i % 2 === 0) {
      const fx = x - Math.sin(angle) * .3, fz = z + Math.cos(angle) * .3;
      addFlowers(fx, fz, i * 11, i % 6 === 0);
      if (theme.id === 'cottage' || theme.id === 'sakura') addFlowers(x - Math.cos(angle) * .65, z - Math.sin(angle) * .65, i * 11 + 3, i % 4 === 0);
    }
    // A few stones break the leaf line; their bases are tucked into a plant skirt.
    if (i % 8 === 0 && plantable(x, z, .7)) {
      const rock = place(new THREE.IcosahedronGeometry(.31 + rand(i + 90) * .17, 1), stoneMaterial, x, .14, z, angle);
      rock.scale.set(1.3, .72, .86); rock.rotation.z = .15;
      for (const side of [-1, 1]) {
        const px = x + Math.sin(angle) * side * .41, pz = z - Math.cos(angle) * side * .41;
        if (plantable(px, pz, .35)) place(gardenLeafRosette(seed + i + side, .62), leaves[side > 0 ? 1 : 0], px, .01, pz, angle + side);
      }
    }
    // Leaves overlap at the lip, then taper into individual hanging tendrils.
    if (i % 3 === 0 && variation > .26) {
      const edgeX = p.x + Math.cos(angle) * (p.radius - .43), edgeZ = p.z + Math.sin(angle) * (p.radius - .43);
      if (!plantable(edgeX, edgeZ, .55)) continue;
      for (let strand = 0; strand < 2; strand++) {
        const offset = (strand - .5) * .22;
        const vine = gardenHangingVine(1.3 + rand(i * 31 + strand) * 2.3, seed + i * 3 + strand);
        place(vine, leaves[strand % 2], edgeX - Math.sin(angle) * offset, -.04, edgeZ + Math.cos(angle) * offset, Math.PI / 2 - angle);
      }
    }
  }

  if (hasSand) {
    const patch = place(new THREE.CylinderGeometry(p.radius * .28, p.radius * .28, .018, 32), path, sandX, .004, sandZ); patch.scale.z = .72;
    if (theme.id === 'sakura') for (let i = 0; i < 6; i++) {
      const ring = place(new THREE.TorusGeometry(.45 + i * .25, .012, 3, 40), tint('#b9b19b'), sandX, .026, sandZ); ring.rotation.x = -Math.PI / 2; ring.scale.y = .72;
    }
  }
  if (theme.id === 'moon') {
    const water = make('water', '#7faebd');
    for (const { x, z } of ponds) {
      const pond = place(new THREE.CylinderGeometry(.85, .85, .025, 16), water, x, .015, z); pond.scale.z = .6;
    }
    for (let i = 0; i < 8; i++) box(root, tint('#a6a28e'), p.x + p.radius * .62, .035, p.z + 1.2 + i * .22, 1.5, .08, .19);
  }
}
