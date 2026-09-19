import * as THREE from 'three';
import type { GardenAtmosphere } from '@/lib/garden/presentation';

/** Shared by the sky disc, environment and actual directional shadows. */
export function gardenLightDirection(atmosphere:Pick<GardenAtmosphere,'hour'|'night'>,target=new THREE.Vector3()) {
  const angle=(atmosphere.hour-6)/24*Math.PI*2;
  if(atmosphere.night)return target.set(-.5,.65,.45).normalize();
  return target.set(Math.cos(angle)*.85-.68,Math.max(.3,Math.sin(angle)*.63),.52).normalize();
}
const up=new THREE.Vector3(0,1,0),right=new THREE.Vector3(),vertical=new THREE.Vector3(),snapped=new THREE.Vector3();
/** Snap in light-space so camera movement does not shimmer across shadow texels. */
export function positionGardenSun(light:THREE.DirectionalLight,focus:THREE.Vector3,direction:THREE.Vector3,radius:number) {
  const extent=Math.ceil(Math.max(18,Math.min(48,radius)));
  const camera=light.shadow.camera,texel=extent*2/light.shadow.mapSize.x;
  right.crossVectors(up,direction).normalize();vertical.crossVectors(direction,right).normalize();
  const x=Math.round(focus.dot(right)/texel)*texel,y=Math.round(focus.dot(vertical)/texel)*texel,z=focus.dot(direction);
  snapped.copy(right).multiplyScalar(x).addScaledVector(vertical,y).addScaledVector(direction,z);
  light.target.position.copy(snapped);light.position.copy(snapped).addScaledVector(direction,80);
  light.target.updateMatrixWorld();light.updateMatrixWorld();
  if(camera.right!==extent){Object.assign(camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:180});camera.updateProjectionMatrix();}
  light.shadow.updateMatrices(light);
  return extent;
}
