import { roundedGardenBox } from './garden-scenery';
import * as THREE from 'three';
import { gardenPlots } from '@/lib/garden/neighborhood';
import { itemDefinition,itemWorldPose,itemBounds,type IslandEditorFrame } from '@/lib/garden/island-layout';
import { buildGardenItem } from './garden-item-model';
import { acquireGardenAssets } from './garden-imported-assets';
export function createIslandEditorWorld(){
 const assets=acquireGardenAssets();let importedGhost:{dispose():void}|null=null;
 const root=new THREE.Group(),grid=new THREE.Group(),ghost=new THREE.Group();root.add(grid,ghost);
 const materials=new Map<string,THREE.MeshStandardMaterial>();
 const tint=(color:string)=>{let m=materials.get(color);if(!m){m=new THREE.MeshStandardMaterial({color,transparent:true,opacity:.65,depthWrite:false,roughness:.8});materials.set(color,m);}return m;};
 const kit={wood:tint('#b59978'),dark:tint('#695d50'),leaf:tint('#7b976d'),flower:tint('#dba1ab'),stone:tint('#a0b8b4'),water:tint('#9ad0d5'),light:tint('#f6cc83')};
 const mesh=(g:THREE.BufferGeometry,m:THREE.Material,p:THREE.Object3D,x:number,y:number,z:number)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o;};
 const box=(p:THREE.Object3D,m:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>mesh(roundedGardenBox(w,h,d),m,p,x,y,z);
 const ball=(p:THREE.Object3D,m:THREE.Material,x:number,y:number,z:number,r:number)=>mesh(new THREE.IcosahedronGeometry(r,1),m,p,x,y,z);
 const clear=(p:THREE.Group)=>{p.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.LineSegments)o.geometry.dispose();});p.clear();};
 const lineMaterial=new THREE.LineBasicMaterial({color:'#eff6d9',transparent:true,opacity:.5,depthTest:true});
 const blockedMaterial=new THREE.LineBasicMaterial({color:'#da9279',transparent:true,opacity:.85});
 const footMaterial=new THREE.MeshBasicMaterial({color:'#9be3be',transparent:true,opacity:.36,depthWrite:false});
 let gridKey='',modelKey='';let footprint:THREE.Mesh|null=null;
 return {root,update(frame:IslandEditorFrame){root.visible=!!frame;if(!frame)return;const p=gardenPlots.find(p=>p.id===frame.plot)!;
  const key=`${p.id}:${frame.grid}:${frame.step}`;
  if(key!==gridKey){gridKey=key;clear(grid);if(frame.grid){const vertices:number[]=[],r=p.radius-.8,step=frame.step<.1?.425:frame.step;for(let d=-Math.floor(r/step)*step;d<=r;d+=step){const edge=Math.sqrt(r*r-d*d);vertices.push(p.x+d,.055,p.z-edge,p.x+d,.055,p.z+edge,p.x-edge,.055,p.z+d,p.x+edge,.055,p.z+d);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));grid.add(new THREE.LineSegments(g,lineMaterial));
    const dx=p.x-p.entry.x,dz=p.z-p.entry.z,d=Math.hypot(dx,dz),hatch:number[]=[];for(let t=0;t<d;t+=.36){const x=p.entry.x+dx*t/d,z=p.entry.z+dz*t/d;if(Math.hypot(x-p.x,z-p.z)>r)continue;hatch.push(x-dz/d*.78,.07,z+dx/d*.78,x+dz/d*.78+.15,.07,z-dx/d*.78+.15);}const hg=new THREE.BufferGeometry();hg.setAttribute('position',new THREE.Float32BufferAttribute(hatch,3));grid.add(new THREE.LineSegments(hg,blockedMaterial));}}
  const definition=frame.draft&&itemDefinition(frame.draft.kind),pose=frame.draft&&itemWorldPose(frame.draft),bounds=frame.draft&&itemBounds(frame.draft);
  const next=`${definition?.id??''}:${assets.revision}`;if(next!==modelKey){modelKey=next;importedGhost?.dispose();importedGhost=null;clear(ghost);footprint=null;if(definition){const generated=assets.item(definition.id,true);if(generated){ghost.add(generated.root);importedGhost=generated;}else buildGardenItem(ghost,definition,kit,{box,ball,mesh},tint(definition.color));footprint=mesh(new THREE.PlaneGeometry(1,1),footMaterial,ghost,0,.065,0);footprint.rotation.x=-Math.PI/2;}}
  ghost.visible=!!pose;if(pose){ghost.position.set(pose.x,.04,pose.z);ghost.rotation.y=pose.angle*Math.PI/180;if(footprint&&bounds)footprint.scale.set(bounds.halfX*2,bounds.halfZ*2,1);footMaterial.color.set(frame.valid?'#80dfb3':'#ef9b84');}
 },dispose(){importedGhost?.dispose();clear(grid);clear(ghost);assets.dispose();materials.forEach(m=>m.dispose());lineMaterial.dispose();blockedMaterial.dispose();footMaterial.dispose();}};
}
