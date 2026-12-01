// t40: web GRAB. The crosshair web can bind a person or a vehicle; while the web button is held the target stays bound and
// the hero's web pulls it toward a hold point on the crosshair line (look around = whip it, slam key = 패대기),
// letting go throws it with whatever velocity it has. One force model for everything: the web pulls with at most F_CAP
// (the hero's web strength), so acceleration = F/m and heavy vehicles barely move. Vehicles are rigid boxes with corner
// contacts + tyre friction (they can lift, skid and tumble only when F/m allows), people are a point mass + body axis
// (dangle, get dragged, tumble, lie down, get up). Thrown bodies collide with buildings, vehicles and (via peds.separate) people.
import * as THREE from 'three';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const Y=new THREE.Vector3(0,1,0);
// real-world-ish curb masses (kg)
export const MASS={hatch:1250,sedan:1500,ev:1800,wagon:1600,taxi:1550,taxi2:1650,police:1900,suv:2000,minivan:2100,pickup:2300,van:3000,truck:7500,bus:13000};
export function makeGrab({npcs,city,hero,web,P}){
  const G=P.grab={F:10000,Fmax:22000,vehPerp:.3,airK:.8,slamK:1.5,Fpull:16000,vReel:5,Fthrow:36000,throwExp:.5,wind:.5,heave:.3,liftH:3.0,liftExp:2.2,liftMax:3.5,liftW:8,vThrow:10,vExp:.9,slamDown:1,hurlK:1.4,airThrow:.3,scrubA:.3,scrubS:.6,mHero:1500,heroAcc:25,omega:7,zeta:.8,reel:6,aMax:60,vMax:14,blend:.35,...(P.grab||{})};
  const X=npcs.X; const g=9.81;
  let cur=null; // bound target
  const bodies=[]; // vehicles / peds currently simulated (bound or thrown)
  const stats={peakF:0,peakDv:0,peakV:0,maxH:0,maxTilt:0,v0:new THREE.Vector3(),slams:0,impacts:[]};
  const tD=new THREE.Vector3(), tE=new THREE.Vector3(), tA=new THREE.Vector3(), tB=new THREE.Vector3(), tC=new THREE.Vector3(), tQ=new THREE.Quaternion(), tM=new THREE.Matrix4(), tM3=new THREE.Matrix3();
  const vmass=v=>MASS[v.type]||1800;
  // ---------- target point lookup (used by the web projectile while it flies) ----------
  function pointOf(h,out=new THREE.Vector3()){ const n=h.npc; if(!n) return null;
    if(n.kind==='veh'){ n.root.updateMatrixWorld(true); return out.copy(h.local).applyMatrix4(n.root.matrixWorld); }
    if(n.kind==='crowd'){ if(!n.alive) return null; return out.copy(n.pos).setY(n.pos.y+h.ly); }
    if(n.state==='reserve') return null; if(n.gb) return out.copy(n.gb.c).addScaledVector(n.gb.axis,n.gb.along);
    return out.copy(n.root.position).setY(n.root.position.y+h.ly); }
  // ---------- vehicle rigid body ----------
  function vehBody(v){ if(v.gb) return v.gb; const T=v.T, m=vmass(v);
    X.detach(v); const wasParked=v.state==='parked'; if(wasParked&&!v.home) v.home={x:v.root.position.x,z:v.root.position.z,y:v.root.rotation.y};
    v.root.updateMatrixWorld(true); const q=v.root.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(v.body.rotation)); // exact current pose (lane car, parked car or tumbled wreck)
    v.body.rotation.set(0,0,0); v.pitch=v.roll=0; v.root.quaternion.copy(q);
    const ch=T.H*.42; const fw=new THREE.Vector3(0,0,1).applyQuaternion(q);
    const sp=(v.state==='drive'||v.state==='slowed')?v.speed:(v.state==='stopping'?v.vf:0);
    const b={kind:'veh',v,m,ch,c:v.root.position.clone().addScaledVector(Y.clone().applyQuaternion(q),ch),vel:fw.multiplyScalar(sp),q,w:new THREE.Vector3(),
      I:new THREE.Vector3(m/12*(T.H*T.H+T.L*T.L),m/12*(T.W*T.W+T.L*T.L),m/12*(T.W*T.W+T.H*T.H)),rest:0,age:0,held:false,maxTilt:0,maxH:0,v0:null};
    v.gb=b; v.phys=true; v.state='held'; v.speed=0; bodies.push(b); return b; }
  const corners=[]; for(const sx of [-1,1]) for(const sy of [0,1]) for(const sz of [-1,1]) corners.push([sx,sy,sz]);
  function invI(b,out){ // world inverse inertia applied to vector 'out' (in place)
    tQ.copy(b.q).invert(); out.applyQuaternion(tQ); out.x/=b.I.x; out.y/=b.I.y; out.z/=b.I.z; return out.applyQuaternion(b.q); }
  function stepVeh(b,h,F,Fp){ const v=b.v, T=v.T, m=b.m; const fA=new THREE.Vector3(0,-m*g,0), tq=new THREE.Vector3();
    if(F){ fA.add(F); tB.subVectors(Fp,b.c); tq.addScaledVector(tC.crossVectors(tB,F),.55); }
    const up=Y.clone().applyQuaternion(b.q), fw=new THREE.Vector3(0,0,1).applyQuaternion(b.q); const upright=up.y>.7;
    const kn=m*g/(4*.04), cn=2*.6*Math.sqrt(kn*m/4); let contacts=0;
    for(const c of corners){ tA.set(c[0]*T.W/2,c[1]*T.H-b.ch,c[2]*T.L/2).applyQuaternion(b.q); const px=b.c.x+tA.x, py=b.c.y+tA.y, pz=b.c.z+tA.z;
      const gy=city.groundY(px,pz); if(py>=gy) continue; contacts++;
      const vp=tB.crossVectors(b.w,tA).add(b.vel); const N=Math.max(0,kn*(gy-py)-cn*vp.y);
      const f=tC.set(0,N,0);
      // tyre friction (bottom corners while upright): low along the car (brakes), high sideways; body sliding: isotropic
      const vtx=vp.x, vtz=vp.z; if(upright&&c[1]===0){ const fl=Math.hypot(fw.x,fw.z)||1, ax=fw.x/fl, az=fw.z/fl; const vf=vtx*ax+vtz*az, vl=-vtx*az+vtz*ax;
          const ff=-(b.held?G.scrubA:.35)*N*clamp(vf/.1,-1,1), fl2=-(b.held?G.scrubS:.85)*N*clamp(vl/.1,-1,1); f.x+=ff*ax-fl2*az; f.z+=ff*az+fl2*ax; }
      else { const vt=Math.hypot(vtx,vtz); if(vt>1e-6){ const k=-.55*N*Math.min(1,vt/.1)/vt; f.x+=vtx*k; f.z+=vtz*k; } }
      fA.add(f); tq.add(tB.crossVectors(tA,f)); }
    b.vel.addScaledVector(fA,h/m); b.w.add(invI(b,tq.multiplyScalar(h))); b.w.multiplyScalar(Math.exp(-.4*h));
    b.c.addScaledVector(b.vel,h); const wl=b.w.length(); if(wl>1e-6){ tQ.setFromAxisAngle(tA.copy(b.w).divideScalar(wl),wl*h); b.q.premultiply(tQ).normalize(); }
    // buildings: push the whole box out of any facade box (min-penetration axis), kill the inward velocity
    const R=Math.hypot(T.L,T.W)/2; const L=city.query(b.c.x-R,b.c.z-R,b.c.x+R,b.c.z+R,qb);
    for(const k of L){ const B=city.boxes[k]; for(const c of corners){ tA.set(c[0]*T.W/2,c[1]*T.H-b.ch,c[2]*T.L/2).applyQuaternion(b.q).add(b.c);
        if(tA.x>B[0]&&tA.x<B[3]&&tA.z>B[2]&&tA.z<B[5]&&tA.y>B[1]&&tA.y<B[4]){ const pen=[tA.x-B[0],B[3]-tA.x,tA.z-B[2],B[5]-tA.z,B[4]-tA.y]; let mi=0; for(let i=1;i<5;i++) if(pen[i]<pen[mi]) mi=i;
          const n=tB.set(mi===0?-1:mi===1?1:0,mi===4?1:0,mi===2?-1:mi===3?1:0); b.c.addScaledVector(n,pen[mi]+.002); const vn=b.vel.dot(n); if(vn<0){ if(-vn>5) impact(b,-vn,'wall'); b.vel.addScaledVector(n,-vn*1.25); b.vel.multiplyScalar(.85); b.w.multiplyScalar(.8); } } } }
    if(contacts===0) b.airT=(b.airT||0)+h; else { if((b.airT||0)>.12&&b.vel.y<-2.5) impact(b,-b.vel.y,'ground'); b.airT=0; }
    return contacts; }
  const qb=[];
  function syncVeh(b){ const v=b.v; v.root.quaternion.copy(b.q); tA.set(0,-b.ch,0).applyQuaternion(b.q); v.root.position.copy(b.c).add(tA);
    const e=new THREE.Euler().setFromQuaternion(b.q,'YXZ'); v.pyaw=e.y; v.root.updateMatrixWorld(true); }
  // vehicle vs vehicle: separate (mass-weighted), exchange momentum; a car that gets hit leaves traffic and skids to a stop
  function vehVsVeh(b){ const v=b.v; const bot=b.c.y-b.ch*1.05; const ba=X.vbox(v,{});
    X.vnear(ba.x,ba.z,ba.hl+X.maxHL+1,o=>{ if(o===v) return; if(bot>o.T.H-.15&&!(o.gb&&o.gb.c.y-o.gb.ch<b.c.y)) return; const bo=X.vbox(o,{}); const d=X.vOverlap(ba,bo); if(d<=.01) return;
      let nx=bo.x-ba.x, nz=bo.z-ba.z; const nl=Math.hypot(nx,nz)||1; nx/=nl; nz/=nl; const mo=MASS[o.type]||1800, mv=b.m;
      const ob=o.gb||(o.state==='parked'||o.state==='wreck'||o.state==='stopped'||o.state==='stopping'||o.state==='drive'||o.state==='slowed'?knock(o):null);
      const wo=mv/(mv+mo), wv=1-wo; b.c.x-=nx*d*wv; b.c.z-=nz*d*wv; if(ob){ ob.c.x+=nx*d*wo; ob.c.z+=nz*d*wo; syncVeh(ob); }
      const vo=ob?ob.vel:tC.set(0,0,0); const vr=(b.vel.x-vo.x)*nx+(b.vel.z-vo.z)*nz; if(vr>0){ const j=1.2*vr/(1/mv+1/mo); b.vel.x-=j/mv*nx; b.vel.z-=j/mv*nz; if(ob){ ob.vel.x+=j/mo*nx; ob.vel.z+=j/mo*nz; ob.rest=0; } if(vr>4) impact(b,vr,'car'); }
      X.vbox(v,ba); }); }
  function knock(o){ const b=vehBody(o); b.held=false; o.state='thrown'; return b; } // a hit car becomes a free rigid body (skids, stops, may spin)
  // vehicle vs people: anyone under a moving / falling vehicle is shoved out and knocked over (never inside the car)
  function vehVsPeds(b){ const v=b.v, T=v.T; tM.copy(v.root.matrixWorld).invert(); const sp=b.vel.length(); const R=Math.hypot(T.L,T.W)/2+.4;
    const test=(pos,onHit)=>{ if(Math.abs(pos.x-b.c.x)>R||Math.abs(pos.z-b.c.z)>R) return; tA.copy(pos).setY(pos.y+.9).applyMatrix4(tM); const ex=T.W/2+.3-Math.abs(tA.x), ez=T.L/2+.3-Math.abs(tA.z);
      if(ex<=0||ez<=0||tA.y>T.H+.2||tA.y<-1.2) return; onHit(ex<ez?new THREE.Vector3(Math.sign(tA.x)||1,0,0):new THREE.Vector3(0,0,Math.sign(tA.z)||1),Math.min(ex,ez)); };
    for(const a of npcs.crowd){ if(!a.alive) continue; test(a.pos,(nl,pen)=>{ const p=npcs.promote(a); if(!p) return; const n=nl.transformDirection(v.root.matrixWorld).setY(0).normalize(); p.root.position.addScaledVector(n,pen+.05); pedKnock(p,n,Math.max(3,sp)); }); }
    for(const p of npcs.peds){ if(p.state==='reserve'||p.gb) continue; test(p.root.position,(nl,pen)=>{ const n=nl.transformDirection(v.root.matrixWorld).setY(0).normalize(); p.root.position.addScaledVector(n,pen+.05); if(sp>1.5||b.c.y>T.H) pedKnock(p,n,Math.max(3,sp)); }); } }
  // ---------- person body ----------
  function pedMass(p){ return Math.round(75*Math.pow(p.root.scale.x||1,3)); }
  function pedBody(p,ly){ if(p.gb) return p.gb; const s=p.root.scale.x||1; const axis=Y.clone(); if(p.react&&p.react.fallen) axis.set(Math.sin(p.yaw),0,Math.cos(p.yaw));
    const b={kind:'ped',p,m:pedMass(p),s,c:p.root.position.clone().addScaledVector(axis,.95*s),vel:p.vel?p.vel.clone():new THREE.Vector3(),axis,along:clamp((ly||1.25)-.95*s,-.8,.55),held:false,phase:'free',t:0,downT:0,spin:0,spinAx:new THREE.Vector3(1,0,0),rest:0,age:0,maxTilt:0,maxH:0,onGround:false,v0:null};
    if(p.webs){ for(const w of p.webs) w.parent&&w.parent.remove(w); p.webs.length=0; }
    p.webs.push(web.cocoon(b.along>=0?p.bones.spine_03:p.bones.calf_l,new THREE.Vector3(0,.05,0),new THREE.Vector3(.24,.22,.2)));
    p.react={type:'grab',t:0,pose:'stand',dir:new THREE.Vector3(),fallen:false}; p.state='react'; p.gb=b; bodies.push(b); return b; }
  function pedKnock(p,n,sp){ const b=pedBody(p,1.0); b.held=false; b.vel.addScaledVector(n,sp*.6).setY(Math.max(b.vel.y,1.5)); b.phase='free'; b.spin=4; b.spinAx.crossVectors(Y,n).normalize(); }
  function stepPed(b,h,F){ const p=b.p, m=b.m; b.vel.y-=g*h; if(F) b.vel.addScaledVector(F,h/m); b.c.addScaledVector(b.vel,h);
    const gy=city.groundY(b.c.x,b.c.z); const lying=Math.abs(b.axis.y)<.6; const minY=gy+(lying?.2:.95*b.s*Math.max(.2,b.axis.y)); b.onGround=false;
    if(b.c.y<minY){ b.c.y=minY; b.onGround=true; if(b.vel.y<0){ if(-b.vel.y>5) impact(b,-b.vel.y,'ground'); b.vel.y*=-.2; }
      const vh=Math.hypot(b.vel.x,b.vel.z); if(vh>1e-4){ const k=Math.max(0,vh-(lying?.7:.9)*g*h)/vh; b.vel.x*=k; b.vel.z*=k; } }
    // buildings
    const r=.3, L=city.query(b.c.x-1,b.c.z-1,b.c.x+1,b.c.z+1,qb);
    for(const k of L){ const B=city.boxes[k]; const c=b.c; if(c.x>B[0]-r&&c.x<B[3]+r&&c.z>B[2]-r&&c.z<B[5]+r&&c.y>B[1]-.4&&c.y<B[4]+.2){ const pen=[c.x-(B[0]-r),(B[3]+r)-c.x,c.z-(B[2]-r),(B[5]+r)-c.z,B[4]+.2-c.y]; let mi=0; for(let i=1;i<5;i++) if(pen[i]<pen[mi]) mi=i;
        const n=tB.set(mi===0?-1:mi===1?1:0,mi===4?1:0,mi===2?-1:mi===3?1:0); c.addScaledVector(n,pen[mi]+.001); const vn=b.vel.dot(n); if(vn<0){ if(-vn>5) impact(b,-vn,'wall'); b.vel.addScaledVector(n,-vn*1.25); b.vel.multiplyScalar(.7); if(mi===4) b.onGround=true; } } }
    // vehicles (people never end up inside a car: pushed out of the box, or land on the roof)
    const vb={}; X.vnear(b.c.x,b.c.z,X.maxHL+1.5,o=>{ const T=o.T; tM.copy(o.root.matrixWorld).invert(); tA.copy(b.c).applyMatrix4(tM); const ex=T.W/2+.3-Math.abs(tA.x), ez=T.L/2+.3-Math.abs(tA.z), ey=T.H+.25-tA.y;
      if(ex<=0||ez<=0||ey<=0||tA.y<-.3) return; let nl; if(ey<Math.min(ex,ez)&&b.vel.y<=.5){ nl=tB.set(0,1,0); tA.y+=ey; } else if(ex<ez){ nl=tB.set(Math.sign(tA.x)||1,0,0); tA.x+=nl.x*ex; } else { nl=tB.set(0,0,Math.sign(tA.z)||1); tA.z+=nl.z*ez; }
      b.c.copy(tA.applyMatrix4(o.root.matrixWorld)); const n=nl.transformDirection(o.root.matrixWorld); const vn=b.vel.dot(n); if(vn<0){ if(-vn>5) impact(b,-vn,'car'); b.vel.addScaledVector(n,-vn*1.2); b.vel.multiplyScalar(.75); } if(n.y>.7) b.onGround=true; }); }
  function poseUpdate(b,dt,ropeDir){ const p=b.p, r=p.react; b.t+=dt; let want=null; const sp=b.vel.length();
    if(b.held&&ropeDir){ const sg=b.along>=0?1:-1; if(b.onGround&&sp<2.5&&!b.yanked){ r.pose='stand'; want=tA.copy(Y).addScaledVector(tB.copy(ropeDir).setY(0),.45*sg).normalize(); }
      else if(b.onGround){ r.pose='drag'; want=tA.copy(ropeDir).setY(0).multiplyScalar(sg); if(want.lengthSq()<1e-4) want.copy(b.axis).setY(0); want.normalize(); b.yanked=true; }
      else { r.pose='fly'; want=tA.copy(ropeDir).multiplyScalar(sg*.75).addScaledVector(Y,.25).normalize(); b.yanked=true; } }
    else if(b.phase==='free'){ if(!b.onGround){ r.pose='fly'; if(b.spin>0){ tQ.setFromAxisAngle(b.spinAx,b.spin*dt); b.axis.applyQuaternion(tQ).normalize(); } }
      else { r.pose='drag'; want=tA.copy(b.axis).setY(0); if(want.lengthSq()<1e-3) want.set(Math.sin(p.yaw),0,Math.cos(p.yaw)); want.normalize(); b.spin*=Math.exp(-6*dt);
        if(sp<.6){ if(b.yanked||b.hard){ b.phase='down'; b.downT=clamp(1.6+(b.hard||0)/5,2,4.5); } else { b.phase='getup'; b.t=0; } } } }
    else if(b.phase==='down'){ r.pose='down'; want=tA.copy(b.axis).setY(0).normalize(); b.downT-=dt; if(b.downT<=0){ b.phase='getup'; b.t=0; } }
    else if(b.phase==='getup'){ r.pose='getup'; want=tA.copy(Y); if(b.axis.y>.985){ finishPed(b); return; } }
    if(want&&want.lengthSq()>.5){ const k=1-Math.exp(-(r.pose==='getup'?2.6:r.pose==='stand'?8:6)*dt); b.axis.lerp(want,k).normalize(); }
    // pose: feet = COM - axis*0.95*s; the body faces along its yaw, tilted so its up axis = b.axis
    const fl=Math.hypot(b.axis.x,b.axis.z); if(fl>.2) p.yaw=Math.atan2(-b.axis.x,-b.axis.z); // lying: back on the ground, head toward the pull
    tQ.setFromAxisAngle(Y,p.yaw); const q2=new THREE.Quaternion().setFromUnitVectors(tC.set(0,1,0).applyQuaternion(tQ),b.axis); p.root.quaternion.copy(q2.multiply(tQ));
    p.root.position.copy(b.c).addScaledVector(b.axis,-.95*b.s); p.theta=Math.acos(clamp(b.axis.y,-1,1)); r.fallen=r.pose==='down'||r.pose==='drag'; r.t+=dt;
    const tilt=p.theta; if(tilt>b.maxTilt) b.maxTilt=tilt; }
  function finishPed(b){ const p=b.p; const i=bodies.indexOf(b); if(i>=0) bodies.splice(i,1); p.gb=null; p.react=null; p.theta=0;
    p.root.position.y=.15; p.root.quaternion.setFromAxisAngle(Y,p.yaw); for(const w of p.webs) w.parent&&w.parent.remove(w); p.webs.length=0;
    // walk back to the sidewalk loop: nearest point on its rect, the difference is walked off (peds.js decays p.rx/p.rz)
    if(p.rect){ let bs=p.s, bd=1e9; for(let s=0;s<p.per;s+=.5){ const q=npcs.pedPos(p,s); const d=(q[0]-p.root.position.x)**2+(q[1]-p.root.position.z)**2; if(d<bd){bd=d;bs=s;} }
      p.s=bs; const q=npcs.pedPos(p,bs); p.rx=p.root.position.x-q[0]-(p.ox||0); p.rz=p.root.position.z-q[1]-(p.oz||0); }
    p.state='flee'; p.fleeT=5; p.vel.set(0,0,0); }
  function impact(b,v,what){ if(b.lastImp&&b.age-b.lastImp<.25) return; b.lastImp=b.age; b.hard=Math.max(b.hard||0,v); stats.impacts.push({kind:b.kind,type:b.kind==='veh'?b.v.type:'person',v:+v.toFixed(1),on:what,t:fr}); if(stats.impacts.length>40) stats.impacts.shift(); if(b.held||cur&&cur.b===b) stats.slams++; ev.push({e:'impact',v,what,kind:b.kind}); }
  const ev=[];
  // ---------- bind / hold / slam / release ----------
  function bind(h){ if(cur) release('rebind'); const n=h.npc; let b=null;
    if(n.kind==='veh') b=vehBody(n);
    else { let p=n; if(n.kind==='crowd'){ p=npcs.promote(n); if(!p) return false; } if(p.state==='reserve') return false; b=pedBody(p,h.ly); }
    b.held=true; b.phase='held'; b.rest=0; b.yanked=false; b.v0=b.vel.clone(); b.maxTilt=0; b.maxH=b.c.y; b.peakDv=0;
    if(b.kind==='veh'){ const T=b.v.T; const L=h.local.clone(); L.x=clamp(L.x,-T.W/2,T.W/2); L.z=clamp(L.z,-T.L/2,T.L/2); L.y=clamp(L.y,0,T.H);
      const ex=[T.W/2-Math.abs(L.x),T.H-L.y,T.L/2-Math.abs(L.z)]; const mi=ex.indexOf(Math.min(...ex)); const nrm=new THREE.Vector3(mi===0?Math.sign(L.x)||1:0,mi===1?1:0,mi===2?Math.sign(L.z)||1:0);
      web.splat(b.v.body,L.clone(),nrm,.6); b.bindL=L.sub(tA.set(0,b.ch,0)); } // bind point in the body (COM) frame
    const H=hero.hand; const B=bindPoint(b,new THREE.Vector3());
    cur={b,h,Lh:Math.max(2,H.distanceTo(B)),slamT:-1,t:0,strain:0}; cur.off=B.clone().sub(tA.copy(H).addScaledVector(IN.aimD,cur.Lh)); stats.toHero=H.clone().sub(B).setY(0).normalize(); stats.pullDv=0; stats.peakF=0; stats.peakDv=0; stats.peakV=0; stats.maxH=b.c.y; stats.maxTilt=0; stats.v0.copy(b.vel); stats.y0=b.c.y; stats.c0=b.c.clone(); stats.m=b.m; stats.type=b.kind==='veh'?b.v.type:'person'; stats.slams=0; stats.tumble=false; stats.t0=fr; stats.thrown=null; stats.pullDisp=0; stats.throwDist=0;
    ev.push({e:'bind',kind:b.kind,type:stats.type,m:b.m}); return true; }
  function bindPoint(b,out){ if(b.kind==='veh') return out.copy(b.bindL).applyQuaternion(b.q).add(b.c); return out.copy(b.c).addScaledVector(b.axis,b.along); }
  function release(why){ if(!cur) return; const b=cur.b; b.held=false; b.phase=b.kind==='ped'?'free':'thrown'; if(b.kind==='veh') b.v.state='thrown'; b.rest=0; ev.push({e:'release',why,v:b.vel.length()}); cur=null; }
  function slam(){ if(!cur||cur.slamT>=0) return false; cur.slamT=0; cur.tdir=null; cur.t0c=null; ev.push({e:'slam'}); return true; }
  // ---------- per-frame ----------
  const IN={held:false,aimD:new THREE.Vector3(0,0,-1)};
  function holdTarget(out){ const H=hero.hand, b=cur.b, fh=tA.copy(IN.aimD).setY(0); if(fh.lengthSq()<1e-4) fh.set(-Math.sin(hero.yaw),0,-Math.cos(hero.yaw)); fh.normalize();
    if(cur.slamT>=0){ const s=cur.slamT; if(s<.4) return out.copy(H).addScaledVector(Y,7).addScaledVector(fh,2.5); // lift it up over the hero...
      if(s<1) return out.copy(H).addScaledVector(fh,b.kind==='veh'?b.v.T.L*.5+5:5).setY(city.groundY(H.x,H.z)-6); // ...and smash it into the ground in front
      cur.slamT=-1; cur.Lh=Math.max(cur.Lmin,H.distanceTo(bindPoint(b,tB))); cur.off=null; }
    out.copy(H).addScaledVector(IN.aimD,cur.Lh); if(cur.off) out.addScaledVector(cur.off,Math.exp(-cur.t/G.blend)); return out; }
  // t45 car throw: wind (pull it in hard on the line) -> heave (hero twists and hurls it through the centre of mass) -> let go.
  // Heave force grows with sqrt(mass) (he braces harder for a heavier car) but far slower than the mass, so dv ~ m^-0.5 minus tyre friction: heavier = much shorter.
  // t48 car 패대기: LIFT (spring up to a mass-scaled height, a little up-and-over toward the hero, force capped by the heave strength,
  // so a bus can't beat gravity) -> HURL (drive it down-and-forward along where the camera aims *now*: turn around and it goes the other way) -> let go.
  function throwForce(b,heroAir){ const s=cur.slamT, H=hero.hand; const am=heroAir?1+clamp(hero.vel.length()/40,0,G.airThrow):1;
    if(!cur.t0c){ cur.t0c=b.c.clone(); stats.throwC0=b.c.clone(); stats.pullDisp=b.c.distanceTo(stats.c0); stats.thrown=b; stats.throwDist=0; stats.throwLift=0; stats.throwTilt=0; stats.throwV=0; stats.ty0=b.c.y;
      stats.aim0=tA.copy(IN.aimD).setY(0).normalize().clone(); cur.hL=clamp(G.liftH*Math.pow(1650/b.m,G.liftExp),0,G.liftMax); stats.liftTarget=cur.hL; stats.tdir=null; }
    const Fc=G.Fthrow*Math.pow(b.m/1650,G.throwExp)*am;
    if(s<G.wind){ const toH=tB.subVectors(H,b.c).setY(0); const dl=toH.length(); toH.multiplyScalar(dl>0?Math.min(1.2,dl*.2)/dl:0);
      const T=tC.copy(cur.t0c).add(toH); T.y+=cur.hL; const w=G.liftW;
      const f=tE.subVectors(T,b.c).multiplyScalar(w*w).addScaledVector(b.vel,-1.8*w).multiplyScalar(b.m); f.y+=b.m*g; if(f.y<0) f.y=0;
      const fl=f.length(); if(fl>Fc) f.multiplyScalar(Fc/fl); return [f.clone(),b.c.clone()]; }
    if(s<G.wind+G.heave){ if(!cur.tdir){ const fh=tA.copy(IN.aimD).setY(0); if(fh.lengthSq()<1e-4) fh.set(-Math.sin(hero.yaw),0,-Math.cos(hero.yaw)); fh.normalize(); cur.tdir=fh.clone(); stats.tdir=fh.clone(); }
      const vH=G.vThrow*Math.pow(1650/b.m,G.vExp); const vd=tB.copy(cur.tdir).multiplyScalar(vH); vd.y=-G.slamDown;
      const f=tE.subVectors(vd,b.vel).multiplyScalar(b.m/.12); const fl=f.length(), Fh=Fc*G.hurlK; if(fl>Fh) f.multiplyScalar(Fh/fl); return [f.clone(),b.c.clone()]; }
    return [null,null]; }
  function pose(){ if(!cur) return null; const b=cur.b, s=cur.slamT, veh=b.kind==='veh';
    const ph=s<0?0:veh?(s<G.wind?.5*s/G.wind:.5+.5*clamp((s-G.wind)/G.heave,0,1)):clamp(s,0,1);
    return {veh,load:clamp(cur.strain*2+(veh?.5:.2),0,1),phase:ph,throwing:s>=0,target:bindPoint(b,new THREE.Vector3()),m:b.m}; }
  let fr=0;
  function step(dt){ ev.length=0; fr++;
    if(cur&&!IN.held) release('button');
    if(cur){ const b=cur.b; if(b.kind==='ped'&&b.p.state==='reserve') release('lost'); }
    const nsub=6, h=dt/nsub; const H=hero.hand; const heroAir=hero.mode==='air'||hero.mode==='zip';
    for(const b of bodies){ b.age+=dt; if(b.kind==='veh'&&!b.v.gb) b.dead=true; }
    for(let i=bodies.length-1;i>=0;i--) if(bodies[i].dead) bodies.splice(i,1);
    let Fsum=null, ropeDir=null;
    if(cur){ const b=cur.b; cur.t+=dt; if(cur.slamT>=0) cur.slamT+=dt; cur.Lmin=b.kind==='veh'?3.5+b.v.T.L*.5:5; if(cur.slamT<0) cur.Lh=Math.max(cur.Lmin,cur.Lh-G.reel*dt); }
    for(let s=0;s<nsub;s++){
      for(const b of bodies){ let F=null, Fp=null;
        if(cur&&cur.b===b&&b.kind==='veh'&&cur.slamT>=0){ const r=throwForce(b,heroAir); F=r[0]; Fp=r[1]; if(F){ if(F.length()>stats.peakF) stats.peakF=F.length(); Fsum=F; } ropeDir=tB.subVectors(H,bindPoint(b,tD)).normalize().clone(); }
        else if(cur&&cur.b===b){ const Bp=bindPoint(b,new THREE.Vector3()); const Ph=holdTarget(new THREE.Vector3()); const om=G.omega, z=G.zeta;
          const a=Ph.sub(Bp).multiplyScalar(om*om).addScaledVector(tC.subVectors(hero.vel,b.vel),2*z*om); a.y+=g;
          const cap=(b.kind==='veh'?G.Fpull:G.F)*(heroAir?1+clamp(hero.vel.length()/25,0,G.airK):1)*(cur.slamT>=0?G.slamK:1);
          { const al=a.length(), am=G.aMax; if(al>am) a.multiplyScalar(am/al); const vl=b.vel.length(); if(vl>G.vMax){ const ad=a.dot(b.vel)/vl; if(ad>0) a.addScaledVector(b.vel,-ad/vl); } } /* arm speed: <=60 m/s^2; the web stops speeding a body up past 14 m/s */ F=a.multiplyScalar(b.m); if(b.kind==='veh'){ /* a car is pulled like on a rope: tension only along the line toward the hand (slack inside reel length), plus a weak sideways whip */ const rd=tD.subVectors(H,Bp); const rl=rd.length(); rd.divideScalar(rl||1); const fa=F.dot(rd); const perp=tE.copy(F).addScaledVector(rd,-fa).multiplyScalar(G.vehPerp); perp.y=0; /* t45: reel it in at up to vReel, easing off near the hero; the line can also check it (brake) so it stops in front of him */ const vin=b.vel.dot(rd), vdes=clamp((rl-cur.Lmin)*1.5,0,G.vReel); F.copy(rd).multiplyScalar(b.m*(vdes-vin)*6).add(perp); } const fl=F.length(); const capE=Math.min(cap,G.Fmax); if(fl>capE) F.multiplyScalar(capE/fl); cur.strain=fl>Math.min(cap,G.Fmax)?cur.strain+h:Math.max(0,cur.strain-h*2);
          if(F.length()>stats.peakF) stats.peakF=F.length(); Fp=Bp; Fsum=F; ropeDir=tB.subVectors(H,Bp).normalize().clone(); }
        if(b.kind==='veh'){ stepVeh(b,h,F,Fp);
          if(cur&&cur.b===b&&cur.slamT>=0&&cur.t0c){ // the hero holds the car's attitude: nose/side tips up while hoisting, then pitches down into the slam (no free somersault)
            const ax=tC.subVectors(H,b.c).setY(0); if(ax.lengthSq()>1e-4){ ax.normalize(); ax.set(-ax.z,0,ax.x); } const lift=cur.slamT<G.wind; const wt=ax.multiplyScalar(lift?.6:-1.1*(cur.tdir?Math.sign(cur.tdir.dot(tD.subVectors(b.c,H).setY(0)))||1:1));
            b.w.lerp(wt,1-Math.exp(-10*h)); }
          else if(b.phase==='thrown'&&(b.airT||0)>0) b.w.multiplyScalar(Math.exp(-3*h)); }
        else stepPed(b,h,F); }
      if(Fsum&&heroAir){ const ac=Math.min(G.heroAcc,Fsum.length()/G.mHero); hero.vel.addScaledVector(tA.copy(Fsum).normalize(),-ac*h); }
    }
    for(const b of bodies){ if(b.kind==='veh'){ syncVeh(b); vehVsVeh(b); vehVsPeds(b); syncVeh(b); const up=Y.clone().applyQuaternion(b.q); const tilt=Math.acos(clamp(up.y,-1,1)); if(tilt>b.maxTilt) b.maxTilt=tilt;
        if(cur&&cur.b===b){ stats.maxTilt=Math.max(stats.maxTilt,tilt); if(tilt>1.2) stats.tumble=true; }
        // settle: a thrown car at rest becomes a wreck (stays put, traffic treats it as an obstacle); back to traffic later, off-screen
        if(!b.held){ const fw=tB.set(0,0,1).applyQuaternion(b.q); b.rest=(b.vel.length()<.15&&b.w.length()<.2)?b.rest+dt:0;
          if(b.rest>.3&&Math.abs(fw.y)>.75){ const rt=tC.set(1,0,0).applyQuaternion(b.q); b.w.addScaledVector(rt,(fw.y>0?1:-1)*.9); b.rest=0; } else if(b.rest>.6){ settle(b); } } }
      else { if(b.held){ if(b.onGround&&b.vel.length()<2.5&&!b.yanked) b.phase='held'; } poseUpdate(b,dt,b.held?ropeDir:null); if(cur&&cur.b===b) stats.maxTilt=Math.max(stats.maxTilt,b.p.theta); }
      if(cur&&cur.b===b){ const dv=tA.subVectors(b.vel,stats.v0).length(); if(dv>stats.peakDv) stats.peakDv=dv; stats.peakV=Math.max(stats.peakV,b.vel.length()); stats.pullDv=Math.max(stats.pullDv,tA.subVectors(b.vel,stats.v0).dot(stats.toHero)); stats.maxH=Math.max(stats.maxH,b.c.y); stats.disp=b.c.distanceTo(stats.c0); } }
    if(cur&&cur.b.kind==='veh'&&cur.slamT>=G.wind+G.heave){ stats.throwV=cur.b.vel.length(); release('throw'); }
    { const t=stats.thrown; if(t){ stats.throwDist=Math.hypot(t.c.x-stats.throwC0.x,t.c.z-stats.throwC0.z); stats.throwLift=Math.max(stats.throwLift,t.c.y-stats.ty0); const up=Y.clone().applyQuaternion(t.q); stats.throwTilt=Math.max(stats.throwTilt,Math.acos(clamp(up.y,-1,1))); stats.throwV=Math.max(stats.throwV,t.vel.length()); } }
    for(let i=bodies.length-1;i>=0;i--) if(bodies[i].done) bodies.splice(i,1);
    // airborne hero at the end of the line: the rope stops him in proportion to what's on the other end (a bus ~ an anchor, a person ~ nothing)
    if(cur&&heroAir){ const Bp=bindPoint(cur.b,tB), n=tA.subVectors(hero.pos,Bp); const d=n.length(); if(d>cur.Lh+1.5){ n.divideScalar(d); const vr=hero.vel.dot(n)-cur.b.vel.dot(n); if(vr>0) hero.vel.addScaledVector(n,-vr*cur.b.m/(cur.b.m+G.mHero)); } }
    // the web can't hold what it can't move forever: a heavy target running away snaps it
    if(cur){ const d=H.distanceTo(bindPoint(cur.b,tA)); if(d>200||(cur.strain>1.5&&d>cur.Lh+12)) release('snap'); }
    // wrecks / knocked cars go back to traffic after a while when the player can't see them
    restoreTick(dt);
    if(cur){ hero.shootT=Math.max(hero.shootT||0,.15); hero.shootDir.copy(bindPoint(cur.b,tA)).sub(hero.pos).normalize(); }
  }
  const wrecks=[];
  function settle(b){ const v=b.v; b.done=true; v.gb=null; v.phys=false; v.state='wreck'; v.wreckT=0; v.vf=0; v.vl=0; v.yv=0; syncVeh(b); if(!wrecks.includes(v)) wrecks.push(v); }
  let rk=0; function restoreTick(dt){ for(const v of wrecks) v.wreckT+=dt; if((rk=(rk+1)%30)) return;
    for(let i=wrecks.length-1;i>=0;i--){ const v=wrecks[i]; if(v.state!=='wreck'){ wrecks.splice(i,1); continue; } if(v.wreckT<30) continue; if(X.restore(v)) wrecks.splice(i,1); } }
  return {step,bind,release,slam,pose,pointOf,input:IN,bodies,stats,ev,wrecks,get cur(){return cur;},get active(){return !!cur;},bindPoint:(o=new THREE.Vector3())=>cur?bindPoint(cur.b,o):null,MASS,G};
}
