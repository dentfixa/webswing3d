// Height fog + sun in-scattering, patched into three's fog chunks for every lit material.
// fog = 1 - (1-exp2 aerial haze) * (1-exp(-∫ d0·e^{-b(h-h0)} ds))  — analytic line integral of an exponential height profile.
// In-scatter adds Henyey–Greenstein forward scattering toward the sun so haze glows around it (golden-hour shafts in fog).
import * as THREE from 'three';
import { addPatch } from './util.js';
export const FOGU={uHFog:{value:new THREE.Vector3(0,.035,0)},uFogSunDir:{value:new THREE.Vector3(0,1,0)},uFogSunCol:{value:new THREE.Color(0,0,0)}};
let installed=false;
export function installFogChunks(){
  if(installed) return; installed=true; const C=THREE.ShaderChunk;
  C.fog_pars_vertex=`#ifdef USE_FOG
varying float vFogDepth; varying vec3 vFogW;
#endif`;
  // world position from mvPosition (works for every shader that has mvPosition, incl. sprites/points)
  C.fog_vertex=`#ifdef USE_FOG
vFogDepth = - mvPosition.z;
vFogW = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);
#endif`;
  C.fog_pars_fragment=`#ifdef USE_FOG
uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW;
uniform vec3 uHFog; uniform vec3 uFogSunDir; uniform vec3 uFogSunCol;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear; uniform float fogFar;
#endif
#endif`;
  C.fog_fragment=`#ifdef USE_FOG
#ifdef FOG_EXP2
  vec3 fwv=vFogW-cameraPosition; float fdist=max(length(fwv),1e-3); vec3 frd=fwv/fdist;
  float fogFactor=1.0-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
  float hb=uHFog.y; float hk=frd.y*fdist*hb;
  float hInt=uHFog.x*exp(-(cameraPosition.y-uHFog.z)*hb)*fdist*(abs(hk)>1e-4?(1.0-exp(-hk))/hk:1.0);
  fogFactor=1.0-(1.0-fogFactor)*exp(-max(hInt,0.0));
  float fmu=dot(frd,uFogSunDir); float fg=.76; float fph=(1.-fg*fg)/pow(max(1.+fg*fg-2.*fg*fmu,1e-4),1.5)*.0796;
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor+uFogSunCol*fph,fogFactor);
#else
  float fogFactor=smoothstep(fogNear,fogFar,vFogDepth);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor);
#endif
#endif`;
}
// bind the shared uniforms into every material in the scene (CSM hooks are preserved by addPatch)
export function bindFog(scene){ const seen=new Set();
  scene.traverse(o=>{ const ms=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];
    for(const m of ms){ if(!m||seen.has(m)||m.isShaderMaterial&&!m.fog) continue; seen.add(m); if(m.fog===false) continue;
      if(m.isShaderMaterial){ Object.assign(m.uniforms,FOGU); continue; }
      addPatch(m,s=>{ Object.assign(s.uniforms,FOGU); },'hfog'); m.needsUpdate=true; } });
  return seen.size; }
