// v4: CC0 vehicle models (tevy.dev, 3dassets.dev) baked by tools/veh_build.mjs into per-type/LOD GLBs.
// Each LOD has body / glass / light / wheelL / wheelR meshes; per-vertex PBR in COLOR_0 (rgb, a=roughness) + _MAT (metal, clearcoat, tint code).
// Instances are compacted per frame into (type, LOD) InstancedMeshes, so far cars never pay for near-LOD vertices.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { addPatch } from './util.js';

export async function loadVehicleModels(P,msg){
  const base=new URL('../assets/veh/',import.meta.url).href;
  const meta=await (await fetch(base+'veh_meta.json')).json();
  const lods= P.lite?[2]: (P.ultra?[0,1,2]:[1,2]);
  if(P.lite) for(const t of ['minivan','ev','pickup','taxi2']) delete meta[t]; // keep the iPhone download/heap as in v4b (~4.6 MB)
  const L=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const out={meta,lods,geo:{}}; const jobs=[];
  for(const t in meta){ out.geo[t]={}; for(const l of lods) jobs.push(L.loadAsync(`${base}${t}_l${l}.glb`).then(g=>{ const o={}; g.scene.updateMatrixWorld(true); g.scene.traverse(m=>{ if(m.isMesh){ o[m.name]=bake(m.geometry,m.matrixWorld); } }); out.geo[t][l]=o; })); }
  let done=0; await Promise.all(jobs.map(j=>j.then(()=>{ done++; if(msg&&done%6===0) msg(`차량 모델 ${done}/${jobs.length}`); })));
  return out;
}

// meshopt/quantized attributes -> float32, then bake the node's dequantization transform
function bake(g,M){ const o=new THREE.BufferGeometry(); for(const k in g.attributes){ const a=g.attributes[k]; const n=a.count, s=a.itemSize; const f=new Float32Array(n*s);
    for(let i=0;i<n;i++) for(let c=0;c<s;c++) f[i*s+c]=a.getComponent(i,c); o.setAttribute(k,new THREE.BufferAttribute(f,s)); }
  if(g.index) o.setIndex(g.index); o.applyMatrix4(M); if(o.attributes.normal){ const N=o.attributes.normal; for(let i=0;i<N.count;i++){ const x=N.getX(i),y=N.getY(i),z=N.getZ(i),l=Math.hypot(x,y,z)||1; N.setXYZ(i,x/l,y/l,z/l);} }
  o.computeBoundingSphere(); return o; }
// colours sampled from CC photos (refs/refs.json): NYPD stripe #1d3f72, MTA band #213858, MTA body #e0e9eb, MTA blue livery #284b79
const NYPD_BLUE=new THREE.Color('#1d3f74'), NYPD_LB=new THREE.Color('#6fa6dc'), MTA_BLUE=new THREE.Color('#203a60'), MTA_BODY=new THREE.Color('#e4ebee');
export function makeVehicleMaterials(simTU,setup=m=>m){
  const bodyMat=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:1,metalness:1,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:1.15}); setup(bodyMat);
  addPatch(bodyMat,sh=>{
    sh.uniforms.uNB=  {value:NYPD_BLUE}; sh.uniforms.uNL={value:NYPD_LB}; sh.uniforms.uMB={value:MTA_BLUE}; sh.uniforms.uMW={value:MTA_BODY};
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 _mat; varying vec3 vMat; varying vec3 vLoc; varying vec3 vIC; varying vec3 vLN;')
      .replace('#include <color_vertex>','vColor=color; vMat=_mat; vLoc=position; vLN=normal;\n#ifdef USE_INSTANCING_COLOR\n vIC=instanceColor;\n#else\n vIC=vec3(1.);\n#endif');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vMat; varying vec3 vLoc; varying vec3 vIC; varying vec3 vLN; uniform vec3 uNB,uNL,uMB,uMW;')
      .replace('#include <color_fragment>',`{ vec3 c=vColor.rgb; float t=vMat.z;
        if(t>2.5){ // MTA-style: silver-white body, blue skirt band + thin band under the windows
          vec3 b=uMW; float y=vLoc.y; float side=step(.35,abs(vLN.x))+step(.6,abs(vLN.z));
          if(side>0.){ if(y>.42&&y<1.02) b=uMB; if(y>1.12&&y<1.2) b=uMB; }
          if(vIC.b>vIC.r+.15) b= y>2.75? uMW : vIC; // newer all-blue livery
          c*=b; }
        else if(t>1.5){ // NYPD-style: white, blue side stripe + light-blue pinstripe
          vec3 b=vec3(.93,.94,.95); float y=vLoc.y; float side=step(.55,abs(vLN.x));
          if(side>0.&&abs(vLoc.z)<2.2){ if(y>.64&&y<.84) b=uNB; else if(y>.865&&y<.89) b=uNL; } c*=b; }
        else if(t>.5) c*=vIC;
        diffuseColor.rgb*=c; }`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(vColor.a,.03,1.);')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=clamp(vMat.x,0.,1.);')
      .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.clearcoat*=clamp(vMat.y,0.,1.);');
  },'vbody4');
  const glassMat=new THREE.MeshPhysicalMaterial({color:0x10161c,roughness:.03,metalness:0,transparent:true,opacity:.78,envMapIntensity:1.6,clearcoat:1,clearcoatRoughness:.02}); setup(glassMat);
  const lightMat=new THREE.MeshBasicMaterial({vertexColors:true,fog:true});
  addPatch(lightMat,sh=>{ sh.uniforms.uFlash=simTU;
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 _mat; varying vec3 vMat;').replace('#include <color_vertex>','#include <color_vertex>\nvMat=_mat;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uFlash; varying vec3 vMat;')
      .replace('#include <color_fragment>',`diffuseColor.rgb*=vColor.rgb*(vMat.x*3.)*3.2; { float fl=floor(vMat.y*2.+.5); float fa=step(.0,sin(uFlash*14.))*step(.3,sin(uFlash*3.1+.6));
        if(fl>1.5) diffuseColor.rgb*=(1.-fa)*2.2+.04; else if(fl>.5) diffuseColor.rgb*=fa*2.2+.04; }`); },'vlight4');
  return {bodyMat,glassMat,lightMat};
}

// Instanced pools per type x LOD; call begin(), put(v, lod, bodyMatrix, wheelMatrices) for each visible vehicle, end().
export function makeVehiclePools(scene,VM,mats,caps,P){
  const pools={};
  const mk=(geo,mat,cap,sh)=>{ if(!geo) return null; const m=new THREE.InstancedMesh(geo,mat,Math.max(1,cap)); m.count=0; m.frustumCulled=false; m.castShadow=sh; m.receiveShadow=sh; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
  for(const t in VM.geo){ pools[t]={}; const nw=VM.meta[t][0].wheels.length; const cap=caps[t]||0; if(!cap) continue;
    for(const l of VM.lods){ const G=VM.geo[t][l]; const sh=!P.lite&&l<2;
      const p={body:mk(G.body,mats.bodyMat,cap,sh),glass:mk(G.glass,mats.glassMat,cap,false),light:mk(G.light,mats.lightMat,cap,false),
        wL:mk(G.wheelL,mats.bodyMat,cap*Math.ceil(nw/2),sh),wR:mk(G.wheelR,mats.bodyMat,cap*Math.ceil(nw/2),sh),n:0,nw:0};
      if(p.body){ p.body.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(cap*3).fill(1),3); p.body.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      pools[t][l]=p; } }
  // Far cars (lod2) used to cast no shadow at all, so a car's long shadow popped in/out at the 70 m LOD switch (the "black boxes
  // appearing and disappearing" in dense traffic, worst at golden hour). Far cars now cast a shadow from a 12-tri box proxy that
  // lives on layer 1: only the shadow cameras see layer 1 (main/mirror/GTAO cameras render layer 0), so it is never drawn on screen.
  let shadowProxy=null; const capAll=Object.values(caps).reduce((a,b)=>Math.max(a,b),0);
  if(!P.lite && VM.lods.includes(2) && capAll){ const g=new THREE.BoxGeometry(1,1,1).translate(0,.5,0);
    shadowProxy=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({color:0}),capAll); shadowProxy.count=0; shadowProxy.frustumCulled=false;
    shadowProxy.castShadow=true; shadowProxy.receiveShadow=false; shadowProxy.layers.set(1); shadowProxy.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(shadowProxy); }
  const _pm=new THREE.Matrix4(), _ps=new THREE.Matrix4(); let np=0;
  function begin(){ np=0; for(const t in pools) for(const l in pools[t]){ const p=pools[t][l]; p.n=0; p.nL=0; p.nR=0; } }
  function put(type,lod,M,col,wheels){ const p=pools[type][lod]; if(!p) return; const i=p.n++;
    if(shadowProxy && lod===2 && np<shadowProxy.instanceMatrix.count){ const m=VM.meta[type][2]||VM.meta[type][0]; // body-sized box (slightly inset)
      _ps.makeScale(m.W*.9,m.H*.9,m.L*.94); _pm.multiplyMatrices(M,_ps); shadowProxy.setMatrixAt(np++,_pm); }
    for(const k of ['body','glass','light']) if(p[k]&&i<p[k].count+1e9){ if(i<p[k].instanceMatrix.count) p[k].setMatrixAt(i,M); }
    if(p.body&&i<p.body.instanceMatrix.count) p.body.instanceColor.setXYZ(i,col.r,col.g,col.b);
    for(const w of wheels){ const m=w.left?p.wL:p.wR; if(!m) continue; const j=w.left?p.nL++:p.nR++; if(j<m.instanceMatrix.count) m.setMatrixAt(j,w.M); } }
  function end(){ if(shadowProxy){ shadowProxy.count=np; shadowProxy.instanceMatrix.needsUpdate=true; }
    for(const t in pools) for(const l in pools[t]){ const p=pools[t][l];
      for(const k of ['body','glass','light']) if(p[k]){ p[k].count=Math.min(p.n,p[k].instanceMatrix.count); p[k].instanceMatrix.needsUpdate=true; }
      if(p.body) p.body.instanceColor.needsUpdate=true;
      if(p.wL){ p.wL.count=Math.min(p.nL,p.wL.instanceMatrix.count); p.wL.instanceMatrix.needsUpdate=true; }
      if(p.wR){ p.wR.count=Math.min(p.nR,p.wR.instanceMatrix.count); p.wR.instanceMatrix.needsUpdate=true; } } }
  return {pools,begin,put,end,get shadowProxy(){return shadowProxy;}};
}
