// Pedestrians (skinned, procedural) and traffic (procedural vehicles) with web-hit reactions.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, clamp, damp, addPatch } from './util.js';
import { makePeds } from './peds.js';
import { VTYPES, buildVehicleGeo, buildWheelGeo } from './vehgeo.js';

const C=h=>new THREE.Color(h);
const SKIN=['#f1c7a5','#e0ac85','#c68863','#a66a45','#7a4a2f','#5a3624','#f5d2b8'];
const TOP=['#b4232c','#1f4e9c','#f2b705','#2e8b57','#efefea','#222326','#7b3fa0','#ff7a1a','#14a3a3','#d94f8a','#556b2f','#8b5a2b','#4a6fa5'];
const BOT=['#1d2a44','#2b2b2b','#4b4f57','#6b5b45','#18324f','#c8b89a','#3b2f2a','#2f4f3f'];
const SHOE=['#111','#eee','#5a3a22','#b0201c','#223'];
const HAIR=['#1a1410','#3b2416','#6b4a2a','#c9a464','#2a2a2a','#8b2a1a','#d8d0c0'];

export function makeNPCs(scene,R,P,city,G,web,A){
  const rand=rng(4242);
  const blocks=city.blocks.filter(b=>b.i>=G.coreA[0]&&b.i<G.coreA[1]&&b.j>=G.coreS[0]&&b.j<G.coreS[1]&&!b.park);
  function pedPos(p,s){ const r=p.rect,w=r[2]-r[0],h=r[3]-r[1]; s=((s%p.per)+p.per)%p.per;
    if(s<w) return [r[0]+s,r[1],0]; s-=w; if(s<h) return [r[2],r[1]+s,1]; s-=h; if(s<w) return [r[2]-s,r[3],2]; s-=w; return [r[0],r[3]-s,3]; }
  // ---------- pedestrians: skinned pool + GPU crowd (peds.js) ----------
  const PD=makePeds(scene,R,P,city,web,A,blocks,pedPos,lerpAng);
  const {peds,crowd,promote,updatePeds,updateCrowd}=PD;
  // ---------- vehicles ----------
  const paintMat=new THREE.MeshPhysicalMaterial({vertexColors:true,metalness:.45,roughness:.32,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.2}); R.setupMat(paintMat);
  const glassMat=new THREE.MeshPhysicalMaterial({color:0x0b0f14,metalness:.2,roughness:.04,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.4}); R.setupMat(glassMat);
  const darkMat=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.35,roughness:.55}); R.setupMat(darkMat);
  const lightMat=new THREE.MeshBasicMaterial({vertexColors:true,fog:true,color:new THREE.Color(4,4,4)});
  const TYPES=VTYPES;
  const geoCache={};
  function colorize(g,c){const n=g.attributes.position.count;const a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b;}g.setAttribute('color',new THREE.BufferAttribute(a,3));return g;}
  function ext(pts,width,bevel=.04){ const sh=new THREE.Shape(pts.map(p=>new THREE.Vector2(p[0],p[1])));
    const g=new THREE.ExtrudeGeometry(sh,{depth:width-bevel*2,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,curveSegments:6});
    g.rotateY(-Math.PI/2); g.translate(width/2-bevel,0,0); return (g.index?g.toNonIndexed():g); }
  function arch(pts,cz,r,y0){ for(let k=0;k<=8;k++){const a=Math.PI*(k/8); pts.push([cz+Math.cos(a)*r,y0+Math.sin(a)*r]);} }
  function vgeo(type){ if(geoCache[type]) return geoCache[type]; const g=buildVehicleGeo(type); TYPES[type].top=g.top; TYPES[type].wheelDef=g.wheels; geoCache[type]=g; return g; }
  for(const t in TYPES) vgeo(t);
  const chromeMat=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:1,roughness:.12,clearcoat:.5,envMapIntensity:1.5}); R.setupMat(chromeMat);
  const tyreMat=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.5,roughness:.5}); R.setupMat(tyreMat);
  addPatch(tyreMat,sh=>{ sh.fragmentShader=sh.fragmentShader.replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n float isRim=step(.2,vColor.r); metalnessFactor=isRim*.92;')
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(.88,.28,step(.2,vColor.r));'); },'tyre');
  const lightU={value:0};
  addPatch(lightMat,sh=>{ sh.uniforms.uFlash=lightU; sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uFlash;')
    .replace('#include <color_fragment>','#include <color_fragment>\n{ float fa=step(.0,sin(uFlash*14.))*step(.3,sin(uFlash*3.1+.6)); if(vColor.b>5.) diffuseColor.rgb*=fa*1.4+.05; else if(vColor.r>5.) diffuseColor.rgb*=(1.-fa)*1.4+.05; }'); },'flash');
  const wheelGeo=buildWheelGeo(); const WCAP=(P.cars+P.parked+16)*6;
  const wheelIM=new THREE.InstancedMesh(wheelGeo,tyreMat,WCAP); wheelIM.count=0; wheelIM.frustumCulled=false; wheelIM.castShadow=true; wheelIM.receiveShadow=true; wheelIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(wheelIM);
  const PAINTS=['#7a0d12','#0d2a5c','#e8e8e6','#121212','#5f6468','#9aa0a6','#1e4d3a','#8a5a12','#3a1a4f','#b51e1e','#0e5e6f','#c4b9a0'];
  const vehicles=[];
  const laneDefs=[];
  for(let i=G.coreA[0];i<=G.coreA[1];i++){ const dir=i%2===0?1:-1; for(const bx of [-3.3,0,3.3,6.6]) laneDefs.push({axis:'z',c:G.avX(i)-dir*bx,dir,bus:bx>5,i,s0:G.stZ(G.coreS[0])-30,s1:G.stZ(G.coreS[1])+30}); }
  for(let j=G.coreS[0];j<=G.coreS[1];j++){ const dir=j%2===0?1:-1; for(const dz of [-1.6,1.6]) laneDefs.push({axis:'x',c:G.stZ(j)+dz,dir,bus:false,j,s0:G.avX(G.coreA[0])-30,s1:G.avX(G.coreA[1])+30}); }
  laneDefs.forEach((l,k)=>{l.id=k;l.list=[];});
  const pickType=(l)=>{ const r=rand(); if(l.bus) return r<.6?'bus':'taxi'; if(l.axis==='x') return r<.33?'taxi':r<.6?'sedan':r<.76?'suv':r<.8?'police':r<.92?'van':'truck'; return r<.36?'taxi':r<.57?'sedan':r<.7?'suv':r<.74?'police':r<.85?'van':r<.93?'truck':'bus'; };
  // instanced batches: one InstancedMesh per vehicle type x material (paint / glass / trim / lights)
  const VB={}; const vcap=P.cars+P.parked+16;
  function vbatch(type){ if(VB[type]) return VB[type]; const g=vgeo(type);
    const mk=(geo,mat,sh)=>{ const m=new THREE.InstancedMesh(geo,mat,vcap); m.count=0; m.frustumCulled=false; m.castShadow=sh; m.receiveShadow=sh; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
    VB[type]={n:0,ms:[mk(g.paint,paintMat,true),mk(g.glass,glassMat,true),mk(g.dark,darkMat,true),mk(g.chrome,chromeMat,false),mk(g.lights,lightMat,false)]}; return VB[type]; }
  function addVehicle(l,s,type,parked){
    const T=TYPES[type]; const B=vbatch(type); if(B.n>=vcap) return null;
    const col= type==='taxi'?C('#f6b500'): (type==='bus'||type==='police'||type==='truck')?C('#ffffff'): type==='van'&&rand()<.65?C('#f1f1ef'): C(PAINTS[Math.floor(rand()*PAINTS.length)]);
    const root=new THREE.Group(), body=new THREE.Group(); root.add(body); scene.add(root);
    const bi=B.n++; for(const m of B.ms) m.count=B.n; B.ms[0].setColorAt(bi,col); B.ms[0].instanceColor.needsUpdate=true;
    const v={kind:'veh',type,T,root,body,B,bi,lane:l,s,speed:parked?0:T.speed*(.8+rand()*.3),vmax:T.speed*(.85+rand()*.3),hits:0,need:T.need,state:parked?'parked':'drive',
      lat:0,latT:0,pitch:0,pv:0,roll:0,rv:0,yawOff:0,yv:0,vf:0,vl:0,webs:[],tStop:0,lc:null,blocked:0,turn:null,plan:null,wheels:[],wa:0,steer:0,prev:new THREE.Vector3(),prevYaw:0};
    for(const [z,r] of T.wheelDef) for(const sd of [1,-1]) if(wheelIM.count<WCAP) v.wheels.push({i:wheelIM.count++,z,r,sd,front:z>0});
    if(!parked) l.list.push(v); vehicles.push(v); placeVeh(v); return v;
  }
  function placeVeh(v){ const l=v.lane; const lat=v.lat;
    if(l.axis==='z'){ v.root.position.set(l.c+lat,0,v.s); v.root.rotation.y=l.dir>0?0:Math.PI; }
    else { v.root.position.set(v.s,0,l.c+lat); v.root.rotation.y=l.dir>0?Math.PI/2:-Math.PI/2; } }
  const _wm=new THREE.Matrix4(), _wq=new THREE.Quaternion(), _we=new THREE.Euler(), _wp=new THREE.Vector3(), _ws=new THREE.Vector3();
  function syncVehicles(dt){ for(const v of vehicles){ v.root.updateMatrixWorld(true); for(const m of v.B.ms) m.setMatrixAt(v.bi,v.body.matrixWorld);
      // wheels: roll from the actual forward displacement, steer from the yaw rate
      const y=v.root.rotation.y, dx=v.root.position.x-v.prev.x, dz=v.root.position.z-v.prev.z; const fwd=dx*Math.sin(y)+dz*Math.cos(y);
      let dy=y-v.prevYaw; while(dy>Math.PI)dy-=2*Math.PI; while(dy<-Math.PI)dy+=2*Math.PI;
      if(Math.abs(fwd)<5){ v.wa+=fwd/Math.max(.2,v.T.R); const st=Math.abs(fwd)>1e-3?Math.atan(v.T.wb*dy/fwd):0; v.steer+=(clamp(st,-.6,.6)-v.steer)*.25; }
      v.prev.copy(v.root.position); v.prevYaw=y;
      for(const w of v.wheels){ _wp.set(w.sd*(v.T.W/2-.13-(v.type==='bus'||v.type==='truck'?.05:0)),w.r,w.z); _we.set(w.sd>0?v.wa:-v.wa,(w.front?v.steer:0)+(w.sd>0?0:Math.PI),0,'YXZ'); _wq.setFromEuler(_we);
        const wd=v.type==='bus'||v.type==='truck'?.3:.24; _ws.set(wd,w.r,w.r); _wm.compose(_wp,_wq,_ws).premultiply(v.body.matrixWorld); wheelIM.setMatrixAt(w.i,_wm); } }
    wheelIM.instanceMatrix.needsUpdate=true;
    for(const k in VB) for(const m of VB[k].ms) m.instanceMatrix.needsUpdate=true; }
  // ---- turning at intersections (quadratic Bezier through the lane-line corner) ----
  const TR=7; const turning=[];
  function crossLanes(l,key){ return laneDefs.filter(t=>t.axis!==l.axis&&!t.bus&&(l.axis==='z'?t.j===key:t.i===key)); }
  function nextCross(v){ const l=v.lane; let best=null;
    if(l.axis==='z'){ for(let j=G.coreS[0];j<=G.coreS[1];j++){ const d=(G.stZ(j)-v.s)*l.dir; if(d>TR+4&&(!best||d<best.d)) best={d,key:j}; } }
    else { for(let i=G.coreA[0];i<=G.coreA[1];i++){ const d=(G.avX(i)-v.s)*l.dir; if(d>TR+4&&(!best||d<best.d)) best={d,key:i}; } }
    return best; }
  function maybeTurn(v,prevS){ const l=v.lane; if(l.bus||v.type==='bus'&&l.bus) return;
    if(!v.plan){ const nc=nextCross(v); if(!nc) return; const opts=crossLanes(l,nc.key); if(!opts.length) return;
      const go=rand()<.32; if(!go){ v.plan={key:nc.key,turn:false}; return; }
      const t=opts[Math.floor(rand()*opts.length)]; v.plan={key:nc.key,turn:true,t}; }
    const t=v.plan.t; const sTrig= v.plan.turn? t.c-l.dir*TR : null;
    if(!v.plan.turn){ const cc=l.axis==='z'?G.stZ(v.plan.key):G.avX(v.plan.key); if((v.s-cc)*l.dir>0) v.plan=null; return; }
    if((prevS-sTrig)*l.dir<0 && (v.s-sTrig)*l.dir>=0){
      const S=l.axis==='z'? new THREE.Vector3(l.c,0,sTrig): new THREE.Vector3(sTrig,0,l.c);
      const Cn=l.axis==='z'? new THREE.Vector3(l.c,0,t.c): new THREE.Vector3(t.c,0,l.c);
      const E=l.axis==='z'? new THREE.Vector3(t.c+t.dir*TR,0,t.c): new THREE.Vector3(t.c,0,l.c+t.dir*TR);
      const i=l.list.indexOf(v); if(i>=0) l.list.splice(i,1);
      v.turn={S,C:Cn,E,u:0,t}; v.lat=0; v.lc=null; turning.push(v); v.plan=null; }
    else if((v.s-sTrig)*l.dir>2) v.plan=null; }
  const _p=new THREE.Vector3(), _d=new THREE.Vector3();
  function updateTurning(dt){ for(let k=turning.length-1;k>=0;k--){ const v=turning[k]; const tr=v.turn;
      if(v.state!=='drive'&&v.state!=='slowed'){ turning.splice(k,1); v.turn=null; continue; }
      v.speed+=clamp(Math.min(v.vmax,7.5)-v.speed,-6*dt,2.5*dt);
      const u=tr.u; _d.set(0,0,0).addScaledVector(tr.S,-2*(1-u)).addScaledVector(tr.C,2*(1-2*u)).addScaledVector(tr.E,2*u); const L=_d.length()||1;
      tr.u=Math.min(1,u+v.speed*dt/L);
      const w=tr.u; _p.set(0,0,0).addScaledVector(tr.S,(1-w)*(1-w)).addScaledVector(tr.C,2*w*(1-w)).addScaledVector(tr.E,w*w);
      _d.set(0,0,0).addScaledVector(tr.S,-2*(1-w)).addScaledVector(tr.C,2*(1-2*w)).addScaledVector(tr.E,2*w);
      v.root.position.copy(_p); v.root.rotation.y=Math.atan2(_d.x,_d.z);
      v.roll+=(-.035*Math.sign((tr.E.x-tr.S.x)*(tr.C.z-tr.S.z)-(tr.E.z-tr.S.z)*(tr.C.x-tr.S.x))-v.roll)*damp(5,dt); v.body.rotation.set(v.pitch,0,v.roll);
      if(tr.u>=1){ const t=tr.t; v.lane=t; v.s=t.axis==='z'?tr.E.z:tr.E.x; t.list.push(v); v.turn=null; turning.splice(k,1); v.roll=0; placeVeh(v); } } }
  // spawn
  for(let k=0,n=0;k<P.cars*4&&n<P.cars;k++){ const l=laneDefs[Math.floor(rand()*laneDefs.length)]; const s=l.s0+rand()*(l.s1-l.s0);
    if(l.list.some(o=>Math.abs(o.s-s)<15)) continue; if(addVehicle(l,s,pickType(l),false)) n++; }
  // a guaranteed bus near the start for testing
  // parked cars along streets
  const parkedLanes=[]; for(let j=G.coreS[0];j<=G.coreS[1];j++) for(const sd of [-1,1]) parkedLanes.push({axis:'x',c:G.stZ(j)+sd*4.3,dir:sd,s0:G.avX(G.coreA[0]),s1:G.avX(G.coreA[1]),list:[],id:-1});
  for(let k=0,n=0;k<P.parked*4&&n<P.parked;k++){ const l=parkedLanes[Math.floor(rand()*parkedLanes.length)]; let s=l.s0+rand()*(l.s1-l.s0);
    const ax=s-G.ax0, dxa=ax-Math.round(ax/G.AV_SP)*G.AV_SP; if(Math.abs(dxa)<G.AVR/2+9) continue; if(l.list.some(o=>Math.abs(o.s-s)<6.5)) continue; n++; l.list.push({s}); addVehicle(l,s,rand()<.2?'van':rand()<.5?'sedan':'suv',true); }

  // ---------- streaming: keep people and traffic concentrated around the player ----------
  const RS=P.lite?{pf:140,pn:115,vf:165,vn:140}:{pf:220,pn:190,vf:250,vn:215};
  let near=[], nearAt=new THREE.Vector3(1e9,0,0), slice=0, first=true;
  function nearBlocks(f){ if(nearAt.distanceToSquared(f)<900&&near.length) return near; nearAt.copy(f);
    near=blocks.filter(b=>{ const cx=clamp(f.x,b.bx0,b.bx1), cz=clamp(f.z,b.bz0,b.bz1); return Math.hypot(cx-f.x,cz-f.z)<RS.pn; }); if(!near.length) near=blocks; return near; }
  function reRect(a,f){ const nb=nearBlocks(f); const b=nb[Math.floor(rand()*nb.length)]; const off=1.2+rand()*2.6;
    a.rect=[b.bx0+off,b.bz0+off,b.bx1-off,b.bz1-off]; a.per=2*((a.rect[2]-a.rect[0])+(a.rect[3]-a.rect[1])); a.s=rand()*a.per; }
  function streamUpdate(f){
    if(!f) return; const all=first; first=false;
    const n=all?crowd.length:Math.min(crowd.length,60);
    for(let k=0;k<n;k++){ const a=crowd[(slice+k)%crowd.length]; if(!a.alive) continue;
      if(all||Math.hypot(a.pos.x-f.x,a.pos.z-f.z)>RS.pf){ reRect(a,f); const [x,z]=pedPos(a,a.s); a.pos.set(x,.15,z); } }
    for(const p of peds){ if(p.state!=='walk'&&p.state!=='flee') continue; const c=p.root.position;
      if(all||Math.hypot(c.x-f.x,c.z-f.z)>RS.pf){ reRect(p,f); } }
    const nv=all?vehicles.length:Math.min(vehicles.length,12);
    for(let k=0;k<nv;k++){ const v=vehicles[(slice+k)%vehicles.length]; if(v.state!=='drive'||v.turn) continue; const c=v.root.position;
      if(!(all||Math.hypot(c.x-f.x,c.z-f.z)>RS.vf)) continue;
      for(let tries=0;tries<6;tries++){ const l=laneDefs[Math.floor(rand()*laneDefs.length)]; if(v.type==='bus'&&!l.bus&&rand()<.7) continue; if(l.bus&&v.type!=='bus'&&v.type!=='taxi') continue;
        const off=l.axis==='z'?Math.abs(l.c-f.x):Math.abs(l.c-f.z); if(off>RS.vn) continue;
        const span=Math.sqrt(RS.vn*RS.vn-off*off); const fc=l.axis==='z'?f.z:f.x; const s=clamp(fc+(rand()*2-1)*span,l.s0+5,l.s1-5);
        if(l.list.some(o=>Math.abs(o.s-s)<13)) continue;
        const i=v.lane.list.indexOf(v); if(i>=0) v.lane.list.splice(i,1); v.lane=l; v.s=s; v.lat=0; v.lc=null; v.plan=null; v.speed=v.vmax*.8; l.list.push(v); placeVeh(v); break; } }
    slice+=60; }
  // ---------- traffic signals ----------
  const CYC=32; let simT=0;
  function avGreen(i,j,t){ const ph=((t+j*2.3+i*0.7)%CYC+CYC)%CYC; return ph<14?'g':ph<17?'y':'r'; }
  function stGreen(i,j,t){ const ph=((t+j*2.3+i*0.7)%CYC+CYC)%CYC; return ph>=17&&ph<28?'g':ph>=28&&ph<31?'y':'r'; }
  const sigCol={g:new THREE.Color(.3,9,2.2),y:new THREE.Color(10,6,.3),r:new THREE.Color(11,.3,.2)};
  function updateSignals(){ let k=0; for(let i=0;i<G.NA;i++)for(let j=0;j<G.NS;j++){ const a=avGreen(i,j,simT), s=stGreen(i,j,simT);
      for(let p=0;p<4;p++){ city.sigLights.setColorAt(k*2,sigCol[s]); city.sigLights.setColorAt(k*2+1,sigCol[a]); k++; } }
    city.sigLights.instanceColor.needsUpdate=true; }
  // ---------- per-frame ----------
  const tmp=new THREE.Vector3();
  function laneLight(v){ // distance to stop line & whether must stop
    const l=v.lane; const front=v.s+l.dir*v.T.L/2;
    if(l.axis==='z'){ let best=1e9,col='g'; for(let j=0;j<G.NS;j++){ const zs=G.stZ(j)-l.dir*(G.STR/2+5.0); const d=(zs-front)*l.dir; if(d>-.5&&d<best){best=d;col=avGreen(l.i,j,simT);} } return [best,col]; }
    let best=1e9,col='g'; for(let i=0;i<G.NA;i++){ const xs=G.avX(i)-l.dir*(G.AVR/2+5.0); const d=(xs-front)*l.dir; if(d>-.5&&d<best){best=d;col=stGreen(i,l.j,simT);} } return [best,col];
  }
  function updateVehicles(dt){
    for(const l of laneDefs) l.list.sort((a,b)=>(a.s-b.s)*l.dir);
    for(const l of laneDefs){ const L=l.list;
      for(let k=0;k<L.length;k++){ const v=L[k]; if(v.state!=='drive'&&v.state!=='slowed') continue;
        let vt=v.vmax*(v.state==='slowed'?Math.max(.25,1-v.hits/v.need*.7):1);
        const [ds,col]=laneLight(v); if(col!=='g' && ds<45 && !(col==='y'&&ds<v.speed*.9)) vt=Math.min(vt,Math.sqrt(2*4.5*Math.max(0,ds-.8)));
        const ahead=L[k+1]; if(ahead){ const gap=(ahead.s-v.s)*l.dir-(ahead.T.L+v.T.L)/2; vt=Math.min(vt,Math.sqrt(2*5*Math.max(0,gap-2.5)),ahead.state==='drive'||ahead.state==='slowed'?ahead.speed+Math.max(0,gap-8)*.5:1e9);
          if(ahead.state==='stopped'||ahead.state==='stopping'){ v.blocked+=dt; if(v.blocked>1.2&&!v.lc) tryLaneChange(v); } else v.blocked=0; }
        const a=vt>v.speed?3.2:-8; v.speed+=clamp(vt-v.speed,-8*dt,3.2*dt); v.speed=Math.max(0,v.speed);
        const prevS=v.s; v.s+=l.dir*v.speed*dt; maybeTurn(v,prevS); if(v.turn) continue;
        if(v.lc){ v.lc.t+=dt/1.6; const e=v.lc.t<1? (1-Math.cos(Math.PI*v.lc.t))/2 : 1; v.lat=v.lc.from*(1-e); v.yawOff=Math.sin(Math.PI*Math.min(1,v.lc.t))*.12*Math.sign(v.lc.from)*-l.dir; if(v.lc.t>=1){v.lc=null;v.lat=0;v.yawOff=0;} }
        if((v.s-l.s1)*l.dir>0 && l.dir>0 || (l.dir<0 && v.s<l.s0)){ v.s= l.dir>0? l.s0 : l.s1; v.plan=null; }
        // gentle suspension response to accel
        v.pitch+=( (a<0&&v.speed>.5? .012:-.004*(vt>v.speed?1:0)) - v.pitch)*damp(4,dt);
        placeVeh(v); v.body.rotation.set(v.pitch,v.yawOff,v.roll);
      }}
    for(const v of vehicles){ if(v.state==='stopping'||v.state==='stopped'||v.state==='parked') reactVehicle(v,dt); }
  }
  function tryLaneChange(v){ const l=v.lane; const cands=laneDefs.filter(o=>o.axis===l.axis&&o.dir===l.dir&&o!==l&&Math.abs(o.c-l.c)<3.5&&(o.i===l.i||o.j===l.j)&&(!o.bus||v.type==='bus'||v.type==='taxi'));
    for(const o of cands){ if(o.list.every(w=>Math.abs((w.s-v.s))> (w.T.L+v.T.L)/2+6)){ l.list.splice(l.list.indexOf(v),1); o.list.push(v); v.lc={t:0,from:(l.c-o.c)}; v.lane=o; v.lat=v.lc.from; v.blocked=0; return; } } }
  function reactVehicle(v,dt){
    // body dynamics: damped springs on pitch/roll/yaw offset, sliding with friction
    const r=v.reaction; if(v.state==='parked' && !r){ v.pv+=(-60*v.pitch-8*v.pv)*dt; v.pitch+=v.pv*dt; v.rv+=(-60*v.roll-8*v.rv)*dt; v.roll+=v.rv*dt; v.body.rotation.set(v.pitch,0,v.roll); return; }
    if(v.state==='stopping'){
      const decel=r==='front'?24:r==='rear'?10:13;
      v.vf=Math.max(0,v.vf-decel*dt);
      const sgn=Math.sign(v.vl); v.vl=sgn*Math.max(0,Math.abs(v.vl)-7*dt);
      const yaw=v.root.rotation.y; const fx=Math.sin(yaw), fz=Math.cos(yaw), rx=Math.cos(yaw), rz=-Math.sin(yaw);
      v.root.position.x+=(fx*v.vf+rx*v.vl)*dt; v.root.position.z+=(fz*v.vf+rz*v.vl)*dt;
      v.root.rotation.y+=v.yv*dt;
      if(r==='rear'){ v.yv+=(-9*(v.root.rotation.y-v.yaw0)-1.6*v.yv)*dt; }
      else v.yv*=Math.exp(-4*dt);
      if(v.vf<=0.01&&Math.abs(v.vl)<0.01&&Math.abs(v.yv)<.05){ v.state='stopped'; v.tStop=0; }
    }
    // suspension springs (targets depend on deceleration)
    const tp= v.state==='stopping'? (r==='front'?.085:r==='rear'?.03:.02) * (v.T.L>7?.5:1) : 0;
    const tr= v.state==='stopping'&&r==='side'? -Math.sign(v.vl)*.07*(v.T.L>7?.6:1) : 0;
    v.pv+=(-55*(v.pitch-tp)-7*v.pv)*dt; v.pitch+=v.pv*dt; v.rv+=(-55*(v.roll-tr)-7*v.rv)*dt; v.roll+=v.rv*dt;
    v.body.rotation.set(v.pitch,0,v.roll);
  }
  // ---------- hits ----------
  const ray=new THREE.Ray(), inv=new THREE.Matrix4(), box=new THREE.Box3();
  function pick(o,d,maxD,cone){ // returns nearest NPC hit along ray (or within cone radians as auto-aim)
    let best=null,bt=maxD;
    for(const p of peds){ if(p.state==='reserve') continue; const c=p.root.position; const lying=!!(p.react&&(p.react.fallen||(p.react.type==='chest'&&!p.react.wall&&p.react.t>.6)));
      const cy=lying?.35:.9*p.scale, hh=lying?.4:.95*p.scale, rr=lying?1.0:.4;
      const dh=Math.hypot(d.x,d.z)||1e-6; const t=((c.x-o.x)*d.x+(c.z-o.z)*d.z)/(dh*dh); if(t<1||t>bt) continue; // closest approach to the body axis
      const px=o.x+d.x*t-c.x, pz=o.z+d.z*t-c.z, py=o.y+d.y*t-(c.y+cy); const lat=Math.hypot(px,pz);
      if(lat<rr&&Math.abs(py)<hh){ bt=t; best={npc:p,t,point:new THREE.Vector3().copy(o).addScaledVector(d,t),lat,auto:false}; }
    }
    for(const a of crowd){ if(!a.alive) continue; const c=a.pos; const cy=.9*a.scale, hh=.95*a.scale, rr=.4;
      const dh=Math.hypot(d.x,d.z)||1e-6; const t=((c.x-o.x)*d.x+(c.z-o.z)*d.z)/(dh*dh); if(t<1||t>bt) continue;
      const px=o.x+d.x*t-c.x, pz=o.z+d.z*t-c.z, py=o.y+d.y*t-(c.y+cy); const lat=Math.hypot(px,pz);
      if(lat<rr&&Math.abs(py)<hh){ bt=t; best={npc:a,t,point:new THREE.Vector3().copy(o).addScaledVector(d,t),lat,auto:false}; } }
    for(const v of vehicles){ inv.copy(v.root.matrixWorld).invert(); ray.origin.copy(o).applyMatrix4(inv); ray.direction.copy(d).transformDirection(inv);
      box.min.set(-v.T.W/2,0,-v.T.L/2); box.max.set(v.T.W/2,v.T.H,v.T.L/2); const hp=ray.intersectBox(box,tmp); if(!hp)continue;
      const lp=hp.clone(); const wp=hp.clone().applyMatrix4(v.root.matrixWorld); const t=wp.distanceTo(o); if(t<bt){bt=t;best={npc:v,t,point:wp,local:lp,auto:false};} }
    if(best||!cone) return best;
    // auto-aim: nearest npc within cone
    let ba=cone; for(const n of [...peds.filter(q=>q.state!=='reserve'),...crowd.filter(a=>a.alive),...vehicles]){ const c=(n.kind==='crowd'?n.pos:n.root.position).clone(); c.y+= n.kind==='veh'?n.T.H*.55:1.1; tmp.subVectors(c,o); const t=tmp.length(); if(t>maxD*.8||t<2)continue; const ang=Math.acos(clamp(tmp.dot(d)/t,-1,1)); if(ang<ba){ba=ang;best={npc:n,t,point:c,auto:true};} }
    if(best&&best.auto&&best.npc.kind==='veh'){ inv.copy(best.npc.root.matrixWorld).invert(); best.local=best.point.clone().applyMatrix4(inv); }
    return best;
  }
  function hit(h,shotDir){ let n=h.npc; const onFlee=n=>{ for(const p of peds) if(p.state==='walk'&&p!==n&&p.root.position.distanceTo(n.root.position)<20){p.state='flee';p.fleeT=6+Math.random()*3;p.dir=-p.dir;}
      for(const a of crowd) if(a.alive&&a.fleeT<=0&&a.pos.distanceTo(n.root.position)<22){ a.fleeT=5+Math.random()*3; a.dir=-a.dir; a.stand=false; } };
    if(n.kind==='crowd'){ const p=promote(n); if(!p) return {type:'ped',region:'none',state:'walk'}; n=p; h.npc=p; }
    if(n.kind==='ped') return PD.hitPed(n,h,shotDir,onFlee);
    // vehicle
    const v=n; if(v.state==='stopped'||v.state==='stopping'){ addVehWeb(v,h,true); return {type:'veh',region:'extra',hits:v.hits,need:v.need,veh:v.type}; }
    v.hits++; const lp=h.local||new THREE.Vector3(); const hl=v.T.L/2;
    let region= lp.z>hl*.45?'front': lp.z<-hl*.45?'rear':'side';
    addVehWeb(v,h,false);
    if(v.hits<v.need && v.state!=='parked'){ v.state='slowed'; v.rv+= (lp.x>0?-1:1)*.4; return {type:'veh',region,hits:v.hits,need:v.need,veh:v.type,stopped:false}; }
    if(v.hits<v.need){ v.rv+=(lp.x>0?-1:1)*.5; return {type:'veh',region,hits:v.hits,need:v.need,veh:v.type,stopped:false}; }
    // full stop with region-specific motion
    const wasParked=v.state==='parked';
    if(v.lane&&v.lane.list){const i=v.lane.list.indexOf(v); if(i>=0)v.lane.list.splice(i,1);} if(v.turn){const i=turning.indexOf(v); if(i>=0)turning.splice(i,1); v.turn=null;} 
    v.state='stopping'; v.reaction=region; v.vf=wasParked?0:Math.max(v.speed,4); v.yaw0=v.root.rotation.y; v.yv=0; v.vl=0;
    if(region==='rear'){ v.yv=(lp.x>=0?1:-1)*(1.4+v.speed*.06)*(v.T.L>7?.5:1); v.vl=(lp.x>=0?-1:1)*1.2; }
    if(region==='side'){ const sdl=shotDir.clone().transformDirection(inv.copy(v.root.matrixWorld).invert()); v.vl=-(Math.sign(sdl.x)||1)*-1*(4.5+v.speed*.15)*(v.T.L>7?.6:1); v.yv=(lp.z>0?1:-1)*.25; }
    if(region==='front'){ v.pv=1.2; }
    if(wasParked){ v.vf=0; if(region==='side') v.vl*=.4; }
    // strands to the ground
    const T=v.T; for(let k=0;k<3+Math.min(3,v.need);k++){ const z=(region==='front'?hl*.8:region==='rear'?-hl*.8:(Math.random()-.5)*T.L*.7); const x=(Math.random()<.5?-1:1)*T.W*.45;
      web.strand(scene,new THREE.Vector3(x,T.H*.7,z).applyMatrix4(v.root.matrixWorld),new THREE.Vector3(x*2.2+(Math.random()-.5),0.02,z+(Math.random()-.5)*2).applyMatrix4(v.root.matrixWorld).setY(.02),.025); }
    onFlee(v);
    return {type:'veh',region,hits:v.hits,need:v.need,veh:v.type,stopped:true};
  }
  function addVehWeb(v,h,extra){ const lp=h.local||new THREE.Vector3(0,v.T.H*.6,0); const T=v.T;
    // outward normal of the box face that was hit
    const ex=[Math.abs(Math.abs(lp.x)-T.W/2),Math.abs(lp.y-T.H),Math.abs(Math.abs(lp.z)-T.L/2)]; const mi=ex.indexOf(Math.min(...ex));
    const nrm=new THREE.Vector3(mi===0?Math.sign(lp.x):0,mi===1?1:0,mi===2?Math.sign(lp.z):0);
    const sz=(.55+v.hits*.18)*(T.L>7?1.6:1);
    web.splat(v.body,lp.clone(),nrm,sz);
    if(v.hits>=2||extra) web.cocoon(v.body,new THREE.Vector3(lp.x*.6,T.H*.55,lp.z*.85),new THREE.Vector3(T.W*.5,T.H*.32,Math.min(T.L*.3,1.2+v.hits*.5)));
  }
  function update(dt,focus){ simT+=dt; streamUpdate(focus); updateSignals(); updateVehicles(dt); updateTurning(dt); syncVehicles(dt); updatePeds(dt); updateCrowd(dt); lightU.value=simT; }
  return {peds,vehicles,turning,update,pick,hit,laneDefs,addVehicle,TYPES,crowd,stats:()=>({peds:peds.filter(p=>p.state!=='reserve').length,crowd:crowd.length,pedPool:peds.filter(p=>p.state==='reserve').length,vehicles:vehicles.length})};
}
function lerpAng(a,b,t){let d=b-a;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return a+d*t;}
