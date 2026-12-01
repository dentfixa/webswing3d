import * as THREE from 'three';
import { makeGrid, buildCity } from './city.js';
import { makeSky, TIMES } from './sky.js';
import { Hero } from './hero.js';
import { loadVehicleModels } from './vehmodels.js';
import { loadAssets } from './rig.js';
import { makeNPCs } from './npc.js';
import { makeGrab } from './grab.js';
import { makeWebFX } from './web.js';
import { makePost } from './post.js';
import { clamp, damp } from './util.js';
import { installFogChunks, bindFog, FOGU } from './fog.js';
import { makeWet } from './reflect.js';
installFogChunks();

const Q=new URLSearchParams(location.search);
const UA=navigator.userAgent;
const IOS=/iPhone|iPad|iPod/.test(UA)||(/Macintosh/.test(UA)&&navigator.maxTouchPoints>1);
const MOBILE=IOS||/Android|Mobile/.test(UA)||matchMedia('(pointer:coarse)').matches;
const LITE=Q.has('lite')?Q.get('lite')!=='0':(Q.has('full')?false:MOBILE);
const CAPTURE=Q.has('capture');
const TOUCH=MOBILE||Q.has('touch');
if(TOUCH) document.body.classList.add('touch');
if(CAPTURE) document.body.classList.add('capture');
// ---------- quality tier: lite (phones) / high / ultra (desktop with a capable GPU) ----------
function gpuName(){ try{ const c=document.createElement('canvas'); const g=c.getContext('webgl2'); if(!g) return ''; const e=g.getExtension('WEBGL_debug_renderer_info'); const n=e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER); g.getExtension('WEBGL_lose_context')?.loseContext(); return n||''; }catch(e){ return ''; } }
const GPU=LITE?'':gpuName();
const STRONG=/RTX|GTX 1(0[6-8]|6[56]|[6-9]\d)|GTX 9[78]|Radeon (RX|Pro)|Apple M[1-9]|Arc A|Quadro|TITAN/i.test(GPU)&&!/SwiftShader|llvmpipe|Software/i.test(GPU);
let stored=null; try{ stored=localStorage.getItem('ws_quality'); }catch(e){}
const QUAL= LITE?'lite' : (Q.get('q')||stored||(STRONG?'ultra':'high'));
const ULTRA=QUAL==='ultra';
const P= LITE? {lite:true,NA:12,NS:26,coreA:[4,7],coreS:[9,16],parks:['5,12'],old:{i0:3,i1:8,j0:7,j1:18},bigPark:{i0:4,i1:7,j0:2,j1:6},mid:[0,-40],down:[0,260],hq:false,csm:false,shadowSize:1024,shadowBox:85,fog:.0016,
   peds:14,pedPool:12,crowd:160,cars:64,parked:14,pedVariants:5,maxTrees:600,maxLamps:520,msaa:0,bloom:false,dpr:Math.min(devicePixelRatio,2),maxWallSplats:24,maxFrames:9000,drag:.0018,gravity:+(Q.get('g')||9.81),far:2400}
 : {lite:false,NA:22,NS:48,coreA:[8,13],coreS:[19,29],parks:['10,23'],old:{i0:6,i1:15,j0:13,j1:34},bigPark:{i0:9,i1:13,j0:4,j1:12},mid:[0,-120],down:[60,560],hq:true,csm:true,shadowSize:ULTRA?4096:2048,cascades:ULTRA?4:3,shadowFar:ULTRA?900:650,fog:.00052,
   peds:40,pedPool:30,crowd:ULTRA?720:520,cars:ULTRA?520:420,parked:ULTRA?72:56,pedVariants:10,maxTrees:2400,maxLamps:2600,msaa:4,bloom:true,dpr:Math.min(devicePixelRatio,2),maxWallSplats:60,maxFrames:80000,ao:true,drag:.0018,gravity:+(Q.get('g')||9.81),far:4800,
   ultra:ULTRA,wet:ULTRA,shafts:ULTRA,grain:ULTRA,smaa:ULTRA};
P.webSpeed=+(Q.get('webv')||220); // t31 web tip speed relative to the hand (hero velocity is added on top)
P.quality=QUAL; P.gpu=GPU;
if(Q.has('crowd')) P.crowd=+Q.get('crowd'); if(Q.has('cars')) P.cars=+Q.get('cars');
// rubber web rope tuning (all overridable from the URL: ?k=220&zeta=.12 ...)
const num=(k,d)=>Q.has(k)?+Q.get(k):d;
P.rope={K:num('k',175),zeta:num('zeta',.11),maxS:num('maxs',.42),pre:num('pre',.17),fling:num('fling',.9),maxBoost:num('boost',17),relUp:num('relup',2.5),vmax:num('vmax',50),rest:num('rest',.35),pump:num('pump',3.5),chain:num('chain',.28),
  shake:num('shake',1),assist:num('assist',38),lat:num('lat',.9),fovPunch:num('punch',1),camLag:num('camlag',1)};
if(Q.has('dpr')) P.dpr=+Q.get('dpr');
if(Q.get('csm')==='0'){P.csm=false;P.shadowBox=110;}
const lmsg=document.getElementById('lmsg');
// ---------- renderer ----------
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance',stencil:false,preserveDrawingBuffer:CAPTURE});
renderer.setPixelRatio(P.dpr); renderer.setSize(innerWidth,innerHeight);
renderer.toneMapping=THREE.NoToneMapping; renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();document.getElementById('lost').style.display='flex';setTimeout(()=>location.reload(),1500);});
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,.1,P.far);
const R={uniforms:{uNight:{value:0},uInterior:{value:.4},uSunCol:{value:new THREE.Color()},uSunDir:{value:new THREE.Vector3()}},setupMat:m=>m};
let sky,G,city,hero,npcs,web,post,grab=null,wet=null,ASSETS=null;
const tstart=performance.now();
async function init(){
  sky=makeSky(renderer,scene,camera,P,R);
  G=makeGrid(P); city=buildCity(scene,G,P,R);
  ASSETS=await loadAssets(P,m=>lmsg.textContent=m);
  ASSETS.veh=await loadVehicleModels(P,m=>lmsg.textContent=m);
  web=makeWebFX(scene,R,P);
  hero=new Hero(scene,R,P,city,ASSETS);
  npcs=makeNPCs(scene,R,P,city,G,web,ASSETS); hero.vehSrc=npcs;
  grab=makeGrab({npcs,city,hero,web,P}); npcs.setPhys(dt=>grab.step(dt)); hero.npcPick=(o,d,m)=>npcs.pick(o,d,m,0); hero.npcPoint=h=>grab.pointOf(h); // t40 web grab
  post=makePost(renderer,scene,camera,P);
  if(P.wet&&Q.get('wet')!=='0') wet=makeWet(renderer,scene,camera,P,city);
  window.APP.fogMats=bindFog(scene);
  setTime(+(Q.get('time')||(ULTRA?2:0)));
  resetHero();
  window.APP.ready=true; window.APP.OUT={buildMs:Math.round(performance.now()-tstart),...city.stats,...npcs.stats(),lite:LITE,quality:QUAL,gpu:GPU};
  document.getElementById('loading').remove();
  if(!CAPTURE) requestAnimationFrame(loop);
}
function resetHero(){ const ia=Math.floor((G.coreA[0]+G.coreA[1])/2), js=Math.floor((G.coreS[0]+G.coreS[1])/2);
  hero.pos.set(G.avX(ia)+G.AVR/2+2.5,.15+hero.H0,G.stZ(js)+18); hero.vel.set(0,0,0); hero.mode='ground'; cam.yaw=0; cam.pitch=-.08; hero.yaw=Math.PI; }
const HF=P.ultra?{d:+(Q.get('hfog')||.0034),b:.03,sun:.16}:P.lite?{d:.0009,b:.04,sun:.06}:{d:.0016,b:.035,sun:.1};
function setTime(i){ const T=sky.setTime(i);
  FOGU.uHFog.value.set(HF.d,HF.b,0); FOGU.uFogSunDir.value.copy(sky.state.sunDir); FOGU.uFogSunCol.value.copy(sky.state.sunCol).multiplyScalar(sky.state.sunI*HF.sun*clamp((25-T.elev)/18,.35,1)); post.fin.uniforms.uWarm.value=clamp((20-T.elev)/18,0,1); document.getElementById('bTime').textContent=`${T.name} T`; return T; }
// ---------- input ----------
const keys={}; const I={mx:0,my:0,jump:false,swing:false,sprint:false,zip:false,zipDir:null};
let shootReq=false, mouseSwing=false, zipReq=false, slamReq=0;
// t46: slam/throw has its own key (X) and is buffered for 0.5 s, so it is never eaten as a web shot while the grab web is still flying / binding.
// F = web shot only. Right-click / 웹 button = slam while something is held or the grab web is in flight, otherwise a web shot.
const grabBusy=()=>!!(grab&&(grab.active||(hero&&hero.webFly&&hero.webFly.grab)));
const webBtn=()=>{ if(grabBusy()) slamReq=performance.now(); else shootReq=true; };
const cam={yaw:0,pitch:-.08,mode:'chase',dist:5,lastLook:0,pos:new THREE.Vector3(),tgt:new THREE.Vector3(),tv:new THREE.Vector3(),fov:70,init:false,shake:0,punch:0,t:0};
addEventListener('keydown',e=>{ if(e.repeat&&e.code!=='KeyW')return; keys[e.code]=true;
  if(e.code==='Space'){I.jump=true;e.preventDefault();}
  if(e.code==='KeyF'&&!grabBusy()) shootReq=true;
  if(e.code==='KeyX') slamReq=performance.now();
  if(e.code==='KeyQ') zipReq=true;
  if(e.code==='KeyV') toggleCam();
  if(e.code==='KeyT') setTime(sky.state.cur+1);
  if(e.code==='KeyH') toggleHelp();
  if(e.code==='KeyR') resetHero();
  if(e.code==='KeyG') toggleQuality(); });
addEventListener('keyup',e=>{keys[e.code]=false;});
const cv=renderer.domElement;
cv.addEventListener('mousedown',e=>{ if(TOUCH)return; if(document.pointerLockElement!==cv){ cv.requestPointerLock?.(); }
  if(e.button===0) mouseSwing=true; if(e.button===2) webBtn(); });
addEventListener('mouseup',e=>{ if(e.button===0) mouseSwing=false; });
cv.addEventListener('contextmenu',e=>e.preventDefault());
// mouse-look rad/px, shared by chase + FPS. v4 (t26u): 2/3 of the old .0022 -> .0014667; ?look=<rad/px> overrides
const MOUSE_LOOK=Q.has('look')?+Q.get('look'):.0022*2/3;
addEventListener('mousemove',e=>{ if(document.pointerLockElement===cv){ cam.yaw-=e.movementX*MOUSE_LOOK; cam.pitch=clamp(cam.pitch-e.movementY*MOUSE_LOOK,-1.35,1.2); cam.lastLook=performance.now(); }});
// touch: joystick + look-drag + buttons
const joy=document.getElementById('joy'), knob=document.getElementById('knob'); let joyId=null, joyC=[0,0], lookId=null, lookP=[0,0];
const J={x:0,y:0};
joy.addEventListener('touchstart',e=>{const t=e.changedTouches[0];joyId=t.identifier;const r=joy.getBoundingClientRect();joyC=[r.left+r.width/2,r.top+r.height/2];moveJoy(t);e.preventDefault();},{passive:false});
function moveJoy(t){let dx=t.clientX-joyC[0],dy=t.clientY-joyC[1];const L=Math.hypot(dx,dy),M=56;if(L>M){dx*=M/L;dy*=M/L;}J.x=dx/M;J.y=-dy/M;knob.style.transform=`translate(${dx}px,${dy}px)`;}
addEventListener('touchmove',e=>{for(const t of e.changedTouches){ if(t.identifier===joyId) moveJoy(t); else if(t.identifier===lookId){ cam.yaw-=(t.clientX-lookP[0])*.0055; cam.pitch=clamp(cam.pitch-(t.clientY-lookP[1])*.0045,-1.3,1.15); lookP=[t.clientX,t.clientY]; cam.lastLook=performance.now(); } } },{passive:false});
addEventListener('touchend',e=>{for(const t of e.changedTouches){ if(t.identifier===joyId){joyId=null;J.x=J.y=0;knob.style.transform='';} if(t.identifier===lookId) lookId=null; }});
addEventListener('touchcancel',e=>{joyId=null;lookId=null;J.x=J.y=0;knob.style.transform='';});
cv.addEventListener('touchstart',e=>{ const t=e.changedTouches[0]; if(lookId===null){lookId=t.identifier;lookP=[t.clientX,t.clientY];} e.preventDefault(); },{passive:false});
let touchSwing=false;
const bSwing=document.getElementById('bSwing'), bShoot=document.getElementById('bShoot'), bJump=document.getElementById('bJump');
const hold=(el,on,off)=>{el.addEventListener('touchstart',e=>{e.preventDefault();e.stopPropagation();el.classList.add('on');on();},{passive:false});el.addEventListener('touchend',e=>{e.preventDefault();el.classList.remove('on');off&&off();},{passive:false});el.addEventListener('mousedown',e=>{e.stopPropagation();on();});el.addEventListener('mouseup',()=>off&&off());};
hold(bSwing,()=>touchSwing=true,()=>touchSwing=false); hold(bShoot,webBtn); hold(bJump,()=>I.jump=true); const bZip=document.getElementById('bZip'); if(bZip) hold(bZip,()=>zipReq=true);
document.getElementById('bCam').onclick=()=>toggleCam(); document.getElementById('bTime').onclick=()=>setTime(sky.state.cur+1); document.getElementById('bHelp').onclick=()=>toggleHelp();
const help=document.getElementById('help'); if(TOUCH) help.classList.add('mobile');
document.getElementById('bGo').onclick=e=>{e.stopPropagation();help.style.display='none'; if(!TOUCH) cv.requestPointerLock?.();};
function toggleQuality(){ if(LITE) return; const nq=QUAL==='ultra'?'high':'ultra'; try{localStorage.setItem('ws_quality',nq);}catch(e){} const u=new URL(location.href); u.searchParams.set('q',nq); location.href=u.toString(); }
const bQ=document.getElementById('bQ'); if(bQ){ if(LITE) bQ.style.display='none'; else { bQ.textContent=(ULTRA?'울트라':'고화질')+' G'; bQ.onclick=()=>toggleQuality(); } }
function toggleHelp(){help.style.display=help.style.display==='none'?'block':'none';}
const camQ=[];
function toggleCam(){ cam.mode=cam.mode==='chase'?'fp':'chase'; hero.setFP(cam.mode==='fp'); toast(cam.mode==='fp'?'1인칭 시점':'3인칭 추적 시점'); }
let toastT=0; const toastEl=document.getElementById('toast');
function toast(s){toastEl.textContent=s;toastEl.style.opacity=1;toastT=1.8;}
// ---------- shooting ----------
const RNAME={legs:'다리',torso:'몸통',chest:'가슴',back:'등',arm:'팔',head:'머리',arms:'팔',front:'앞부분',rear:'뒷부분',side:'옆면',extra:'추가'};
const VNAME={sedan:'승용차',taxi:'택시',suv:'SUV',van:'배달 밴',truck:'박스 트럭',bus:'버스',police:'경찰차'};
const PRE={head:'고개가 젖혀지고 얼굴을 감싸쥠',chest:'맞은 방향으로 날아가 바닥/벽에 붙음',arm:'팔이 몸에 묶여 빙글 돎',trip:'다리가 묶여 앞으로 넘어짐',hop:'두 다리가 묶여 콩콩 뛰다 쓰러짐',back:'앞으로 떠밀려 엎어짐'};
const VRE={front:'급정거 · 앞쏠림',rear:'꼬리 미끄러짐(피시테일)',side:'옆으로 밀려 정지'};
function doShoot(){
  const o=camera.position.clone(), d=new THREE.Vector3(); camera.getWorldDirection(d);
  if(cam.mode==='chase'){ // start the ray at the hero's depth so things between camera and hero are ignored
    o.addScaledVector(d,Math.max(0,hero.pos.clone().sub(o).dot(d)-.5)); }
  const h=npcs.pick(o,d,95,TOUCH?.2:.09);
  const wall=city.raycast(o,d,95);
  const hand=hero.hand.clone();
  if(h && (!wall||wall.t>h.t-.5)){
    hero.shootAt(h.point.clone().sub(hero.shoulderWorld(1)));
    web.shoot(hand,h.point,()=>{ const r=npcs.hit(h,d); lastHit=r; if(r.region==='none') return;
      if(r.type==='ped') toast(r.region==='extra'?'웹 추가!':`보행자 ${RNAME[r.region]} 명중 → ${PRE[r.state]}`);
      else toast(r.region==='extra'?`${VNAME[r.veh]} 웹 추가`: r.stopped?`${VNAME[r.veh]} ${RNAME[r.region]} 명중 → ${VRE[r.region]}`:`${VNAME[r.veh]} 웹 ${r.hits}/${r.need} — 더 쏘세요`); });
    return h;
  } else if(wall){ hero.shootAt(wall.point.clone().sub(hero.shoulderWorld(1))); web.shoot(hand,wall.point,()=>web.splat(scene,wall.point,wall.normal,.7)); }
  else { const p=o.clone().addScaledVector(d,60); hero.shootAt(d); web.shoot(hand,p,null); }
  return null;
}
let lastHit=null;
// ---------- camera ----------
const tmpV=new THREE.Vector3();
function updateCamera(dt){
  const fwd=new THREE.Vector3(-Math.sin(cam.yaw)*Math.cos(cam.pitch),Math.sin(cam.pitch),-Math.cos(cam.yaw)*Math.cos(cam.pitch));
  const sp=hero.speed;
  // auto-follow travel direction when swinging fast and the player isn't steering the view
  if(cam.mode==='chase' && hero.mode!=='ground' && performance.now()-cam.lastLook>1200 && Math.hypot(hero.vel.x,hero.vel.z)>6){
    const ty=Math.atan2(-hero.vel.x,-hero.vel.z); let dd=ty-cam.yaw; while(dd>Math.PI)dd-=2*Math.PI; while(dd<-Math.PI)dd+=2*Math.PI; cam.yaw+=dd*damp(1.3,dt); }
  // camera dynamics: shake at peak cord tension / snaps, FOV punch on attach & slingshot release
  const RP=P.rope; cam.t+=dt;
  cam.shake=Math.max(cam.shake*Math.exp(-5*dt), hero.mode==='swing'? clamp((hero.stretch-.1)/.18,0,1)*.7 : 0);
  cam.punch*=Math.exp(-3.2*dt);
  const fovT=68+clamp((sp-8)/32,0,1)*20+(hero.mode==='swing'?clamp(hero.stretch*28,0,7):0)*RP.fovPunch+cam.punch*RP.fovPunch;
  cam.fov+=(fovT-cam.fov)*damp(6,dt); camera.fov=clamp(cam.fov,50,108);
  { const nr=cam.mode==='fp'?.1:.25; if(camera.near!==nr){ camera.near=nr; camera.updateProjectionMatrix(); } } // t50: better depth precision in chase view (GTAO/shadows on high roofs)
  if(cam.mode==='fp'){
    hero.fpYaw=Math.atan2(fwd.x,fwd.z);
    const hp=hero.headPos.clone().add(new THREE.Vector3(0,.06,0)); if(hero.mode==='swing'||hero.mode==='air') hp.copy(hero.pos).add(new THREE.Vector3(0,.68,0));
    hp.addScaledVector(new THREE.Vector3(fwd.x,0,fwd.z).normalize(),.16);
    camera.position.copy(hp); camera.lookAt(hp.clone().add(fwd));
    if(hero.mode==='swing'){ const lat=new THREE.Vector3().crossVectors(fwd,new THREE.Vector3(0,1,0)).dot(hero.vel); camera.rotateZ(clamp(-lat*.01,-.25,.25)); }
  } else {
    const swing=hero.mode==='swing'||hero.mode==='air';
    const dist=((swing?4.2:3.9)+clamp(sp/40,0,1)*1.2)*(camera.aspect<1?1.55:1);
    const tgt=hero.pos.clone().add(new THREE.Vector3(0,swing?.4:.55,0));
    if(!cam.init){cam.tgt.copy(tgt);cam.tv.set(0,0,0);cam.init=true;}
    if(swing){ // under-damped spring follow: the camera lags the bounces and overshoots slightly
      const w=9.5/RP.camLag, z=.5; const ff=tgt.clone().addScaledVector(hero.vel,2*z/w*.85); // feed-forward cancels steady lag, keeps the bounce lag
      const ax=tmpV.subVectors(ff,cam.tgt).multiplyScalar(w*w).addScaledVector(cam.tv,-2*z*w);
      cam.tv.addScaledVector(ax,dt); cam.tgt.addScaledVector(cam.tv,dt);
      if(cam.tgt.distanceTo(tgt)>6) cam.tgt.lerp(tgt,.5);
    } else { cam.tgt.lerp(tgt,damp(14,dt)); cam.tv.copy(hero.vel); }
    const right=new THREE.Vector3(Math.cos(cam.yaw),0,-Math.sin(cam.yaw));
    const want=cam.tgt.clone().addScaledVector(fwd,-dist).addScaledVector(right,swing?0:.55).add(new THREE.Vector3(0,.35,0));
    // keep the camera out of buildings
    const dir=want.clone().sub(cam.tgt); const L=dir.length(); dir.normalize(); const h=city.raycast(cam.tgt,dir,L+.3);
    if(h) want.copy(cam.tgt).addScaledVector(dir,Math.max(.6,h.t-.35));
    { // t50: keep 0.5 m clearance from any collider (rooftop bulkheads, water towers, parapets) so the view never sits flush against a dark surface
      const L2=city.query(want.x-.5,want.z-.5,want.x+.5,want.z+.5,camQ); for(const k of L2){ const b=city.boxes[k], c=.5;
        if(want.x>b[0]-c&&want.x<b[3]+c&&want.y>b[1]-c&&want.y<b[4]+c&&want.z>b[2]-c&&want.z<b[5]+c){ const pen=[want.x-(b[0]-c),(b[3]+c)-want.x,want.z-(b[2]-c),(b[5]+c)-want.z,(b[4]+c)-want.y]; let mi=0; for(let i=1;i<5;i++) if(pen[i]<pen[mi]) mi=i;
          if(mi===0) want.x-=pen[0]; else if(mi===1) want.x+=pen[1]; else if(mi===2) want.z-=pen[2]; else if(mi===3) want.z+=pen[3]; else want.y+=pen[4]; } } }
    if(want.y<.5) want.y=.5;
    camera.position.copy(want);
    camera.lookAt(cam.tgt.clone().addScaledVector(fwd,8).addScaledVector(right,swing?0:.55));
    if(swing){ const lat=right.dot(hero.vel); camera.rotateZ(clamp(-lat*.006,-.12,.12)); }
  }
  if(cam.shake>.002){ const k=cam.shake*RP.shake, t=cam.t*31; // smooth pseudo-random shake (sum of sines)
    camera.rotateX((Math.sin(t*1.1)+Math.sin(t*2.3+1.7)*.5)*.011*k); camera.rotateY((Math.sin(t*1.3+.4)+Math.sin(t*2.9)*.5)*.011*k); camera.rotateZ(Math.sin(t*.9+2.1)*.016*k);
    if(cam.mode!=='fp') camera.translateY(Math.sin(t*1.7)*.05*k); }
  camera.updateProjectionMatrix();
}
// ---------- loop ----------
let last=performance.now(), simTime=0;
let crossK=0, crossOn=null;
function frame(dt,render=true){
  dt=Math.min(dt,1/20); simTime+=dt;
  I.mx=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+J.x;
  I.my=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)+J.y;
  I.sprint=!!(keys.ShiftLeft||keys.ShiftRight)||Math.hypot(J.x,J.y)>.92;
  I.swing=!!keys.KeyE||mouseSwing||touchSwing||!!window.APP.forceSwing;
  I.grip2=!!keys.KeyC||(mouseSwing&&!!keys.KeyE); // hold C (or E on top of the mouse swing) = both hands on the rope
  if(cam.mode==='fp') hero.fpYaw=Math.atan2(-Math.sin(cam.yaw),-Math.cos(cam.yaw));
  I.zip=zipReq||!!window.APP.forceZip; zipReq=false; window.APP.forceZip=false; if(I.zip){ I.zipDir=camera.getWorldDirection(new THREE.Vector3()); if(I.zipDir.y<.05) I.zipDir.y=Math.max(I.zipDir.y,.12); I.zipDir.normalize(); }
  camera.updateMatrixWorld(); hero.aimO=camera.getWorldPosition(hero.aimO||new THREE.Vector3()); hero.aimD=camera.getWorldDirection(hero.aimD||new THREE.Vector3()); // t37 crosshair ray (screen centre) of the frame on screen
  hero.update(dt,I,cam.yaw); I.jump=false; I.zip=false;
  for(const ev of hero.events.splice(0)){ if(ev==='noanchor') toast('근처에 웹을 붙일 건물이 없어요');
    else if(ev==='grabland'){ if(!grab.bind(hero.grabReq)) toast('놓쳤어요'); }
    else if(ev==='grabmiss'){ if(hero.missPt) web.shoot(hero.hand,hero.missPt,null); toast('웹이 빗나갔어요'); }
    else if(ev==='webmiss'){ if(hero.missPt) web.shoot(hero.hand,hero.missPt,null); toast('크로스헤어를 건물·사람·차에 맞춰 웹을 쏘세요'); }
    else if(ev==='attach'){ cam.shake=Math.max(cam.shake,.55); cam.punch+=4; }
    else if(ev==='bounce'){ cam.shake=Math.max(cam.shake,.4+hero.stretch*2); cam.punch+=hero.stretch*14; }
    else if(ev==='snap'){ cam.shake=Math.max(cam.shake,1); }
    else if(ev==='release'){ cam.punch+=4+hero.relBoost*.7; cam.shake=Math.max(cam.shake,.35); }
    else if(ev==='wallhit'||ev==='heavyland'){ cam.shake=Math.max(cam.shake,.9); cam.punch+=3; }
    else if(ev==='launch'||ev==='vault'){ cam.punch+=6; cam.shake=Math.max(cam.shake,.4); }
    else if(ev==='zip'){ cam.punch+=5; }
    else if(ev==='carland'){ cam.shake=Math.max(cam.shake,.3); } }
  if(hero.webFly&&hero.mode!=='swing'){ const W=hero.webFly; if(!web.ropeState.on) web.ropeAttach(hero.hand,W.tip,1); web.ropeState.shoot=1; web.ropeState.len=Math.max(1,hero.hand.distanceTo(W.tip)); web.ropeState.anchor.copy(W.tip); }
  else if(hero.mode==='swing'||hero.mode==='zip'){ if(!web.ropeState.on) web.ropeAttach(hero.hand,hero.anchor,hero.L-.6); web.ropeState.len=Math.max(3,hero.L-.6); web.ropeState.anchor.copy(hero.anchor); }
  else if(web.ropeState.on&&!(grab&&grab.active)) web.ropeRelease();
  grab.input.held=I.swing; grab.input.aimD.copy(hero.aimD); hero.grabPose=grab.pose();
  npcs.update(dt,hero.pos,camera.position);
  for(const e of grab.ev){ if(e.e==='bind'){ cam.shake=Math.max(cam.shake,.35); toast(e.kind==='veh'?`${VNAME[e.type]||'차'} 묶음 (${(e.m/1000).toFixed(1)} t) — 마우스로 휘두르기 · 우클릭/X 패대기·던지기 · 떼면 던지기`:'사람 묶음 — 마우스로 휘두르기 · 우클릭/X 패대기·던지기 · 떼면 던지기'); }
    else if(e.e==='impact'){ cam.shake=Math.max(cam.shake,Math.min(1,e.v/(e.kind==='veh'?14:20))); if(e.kind==='veh') cam.punch+=Math.min(4,e.v*.3); }
    else if(e.e==='release'&&e.why==='snap') toast('너무 무거워서 웹이 끊어졌어요');
    else if(e.e==='release'&&e.why==='throw'){ cam.shake=Math.max(cam.shake,.5); cam.punch+=3; } }
  if(grab.active){ const B=grab.bindPoint(); if(!web.ropeState.on) web.ropeAttach(hero.hand,B,1); web.ropeState.shoot=1; web.ropeState.anchor.copy(B); web.ropeState.len=Math.max(1,hero.hand.distanceTo(B)*.985); }
  if(!window.APP.freeCam) updateCamera(dt);
  if(slamReq){ if(grab&&grab.active){ grab.slam(); slamReq=0; } else if(performance.now()-slamReq>500) slamReq=0; }
  if(shootReq){ shootReq=false; if(!grabBusy()) doShoot(); }
  web.update(dt,hero.hand,camera.position);
  sky.update(hero.pos);
  if(toastT>0){toastT-=dt; if(toastT<=0) toastEl.style.opacity=0;}
  if((crossK=(crossK+1)%3)===0){ const ch=hero.crossHit(); const ok=ch?(ch.grab?2:1):0; if(ok!==crossOn){ crossOn=ok; const ce=document.getElementById('cross'); ce.classList.toggle('lock',ok>0); ce.classList.toggle('grab',ok===2); } } // t37: red = the crosshair is on a building the web can reach (180 m)
  const kmh=Math.round(hero.speed*3.6); document.getElementById('speed').textContent=`${kmh} km/h`;
  document.getElementById('smode').innerHTML=`${grab&&grab.active?'<b>웹 잡기</b> <small>(마우스 휘두르기 · 우클릭/X 패대기·던지기 · 떼면 던지기)</small>':hero.mode==='swing'?'<b>웹스윙</b>':hero.mode==='zip'?'<b>웹집</b>':hero.mode==='climb'?'<b>벽 오르기</b> <small>(WASD 이동 · Space 떨어지기)</small>':hero.mode==='air'?'공중':hero.onCar?'<b>차 위</b>':'지상'} · ${cam.mode==='fp'?'1인칭':'3인칭'} · ${LITE?'라이트(모바일)':ULTRA?'울트라':'고화질'}`;
  const f=post.fin.uniforms; f.uExposure.value=sky.state.exposure*(Q.has('exp')?+Q.get('exp'):1); f.uTime.value=simTime; f.uSpeed.value=clamp((hero.speed-16)/26,0,1)*(cam.mode==='fp'?1:.8);
  if(render){ if(wet) wet.render(); post.updateShafts(camera,sky.state.sunDir,sky.state.sunCol); post.composer.render(dt); }
}
function loop(t){ const dt=(t-last)/1000; last=t; frame(dt); requestAnimationFrame(loop); }
addEventListener('resize',()=>{ renderer.setSize(innerWidth,innerHeight); camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); const s=renderer.getDrawingBufferSize(new THREE.Vector2()); if(post) post.setSize(innerWidth,innerHeight); if(wet) wet.setSize(innerWidth,innerHeight); if(post) post.composer.setPixelRatio(P.dpr); if(sky.csm) sky.csm.updateFrustums(); });
// ---------- test hooks ----------
window.APP={THREE,scene,renderer,camera,cam,P,LITE,ready:false,
  get hero(){return hero}, get npcs(){return npcs}, get grabber(){return grab}, get city(){return city}, get G(){return G}, get web(){return web}, get sky(){return sky},
  step(dt=1/60,n=1,render=true){for(let i=0;i<n;i++)frame(dt,render||i===n-1);}, sim(dt=1/60,n=1){for(let i=0;i<n;i++)frame(dt,false);}, grab(){return renderer.domElement.toDataURL('image/jpeg',.92);},
  setTime, toggleCam, doShoot, get wet(){return wet}, get post(){return post}, FOGU, input:I, keys, resetHero, get lastHit(){return lastHit}};
init().catch(e=>{console.error(e); lmsg.textContent='오류: '+e.message;});
