import * as THREE from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { seededRandom } from '@/lib/garden/game';

/** Shared density field, raymarched through real 3D boxes. No camera-facing cloud cards. */
export function createGardenCloudVolumes(scene: THREE.Scene) {
  const size = 64, data = new Uint8Array(size ** 3), noise = new ImprovedNoise();
  const lobes = [
    [-.22,-.04,.02,.23,.25,.29], [.02,.04,0,.27,.38,.3],
    [.23,-.06,-.02,.24,.23,.28], [-.03,-.19,.06,.4,.17,.29],
    [-.08,.18,-.06,.18,.21,.21], [.19,.07,.13,.21,.23,.2],
  ];
  for (let z=0,i=0;z<size;z++) for(let y=0;y<size;y++) for(let x=0;x<size;x++,i++) {
    const px=x/(size-1)-.5,py=y/(size-1)-.5,pz=z/(size-1)-.5;
    let shape=-1;
    for(const [cx,cy,cz,rx,ry,rz] of lobes) shape=Math.max(shape,1-Math.hypot((px-cx)/rx,(py-cy)/ry,(pz-cz)/rz));
    const detail=noise.noise(px*11+18,py*11+23,pz*11+9)*.16+noise.noise(px*27+4,py*27,pz*27)*.055;
    const boundary=Math.min(.5-Math.abs(px),.5-Math.abs(py),.5-Math.abs(pz));
    data[i]=Math.round(THREE.MathUtils.clamp((shape+detail)*3,0,1)*THREE.MathUtils.smoothstep(boundary,0,.025)*255);
  }
  const density=new THREE.Data3DTexture(data,size,size,size);
  density.format=THREE.RedFormat;density.minFilter=density.magFilter=THREE.LinearFilter;density.unpackAlignment=1;density.needsUpdate=true;
  const uniforms={density:{value:density},eye:{value:new THREE.Vector3()},sun:{value:new THREE.Vector3()},day:{value:1},wet:{value:0}};
  const material=new THREE.ShaderMaterial({
    uniforms,side:THREE.BackSide,transparent:true,depthWrite:false,
    vertexShader:`varying vec3 vOrigin,vRay,vLight;
      uniform vec3 eye,sun;
      void main(){mat4 world=modelMatrix*instanceMatrix;mat4 inv=inverse(world);
        vOrigin=(inv*vec4(eye,1.)).xyz;vRay=position-vOrigin;vLight=normalize(mat3(inv)*sun);
        gl_Position=projectionMatrix*viewMatrix*world*vec4(position,1.);}`,
    fragmentShader:`precision highp sampler3D;
      varying vec3 vOrigin,vRay,vLight;uniform sampler3D density;uniform float day,wet;
      float sampleCloud(vec3 p){return texture(density,clamp(p+.5,0.,1.)).r;}
      void main(){vec3 ray=normalize(vRay),inv=1./ray;
        vec3 a=(-.5-vOrigin)*inv,b=(.5-vOrigin)*inv;
        vec3 lo=min(a,b),hi=max(a,b);float enter=max(max(lo.x,lo.y),lo.z),leave=min(min(hi.x,hi.y),hi.z);
        if(leave<=max(0.,enter))discard;
        enter=max(0.,enter);float stepSize=(leave-enter)/56.;
        float jitter=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
        vec3 p=vOrigin+ray*(enter+stepSize*jitter),color=vec3(0.);float alpha=0.;
        for(int i=0;i<56;i++){
          float d=sampleCloud(p);
          if(d>.015){
            float shade=sampleCloud(p+vLight*.07)*.75+sampleCloud(p+vLight*.16)*.5+sampleCloud(p+vLight*.29)*.25;
            float direct=exp(-shade*2.8);
            vec3 shadow=mix(vec3(.027,.055,.12),vec3(.2,.38,.63),day);
            vec3 sunlight=mix(vec3(.11,.17,.28),vec3(2.2,1.76,1.14),day);
            vec3 c=mix(shadow,sunlight,direct*.88+.06)*(1.-wet*.22);
            float opacity=1.-exp(-d*stepSize*23.);
            color+=(1.-alpha)*opacity*c;alpha+=(1.-alpha)*opacity;
            if(alpha>.99)break;
          }p+=ray*stepSize;
        }
        if(alpha<.005)discard;gl_FragColor=vec4(color/max(alpha,.001),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const geometry=new THREE.BoxGeometry(1,1,1),random=seededRandom(18373);
  const seeds=Array.from({length:20},(_,i)=>{
    const far=i<12,a=i*2.399,span=far?175+random()*35:45+random()*58;
    return {x:Math.cos(a)*span,z:Math.sin(a)*span,y:far?10+random()*27:-32-random()*10,width:far?75+random()*38:58+random()*25,height:far?55+random()*25:38+random()*10,angle:random()*Math.PI,phase:random()*6};
  });
  const cloud=new THREE.InstancedMesh(geometry,material,seeds.length),object=new THREE.Object3D(),forward=new THREE.Vector3();
  cloud.name='Three-dimensional cumulus volumes';cloud.frustumCulled=false;cloud.renderOrder=-1;scene.add(cloud);
  return {
    update(camera:THREE.Camera,direction:THREE.Vector3,day:number,wet:number,time:number,reduced:boolean){
      uniforms.eye.value.copy(camera.position);uniforms.sun.value.copy(direction);uniforms.day.value=day;uniforms.wet.value=wet;
      camera.getWorldDirection(forward);
      const sorted=seeds.slice().sort((a,b)=>(b.x-a.x)*forward.x+(b.y-a.y)*forward.y+(b.z-a.z)*forward.z);
      sorted.forEach((s,i)=>{object.position.set(s.x+(reduced?0:Math.sin(time*.008+s.phase)*1.5),s.y,s.z);object.rotation.set(0,s.angle,0);object.scale.set(s.width,s.height,s.width*.8);object.updateMatrix();cloud.setMatrixAt(i,object.matrix);});cloud.instanceMatrix.needsUpdate=true;
    },
    dispose(){scene.remove(cloud);cloud.dispose();geometry.dispose();material.dispose();density.dispose();},
  };
}
