import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {gardenPlots} from '@/lib/garden/neighborhood';
import {gardenLightDirection,positionGardenSun} from './garden-lighting';
import {buildGardenIsland,roundedGardenBox} from './garden-scenery';
import {gardenRoughness,createGardenSurfaces} from './garden-surfaces';

describe('Garden V4 visual contracts',()=>{
 it('covers the buildable surface and tree tops of every active island at all four times',()=>{
  const light=new THREE.DirectionalLight();light.shadow.mapSize.setScalar(2048);
  for(const p of gardenPlots)for(const hour of [6.2,12,18.4,23]){
   const direction=gardenLightDirection({hour,night:hour===23});
   positionGardenSun(light,new THREE.Vector3(p.x,0,p.z),direction,p.radius+7);
   for(let a=0;a<Math.PI*2;a+=Math.PI/8)for(const y of [0,4]){
    const clip=new THREE.Vector3(p.x+Math.cos(a)*(p.radius-.5),y,p.z+Math.sin(a)*(p.radius-.5)).project(light.shadow.camera);
    expect(Math.max(Math.abs(clip.x),Math.abs(clip.y),Math.abs(clip.z))).toBeLessThan(1);
   }
  }
 });
 it('translates the sun with the target without changing light direction',()=>{
  const light=new THREE.DirectionalLight(),direction=gardenLightDirection({hour:12,night:false});
  positionGardenSun(light,new THREE.Vector3(69,0,0),direction,27);
  expect(light.position.clone().sub(light.target.position).normalize().distanceTo(direction)).toBeLessThan(1e-8);
  const old=light.target.position.clone();positionGardenSun(light,new THREE.Vector3(69.00001,0,0),direction,27);
  expect(old.distanceTo(light.target.position)).toBeLessThan(.001);
 });
 it('keeps the buildable ground flat and the rock shell outward facing for all sizes',()=>{
  const m=new THREE.MeshStandardMaterial(),ray=new THREE.Raycaster();
  for(const id of ['terrace','tea-garden','sunrise-estate']){
   const p=gardenPlots.find(p=>p.id===id)!,root=new THREE.Group();
   const mesh=(g:THREE.BufferGeometry,mat:THREE.Material,parent:THREE.Object3D,x:number,y:number,z:number)=>{const o=new THREE.Mesh(g,mat);o.position.set(x,y,z);parent.add(o);return o;};
   const box=(parent:THREE.Object3D,mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>mesh(roundedGardenBox(w,h,d),mat,parent,x,y,z);
   const ball=(parent:THREE.Object3D,mat:THREE.Material,x:number,y:number,z:number,r:number)=>mesh(new THREE.SphereGeometry(r),mat,parent,x,y,z);
   buildGardenIsland(root,p,{mesh,box,ball},m,m,m);root.updateMatrixWorld(true);
   for(let a=0;a<Math.PI*2;a+=Math.PI/4){
    ray.set(new THREE.Vector3(p.x+Math.cos(a)*(p.radius-.6),5,p.z+Math.sin(a)*(p.radius-.6)),new THREE.Vector3(0,-1,0));
    expect(ray.intersectObject(root,true)[0].point.y).toBeCloseTo(-.02,4);
    ray.set(new THREE.Vector3(p.x+Math.cos(a)*(p.radius+3),-2,p.z+Math.sin(a)*(p.radius+3)),new THREE.Vector3(-Math.cos(a),0,-Math.sin(a)));
    expect(ray.intersectObject(root,true).length).toBeGreaterThan(0);
   }
   root.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
  }m.dispose();
 });
 it('caches material families and makes water, wood and stone respond differently',()=>{
  const surfaces=createGardenSurfaces();expect(surfaces.get('wood','#aabbcc')).toBe(surfaces.get('wood','#aabbcc'));
  expect(gardenRoughness.water).toBeLessThan(gardenRoughness.wood);expect(gardenRoughness.wood).toBeLessThan(gardenRoughness.stone);
  expect(surfaces.get('stone','#aabbcc')).not.toBe(surfaces.get('wood','#aabbcc'));surfaces.dispose();
 });
});
