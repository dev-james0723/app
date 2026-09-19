import { createGardenSurfaces, createGardenContactMaterial, type GardenSurface } from './garden-surfaces';
import { roundedGardenBox, buildGardenIsland, buildGardenBridge } from './garden-scenery';
import { buildGardenItem } from "./garden-item-model";
import { allIslandItems, itemDefinition, itemWorldPose, themeDefinition } from "@/lib/garden/island-layout";
import { buildIslandLandscape } from "./island-landscape";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createAdventure, moveAdventure } from "@/lib/garden/adventure";
import { avatarPalette, gardenPlots, gardenItemPosition, gardenResidents, type NeighborhoodFrame } from "@/lib/garden/neighborhood";
import { createGardenerMotion } from "./gardener-motion";
import { acquireGardenAssets } from './garden-imported-assets';
import type { createAdventureWorld } from "./adventure-world";

type World = ReturnType<typeof createAdventureWorld>;
/** A live extension of the existing renderer; owns no RAF, lights or WebGL context. */
export function createNeighborhoodWorld(world: World) {
  const root = new THREE.Group(); root.name = "Garden neighbourhood";
  const landscape = new THREE.Group(), people = new THREE.Group(), crowd = new THREE.Group(); root.add(landscape, people, crowd); people.visible = false;
  const imported = new THREE.Group(); imported.name = 'Generated garden assets'; root.add(imported);
  const assets = acquireGardenAssets();
  const importedHandles: { dispose(): void }[] = [];
  function cliffWall(x:number,z:number,radiusX:number,radiusZ:number,count:number,scale:number){
    const transforms:THREE.Matrix4[]=[];
    for(let i=0;i<count;i++){
      const angle=i/count*Math.PI*2+.13,s=scale*(.96+(i%3)*.04);
      transforms.push(new THREE.Matrix4().compose(new THREE.Vector3(x+Math.sin(angle)*radiusX,-.18,z+Math.cos(angle)*radiusZ),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),angle),new THREE.Vector3(s,s,s)));
    }
    const wall=assets.cliffs(transforms);if(wall){imported.add(wall.root);importedHandles.push(wall);}
  }
  const ownedGeometry = new Set<THREE.BufferGeometry>(), ownedMaterial = new Set<THREE.Material>();
  const surfaces=createGardenSurfaces(),contact=createGardenContactMaterial(.26);ownedMaterial.add(contact);
  const material = (color:string,kind:GardenSurface='paint')=>surfaces.get(kind,color);
  const tint=(color:string)=>material(color);
  const kit = { grass:material('#8da767','grass'),soil:material('#9e9280','soil'),wood:material('#b58c5e','wood'),dark:material('#655241','bark'),leaf:material('#739454','leaf'),flower:material('#e4aab9','leaf'),stone:material('#a0ada7','stone'),water:material('#68afb8','water'),light:material('#ffe0a2') };
  kit.light.emissive.set('#f6cc83');kit.light.emissiveIntensity=.4;
  function mesh(g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number) {
    ownedGeometry.add(g); const o = new THREE.Mesh(g,m); o.position.set(x,y,z); o.castShadow = !m.userData.gardenContact && m.userData.gardenSurface!=="blade"; o.receiveShadow = !m.userData.gardenContact; parent.add(o); return o;
  }
  const box = (p: THREE.Object3D,m: THREE.Material,x: number,y: number,z: number,w: number,h: number,d: number) => mesh(roundedGardenBox(w,h,d),m,p,x,y,z);
  const ball = (p: THREE.Object3D,m: THREE.Material,x: number,y: number,z: number,r: number) => mesh(new THREE.IcosahedronGeometry(r,1),m,p,x,y,z);
  function clearLandscape() { importedHandles.forEach(h => h.dispose()); importedHandles.length = 0; imported.clear(); landscape.clear(); ownedGeometry.forEach(g => g.dispose()); ownedGeometry.clear(); }
  function mergeLandscape() {
    landscape.updateMatrixWorld(true);
    const old=[...ownedGeometry];
    for(const island of [...landscape.children]){
      const batches=new Map<THREE.Material,THREE.BufferGeometry[]>();
      island.traverse(o=>{if(o instanceof THREE.Mesh&&!Array.isArray(o.material)){const g=o.geometry.clone().applyMatrix4(o.matrixWorld),list=batches.get(o.material)??[];list.push(g.index?g.toNonIndexed():g);if(g.index)g.dispose();batches.set(o.material,list);}});
      island.clear();
      for(const [m,gs] of batches){const g=mergeGeometries(gs);gs.forEach(v=>v.dispose());if(g){g.computeBoundingSphere();mesh(g,m,island,0,0,0);}}
    }
    old.forEach(g=>{g.dispose();ownedGeometry.delete(g);});
  }
  const npcs: { id: string; rig: World; motion: ReturnType<typeof createGardenerMotion>; state: ReturnType<typeof createAdventure>; home: {x:number;z:number}; timer: number; phase: number; shirt: THREE.Material[]; accessories: THREE.BufferGeometry[] }[] = [];
  const crowdBatches: { mesh: THREE.InstancedMesh; sources: THREE.Mesh[] }[] = [];
  const crowdCloth = material("#ffffff","cloth");
  function buildCrowd() {
    const batches = new Map<string,{geometry:THREE.BufferGeometry; material:THREE.Material; sources:THREE.Mesh[]}>();
    for(const n of npcs)n.rig.hero.traverse(o=>{if(!(o instanceof THREE.Mesh)||Array.isArray(o.material)||!o.visible)return;const m=o.userData.neighborhoodTint?crowdCloth:o.material;const key=`${o.geometry.uuid}:${m.uuid}`;const b=batches.get(key)??{geometry:o.geometry,material:m,sources:[] as THREE.Mesh[]};b.sources.push(o);batches.set(key,b);});
    for(const b of batches.values()){const mesh=new THREE.InstancedMesh(b.geometry,b.material,b.sources.length);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.castShadow=true;b.sources.forEach((o,i)=>{if(o.userData.neighborhoodTint)mesh.setColorAt(i,new THREE.Color(o.userData.neighborhoodTint));});crowd.add(mesh);crowdBatches.push({mesh,sources:b.sources});}
  }
  function clearPeople() { for(const b of crowdBatches)b.mesh.dispose(); crowdBatches.length=0;crowd.clear(); for (const n of npcs) { n.shirt.forEach(m=>{m.dispose();ownedMaterial.delete(m);}); n.accessories.forEach(g=>g.dispose()); } npcs.length=0;people.clear(); }
  function character(id: string, palette: keyof typeof avatarPalette, index: number) {
    const hero = world.hero.clone(true), map = new Map<THREE.Object3D,THREE.Object3D>();
    const match = (a:THREE.Object3D,b:THREE.Object3D) => {map.set(a,b);a.children.forEach((c,i)=>match(c,b.children[i]));};match(world.hero,hero);
    const copy = <T extends THREE.Object3D>(o:T):T => (map.get(o) ?? o.clone(true)) as T;
    const outfit=world.outfitMaterial.clone();outfit.color.set(avatarPalette[palette]);ownedMaterial.add(outfit);
    const shirt:THREE.Material[]=[outfit];const accessories:THREE.BufferGeometry[]=[];
    const torso=copy(world.torso); heroOriginal.forEach((_,o)=>{const cloned=copy(o);cloned.material=outfit;cloned.userData.neighborhoodTint=avatarPalette[palette];});
    const accessory=(parent:THREE.Object3D,geometry:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z:number)=>{accessories.push(geometry);const mesh=new THREE.Mesh(geometry,m);mesh.position.set(x,y,z);parent.add(mesh);return mesh;};
    if(id==="hana") { accessory(torso,new THREE.BoxGeometry(.24,.32,.08),kit.flower,-.26,0,-.31);accessory(torso,new THREE.BoxGeometry(.2,.28,.01),kit.light,-.26,0,-.357); }
    if(id==="bo") {for(const x of [-.115,.115])accessory(copy(world.head),new THREE.TorusGeometry(.066,.009,6,16),kit.dark,x,.025,.302);accessory(copy(world.head),new THREE.BoxGeometry(.13,.015,.012),kit.dark,0,.04,.31);}
    if(id==="jun") accessory(torso,new THREE.CylinderGeometry(.018,.018,.32,6),kit.dark,.17,-.13,.30);
    const rig = { ...world, hero, torso, upperBody:copy(world.upperBody),head:copy(world.head), can:copy(world.can),spout:copy(world.spout),stream:copy(world.stream),swingPivot:new THREE.Group(), armRigs:world.armRigs.map(r=>({...r,joint:copy(r.joint),lower:copy(r.lower),end:copy(r.end)})),legRigs:world.legRigs.map(r=>({...r,joint:copy(r.joint),lower:copy(r.lower),end:copy(r.end)})) };
    rig.can.visible=rig.stream.visible=false; hero.name=id;people.add(hero);
    const home={x:-7+(index%3)*5,z:5+Math.floor(index/3)*2}; const state=createAdventure();Object.assign(state.player,home);state.phase="playing";
    npcs.push({id,rig,motion:createGardenerMotion(rig),state,home,timer:0,phase:index*1.7,shirt,accessories});
  }
  let lastLand="",lastPeople="",lastPalette="";
  const heroOriginal = new Map<THREE.Mesh,THREE.Material|THREE.Material[]>(); world.hero.traverse(o=>{if(o instanceof THREE.Mesh&&o.material===world.outfitMaterial)heroOriginal.set(o,o.material);});
  let heroShirt:THREE.MeshStandardMaterial|null=null;
  return {
    root,
    update(frame: NeighborhoodFrame, dt: number, active: boolean, reduced: boolean) {
      root.visible=!!frame;if(!frame)return;
      const estate=frame.estate;
      if(estate.avatar.palette!==lastPalette){ lastPalette=estate.avatar.palette;heroShirt?.dispose();heroShirt=world.outfitMaterial.clone();heroShirt.color.set(avatarPalette[estate.avatar.palette]);heroOriginal.forEach((_,o)=>{o.material=heroShirt!;}); }
      const key=JSON.stringify([estate.plots,estate.items,estate.themes,estate.themeItems,assets.revision]);
      if(key!==lastLand){lastLand=key;clearLandscape();
        // Dress the original island's existing elliptical hull, below its walkable lip.
        cliffWall(0,0,14.8,12.43,24,1.52);
        const islands=new Map<string,THREE.Group>();
        for(const plot of gardenPlots.filter(p=>estate.plots.includes(p.id))){
          const island=new THREE.Group();island.name=`Island ${plot.id}`;landscape.add(island);islands.set(plot.id,island);
          const theme=themeDefinition(estate.themes?.[plot.id]?.active);
          buildGardenIsland(island,plot,{box,ball,mesh},material(theme.ground,'grass'),kit.stone,kit.soil);
          buildGardenBridge(island,plot.bridge,kit,{box,ball,mesh});
          buildIslandLandscape(island,plot,theme,allIslandItems(estate),{box,ball,mesh},tint,(kind,color)=>material(color,kind));
          cliffWall(plot.x,plot.z,plot.radius-.8,plot.radius-.8,Math.ceil(2*Math.PI*plot.radius/2.75),1.13);
        }
        for(const item of allIslandItems(estate)){
          const pos=gardenItemPosition(item),island=islands.get(item.plot!);if(!pos||!island)continue;
          const definition=itemDefinition(item.kind);if(!definition)continue;
          const g=new THREE.Group();g.position.set(pos.x,0,pos.z);g.rotation.y=(itemWorldPose(item)?.angle??0)*Math.PI/180;island.add(g);
          const kind=definition.model;
          const surface:GardenSurface=['rock','statue','stone-lantern','birdbath','fountain'].includes(kind)?'stone':['tree','oak','sakura-tree','olive','lemon','willow','bamboo','pine'].includes(kind)?'leaf':['rug','sofa','feeder'].includes(kind)?'cloth':['table','chair','stool','bench','tea-bench','fence','shelf','basket','pergola'].includes(kind)?'wood':'paint';
          const generated=assets.item(definition.id);
          if(generated){generated.root.position.copy(g.position);generated.root.rotation.copy(g.rotation);generated.root.userData.estateItemId=item.id;imported.add(generated.root);importedHandles.push(generated);}
          else buildGardenItem(g,definition,kit,{box,ball,mesh},material(definition.color,surface));
          if(kind!=='rug'){
            const shadow=mesh(new THREE.PlaneGeometry(Math.min(definition.width*1.7,2.7),Math.min(definition.depth*1.7,2.4)),contact,g,0,.006,0);shadow.rotation.x=-Math.PI/2;
          }
        }
        mergeLandscape();
      }
      root.userData.importedAssets={states:assets.statuses(),instances:imported.children.reduce((sum,o)=>sum+(o.userData.instanceCount??1),0),groups:imported.children.length};
      surfaces.update(world.hero.userData.gardenTime??0,reduced);
      const peopleKey=JSON.stringify([estate.residents,frame.visitors.map(v=>[v.session_id,v.avatar.palette])]);
      if(lastPeople!==peopleKey){lastPeople=peopleKey;clearPeople();estate.residents.forEach((id,i)=>{const r=gardenResidents.find(r=>r.id===id)!;character(id,r.palette,i);});frame.visitors.forEach((v,i)=>character(v.session_id,v.avatar.palette,i+3));buildCrowd();}
      for(const n of npcs){
        if(active&&!reduced)n.timer+=dt;
        const phase=n.timer%14;const moving=active&&!reduced&&phase<8;
        const target={x:n.home.x+Math.cos(n.phase+n.timer*.24)*1.6,z:n.home.z+Math.sin(n.phase+n.timer*.24)*1.1};
        const before={x:n.state.player.x,z:n.state.player.z};
        if(moving){const dx=target.x-before.x,dz=target.z-before.z,d=Math.max(.01,Math.hypot(dx,dz));const next=moveAdventure(before,{x:before.x+dx/d*Math.min(d,.6*dt),z:before.z+dz/d*Math.min(d,.6*dt)},estate);Object.assign(n.state.player,next);n.state.player.facing=Math.atan2(dx,dz);}
        n.state.player.vx=(n.state.player.x-before.x)/Math.max(.001,dt);n.state.player.vz=(n.state.player.z-before.z)/Math.max(.001,dt);n.state.elapsed=n.timer;n.motion.update(n.state,dt,reduced);
        const visitor=frame.visitors.find(v=>v.session_id===n.id);
        if(visitor?.wave_at&&Date.now()-Date.parse(visitor.wave_at)<5000){n.rig.armRigs[1].joint.rotation.z=-2.5;n.rig.armRigs[1].lower.rotation.x=reduced?0:Math.sin(n.timer*8)*.22;}
      }
      for(const n of npcs)n.rig.hero.updateMatrixWorld(true);
      for(const b of crowdBatches){b.sources.forEach((o,i)=>b.mesh.setMatrixAt(i,o.matrixWorld));b.mesh.instanceMatrix.needsUpdate=true;}
    },
    dispose(){clearLandscape();assets.dispose();clearPeople();heroOriginal.forEach((m,o)=>{o.material=m;});heroShirt?.dispose();ownedMaterial.forEach(m=>m.dispose());surfaces.dispose();}
  };
}
