import { gardenLightDirection } from './garden-lighting';
import { createGardenCloudVolumes } from './garden-cloud-volume';
import * as THREE from "three";
import { seededRandom } from "@/lib/garden/game";
import type { GardenAtmosphere } from "@/lib/garden/presentation";

/** One low-cost sky owner. No network textures, extra render loop or postprocessing. */
export function createGardenSky(scene: THREE.Scene, low=false) {
  const uniforms = {
    top: { value: new THREE.Color("#76b9df") },
    horizon: { value: new THREE.Color("#e2ece9") },
    bottom: { value: new THREE.Color("#c2dadd") },
    sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    daylight: { value: 1 },
    twilight: { value: 0 },
    rain: { value: 0 },
    eye: { value: new THREE.Vector3() },
    time: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `varying vec3 direction; void main() { direction = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec3 direction;
      uniform vec3 top, horizon, bottom, sunDirection;
      uniform float daylight, twilight, rain, time;
      uniform vec3 eye;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      void main() {
        vec3 d = normalize(direction);
        vec3 c = mix(horizon, top, pow(clamp(d.y * .8 + .12, 0., 1.), .65));
        c = mix(c, bottom, (1. - smoothstep(-.85, -.05, d.y)));
        float sun = max(0., dot(d, sunDirection));
        c += vec3(1., .73, .4) * (pow(sun, 1400.) * .8 + pow(sun, 22.) * .12) * daylight * (1. - rain);
        float moon = max(0., dot(d, -sunDirection));
        c += vec3(.62,.76,1.) * (smoothstep(.9992,.9995,moon) * .7 + pow(moon,60.) * .035) * (1. - daylight);
        // An infinite, horizon-faded cloud floor avoids the clipped edge of a finite plane.
        if(d.y<-.025){
          vec2 p=(eye.xz+d.xz*((-24.-eye.y)/d.y))*.027+vec2(time*.001,0.);
          float n=noise(p)*.58+noise(p*2.1)*.28+noise(p*4.3)*.14;
          vec3 floorShade=mix(vec3(.025,.05,.105),vec3(.24,.43,.61),daylight);
          vec3 floorLight=mix(vec3(.07,.11,.2),vec3(.84,.89,.88),daylight);
          vec3 sea=mix(floorShade,floorLight,smoothstep(.25,.73,n));
          c=mix(c,sea*(1.-rain*.18),smoothstep(.025,.2,-d.y)*.9);
        }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const geometry = new THREE.SphereGeometry(180, 32, 16);
  const dome = new THREE.Mesh(geometry, material);
  dome.name = "Open sky · sun and moon";
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  const rng = seededRandom(9152026),cloudGeo=new THREE.PlaneGeometry(1,1);
  const cloudUniforms={day:{value:1},wet:{value:0},time:{value:0},light:{value:new THREE.Vector3(-.4,.8,.4)}};
  const cloudMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,uniforms:cloudUniforms,
    vertexShader:`varying vec2 vCloudUV;void main(){vCloudUV=uv;vec4 p=vec4(position,1.);p=instanceMatrix*p;gl_Position=projectionMatrix*modelViewMatrix*p;}`,
    fragmentShader:`varying vec2 vCloudUV;uniform float day,wet,time;uniform vec3 light;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      float puff(vec2 p,vec2 c,vec2 size){return 1.-length((p-c)/size);}
      void main(){vec2 p=vCloudUV;float n=noise(p*9.+time*.006)*.6+noise(p*23.)*.25+noise(p*49.)*.15;
        float d=max(max(puff(p,vec2(.25,.46),vec2(.22,.28)),puff(p,vec2(.48,.53),vec2(.28,.43))),max(puff(p,vec2(.72,.47),vec2(.25,.31)),puff(p,vec2(.46,.3),vec2(.4,.2))));
        float density=smoothstep(-.06,.18,d+(n-.5)*.16);if(density<.008)discard;
        vec3 normal=normalize(vec3((p.x-.5)*1.2,(p.y-.38)*1.9,.4+d*.65));
        float shade=clamp(dot(normal,light)*.58+.23+n*.15,0.,1.);
        vec3 dark=mix(vec3(.025,.055,.12),vec3(.23,.4,.58),day);
        vec3 bright=mix(vec3(.15,.21,.34),vec3(1.2,1.12,.94),day);
        vec3 c=mix(dark,bright,clamp(shade,0.,1.));c=mix(c,c*.73,wet*.6);
        float rim=(1.-smoothstep(.02,.27,d))*smoothstep(.45,.85,p.y)*day*.15;c+=vec3(1.,.84,.61)*rim;
        gl_FragColor=vec4(c,density*.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const cloudCount=low?18:30;
  const clouds=new THREE.InstancedMesh(cloudGeo,cloudMaterial,cloudCount);clouds.name='Layered luminous cloud sea';clouds.frustumCulled=false;
  const cloudSeeds=Array.from({length:cloudCount},(_,i)=>({x:Math.cos(i*2.399)*(i<10?132:45+rng()*70),z:Math.sin(i*2.399)*(i<10?132:45+rng()*70),height:i<10?-5+rng()*9:-13-rng()*6,size:i<10?55+rng()*25:26+rng()*20,phase:rng()*6}));
  const transform=new THREE.Object3D();scene.add(clouds);
  // Low-power devices keep the inexpensive layered sky; desktop uses density volumes.
  clouds.visible=low;
  const volumes=low?null:createGardenCloudVolumes(scene),volumeLight=new THREE.Vector3();

  const starGeo = new THREE.BufferGeometry(),
    starPositions: number[] = [];
  for (let i = 0; i < 420; i++) {
    const a = rng() * Math.PI * 2,
      h = -0.09 + rng() * 1.08,
      r = Math.sqrt(1 - h * h);
    starPositions.push(Math.cos(a) * r * 140, h * 140, Math.sin(a) * r * 140);
  }
  starGeo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(starPositions, 3),
  );
  const starMaterial = new THREE.PointsMaterial({
    color: "#dce8ff",
    size: 0.3,
    fog: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
  });
  const stars = new THREE.Points(starGeo, starMaterial);
  stars.renderOrder = -2;
  stars.name = "Night stars";
  scene.add(stars);

  const rainGeo = new THREE.BufferGeometry(),
    rainPositions = new Float32Array(180 * 6);
  const rainSeeds = Array.from({ length: 180 }, () => ({
    x: (rng() - 0.5) * 29,
    z: (rng() - 0.5) * 24,
    y: rng() * 9,
  }));
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
  const rainMaterial = new THREE.LineBasicMaterial({
    color: "#d4e5ec",
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rain = new THREE.LineSegments(rainGeo, rainMaterial);
  rain.name = "Gentle island rain";
  rain.frustumCulled = false;
  scene.add(rain);
  const top = new THREE.Color(),
    horizon = new THREE.Color(),
    bottom = new THREE.Color(),
    neutral = new THREE.Color("#778eaa");
  const nightTop = new THREE.Color("#091329"),
    dayTop = new THREE.Color("#65aee1"),
    nightHorizon = new THREE.Color("#1d3459"),
    dayHorizon = new THREE.Color("#bad9ec"),
    sunset = new THREE.Color("#e5b8a0");
  let daylight = 1,
    rainAmount = 0;
  return {
    update(
      atmosphere: GardenAtmosphere,
      time: number,
      dt: number,
      reduced: boolean,
      camera: THREE.Camera,
    ) {
      const blend = dt === 0 ? 1 : 1 - Math.exp(-dt * 0.8);
      daylight = THREE.MathUtils.lerp(daylight, atmosphere.daylight, blend);
      rainAmount = THREE.MathUtils.lerp(
        rainAmount,
        atmosphere.weather === "rain" ? 1 : 0,
        blend,
      );
      top.copy(nightTop).lerp(dayTop, atmosphere.daylight);
      horizon
        .copy(nightHorizon)
        .lerp(dayHorizon, atmosphere.daylight)
        .lerp(sunset, atmosphere.twilight * 0.55);
      const overcast =
        atmosphere.weather === "rain"
          ? 0.65
          : atmosphere.weather === "cloudy"
            ? 0.32
            : atmosphere.weather === "mist"
              ? 0.2
              : 0;
      top.lerp(neutral, overcast);
      horizon.lerp(neutral, overcast * 0.4);
      bottom.copy(horizon).lerp(top, 0.23);
      uniforms.top.value.lerp(top, blend);
      uniforms.horizon.value.lerp(horizon, blend);
      uniforms.bottom.value.lerp(bottom, blend);
      uniforms.daylight.value = daylight;
      uniforms.rain.value = rainAmount;
      uniforms.eye.value.copy(camera.position);
      uniforms.time.value = reduced ? 0 : time;
      gardenLightDirection(atmosphere,uniforms.sunDirection.value);
      if(atmosphere.night)uniforms.sunDirection.value.negate();
      dome.position.copy(camera.position);
      starMaterial.opacity = (1 - daylight) * 0.75 * (1 - overcast);
      stars.visible = starMaterial.opacity > 0.01;
      stars.position.copy(camera.position);
      cloudUniforms.day.value=daylight;cloudUniforms.wet.value=rainAmount;cloudUniforms.time.value=reduced?0:time;
      gardenLightDirection(atmosphere,cloudUniforms.light.value).transformDirection(camera.matrixWorldInverse);
      volumes?.update(camera,gardenLightDirection(atmosphere,volumeLight),daylight,rainAmount,time,reduced);
      const sorted=cloudSeeds.map(c=>({c,d:(c.x-camera.position.x)**2+(c.z-camera.position.z)**2})).sort((a,b)=>b.d-a.d);
      sorted.forEach(({c},i)=>{const drift=reduced?0:Math.sin(time*.012+c.phase)*2;
        transform.position.set(c.x+drift,c.height,c.z);transform.quaternion.copy(camera.quaternion);transform.scale.set(c.size,c.size*.48,1);transform.updateMatrix();clouds.setMatrixAt(i,transform.matrix);
      });
      clouds.instanceMatrix.needsUpdate=true;
      rain.position.set(camera.position.x,0,camera.position.z);
      rainMaterial.opacity = rainAmount * 0.4;
      rain.visible = rainAmount > 0.015 && !reduced;
      if (rain.visible) {
        for (let i = 0; i < rainSeeds.length; i++) {
          const seed = rainSeeds[i],
            y = (((seed.y - time * 6) % 9) + 9) % 9;
          rainPositions.set(
            [
              seed.x + y * 0.12,
              y + 0.2,
              seed.z,
              seed.x + y * 0.12 - 0.07,
              y + 0.72,
              seed.z,
            ],
            i * 6,
          );
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
      return { daylight, rain: rainAmount, overcast, horizon: uniforms.horizon.value };
    },
    dispose() {
      volumes?.dispose();
      [dome, clouds, stars, rain].forEach((o) => scene.remove(o));
      [geometry, cloudGeo, starGeo, rainGeo].forEach((g) => g.dispose());
      [material, cloudMaterial, starMaterial, rainMaterial].forEach((m) =>
        m.dispose(),
      );
    },
  };
}
