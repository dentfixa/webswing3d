// Wet streets (Ultra): planar mirror render of the scene about y=0 into a half-res HDR target, sampled by the road
// (and puddles on sidewalks) with roughness-dependent blur, ripple distortion and Schlick fresnel. Oblique near-plane
// clipping (Lengyel) removes everything below the street plane.
import * as THREE from 'three';
import { addPatch } from './util.js';
export function makeWet(renderer,scene,camera,P,city){
  const scale=P.wetScale||.5; const sz=renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt=new THREE.WebGLRenderTarget(Math.max(2,sz.x*scale|0),Math.max(2,sz.y*scale|0),{type:THREE.HalfFloatType,samples:0});
  rt.texture.generateMipmaps=false;
  const mcam=new THREE.PerspectiveCamera(); mcam.layers.mask=camera.layers.mask;
  const U={tRefl:{value:rt.texture},uReflVP:{value:new THREE.Matrix4()},uWet:{value:1},uRes:{value:new THREE.Vector2(rt.width,rt.height)}};
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0),-.02);
  const _v=new THREE.Vector3(), _t=new THREE.Vector3(), _q=new THREE.Vector4(), _c=new THREE.Vector4(), clipPlane=new THREE.Plane();
  // inject into road + sidewalk shaders (they already compute vWPos and roughness)
  const glsl=(isRoad)=>`
{ vec4 rc=uReflVP*vec4(vWPos,1.); vec2 ruv=rc.xy/rc.w*.5+.5;
  vec2 wp=vWPos.xz;
  float pud=smoothstep(.50,.62,fbm2(wp*.045+7.))*(isRoadF>.5?1.:.6);          // puddles
  float wetM=uWet*(isRoadF>.5?.85:.45);
  float rough=mix(${isRoad?'fRough':'.85'}*.45,.03,pud);                          // wet surface is much smoother
  float rip=vnoise(wp*3.1+vec2(0.,1.))-.5;
  ruv+=vec2(rip,vnoise(wp*2.7)-.5)*(.006+.03*rough)*(1.-pud*.7);
  vec3 r=vec3(0.); float bl=rough*.045; 
  r+=texture2D(tRefl,ruv).rgb*.36; r+=texture2D(tRefl,ruv+vec2(bl,0.)).rgb*.16; r+=texture2D(tRefl,ruv-vec2(bl,0.)).rgb*.16;
  r+=texture2D(tRefl,ruv+vec2(0.,bl*1.6)).rgb*.16; r+=texture2D(tRefl,ruv-vec2(0.,bl*1.6)).rgb*.16;
  vec3 V=normalize(cameraPosition-vWPos); float NoV=clamp(V.y,0.,1.);
  float F=.02+.98*pow(1.-NoV,5.);
  float k=wetM*mix(.45,1.,pud)*F*(1.-rough*.6);
  diffuseColor.rgb*=mix(1.,.42,wetM*mix(.75,1.,pud));                          // wet darkening
  roughnessFactor=mix(roughnessFactor,rough,wetM);
  wetRefl=r*k;
}`;
  const head=`uniform sampler2D tRefl; uniform mat4 uReflVP; uniform float uWet; vec3 wetRefl=vec3(0.);`;
  function patch(mat,isRoad){ addPatch(mat,s=>{ Object.assign(s.uniforms,U);
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+head+`\nconst float isRoadF=${isRoad?'1.':'0.'};`)
        .replace('#include <lights_physical_fragment>',glsl(isRoad)+'\n#include <lights_physical_fragment>')
        .replace('#include <opaque_fragment>','outgoingLight+=wetRefl;\n#include <opaque_fragment>');
    },'wet'+(isRoad?'R':'S')); mat.needsUpdate=true; }
  patch(city.roadMat,true); if(city.swMat) patch(city.swMat,false);
  // hide things that shouldn't be in the mirror (none by default); render
  function render(){
    camera.updateMatrixWorld();
    // mirror camera about y=0
    const cp=camera.position; mcam.position.set(cp.x,-cp.y,cp.z);
    camera.getWorldDirection(_v); _t.copy(cp).add(_v); _t.y=-_t.y;
    const up=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion); up.y=-up.y;
    mcam.up.copy(up); mcam.lookAt(_t); mcam.fov=camera.fov; mcam.aspect=camera.aspect; mcam.near=camera.near; mcam.far=camera.far;
    mcam.updateMatrixWorld(); mcam.updateProjectionMatrix();
    U.uReflVP.value.multiplyMatrices(mcam.projectionMatrix,mcam.matrixWorldInverse);
    // oblique clip (from three's Reflector)
    clipPlane.copy(plane).applyMatrix4(mcam.matrixWorldInverse);
    _c.set(clipPlane.normal.x,clipPlane.normal.y,clipPlane.normal.z,clipPlane.constant);
    const pm=mcam.projectionMatrix;
    _q.x=(Math.sign(_c.x)+pm.elements[8])/pm.elements[0]; _q.y=(Math.sign(_c.y)+pm.elements[9])/pm.elements[5]; _q.z=-1; _q.w=(1+pm.elements[10])/pm.elements[14];
    _c.multiplyScalar(2/_c.dot(_q)); pm.elements[2]=_c.x; pm.elements[6]=_c.y; pm.elements[10]=_c.z+1; pm.elements[14]=_c.w;
    const prevRT=renderer.getRenderTarget(), prevAuto=renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate=false;
    const hid=[city.meshes.road,city.meshes.sw]; for(const m of hid) m.visible=false; // never sample tRefl while writing it
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene,mcam); for(const m of hid) m.visible=true;
    renderer.setRenderTarget(prevRT); renderer.shadowMap.autoUpdate=prevAuto; U.uWet.value=wet;
  }
  let wet=P.wetAmount??1; U.uWet.value=wet;
  function setSize(w,h){ const s=renderer.getPixelRatio(); rt.setSize(Math.max(2,w*s*scale|0),Math.max(2,h*s*scale|0)); }
  return {render,setSize,U,set wet(v){wet=v;U.uWet.value=v;},get wet(){return wet;}};
}
