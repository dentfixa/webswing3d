// Physical sky (Preetham: Rayleigh + Mie), sun-matched directional light, PMREM environment, fog.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { CSM } from 'three/addons/csm/CSM.js';

export const TIMES=[
  {name:'한낮',   elev:58, az:192, turb:2.6, ray:1.2, mie:.004, g:.8,  exp:.40},
  {name:'오후',   elev:36, az:200, turb:3.2, ray:1.6, mie:.005, g:.82, exp:.42},
  {name:'골든아워',elev:11, az:196, turb:4.5, ray:2.4, mie:.007, g:.86, exp:.52},
  {name:'노을',   elev:3,az:188, turb:6.0, ray:3.0, mie:.009, g:.9,  exp:.75},
];
// Sun transmittance through the atmosphere (Rayleigh + aerosol optical depth, Kasten-Young air mass)
export function sunColor(elevDeg,turb){
  const z=(90-elevDeg); const zr=z*Math.PI/180;
  const m=1/(Math.cos(zr)+0.50572*Math.pow(Math.max(96.07995-z,0.01),-1.6364));
  const lam=[0.68,0.55,0.44]; const out=[];
  for(const l of lam){ const tr=0.008735*Math.pow(l,-4.08); const ta=0.04*turb*Math.pow(l/0.55,-1.3)*0.55; out.push(Math.exp(-m*(tr+ta))); }
  return new THREE.Color(out[0],out[1],out[2]);
}
export function makeSky(renderer,scene,camera,P,R){
  const sky=new Sky(); sky.scale.setScalar(9000); scene.add(sky);
  const U=sky.material.uniforms;
  const sunDir=new THREE.Vector3();
  const pmrem=new THREE.PMREMGenerator(renderer);
  // environment scene: same sky + dark ground + a ring of city silhouettes (so glass reflects a city, not only sky)
  const envScene=new THREE.Scene();
  const sky2=new Sky(); sky2.scale.setScalar(9000); sky2.material=sky.material; envScene.add(sky2);
  const eg=new THREE.Mesh(new THREE.CircleGeometry(3000,32).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:0x2a2a2c,roughness:1}));
  eg.position.y=-1; envScene.add(eg);
  const ringMat=new THREE.MeshStandardMaterial({color:0x6c6a68,roughness:.85});
  let rr=7; const rnd=()=>{rr=(rr*16807)%2147483647;return rr/2147483647;};
  for(let k=0;k<90;k++){const a=k/90*Math.PI*2+rnd()*.05; const d=380+rnd()*500; const h=30+Math.pow(rnd(),2)*260; const w=30+rnd()*50;
    const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,w),ringMat); b.position.set(Math.cos(a)*d,h/2-1,Math.sin(a)*d); b.rotation.y=-a; envScene.add(b);}
  const envSun=new THREE.DirectionalLight(0xffffff,3); envScene.add(envSun);
  const envHemi=new THREE.HemisphereLight(0x8aa4c8,0x222222,0.6); envScene.add(envHemi);
  let envRT=null;
  // lights
  let csm=null, sun=null;
  if(P.csm){
    csm=new CSM({maxFar:P.shadowFar,cascades:P.cascades||3,mode:'practical',parent:scene,shadowMapSize:P.shadowSize,lightDirection:new THREE.Vector3(-1,-1,-1).normalize(),camera,lightIntensity:3,lightMargin:250,lightFar:3000});
    csm.fade=true;
    for(const l of csm.lights){l.shadow.bias=-0.00015; l.shadow.normalBias=0.04; l.shadow.camera.layers.enable(1);} // layer 1 = shadow-only proxies (far cars)
  } else {
    sun=new THREE.DirectionalLight(0xffffff,3); sun.castShadow=true; sun.shadow.mapSize.set(P.shadowSize,P.shadowSize);
    const c=sun.shadow.camera; c.left=-P.shadowBox;c.right=P.shadowBox;c.top=P.shadowBox;c.bottom=-P.shadowBox;c.near=1;c.far=1500;
    sun.shadow.bias=-0.0004; sun.shadow.normalBias=0.05; sun.shadow.camera.layers.enable(1); scene.add(sun,sun.target);
  }
  R.setupMat=m=>{ if(csm) csm.setupMaterial(m); return m; };
  R.csm=csm;
  const bounce=new THREE.HemisphereLight(0x000000,0x000000,1); scene.add(bounce);
  const fog=new THREE.FogExp2(0xb0c0d0,P.fog); scene.fog=fog;
  const state={sunDir,U,fog,sky,cur:0,sunCol:new THREE.Color(),sunI:3,exposure:1};
  // fog colour = rendered horizon sky radiance (looking across the sun direction), so haze matches the sky
  const hzRT=new THREE.WebGLRenderTarget(32,16,{type:THREE.FloatType}); const hzCam=new THREE.PerspectiveCamera(60,2,1,20000); const hzScene=new THREE.Scene(); const sky3=new Sky(); sky3.scale.setScalar(9000); sky3.material=sky.material; hzScene.add(sky3);
  const hzBuf=new Float32Array(32*16*4);
  function horizon(){ const c=new THREE.Color(0,0,0); let n=0;
    for(const a of [Math.PI/2,-Math.PI/2,Math.PI*0.75,-Math.PI*0.75]){ const d=new THREE.Vector3(sunDir.x,0,sunDir.z).normalize().applyAxisAngle(new THREE.Vector3(0,1,0),a);
      hzCam.position.set(0,0,0); hzCam.lookAt(d.x,0.06,d.z); renderer.setRenderTarget(hzRT); renderer.render(hzScene,hzCam); renderer.readRenderTargetPixels(hzRT,0,0,32,16,hzBuf);
      for(let y=6;y<9;y++)for(let x=0;x<32;x++){const i=(y*32+x)*4;c.r+=hzBuf[i];c.g+=hzBuf[i+1];c.b+=hzBuf[i+2];n++;} }
    renderer.setRenderTarget(null); c.multiplyScalar(1/n); state.horizon=c.clone(); return c.multiplyScalar(0.92); }
  function setTime(i){
    const T=TIMES[i%TIMES.length]; state.cur=i%TIMES.length;
    const phi=THREE.MathUtils.degToRad(90-T.elev), th=THREE.MathUtils.degToRad(T.az);
    sunDir.setFromSphericalCoords(1,phi,th);
    U.sunPosition.value.copy(sunDir); U.turbidity.value=T.turb; U.rayleigh.value=T.ray; U.mieCoefficient.value=T.mie; U.mieDirectionalG.value=T.g;
    const sc=sunColor(T.elev,T.turb); const lum=Math.max(sc.r,sc.g,sc.b);
    const I=19.0*Math.pow(Math.max(Math.sin(T.elev*Math.PI/180),0.0),0.25)*lum; // irradiance falls with transmittance; colour normalised
    state.sunCol.copy(sc).multiplyScalar(1/lum); state.sunI=I;
    if(csm){ csm.lightDirection.copy(sunDir).negate(); for(const l of csm.lights){l.color.copy(state.sunCol); l.intensity=I;} }
    else { sun.color.copy(state.sunCol); sun.intensity=I; }
    envSun.color.copy(state.sunCol); envSun.intensity=I; envSun.position.copy(sunDir).multiplyScalar(100);
    // fog / aerial perspective colour ~ horizon sky radiance
    fog.color.copy(horizon());
    state.exposure=T.exp;
    bounce.color.setRGB(0,0,0); bounce.groundColor.copy(state.sunCol).multiplyScalar(I*0.035).lerp(new THREE.Color(.5,.42,.35).multiplyScalar(I*.035),.5);
    scene.environmentIntensity=0.85;
    R.uniforms.uNight.value=THREE.MathUtils.smoothstep(14-T.elev,0,12)*2.2;
    R.uniforms.uInterior.value=2.2*Math.max(0.15,Math.sin(T.elev*Math.PI/180));
    R.uniforms.uSunCol.value.copy(state.sunCol).multiplyScalar(I);
    R.uniforms.uSunDir.value.copy(sunDir);
    if(envRT) envRT.dispose();
    envRT=pmrem.fromScene(envScene,0,1,4000); scene.environment=envRT.texture;
    return T;
  }
  function update(target){
    if(csm) csm.update();
    else { // fitted shadow box that follows the player, snapped to texels to avoid shimmer
      const ext=P.shadowBox*2/P.shadowSize; const d=sunDir;
      const t=target.clone(); t.x=Math.round(t.x/ext)*ext; t.z=Math.round(t.z/ext)*ext;
      sun.target.position.copy(t); sun.position.copy(t).addScaledVector(d,600); sun.target.updateMatrixWorld();
    }
  }
  return {state,setTime,update,csm};
}
