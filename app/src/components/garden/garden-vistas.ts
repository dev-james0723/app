import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seededRandom } from '@/lib/garden/game';

/** Distant silhouettes establish the scale of the sky. These are scenery, outside owned land. */
export function createGardenVistas(scene:THREE.Scene) {
  const root=new THREE.Group();root.name='Distant sky archipelago';
  const rock=new THREE.MeshStandardMaterial({color:'#829bab',roughness:1});
  const stone=new THREE.MeshStandardMaterial({color:'#bbbfab',roughness:.94});
  const grass=new THREE.MeshStandardMaterial({color:'#8b9e75',roughness:1});
  const random=seededRandom(51304),batches=new Map<THREE.Material,THREE.BufferGeometry[]>();
  function part(g:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z:number,rotation=0){g.rotateY(rotation);g.translate(x,y,z);const list=batches.get(m)??[];list.push(g.index?g.toNonIndexed():g);if(g.index)g.dispose();batches.set(m,list);}
  function block(x:number,y:number,z:number,w:number,h:number,d:number){part(new THREE.BoxGeometry(w,h,d),stone,x,y,z);}
  const sites=[[-46,17,-202,22],[-168,15,-66,14],[-195,30,-180,23],[84,5,-177,12],[178,16,-52,18],[170,4,110,15],[-135,12,131,22],[-13,0,220,17]];
  for(const [i,[x,y,z,r]] of sites.entries()){
    const g=new THREE.CylinderGeometry(r,r*.12,r*1.75,11,4),p=g.attributes.position;
    for(let n=0;n<p.count;n++){const py=p.getY(n),a=Math.atan2(p.getZ(n),p.getX(n)),d=1+Math.sin(a*7+i)*.1+Math.sin(a*3+py*.3)*.08;p.setXYZ(n,p.getX(n)*d,py,p.getZ(n)*d);}g.computeVertexNormals();
    part(g,rock,x,y-r*.875,z);part(new THREE.CylinderGeometry(r*.99,r,.55,11),grass,x,y,z);
    const towers=i===0?7:2+Math.floor(random()*3);
    for(let n=0;n<towers;n++){
      const tx=x+(random()-.5)*r*1.3,tz=z+(random()-.5)*r*.9,h=(i===0?14:6)+random()*(i===0?20:12),width=1.1+random()*1.2;
      part(new THREE.CylinderGeometry(width*.72,width,h,6),stone,tx,y+h/2,tz);
      for(let j=0;j<4;j++){const a=j*Math.PI/2;block(tx+Math.cos(a)*width*.64,y+h+1.6,tz+Math.sin(a)*width*.64,.35,3.2,.35);}
      part(new THREE.ConeGeometry(width*1.5,1.7,4),stone,tx,y+h+3.8,tz,Math.PI/4);
      block(tx,y+h*.42,tz,width*2.2,.5,width*2.2);
    }
    if(i===0||i===2){
      for(let n=-2;n<=2;n++){block(x+n*4,y+5,z+r*.28,.8,10,1.5);if(n<2){part(new THREE.TorusGeometry(1.63,.43,5,12,Math.PI),stone,x+n*4+2,y+8,z+r*.28);block(x+n*4+2,y+10,z+r*.28,4.2,.6,1.6);}}
    }
  }
  for(const [m,parts] of batches){const g=mergeGeometries(parts)!;parts.forEach(p=>p.dispose());const o=new THREE.Mesh(g,m);o.name='Distant island masonry';root.add(o);}
  scene.add(root);
  return {dispose(){scene.remove(root);root.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});rock.dispose();stone.dispose();grass.dispose();}};
}
