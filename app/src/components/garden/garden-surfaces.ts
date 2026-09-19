import * as THREE from 'three';

export type GardenSurface = 'grass' | 'blade' | 'wood' | 'bark' | 'stone' | 'soil' | 'leaf' | 'cloth' | 'paint' | 'water';
export const gardenRoughness: Record<GardenSurface, number> = {grass:.94,blade:.9,wood:.58,bark:.9,stone:.92,soil:1,leaf:.73,cloth:.97,paint:.44,water:.17};
const noise = `float gardenHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float gardenNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gardenHash(i),gardenHash(i+vec2(1,0)),f.x),mix(gardenHash(i+vec2(0,1)),gardenHash(i+vec2(1,1)),f.x),f.y);}`;

/** World-space detail survives island batching, rotation and arbitrary UV layouts. */
export function createGardenSurfaces() {
  const clock={value:0},wind={value:1},materials=new Map<string,THREE.MeshStandardMaterial>();
  function get(kind:GardenSurface,color:string) {
    const key=`${kind}:${color}`;const existing=materials.get(key);if(existing)return existing;
    const material=new THREE.MeshStandardMaterial({color,roughness:gardenRoughness[kind],side:kind==='leaf'||kind==='blade'?THREE.DoubleSide:THREE.FrontSide,metalness:0});
    material.name=`Garden ${kind} ${color}`;material.userData.gardenSurface=kind;
    material.customProgramCacheKey=()=>`garden-surface-v4:${kind}`;
    material.onBeforeCompile=shader=>{
      shader.uniforms.gardenTime=clock;shader.uniforms.gardenWind=wind;
      shader.vertexShader=`varying vec3 vGardenPosition; uniform float gardenTime; uniform float gardenWind;\n${shader.vertexShader}`;
      if(kind==='blade')shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec4 gardenAnchor=vec4(position,1.);
        #ifdef USE_INSTANCING
          gardenAnchor=instanceMatrix*gardenAnchor;
        #endif
        float bend=clamp(position.y,0.,.55);
        transformed.x+=sin(gardenAnchor.x*1.7+gardenAnchor.z*.8+gardenTime*1.2)*bend*.14*gardenWind;
        transformed.z+=cos(gardenAnchor.z*1.3+gardenTime*.9)*bend*.06*gardenWind;`);
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        vec4 gardenWorld=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          gardenWorld=instanceMatrix*gardenWorld;
        #endif
        vGardenPosition=(modelMatrix*gardenWorld).xyz;`);
      shader.fragmentShader=`varying vec3 vGardenPosition; uniform float gardenTime;\n${noise}\n${shader.fragmentShader}`;
      let detail='float gardenDetail=gardenNoise(vGardenPosition.xz*2.6+vGardenPosition.y*.8); diffuseColor.rgb*=mix(.9,1.06,gardenDetail);';
      if(kind==='grass'||kind==='soil')detail=`float gardenDetail=gardenNoise(vGardenPosition.xz*.65)*.65+gardenNoise(vGardenPosition.xz*3.8)*.35; diffuseColor.rgb*=mix(.72,1.12,gardenDetail);`;
      if(kind==='wood'||kind==='bark')detail=`float gardenDetail=gardenNoise(vec2(vGardenPosition.x*1.3+vGardenPosition.y*.3,vGardenPosition.z*20.+vGardenPosition.y*12.));float grain=sin(vGardenPosition.z*73.+vGardenPosition.y*19.+gardenNoise(vGardenPosition.xy*2.)*7.);diffuseColor.rgb*=mix(.79,1.1,gardenDetail)*(1.+grain*.035);`;
      if(kind==='stone')detail=`float gardenDetail=gardenNoise(vGardenPosition.xz*3.+vGardenPosition.y*1.6);diffuseColor.rgb*=mix(.79,1.1,gardenDetail);`;
      if(kind==='cloth')detail=`float gardenDetail=.5+.5*sin(vGardenPosition.x*140.)*sin(vGardenPosition.y*140.);diffuseColor.rgb*=mix(.95,1.02,gardenDetail);`;
      if(kind==='water')detail=`float gardenDetail=gardenNoise(vGardenPosition.xz*3.+vec2(gardenTime*.13,gardenTime*.08));float ripple=sin(vGardenPosition.x*11.+vGardenPosition.z*7.+gardenTime)*.5+.5;diffuseColor.rgb*=mix(.82,1.15,gardenDetail);diffuseColor.rgb+=vec3(.035,.06,.07)*pow(ripple,18.);`;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>\n${detail}`);
      if(kind==='water')shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>\nvec3 gardenRipple=vec3(sin(vGardenPosition.z*6.+gardenTime)*.07,0.,cos(vGardenPosition.x*5.+gardenTime*.8)*.07);normal=normalize(normal+mat3(viewMatrix)*gardenRipple);`);
      if(kind==='leaf'||kind==='blade')shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
          float gardenBacklight=pow(max(0.,dot(-normal,directionalLights[0].direction)),2.);
          totalEmissiveRadiance+=diffuseColor.rgb*directionalLights[0].color*(.022+gardenBacklight*.055);
        #endif`);
    };
    materials.set(key,material);return material;
  }
  return {get,update(time:number,reduced:boolean){clock.value=reduced?0:time;wind.value=reduced?0:1;},dispose(){materials.forEach(m=>m.dispose());materials.clear();}};
}

/** A ground-projected soft contact cue survives battery mode and distant shadow LOD. */
export function createGardenContactMaterial(opacity=.24) {
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,uniforms:{strength:{value:opacity}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vUv;uniform float strength;void main(){float d=length((vUv-.5)*2.);float a=pow(1.-smoothstep(.12,1.,d),2.)*strength;gl_FragColor=vec4(.09,.16,.22,a);#include <colorspace_fragment>}`.replace(';#include',';\n#include')});
  material.name='Garden soft ground contact';material.userData.gardenContact=true;return material;
}
