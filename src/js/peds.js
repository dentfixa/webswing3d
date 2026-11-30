// Pedestrians (v4): retargeted CC0 clothed, textured characters (tevy + Grab3D, see CREDITS.md) on the UAL skeleton.
// A pool of fully skinned peds (AnimationMixer + IK reactions) and a GPU crowd (one InstancedMesh per character,
// skinned in the vertex shader from a baked bone texture, vertex-coloured LOD). Webbed crowd members are promoted into
// a skinned ped of the same character so every person gets the full hit reaction. Reactions depend on where the web
// lands and on the shot direction (fall direction follows the shot).
import * as THREE from 'three';
import { makeChar, bakeCrowd, ik2, rotAxis, wpos } from './rig.js';
import { rng, clamp, damp, addPatch } from './util.js';

const C=h=>new THREE.Color(h);
// garment palette: k-means of clothing pixels in CC photos of Times Square / 8th Ave (refs/, CREDITS.md) + a few street accents
const TOPS=['#141214','#1f1c1e','#2b2d35','#473d40','#56565a','#657279','#8a9295','#bdc2c0','#2d1b17','#442a21','#6c2f25','#836663','#c69047','#2c3468','#8e1f24','#4a4f2e','#d8cfbd','#3c5578'];
const SUITS=['#1f1c1e','#2b2d35','#2c3468','#473d40','#56565a','#442a21'];
const WALKS={m:['Walk_Loop','Walk_Loop','Walk_Formal_Loop','Walk_Carry_Loop'],f:['Walk_Loop','Walk_Loop','Walk_Formal_Loop']}, IDLES=['Idle_Loop','Idle_TalkingPhone_Loop','Idle_Talking_Loop','Idle_FoldArms_Loop'];
const BAKE_HI=['Walk_Loop','Walk_Formal_Loop','Walk_Carry_Loop','Jog_Fwd_Loop','Idle_Loop','Idle_TalkingPhone_Loop','Idle_Talking_Loop','Idle_FoldArms_Loop'];
const BAKE_LITE=['Walk_Loop','Walk_Formal_Loop','Jog_Fwd_Loop','Idle_Loop','Idle_TalkingPhone_Loop'];
const STRIDE={Walk_Loop:1.45,Walk_Formal_Loop:1.4,Walk_Carry_Loop:1.3,Jog_Fwd_Loop:2.4};
const NOTINT={doctor:1}; // lab coat stays white (v4a); v4b: meta.notint

// ---------- garment recolour (shared by skinned peds and the crowd) ----------
// top garment = bind-pose torso/sleeve band, minus skin-like texels; recolour keeps the texture's shading and detail
const TINT_FRAG=`
{ vec3 c=diffuseColor.rgb; float mx=max(c.r,max(c.g,c.b)); float sat=(c.r-c.b)/(mx+1e-4);
  float skin=step(c.b,c.g)*step(c.g,c.r)*smoothstep(.22,.32,sat)*(1.-smoothstep(.74,.84,sat))*(1.-step(.35,(c.g-c.b)/(c.r+1e-4)))*step(.015,mx);
  vec3 p=vBind; float ax=abs(p.x); float h=uBand.x;
  float torso=step(h*1.06,p.y)*step(p.y,h*1.56)*step(ax,.26);
  float sleeve=step(.2,ax)*step(ax,h*.66)*step(h*1.38,p.y)*step(p.y,h*1.64);
  float k=clamp(torso+sleeve,0.,1.)*(1.-skin)*tTint.w;
  float l=dot(c,vec3(.2126,.7152,.0722)); vec3 rc=tTint.rgb*clamp(.5+2.6*l,.35,1.6);
  diffuseColor.rgb=mix(c,rc,k); }`;
function tintPatch(crowd){ return (s)=>{
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
varying vec3 vBind; ${crowd?`varying vec4 vTint; uniform sampler2D uBones; attribute vec4 skinIndex; attribute vec4 skinWeight; attribute vec4 iAnim; attribute vec4 iCol;
vec3 unpk(float p){ return vec3(floor(p/65536.),mod(floor(p/256.),256.),mod(p,256.))/255.; }
mat4 boneM(float row,float b){ int x=int(b)*3, y=int(row); return transpose(mat4(texelFetch(uBones,ivec2(x,y),0),texelFetch(uBones,ivec2(x+1,y),0),texelFetch(uBones,ivec2(x+2,y),0),vec4(0.,0.,0.,1.))); }
mat4 skinM(float row){ return boneM(row,skinIndex.x)*skinWeight.x+boneM(row,skinIndex.y)*skinWeight.y+boneM(row,skinIndex.z)*skinWeight.z+boneM(row,skinIndex.w)*skinWeight.w; }`:''}`)
   .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
vBind=position; ${crowd?`float nf=iAnim.y; float fr=fract(iAnim.z)*nf; float f0=floor(fr); float f1=mod(f0+1.,nf); float fw=fr-f0; mat4 SM=skinM(iAnim.x+f0)*(1.-fw)+skinM(iAnim.x+f1)*fw;
objectNormal=mat3(SM)*objectNormal; if(dot(objectNormal,objectNormal)<1e-12) objectNormal=vec3(0.,1.,0.); /* t30: zero normal -> NaN on desktop GPUs -> bloom black block */ vec3 tc=unpk(iCol.x); vTint=vec4(pow(tc,vec3(2.2)),iCol.y);`:''}`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
${crowd?'transformed=(SM*vec4(position,1.)).xyz;':''}`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vBind; uniform vec2 uBand; ${crowd?'varying vec4 vTint;\n#define tTint vTint':'uniform vec4 tTint;'}`)
   .replace('#include <color_fragment>','#include <color_fragment>\n'+TINT_FRAG);
}; }

export function makePeds(scene,R,P,city,web,A,blocks,pedPos,lerpAng){
  const rand=rng(777);
  const pick=a=>a[Math.floor(rand()*a.length)];
  const ids=A.ppl.ids, meta=A.ppl.meta;
  const vkey=id=>'p_'+id;
  function look(vid){ const M=meta[vid]; const g=M.g;
    const suit=M.suit||vid==='business'; const tint= (NOTINT[vid]||M.notint)? 0 : (rand()<(M.rb?.6:.4)?0:1); const top=C(pick(suit?SUITS:TOPS));
    return {vid,g,top,tint,scale:.96+rand()*.08,walk:pick(suit?['Walk_Formal_Loop','Walk_Loop']:WALKS[g]),idle:pick(IDLES)}; }
  const strideK=vid=>meta[vid].hips/.949;
  const newMat=(vid,crowd)=>{ const T=A.ppl.tex[vid]; const m= (T&&T.d&&!crowd)? new THREE.MeshStandardMaterial({map:T.d,normalMap:T.n,roughness:T.r?1:.72,roughnessMap:T.r||null,alphaMap:T.a||null,alphaTest:T.a?.45:0,side:T.a?THREE.DoubleSide:THREE.FrontSide,metalness:0}) : new THREE.MeshStandardMaterial({vertexColors:true,roughness:.75,metalness:0});
    R.setupMat(m); m.userData.u={tTint:{value:new THREE.Vector4(1,1,1,0)},uBand:{value:new THREE.Vector2(meta[vid].hips,0)}}; return m; };
  function setLook(p,L){ const u=p.mat.userData.u; const c=L.top.clone().convertSRGBToLinear(); u.tTint.value.set(c.r,c.g,c.b,L.tint); p.look=L; p.root.scale.setScalar(L.scale); p.scale=L.scale*strideK(p.vid); }
  // ---------- skinned ped pool ----------
  const peds=[];
  const N=P.peds+(P.pedPool||0);
  for(let k=0;k<N;k++){ const vid=ids[k%ids.length]; const mat=newMat(vid,false); addPatch(mat,s=>{ Object.assign(s.uniforms,mat.userData.u); tintPatch(false)(s); },'tint-ped');
    const ch=makeChar(A,vkey(vid),{body:mat});
    const root=new THREE.Object3D(); root.add(ch.root); scene.add(root);
    const C2=A.clipsFor[vkey(vid)]; const acts={}; for(const n of [...new Set([...WALKS.m,...WALKS.f,...IDLES,'Jog_Fwd_Loop','Sprint_Loop','Hit_Head','Hit_Chest','Hit_Knockback','Death01','Crouch_Idle_Loop','LayToIdle'])]){ const a=ch.mixer.clipAction(C2[n]); a.enabled=true; a.setEffectiveWeight(0); a.play(); acts[n]=a; }
    for(const n of ['Hit_Head','Hit_Chest','Hit_Knockback','Death01','LayToIdle']){ acts[n].setLoop(THREE.LoopOnce); acts[n].clampWhenFinished=true; }
    const b=blocks[Math.floor(rand()*blocks.length)]; const off=1.3+rand()*2.2; const rect=[b.bx0+off,b.bz0+off,b.bx1-off,b.bz1-off];
    const p={kind:'ped',vid,g:vid,ch,mat,root,mesh:ch.body,bones:ch.bones,acts,w:{},rect,per:2*((rect[2]-rect[0])+(rect[3]-rect[1])),s:0,dir:rand()<.5?1:-1,speed:1.0+rand()*.45,phase:rand(),
      state:'walk',t:0,vel:new THREE.Vector3(),theta:0,omega:0,yaw:0,spin:0,scale:1,hits:0,fleeT:0,stand:rand()<.1,react:null,webs:[]};
    for(const n in acts) p.w[n]=0;
    p.s=rand()*p.per; setLook(p,look(vid)); peds.push(p);
    { const cl=p.stand?p.look.idle:p.look.walk; p.w[cl]=1; acts[cl].setEffectiveWeight(1); acts[cl].time=p.phase*acts[cl].getClip().duration; ch.mixer.update(0); } // posed from the first visible frame
    if(k>=P.peds){ p.state='reserve'; root.visible=false; }
  }
  // ---------- GPU crowd ----------
  const crowd=[], crowdMeshes=[];
  if(P.crowd>0){
    const BAKE=P.lite?BAKE_LITE:BAKE_HI;
    const per=ids.map(()=>[]);
    for(let k=0;k<P.crowd;k++){ const vi=Math.floor(rand()*ids.length); const vid=ids[vi]; const L=look(vid);
      const b=blocks[Math.floor(rand()*blocks.length)]; const off=1.2+rand()*2.6; const rect=[b.bx0+off,b.bz0+off,b.bx1-off,b.bz1-off];
      const stand=rand()<.12; let clip=stand?L.idle:L.walk; if(!BAKE.includes(clip)) clip=stand?'Idle_Loop':'Walk_Loop';
      const a={kind:'crowd',vi,vid,g:vid,look:L,rect,per:2*((rect[2]-rect[0])+(rect[3]-rect[1])),s:0,dir:rand()<.5?1:-1,speed:stand?0:1.05+rand()*.5,phase:rand(),scale:L.scale,sk:L.scale*strideK(vid),alive:true,fleeT:0,yaw:rand()*6.28,pos:new THREE.Vector3(),idx:per[vi].length,stand,clip};
      a.s=rand()*a.per; per[vi].push(a); crowd.push(a); }
    for(let vi=0;vi<ids.length;vi++){ const vid=ids[vi], list=per[vi]; if(!list.length) continue; const bk=bakeCrowd(A,vkey(vid),BAKE,P.lite?15:24);
      const lod=A[vkey(vid)+'Lod'].body; const g=lod.geometry.clone();
      for(const n of ['skinIndex','skinWeight']){ const a=g.attributes[n]; const f=new Float32Array(a.count*4); for(let i=0;i<a.count;i++) for(let c=0;c<4;c++) f[i*4+c]=a.getComponent(i,c); g.setAttribute(n,new THREE.BufferAttribute(f,4)); }
      for(const n of Object.keys(g.attributes)) if(!['position','normal','color','skinIndex','skinWeight'].includes(n)) g.deleteAttribute(n);
      { const N=g.attributes.normal; let fixd=0; if(N) for(let i=0;i<N.count;i++){ const x=N.getX(i),y=N.getY(i),z=N.getZ(i); if(!(x*x+y*y+z*z>1e-8)){ N.setXYZ(i,0,1,0); fixd++; } } if(fixd) console.info('crowd',vid,'fixed zero normals',fixd); } // t30
      const m=newMat(vid,true); m.userData.bones={value:bk.tex};
      addPatch(m,s=>{ s.uniforms.uBones=m.userData.bones; s.uniforms.uBand=m.userData.u.uBand; tintPatch(true)(s); },'crowd-'+vid);
      const n=list.length; const mk=(sz)=>new THREE.InstancedBufferAttribute(new Float32Array(n*sz),sz);
      const iAnim=mk(4), iCol=mk(4); const pk=c=>{ const q=x=>Math.round(clamp(x,0,1)*255); return q(c.r)*65536+q(c.g)*256+q(c.b); }; iAnim.setUsage(THREE.DynamicDrawUsage);
      for(const a of list){ const L=a.look, i=a.idx; iCol.setXYZW(i,pk(L.top),L.tint,0,0);
        const inf=bk.info[a.clip]||bk.info.Walk_Loop; iAnim.setXYZW(i,inf.row,inf.nf,a.phase,rand()); }
      g.setAttribute('iAnim',iAnim); g.setAttribute('iCol',iCol);
      const im=new THREE.InstancedMesh(g,m,n); im.frustumCulled=false; im.castShadow=!P.lite; im.receiveShadow=true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if(!P.lite){ const dm=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}); addPatch(dm,s=>{ s.uniforms.uBones=m.userData.bones;
          s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
uniform sampler2D uBones; attribute vec4 iAnim; attribute vec4 skinIndex; attribute vec4 skinWeight;
mat4 boneM(float row,float b){ int x=int(b)*3, y=int(row); return transpose(mat4(texelFetch(uBones,ivec2(x,y),0),texelFetch(uBones,ivec2(x+1,y),0),texelFetch(uBones,ivec2(x+2,y),0),vec4(0.,0.,0.,1.))); }`)
          .replace('#include <begin_vertex>',`#include <begin_vertex>
{ float fr=floor(fract(iAnim.z)*iAnim.y); float r=iAnim.x+fr; mat4 SM=boneM(r,skinIndex.x)*skinWeight.x+boneM(r,skinIndex.y)*skinWeight.y+boneM(r,skinIndex.z)*skinWeight.z+boneM(r,skinIndex.w)*skinWeight.w; transformed=(SM*vec4(position,1.)).xyz; }`); },'crowddepth');
        im.customDepthMaterial=dm; }
      scene.add(im); crowdMeshes[vi]={m:im,iAnim,list,bk}; }
  }
  const _m=new THREE.Matrix4(), _q=new THREE.Quaternion(), _s=new THREE.Vector3(), _y=new THREE.Vector3(0,1,0), Z0=new THREE.Matrix4().makeScale(0,0,0);
  function updateCrowd(dt){
    for(const cm of crowdMeshes){ if(!cm) continue; const arr=cm.iAnim.array, bk=cm.bk;
      for(const a of cm.list){
        if(!a.alive){ cm.m.setMatrixAt(a.idx,Z0); continue; }
        let sp=a.speed, clip=a.clip; if(a.fleeT>0){ a.fleeT-=dt; sp=3.4; clip='Jog_Fwd_Loop'; } else if(a.stand){ sp=0; }
        sp*=(a.slow??1); a.sp=sp;
        if(sp>0){ a.s+=a.dir*sp*dt; const [x,z]=pedPos(a,a.s); const [x2,z2]=pedPos(a,a.s+a.dir*.5); a.pos.set(x+(a.ox||0),.15,z+(a.oz||0)); a.yaw=lerpAng(a.yaw,Math.atan2(x2-x,z2-z),damp(8,dt)); }
        else { const [x,z]=pedPos(a,a.s); a.pos.set(x+(a.ox||0),.15,z+(a.oz||0)); }
        const inf=bk.info[clip]; a.phase+= sp>0? dt*sp/((STRIDE[clip]||1.45)*a.sk) : dt/inf.dur;
        arr[a.idx*4]=inf.row; arr[a.idx*4+1]=inf.nf; arr[a.idx*4+2]=a.phase;
      } }
    separate(dt);
    for(const cm of crowdMeshes){ if(!cm) continue;
      for(const a of cm.list){ if(!a.alive) continue; _q.setFromAxisAngle(_y,a.yaw); _s.setScalar(a.scale); _m.compose(a.pos,_q,_s); cm.m.setMatrixAt(a.idx,_m); }
      cm.m.instanceMatrix.needsUpdate=true; cm.iAnim.needsUpdate=true; }
  }
  // ---------- t36: people never walk through people ----------
  // Every walker keeps a small world-space offset (ox,oz) from its sidewalk loop. Each frame: (1) anticipate - someone ahead within
  // 2.2 m in your path -> sidestep away from them (oncoming: keep right) and slow down behind slower walkers; offsets ease back to the
  // loop when the way is clear; (2) hard separation - no two centres closer than PR (0.6 m = two ~0.3 m bodies); standing / reacting
  // people act as heavy obstacles. Covers the GPU crowd and the skinned peds together.
  const PR=.6, PCELL=2.5, PG=new Map(), AG=[]; const pkey=(cx,cz)=>cx*65536+cz;
  let pedColl={pairs:0,minD:9}, sepF=0;
  const AGP=[]; let agn=0; const ag=()=>{ let e=AGP[agn]; if(!e){ e={}; AGP[agn]=e; } agn++; return e; };
  function separate(dt){ agn=0;
    for(const a of crowd){ if(!a.alive) continue; const e=ag(); e.o=a; e.p=a.pos; e.sp=a.sp||0; e.mov=e.sp>0; e.hx=Math.sin(a.yaw); e.hz=Math.cos(a.yaw); e.fixed=false; e.skin=false; }
    for(const p of peds){ if(p.state==='reserve'||!p.root.visible) continue; if(p.gb&&p.gb.c.y>1.6) continue; const w=p.state==='walk'||p.state==='flee'; const e=ag(); e.o=p; e.p=p.root.position; e.sp=p.sp||0; e.mov=w&&e.sp>0; e.hx=Math.sin(p.yaw); e.hz=Math.cos(p.yaw); e.fixed=!w; e.skin=true; }
    AG.length=0; for(let i=0;i<agn;i++) AG.push(AGP[i]);
    const grid=()=>{ for(const L of PG.values()) L.length=0; for(let i=0;i<AG.length;i++){ const q=AG[i].p; const k=pkey(Math.floor(q.x/PCELL),Math.floor(q.z/PCELL)); let L=PG.get(k); if(!L){L=[];PG.set(k,L);} L.push(i); } };
    const near=(q,r,cb)=>{ const c0=Math.floor((q.x-r)/PCELL),c1=Math.floor((q.x+r)/PCELL),d0=Math.floor((q.z-r)/PCELL),d1=Math.floor((q.z+r)/PCELL);
      for(let cx=c0;cx<=c1;cx++) for(let cz=d0;cz<=d1;cz++){ const L=PG.get(pkey(cx,cz)); if(L) for(const j of L) cb(j); } };
    grid();
    // (1) anticipation -> steer + slow, applied to offsets (next frame's path point already carries them)
    sepF++; for(let i=0;i<AG.length;i++){ const A=AG[i]; const o=A.o; if(A.fixed) continue; if((i+sepF)&1){ if(o.st){ const rx=A.hz, rz=-A.hx, st=o.st*1.1*dt; o.ox=(o.ox||0)+rx*st; o.oz=(o.oz||0)+rz*st; } continue; } let steer=0, slow=1;
      if(A.mov){ near(A.p,2.2,j=>{ if(j===i) return; const B=AG[j]; const rx=B.p.x-A.p.x, rz=B.p.z-A.p.z; const f=rx*A.hx+rz*A.hz; if(f<=0||f>2.2) return;
          const l=rx*A.hz-rz*A.hx; if(Math.abs(l)>.75) return; const same=A.hx*B.hx+A.hz*B.hz;
          const side= Math.abs(l)>.06? -Math.sign(l) : (same<-.3? -1 : ((i*7919)%2?1:-1)); // oncoming head-on: both keep to the same hand
          steer+=side*(1-f/2.2)*(1-Math.abs(l)/.75*.5);
          if(same>.5&&B.sp<A.sp&&Math.abs(l)<.5) slow=Math.min(slow,Math.max(B.sp/Math.max(A.sp,.01),Math.min(1,Math.max(0,(f-.7)/1.2))));
          if(!B.mov&&Math.abs(l)<.45&&f<1.0) slow=Math.min(slow,Math.max(0,(f-.62)/.4)); }); }
      o.slow=o.slow===undefined?slow:o.slow+(slow-o.slow)*Math.min(1,dt*6);
      const rx=A.hz, rz=-A.hx; // walker's lateral axis
      o.st=Math.abs(steer)>1e-3?Math.max(-1,Math.min(1,steer)):0;
      if(Math.abs(steer)>1e-3){ const st=Math.max(-1,Math.min(1,steer))*1.1*dt; o.ox=(o.ox||0)+rx*st; o.oz=(o.oz||0)+rz*st; }
      else if(o.ox||o.oz){ const L=Math.hypot(o.ox,o.oz), d=Math.min(L,.3*dt); o.ox-=o.ox/L*d; o.oz-=o.oz/L*d; }
      const L=Math.hypot(o.ox||0,o.oz||0); if(L>1.2){ o.ox*=1.2/L; o.oz*=1.2/L; } }
    // (2) hard separation (moves position and offset together, so it sticks)
    pedColl.pairs=0; pedColl.minD=9;
    for(let it=0;it<3;it++){ if(it) grid(); let moved=0; // usually done after 1-2
      for(let i=0;i<AG.length;i++){ const A=AG[i]; near(A.p,PR,j=>{ if(j<=i) return; const B=AG[j]; let dx=B.p.x-A.p.x, dz=B.p.z-A.p.z; let d=Math.hypot(dx,dz);
          if(it===0&&d<pedColl.minD) pedColl.minD=d; if(d>=PR) return; if(it===0) pedColl.pairs++;
          if(d<1e-4){ dx=A.hz*((i+j)%2?1:-1); dz=-A.hx*((i+j)%2?1:-1); d=1; } else { dx/=d; dz/=d; d=d; }
          const pen=PR-(d===1&&Math.hypot(B.p.x-A.p.x,B.p.z-A.p.z)<1e-4?0:d);
          let wa=A.fixed?0:A.mov?1:.25, wb=B.fixed?0:B.mov?1:.25; if(wa+wb===0){ wa=wb=.5; if(A.fixed&&B.fixed) return; } const sa=pen*wa/(wa+wb), sb=pen*wb/(wa+wb);
          A.p.x-=dx*sa; A.p.z-=dz*sa; B.p.x+=dx*sb; B.p.z+=dz*sb;
          if(!A.fixed){ A.o.ox=(A.o.ox||0)-dx*sa; A.o.oz=(A.o.oz||0)-dz*sa; } if(!B.fixed){ B.o.ox=(B.o.ox||0)+dx*sb; B.o.oz=(B.o.oz||0)+dz*sb; } moved++; }); }
      if(!moved) break; }
    for(const A of AG) if(A.skin&&!A.fixed) A.o.root.updateMatrixWorld(true);
  }
  function clearWebs(p){ for(const w of p.webs) w.parent&&w.parent.remove(w); p.webs.length=0; }
  // swap a crowd instance for a skinned ped (same body, same clothes) so it can play the full reaction
  function promote(a){
    let p=peds.find(q=>q.state==='reserve'&&q.vid===a.vid);
    if(!p){ let bd=-1; for(const q of peds) if(q.vid===a.vid&&q.state!=='walk'&&q.state!=='reserve'){ const d=q.root.position.distanceTo(a.pos); if(d>bd){bd=d;p=q;} } }
    if(!p){ let bd=-1; for(const q of peds) if(q.vid===a.vid&&q.state==='walk'){ const d=q.root.position.distanceTo(a.pos); if(d>bd&&d>40){bd=d;p=q;} } }
    if(!p) return null;
    clearWebs(p); setLook(p,a.look);
    p.root.visible=true; p.root.position.copy(a.pos); p.yaw=a.yaw; p.root.quaternion.setFromAxisAngle(_y,a.yaw);
    p.rect=a.rect; p.per=a.per; p.s=a.s; p.ox=a.ox||0; p.oz=a.oz||0; p.slow=1; p.dir=a.dir; p.stand=a.stand; p.speed=a.speed||1.2; p.state='walk'; p.hits=0; p.react=null; p.vel.set(0,0,0); p.theta=0; p.omega=0; p.spin=0;
    p.look.walk=a.stand?p.look.walk:a.clip; if(a.stand) p.look.idle=a.clip;
    const cl=a.fleeT>0?'Jog_Fwd_Loop':a.stand?p.look.idle:p.look.walk; for(const n in p.w){ p.w[n]=n===cl?1:0; p.acts[n].setEffectiveWeight(p.w[n]); }
    if(!p.acts[cl]) return null; p.acts[cl].time=(a.phase%1)*p.acts[cl].getClip().duration; p.ch.mixer.update(0); p.root.updateMatrixWorld(true);
    a.alive=false; return p;
  }
  // ---------- per-frame skinned peds ----------
  const UPV=new THREE.Vector3(0,1,0);
  function updatePeds(dt){
    for(const p of peds){ if(p.state==='reserve') continue;
      const T={}; const B=p.bones;
      if(p.state==='walk'||p.state==='flee'){
        let sp=p.state==='flee'?3.6:(p.stand?0:p.speed); if(p.state==='flee'){ p.fleeT-=dt; if(p.fleeT<=0) p.state='walk'; }
        sp*=(p.slow??1); p.sp=sp; if(p.rx||p.rz){ const L=Math.hypot(p.rx,p.rz), d=Math.min(L,1.4*dt); if(L<.01){p.rx=p.rz=0;} else {p.rx-=p.rx/L*d; p.rz-=p.rz/L*d;} }
        if(sp>0){ p.s+=p.dir*sp*dt; const [x,z]=pedPos(p,p.s); const [x2,z2]=pedPos(p,p.s+p.dir*.5); p.root.position.set(x+(p.ox||0)+(p.rx||0),.15,z+(p.oz||0)+(p.rz||0)); p.yaw=lerpAng(p.yaw,Math.atan2(x2-x,z2-z),damp(8,dt)); }
        else if(p.rect){ const [x,z]=pedPos(p,p.s); p.root.position.set(x+(p.ox||0)+(p.rx||0),.15,z+(p.oz||0)+(p.rz||0)); } // t36: standing peds were never placed (stacked at the origin)
        p.root.quaternion.setFromAxisAngle(UPV,p.yaw);
        const cl=p.state==='flee'?'Jog_Fwd_Loop':sp>0?p.look.walk:p.look.idle; T[cl]=1;
        if(sp>0){ p.phase=(p.phase+dt*sp/((STRIDE[cl]||1.45)*p.scale))%1; p.acts[cl].time=p.phase*p.acts[cl].getClip().duration; p.acts[cl].timeScale=0; }
        else p.acts[cl].timeScale=1;
      } else react(p,dt,T);
      const kb=damp(p.state==='walk'||p.state==='flee'?6:14,dt); for(const n in p.acts){ p.w[n]+=((T[n]||0)-p.w[n])*kb; p.acts[n].setEffectiveWeight(p.w[n]); }
      p.ch.mixer.update(dt); p.root.updateMatrixWorld(true);
      if(p.react) reactIK(p,dt);
    }
  }
  // ----- reactions -----
  // r.type: head | chest | arm | trip | hop | back ; r.dir: horizontal shot direction; falls go along r.dir
  function startReact(p,type,sd,h){
    const r={type,t:0,dir:sd.clone(),side:1,fallen:false,wall:null,landed:false}; p.react=r; p.state='react'; p.vel.set(0,0,0); p.theta=0; p.omega=0; p.spin=0; p.tiltAxis=new THREE.Vector3();
    const fw=new THREE.Vector3(Math.sin(p.yaw),0,Math.cos(p.yaw));
    const faceShooter=()=>{ p.yaw=Math.atan2(-sd.x,-sd.z); }, faceAway=()=>{ p.yaw=Math.atan2(sd.x,sd.z); };
    const B=p.bones, wv=new THREE.Vector3();
    if(type==='head'){ faceShooter(); r.clip='Hit_Head'; p.vel.copy(sd).multiplyScalar(1.6); web.cocoon && p.webs.push(web.cocoon(B.Head,new THREE.Vector3(0,.09,.04),new THREE.Vector3(.14,.15,.14)));
      p.acts.Hit_Head.reset().play(); }
    else if(type==='chest'){ faceShooter(); r.clip='Hit_Knockback'; p.acts.Hit_Knockback.reset().play(); p.vel.copy(sd).multiplyScalar(6.5); p.vel.y=2.2;
      const c=p.root.position.clone().setY(1.2); const hw=city.raycast(c,sd,4.5); if(hw&&hw.normal.y===0){ r.wall=hw; r.wallPos=hw.point.clone().addScaledVector(hw.normal,.2); p.yaw=Math.atan2(hw.normal.x,hw.normal.z); p.vel.y=1; }
      p.webs.push(web.cocoon(B.spine_03,new THREE.Vector3(0,.05,.0),new THREE.Vector3(.26,.24,.2))); }
    else if(type==='arm'){ // which arm: the side the web hit relative to the body
      const right=new THREE.Vector3(-Math.cos(p.yaw),0,Math.sin(p.yaw)); const off=h.point.clone().sub(p.root.position); r.side=off.dot(right)>0?-1:1; // +1 = left arm
      const tq=new THREE.Vector3().crossVectors(off.setY(0),sd).y; p.spin=(tq>0?1:-1)*(7+Math.random()*3); r.clip='Idle_Loop'; p.vel.copy(sd).multiplyScalar(1.2);
      p.webs.push(web.cocoon(r.side>0?B.upperarm_l:B.upperarm_r,new THREE.Vector3(0,.12,0),new THREE.Vector3(.14,.22,.14)),web.cocoon(B.spine_02,new THREE.Vector3(r.side*.12,0,0),new THREE.Vector3(.2,.2,.18))); }
    else if(type==='trip'){ faceAway(); r.clip='Idle_Loop'; p.vel.copy(sd).multiplyScalar(Math.max(2.2,p.speed*1.2)); p.theta=.12; p.omega=.7;
      p.webs.push(web.cocoon(B.calf_l,new THREE.Vector3(0,.15,0),new THREE.Vector3(.17,.24,.16))); }
    else if(type==='hop'){ faceAway(); r.clip='Idle_Loop'; r.hops=3+Math.floor(Math.random()*2); r.hopT=0; p.vel.copy(sd).multiplyScalar(1.1);
      p.webs.push(web.cocoon(B.calf_l,new THREE.Vector3(-.1,.18,0),new THREE.Vector3(.24,.32,.18))); }
    else if(type==='back'){ faceAway(); r.clip='Jog_Fwd_Loop'; p.vel.copy(sd).multiplyScalar(4.2); r.stumble=.55; p.webs.push(web.cocoon(B.spine_03,new THREE.Vector3(0,.05,-.08),new THREE.Vector3(.26,.24,.2))); }
    p.root.quaternion.setFromAxisAngle(UPV,p.yaw);
  }
  const topple=(p,dt,dir)=>{ // inverted pendulum about the feet, dir=+1 forward (face down) / -1 backward
    if(p.theta<1.52){ p.omega+=1.5*9.81/1.7*Math.sin(Math.max(p.theta,.1))*dt; p.theta=Math.min(1.52,p.theta+p.omega*dt); if(p.theta>=1.52){ p.omega=0; return true; } } return p.theta>=1.52; };
  function react(p,dt,T){ const r=p.react; if(r.type==='grab'){ T[r.pose==='getup'?'Crouch_Idle_Loop':'Idle_Loop']=1; return; } /* t40: position/orientation driven by grab.js */ r.t+=dt; const t=r.t; const pos=p.root.position;
    const slide=(k)=>{ pos.addScaledVector(p.vel,dt); p.vel.multiplyScalar(Math.exp(-k*dt)); };
    const setRot=(pitch)=>{ p.root.quaternion.setFromAxisAngle(UPV,p.yaw); if(pitch) p.root.rotateX(pitch); };
    if(r.type==='head'){ slide(2.2); T[t<.55?'Hit_Head':(t<3.2?'Idle_Loop':'Crouch_Idle_Loop')]=1; setRot(0); pos.y=.15; }
    else if(r.type==='chest'){
      if(r.wall){ pos.lerp(r.wallPos.clone().setY(.15+Math.min(.35,t*.8)),damp(9,dt)); T[t<.25?'Hit_Chest':'Idle_Loop']=1; setRot(0); }
      else { pos.x+=p.vel.x*dt; pos.z+=p.vel.z*dt; p.vel.y-=9.81*dt; pos.y=Math.max(.15,pos.y+p.vel.y*dt); if(pos.y<=.15){ p.vel.x*=Math.exp(-6*dt); p.vel.z*=Math.exp(-6*dt); p.vel.y=0; }
        T.Hit_Knockback=1; setRot(0); } }
    else if(r.type==='arm'){ slide(1.5); p.yaw+=p.spin*dt; p.spin*=Math.exp(-1.6*dt); T[Math.abs(p.spin)>2?'Idle_Loop':'Idle_Loop']=1; setRot(0); pos.y=.15; }
    else if(r.type==='trip'){ slide(2.6); const down=topple(p,dt); T.Idle_Loop=1; setRot(p.theta); pos.y=.15+Math.sin(p.theta)*.13; r.fallen=down; }
    else if(r.type==='hop'){ r.hopT+=dt; const per=.48; const n=Math.floor(r.hopT/per);
      if(n<r.hops){ const ph=(r.hopT%per)/per; pos.y=.15+Math.sin(ph*Math.PI)*.28; pos.addScaledVector(p.vel,dt); setRot(.08*Math.sin(ph*Math.PI*2)); }
      else { if(!r.fallT){ r.fallT=t; p.theta=.15; p.omega=.9; } slide(3); const down=topple(p,dt); setRot(p.theta); pos.y=.15+Math.sin(p.theta)*.13; r.fallen=down; }
      T.Idle_Loop=1; }
    else if(r.type==='back'){ if(t<r.stumble){ T.Jog_Fwd_Loop=1; p.acts.Jog_Fwd_Loop.timeScale=1.6; slide(.8); setRot(.25*t/r.stumble); pos.y=.15; }
      else { if(!r.fallT){ r.fallT=t; p.theta=.3; p.omega=1.4; } slide(2.4); const down=topple(p,dt); T.Idle_Loop=1; setRot(p.theta); pos.y=.15+Math.sin(p.theta)*.13; r.fallen=down; } }
  }
  const _v=new THREE.Vector3();
  function reactIK(p,dt){ const r=p.react, B=p.bones, t=r.t; const Rq=p.root.getWorldQuaternion(new THREE.Quaternion()); const Lv=(x,y,z)=>new THREE.Vector3(x,y,z).applyQuaternion(Rq); const X=Lv(1,0,0);
    const s=p.scale; const arm=(sd)=>sd>0?[B.upperarm_l,B.lowerarm_l,B.hand_l]:[B.upperarm_r,B.lowerarm_r,B.hand_r];
    const leg=(sd)=>sd>0?[B.thigh_l,B.calf_l,B.foot_l]:[B.thigh_r,B.calf_r,B.foot_r];
    const hp=wpos(B.Head,new THREE.Vector3());
    if(r.type==='head' && t>.3){ const k=clamp((t-.3)/.25,0,1); const sh=Math.sin(t*9)*(t<3?1:.4);
      for(const sd of [1,-1]){ const a=arm(sd); ik2(a[0],a[1],a[2],hp.clone().add(Lv(sd*.06,.0+.03*sh*sd,.13)),Lv(sd,-.6,-.2),k); }
      rotAxis(B.neck_01,Lv(0,1,0),.35*sh*k); rotAxis(B.spine_03,X,(-.2+.1*Math.sin(t*5))*k*(t<3.2?1:0)); }
    if(r.type==='chest'){ if(r.wall){ const k=clamp(t/.25,0,1); const w=Math.sin(t*7)*Math.exp(-t*.25); // spread-eagled, glued to the wall
        // webbed to the wall (v4b): one arm pinned low against the wall, the other hand tearing at the web on the chest,
        // knees bent with the feet dangling, back and head slumped forward; it struggles in bursts, not a T or a Y
        const pin=r.side>0?1:-1;
        for(const sd of [1,-1]){ const a=arm(sd); const s0=wpos(a[0],new THREE.Vector3()); const tug=.06*Math.sin(t*9+sd)*Math.exp(-t*.3);
          if(sd===pin) ik2(a[0],a[1],a[2],s0.add(Lv(sd*.30,-.42,-.06)),Lv(sd*.3,-.2,1),k);
          else ik2(a[0],a[1],a[2],s0.add(Lv(-sd*.18+tug,-.30+tug,.26)),Lv(sd,-.6,-.3),k);
          const l=leg(sd); const h0=wpos(l[0],new THREE.Vector3()); ik2(l[0],l[1],l[2],h0.add(Lv(sd*.07,-.74,.16+.08*w*sd)),Lv(0,0,1),k); }
        rotAxis(B.spine_02,X,.22*k); rotAxis(B.spine_03,X,.12*k); rotAxis(B.neck_01,X,.35*k); rotAxis(B.Head,Lv(0,1,0),.4*Math.sin(t*2.2)*k); }
      else if(t>1.3){ const w=Math.sin(t*8)*Math.exp(-(t-1.3)*.3); for(const sd of [1,-1]){ const a=arm(sd); const s0=wpos(a[0],new THREE.Vector3()); ik2(a[0],a[1],a[2],s0.add(Lv(sd*.55,.1,.0)),Lv(0,0,1),.8); } rotAxis(B.thigh_l,X,.25*w); rotAxis(B.thigh_r,X,-.25*w); } }
    if(r.type==='arm'){ const a=arm(r.side); const hipW=wpos(B.pelvis,new THREE.Vector3()).add(Lv(r.side*.2,-.02,.02)); ik2(a[0],a[1],a[2],hipW,Lv(0,0,-1),1);
      const o=arm(-r.side); const s0=wpos(o[0],new THREE.Vector3()); const k=clamp(Math.abs(p.spin)/8,0,1); ik2(o[0],o[1],o[2],s0.add(Lv(-r.side*(.35+.2*k),.15+.3*k+.1*Math.sin(t*7),.25)),Lv(0,-1,-.3),1);
      rotAxis(B.spine_02,Lv(0,1,0),.3*Math.sin(t*6)*(1-k)); rotAxis(B.spine_01,X,.15*k); }
    if(r.type==='grab'&&r.pose!=='down'){ const k=r.pose==='stand'?.6:r.pose==='getup'?.4:1; // t40: bound by the web - arms flail / claw at the line, legs kick
      for(const sd of [1,-1]){ const a=arm(sd); const s0=wpos(a[0],new THREE.Vector3()); const ph=t*(r.pose==='fly'?13:8)+sd*1.9; ik2(a[0],a[1],a[2],s0.add(Lv(sd*(.42+.12*Math.sin(ph)),.18+.3*Math.sin(ph*.7),.18+.22*Math.cos(ph))),Lv(0,-1,-.3),k);
        const l=leg(sd); const h0=wpos(l[0],new THREE.Vector3()); ik2(l[0],l[1],l[2],h0.add(Lv(sd*.08,-.72+.12*Math.sin(ph*1.3),.12+.2*Math.sin(ph+sd))),Lv(0,0,1),k*(r.pose==='fly'?1:.5)); }
      rotAxis(B.neck_01,X,.25*Math.sin(t*5)*k); }
    if(r.type==='trip'||r.type==='back'||(r.type==='hop'&&r.fallT)||(r.type==='grab'&&r.pose==='down')){ const k=clamp(p.theta/1.2,0,1); // brace: arms reach toward the ground ahead, legs bound together
      for(const sd of [1,-1]){ const a=arm(sd); const s0=wpos(a[0],new THREE.Vector3()); ik2(a[0],a[1],a[2],s0.add(Lv(sd*.25,-.15+.2*Math.sin(t*6+sd)*(r.fallen?1:0),.5)),Lv(sd*.5,.5,-1),k);
        const l=leg(sd); const h0=wpos(l[0],new THREE.Vector3()); ik2(l[0],l[1],l[2],h0.add(Lv(-sd*.05,-.86,-.05+.12*Math.sin(t*9+sd)*(r.fallen?1:0))),Lv(0,0,1),1); }
      rotAxis(B.neck_01,X,-.6*k); }
    if(r.type==='hop'&&!r.fallT){ for(const sd of [1,-1]){ const l=leg(sd); const h0=wpos(l[0],new THREE.Vector3()); ik2(l[0],l[1],l[2],h0.add(Lv(-sd*.06,-.84,0)),Lv(0,0,1),1);
        const a=arm(sd); const s0=wpos(a[0],new THREE.Vector3()); const ph=t*11+sd*1.6; ik2(a[0],a[1],a[2],s0.add(Lv(sd*.5,.25*Math.sin(ph)+.1,.2*Math.cos(ph))),Lv(0,-1,0),1); } }
  }
  function hitPed(n,h,shotDir,onFlee){ n.hits++;
    const sd=shotDir.clone().setY(0); if(sd.lengthSq()<1e-6) sd.set(0,0,1); sd.normalize();
    if(n.state==='react'){ web.splat(n.root,n.root.worldToLocal(h.point.clone()),new THREE.Vector3(0,0,1),.3); return {type:'ped',region:'extra',state:n.react.type}; }
    const ly=(h.point.y-n.root.position.y)/n.scale; const fw=new THREE.Vector3(Math.sin(n.yaw),0,Math.cos(n.yaw));
    const right=new THREE.Vector3(-fw.z,0,fw.x); const off=h.point.clone().sub(n.root.position).setY(0); const lat=Math.abs(off.dot(right.applyAxisAngle(UPV,0)));
    const fromBehind=sd.dot(fw)>.35;
    let region= h.region || (ly<.88?'legs': ly>1.5?'head': (lat>.21?'arm':'chest'));
    if(region==='chest'&&fromBehind) region='back';
    let type=region==='legs'?((n.state==='walk'&&!n.stand&&Math.random()<.6)||h.forceTrip?'trip':'hop'):region==='head'?(fromBehind?'back':'head'):region;
    if(h.react) type=h.react;
    startReact(n,type,sd,h); onFlee(n);
    return {type:'ped',region,state:type};
  }
  return {peds,crowd,crowdMeshes,updatePeds,updateCrowd,promote,hitPed,get pedColl(){return pedColl;}};
}
