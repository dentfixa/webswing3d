// Pedestrians on the CC0 Quaternius base bodies: a pool of fully skinned peds (AnimationMixer + IK reactions) and a GPU
// crowd (InstancedMesh per body×hair, skinned in the vertex shader from a baked bone texture). Webbed crowd members are
// promoted into a skinned ped so every person gets the full hit reaction. Reactions depend on where the web lands and on
// the shot direction (fall direction follows the shot).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeChar, attachHair, bakeCrowd, partAttr, ik2, rotAxis, wpos } from './rig.js';
import { rng, clamp, damp, addPatch } from './util.js';

const C=h=>new THREE.Color(h);
const SKIN=['#f3d4bd','#e9bf9e','#d29c78','#b07854','#8a5a3c','#62402a','#f7ddc9','#c58c66'];
const TOP=['#b4232c','#1f4e9c','#e8b10a','#2e8b57','#efefea','#222326','#7b3fa0','#ff7a1a','#14a3a3','#d94f8a','#556b2f','#8b5a2b','#4a6fa5','#c9c3b5','#0f2a4a','#6b6b6b','#a3122a','#e6dccb'];
const BOT=['#1d2a44','#2b2b2b','#4b4f57','#6b5b45','#2a3f66','#c8b89a','#3b2f2a','#2f4f3f','#202020','#3a4a6a','#7a6a55'];
const SHOE=['#111111','#eeeeee','#5a3a22','#b0201c','#22222f','#d9d4c8'];
const HAIR=['#120d0a','#2b1a10','#4a2f1a','#7a5530','#b89060','#1c1c1c','#6b2a14','#bdb5a6','#e0c890'];
const MALE_HAIR=['Hair_SimpleParted','Hair_Buzzed','Hair_Beard'], FEMALE_HAIR=['Hair_Long','Hair_Buns','Hair_BuzzedFemale'];
const WALKS=['Walk_Loop','Walk_Loop','Walk_Formal_Loop','Walk_Carry_Loop'], IDLES=['Idle_Loop','Idle_TalkingPhone_Loop','Idle_Talking_Loop','Idle_FoldArms_Loop'];
const BAKE=['Walk_Loop','Walk_Formal_Loop','Walk_Carry_Loop','Jog_Fwd_Loop','Idle_Loop','Idle_TalkingPhone_Loop','Idle_Talking_Loop','Idle_FoldArms_Loop'];
const STRIDE={Walk_Loop:1.45,Walk_Formal_Loop:1.4,Walk_Carry_Loop:1.3,Jog_Fwd_Loop:2.4};

// ---------- clothing shader (shared by skinned peds and the crowd) ----------
// regions come from the T-pose bind position + dominant bone; skin keeps the source texture (faces, hands)
const CLOTH_FRAG=`
{ vec3 p=vBind; vec3 nb=normalize(vBindN); float part=floor(vPart+.5); float ax=abs(p.x);
  vec3 skin=diffuseColor.rgb*cSkin*1.25; vec3 c=skin; float cloth=0., rough=.55;
  float neck=sty.w>.5?1.43:1.47, waist=sty.w>.5?.97:.99;
  float topM=0., botM=0., shoeM=0.;
  if(vHair>.5){ c=cHair*(.35+.85*diffuseColor.g); cloth=1.; rough=.5; }
  else {
    if(part<.5){ topM=step(waist,p.y)*(1.-step(neck,p.y)); botM=1.-step(waist,p.y); if(p.y>neck-.06&&nb.z>.35&&ax<.075-(neck-p.y)*.4) topM=0.; }
    else if(part>1.5&&part<2.5){ topM=step(ax,sty.x); }
    else if(part>3.5&&part<4.5){ botM=step(sty.y,p.y); shoeM=1.-step(.095,p.y); }
    else if(part>4.5){ shoeM=1.; }
    if(part<.5&&p.y>neck) topM=0.;
    vec3 tc=cTop; float stripes=step(1.5,sty.z)*step(fract(p.y*14.),.5); tc=mix(tc,tc*.55,stripes);
    if(sty.z>.5&&sty.z<1.5){ float zip=(1.-smoothstep(.004,.008,ax))*step(.2,nb.z)*step(part,.5); tc=mix(tc,vec3(.75),zip); float lap=(1.-smoothstep(.0,.01,abs(ax-.06)))*step(.3,nb.z)*step(1.25,p.y)*step(part,.5); tc*=1.-lap*.35; }
    float weave=.9+.12*vnoise(p.xy*vec2(220.,260.)+p.z*90.);
    vec3 bc=cBot*(.85+.2*vnoise(p.xy*vec2(40.,160.)));
    c=mix(c,tc*weave,topM); c=mix(c,bc*weave,botM*(1.-shoeM)); c=mix(c,cShoe,shoeM);
    cloth=max(topM,max(botM,shoeM)); rough=mix(.55,mix(.82,.45,shoeM),cloth);
    // simple cloth folds: darken creases at elbows/knees/waist
    float fold=bandAA(p.y,waist-.02,waist+.03,.01)*botM*.25+bandAA(ax,.43,.47,.01)*topM*.2;
    c*=1.-fold;
  }
  diffuseColor.rgb=c; fRough=rough; fCloth=cloth;
}`;
function clothPatch(crowd){ return (s)=>{
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
attribute float aPart; varying vec3 vBind; varying vec3 vBindN; varying float vPart; varying float vHair;
${crowd?`uniform sampler2D uBones; attribute vec4 skinIndex; attribute vec4 skinWeight; attribute vec4 iAnim; attribute vec4 iCol; attribute vec4 iSty;
vec3 unpk(float p){ return vec3(floor(p/65536.),mod(floor(p/256.),256.),mod(p,256.))/255.; }
varying vec3 vTop; varying vec3 vBot; varying vec3 vSkin; varying vec3 vHairC; varying vec4 vSty; varying vec3 vShoe;
mat4 boneM(float row,float b){ int x=int(b)*3, y=int(row); return transpose(mat4(texelFetch(uBones,ivec2(x,y),0),texelFetch(uBones,ivec2(x+1,y),0),texelFetch(uBones,ivec2(x+2,y),0),vec4(0.,0.,0.,1.))); }
mat4 skinM(float row){ return boneM(row,skinIndex.x)*skinWeight.x+boneM(row,skinIndex.y)*skinWeight.y+boneM(row,skinIndex.z)*skinWeight.z+boneM(row,skinIndex.w)*skinWeight.w; }`:''}`)
   .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
vBind=position; vBindN=normal; vPart=aPart; vHair=step(5.5,aPart);
${crowd?`float nf=iAnim.y; float fr=fract(iAnim.z)*nf; float f0=floor(fr); float f1=mod(f0+1.,nf); float fw=fr-f0; mat4 SM=skinM(iAnim.x+f0)*(1.-fw)+skinM(iAnim.x+f1)*fw;
objectNormal=mat3(SM)*objectNormal; vTop=unpk(iCol.x); vBot=unpk(iCol.y); vSkin=unpk(iCol.z)*1.09; vHairC=unpk(iCol.w); vSty=iSty; vShoe=vec3(fract(iSty.z*3.7)<.5?.03:.8)*mix(.8,1.,fract(iAnim.w));`:''}`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
${crowd?'transformed=(SM*vec4(position,1.)).xyz;':''}`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vBind; varying vec3 vBindN; varying float vPart; varying float vHair; float fRough=.6, fCloth=0.;
${crowd?'varying vec3 vTop; varying vec3 vBot; varying vec3 vSkin; varying vec3 vHairC; varying vec4 vSty; varying vec3 vShoe;\n#define cTop vTop\n#define cBot vBot\n#define cSkin vSkin\n#define cHair vHairC\n#define sty vSty\n#define cShoe vShoe':'uniform vec3 cTop; uniform vec3 cBot; uniform vec3 cSkin; uniform vec3 cHair; uniform vec4 sty; uniform vec3 cShoe;'}
float h21c(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21c(i),h21c(i+vec2(1,0)),f.x),mix(h21c(i+vec2(0,1)),h21c(i+vec2(1,1)),f.x),f.y);}
float bandAA(float x,float a,float b,float w){return smoothstep(a-w,a+w,x)-smoothstep(b-w,b+w,x);}`)
   .replace('#include <color_fragment>','#include <color_fragment>\n'+CLOTH_FRAG)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=fRough;')
   .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nvec3 nGeo=normal;')
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nGeo,fCloth*.75));');
}; }

export function makePeds(scene,R,P,city,web,A,blocks,pedPos,lerpAng){
  const rand=rng(777);
  const pick=a=>a[Math.floor(rand()*a.length)];
  function look(g){ return {g,top:C(pick(TOP)),bot:C(pick(BOT)),shoe:C(pick(SHOE)),skin:C(pick(SKIN)),hair:C(pick(HAIR)),
    sleeve:rand()<.4?.36:.69, pants:g==='female'&&rand()<.3?.48:(rand()<.12?.5:.02), style:rand()<.3?1:rand()<.15?2:0,
    hairStyle:g==='male'?pick(MALE_HAIR):pick(FEMALE_HAIR), scale:(g==='male'?.95:.92)+rand()*.1, walk:pick(WALKS), idle:pick(IDLES)}; }
  // skin texture is light; normalise the tint so cSkin=1 keeps the texture tone
  const texFor={male:[A.tex.md,A.tex.mn],female:[A.tex.fd,A.tex.fn]};
  const freshMat=g=>{ const m=new THREE.MeshStandardMaterial({map:texFor[g][0],normalMap:texFor[g][1],roughness:.6,metalness:0}); R.setupMat(m); return m; };
  for(const g of ['male','female']){ partAttr(A[g].body.geometry,A[g].body.skeleton); }
  const eyeMat=new THREE.MeshStandardMaterial({color:0xf4f1ea,roughness:.15}); const browMat=new THREE.MeshStandardMaterial({color:0x2a1c12,roughness:.8});
  const hairTex={male:A.tex.h1,female:A.tex.h2};
  function setLook(p,L){ const u=p.mat.userData.u; u.cTop.value.copy(L.top); u.cBot.value.copy(L.bot); u.cShoe.value.copy(L.shoe); u.cSkin.value.copy(L.skin).multiplyScalar(1/ .92); u.cHair.value.copy(L.hair); u.sty.value.set(L.sleeve,L.pants,L.style,L.g==='female'?1:0);
    if(p.hair){ p.hair.parent.remove(p.hair); } p.hairMat.color.copy(L.hair); p.hair=attachHair(p.ch,A.hair[L.hairStyle],p.hairMat); p.look=L;
    p.root.scale.setScalar(L.scale); p.scale=L.scale; }
  function newMat(g){ const m=freshMat(g); m.userData.u={cTop:{value:new THREE.Color()},cBot:{value:new THREE.Color()},cShoe:{value:new THREE.Color()},cSkin:{value:new THREE.Color(1,1,1)},cHair:{value:new THREE.Color()},sty:{value:new THREE.Vector4()}};
    addPatch(m,s=>{ Object.assign(s.uniforms,m.userData.u); clothPatch(false)(s); },'cloth-ped'); return m; }
  // ---------- skinned ped pool ----------
  const peds=[];
  const N=P.peds+(P.pedPool||0);
  for(let k=0;k<N;k++){ const g=k%2?'female':'male'; const mat=newMat(g);
    const ch=makeChar(A,g,{body:mat}); for(const pt of ch.parts){ if(pt.name==='Eyes'){pt.visible=true;pt.material=eyeMat;} else if(/Eyebrow/.test(pt.name)){pt.visible=true;pt.material=browMat;} }
    const root=new THREE.Object3D(); root.add(ch.root); scene.add(root);
    const hairMat=new THREE.MeshStandardMaterial({color:0x222222,roughness:.55,map:hairTex[g]}); R.setupMat(hairMat);
    const C2=A.clipsFor[g]; const acts={}; for(const n of [...new Set([...WALKS,...IDLES,'Jog_Fwd_Loop','Sprint_Loop','Hit_Head','Hit_Chest','Hit_Knockback','Death01','Crouch_Idle_Loop','LayToIdle'])]){ const a=ch.mixer.clipAction(C2[n]); a.enabled=true; a.setEffectiveWeight(0); a.play(); acts[n]=a; }
    for(const n of ['Hit_Head','Hit_Chest','Hit_Knockback','Death01','LayToIdle']){ acts[n].setLoop(THREE.LoopOnce); acts[n].clampWhenFinished=true; }
    const b=blocks[Math.floor(rand()*blocks.length)]; const off=1.3+rand()*2.2; const rect=[b.bx0+off,b.bz0+off,b.bx1-off,b.bz1-off];
    const p={kind:'ped',g,ch,mat,hairMat,hair:null,root,mesh:ch.body,bones:ch.bones,acts,w:{},rect,per:2*((rect[2]-rect[0])+(rect[3]-rect[1])),s:0,dir:rand()<.5?1:-1,speed:1.0+rand()*.45,phase:rand(),
      state:'walk',t:0,vel:new THREE.Vector3(),theta:0,omega:0,yaw:0,spin:0,scale:1,hits:0,fleeT:0,stand:rand()<.1,react:null,webs:[]};
    for(const n in acts) p.w[n]=0;
    p.s=rand()*p.per; setLook(p,look(g)); peds.push(p);
    if(k>=P.peds){ p.state='reserve'; root.visible=false; }
  }
  // ---------- GPU crowd ----------
  const crowd=[], crowdMeshes=[];
  if(P.crowd>0){
    const bakes={male:bakeCrowd(A,'male',BAKE),female:bakeCrowd(A,'female',BAKE)};
    const variants=[]; for(const g of ['male','female']) for(const hs of (g==='male'?MALE_HAIR:FEMALE_HAIR)) variants.push({g,hs});
    const per=variants.map(()=>[]);
    for(let k=0;k<P.crowd;k++){ const vi=Math.floor(rand()*variants.length); const V=variants[vi]; const L=look(V.g); L.hairStyle=V.hs;
      const b=blocks[Math.floor(rand()*blocks.length)]; const off=1.2+rand()*2.6; const rect=[b.bx0+off,b.bz0+off,b.bx1-off,b.bz1-off];
      const stand=rand()<.12; const clip=stand?L.idle:L.walk;
      const a={kind:'crowd',vi,g:V.g,look:L,rect,per:2*((rect[2]-rect[0])+(rect[3]-rect[1])),s:0,dir:rand()<.5?1:-1,speed:stand?0:1.05+rand()*.5,phase:rand(),scale:L.scale,alive:true,fleeT:0,yaw:rand()*6.28,pos:new THREE.Vector3(),idx:per[vi].length,stand,clip};
      a.s=rand()*a.per; per[vi].push(a); crowd.push(a); }
    for(let vi=0;vi<variants.length;vi++){ const V=variants[vi], list=per[vi]; if(!list.length) continue; const bk=bakes[V.g];
      const lod=A[V.g+'Lod'].body; const bg=lod.geometry.clone(); partAttr(bg,lod.skeleton);
      const hg=A.hair[V.hs+'_lod'].clone(); const nh=hg.attributes.position.count;
      const toF=(g)=>{ for(const n of ['skinIndex','skinWeight']){ const a=g.attributes[n]; const f=new Float32Array(a.count*4); for(let i=0;i<a.count;i++) for(let c=0;c<4;c++) f[i*4+c]=a.getComponent(i,c); g.setAttribute(n,new THREE.BufferAttribute(f,4)); } };
      toF(bg);
      const si=new Float32Array(nh*4), sw=new Float32Array(nh*4); for(let i=0;i<nh;i++){ si[i*4]=bk.headIndex; sw[i*4]=1; }
      hg.setAttribute('skinIndex',new THREE.BufferAttribute(si,4)); hg.setAttribute('skinWeight',new THREE.BufferAttribute(sw,4)); hg.setAttribute('aPart',new THREE.BufferAttribute(new Float32Array(nh).fill(6),1));
      for(const n of Object.keys(bg.attributes)) if(!hg.attributes[n]||!['position','normal','uv','skinIndex','skinWeight','aPart'].includes(n)) bg.deleteAttribute(n);
      for(const n of Object.keys(hg.attributes)) if(!bg.attributes[n]) hg.deleteAttribute(n);
      const g=mergeGeometries([bg,hg]); if(!g){ console.warn('crowd merge failed'); continue; }
      const m=freshMat(V.g); m.userData.bones={value:bk.tex};
      addPatch(m,s=>{ s.uniforms.uBones=m.userData.bones; clothPatch(true)(s); },'crowd'+V.g);
      const n=list.length; const mk=(sz)=>{ const at=new THREE.InstancedBufferAttribute(new Float32Array(n*sz),sz); return at; };
      const iAnim=mk(4), iCol=mk(4), iSty=mk(4); const pk=c=>{ const q=x=>Math.round(clamp(x,0,1)*255); return q(c.r)*65536+q(c.g)*256+q(c.b); }; iAnim.setUsage(THREE.DynamicDrawUsage);
      for(const a of list){ const L=a.look, i=a.idx; iCol.setXYZW(i,pk(L.top),pk(L.bot),pk(L.skin),pk(L.hair)); iSty.setXYZW(i,L.sleeve,L.pants,L.style+(SHOE.indexOf('#'+L.shoe.getHexString())%2?.27:0),V.g==='female'?1:0);
        const inf=bk.info[a.clip]||bk.info.Walk_Loop; iAnim.setXYZW(i,inf.row,inf.nf,a.phase,rand()); }
      Object.assign(g.attributes,{}); g.setAttribute('iAnim',iAnim); g.setAttribute('iCol',iCol); g.setAttribute('iSty',iSty);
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
        if(sp>0){ a.s+=a.dir*sp*dt; const [x,z]=pedPos(a,a.s); const [x2,z2]=pedPos(a,a.s+a.dir*.5); a.pos.set(x,.15,z); a.yaw=lerpAng(a.yaw,Math.atan2(x2-x,z2-z),damp(8,dt)); }
        else { const [x,z]=pedPos(a,a.s); a.pos.set(x,.15,z); }
        const inf=bk.info[clip]; a.phase+= sp>0? dt*sp/((STRIDE[clip]||1.45)*a.scale) : dt/inf.dur;
        _q.setFromAxisAngle(_y,a.yaw); _s.setScalar(a.scale); _m.compose(a.pos,_q,_s); cm.m.setMatrixAt(a.idx,_m);
        arr[a.idx*4]=inf.row; arr[a.idx*4+1]=inf.nf; arr[a.idx*4+2]=a.phase;
      }
      cm.m.instanceMatrix.needsUpdate=true; cm.iAnim.needsUpdate=true; }
  }
  function clearWebs(p){ for(const w of p.webs) w.parent&&w.parent.remove(w); p.webs.length=0; }
  // swap a crowd instance for a skinned ped (same body, same clothes) so it can play the full reaction
  function promote(a){
    let p=peds.find(q=>q.state==='reserve'&&q.g===a.g);
    if(!p){ let bd=-1; for(const q of peds) if(q.g===a.g&&q.state!=='walk'&&q.state!=='reserve'){ const d=q.root.position.distanceTo(a.pos); if(d>bd){bd=d;p=q;} } }
    if(!p){ let bd=-1; for(const q of peds) if(q.g===a.g&&q.state==='walk'){ const d=q.root.position.distanceTo(a.pos); if(d>bd&&d>40){bd=d;p=q;} } }
    if(!p) return null;
    clearWebs(p); setLook(p,a.look);
    p.root.visible=true; p.root.position.copy(a.pos); p.yaw=a.yaw; p.root.quaternion.setFromAxisAngle(_y,a.yaw);
    p.rect=a.rect; p.per=a.per; p.s=a.s; p.dir=a.dir; p.stand=a.stand; p.speed=a.speed||1.2; p.state='walk'; p.hits=0; p.react=null; p.vel.set(0,0,0); p.theta=0; p.omega=0; p.spin=0;
    p.look.walk=a.stand?p.look.walk:a.clip; if(a.stand) p.look.idle=a.clip;
    const cl=a.fleeT>0?'Jog_Fwd_Loop':a.stand?p.look.idle:p.look.walk; for(const n in p.w){ p.w[n]=n===cl?1:0; p.acts[n].setEffectiveWeight(p.w[n]); }
    p.acts[cl].time=(a.phase%1)*p.acts[cl].getClip().duration; p.ch.mixer.update(0); p.root.updateMatrixWorld(true);
    a.alive=false; return p;
  }
  // ---------- per-frame skinned peds ----------
  const UPV=new THREE.Vector3(0,1,0);
  function updatePeds(dt){
    for(const p of peds){ if(p.state==='reserve') continue;
      const T={}; const B=p.bones;
      if(p.state==='walk'||p.state==='flee'){
        let sp=p.state==='flee'?3.6:(p.stand?0:p.speed); if(p.state==='flee'){ p.fleeT-=dt; if(p.fleeT<=0) p.state='walk'; }
        if(sp>0){ p.s+=p.dir*sp*dt; const [x,z]=pedPos(p,p.s); const [x2,z2]=pedPos(p,p.s+p.dir*.5); p.root.position.set(x,.15,z); p.yaw=lerpAng(p.yaw,Math.atan2(x2-x,z2-z),damp(8,dt)); }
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
  function react(p,dt,T){ const r=p.react; r.t+=dt; const t=r.t; const pos=p.root.position;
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
        for(const sd of [1,-1]){ const a=arm(sd); const s0=wpos(a[0],new THREE.Vector3()); ik2(a[0],a[1],a[2],s0.add(Lv(sd*.5,.32,-.05)),Lv(0,-1,0),k); const l=leg(sd); const h0=wpos(l[0],new THREE.Vector3()); ik2(l[0],l[1],l[2],h0.add(Lv(sd*.2,-.85,.05+.12*w*sd)),Lv(0,0,1),k); }
        rotAxis(B.Head,Lv(0,1,0),.3*Math.sin(t*2.5)*k); }
      else if(t>1.3){ const w=Math.sin(t*8)*Math.exp(-(t-1.3)*.3); for(const sd of [1,-1]){ const a=arm(sd); const s0=wpos(a[0],new THREE.Vector3()); ik2(a[0],a[1],a[2],s0.add(Lv(sd*.55,.1,.0)),Lv(0,0,1),.8); } rotAxis(B.thigh_l,X,.25*w); rotAxis(B.thigh_r,X,-.25*w); } }
    if(r.type==='arm'){ const a=arm(r.side); const hipW=wpos(B.pelvis,new THREE.Vector3()).add(Lv(r.side*.2,-.02,.02)); ik2(a[0],a[1],a[2],hipW,Lv(0,0,-1),1);
      const o=arm(-r.side); const s0=wpos(o[0],new THREE.Vector3()); const k=clamp(Math.abs(p.spin)/8,0,1); ik2(o[0],o[1],o[2],s0.add(Lv(-r.side*(.35+.2*k),.15+.3*k+.1*Math.sin(t*7),.25)),Lv(0,-1,-.3),1);
      rotAxis(B.spine_02,Lv(0,1,0),.3*Math.sin(t*6)*(1-k)); rotAxis(B.spine_01,X,.15*k); }
    if(r.type==='trip'||r.type==='back'||(r.type==='hop'&&r.fallT)){ const k=clamp(p.theta/1.2,0,1); // brace: arms reach toward the ground ahead, legs bound together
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
  return {peds,crowd,crowdMeshes,updatePeds,updateCrowd,promote,hitPed};
}
