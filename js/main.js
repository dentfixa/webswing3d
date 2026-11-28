import * as THREE from 'three';
import { makeGrid, buildCity } from './city.js';
import { makeSky, TIMES } from './sky.js';
import { Hero } from './hero.js';
import { makeNPCs } from './npc.js';
import { makeWebFX } from './web.js';
import { makePost } from './post.js';
import { clamp, damp } from './util.js';

const Q=new URLSearchParams(location.search);
const UA=navigator.userAgent;
const IOS=/iPhone|iPad|iPod/.test(UA)||(/Macintosh/.test(UA)&&navigator.maxTouchPoints>1);
const MOBILE=IOS||/Android|Mobile/.test(UA)||matchMedia('(pointer:coarse)').matches;
const LITE=Q.has('lite')?Q.get('lite')!=='0':(Q.has('full')?false:MOBILE);
const CAPTURE=Q.has('capture');
const TOUCH=MOBILE||Q.has('touch');
if(TOUCH) document.body.classList.add('touch');
if(CAPTURE) document.body.classList.add('capture');
const P= LITE? {lite:true,NA:6,NS:12,coreA:[1,4],coreS:[2,9],parks:['2,5'],mid:[0,-40],down:[0,260],hq:false,csm:false,shadowSize:1024,shadowBox:85,fog:.0016,
   peds:26,cars:18,parked:6,pedVariants:5,maxTrees:420,maxLamps:260,msaa:0,bloom:false,dpr:Math.min(devicePixelRatio,2),maxWallSplats:24,maxFrames:9000,drag:.0018,gravity:+(Q.get('g')||15.7),far:1400}
 : {lite:false,NA:10,NS:22,coreA:[2,7],coreS:[6,16],parks:['4,10'],mid:[0,-120],down:[60,560],hq:true,csm:true,shadowSize:2048,shadowFar:650,fog:.00052,
   peds:70,cars:46,parked:20,pedVariants:10,maxTrees:2400,maxLamps:1400,msaa:4,bloom:true,dpr:Math.min(devicePixelRatio,2),maxWallSplats:60,maxFrames:80000,ao:true,drag:.0018,gravity:+(Q.get('g')||15.7),far:3200};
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
let sky,G,city,hero,npcs,web,post;
const tstart=performance.now();
async function init(){
  sky=makeSky(renderer,scene,camera,P,R);
  G=makeGrid(P); city=buildCity(scene,G,P,R);
  web=makeWebFX(scene,R,P);
  hero=new Hero(scene,R,P,city);
  npcs=makeNPCs(scene,R,P,city,G,web);
  post=makePost(renderer,scene,camera,P);
  setTime(+(Q.get('time')||0));
  resetHero();
  window.APP.ready=true; window.APP.OUT={buildMs:Math.round(performance.now()-tstart),...city.stats,...npcs.stats(),lite:LITE};
  document.getElementById('loading').remove();
  if(!CAPTURE) requestAnimationFrame(loop);
}
function resetHero(){ const ia=Math.floor((G.coreA[0]+G.coreA[1])/2), js=Math.floor((G.coreS[0]+G.coreS[1])/2);
  hero.pos.set(G.avX(ia)+G.AVR/2+2.5,.15+hero.H0,G.stZ(js)+18); hero.vel.set(0,0,0); hero.mode='ground'; cam.yaw=0; cam.pitch=-.08; hero.yaw=Math.PI; }
function setTime(i){ const T=sky.setTime(i); post.fin.uniforms.uWarm.value=clamp((20-T.elev)/18,0,1); document.getElementById('bTime').textContent=`${T.name} T`; return T; }
// ---------- input ----------
const keys={}; const I={mx:0,my:0,jump:false,swing:false,sprint:false};
let shootReq=false, mouseSwing=false;
const cam={yaw:0,pitch:-.08,mode:'chase',dist:5,lastLook:0,pos:new THREE.Vector3(),tgt:new THREE.Vector3(),fov:70,init:false};
addEventListener('keydown',e=>{ if(e.repeat&&e.code!=='KeyW')return; keys[e.code]=true;
  if(e.code==='Space'){I.jump=true;e.preventDefault();}
  if(e.code==='KeyF') shootReq=true;
  if(e.code==='KeyV') toggleCam();
  if(e.code==='KeyT') setTime(sky.state.cur+1);
  if(e.code==='KeyH') toggleHelp();
  if(e.code==='KeyR') resetHero(); });
addEventListener('keyup',e=>{keys[e.code]=false;});
const cv=renderer.domElement;
cv.addEventListener('mousedown',e=>{ if(TOUCH)return; if(document.pointerLockElement!==cv){ cv.requestPointerLock?.(); }
  if(e.button===0) mouseSwing=true; if(e.button===2) shootReq=true; });
addEventListener('mouseup',e=>{ if(e.button===0) mouseSwing=false; });
cv.addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('mousemove',e=>{ if(document.pointerLockElement===cv){ cam.yaw-=e.movementX*.0022; cam.pitch=clamp(cam.pitch-e.movementY*.0022,-1.35,1.2); cam.lastLook=performance.now(); }});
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
hold(bSwing,()=>touchSwing=true,()=>touchSwing=false); hold(bShoot,()=>shootReq=true); hold(bJump,()=>I.jump=true);
document.getElementById('bCam').onclick=()=>toggleCam(); document.getElementById('bTime').onclick=()=>setTime(sky.state.cur+1); document.getElementById('bHelp').onclick=()=>toggleHelp();
const help=document.getElementById('help'); if(TOUCH) help.classList.add('mobile');
document.getElementById('bGo').onclick=e=>{e.stopPropagation();help.style.display='none'; if(!TOUCH) cv.requestPointerLock?.();};
function toggleHelp(){help.style.display=help.style.display==='none'?'block':'none';}
function toggleCam(){ cam.mode=cam.mode==='chase'?'fp':'chase'; hero.setFP(cam.mode==='fp'); toast(cam.mode==='fp'?'1인칭 시점':'3인칭 추적 시점'); }
let toastT=0; const toastEl=document.getElementById('toast');
function toast(s){toastEl.textContent=s;toastEl.style.opacity=1;toastT=1.8;}
// ---------- shooting ----------
const RNAME={legs:'다리',torso:'몸통',head:'머리',arms:'팔',front:'앞부분',rear:'뒷부분',side:'옆면',extra:'추가'};
const VNAME={sedan:'승용차',taxi:'택시',suv:'SUV',van:'밴',truck:'트럭',bus:'버스'};
const PRE={trip:'앞으로 넘어짐',knock:'뒤로 날아가 붙음',pinned:'팔이 묶여 버둥거림'};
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
    web.shoot(hand,h.point,()=>{ const r=npcs.hit(h,d); lastHit=r;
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
  const fovT=68+clamp((sp-8)/32,0,1)*20; cam.fov+=(fovT-cam.fov)*damp(4,dt); camera.fov=cam.fov;
  if(cam.mode==='fp'){
    hero.fpYaw=Math.atan2(fwd.x,fwd.z);
    const hp=hero.headPos.clone().add(new THREE.Vector3(0,.06,0)); if(hero.mode==='swing'||hero.mode==='air') hp.copy(hero.pos).add(new THREE.Vector3(0,.68,0));
    hp.addScaledVector(new THREE.Vector3(fwd.x,0,fwd.z).normalize(),.16);
    camera.position.copy(hp); camera.lookAt(hp.clone().add(fwd));
    if(hero.mode==='swing'){ const lat=new THREE.Vector3().crossVectors(fwd,new THREE.Vector3(0,1,0)).dot(hero.vel); camera.rotateZ(clamp(-lat*.01,-.25,.25)); }
  } else {
    const swing=hero.mode==='swing'||hero.mode==='air';
    const dist=((swing?4.6:3.9)+clamp(sp/40,0,1)*1.6)*(camera.aspect<1?1.55:1);
    const tgt=hero.pos.clone().add(new THREE.Vector3(0,swing?.4:.55,0));
    if(!cam.init){cam.tgt.copy(tgt);cam.init=true;}
    cam.tgt.lerp(tgt,damp(swing?16:14,dt));
    const right=new THREE.Vector3(Math.cos(cam.yaw),0,-Math.sin(cam.yaw));
    const want=cam.tgt.clone().addScaledVector(fwd,-dist).addScaledVector(right,swing?0:.55).add(new THREE.Vector3(0,.35,0));
    // keep the camera out of buildings
    const dir=want.clone().sub(cam.tgt); const L=dir.length(); dir.normalize(); const h=city.raycast(cam.tgt,dir,L+.3);
    if(h) want.copy(cam.tgt).addScaledVector(dir,Math.max(.6,h.t-.35));
    if(want.y<.5) want.y=.5;
    camera.position.copy(want);
    camera.lookAt(cam.tgt.clone().addScaledVector(fwd,8).addScaledVector(right,swing?0:.55));
  }
  camera.updateProjectionMatrix();
}
// ---------- loop ----------
let last=performance.now(), simTime=0;
function frame(dt,render=true){
  dt=Math.min(dt,1/20); simTime+=dt;
  I.mx=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+J.x;
  I.my=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)+J.y;
  I.sprint=!!(keys.ShiftLeft||keys.ShiftRight)||Math.hypot(J.x,J.y)>.92;
  I.swing=!!keys.KeyE||mouseSwing||touchSwing||!!window.APP.forceSwing;
  if(cam.mode==='fp') hero.fpYaw=Math.atan2(-Math.sin(cam.yaw),-Math.cos(cam.yaw));
  hero.update(dt,I,cam.yaw); I.jump=false;
  for(const ev of hero.events.splice(0)){ if(ev==='noanchor') toast('근처에 웹을 붙일 건물이 없어요'); }
  if(hero.mode==='swing'){ if(!web.ropeState.on) web.ropeAttach(hero.hand,hero.anchor,hero.L-.8); web.ropeState.len=hero.L-.8; web.ropeState.anchor.copy(hero.anchor); }
  else if(web.ropeState.on) web.ropeRelease();
  npcs.update(dt);
  if(!window.APP.freeCam) updateCamera(dt);
  if(shootReq){ shootReq=false; doShoot(); }
  web.update(dt,hero.hand,camera.position);
  sky.update(hero.pos);
  if(toastT>0){toastT-=dt; if(toastT<=0) toastEl.style.opacity=0;}
  document.getElementById('cross').classList.toggle('lock',cam.mode==='fp'||true);
  const kmh=Math.round(hero.speed*3.6); document.getElementById('speed').textContent=`${kmh} km/h`;
  document.getElementById('smode').innerHTML=`${hero.mode==='swing'?'<b>웹스윙</b>':hero.mode==='air'?'공중':'지상'} · ${cam.mode==='fp'?'1인칭':'3인칭'} · ${LITE?'라이트(모바일)':'고화질'}`;
  const f=post.fin.uniforms; f.uExposure.value=sky.state.exposure*(Q.has('exp')?+Q.get('exp'):1); f.uTime.value=simTime; f.uSpeed.value=clamp((hero.speed-16)/26,0,1)*(cam.mode==='fp'?1:.8);
  if(render) post.composer.render(dt);
}
function loop(t){ const dt=(t-last)/1000; last=t; frame(dt); requestAnimationFrame(loop); }
addEventListener('resize',()=>{ renderer.setSize(innerWidth,innerHeight); camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); const s=renderer.getDrawingBufferSize(new THREE.Vector2()); post.setSize(innerWidth,innerHeight); post.composer.setPixelRatio(P.dpr); if(sky.csm) sky.csm.updateFrustums(); });
// ---------- test hooks ----------
window.APP={THREE,scene,renderer,camera,cam,P,LITE,ready:false,
  get hero(){return hero}, get npcs(){return npcs}, get city(){return city}, get G(){return G}, get web(){return web}, get sky(){return sky},
  step(dt=1/60,n=1,render=true){for(let i=0;i<n;i++)frame(dt,render||i===n-1);}, grab(){return renderer.domElement.toDataURL('image/jpeg',.92);},
  setTime, toggleCam, doShoot, input:I, keys, resetHero, get lastHit(){return lastHit}};
init().catch(e=>{console.error(e); lmsg.textContent='오류: '+e.message;});
