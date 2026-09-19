import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { gardenBranch, gardenFoliage } from './garden-botany';
import type { gardenPlots } from '@/lib/garden/neighborhood';
import type { buildNeighborhoodFurniture } from './neighborhood-furniture';
type Build=Parameters<typeof buildNeighborhoodFurniture>[3];
type Kit=Parameters<typeof buildNeighborhoodFurniture>[2];

export function roundedGardenBox(w:number,h:number,d:number) {
  return new RoundedBoxGeometry(w,h,d,1,Math.min(w,h,d)*.13);
}

/** Hundreds of folded leaves replace solid polygonal crowns without alpha overdraw. */
export function gardenCanopy(radius:number,seed=3) {
  return gardenFoliage(radius,seed);
}

export function buildGardenTree(root:THREE.Group,kind:string,kit:Kit,build:Build,color:THREE.Material) {
  const {mesh,ball}=build, blossom=kind==='sakura-tree', olive=kind==='olive', willow=kind==='willow';
  const height=olive?.84:willow?1.06:1, width=olive?.84:blossom?1.16:1;
  const branch=(points:number[][],radii:number[],segments=16,sides=9)=>{
    const geometry=gardenBranch(points.map(([x,y,z])=>[x*width,y*height,z*width]),radii,segments,sides);
    return mesh(geometry,kit.dark,root,0,0,0);
  };
  branch([[0,.045,0],[-.14,.48,.04],[.035,1.04,.1],[-.04,1.52,.035],[.24,2.09,-.035],[.18,2.68,-.03]],[.27,.235,.195,.15,.09,.015],22,11);
  for(let i=0;i<7;i++){
    const a=i*2.399+.3, r=.48+(i%3)*.025;
    // Wide at the trunk, then flatten into the turf inside the existing ground footprint.
    branch([[Math.cos(a)*.12,.22,Math.sin(a)*.12],[Math.cos(a+.16)*.32,.075,Math.sin(a+.16)*.32],[Math.cos(a+.23)*r,.014,Math.sin(a+.23)*r]],[.105,.061,.006],9,7);
  }
  const foliage=kind==='lemon'?kit.leaf:color;
  for(let i=0;i<8;i++){
    const a=i*2.399+.2, reach=.89+(i%3)*.15;
    const x=Math.cos(a)*reach,z=Math.sin(a)*reach,y=2.05+(i%4)*.205;
    const fork=[-.055,1.02+(i%3)*.24,.03];
    branch([fork,[x*.31,1.62+(i%2)*.17,z*.27],[x*.75,y-.12,z*.66],[x,y,z]],[.125,.079,.035,.009],15,8);
    for(let twig=0;twig<2;twig++){
      const turn=a+(twig===0?-.64:.64),tipX=x+Math.cos(turn)*.42,tipZ=z+Math.sin(turn)*.42;
      branch([[x*.67,y-.23,z*.65],[x*.88,y+.02,z*.88],[tipX,y+.23,tipZ]],[.034,.018,.003],8,5);
    }
    const crown=mesh(gardenFoliage(blossom?.82:olive?.67:.79,41+i*37,blossom,blossom?65:230),foliage,root,x*width,(y+.23)*height,z*width);
    crown.scale.set(1,willow?1.65:1,1);crown.rotation.y=a*.3;
    if(kind==='lemon')for(let fruit=0;fruit<3;fruit++)ball(root,color,x*width+(fruit-1)*.17,(y-.1)*height,z*width+.16,.075);
  }
  mesh(gardenFoliage(blossom?.91:.82,867,blossom,blossom?100:310),foliage,root,.12,3.08*height,-.05);
  if(willow){
    for(let i=0;i<12;i++){
      const a=i*2.399,r=1.35;
      const leaves=mesh(gardenFoliage(.31,912+i,false,55),foliage,root,Math.cos(a)*r,2.05,Math.sin(a)*r);
      leaves.scale.set(.62,2.1,.62);leaves.rotation.z=Math.cos(a)*.16;
    }
  }
}

/** Flat gameplay surface; visual relief lives outside the walkable boundary or below it. */
export function buildGardenIsland(root:THREE.Group,p:typeof gardenPlots[number],build:Build,grass:THREE.Material,rock:THREE.Material,soil:THREE.Material) {
  const {mesh}=build,n=64;
  const ringMesh=(rings:{r:number;y:number;wave:number}[],material:THREE.Material)=>{
    const pos:number[]=[],uv:number[]=[],index:number[]=[];
    rings.forEach((ring,j)=>{for(let i=0;i<=n;i++){const a=i/n*Math.PI*2,r=ring.r+ring.wave*(Math.sin(a*5+.7)+Math.sin(a*9)*.35);pos.push(Math.cos(a)*r,ring.y+ (j>1?Math.sin(a*7+j)*ring.wave*.4:0),Math.sin(a)*r);uv.push(i/n,j/(rings.length-1));if(j<rings.length-1&&i<n){const k=j*(n+1)+i;index.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1);}}});
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return mesh(g,material,root,p.x,0,p.z);
  };
  const top=mesh(new THREE.CircleGeometry(p.radius-.4,64),grass,root,p.x,-.02,p.z);top.rotation.x=-Math.PI/2;
  ringMesh([{r:p.radius-.4,y:-.02,wave:0},{r:p.radius-.12,y:-.12,wave:.045},{r:p.radius+.04,y:-.55,wave:.12},{r:p.radius-.35,y:-.78,wave:.09}],grass);
  ringMesh([{r:p.radius-.12,y:-.55,wave:.09},{r:p.radius-.36,y:-1,wave:.18}],soil);
  ringMesh([{r:p.radius-.24,y:-.8,wave:.12},{r:p.radius*.93,y:-1.5,wave:.25},{r:p.radius*.84,y:-p.radius*.29,wave:.35},{r:p.radius*.63,y:-p.radius*.56,wave:.4},{r:p.radius*.25,y:-p.radius*.86,wave:.24},{r:0,y:-p.radius*.93,wave:0}],rock);
  for(let i=0;i<18;i++){
    const a=i/18*Math.PI*2+.17,y=-1.05-(i%3)*.6,r=p.radius*(.92-(i%3)*.035);
    const shard=mesh(new THREE.IcosahedronGeometry(1,0),i%4?rock:soil,root,p.x+Math.cos(a)*r,y,p.z+Math.sin(a)*r);
    shard.scale.set(.6+(i%4)*.17,.7+(i%3)*.32,.5);shard.rotation.set(.1,a,.2);
  }
}

export function buildGardenBridge(root:THREE.Group,b:typeof gardenPlots[number]['bridge'],kit:Kit,build:Build) {
  const {box,mesh}=build,horizontal=b.halfX>b.halfZ,span=horizontal?b.halfX:b.halfZ;
  const at=(along:number,y:number,side:number):[number,number,number]=>[b.x+(horizontal?along:side),y,b.z+(horizontal?side:along)];
  const count=Math.ceil(span*2/.42),length=span*2/count;
  for(let i=0;i<count;i++){
    const along=-span+(i+.5)*length;
    box(root,kit.wood,...at(along,-.15,0),horizontal?length-.025:2.5,.26,horizontal?2.5:length-.025);
    for(const side of [-.9,.9])mesh(new THREE.CylinderGeometry(.025,.025,.012,6),kit.dark,root,...at(along,-.014,side));
  }
  for(const side of [-.96,.96])box(root,kit.dark,...at(0,-.39,side),horizontal?span*2:.14,.22,horizontal?.14:span*2);
  for(const side of [-1.13,1.13]){
    for(let i=-span+.15;i<span;i+=1.25){box(root,kit.wood,...at(i,.47,side),.14,.94,.14);box(root,kit.dark,...at(i,.96,side),.18,.07,.18);}
    const points=[-span,-span*.5,0,span*.5,span].map(x=>new THREE.Vector3(...at(x,.86-Math.sin((x/span+1)*Math.PI/2)*.08,side)));
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),22,.045,5,false),kit.wood,root,0,0,0);
    box(root,kit.wood,...at(0,.33,side),horizontal?span*2:.06,.07,horizontal?.06:span*2);
  }
}

export function gardenGrassTuft(height=.35) {
  const p:number[]=[],uv:number[]=[],ix:number[]=[];
  for(let i=0;i<5;i++){
    const a=i*2.4,b=p.length/3;
    for(let j=0;j<4;j++)for(const side of [-1,1]){const t=j/3,w=(1-t)*.035,x=side*w,z=t*t*.17;p.push(x*Math.cos(a)+z*Math.sin(a),t*height*(.65+i*.07),-x*Math.sin(a)+z*Math.cos(a));uv.push(side*.5+.5,t);}
    for(let j=0;j<3;j++){const k=b+j*2;ix.push(k,k+2,k+1,k+1,k+2,k+3);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return g;
}
