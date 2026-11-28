// Procedural, smoothly skinned humanoid (original model, built in code).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BN=['hips','spine','chest','neck','head','clavL','upperArmL','foreArmL','handL','clavR','upperArmR','foreArmR','handR','thighL','shinL','footL','thighR','shinR','footR'];
export const BI=Object.fromEntries(BN.map((n,i)=>[n,i]));
const PAR=[-1,0,1,2,3,2,5,6,7,2,9,10,11,0,13,14,0,16,17];
const POS=[[0,.98,0],[0,1.10,0],[0,1.28,0],[0,1.50,-.01],[0,1.62,0],
 [.03,1.46,-.01],[.195,1.43,-.015],[.235,1.155,-.035],[.255,.905,-.01],
 [-.03,1.46,-.01],[-.195,1.43,-.015],[-.235,1.155,-.035],[-.255,.905,-.01],
 [.092,.965,0],[.1,.525,.012],[.105,.095,-.015],[-.092,.965,0],[-.1,.525,.012],[-.105,.095,-.015]];
export const REST=POS.map(p=>new THREE.Vector3(...p));

function kf(rings,t){ // keyframe interpolation (smooth)
  if(t<=rings[0].t) return rings[0]; const L=rings[rings.length-1]; if(t>=L.t) return L;
  for(let i=0;i<rings.length-1;i++){const a=rings[i],b=rings[i+1]; if(t>=a.t&&t<=b.t){let s=(t-a.t)/(b.t-a.t); s=s*s*(3-2*s);
    return {rx:a.rx+(b.rx-a.rx)*s,rz:a.rz+(b.rz-a.rz)*s,ox:(a.ox||0)+((b.ox||0)-(a.ox||0))*s,oz:(a.oz||0)+((b.oz||0)-(a.oz||0))*s};}}
}
function tube(o){
  if(o.bulk&&o.bulk!==1){ o.rings=o.rings.map(r=>({...r,rx:r.rx*o.bulk,rz:r.rz*o.bulk})); }
  const A=new THREE.Vector3(...o.A), B=new THREE.Vector3(...o.B); const d=B.clone().sub(A); const len=d.length(); d.normalize();
  let ref=new THREE.Vector3(0,0,1); if(Math.abs(d.dot(ref))>0.9) ref.set(0,1,0);
  const w=ref.clone().addScaledVector(d,-ref.dot(d)).normalize(); const u=new THREE.Vector3().crossVectors(w,d).normalize();
  const S=o.seg, NR=o.nring, NC=o.cap??Math.max(2,Math.round(S/6)), e=o.e||2;
  const ringsT=[]; // [tParam(extended), axialScale]
  const r0=kf(o.rings,0), r1=kf(o.rings,1); const c0=Math.min(r0.rx,r0.rz)*(o.capK0??1), c1=Math.min(r1.rx,r1.rz)*(o.capK1??1);
  for(let k=NC;k>=1;k--){const th=k/NC*Math.PI/2; ringsT.push([0,Math.cos(th),-Math.sin(th)*c0]);}
  for(let k=0;k<=NR;k++) ringsT.push([k/NR,1,0]);
  for(let k=1;k<=NC;k++){const th=k/NC*Math.PI/2; ringsT.push([1,Math.cos(th),Math.sin(th)*c1]);}
  const pos=[],sk=[],sw=[],col=[]; const c=new THREE.Vector3(),pt=new THREE.Vector3();
  for(const [t,sc,ax] of ringsT){
    const r=kf(o.rings,t); c.copy(A).addScaledVector(d,t*len+ax);
    const te=t+ax/len;
    const W=o.weights(te); 
    for(let j=0;j<S;j++){
      const ph=j/S*Math.PI*2, cs=Math.cos(ph), sn=Math.sin(ph);
      let x=Math.sign(cs)*Math.pow(Math.abs(cs),2/e)*r.rx, z=Math.sign(sn)*Math.pow(Math.abs(sn),2/e)*r.rz;
      if(o.bump){const b=o.bump(t,ph,te); x+=cs*b; z+=sn*b;}
      x=x*sc+(r.ox||0)*Math.min(1,sc*1.5); z=z*sc+(r.oz||0)*Math.min(1,sc*1.5);
      pt.copy(c).addScaledVector(u,x).addScaledVector(w,z);
      if(o.mirror) pt.x=-pt.x;
      pos.push(pt.x,pt.y,pt.z);
      const ws=W.slice(0,4); while(ws.length<4)ws.push([0,0]); const tot=ws.reduce((a,b)=>a+b[1],0)||1;
      for(const [bi,wv] of ws){sk.push(bi);sw.push(wv/tot);} 
      if(o.color){const cc=o.color(pt,t); col.push(cc.r,cc.g,cc.b);} 
    }
  }
  const idx=[]; const nR=ringsT.length;
  for(let r=0;r<nR-1;r++)for(let j=0;j<S;j++){const a=r*S+j,b=r*S+(j+1)%S,cc=(r+1)*S+j,dd=(r+1)*S+(j+1)%S; idx.push(a,cc,b,b,cc,dd);}
  // orientation check on a middle ring
  const mid=(NC+Math.floor(NR/2))*S; const P=k=>new THREE.Vector3(pos[k*3],pos[k*3+1],pos[k*3+2]);
  const p0=P(mid),p1=P(mid+S),p2=P(mid+1); const n=new THREE.Vector3().crossVectors(p1.clone().sub(p0),p2.clone().sub(p0));
  const cen=new THREE.Vector3(); for(let j=0;j<S;j++)cen.add(P(mid+j)); cen.multiplyScalar(1/S);
  if(n.dot(p0.clone().sub(cen))<0) for(let k=0;k<idx.length;k+=3){const t=idx[k+1];idx[k+1]=idx[k+2];idx[k+2]=t;}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(sk,4));
  g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw,4));
  g.setAttribute('aPart',new THREE.Float32BufferAttribute(new Array(pos.length/3).fill(o.part),1));
  if(o.color) g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const gb=(x,m,s)=>{const t=(x-m)/s;return Math.exp(-t*t);};
const angD=(a,b)=>{let d=a-b;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return d;};
const blend=(a,b,f)=>f<=0?[[a,1]]:f>=1?[[b,1]]:[[a,1-f],[b,f]];

// opts: {seg, ring, muscle (0..1), color(part,pt)=>Color | null, hair}
export function buildBody(opts){
  const S=opts.seg||24, R=opts.ring||12, mus=opts.muscle??1, C=opts.color, BK=opts.bulk||1;
  const parts=[];
  const cf=part=>C?((pt,t)=>C(part,pt,t)):null;
  // torso
  const ty=y=>(y-.84)/.69;
  parts.push(tube({A:[0,.84,0],B:[0,1.53,0],seg:S+8,nring:R+10,e:2.3,part:0,cap:3,capK1:.6,color:cf(0),
    rings:[{t:0,rx:.10,rz:.085,oz:-.005},{t:ty(.90),rx:.158,rz:.105,oz:-.01},{t:ty(.98),rx:.168,rz:.108,oz:-.008},{t:ty(1.06),rx:.148,rz:.098,oz:0},
      {t:ty(1.12),rx:.142,rz:.097,oz:.004},{t:ty(1.22),rx:.158,rz:.108,oz:.012},{t:ty(1.32),rx:.178*BK,rz:.118,oz:.02},{t:ty(1.40),rx:.19*BK,rz:.115,oz:.015},
      {t:ty(1.46),rx:.18,rz:.10,oz:0},{t:ty(1.50),rx:.12,rz:.08,oz:-.01},{t:1,rx:.065,rz:.06,oz:-.01}],
    bump:(t,ph)=>{const y=.84+t*.69; let b=0; const fr=Math.PI/2, bk=-Math.PI/2;
      b+=mus*.016*gb(y,1.335,.06)*(gb(angD(ph,fr-.6),0,.42)+gb(angD(ph,fr+.6),0,.42));
      b+=mus*.007*gb(y,1.14,.08)*(gb(angD(ph,fr-.2),0,.16)+gb(angD(ph,fr+.2),0,.16))*(.35+.65*Math.max(0,Math.cos((y-1.065)*120)));
      b-=mus*.004*gb(angD(ph,fr),0,.05)*sm(1.02,1.1,y)*(1-sm(1.25,1.3,y));
      b+=mus*.006*gb(y,1.1,.06)*(gb(angD(ph,fr-.85),0,.25)+gb(angD(ph,fr+.85),0,.25));
      b+=mus*.01*gb(y,1.46,.04)*(gb(angD(ph,fr-1.1),0,.3)+gb(angD(ph,fr+1.1),0,.3)+gb(angD(ph,bk-.9),0,.4)+gb(angD(ph,bk+.9),0,.4));
      b+=.022*gb(y,.93,.05)*(gb(angD(ph,bk-.55),0,.45)+gb(angD(ph,bk+.55),0,.45));
      b-=mus*.006*sm(1.0,1.1,y)*(1-sm(1.38,1.45,y))*gb(angD(ph,bk),0,.18);
      b+=mus*.008*gb(y,1.36,.08)*(gb(angD(ph,bk-.7),0,.35)+gb(angD(ph,bk+.7),0,.35));
      return b;},
    weights:te=>{const y=.84+te*.69; if(y<1.0)return [[0,1]]; if(y<1.12)return blend(0,1,sm(1.0,1.12,y)); if(y<1.22)return [[1,1]]; if(y<1.32)return blend(1,2,sm(1.22,1.32,y)); if(y<1.49)return [[2,1]]; return blend(2,3,Math.min(.6,sm(1.49,1.56,y)));}}));
  // neck
  parts.push(tube({A:[0,1.45,-.012],B:[0,1.64,0],seg:S,nring:6,part:0,cap:2,color:cf(0),rings:[{t:0,rx:.056,rz:.058},{t:.5,rx:.048,rz:.051,oz:.004},{t:1,rx:.05,rz:.052}],
    weights:t=>t<.3?blend(2,3,sm(-.1,.3,t)):t>.75?blend(3,4,sm(.75,1.1,t)*.6):[[3,1]]}));
  // head
  parts.push(tube({A:[0,1.585,.012],B:[0,1.835,-.005],seg:S+8,nring:R+6,part:1,cap:4,color:cf(1),
    rings:[{t:0,rx:.05,rz:.055,oz:.025},{t:.12,rx:.062,rz:.07,oz:.02},{t:.3,rx:.074,rz:.088,oz:.01},{t:.5,rx:.082,rz:.098,oz:.003},{t:.72,rx:.083,rz:.1,oz:-.004},{t:.9,rx:.072,rz:.088,oz:-.006},{t:1,rx:.055,rz:.07,oz:-.008}],
    bump:(t,ph)=>.012*gb(t,.36,.08)*gb(angD(ph,Math.PI/2),0,.17)+.004*gb(t,.5,.05)*gb(angD(ph,Math.PI/2),0,.5)-.004*gb(t,.44,.05)*(gb(angD(ph,Math.PI/2-.45),0,.2)+gb(angD(ph,Math.PI/2+.45),0,.2)),
    weights:t=>t<.05?blend(3,4,.7):[[4,1]]}));
  if(opts.hair){ parts.push(tube({A:[0,1.69,-.012],B:[0,1.845,-.012],seg:S,nring:6,part:7,cap:3,color:cf(7),
    rings:[{t:0,rx:.086,rz:.104,oz:-.006},{t:.5,rx:.088,rz:.105},{t:1,rx:.06,rz:.075}],bump:(t,ph)=>-0.02*gb(angD(ph,Math.PI/2),0,.5)*(1-t),weights:()=>[[4,1]]})); }
  for(const side of [1,-1]){
    const m=side<0; const o=m?4:0; // bone offset for right side
    const cl=5+o, ua=6+o, fa=7+o, ha=8+o; const th=13+(m?3:0), sh=14+(m?3:0), ft=15+(m?3:0);
    parts.push(tube({A:[.15,1.47,-.015],B:[.235,1.335,-.02],seg:S,nring:6,part:2,bulk:BK,mirror:m,color:cf(2),rings:[{t:0,rx:.045*mus+.02*(1-mus),rz:.05},{t:.4,rx:.06*(.7+.3*mus),rz:.065*(.75+.25*mus)},{t:1,rx:.035,rz:.04}],weights:()=>[[cl,.35],[ua,.65]]}));
    parts.push(tube({A:[.195,1.43,-.015],B:[.235,1.155,-.035],seg:S,nring:R,part:2,bulk:BK,mirror:m,color:cf(2),
      rings:[{t:0,rx:.055,rz:.057},{t:.15,rx:.056,rz:.058},{t:.45,rx:.044+.004*mus,rz:.048+.006*mus,oz:.004*mus},{t:.8,rx:.04,rz:.043},{t:1,rx:.038,rz:.04}],
      bump:(t,ph)=>mus*(.008*gb(t,.5,.18)*gb(angD(ph,Math.PI/2),0,.6)+.006*gb(t,.4,.2)*gb(angD(ph,-Math.PI/2),0,.7)+.005*gb(t,.08,.1)),
      weights:t=>t<.12?blend(cl,ua,.7+.3*sm(-.1,.12,t)):t>.85?blend(ua,fa,sm(.85,1.1,t)*.5):[[ua,1]]}));
    parts.push(tube({A:[.235,1.155,-.035],B:[.255,.905,-.01],seg:S,nring:R,part:2,bulk:BK,mirror:m,color:cf(2),
      rings:[{t:0,rx:.039,rz:.041},{t:.22,rx:.044+.003*mus,rz:.046},{t:.6,rx:.034,rz:.032},{t:1,rx:.026,rz:.021}],
      bump:(t,ph)=>mus*.006*gb(t,.22,.14)*gb(angD(ph,(m?Math.PI:0)),0,.9),
      weights:t=>t<.15?blend(ua,fa,.5+.5*sm(-.15,.15,t)):t>.9?blend(fa,ha,.3):[[fa,1]]}));
    parts.push(tube({A:[.255,.905,-.01],B:[.262,.815,0],seg:Math.max(10,S-6),nring:5,part:3,mirror:m,color:cf(3),
      rings:[{t:0,rx:.018,rz:.03},{t:.5,rx:.017,rz:.043},{t:1,rx:.015,rz:.04}],weights:t=>t<.1?blend(fa,ha,.7):[[ha,1]]}));
    const fz=[[-.028,.06],[-.009,.075],[.01,.08],[.029,.074]];
    for(const [z,l] of fz) parts.push(tube({A:[.262,.82,z],B:[.25,.82-l,z+.004],seg:8,nring:3,part:3,cap:2,mirror:m,color:cf(3),rings:[{t:0,rx:.0095,rz:.0095},{t:1,rx:.0075,rz:.0075}],weights:()=>[[ha,1]]}));
    parts.push(tube({A:[.252,.88,.022],B:[.238,.83,.052],seg:8,nring:3,part:3,cap:2,mirror:m,color:cf(3),rings:[{t:0,rx:.012,rz:.012},{t:1,rx:.009,rz:.009}],weights:()=>[[ha,1]]}));
    parts.push(tube({A:[.092,.965,0],B:[.1,.525,.012],seg:S,nring:R+2,part:4,bulk:BK,mirror:m,color:cf(4),
      rings:[{t:0,rx:.09,rz:.095,oz:-.005},{t:.2,rx:.083,rz:.09,oz:.005},{t:.5,rx:.068+.004*mus,rz:.076+.004*mus,oz:.008},{t:.85,rx:.052,rz:.056},{t:1,rx:.048,rz:.052,oz:.005}],
      bump:(t,ph)=>mus*(.01*gb(t,.45,.17)*gb(angD(ph,Math.PI/2-.25),0,.45)+.008*gb(t,.72,.08)*gb(angD(ph,Math.PI/2+.7),0,.3)+.005*gb(t,.5,.2)*gb(angD(ph,-Math.PI/2),0,.6)),
      weights:t=>t<.15?blend(0,th,.5+.5*sm(-.1,.15,t)):t>.88?blend(th,sh,sm(.88,1.08,t)*.5):[[th,1]]}));
    parts.push(tube({A:[.1,.525,.012],B:[.105,.095,-.015],seg:S,nring:R+2,part:4,bulk:BK,mirror:m,color:cf(4),
      rings:[{t:0,rx:.048,rz:.052},{t:.2,rx:.05,rz:.057,oz:-.01*mus},{t:.35,rx:.049,rz:.056,oz:-.012*mus},{t:.7,rx:.036,rz:.038},{t:1,rx:.03,rz:.032}],
      bump:(t,ph)=>mus*(.008*gb(t,.28,.12)*(gb(angD(ph,-Math.PI/2-.45),0,.35)+gb(angD(ph,-Math.PI/2+.45),0,.35))+.003*gb(angD(ph,Math.PI/2),0,.15)),
      weights:t=>t<.12?blend(th,sh,.5+.5*sm(-.12,.12,t)):t>.9?blend(sh,ft,.35):[[sh,1]]}));
    parts.push(tube({A:[.105,.055,-.06],B:[.11,.03,.165],seg:Math.max(12,S-4),nring:8,part:5,mirror:m,color:cf(5),e:2.6,
      rings:[{t:0,rx:.034,rz:.042,oz:.005},{t:.3,rx:.044,rz:.05,oz:.018},{t:.7,rx:.047,rz:.03,oz:0},{t:1,rx:.04,rz:.02,oz:-.003}],
      weights:t=>t<.3?blend(ft,sh,.15*(1-t/.3)):[[ft,1]]}));
  }
  const geo=mergeGeometries(parts); geo.computeBoundingSphere();
  return geo;
}
export function makeSkinned(geo,mat){
  const bones=BN.map(n=>{const b=new THREE.Bone();b.name=n;return b;});
  bones.forEach((b,i)=>{const p=PAR[i];const rp=REST[i].clone();if(p>=0){rp.sub(REST[p]);bones[p].add(b);}b.position.copy(rp);});
  const mesh=new THREE.SkinnedMesh(geo,mat); mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones)); mesh.frustumCulled=false;
  return {mesh,bones};
}
// ---- pose helpers ----
const _e=new THREE.Euler(), _q=new THREE.Quaternion();
export class Pose{ constructor(){this.q=BN.map(()=>new THREE.Quaternion());this.root=new THREE.Vector3();}
  reset(){for(const q of this.q)q.identity();this.root.set(0,0,0);return this;}
  set(i,x,y=0,z=0,ord='XYZ'){this.q[i].setFromEuler(_e.set(x,y,z,ord));return this;}
  mul(i,x,y=0,z=0){_q.setFromEuler(_e.set(x,y,z));this.q[i].multiply(_q);return this;}
}
export function applyPose(bones,pose,a){ for(let i=0;i<bones.length;i++) bones[i].quaternion.slerp(pose.q[i],a); bones[0].position.lerp(new THREE.Vector3(REST[0].x,REST[0].y,REST[0].z).add(pose.root),a); }
// procedural gait cycle (shared)
export function gait(P,ph,amt,run){
  const s=Math.sin(ph), c=Math.cos(ph);
  const A=.45+.45*run, K=.5+1.0*run;
  P.set(BI.thighL,-s*A*amt+(run*.15)*amt).set(BI.thighR,s*A*amt+(run*.15)*amt);
  P.set(BI.shinL,Math.max(0,Math.sin(ph+1.4))*K*amt+.05).set(BI.shinR,Math.max(0,Math.sin(ph+1.4+Math.PI))*K*amt+.05);
  P.set(BI.footL,(c*.25-.05)*amt).set(BI.footR,(-c*.25-.05)*amt);
  const AA=.4+.5*run;
  P.set(BI.upperArmL,s*AA*amt,0,.08+.1*run).set(BI.upperArmR,-s*AA*amt,0,-.08-.1*run);
  P.set(BI.foreArmL,-(.25+1.1*run)*amt-.1).set(BI.foreArmR,-(.25+1.1*run)*amt-.1);
  P.set(BI.spine,.04+.18*run*amt,s*.12*amt,0).set(BI.chest,.03,s*.1*amt,0).set(BI.hips,0,-s*.1*amt,0);
  P.root.y=(Math.abs(Math.cos(ph))*.04*(1+run*1.5)-.02*run)*amt;
}
