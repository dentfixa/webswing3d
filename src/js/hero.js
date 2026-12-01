// "웹러너 (WEB RUNNER)" — original suit hero: CC0 Quaternius rigged body + UAL mocap-style clips, procedural suit shader,
// tension-driven swing IK layered on top of the clip blend tree, elastic web physics, web-zip to roof edges, car riding (v4b: no wall-run).
import * as THREE from 'three';
import { makeChar, partAttr, ik2, rotAxis, wpos, aimBone } from './rig.js';
import { addPatch, GLSL_COMMON, clamp, damp } from './util.js';

export function makeSuitMaterial(R,P,A){
  const m=new THREE.MeshPhysicalMaterial({normalMap:A?A.tex.mn:null,normalScale:new THREE.Vector2(.7,.7),color:0xffffff,roughness:.5,metalness:0,clearcoat:.35,clearcoatRoughness:.3,sheen:.8,sheenRoughness:.4,sheenColor:new THREE.Color(.16,.2,.55),envMapIntensity:1.15});
  R.setupMat(m);
  addPatch(m,s=>{ s.uniforms.uEye={value:new THREE.Vector2(.033,1.697)};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float aPart; varying vec3 vBind; varying vec3 vBindN; varying float vPart;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvBind=position; vBindN=normal; vPart=aPart;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
${GLSL_COMMON}
varying vec3 vBind; varying vec3 vBindN; varying float vPart; uniform vec2 uEye;
float fRough=.5,fMetal=0.,fCC=.3,fCCR=.3,fH=0.,fSheen=1.; vec3 fEm=vec3(0.);
float hexEdge(vec2 p){const vec2 s=vec2(1.,1.7320508);vec4 hC=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5;vec4 h=vec4(p-hC.xy*s,p-(hC.zw+.5)*s);vec2 q=dot(h.xy,h.xy)<dot(h.zw,h.zw)?h.xy:h.zw;q=abs(q);return .5-max(dot(q,s*.5),q.x);}
float sdHex(vec2 p,float r){const vec3 k=vec3(-0.866025404,0.5,0.577350269);p=abs(p);p-=2.0*min(dot(k.xy,p),0.0)*k.xy;p-=vec2(clamp(p.x,-k.z*r,k.z*r),r);return length(p)*sign(p.y);}
float sdSeg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
`).replace('#include <color_fragment>',`#include <color_fragment>
{
  vec3 p=vBind; vec3 nb=normalize(vBindN); float part=floor(vPart+.5); float ax=abs(p.x); float sx=p.x>0.?1.:-1.;
  vec3 crim=vec3(.016,.018,.038), crimD=vec3(.045,.05,.1), teal=vec3(.62,.17,.015), gold=vec3(.95,.62,.2);
  float tealM=0., bd=1.;
  if(part<.5){ float xb=mix(.105,.165,smoothstep(1.0,1.36,p.y)); bd=(ax-xb); tealM=smoothstep(-.003,.003,bd)*(1.-smoothstep(1.40,1.44,p.y))*step(.93,p.y);
    float belt=bandAA(p.y,.965,.995,.002); tealM=max(tealM,belt); }
  else if(part<1.5){ tealM=0.; }
  else if(part<2.5){ float under=-nb.y*.85+nb.z*.12; bd=(under-.42)*.05; tealM=smoothstep(-.002,.002,bd)*step(ax,.67); }
  else if(part<3.5){ tealM=0.; }
  else if(part<4.5){ float outer=max(dot(nb,vec3(sx,0.,0.)),-nb.z*.9); bd=(outer-.35)*.06; tealM=smoothstep(-.002,.002,bd)*step(.36,p.y)*(1.-smoothstep(.9,.94,p.y)); }
  else { tealM=1.-smoothstep(.022,.03,p.y); }
  // triplanar hex "web-cell" ridges
  vec3 b=pow(abs(nb),vec3(4.)); b/=b.x+b.y+b.z; float sc=1./.042;
  float e=hexEdge(p.zy*sc)*b.x+hexEdge(p.xz*sc)*b.y+hexEdge(p.xy*sc)*b.z;
  float aaE=fwidth(e)*1.1+1e-4; float line=1.-smoothstep(.055-aaE,.055+aaE,e);
  line*=1.-tealM*.35;
  vec3 base=mix(crim,teal,tealM);
  base*=.9+.18*vnoise(p.xy*140.+p.z*60.);
  vec3 c=mix(base,mix(crimD,vec3(.14,.035,.004),tealM),line);
  float rough=mix(.58,.3,line), metal=0.; float cc=mix(.25,.9,line), ccr=mix(.45,.2,line); float sheenK=1.-line;
  float h=line*.0013;
  // gold piping along panel borders
  float pipe=(part<.5||(part>1.5&&part<2.5)||(part>3.5&&part<4.5))?1.-smoothstep(.0012,.0026,abs(bd)):0.;
  pipe*=step(.0,tealM+.001)*(part<.5?step(.93,p.y)*(1.-smoothstep(1.41,1.44,p.y)):(part<2.5?step(ax,.67):step(.36,p.y)*(1.-smoothstep(.9,.93,p.y))));
  c=mix(c,gold*.7,pipe); metal=mix(metal,.9,pipe); rough=mix(rough,.28,pipe); h+=pipe*.0008;
  // chest emblem: hexagon + downward chevron (original design)
  if(part<.5&&nb.z>.25){ vec2 q=vec2(p.x,p.y-1.335);
    float dh=abs(sdHex(q.yx,.055))-.0045; float dv=min(sdSeg(q,vec2(-.032,.022),vec2(0.,-.02)),sdSeg(q,vec2(.032,.022),vec2(0.,-.02)))-.006;
    float dd=length(q-vec2(0.,.028))-.007; float de=min(min(dh,dv),dd); float aa=fwidth(de)+1e-4; float em=1.-smoothstep(-aa,aa,de);
    float inside=1.-smoothstep(-aa,aa,sdHex(q.yx,.051));
    c=mix(c,vec3(.008),inside*.7); c=mix(c,gold,em); metal=mix(metal,.95,em); rough=mix(rough,.22,em); h=mix(h,.0018,em); fEm+=gold*em*.04; sheenK*=1.-em; }
  if(part<.5&&nb.z<-.3){ vec2 q=vec2(p.x,p.y-1.30); float dh=abs(sdHex(q.yx,.07))-.006; float aa=fwidth(dh)+1e-4; float em=1.-smoothstep(-aa,aa,dh); c=mix(c,gold*.8,em); metal=mix(metal,.9,em); rough=mix(rough,.25,em); }
  // eyes: angular lenses with thick black frames
  if(part>.5&&part<1.5&&nb.z>.15){ vec2 q=vec2(ax-uEye.x,p.y-uEye.y); float a=.38; q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;
    vec2 r=abs(q)/vec2(.031,.0155); float d=pow(pow(r.x,3.)+pow(r.y,3.),1./3.)-1.; d*=.016;
    float aa=fwidth(d)+1e-4; float lens=1.-smoothstep(-aa,aa,d); float fr=1.-smoothstep(-aa,aa,d-.0042);
    c=mix(c,vec3(.006),fr); rough=mix(rough,.35,fr); sheenK*=1.-fr; h=mix(h,.0016,fr);
    c=mix(c,vec3(.25,.55,.6),lens); rough=mix(rough,.06,lens); cc=mix(cc,1.,lens); ccr=mix(ccr,.03,lens); fEm+=vec3(.6,2.6,3.0)*lens*(.6+.4*smoothstep(-.016,0.,-d)); sheenK*=1.-lens; h=mix(h,.0008,lens); }
  // panel seams (grooves) — chest V, abdominal band, spine
  float seam=0.;
  if(part<.5){ float sv=abs(abs(p.x)-(.02+ (1.47-p.y)*.38))*step(1.15,p.y)*step(p.y,1.47)*step(.0,nb.z); seam=max(seam,1.-smoothstep(.0008,.0018,sv));
    seam=max(seam,(1.-smoothstep(.0008,.0018,abs(p.y-1.205)))*step(.2,nb.z)*step(abs(p.x),.12)); seam=max(seam,(1.-smoothstep(.0008,.0018,abs(p.x)))*step(nb.z,-.2)*step(1.,p.y)); }
  // tech plates: forearm & shin guards, knee & elbow pads (raised, glossy, amber trim)
  float plate=0.;
  if(part>1.5&&part<2.5){ plate=bandAA(ax,.47,.63,.002)*step(.2,nb.y*.7+nb.z*.7); }
  if(part>3.5&&part<4.5){ plate=max(bandAA(p.y,.14,.40,.002)*step(.35,nb.z),(1.-smoothstep(.04,.046,length(vec2(p.x-sx*.105,p.y-.505))))*step(.3,nb.z)); }
  if(plate>0.){ c=mix(c,vec3(.03,.033,.05),plate); rough=mix(rough,.22,plate); cc=mix(cc,1.,plate); ccr=mix(ccr,.08,plate); h+=plate*.0025; sheenK*=1.-plate*.8; metal=mix(metal,.35,plate); }
  h-=seam*.0016; c*=1.-seam*.6;
  diffuseColor.rgb=c; fRough=rough; fMetal=metal; fCC=cc; fCCR=ccr; fH=h; fSheen=sheenK;
}`).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=fRough;')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=fMetal;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=fEm;')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{ vec3 pv=-vViewPosition; vec2 dH=vec2(dFdx(fH)/max(length(dFdx(pv)),1e-5),dFdy(fH)/max(length(dFdy(pv)),1e-5)); dH=clamp(dH,-1.2,1.2); normal=perturbH(pv,normal,dH,faceDirection); }`)
      .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoat=fCC; material.clearcoatRoughness=max(.03,fCCR);
#endif
#ifdef USE_SHEEN
material.sheenColor*=fSheen;
#endif`);
  },'suit');
  return m;
}

const UP=new THREE.Vector3(0,1,0);
const CLIMB_D=.30; // pelvis distance from the facade while climbing (hips close to the wall)
export class Hero{
  constructor(scene,R,P,city,A){
    this.P=P; this.city=city; this.A=A; this.nearVeh=[]; this.vehSrc=null; this.ride=null; this.rideVel=new THREE.Vector3(); this.lastRideVel=new THREE.Vector3(); this.supVeh=null; this.groundVeh=null;
    this.mat=makeSuitMaterial(R,P,A);
    const ch=makeChar(A,'male',{body:this.mat}); this.ch=ch; partAttr(ch.body.geometry,ch.skeleton); this.B=ch.bones;
    this.fingerBind=[]; for(const f of ['thumb','index','middle','ring','pinky']) for(const j of ['01','02','03']) for(const sd of ['l','r']){ const b=this.B[f+'_'+j+'_'+sd]; if(b) this.fingerBind.push([b,b.quaternion.clone()]); } // bind = open hand
    ch.root.updateMatrixWorld(true); const pv=wpos(this.B.pelvis,new THREE.Vector3());
    this.H0=pv.y; ch.root.position.y=-this.H0;
    this.root=new THREE.Object3D(); this.root.add(ch.root); scene.add(this.root); this.mesh=ch.body;
    this.pos=new THREE.Vector3(0,1,0); this.vel=new THREE.Vector3(); this.yaw=0; this.mode='ground';
    this.G=P.gravity; this.anchor=new THREE.Vector3(); this.L=30; this.reel=0; this.side=1; this.lastSide=0;
    this.phase=0; this.landT=0; this.shootT=0; this.shootDir=new THREE.Vector3(); this.shootArm=1; this.qRoot=new THREE.Quaternion(); this.airT=0;
    this.events=[]; this.hand=new THREE.Vector3(); this.headPos=new THREE.Vector3(); this.speed=0; this.ropeArm=1; this.lastLandV=0; this.grip=1; this.wBoth=0; this.bothT=0; this.hand2=new THREE.Vector3(); this.forceGrip=null;
    this.boxes=[]; this.tension=0; this.stretch=0; this.flipT=9; this.flipDur=.7; this.flipDir=1; this.flipAxis=0; this.attachKick=0; this.prevArm=1; this.swingT=0; this.relBoost=0; this.stretchVel=0;
    this.wallN=new THREE.Vector3(); this.wallBox=-1; this.wallT=0; this.impactT=0; this.zipT=new THREE.Vector3(); this.zipV=0; this.zipRoof=false; this.zipN=new THREE.Vector3(); this.wSwing=0; this.wTuck=0; this.wWall=0;
    this.initAnim();
  }
  initAnim(){ const C=this.A.clipsFor.male, mx=this.ch.mixer;
    const mk=(n,once)=>{ const a=mx.clipAction(C[n]); a.enabled=true; a.setEffectiveWeight(0); a.play(); if(once){ a.setLoop(THREE.LoopOnce); a.clampWhenFinished=true; } return a; };
    this.act={idle:mk('Idle_Loop'),walk:mk('Walk_Loop'),jog:mk('Jog_Fwd_Loop'),sprint:mk('Sprint_Loop'),jumpS:mk('Jump_Start',1),fall:mk('Jump_Loop'),land:mk('Jump_Land',1),roll:mk('Roll',1),
      air:mk('NinjaJump_Idle_Loop'),hland:mk('NinjaJump_Land',1),crouch:mk('Crouch_Idle_Loop'),climb:mk('ClimbUp_1m',1),swim:mk('Swim_Fwd_Loop')};
    for(const k of ['walk','jog','sprint']) this.act[k].timeScale=0;
    this.w={}; for(const k in this.act) this.w[k]=0; this.w.idle=1; this.shot=null; this.shotT=0; }
  trigger(n){ const a=this.act[n]; a.reset(); a.play(); this.shot=n; this.shotT=0; for(const k in this.w) if(k!==n) this.w[k]*=.5; }
  support(x,z,y){ // highest walkable surface under (x,z) not above y+0.4 (buildings + vehicle roofs/hoods)
    let s=this.city.groundY(x,z); const L=this.city.query(x-.5,z-.5,x+.5,z+.5,this.boxes);
    for(const k of L){const b=this.city.boxes[k]; if(x>b[0]-.25&&x<b[3]+.25&&z>b[2]-.25&&z<b[5]+.25&&b[4]<=y+.45&&b[4]>s) s=b[4];}
    this.supVeh=null;
    for(const v of this.nearVeh){ const l=vehLocal(v,x,z); if(Math.abs(l.x)<v.T.W/2+.12&&Math.abs(l.z)<v.T.L/2+.12){ const t=vehTop(v,l.z); if(t<=y+.45&&t>s){ s=t; this.supVeh=v; } } }
    return s;
  }
  collideVehicles(){ // oriented-box push-out from vehicle sides (feet below the local top)
    const p=this.pos, r=.34, fy=p.y-this.H0; let hit=null;
    for(const v of this.nearVeh){ const l=vehLocal(v,p.x,p.z); const hw=v.T.W/2+r, hl=v.T.L/2+r; if(Math.abs(l.x)>=hw||Math.abs(l.z)>=hl) continue;
      const top=vehTop(v,clamp(l.z,-v.T.L/2,v.T.L/2)); if(fy>=top-.3) continue; if(p.y+.8<0) continue;
      const px=hw-Math.abs(l.x), pz=hl-Math.abs(l.z); const c=Math.cos(v.root.rotation.y), sn=Math.sin(v.root.rotation.y);
      let nx,nz,pen; if(px<pz){ nx=Math.sign(l.x)*c; nz=-Math.sign(l.x)*sn; pen=px; } else { nx=Math.sign(l.z)*sn; nz=Math.sign(l.z)*c; pen=pz; }
      // step up onto low parts (bumper/hood) when walking into them
      if(top-fy<.75 && this.mode==='ground'){ p.y=top+this.H0; continue; }
      p.x+=nx*(pen+.002); p.z+=nz*(pen+.002); const vn=this.vel.x*nx+this.vel.z*nz; if(vn<0){ this.vel.x-=nx*vn*1.1; this.vel.z-=nz*vn*1.1; } hit=v; }
    return hit;
  }
  onLand(){ const hv=Math.hypot(this.vel.x,this.vel.z), lv=this.lastLandV;
    if(lv>13 && hv>6){ this.trigger('roll'); this.landT=.12; this.vel.x*=.7; this.vel.z*=.7; this.events.push('roll'); } // dive roll keeps momentum
    else if(lv>13){ this.trigger('hland'); this.landT=.45; this.vel.x*=.2; this.vel.z*=.2; this.events.push('heavyland'); } // three-point superhero landing
    else if(lv>4){ this.trigger('land'); this.landT=.16; } }
  // v4b: the old vertical wall-run is gone. Shift (sprint) + moving into a facade = upright free-climb instead: body vertical,
  // facing the wall, hands and feet planted on it, climbing at ladder speed; at the roof edge he mantles over (ClimbUp clip).
  // t29: Shift grabs; releasing Shift keeps him on; Space pushes off/drops. Without Shift a wall only bounces/slides him.
  climbOK(w){ const b=this.city.boxes[w.k]; return b && w.n.y===0 && b[4]-(this.pos.y-this.H0)>1.4; }
  climbPlane(){ const b=this.city.boxes[this.climbBox], n=this.climbN; return n.x>0?b[3]:n.x<0?b[0]:n.z>0?b[5]:b[2]; }
  toWall(q){ const n=this.climbN, pl=this.climbPlane(); if(n.x!==0) q.x=pl; else q.z=pl; return q; }
  enterClimb(w){ this.mode='climb'; this.climbN=w.n.clone(); this.climbBox=w.k; this.vel.set(0,0,0); this.yaw=Math.atan2(-w.n.x,-w.n.z); this.climbPh=0; this.holds=null; this.events.push('climb'); }
  stepClimb(h,I,mv,mvl){ const p=this.pos, v=this.vel, n=this.climbN, b=this.city.boxes[this.climbBox]; if(!b){ this.mode='air'; this.airT=0; return; }
    // t29: once attached he stays on the wall even after Shift is released. W/S = up/down, A/D = sideways along the facade.
    // Only Space leaves (push off); a short cooldown stops the collide() check from re-grabbing on the next substep.
    if(I.jump){ v.set(n.x*7,6.5,n.z*7); this.mode='air'; this.airT=0; this.climbCD=.35; this.events.push('jump'); I.jump=false; return; }
    const r=new THREE.Vector3(n.z,0,-n.x); // hero's right along the wall (he faces -n)
    const my=clamp(I.my,-1,1), mx=clamp(I.mx,-1,1);
    const up=Math.abs(my)>.2? my*1.0 : 0, lat=Math.abs(mx)>.2? mx*1.1 : 0; /* ladder pace m/s */
    v.set(r.x*lat,up,r.z*lat); p.addScaledVector(v,h); this.climbPh+=(Math.abs(up)+Math.abs(lat))*h/.55;
    const pl=this.climbPlane(); if(n.x!==0) p.x=pl+n.x*CLIMB_D; else p.z=pl+n.z*CLIMB_D; this.yaw=Math.atan2(-n.x,-n.z);
    // keep within the facade's width
    if(n.x!==0) p.z=clamp(p.z,b[2]+.3,b[5]-.3); else p.x=clamp(p.x,b[0]+.3,b[3]-.3);
    // climbing down to the street: step off onto the ground
    const sup=this.support(p.x+n.x*.4,p.z+n.z*.4,p.y-this.H0); if(up<0 && p.y-this.H0<=sup+.05){ p.y=sup+this.H0; p.addScaledVector(n,.25); v.set(0,0,0); this.mode='ground'; this.climbCD=.5; this.onLand(); return; }
    if(p.y-this.H0>b[4]-.55){ p.y=b[4]+this.H0; p.addScaledVector(n,-.75); v.set(0,0,0); this.mode='ground'; this.onLand(); this.trigger('climb'); this.events.push('mantle'); } }
  // web-zip: shoot at the facade under the crosshair; pull up to its roof edge and launch (no anchor if the roof is out of reach)
  startZip(dir){ const o=this.pos.clone().add(new THREE.Vector3(0,.6,0)); const d=dir.clone().normalize(); const h=this.city.raycast(o,d,170);
    if(!h||h.normal.y!==0||h.t<3){ this.events.push('noanchor'); return false; }
    const b=this.city.boxes[h.box]; const top=b[4];
    if(top-h.point.y<70){ this.zipRoof=true; this.zipT.copy(h.point).setY(top+this.H0+.1).addScaledVector(h.normal,-.9); this.anchor.copy(h.point).setY(top); }
    else { this.events.push('noanchor'); return false; }
    this.mode='zip'; this.zipV=Math.max(12,this.vel.length()*.6); this.ropeArm=d.dot(new THREE.Vector3(Math.cos(this.yaw),0,-Math.sin(this.yaw)))>0?-1:1; this.L=this.anchor.distanceTo(this.pos); this.events.push('zip'); return true; }
  stepZip(h){ const p=this.pos, v=this.vel; const d=this.zipT.clone().sub(p); const dist=d.length(); this.zipV=Math.min(46,this.zipV+80*h);
    d.multiplyScalar(1/Math.max(dist,1e-4)); v.copy(d).multiplyScalar(this.zipV); this.L=this.anchor.distanceTo(p);
    if(dist<this.zipV*h+.35){ p.copy(this.zipT);
      if(this.zipRoof){ const hd=new THREE.Vector3(d.x,0,d.z).normalize(); v.set(hd.x*7.5,8.3,hd.z*7.5); this.mode='air'; this.airT=0; this.flipT=0; this.flipDur=.7; this.flipDir=1; this.flipAxis=Math.random()<.4?.5:0; this.events.push('launch'); }
      return; }
    p.addScaledVector(v,h); }
  // v4b aim: the web goes diagonally forward-left or forward-right of where the player looks (about 20-55 deg off the view,
  // alternating sides like a classic swing, rising 25-65 deg). Points behind the hero / camera are never picked.
  // t37: aim = the camera's centre ray (the on-screen crosshair sits at the exact screen centre) from the frame the player saw.
  // The ray starts at the hero's depth along it, so nothing between the chase camera and the hero (or his own body) is hit;
  // first building box hit within 180 m is the anchor. Nothing hit -> a clear miss (no attach), never a substitute point.
  crossHit(){ if(!this.aimD||this.aimD.lengthSq()<.5) return null; const o=this.aimO, d=this.aimD;
    const s0=Math.max(0,(this.pos.x-o.x)*d.x+(this.pos.y+.6-o.y)*d.y+(this.pos.z-o.z)*d.z); const st=o.clone().addScaledVector(d,s0);
    const h=this.city.raycast(st,d,180);
    // t40: people and vehicles count too - whatever the crosshair ray meets first (building / person / car); a person or car is a GRAB
    const n=this.npcPick?this.npcPick(st,d,h?h.t:180):null;
    if(n&&(!h||n.t<h.t)&&n.point.distanceTo(this.pos)>1.6){ const r=new THREE.Vector3(Math.cos(this.yaw),0,-Math.sin(this.yaw)); const side=(n.point.x-this.pos.x)*r.x+(n.point.z-this.pos.z)*r.z>0?-1:1;
      const base=n.npc.kind==='crowd'?n.npc.pos.y:n.npc.kind==='ped'?n.npc.root.position.y:0;
      this.aimHit=n.point.clone(); return {grab:true,npc:n.npc,local:n.local?n.local.clone():null,ly:n.point.y-base,point:n.point.clone(),normal:d.clone().negate(),t:n.t+s0,side}; }
    if(!h) { this.missPt=st.clone().addScaledVector(d,60); return null; }
    if(h.point.distanceTo(this.pos)<2.5){ this.missPt=h.point.clone(); return null; }
    const r=new THREE.Vector3(Math.cos(this.yaw),0,-Math.sin(this.yaw)); const side=(h.point.x-this.pos.x)*r.x+(h.point.z-this.pos.z)*r.z>0?-1:1;
    this.aimHit=h.point.clone(); return {point:h.point.clone(),normal:h.normal.clone(),box:h.box,t:h.t+s0,side}; }
  findAnchor(fwd,lead=0){
    // t28: the web goes UP and FORWARD of the view: anchor 5-20 deg off the camera's forward (small L/R alternation so swings chain),
    // 40-69 deg above the horizon and clearly ahead; never behind, never a near-level side attach. Wider fallback only if nothing fits.
    const o=this.pos.clone().add(new THREE.Vector3(0,.6,0));
    const baseYaw=Math.atan2(fwd.x,fwd.z); const pref=-(this.lastSide||1);
    const d=new THREE.Vector3();
    const pass=(offs,els,idealYo,penal)=>{ const B={}, S={};
      for(const side of [pref,-pref]){ B[side]=null; S[side]=-1e9; for(const yo of offs) for(const el of els){
        const yw=baseYaw+side*yo; d.set(Math.sin(yw)*Math.cos(el),Math.sin(el),Math.cos(yw)*Math.cos(el));
        const h=this.city.raycast(o,d,150); if(!h)continue; if(h.point.y<this.pos.y+6)continue; if(h.t<10)continue;
        const rx=h.point.x-this.pos.x-this.vel.x*lead, rz=h.point.z-this.pos.z-this.vel.z*lead; /* t31: ahead of where he will be when the web lands */ const fwdD=rx*fwd.x+rz*fwd.z; if(fwdD<8) continue; // clearly ahead
        const bb=this.city.boxes[h.box]; const edge=bb&&bb[4]-h.point.y<5?3:0; const ideal=clamp(38+this.pos.y*.25,38,70);
        const sc=-Math.abs(h.t-ideal)*.3+edge-Math.abs(yo-idealYo)*12-Math.abs(el-.95)*6+Math.min(fwdD,40)*.1-penal;
        if(sc>S[side]){S[side]=sc;B[side]={point:h.point.clone(),normal:h.normal.clone(),box:h.box,t:h.t,side};}
      } }
      if(!B[pref]&&!B[-pref]) return null;
      if(!this.lastSide) return S[pref]>=S[-pref]?B[pref]:B[-pref];
      return B[pref]&&S[pref]>S[-pref]-10?B[pref]:(B[-pref]||B[pref]); };
    return pass([.09,.15,.21,.28,.35],[.7,.82,.95,1.08,1.2],.2,0) || pass([.42,.5,.58],[.62,.75,.9,1.05],.42,8);
  }
  attach(fwd,chained,preset){
    const h=preset||this.findAnchor(fwd); if(!h){this.events.push('noanchor');return false;}
    const RP=this.P.rope;
    this.anchor.copy(h.point).addScaledVector(h.normal,.05);
    const dist=this.anchor.distanceTo(this.pos); this.lastSide=h.side||-this.lastSide; this.attachDist=dist;
    // rubber web: rest length shorter than the gap -> it is pre-stretched the instant it sticks and yanks him (attach bounce)
    // keep the bottom of the (stretched) arc above the street, but never pre-stretch beyond ~34%
    const clear=(this.anchor.y-3.5)/1.3, minL=dist/1.34;
    this.L=clamp(Math.min(dist*(1-RP.pre),clear),Math.min(minL,dist*.95),1e9); this.L=Math.max(5,this.L);
    this.Lgoal=Math.max(5,Math.max(minL*.9,Math.min(dist*(this.mode==='ground'?.58:.86),clear)));
    const tr=fwd.clone(); tr.y=0; tr.normalize();
    const to=this.anchor.clone().sub(this.pos); const right=new THREE.Vector3().crossVectors(tr,UP);
    this.ropeArm=to.dot(right)>0?-1:1; // -1 => right arm (bones on -x side)
    // the rope always leaves the hand on the anchor's side (sides alternate in findAnchor), so it never crosses behind the body
    this.prevArm=this.ropeArm;
    if(this.mode==='ground'){ this.vel.y+=6.5; this.reel=.7; } else this.reel=.3;
    this.swingDir=new THREE.Vector3(fwd.x,0,fwd.z).normalize();
    this.mode='swing'; this.swingT=0; this.stretchPrev=0; this.events.push('attach'); this.attachKick=1; return true;
  }
  release(jump){ if(this.mode!=='swing')return; const RP=this.P.rope;
    // slingshot: the elastic energy still stored in the stretched web is handed to the body on release
    const d=this.pos.clone().sub(this.anchor); const len=d.length(); const st=Math.max(0,len-this.L);
    const E=.5*(RP.K/this.L)*st*st; // per unit mass (J/kg)
    const boost=Math.min(RP.maxBoost,Math.sqrt(2*E*RP.fling));
    const sp=this.vel.length(); const dirV=sp>1?this.vel.clone().multiplyScalar(1/sp):new THREE.Vector3(0,1,0);
    const dirA=d.multiplyScalar(-1/Math.max(len,1e-3)); // toward anchor = rope recoil direction
    const dirB=dirV.clone().multiplyScalar(.65).addScaledVector(dirA,.35).normalize();
    this.vel.addScaledVector(dirB,boost); this.vel.y+=RP.relUp+(jump?5:0);
    const s2=this.vel.length(); if(s2>RP.vmax) this.vel.multiplyScalar(RP.vmax/s2);
    this.mode='air'; this.airT=0; this.relBoost=boost;
    if(this.vel.y>4 && s2>12){ this.flipT=0; this.flipDur=clamp(1.15-s2*.012,.6,.9); this.flipDir=Math.random()<.25?-1:1; this.flipAxis=Math.random()<.35?(Math.random()<.5?-.5:.5):0; } else this.flipAxis=0; // tuck flip / corkscrew twist
    this.events.push('release'); }
  collide(){
    const p=this.pos, r=.38; const L=this.city.query(p.x-2,p.z-2,p.x+2,p.z+2,this.boxes); let hitWall=null; this.preVn=0;
    for(const k of L){const b=this.city.boxes[k]; const fy=p.y-this.H0+.05, hy=p.y+.75;
      if(p.x>b[0]-r&&p.x<b[3]+r&&p.z>b[2]-r&&p.z<b[5]+r&&hy>b[1]&&fy<b[4]){
        const pen=[p.x-(b[0]-r),(b[3]+r)-p.x,p.z-(b[2]-r),(b[5]+r)-p.z,(b[4])-fy];
        let mi=0; for(let i=1;i<5;i++) if(pen[i]<pen[mi]) mi=i;
        if(mi===4 && this.vel.y<=1){ p.y=b[4]+this.H0; if(this.vel.y<0){this.lastLandV=-this.vel.y; this.vel.y=0;} this.onRoof=true; continue; }
        if(mi===4) mi=pen[0]<pen[1]?0:1;
        const n=new THREE.Vector3(mi===0?-1:mi===1?1:0,0,mi===2?-1:mi===3?1:0);
        p.addScaledVector(n,pen[mi]+.001); const vn=this.vel.dot(n); this.preVn=Math.min(this.preVn,vn); hitWall={n,k};
        if(vn<0){ this.vel.addScaledVector(n,-vn*1.15); this.vel.multiplyScalar(.92); }
      }}
    return hitWall;
  }
  update(dt,I,camYaw){
    // I: {mx,my (move), jump, swing (held), sprint}
    const fwd=new THREE.Vector3(-Math.sin(camYaw),0,-Math.cos(camYaw)), right=new THREE.Vector3(Math.cos(camYaw),0,-Math.sin(camYaw));
    const mv=new THREE.Vector3().addScaledVector(fwd,I.my).addScaledVector(right,I.mx); const mvl=Math.min(1,mv.length()); if(mvl>1e-3)mv.normalize();
    // chained swings: keep the swing button held, tap jump to fling off -> the other hand fires the next web on the way down
    if(I.swing && this.swingLock && this.mode==='air' && this.chainArm && this.airT>this.P.rope.chain && this.vel.y<3){ this.swingLock=false; this.chainNext=true; }
    // t31: the web is a real projectile. It leaves the hand with v = u*WEB_S + hero.vel (the hero's own velocity is added), u solved so the
    // tip intercepts the anchor; the swing only starts when the tip arrives. Relative to the body the tip always flies straight out along u.
    if(I.swing && this.mode!=='swing' && !this.swingLock && !this.webFly){ const vh=this.vel.clone().setY(0); const aim=(this.mode!=='ground'&&vh.lengthSq()>25&&vh.normalize().dot(fwd)>.3)?fwd.clone().lerp(vh,.25).normalize():fwd;
      const h=this.crossHit(); this.chainNext=false; this.chainArm=false; // t37: the anchor is exactly what the crosshair points at
      if(!h){ this.events.push('webmiss'); this.swingLock=true; }
      else { const A=h.point.clone().addScaledVector(h.normal,.05); const h0=(this.hand.lengthSq()>0?this.hand:this.pos).clone(); const R=A.clone().sub(h0), V=this.vel.clone(), S=this.P.webSpeed||220;
        const a=V.lengthSq()-S*S, b=-2*R.dot(V), c=R.lengthSq(); const disc=Math.max(0,b*b-4*a*c); let t=(-b-Math.sqrt(disc))/(2*a); if(!(t>0)) t=(-b+Math.sqrt(disc))/(2*a); if(!(t>0)) t=R.length()/S;
        const u=R.clone().addScaledVector(V,-t).multiplyScalar(1/(S*t)); const vt=u.clone().multiplyScalar(S).add(V);
        this.webFly={h,aim:aim.clone(),tip:h0.clone(),v:vt,u,t:0,T:t,S,vh0:V.clone(),grab:!!h.grab}; this.shootAt(u); this.events.push('webshoot'); } }
    if(this.webFly&&this.webFly.grab){ const W=this.webFly; // t40: grab web - same launch (220 m/s + hero velocity), then homes on the moving body point
      const P=I.swing&&this.npcPoint?this.npcPoint(W.h):null;
      if(!P){ this.webFly=null; if(I.swing){ this.missPt=W.tip.clone(); this.events.push('grabmiss'); this.swingLock=true; } }
      else { W.t+=dt; this.shootT=Math.max(this.shootT||0,.2); const sp=W.v.length(), dd=P.clone().sub(W.tip), L=dd.length();
        if(L<=sp*dt||W.t>1.5){ W.tip.copy(P); this.webFly=null; this.swingLock=true; if(W.t>1.5){ this.missPt=P; this.events.push('grabmiss'); } else { this.grabReq=W.h; this.events.push('grabland'); } }
        else W.tip.addScaledVector(dd,sp*dt/L); } }
    else if(this.webFly){ const W=this.webFly; if(!I.swing||this.mode==='swing'){ this.webFly=null; }
      else { W.t+=dt; W.tip.addScaledVector(W.v,dt); this.shootT=Math.max(this.shootT||0,.2);
        if(W.t>=W.T){ this.webFly=null; const ok=this.attach(W.aim,false,W.h); if(!ok) this.swingLock=true; } } }
    if(!I.swing){ this.swingLock=false; if(this.mode==='swing') this.release(false); }
    if(I.zip && this.mode!=='zip') this.startZip(I.zipDir||fwd);
    if(I.jump){ if(this.mode==='ground'&&this.landT<=0){ this.trigger('jumpS'); this.vel.y=I.sprint?8.7:7.5; /* same apex as before at g=15.7 */ if(this.ride){ this.vel.x+=this.lastRideVel.x; this.vel.z+=this.lastRideVel.z; } this.mode='air'; this.airT=0; this.events.push('jump'); } else if(this.mode==='swing'){ this.release(true); this.swingLock=true; this.chainArm=true; } }
    // vehicles near the hero (OBB colliders) + riding: carry the hero with the car he stands on
    this.nearVeh.length=0; const VS=this.vehSrc&&this.vehSrc.vehicles;
    if(VS) for(const v of VS){ const dx=v.root.position.x-this.pos.x, dz=v.root.position.z-this.pos.z; if(dx*dx+dz*dz<225 && this.pos.y<v.root.position.y+v.T.H+12) this.nearVeh.push(v); }
    this.rideVel.set(0,0,0); this.groundVeh=null; if(this.mode!=='ground') this.ride=null;
    if(this.ride && this.mode==='ground' && this.nearVeh.includes(this.ride.v)){ const R=this.ride, v=R.v, y=v.root.rotation.y, c=Math.cos(y), sn=Math.sin(y);
      const nx=v.root.position.x+R.lx*c+R.lz*sn, nz=v.root.position.z-R.lx*sn+R.lz*c;
      this.rideVel.set((nx-this.pos.x)/Math.max(dt,1e-4),0,(nz-this.pos.z)/Math.max(dt,1e-4));
      if(this.rideVel.lengthSq()<900){ this.pos.x=nx; this.pos.z=nz; this.yaw+=y-R.yaw; } else this.rideVel.set(0,0,0); }
    const n=4, h=dt/n;
    for(let s=0;s<n;s++){
      const p=this.pos, v=this.vel;
      if(this.mode==='zip'){ this.stepZip(h); if(this.mode==='zip') continue; }
      if(this.mode==='climb'){ this.stepClimb(h,I,mv,mvl); if(this.mode==='climb') continue; }
      if(this.mode==='ground'){
        const sp=(I.sprint?13:6.5)*mvl; const tx=mv.x*sp, tz=mv.z*sp; const k=damp(this.landT>0?2:9,h);
        v.x+=(tx-v.x)*k; v.z+=(tz-v.z)*k; v.y=0;
        p.x+=v.x*h; p.z+=v.z*h;
        const sup=this.support(p.x,p.z,p.y-this.H0); this.groundVeh=this.supVeh;
        if(p.y-this.H0>sup+.5){ this.mode='air'; this.airT=0; } else p.y+= (sup+this.H0-p.y)*damp(30,h);
      } else {
        v.y-=this.G*h;
        const sp=v.length(); v.addScaledVector(v,-this.P.drag*sp*h);
        const ac=this.mode==='swing'?4+1.2*this.wBoth:7; v.addScaledVector(mv,ac*mvl*h);
        p.addScaledVector(v,h);
        if(this.mode==='swing'){
          const RP=this.P.rope;
          // rest length: reel in after attach, W pumps (shortens), S pays out
          if(this.reel>0){ this.reel-=h; this.L+=(this.Lgoal-this.L)*damp(5,h); }
          else if(I.my>0.5) this.L=Math.max(6,this.L-RP.pump*h); else if(I.my<-0.5) this.L=Math.min(110,this.L+4*h);
          const d=p.clone().sub(this.anchor); const len=d.length(); d.multiplyScalar(1/Math.max(len,1e-4));
          const st=len-this.L;
          // Hooke spring-damper rubber rope (pulls only). k scales 1/L like a real elastic cord (EA/L).
          const k=RP.K*(1+.12*this.wBoth)/this.L, c=2*RP.zeta*(1+.15*this.wBoth)*Math.sqrt(k); const vr=v.dot(d);
          let a=0; if(st>0){ a=k*st+c*vr; if(a<0) a=0; v.addScaledVector(d,-a*h);
            // keep the swing plane running down the street: cancel part of the rope's sideways (horizontal, across-travel) pull
            const sd=this.swingDir; if(sd){ const lx=-sd.z, lz=sd.x; const cl=-(d.x*lx+d.z*lz)*a; const kk=this.P.rope.lat; v.x-=lx*cl*kk*h; v.z-=lz*cl*kk*h; } }
          this.tension=a; this.stretch=Math.max(0,st)/this.L;
          // hard limit: cord can't stretch beyond maxS -> rebounds (restitution) instead of passing through
          const Lmax=this.L*(1+RP.maxS); if(len>Lmax){ p.copy(this.anchor).addScaledVector(d,Lmax); const vr2=v.dot(d); if(vr2>0) v.addScaledVector(d,-vr2*(1+RP.rest)); this.events.push('snap'); }
          if(this.anchor.distanceTo(p)>150) this.release(false);
          // steering assist: look ahead along the horizontal velocity; if a facade is close, push the swing plane away
          // from it (game feel, like the big swing games) so he carves along the street instead of slamming walls
          if(s===0){ const hv=this.tmpHV||(this.tmpHV=new THREE.Vector3()); hv.set(v.x,0,v.z); const hs2=hv.length();
            if(hs2>4){ hv.multiplyScalar(1/hs2); const look=Math.min(16,4+hs2*.45); const w=this.city.raycast(p,hv,look);
              if(w && w.normal.y===0){ const k=1-w.t/look; this.assistN=w.normal; this.assistK=k; } else this.assistK=0; } else this.assistK=0; }
          if(this.assistK>0){ const n=this.assistN; const vn=v.x*n.x+v.z*n.z; const a=this.P.rope.assist*this.assistK*(vn<0?1:.3);
            v.x+=n.x*a*h; v.z+=n.z*a*h; }
        }
        const sup=this.support(p.x,p.z,p.y-this.H0); if(p.y-this.H0<=sup+.05) this.groundVeh=this.supVeh;
        if(p.y-this.H0<=sup && v.y<=0){ p.y=sup+this.H0; this.lastLandV=-v.y; if(this.mode==='swing'){ this.mode='ground'; this.events.push('touch'); }
          else { this.mode='ground'; this.events.push('land'); }
          this.onLand(); v.y=0; }
      }
      this.onRoof=false; const w=this.collide(); if(this.nearVeh.length){ const vh=this.collideVehicles(); if(vh&&this.mode!=='ground') this.events.push('vehbump'); }
      if(this.onRoof && (this.mode==='air'||this.mode==='zip')){ this.mode='ground'; this.onLand(); this.events.push('land'); }
      // hitting a facade bounces/slides off (collide() reflects the velocity); it never sticks
      if(w && (this.mode==='ground'||this.mode==='air') && I.sprint && mvl>.3 && mv.dot(w.n)<-.5 && !(this.climbCD>0) && this.climbOK(w)) this.enterClimb(w); // no instant re-grab right after a push-off/let-go
      else if(w && (this.mode==='air'||this.mode==='swing') && this.preVn<-6) { this.events.push('wallhit'); this.impactT=.2; }
      if(w && this.mode==='swing' && this.vel.length()<3 && this.pos.y<this.anchor.y-2){} 
    }
    // grip: one hand (alternating L/R with the anchor side) or both hands on the same line.
    // both: hard yank right after a long attach, a very taut pull (>5.3 g for .12 s), a big stretch >30% (slingshot), holding W to pump/reel,
    // or the player holds C. Back to one hand once the load is easy again for .6 s (hysteresis, no flicker).
    if(this.mode==='swing'){ const g=this.G; const hard=this.tension>5.3*g||this.stretch>.3||(this.reel>0&&this.attachDist>45)||I.my>.5; // thresholds ~ p90 of a normal swing
      this.bothT=hard?Math.min(this.bothT+dt,.3):Math.max(this.bothT-dt*.5,0); // enter after .12 s of hard load, leave ~.6 s after it eases
      let both=this.grip===2?(this.bothT>0||I.grip2):(this.bothT>=.12||I.grip2);
      if(this.forceGrip!=null) both=this.forceGrip===2;
      const want=both?2:this.ropeArm; if(want===2&&this.grip!==2) this.events.push('grip2'); this.grip=want;
      if(this.forceGrip===1||this.forceGrip===-1) this.ropeArm=this.forceGrip;
      this.wBoth+=((this.grip===2?1:0)-this.wBoth)*damp(9,dt); } else { this.grip=this.ropeArm; this.wBoth*=Math.exp(-10*dt); this.bothT=0; }
    if(this.mode==='swing'){ const sv=(this.stretch-(this.stretchPrev||0))/Math.max(dt,1e-4); if(this.stretchVel>0&&sv<=0&&this.stretch>.1) this.events.push('bounce'); this.stretchVel=sv; this.stretchPrev=this.stretch; this.swingT+=dt; } else { this.tension*=Math.exp(-8*dt); this.stretch=0; }
    // record the hero's spot in the car's frame so next frame he moves with it
    if(this.mode==='ground' && this.groundVeh){ const v=this.groundVeh, y=v.root.rotation.y, c=Math.cos(y), sn=Math.sin(y), dx=this.pos.x-v.root.position.x, dz=this.pos.z-v.root.position.z;
      if(!this.ride||this.ride.v!==v){ if(this.mode==='ground') this.events.push('carland'); }
      this.ride={v,lx:dx*c-dz*sn,lz:dx*sn+dz*c,yaw:y}; this.lastRideVel.copy(this.rideVel); } else if(this.mode==='ground'){ this.ride=null; this.lastRideVel.set(0,0,0); }
    this.onCar=!!(this.ride&&this.mode==='ground');
    this.impactT=Math.max(0,this.impactT-dt); this.wallT+=dt; this.climbCD=Math.max(0,(this.climbCD||0)-dt);
    this.flipT+=dt; this.attachKick=Math.max(0,this.attachKick-dt*3);
    this.landT=Math.max(0,this.landT-dt); this.airT+=dt; this.shootT=Math.max(0,this.shootT-dt);
    this.speed=this.vel.length();
    this.animate(dt,mv,mvl,fwd);
  }
  shootAt(dir){ this.shootT=.4; this.shootDir.copy(dir).normalize(); const r=new THREE.Vector3().crossVectors(new THREE.Vector3(Math.sin(this.yaw),0,Math.cos(this.yaw)),UP); this.shootArm=dir.dot(r)>0?-1:1; }
  animate(dt,mv,mvl,fwd){
    const v=this.vel; const hs=Math.hypot(v.x,v.z); const B=this.B;
    // facing
    if(this.mode==='ground'){ if(hs>.5){ const ty=Math.atan2(v.x,v.z); this.yaw=lerpAng(this.yaw,ty,damp(12,dt)); } }
    else if(hs>1 && this.mode!=='climb') this.yaw=lerpAng(this.yaw,Math.atan2(v.x,v.z),damp(5,dt));
    if(this.fp && this.mode!=='swing' && this.fpYaw!==undefined) this.yaw=this.fpYaw;
    else if(this.grabPose&&this.mode==='ground'){ const d=this.grabPose.target.clone().sub(this.pos); if(d.x*d.x+d.z*d.z>.25) this.yaw=lerpAng(this.yaw,Math.atan2(d.x,d.z),damp(10,dt)); } // t45: face what's on the web
    const target=new THREE.Quaternion();
    if(this.mode==='swing'||this.mode==='zip'){
      // lean into the arc: body axis follows the rope, more so under tension
      const up=this.anchor.clone().sub(this.pos).normalize(); const tk=this.mode==='zip'?1:clamp(this.tension/30,0,1); const upB=UP.clone().lerp(up,this.mode==='zip'?.35:.72+.25*tk).normalize();
      let f=v.clone(); f.addScaledVector(upB,-f.dot(upB)); if(f.lengthSq()<1e-4) f.set(Math.sin(this.yaw),0,Math.cos(this.yaw)); f.normalize();
      const x=new THREE.Vector3().crossVectors(upB,f).normalize(); target.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,upB,f));
    } else {
      const lean= this.mode==='ground'? clamp(hs/13,0,1)*.16 : this.mode==='climb'? 0 : clamp(-v.y/30,-.3,.5); // climb: body stays vertical (world up), chest to the wall
      target.setFromEuler(new THREE.Euler(lean,this.yaw,0,'YXZ'));
    }
    this.qRoot.slerp(target,damp(this.mode==='swing'?7:12,dt));
    this.root.quaternion.copy(this.qRoot); this.root.position.copy(this.pos);
    // release somersault / twist (on top of the smoothed orientation so the 360° isn't slerped away)
    const fk=this.mode==='air'&&this.flipT<this.flipDur? this.flipT/this.flipDur : -1;
    if(fk>=0){ const e=fk<.5? 2*fk*fk : 1-Math.pow(-2*fk+2,2)/2; this.root.rotateX(this.flipDir*e*Math.PI*2); if(this.flipAxis) this.root.rotateY(this.flipAxis*e*Math.PI*2); }
    // ---------- base layer: clip blend tree ----------
    const T={}; const A=this.act; let sh=this.shot; if(sh){ this.shotT+=dt; const a=A[sh]; if(!a.isRunning()||this.shotT>a.getClip().duration/Math.max(a.timeScale,.01)-.05){ this.shot=sh=null; } }
    if(this.mode==='ground'){
      if(sh==='land'||sh==='roll'||sh==='hland'||sh==='climb') T[sh]=1;
      else { const s=hs; // idle -> walk -> jog -> sprint, phase-locked so the feet stay in step while blending
        if(s<.35) T.idle=1; else if(s<2.4){ const k=(s-.35)/2.05; T.idle=1-Math.min(1,k*2); T.walk=1-T.idle; }
        else if(s<7){ const k=clamp((s-2.4)/2.6,0,1); T.walk=1-k; T.jog=k; } else { const k=clamp((s-7)/4,0,1); T.jog=1-k; T.sprint=k; }
        const stride=s<2.4?1.45:s<7?2.5:3.6*(1+Math.max(0,s-10)/9); this.phase=(this.phase+dt*s/stride)%1;
        for(const k of ['walk','jog','sprint']) A[k].time=this.phase*A[k].getClip().duration; }
      if(this.onCar && hs<.35 && !sh){ T.idle=.4; T.crouch=.6; } // surfing a moving car: low, wide stance
    } else if(this.mode==='air'){
      if(sh==='jumpS'&&this.airT<.4) T.jumpS=1; else if(v.y<-2){ const k=clamp((-v.y-2)/12,0,1); T.fall=k; T.air=1-k; A.fall.timeScale=.7+clamp(-v.y/20,0,1.6); } else T.air=1; // fall pose ramps in with the growing fall speed
    } else if(this.mode==='climb'){ T.idle=1; } // upright; hands/feet placed on the facade by IK below
    else { T.air=1; } // swing / zip base pose; IK layer does the rest
    const kb=damp(this.mode==='swing'?8:11,dt); for(const k in A){ this.w[k]+=((T[k]||0)-this.w[k])*kb; A[k].setEffectiveWeight(this.w[k]); }
    this.ch.mixer.update(dt);
    this.root.updateMatrixWorld(true);
    // ---------- procedural layer (world-space IK; independent of bone axes) ----------
    const R=this.root.quaternion; const Lv=(x,y,z)=>new THREE.Vector3(x,y,z).applyQuaternion(R);
    const X=Lv(1,0,0);
    this.wSwing+=((this.mode==='swing'?1:0)-this.wSwing)*damp(9,dt); this.wTuck+=(((fk>=0)?Math.sin(Math.PI*Math.min(1,fk*1.15)):0)-this.wTuck)*damp(18,dt);
    if(this.wSwing>.02){ const w=this.wSwing;
      const sp=clamp(hs/25,0,1); const tk=clamp((this.tension-this.G)/28,0,1); const sv=clamp(this.stretchVel*3,-1,1);
      const ql=this.qRoot.clone().invert(); const lv=v.clone().applyQuaternion(ql); const fz=clamp(lv.z/22,-1,1), fy=clamp(lv.y/18,-1,1);
      const rd=this.pos.clone().sub(this.anchor).normalize(); const ang=Math.acos(clamp(-rd.y,-1,1)); // 0 = hanging straight down
      const tuck=Math.max(tk*.8,Math.max(0,sv)*.55)*(1-this.wTuck);
      const pike=clamp((ang-.75)/.6,0,1)*clamp(1-Math.abs(v.y)/9,0,1); // near the top of the arc: legs forward, hips folded
      const kick=clamp(1-ang/.55,0,1)*sp; // bottom of the arc at speed: lead leg kicks through
      const arc=(-.32*fz*(1-pike)+.38*tuck+.62*pike)*w; for(const b of [B.spine_01,B.spine_02,B.spine_03]) rotAxis(b,X,arc/3);
      rotAxis(B.neck_01,X,(-.3*tuck+.15*fz-.25*fy)*w*.6);
      const lead=this.ropeArm; const t=performance.now()*.001;
      for(const sd of [1,-1]){ const th=sd>0?B.thigh_l:B.thigh_r, ca=sd>0?B.calf_l:B.calf_r, ft=sd>0?B.foot_l:B.foot_r;
        const o=new THREE.Vector3(sd*.12,-.86,-.04);
        o.z+=-.36*fz*(1-pike); o.y+=.1*Math.abs(fz);
        o.y+=.44*tuck*(sd===lead?1:.75); o.z+=.32*tuck;
        o.z+=.72*pike; o.y+=.48*pike*(sd===lead?1:.85);
        const ks=sd===lead?1:-.55; o.z+=.48*kick*ks; o.y+=.18*kick*Math.max(0,ks);
        o.x+=sd*.05*Math.sin(t*2.1+sd); o.y+=.03*Math.sin(t*3+sd*1.3);
        const tgt=wpos(th,new THREE.Vector3()).add(Lv(o.x,o.y,o.z)); ik2(th,ca,ft,tgt,Lv(0,.15,1),w); }
      // rope arm reaches along the web (elbow flexes with load / reeling); free arm balances
      const ra=lead>0?[B.upperarm_l,B.lowerarm_l,B.hand_l]:[B.upperarm_r,B.lowerarm_r,B.hand_r], fa=lead>0?[B.upperarm_r,B.lowerarm_r,B.hand_r]:[B.upperarm_l,B.lowerarm_l,B.hand_l];
      const shp=wpos(ra[0],new THREE.Vector3()); const pull=clamp(.12+(this.tension-this.G)/50+(this.reel>0?.3:0),0,.6);
      ik2(ra[0],ra[1],ra[2],shp.clone().add(this.anchor.clone().sub(shp).normalize().multiplyScalar(.56*(1-.38*pull))),Lv(0,-.5,-1),w);
      const fs=-lead, shf=wpos(fa[0],new THREE.Vector3());
      const freeT=shf.clone().add(Lv(fs*.42,-.12+.34*sp-.3*tuck+.1*Math.sin(t*2.7),-.22*sp+.25*tuck+.08*Math.sin(t*1.9)).normalize().multiplyScalar(.5));
      const wb=this.wBoth;
      if(wb>.01){ // two hands on one line: the lead hand on top, the other hand just below on the same rope, centred in front of the chest
        const mid=shp.clone().add(shf).multiplyScalar(.5); const rd2=this.anchor.clone().sub(mid).normalize();
        const gp=mid.clone().addScaledVector(rd2,.5*(1-.3*pull)); const top=gp.clone().addScaledVector(rd2,.07), low=gp.clone().addScaledVector(rd2,-.07);
        const leadT=shp.clone().add(this.anchor.clone().sub(shp).normalize().multiplyScalar(.56*(1-.38*pull)));
        ik2(ra[0],ra[1],ra[2],leadT.lerp(top,wb),Lv(lead*.3,-.6,-1),w);
        ik2(fa[0],fa[1],fa[2],freeT.lerp(low,wb),Lv(fs*.3,-.6,-1),w);
      } else ik2(fa[0],fa[1],fa[2],freeT,Lv(0,-1,-.4),w);
      if(this.attachKick>0){ for(const b of [B.spine_02,B.spine_03]) rotAxis(b,X,.22*this.attachKick); }
    }
    if(this.wTuck>.02){ const w=this.wTuck; // tight tuck during somersaults: knees to chest, hands grab the shins
      for(const sd of [1,-1]){ const th=sd>0?B.thigh_l:B.thigh_r, ca=sd>0?B.calf_l:B.calf_r, ft=sd>0?B.foot_l:B.foot_r;
        ik2(th,ca,ft,wpos(th,new THREE.Vector3()).add(Lv(sd*.12,-.3,.3)),Lv(0,.4,1),w);
        const ua=sd>0?B.upperarm_l:B.upperarm_r, la=sd>0?B.lowerarm_l:B.lowerarm_r, hd=sd>0?B.hand_l:B.hand_r;
        ik2(ua,la,hd,wpos(th,new THREE.Vector3()).add(Lv(sd*.16,-.12,.4)),Lv(sd*.6,-.2,-1),w); }
      for(const b of [B.spine_01,B.spine_02,B.spine_03]) rotAxis(b,X,.22*w); rotAxis(B.neck_01,X,.35*w); }
    if(this.mode==='zip'){ const ra=[B.upperarm_r,B.lowerarm_r,B.hand_r], la=[B.upperarm_l,B.lowerarm_l,B.hand_l]; const d=this.anchor.clone().sub(this.pos).normalize();
      for(const a of [ra,la]){ const s0=wpos(a[0],new THREE.Vector3()); ik2(a[0],a[1],a[2],s0.add(d.clone().multiplyScalar(.5)),Lv(0,-1,-.3),1); }
      for(const sd of [1,-1]){ const th=sd>0?B.thigh_l:B.thigh_r; ik2(th,sd>0?B.calf_l:B.calf_r,sd>0?B.foot_l:B.foot_r,wpos(th,new THREE.Vector3()).add(Lv(sd*.1,-.7,sd>0?.2:-.25)),Lv(0,0,1),1); } }
    if(this.mode==='climb') this.climbPose(dt,B,Lv,X);
    // shooting arm aims at the target
    if(this.shootT>0){ const k=clamp(this.shootT/.1,0,1); const a=this.shootArm>0?[B.upperarm_l,B.lowerarm_l,B.hand_l]:[B.upperarm_r,B.lowerarm_r,B.hand_r];
      const s0=wpos(a[0],new THREE.Vector3()); ik2(a[0],a[1],a[2],s0.add(this.shootDir.clone().multiplyScalar(.6)),Lv(0,-1,-.2),k); }
    // t45 web-grab body: brace + lean back and haul with both hands while holding; on 패대기/throw wind up (twist away, hands to the hip) then heave through (twist, lunge, arms whip out)
    { const gp=this.grabPose; this.wGrab=(this.wGrab||0)+((gp&&this.mode!=='climb'&&this.mode!=='swing'?1:0)-(this.wGrab||0))*damp(10,dt);
      if(gp&&this.wGrab>.02){ const w=this.wGrab, Yw=Lv(0,1,0), ph=gp.phase;
        const wind=gp.throwing?(gp.veh?(ph<.5?ph/.5:Math.max(0,1-(ph-.5)/.12)):Math.sin(Math.PI*clamp(ph/.4,0,1))):0;
        const heave=gp.throwing?(gp.veh?(ph>.5?Math.sin(Math.PI*clamp((ph-.5)/.5*.85+.15,0,1)):0):(ph>.4?Math.sin(Math.PI*clamp((ph-.4)/.6,0,1)):0)):0;
        this.grabWind=wind; this.grabHeave=heave;
        const lean=(.16+.2*gp.load)*(1-heave)+.3*wind-.5*heave, twist=.6*wind-.8*heave;
        for(const b of [B.spine_01,B.spine_02,B.spine_03]){ rotAxis(b,X,-lean*w/3); rotAxis(b,Yw,twist*w/3); }
        rotAxis(B.neck_01,X,(lean*.4)*w); rotAxis(B.neck_01,Yw,-twist*.5*w);
        const ra=this.shootArm>0?[B.upperarm_l,B.lowerarm_l,B.hand_l]:[B.upperarm_r,B.lowerarm_r,B.hand_r], fa=this.shootArm>0?[B.upperarm_r,B.lowerarm_r,B.hand_r]:[B.upperarm_l,B.lowerarm_l,B.hand_l];
        const s1=wpos(ra[0],new THREE.Vector3()), s2=wpos(fa[0],new THREE.Vector3()), mid=s1.clone().add(s2).multiplyScalar(.5);
        const rd=gp.target.clone().sub(mid).normalize(); const sd=this.shootArm>0?1:-1;
        const haul=mid.clone().addScaledVector(rd,.42-.16*gp.load).add(Lv(0,-.12,0));            // hands on the line in front of the chest, hauling
        const hip=gp.veh?mid.clone().add(Lv(-sd*.08,.62,-.12)).addScaledVector(rd,.12):mid.clone().add(Lv(-sd*.3,-.42,-.05)).addScaledVector(rd,.15); // car: hauled up overhead; person: wound up at the hip
        const out=mid.clone().addScaledVector(rd.clone().add(Lv(0,gp.veh?-.35:.45,0)).normalize(),.62);       // car: snapped down-and-forward; person: whipped out and up
        const hp=haul.clone().lerp(hip,wind).lerp(out,heave);
        ik2(ra[0],ra[1],ra[2],hp.clone().addScaledVector(rd,.05),Lv(sd*.3,-.7,-1),w); ik2(fa[0],fa[1],fa[2],hp.clone().addScaledVector(rd,-.06).add(Lv(0,-.03,0)),Lv(-sd*.3,-.7,-1),w);
        if(this.mode==='ground'){ for(const k of [1,-1]){ const th=k>0?B.thigh_l:B.thigh_r, ca=k>0?B.calf_l:B.calf_r, ft=k>0?B.foot_l:B.foot_r; const front=k===sd;
            const o=new THREE.Vector3(k*.17,front?-.8:-.78,front?.34+.18*heave-.08*wind:-.36+.12*heave);
            ik2(th,ca,ft,wpos(th,new THREE.Vector3()).add(Lv(o.x,o.y,o.z)),Lv(0,.1,1),w); } } } }
    this.handWorld(this.mode==='swing'||this.mode==='zip'?this.ropeArm:this.shootArm,this.hand); this.handWorld(-this.ropeArm,this.hand2); // rope leaves the lead hand; in a two-hand grip the other hand holds just below it
    wpos(B.Head,this.headPos);
  }
  // Free-climb gait. Every limb holds a world-space spot on the facade plane and stays planted while the body rises.
  // Diagonal pairs re-grip in turn (pair 0 = left hand + right foot, pair 1 = right hand + left foot), never both pairs at once,
  // so the hands and feet carrying the weight are always on the wall. Paused = all four planted.
  climbPose(dt,B,Lv,X){
    const n=this.climbN, p=this.pos, tv=new THREE.Vector3(-n.z,0,n.x); const lat0=p.x*tv.x+p.z*tv.z;
    const sgnL=Math.sign(Lv(1,0,0).dot(tv))||1; // hero-left (+x bones) along tv
    const LIM=[{k:'lh',sd:1,hand:1,pair:0},{k:'rf',sd:-1,hand:0,pair:0},{k:'rh',sd:-1,hand:1,pair:1},{k:'lf',sd:1,hand:0,pair:1}];
    const REST={h:[.52,.88,.24],f:[-.64,-.32,.17]}; // [low limit, step-to height] relative to the pelvis; lateral offset
    this.climbClock=(this.climbClock||0)+dt; const now=this.climbClock;
    if(!this.holds){ this.holds={}; for(const L of LIM){ const r=L.hand?REST.h:REST.f; const hi=L.pair===0;
      this.holds[L.k]={y:p.y+(hi?r[1]:(r[0]+r[1])/2),l:lat0+L.sd*sgnL*r[2],mv:null}; } this.climbPair=-1; }
    const H=this.holds; const vy=this.vel.y, vl=this.vel.x*tv.x+this.vel.z*tv.z;
    const moving=LIM.some(L=>H[L.k].mv);
    if(!moving){ // pick the pair whose planted limbs have fallen furthest behind
      let best=-1, worst=0;
      for(const pr of [0,1]){ let need=0; for(const L of LIM){ if(L.pair!==pr) continue; const r=L.hand?REST.h:REST.f, h=H[L.k];
          need=Math.max(need,(r[0]-(h.y-p.y))*4,((h.y-p.y)-(r[1]+.1))*4, Math.abs(h.l-(lat0+L.sd*sgnL*r[2]))-.16); }
        if(need>worst+(pr===this.climbPair?.05:0)){ worst=need; best=pr; } }
      // paused on the wall: once still for .25 s, re-grip one pair at a time into a balanced 4-point rest (feet level under the hips)
      this.climbStill=Math.hypot(vy,vl)<.05?(this.climbStill||0)+dt:0;
      if(!(best>=0&&worst>0) && this.climbStill>.25){ const SET={lh:.80,rf:-.54,rh:.70,lf:-.50};
        for(const pr of [0,1]){ if(LIM.some(L=>L.pair===pr&&Math.abs(H[L.k].y-(p.y+SET[L.k]))>.06)){
          for(const L of LIM){ if(L.pair!==pr) continue; const r=L.hand?REST.h:REST.f, h=H[L.k]; h.mv={t0:now,dur:.35,y0:h.y,l0:h.l,y1:p.y+SET[L.k],l1:lat0+L.sd*sgnL*r[2]}; }
          break; } } }
      if(best>=0 && worst>0){ this.climbPair=best; const dur=.3;
        for(const L of LIM){ if(L.pair!==best) continue; const r=L.hand?REST.h:REST.f, h=H[L.k];
          h.mv={t0:now,dur,y0:h.y,l0:h.l,y1:p.y+(vy<-.05?r[0]+.04:r[1])+vy*dur*.5,l1:lat0+L.sd*sgnL*r[2]+vl*dur*1.2}; } } }
    for(const L of LIM){ const h=H[L.k]; let off=0;
      if(h.mv){ const u=clamp((now-h.mv.t0)/h.mv.dur,0,1), e=u*u*(3-2*u); h.y=h.mv.y0+(h.mv.y1-h.mv.y0)*e; h.l=h.mv.l0+(h.mv.l1-h.mv.l0)*e; off=Math.sin(Math.PI*u)*.06; if(u>=1) h.mv=null; }
      const P=p.clone().addScaledVector(tv,h.l-lat0); P.y=h.y; this.toWall(P).addScaledVector(n,(L.hand?.07:.12)+off);
      h.P=P; h.on=!h.mv; }
    // slight chest-to-wall pitch, head up toward the next holds
    for(const b of [B.spine_02,B.spine_03]) rotAxis(b,X,.05);
    const into=n.clone().negate();
    for(const L of LIM){ const sd=L.sd, P=H[L.k].P;
      if(L.hand){ const a=sd>0?[B.upperarm_l,B.lowerarm_l,B.hand_l]:[B.upperarm_r,B.lowerarm_r,B.hand_r];
        ik2(a[0],a[1],a[2],P,Lv(sd*.9,-1,-.15),1); // elbows down and out
        const fm=sd>0?(B.middle_01_l||B.middle_02_l):(B.middle_01_r||B.middle_02_r); if(fm) aimBone(a[2],fm,UP.clone().multiplyScalar(.8).addScaledVector(into,.45),1); // fingers up the wall, palm on it
      } else { const th=sd>0?B.thigh_l:B.thigh_r, ca=sd>0?B.calf_l:B.calf_r, ft=sd>0?B.foot_l:B.foot_r;
        ik2(th,ca,ft,P,Lv(sd*.45,.1,0).addScaledVector(into,.9),1); // knees bend out and toward the wall
        const ball=sd>0?B.ball_l:B.ball_r; if(ball) aimBone(ft,ball,into.clone().multiplyScalar(.85).add(new THREE.Vector3(0,-.35,0)),1); } } // toes pressed into the facade
    for(const [b,q] of this.fingerBind) b.quaternion.slerp(q,.8); // open hands, palms/fingers flat on the facade (slight curl kept)
    rotAxis(B.neck_01,X,-.3);
  }
  shoulderWorld(side){ return wpos(side>0?this.B.upperarm_l:this.B.upperarm_r,new THREE.Vector3()); }
  handWorld(side,out){ const b=side>0?this.B.hand_l:this.B.hand_r; b.updateMatrixWorld(true); const m=side>0?this.B.middle_02_l:this.B.middle_02_r; return m? wpos(m,out) : wpos(b,out); }
  setFP(on){ this.fp=on; this.B.Head.scale.setScalar(on?0.001:1); }
}
function vehLocal(v,x,z){ const y=v.root.rotation.y, c=Math.cos(y), s=Math.sin(y); const dx=x-v.root.position.x, dz=z-v.root.position.z; return {x:dx*c-dz*s, z:dx*s+dz*c}; }
function vehTop(v,lz){ const T=v.T; if(T.top){ let h=.9; for(const [a,b,y] of T.top) if(lz>=a&&lz<=b) h=Math.max(h,y); return h; } return T.H-.05; }
function lerpAng(a,b,t){let d=b-a;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return a+d*t;}
