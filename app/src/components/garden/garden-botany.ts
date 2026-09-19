import * as THREE from 'three';
import { seededRandom } from '@/lib/garden/game';

/** A taper follows the branch arc; radial fluting catches light along the bark. */
export function gardenBranch(points: number[][], radii: number[], segments = 16, sides = 9) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])));
  const geometry = new THREE.TubeGeometry(curve, segments, 1, sides, false);
  const positions = geometry.getAttribute('position');
  const center = new THREE.Vector3(), offset = new THREE.Vector3();
  for (let ring = 0; ring <= segments; ring++) {
    const t = ring / segments, k = t * (radii.length - 1), index = Math.min(radii.length - 2, Math.floor(k));
    const radius = THREE.MathUtils.lerp(radii[index], radii[index + 1], k - index);
    curve.getPointAt(t, center);
    for (let side = 0; side <= sides; side++) {
      const angle = side / sides * Math.PI * 2, vertex = ring * (sides + 1) + side;
      const flute = 1 + Math.sin(angle * 3 + t * 5) * .095 + Math.cos(angle * 5 - t * 3) * .045;
      offset.fromBufferAttribute(positions, vertex).sub(center).multiplyScalar(radius * flute).add(center);
      positions.setXYZ(vertex, offset.x, offset.y, offset.z);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Folded leaves and cupped petals retain real silhouettes and receive the world light. */
export function gardenFoliage(radius: number, seed: number, blossom = false, count = blossom ? 65 : 310) {
  const random = seededRandom(seed), positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const point = new THREE.Vector3(), rotation = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const center = new THREE.Vector3(), direction = new THREE.Vector3();
  const vertex = (x: number, y: number, z: number, u: number, v: number) => {
    point.set(x, y, z).applyQuaternion(rotation).add(center);
    positions.push(point.x, point.y, point.z); uvs.push(u, v);
  };
  for (let i = 0; i < count; i++) {
    // A filled ellipsoid, biased toward the shell, keeps small openings between sprays.
    const azimuth = i * 2.399963 + random() * .35, height = random() * 2 - 1;
    const shell = Math.pow(random(), .24), spread = Math.sqrt(1 - height * height) * shell;
    center.set(Math.cos(azimuth) * spread * radius, height * shell * radius * .59, Math.sin(azimuth) * spread * radius * .88);
    center.y += radius * .1 * Math.cos(azimuth * 3);
    direction.set(Math.cos(azimuth) * (.15 + random() * .6), .28 + random() * .9, Math.sin(azimuth) * (.15 + random() * .6)).normalize();
    rotation.setFromUnitVectors(up, direction);
    if (blossom) {
      const size = radius * (.132 + random() * .055), phase = random() * Math.PI * 2;
      for (let petal = 0; petal < 5; petal++) {
        const angle = phase + petal * Math.PI * .4, start = positions.length / 3;
        const side = size * .53, length = size * (1 + random() * .12);
        const petalVertex = (x: number, y: number, z: number, u: number, v: number) => vertex(x * Math.cos(angle) + z * Math.sin(angle), y, -x * Math.sin(angle) + z * Math.cos(angle), u, v);
        petalVertex(0, -size * .06, 0, .5, 0);
        petalVertex(-side, size * .035, length * .58, 0, .55);
        petalVertex(-side * .54, size * .22, length, .25, 1);
        petalVertex(side * .54, size * .22, length, .75, 1);
        petalVertex(side, size * .035, length * .58, 1, .55);
        indices.push(start, start + 1, start + 2, start, start + 2, start + 3, start, start + 3, start + 4);
      }
    } else {
      const start = positions.length / 3, length = radius * (.2 + random() * .13), width = length * (.26 + random() * .12);
      vertex(0, 0, -length * .45, .5, 0);
      vertex(-width, .012, 0, 0, .45);
      vertex(0, length * .12, length * .03, .5, .5);
      vertex(width, .012, 0, 1, .45);
      vertex(0, length * .06, length * .62, .5, 1);
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3, start + 1, start + 4, start + 2, start + 2, start + 4, start + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  // Softened vertex normals keep the petal folds from reading as hard paper facets.
  if (blossom) {
    const normals = geometry.getAttribute('normal');
    const local = new THREE.Vector3();
    for (let i = 0; i < normals.count; i++) {
      local.fromBufferAttribute(normals, i);
      local.y += .24; local.normalize();
      normals.setXYZ(i, local.x, local.y, local.z);
    }
  }
  geometry.userData.gardenBotany = blossom ? 'five-petal-blossoms' : 'folded-leaves';
  return geometry;
}
