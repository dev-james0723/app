import { buildGardenTree } from './garden-scenery';
import * as THREE from "three";
import { buildNeighborhoodFurniture } from "./neighborhood-furniture";
import type { itemDefinition } from "@/lib/garden/island-layout";
export function buildGardenItem(g:THREE.Group,definition:NonNullable<ReturnType<typeof itemDefinition>>,kit:Parameters<typeof buildNeighborhoodFurniture>[2],build:Parameters<typeof buildNeighborhoodFurniture>[3],color:THREE.Material){
 const {box,ball,mesh}=build;
 buildNeighborhoodFurniture(g,definition,kit,build,color);
          if(definition.model==="flowerbed") {box(g,kit.wood,0,.16,0,1,.32,.65);for(let i=0;i<5;i++){const x=(i-2)*.17;box(g,kit.leaf,x,.4,0,.04,.45,.04);ball(g,kit.flower,x,.63,Math.sin(i)*.1,.15);}}
          if(definition.model==="bench") {box(g,kit.wood,0,.48,0,1.15,.12,.5);box(g,kit.wood,0,.82,-.22,1.15,.42,.08);for(const x of [-.42,.42])box(g,kit.dark,x,.22,0,.12,.44,.4);}
          if(definition.model==="lantern") {box(g,kit.dark,0,.7,0,.08,1.4,.08);box(g,kit.light,0,1.48,0,.28,.4,.28);mesh(new THREE.ConeGeometry(.26,.2,4),kit.dark,g,0,1.78,0);}
          if(definition.model==="birdbath") {mesh(new THREE.CylinderGeometry(.1,.2,.6,12),kit.stone,g,0,.3,0);mesh(new THREE.CylinderGeometry(.48,.3,.16,20),kit.stone,g,0,.68,0);mesh(new THREE.CylinderGeometry(.41,.41,.02,20),kit.water,g,0,.77,0);}
          if(definition.model==="tree") {mesh(new THREE.CylinderGeometry(.08,.17,1.5,9),kit.dark,g,0,.75,0);for(const [x,y,z,r] of [[0,1.8,0,.7],[-.4,1.45,0,.5],[.35,1.6,.2,.5]])ball(g,kit.flower,x,y,z,r);}
          if(definition.model==="pergola") {for(const x of [-.52,.52])box(g,kit.wood,x,.95,0,.12,1.9,.15);box(g,kit.wood,0,1.95,0,1.4,.12,.4);for(let i=0;i<7;i++)ball(g,i%2?kit.leaf:kit.flower,(i-3)*.2,2+Math.sin(i)*.12,0,.2);}
 const kind=definition.model;
 if(['oak','sakura-tree','olive','lemon','willow'].includes(kind)){
  buildGardenTree(g,kind,kit,build,color);
 }
 if(kind==='torii'||kind==='rose-arch'){
  for(const x of [-1.05,1.05])box(g,kind==='torii'?color:kit.wood,x,1.35,0,.18,2.7,.2);
  box(g,color,0,2.65,0,2.9,.22,.45);box(g,color,0,2.15,0,2.5,.12,.18);
  if(kind==='torii'){box(g,kit.dark,0,2.82,0,3.15,.12,.5);box(g,color,0,2.4,0,.14,.4,.2);}
  else for(let i=0;i<13;i++)ball(g,i%3?color:kit.leaf,(i-6)*.22,2.65+Math.sin(i)*.15,0,.24);
 }
 if(kind==='tea-bench'){for(const z of [-.21,0,.21])box(g,color,0,.49,z,1.25,.12,.2);box(g,kit.dark,0,.32,0,.96,.09,.4);for(const x of [-.43,.43])box(g,kit.dark,x,.18,0,.15,.36,.48);}
 if(kind==='stone-lantern'){box(g,color,0,.35,0,.22,.7,.22);box(g,color,0,.08,0,.62,.16,.62);box(g,kit.light,0,.85,0,.27,.3,.27);for(const x of [-.18,.18])for(const z of [-.18,.18])box(g,color,x,.86,z,.065,.37,.065);box(g,color,0,.67,0,.46,.09,.46);mesh(new THREE.ConeGeometry(.48,.32,4),color,g,0,1.14,0);ball(g,color,0,1.36,0,.1);}
 if(kind==='bamboo'||kind==='bamboo-water'){
  for(let i=0;i<5;i++){const x=Math.cos(i*2.4)*.4,z=Math.sin(i*2.4)*.4,h=kind==='bamboo'?1.7+(i%3)*.4:.8;mesh(new THREE.CylinderGeometry(.045,.055,h,7),color,g,x,h/2,z);if(kind==='bamboo')for(let j=0;j<3;j++){const leaf=ball(g,kit.leaf,x+.2,j*.45+.8,z,.22);leaf.scale.set(1.5,.3,.6);}}
  if(kind==='bamboo-water'){mesh(new THREE.CylinderGeometry(.6,.5,.25,12),kit.stone,g,0,.12,0);mesh(new THREE.CylinderGeometry(.5,.5,.025,16),kit.water,g,0,.26,0);const spout=box(g,color,0,.8,0,.9,.12,.12);spout.rotation.z=.22;}
 }
 if(kind==='water-lily'){mesh(new THREE.CylinderGeometry(.64,.5,.25,20),kit.stone,g,0,.12,0);mesh(new THREE.CylinderGeometry(.57,.57,.02,20),kit.water,g,0,.26,0);for(let i=0;i<4;i++){const leaf=ball(g,kit.leaf,Math.cos(i*2)*.3,.29,Math.sin(i*2)*.3,.2);leaf.scale.y=.08;}ball(g,color,0,.36,0,.18);}
}
