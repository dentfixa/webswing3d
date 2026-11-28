// "웹러너 (WEB RUNNER)" — original suit hero: procedural skinned body, physical suit shader, swing physics.
import * as THREE from 'three';
import { buildBody, makeSkinned, Pose, applyPose, gait, BI, REST } from './body.js';
import { addPatch, GLSL_COMMON, clamp, damp } from './util.js';

export function makeSuitMaterial(R,P){
  const m=new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.5,metalness:0,clearcoat:.35,clearcoatRoughness:.3,sheen:.8,sheenRoughness:.4,sheenColor:new THREE.Color(.16,.2,.55),envMapIntensity:1.15});
  R.setupMat(m);
  addPatch(m,s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float aPart; varying vec3 vBind; varying vec3 vBindN; varying float vPart;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvBind=position; vBindN=normal; vPart=aPart;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
${GLSL_COMMON}
varying vec3 vBind; varying vec3 vBindN; varying float vPart;
float fRough=.5,fMetal=0.,fCC=.3,fCCR=.3,fH=0.,fSheen=1.; vec3 fEm=vec3(0.);
float hexEdge(vec2 p){const vec2 s=vec2(1.,1.7320508);vec4 hC=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5;vec4 h=vec4(p-hC.xy*s,p-(hC.zw+.5)*s);vec2 q=dot(h.xy,h.xy)<dot(h.zw,h.zw)?h.xy:h.zw;q=abs(q);return .5-max(dot(q,s*.5),q.x);}
float sdHex(vec2 p,float r){const vec3 k=vec3(-0.866025404,0.5,0.577350269);p=abs(p);p-=2.0*min(dot(k.xy,p),0.0)*k.xy;p-=vec2(clamp(p.x,-k.z*r,k.z*r),r);return length(p)*sign(p.y);}
float sdSeg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
`).replace('#include <color_fragment>',`#include <color_fragment>
{
  vec3 p=vBind; vec3 nb=normalize(vBindN); float part=floor(vPart+.5); float ax=abs(p.x); float sx=p.x>0.?1.:-1.;
  vec3 crim=vec3(.016,.018,.038), crimD=vec3(.045,.05,.1), teal=vec3(.62,.17,.015), gold=vec3(.95,.62,.2);
  float tealM=0., bd=1.;
  if(part<.5){ float xb=mix(.10,.152,smoothstep(1.0,1.37,p.y)); bd=(ax-xb); tealM=smoothstep(-.003,.003,bd)*(1.-smoothstep(1.41,1.45,p.y))*step(.93,p.y);
    float belt=bandAA(p.y,.975,1.0,.002); tealM=max(tealM,belt); }
  else if(part<1.5){ tealM=0.; }
  else if(part<2.5){ float inner=dot(nb,vec3(sx,0.,0.))*.8+nb.z*.15; bd=(inner-.45)*.05; tealM=smoothstep(-.002,.002,bd)*step(p.y,1.36); }
  else if(part<3.5){ tealM=0.; }
  else if(part<4.5){ float outer=max(dot(nb,vec3(sx,0.,0.)),-nb.z*.9); bd=(outer-.35)*.06; tealM=smoothstep(-.002,.002,bd)*step(.36,p.y)*(1.-smoothstep(.9,.94,p.y)); }
  else { tealM=1.-smoothstep(.018,.024,p.y); }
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
  pipe*=step(.0,tealM+.001)*(part<.5?step(.93,p.y)*(1.-smoothstep(1.41,1.44,p.y)):(part<2.5?step(p.y,1.36):step(.36,p.y)*(1.-smoothstep(.9,.93,p.y))));
  c=mix(c,gold*.7,pipe); metal=mix(metal,.9,pipe); rough=mix(rough,.28,pipe); h+=pipe*.0008;
  // chest emblem: hexagon + downward chevron (original design)
  if(part<.5&&nb.z>.25){ vec2 q=vec2(p.x,p.y-1.335);
    float dh=abs(sdHex(q.yx,.055))-.0045; float dv=min(sdSeg(q,vec2(-.032,.022),vec2(0.,-.02)),sdSeg(q,vec2(.032,.022),vec2(0.,-.02)))-.006;
    float dd=length(q-vec2(0.,.028))-.007; float de=min(min(dh,dv),dd); float aa=fwidth(de)+1e-4; float em=1.-smoothstep(-aa,aa,de);
    float inside=1.-smoothstep(-aa,aa,sdHex(q.yx,.051));
    c=mix(c,vec3(.008),inside*.7); c=mix(c,gold,em); metal=mix(metal,.95,em); rough=mix(rough,.22,em); h=mix(h,.0018,em); fEm+=gold*em*.04; sheenK*=1.-em; }
  if(part<.5&&nb.z<-.3){ vec2 q=vec2(p.x,p.y-1.30); float dh=abs(sdHex(q.yx,.07))-.006; float aa=fwidth(dh)+1e-4; float em=1.-smoothstep(-aa,aa,dh); c=mix(c,gold*.8,em); metal=mix(metal,.9,em); rough=mix(rough,.25,em); }
  // eyes: angular lenses with thick black frames
  if(part>.5&&part<1.5&&nb.z>.15){ vec2 q=vec2(ax-.036,p.y-1.716); float a=.38; q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;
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
  if(part>1.5&&part<2.5){ plate=bandAA(p.y,.95,1.1,.002)*step(.2,dot(nb,vec3(sx,0.,0.))*.7+nb.z*.7); }
  if(part>3.5&&part<4.5){ plate=max(bandAA(p.y,.16,.42,.002)*step(.35,nb.z),(1.-smoothstep(.04,.046,length(vec2(p.x-sx*.1,p.y-.53))))*step(.3,nb.z)); }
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
export class Hero{
  constructor(scene,R,P,city){
    this.P=P; this.city=city;
    const geo=buildBody({seg:P.lite?22:34,ring:P.lite?12:18,muscle:1.25,bulk:1.1});
    this.mat=makeSuitMaterial(R,P);
    const {mesh,bones}=makeSkinned(geo,this.mat); this.mesh=mesh; this.bones=bones;
    mesh.castShadow=true; mesh.receiveShadow=true; mesh.position.y=-REST[0].y;
    this.root=new THREE.Object3D(); this.root.add(mesh); scene.add(this.root);
    this.pose=new Pose();
    this.pos=new THREE.Vector3(0,1,0); this.vel=new THREE.Vector3(); this.yaw=0; this.mode='ground';
    this.H0=REST[0].y; this.G=P.gravity; this.anchor=new THREE.Vector3(); this.L=30; this.reel=0; this.side=1; this.lastSide=1;
    this.phase=0; this.landT=0; this.shootT=0; this.shootDir=new THREE.Vector3(); this.shootArm=1; this.qRoot=new THREE.Quaternion(); this.airT=0;
    this.events=[]; this.hand=new THREE.Vector3(); this.headPos=new THREE.Vector3(); this.speed=0; this.ropeArm=1; this.lastLandV=0;
    this.boxes=[]; this.tension=0; this.stretch=0; this.flipT=9; this.flipDur=.7; this.flipDir=1; this.attachKick=0; this.prevArm=1; this.swingT=0; this.relBoost=0; this.stretchVel=0;
  }
  support(x,z,y){ // highest walkable surface under (x,z) not above y+0.4
    let s=this.city.groundY(x,z); const L=this.city.query(x-.5,z-.5,x+.5,z+.5,this.boxes);
    for(const k of L){const b=this.city.boxes[k]; if(x>b[0]-.25&&x<b[3]+.25&&z>b[2]-.25&&z<b[5]+.25&&b[4]<=y+.45&&b[4]>s) s=b[4];}
    return s;
  }
  findAnchor(fwd){
    const o=this.pos.clone().add(new THREE.Vector3(0,.6,0)); let best=null, bs=-1e9;
    const baseYaw=Math.atan2(fwd.x,fwd.z);
    const yaws=[0,.2,-.2,.35,-.35,.5,-.5,.7,-.7,1.05,-1.05], els=[.55,.7,.85,1.0,1.18,1.36];
    const d=new THREE.Vector3();
    for(const yo of yaws)for(const el of els){
      const yw=baseYaw+yo; d.set(Math.sin(yw)*Math.cos(el),Math.sin(el),Math.cos(yw)*Math.cos(el));
      const h=this.city.raycast(o,d,120); if(!h)continue; if(h.point.y<this.pos.y+5)continue; if(h.t<9)continue;
      const side=Math.sign(yo)||0;
      // prefer anchors ahead along the travel line (street facades), not diagonally into the next block
      const rx=h.point.x-this.pos.x, rz=h.point.z-this.pos.z; const fwdD=rx*fwd.x+rz*fwd.z, lat=Math.abs(rx*fwd.z-rz*fwd.x);
      let sc=-Math.abs(h.t-38)*.4+(h.point.y-this.pos.y)*.15-Math.abs(yo)*3-Math.abs(el-.95)*6+(side&&side!==this.lastSide?3:0)
        -Math.max(0,lat-13)*1.4-Math.max(0,12-fwdD)*.8;
      if(sc>bs){bs=sc;best=h;best.side=side;}
    }
    return best;
  }
  attach(fwd,chained){
    const h=this.findAnchor(fwd); if(!h){this.events.push('noanchor');return false;}
    const RP=this.P.rope;
    this.anchor.copy(h.point).addScaledVector(h.normal,.05);
    const dist=this.anchor.distanceTo(this.pos); this.lastSide=h.side||-this.lastSide;
    // rubber web: rest length shorter than the gap -> it is pre-stretched the instant it sticks and yanks him (attach bounce)
    // keep the bottom of the (stretched) arc above the street, but never pre-stretch beyond ~34%
    const clear=(this.anchor.y-3.5)/1.3, minL=dist/1.34;
    this.L=clamp(Math.min(dist*(1-RP.pre),clear),Math.min(minL,dist*.95),1e9); this.L=Math.max(5,this.L);
    this.Lgoal=Math.max(5,Math.max(minL*.9,Math.min(dist*(this.mode==='ground'?.58:.86),clear)));
    const tr=this.vel.lengthSq()>4?this.vel.clone():fwd.clone(); tr.y=0; tr.normalize();
    const to=this.anchor.clone().sub(this.pos); const right=new THREE.Vector3().crossVectors(tr,UP);
    this.ropeArm=to.dot(right)>0?-1:1; // -1 => right arm (bones on -x side)
    if(chained && this.ropeArm===this.prevArm) this.ropeArm=-this.ropeArm; // alternate hands on chained swings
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
    if(this.vel.y>4 && s2>12){ this.flipT=0; this.flipDur=clamp(1.15-s2*.012,.6,.9); this.flipDir=Math.random()<.25?-1:1; } // tuck flip
    this.events.push('release'); }
  collide(){
    const p=this.pos, r=.38; const L=this.city.query(p.x-2,p.z-2,p.x+2,p.z+2,this.boxes); let hitWall=null;
    for(const k of L){const b=this.city.boxes[k]; const fy=p.y-this.H0+.05, hy=p.y+.75;
      if(p.x>b[0]-r&&p.x<b[3]+r&&p.z>b[2]-r&&p.z<b[5]+r&&hy>b[1]&&fy<b[4]){
        const pen=[p.x-(b[0]-r),(b[3]+r)-p.x,p.z-(b[2]-r),(b[5]+r)-p.z,(b[4])-fy];
        let mi=0; for(let i=1;i<5;i++) if(pen[i]<pen[mi]) mi=i;
        if(mi===4 && this.vel.y<=1){ p.y=b[4]+this.H0; if(this.vel.y<0){this.lastLandV=-this.vel.y; this.vel.y=0;} this.onRoof=true; continue; }
        if(mi===4) mi=pen[0]<pen[1]?0:1;
        const n=new THREE.Vector3(mi===0?-1:mi===1?1:0,0,mi===2?-1:mi===3?1:0);
        p.addScaledVector(n,pen[mi]+.001); const vn=this.vel.dot(n); if(vn<0){ this.vel.addScaledVector(n,-vn*1.15); this.vel.multiplyScalar(.92); hitWall=n; }
      }}
    return hitWall;
  }
  update(dt,I,camYaw){
    // I: {mx,my (move), jump, swing (held), sprint}
    const fwd=new THREE.Vector3(-Math.sin(camYaw),0,-Math.cos(camYaw)), right=new THREE.Vector3(Math.cos(camYaw),0,-Math.sin(camYaw));
    const mv=new THREE.Vector3().addScaledVector(fwd,I.my).addScaledVector(right,I.mx); const mvl=Math.min(1,mv.length()); if(mvl>1e-3)mv.normalize();
    // chained swings: keep the swing button held, tap jump to fling off -> the other hand fires the next web on the way down
    if(I.swing && this.swingLock && this.mode==='air' && this.chainArm && this.airT>this.P.rope.chain && this.vel.y<3){ this.swingLock=false; this.chainNext=true; }
    if(I.swing && this.mode!=='swing' && !this.swingLock){ const ok=this.attach(this.mode==='ground'?fwd:(this.vel.lengthSq()>25?this.vel.clone().setY(0).normalize().lerp(fwd,.5).normalize():fwd),this.chainNext); this.chainNext=false; this.chainArm=false; if(!ok) this.swingLock=true; }
    if(!I.swing){ this.swingLock=false; if(this.mode==='swing') this.release(false); }
    if(I.jump){ if(this.mode==='ground'&&this.landT<=0){ this.vel.y=I.sprint?11:9.5; this.mode='air'; this.airT=0; this.events.push('jump'); } else if(this.mode==='swing'){ this.release(true); this.swingLock=true; this.chainArm=true; } }
    const n=4, h=dt/n;
    for(let s=0;s<n;s++){
      const p=this.pos, v=this.vel;
      if(this.mode==='ground'){
        const sp=(I.sprint?13:6.5)*mvl; const tx=mv.x*sp, tz=mv.z*sp; const k=damp(this.landT>0?2:9,h);
        v.x+=(tx-v.x)*k; v.z+=(tz-v.z)*k; v.y=0;
        p.x+=v.x*h; p.z+=v.z*h;
        const sup=this.support(p.x,p.z,p.y-this.H0);
        if(p.y-this.H0>sup+.5){ this.mode='air'; this.airT=0; } else p.y+= (sup+this.H0-p.y)*damp(30,h);
      } else {
        v.y-=this.G*h;
        const sp=v.length(); v.addScaledVector(v,-this.P.drag*sp*h);
        const ac=this.mode==='swing'?4:7; v.addScaledVector(mv,ac*mvl*h);
        p.addScaledVector(v,h);
        if(this.mode==='swing'){
          const RP=this.P.rope;
          // rest length: reel in after attach, W pumps (shortens), S pays out
          if(this.reel>0){ this.reel-=h; this.L+=(this.Lgoal-this.L)*damp(5,h); }
          else if(I.my>0.5) this.L=Math.max(6,this.L-RP.pump*h); else if(I.my<-0.5) this.L=Math.min(110,this.L+4*h);
          const d=p.clone().sub(this.anchor); const len=d.length(); d.multiplyScalar(1/Math.max(len,1e-4));
          const st=len-this.L;
          // Hooke spring-damper rubber rope (pulls only). k scales 1/L like a real elastic cord (EA/L).
          const k=RP.K/this.L, c=2*RP.zeta*Math.sqrt(k); const vr=v.dot(d);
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
        const sup=this.support(p.x,p.z,p.y-this.H0);
        if(p.y-this.H0<=sup && v.y<=0){ p.y=sup+this.H0; this.lastLandV=-v.y; if(this.mode==='swing'){ this.mode='ground'; this.events.push('touch'); }
          else { this.mode='ground'; this.events.push('land'); }
          if(this.lastLandV>13){ this.landT=.5; v.x*=.25; v.z*=.25; } else if(this.lastLandV>4) this.landT=.18; v.y=0; }
      }
      this.onRoof=false; const w=this.collide();
      if(this.onRoof && this.mode==='air'){ this.mode='ground'; if(this.lastLandV>13){this.landT=.5;this.vel.x*=.25;this.vel.z*=.25;} else if(this.lastLandV>4)this.landT=.18; this.events.push('land'); }
      if(w && this.mode==='swing' && this.vel.length()<3 && this.pos.y<this.anchor.y-2){} 
    }
    if(this.mode==='swing'){ const sv=(this.stretch-(this.stretchPrev||0))/Math.max(dt,1e-4); if(this.stretchVel>0&&sv<=0&&this.stretch>.1) this.events.push('bounce'); this.stretchVel=sv; this.stretchPrev=this.stretch; this.swingT+=dt; } else { this.tension*=Math.exp(-8*dt); this.stretch=0; }
    this.flipT+=dt; this.attachKick=Math.max(0,this.attachKick-dt*3);
    this.landT=Math.max(0,this.landT-dt); this.airT+=dt; this.shootT=Math.max(0,this.shootT-dt);
    this.speed=this.vel.length();
    this.animate(dt,mv,mvl,fwd);
  }
  shootAt(dir){ this.shootT=.4; this.shootDir.copy(dir).normalize(); const r=new THREE.Vector3().crossVectors(new THREE.Vector3(Math.sin(this.yaw),0,Math.cos(this.yaw)),UP); this.shootArm=dir.dot(r)>0?-1:1; }
  animate(dt,mv,mvl,fwd){
    const P=this.pose.reset(); const v=this.vel; const hs=Math.hypot(v.x,v.z);
    // facing
    if(this.mode==='ground'){ if(hs>.5){ const ty=Math.atan2(v.x,v.z); this.yaw=lerpAng(this.yaw,ty,damp(12,dt)); } if(this.fpYaw!==undefined&&this.fp) this.yaw=this.fpYaw; }
    else if(hs>1) this.yaw=lerpAng(this.yaw,Math.atan2(v.x,v.z),damp(5,dt));
    if(this.fp && this.mode!=='swing') this.yaw=this.fpYaw;
    const target=new THREE.Quaternion();
    if(this.mode==='swing'){
      // lean into the arc: body axis follows the rope, more so under tension; bank with lateral motion
      const up=this.anchor.clone().sub(this.pos).normalize(); const tk=clamp(this.tension/30,0,1); const upB=UP.clone().lerp(up,.72+.25*tk).normalize();
      let f=v.clone(); f.addScaledVector(upB,-f.dot(upB)); if(f.lengthSq()<1e-4) f.set(Math.sin(this.yaw),0,Math.cos(this.yaw)); f.normalize();
      const x=new THREE.Vector3().crossVectors(upB,f).normalize(); const m=new THREE.Matrix4().makeBasis(x,upB,f); target.setFromRotationMatrix(m);
    } else {
      const lean= this.mode==='ground'? clamp(hs/13,0,1)*.18 : clamp(-v.y/30,-.3,.5);
      target.setFromEuler(new THREE.Euler(lean,this.yaw,0,'YXZ'));
    }
    this.qRoot.slerp(target,damp(this.mode==='swing'?7:12,dt));
    this.root.quaternion.copy(this.qRoot); this.root.position.copy(this.pos);
    // release somersault (applied on top of the smoothed orientation so the 360° isn't slerped away)
    const fk=this.mode==='air'&&this.flipT<this.flipDur? this.flipT/this.flipDur : -1;
    if(fk>=0){ const e=fk<.5? 2*fk*fk : 1-Math.pow(-2*fk+2,2)/2; this.root.rotateX(this.flipDir*e*Math.PI*2); }
    // pose
    if(this.mode==='ground'){
      if(hs>.3){ this.phase+=dt*(hs<7? hs*1.75+1.2 : 10.5+hs*.35); gait(P,this.phase,clamp(hs/2.5,0,1),clamp((hs-4)/8,0,1)); }
      else { const t=performance.now()*.001; P.set(BI.chest,.02*Math.sin(t*1.6)-.03).set(BI.spine,-.02).set(BI.upperArmL,.08,-.15,.16).set(BI.upperArmR,.08,.15,-.16).set(BI.foreArmL,-.42,0,.05).set(BI.foreArmR,-.42,0,-.05).set(BI.handL,0,-.3,.1).set(BI.handR,0,.3,-.1).set(BI.thighL,-.04,-.12,.07).set(BI.thighR,.03,.12,-.07).set(BI.shinL,.08).set(BI.shinR,.1).set(BI.footL,0,-.15,0).set(BI.footR,0,.15,0).set(BI.head,.05+.02*Math.sin(t*.7),.08*Math.sin(t*.4),0); }
      if(this.landT>0){ const k=this.landT>.2? 1: this.landT/.2; const heavy=this.lastLandV>13;
        P.set(BI.thighL,-1.3*k,0,.15*k).set(BI.thighR,(heavy?-.3:-1.2)*k,0,-.15*k).set(BI.shinL,1.9*k).set(BI.shinR,(heavy?2.2:1.8)*k).set(BI.spine,.45*k).set(BI.chest,.25*k)
         .set(BI.upperArmL,-.4*k,0,.6*k).set(BI.upperArmR,(heavy?-1.1:-.5)*k,0,-.3*k).set(BI.foreArmR,-.2*k);
        P.root.y=-.42*k; P.root.z=(heavy?-.1:0)*k; }
    } else if(this.mode==='air'){
      const up=clamp(v.y/10,-1,1); const flip=this.airT<.6 && v.y>3;
      P.set(BI.thighL,-.9-(flip?.6:0)).set(BI.thighR,-.2-(flip?.9:0)).set(BI.shinL,1.3+(flip?.4:0)).set(BI.shinR,.6+(flip?.9:0))
       .set(BI.upperArmL,-.3,0,1.1-.5*up).set(BI.upperArmR,-.3,0,-1.1+.5*up).set(BI.foreArmL,-.6).set(BI.foreArmR,-.6).set(BI.spine,.15+(flip?.3:0));
      if(fk>=0){ const t=Math.sin(Math.PI*Math.min(1,fk*1.15)); // tight tuck during the somersault
        P.set(BI.thighL,-2.1*t-.2).set(BI.thighR,-2.0*t-.2).set(BI.shinL,2.3*t+.1).set(BI.shinR,2.2*t+.1).set(BI.spine,.55*t).set(BI.chest,.3*t).set(BI.neck,.35*t)
         .set(BI.upperArmL,-1.2*t,0,.5).set(BI.upperArmR,-1.2*t,0,-.5).set(BI.foreArmL,-1.6*t).set(BI.foreArmR,-1.6*t); }
      else if(v.y<-8){ const k=clamp((-v.y-8)/15,0,1); P.set(BI.thighL,-.3*k-.2).set(BI.thighR,.2*k-.1).set(BI.shinL,.5).set(BI.shinR,.8).set(BI.upperArmL,-.2,0,1.5).set(BI.upperArmR,-.2,0,-1.5); }
    } else { // swing — tension-driven body dynamics
      const sp=clamp(hs/25,0,1); const tk=clamp((this.tension-this.G)/28,0,1); const t=performance.now()*.001;
      const sv=clamp(this.stretchVel*3,-1,1); // + while the cord is loading, - while it recoils
      // local velocity in the body frame: legs trail opposite the motion
      const ql=this.qRoot.clone().invert(); const lv=v.clone().applyQuaternion(ql); const fz=clamp(lv.z/22,-1,1), fy=clamp(lv.y/18,-1,1);
      const trail=.55*fz+.25*sp; // positive x on thighs = legs swept back
      const tuck=Math.max(tk*.9,Math.max(0,sv)*.6); // knees absorb the load at the bottom of the arc
      P.set(BI.thighL,trail-.25-1.15*tuck,0,.08+.1*sp).set(BI.thighR,trail*.8+.15-.7*tuck,0,-.12-.12*sp)
       .set(BI.shinL,.35+1.5*tuck+.3*Math.max(0,-fz)).set(BI.shinR,.55+1.1*tuck+.35*sp)
       .set(BI.footL,.3*tuck).set(BI.footR,.25)
       .set(BI.spine,-.18*fz+.3*tuck,0,0).set(BI.chest,-.12*fz+.18*tuck).set(BI.neck,-.25*tuck+.1*fz).set(BI.head,-.15*fy);
      if(this.attachKick>0){ const k=this.attachKick; P.set(BI.spine,.4*k).set(BI.chest,.25*k); }
      const free=this.ropeArm>0?BI.upperArmR:BI.upperArmL; const fs=this.ropeArm>0?-1:1;
      P.set(free,.5*sp-.6*tuck,.25*Math.sin(t*3.1)*sp,fs*(.95+.35*sp+.25*Math.sin(t*2.3)*sp)); P.set(this.ropeArm>0?BI.foreArmR:BI.foreArmL,-.45-.5*tuck);
      P.root.y=-.1*tuck;
    }
    applyPose(this.bones,P,damp(this.mode==='swing'?14:16,dt));
    // arm aiming (rope or shot) — direct, after blending
    this.root.updateMatrixWorld(true);
    const aimArm=(side,worldDir,k)=>{ const ua=this.bones[side>0?BI.upperArmL:BI.upperArmR], fa=this.bones[side>0?BI.foreArmL:BI.foreArmR], hd=this.bones[side>0?BI.handL:BI.handR];
      const pq=new THREE.Quaternion(); ua.parent.getWorldQuaternion(pq); const ld=worldDir.clone().applyQuaternion(pq.invert()).normalize();
      const rest=REST[side>0?BI.foreArmL:BI.foreArmR].clone().sub(REST[side>0?BI.upperArmL:BI.upperArmR]).normalize();
      const q=new THREE.Quaternion().setFromUnitVectors(rest,ld); ua.quaternion.slerp(q,k); fa.quaternion.slerp(new THREE.Quaternion(),k); hd.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.9,0,0)),k); };
    if(this.mode==='swing'){ const sh=this.shoulderWorld(this.ropeArm); aimArm(this.ropeArm,this.anchor.clone().sub(sh),1);
      // pulling on the web: elbow flexes with load / pumping, shoulder draws down
      const pull=clamp(.25+(this.tension-this.G)/40+(this.reel>0?.35:0),0,.85); const fa=this.bones[this.ropeArm>0?BI.foreArmL:BI.foreArmR];
      fa.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.1*pull,0,0))); }
    if(this.shootT>0){ aimArm(this.shootArm,this.shootDir,clamp(this.shootT/.1,0,1)); }
    this.mesh.updateMatrixWorld(true);
    this.handWorld(this.mode==='swing'?this.ropeArm:this.shootArm,this.hand);
    this.bones[BI.head].getWorldPosition(this.headPos);
  }
  shoulderWorld(side){ const v=new THREE.Vector3(); this.bones[side>0?BI.upperArmL:BI.upperArmR].getWorldPosition(v); return v; }
  handWorld(side,out){ const b=this.bones[side>0?BI.handL:BI.handR]; b.updateMatrixWorld(true); return out.set(0,-.09,0).applyMatrix4(b.matrixWorld); }
  setFP(on){ this.fp=on; this.bones[BI.head].scale.setScalar(on?0.001:1); }
}
function lerpAng(a,b,t){let d=b-a;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return a+d*t;}
