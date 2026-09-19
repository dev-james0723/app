import * as THREE from 'three';

/** Small folded leaves give a lit silhouette at every camera angle, without alpha cards. */
class PlantGeometry {
  private positions: number[] = [];
  private uvs: number[] = [];

  triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
    this.positions.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    this.uvs.push(0, 0, 1, 0, .5, 1);
  }

  leaf(origin: THREE.Vector3, axis: THREE.Vector3, width: number, fold = .035, roll = 0) {
    const tangent = axis.clone().normalize();
    const reference = Math.abs(tangent.y) > .85 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3().crossVectors(tangent, reference).normalize().applyAxisAngle(tangent, roll);
    const normal = new THREE.Vector3().crossVectors(side, tangent).normalize();
    const middle = origin.clone().addScaledVector(axis, .48);
    const ridge = middle.clone().addScaledVector(normal, fold);
    const left = middle.clone().addScaledVector(side, width);
    const right = middle.clone().addScaledVector(side, -width);
    const tip = origin.clone().add(axis).addScaledVector(normal, -fold * .45);
    this.triangle(origin, left, ridge); this.triangle(left, tip, ridge);
    this.triangle(tip, right, ridge); this.triangle(right, origin, ridge);
  }

  stem(a: THREE.Vector3, b: THREE.Vector3, width = .008) {
    const side = new THREE.Vector3(width, 0, 0);
    const front = new THREE.Vector3(0, 0, width);
    for (const direction of [side, front]) {
      const left = a.clone().sub(direction), right = a.clone().add(direction);
      const endLeft = b.clone().sub(direction), endRight = b.clone().add(direction);
      this.triangle(left, right, endLeft); this.triangle(right, endRight, endLeft);
    }
  }

  finish() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.computeVertexNormals();
    return geometry;
  }
}

const random = (n: number) => { const v = Math.sin(n * 127.1 + 48.7) * 43758.5453; return v - Math.floor(v); };

/** A mixed low rosette, 60 triangles, about 85 cm wide and 28 cm tall. */
export function gardenLeafRosette(seed: number, scale = 1) {
  const plant = new PlantGeometry();
  for (let i = 0; i < 15; i++) {
    const angle = i * 2.39996 + seed;
    const length = (.22 + random(i + seed) * .2) * scale;
    const root = new THREE.Vector3(Math.cos(angle) * .055, .015, Math.sin(angle) * .055);
    plant.leaf(root, new THREE.Vector3(Math.cos(angle) * length, (.07 + random(seed + i * 3) * .17) * scale, Math.sin(angle) * length), length * .22, .045 * scale);
  }
  return plant.finish();
}

/** Four arching fern fronds with paired leaflets; 208 triangles, under 1 m wide. */
export function gardenFern(seed: number) {
  const fern = new PlantGeometry();
  for (let f = 0; f < 4; f++) {
    const angle = f * 2.4 + seed;
    const outward = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const sideways = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
    let previous = new THREE.Vector3();
    for (let j = 1; j <= 5; j++) {
      const t = j / 5;
      const point = outward.clone().multiplyScalar(t * .44).add(new THREE.Vector3(0, Math.sin(t * Math.PI * .85) * .32 + t * .08, 0));
      fern.stem(previous, point, .005);
      if (j < 5) for (const side of [-1, 1]) {
        const axis = sideways.clone().multiplyScalar(side * (.16 - t * .08)).addScaledVector(outward, .08).add(new THREE.Vector3(0, .035, 0));
        fern.leaf(point, axis, .027, .018);
      }
      previous = point;
    }
  }
  return fern.finish();
}

/** Separate stems / petal geometry lets many flower clusters share two materials. */
export function gardenWildflowers(seed: number, count = 4) {
  const foliage = new PlantGeometry(), petals = new PlantGeometry(), centers = new PlantGeometry();
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4 + seed, radius = .07 + random(seed + i * 5) * .18;
    const root = new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    const head = root.clone().add(new THREE.Vector3(Math.sin(angle) * .025, .16 + random(i + seed * 3) * .16, Math.cos(angle) * .02));
    foliage.stem(root, head, .004);
    foliage.leaf(root.clone().lerp(head, .35), new THREE.Vector3(Math.cos(angle) * .11, .035, Math.sin(angle) * .11), .025, .018);
    for (let j = 0; j < 5; j++) {
      const a = j * Math.PI * .4 + angle;
      petals.leaf(head, new THREE.Vector3(Math.cos(a) * .069, .018, Math.sin(a) * .069), .028, .009);
    }
    for (let j = 0; j < 5; j++) {
      const a = j * Math.PI * .4, b = (j + 1) * Math.PI * .4;
      centers.triangle(head.clone().add(new THREE.Vector3(0, .016, 0)), head.clone().add(new THREE.Vector3(Math.cos(b) * .025, .012, Math.sin(b) * .025)), head.clone().add(new THREE.Vector3(Math.cos(a) * .025, .012, Math.sin(a) * .025)));
    }
  }
  return { foliage: foliage.finish(), petals: petals.finish(), centers: centers.finish() };
}

/** A cliff-hugging tendril in local +Z. Length varies, individual leaves stay the same size. */
export function gardenHangingVine(length: number, seed: number) {
  const vine = new PlantGeometry();
  const segments = Math.ceil(length / .22);
  const point = (distance: number) => new THREE.Vector3(Math.sin(distance * 3 + seed) * .065, -distance, .64 * (1 - Math.exp(-distance * 5)) - distance * .42);
  let previous = point(0);
  for (let i = 1; i <= segments; i++) {
    const distance = length * i / segments, center = point(distance);
    vine.stem(previous, center, .009);
    for (const side of [-1, 1]) {
      const size = .16 + random(seed * 9 + i * 3 + side) * .09;
      vine.leaf(center, new THREE.Vector3(side * size, -.11, .08), .07, .025, side * .2);
    }
    previous = center;
  }
  return vine.finish();
}
