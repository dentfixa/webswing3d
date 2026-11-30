// Rigged characters: CC0 Quaternius Universal Base Characters (bodies, hair) + Universal Animation Library 1/2 clips.
// Shared 65-bone UE-style skeleton. Also: two-bone IK, world-space bone rotation, and baking clips into a bone
// texture so hundreds of crowd members can be GPU-skinned with one InstancedMesh.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function loadAssets(P,msg){
  const L=new GLTFLoader(), TL=new THREE.TextureLoader(), base=new URL('../assets/',import.meta.url).href;
  const ts=P.lite?512:1024;
  const tex=(u,srgb)=>TL.loadAsync(base+u).then(t=>{ t.flipY=false; if(srgb) t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=P.lite?2:4; return t; });
  msg&&msg('캐릭터와 모션을 불러오는 중…');
  // v4: the hero keeps the Quaternius body; pedestrians and the crowd are retargeted CC0 characters (assets/ppl, tools/ppl_build.mjs)
  L.setMeshoptDecoder(MeshoptDecoder);
  const pmeta=await (await fetch(base+'ppl/ppl_meta.json')).json(); const LITE_IDS=['bf1','f01','f04','f13','sf2','bm2','bm4','m04','m06','m08'];
  const ids=Object.keys(pmeta).filter(id=>!P.lite||LITE_IDS.includes(id)||!pmeta[id].rb); // iPhone lite: 10 of 16 bodies (download/memory)
  const pres=P.ultra?1024:512, pedFile=id=>P.lite?`ppl/${id}_mid.glb`:`ppl/${id}.glb`;
  const [an,ma,mn,...pp]=await Promise.all([L.loadAsync(base+'anims.glb'),L.loadAsync(base+'male.glb'),tex(`male_n_${ts}.jpg`),
    ...ids.flatMap(id=>{ const rb=pmeta[id].rb, dres=rb?(P.ultra?2048:1024):pres, nres=rb?(P.ultra?1024:512):pres; // Rocketbox: 3:2 body|head atlas
      return [L.loadAsync(base+pedFile(id)),L.loadAsync(base+`ppl/${id}_lod.glb`), P.lite?null:tex(`ppl/${id}_d_${dres}.jpg`,true), P.lite?null:tex(`ppl/${id}_n_${nres}.jpg`),
        P.lite||!rb?null:tex(`ppl/${id}_r_512.jpg`), P.lite||!pmeta[id].alpha?null:tex(`ppl/${id}_a_512.jpg`)]; })]);
  const clips={}; for(const c of an.animations) clips[c.name]=c;
  const prep=(g,lod)=>{ let body=null; const parts={}; g.scene.traverse(o=>{ if(o.isSkinnedMesh){ parts[o.name]=o; if(!body||o.geometry.attributes.position.count>body.geometry.attributes.position.count) body=o; } }); return {scene:g.scene,body,parts}; };
  const A={clips,male:prep(ma),tex:{mn},ppl:{ids,meta:pmeta,tex:{}}};
  ids.forEach((id,i)=>{ const k=i*6; A['p_'+id]=prep(pp[k]); A['p_'+id+'Lod']=prep(pp[k+1]); A.ppl.tex[id]={d:pp[k+2],n:pp[k+3],r:pp[k+4],a:pp[k+5]}; });
  // pelvis height differs slightly from the mannequin the clips were authored on: rescale pelvis translation per body
  A.clipsFor={}; const pelvisH=s=>{ let h=.92; s.scene.traverse(o=>{ if(o.isBone&&o.name==='pelvis') h=o.position.length(); }); return h; };
  const refH=.9187; // UAL mannequin pelvis offset
  for(const g of ['male',...ids.map(id=>'p_'+id)]){ const k=pelvisH(A[g])/refH; const out={};
    for(const n in clips){ const c=clips[n].clone(); for(const t of c.tracks) if(t.name==='pelvis.position'){ for(let i=0;i<t.values.length;i++) t.values[i]*=k; } out[n]=c; }
    A.clipsFor[g]=out; }
  return A;
}
// a fresh skinned character (shares geometry); returns bone lookup + mixer
export function makeChar(A,g,mats,opt={}){
  const src=A[g]; const root=SkeletonUtils.clone(src.scene); const bones={}; let body=null; const parts=[];
  root.traverse(o=>{ if(o.isBone) bones[o.name]=o; if(o.isSkinnedMesh){ parts.push(o); if(o.name===src.body.name) body=o; o.frustumCulled=false; } });
  for(const p of parts){ if(p===body){ p.material=mats.body; p.castShadow=true; p.receiveShadow=true; } else if(mats.face){ p.material=mats.face; } else p.visible=false; }
  const mixer=new THREE.AnimationMixer(root);
  return {root,body,bones,mixer,parts,skeleton:body.skeleton};
}
// static hair mesh parented to the head bone (hair is rigged 100% to Head in the source)
export function attachHair(ch,geo,mat){ const head=ch.bones.Head; const sk=ch.skeleton; const hi=sk.bones.indexOf(sk.bones.find(b=>b.name==='Head'));
  const m=new THREE.Mesh(geo,mat); m.matrixAutoUpdate=false; m.matrix.copy(sk.boneInverses[hi]).premultiply(new THREE.Matrix4()).multiply(ch.body.bindMatrix); m.castShadow=true; m.frustumCulled=false; head.add(m); return m; }

// ---------- IK / pose helpers (all in world space so they don't depend on each bone's local axes) ----------
const _q=new THREE.Quaternion(), _q2=new THREE.Quaternion(), _pq=new THREE.Quaternion(), _a=new THREE.Vector3(), _b=new THREE.Vector3(), _c=new THREE.Vector3(), _d=new THREE.Vector3(), _e=new THREE.Vector3(), _f=new THREE.Vector3();
export function wpos(b,out){ return out.setFromMatrixPosition(b.matrixWorld); }
// rotate bone by world-space quaternion q (weighted)
export function rotWorld(bone,q,w=1){ bone.parent.getWorldQuaternion(_pq); const wq=_q2.copy(_pq).multiply(bone.quaternion); const tq=_q.copy(q); if(w<1) tq.slerp(IDQ,1-w); wq.premultiply(tq); bone.quaternion.copy(_pq.invert().multiply(wq)); bone.updateMatrixWorld(true); }
const IDQ=new THREE.Quaternion();
export function rotAxis(bone,axis,ang,w=1){ rotWorld(bone,_q.setFromAxisAngle(axis,ang),w); }
// swing bone so the direction (child - bone) points to dir (world)
export function aimBone(bone,child,dir,w=1){ wpos(bone,_a); wpos(child,_b); _b.sub(_a).normalize(); _c.copy(dir).normalize(); const q=new THREE.Quaternion().setFromUnitVectors(_b,_c); rotWorld(bone,q,w); }
// analytic two-bone IK: a (upper), b (mid), c (end); pole = world direction the middle joint should bend toward
export function ik2(a,b,c,target,pole,w=1){
  if(w<=0) return; a.updateMatrixWorld(true);
  const pa=wpos(a,new THREE.Vector3()), pb=wpos(b,new THREE.Vector3()), pc=wpos(c,new THREE.Vector3());
  const la=pa.distanceTo(pb), lb=pb.distanceTo(pc); const t=_d.copy(target).sub(pa); const dist=THREE.MathUtils.clamp(t.length(),Math.abs(la-lb)+1e-3,la+lb-1e-3); const dir=t.normalize();
  const pl=_e.copy(pole).addScaledVector(dir,-pole.dot(dir)); if(pl.lengthSq()<1e-6) pl.set(0,0,1).addScaledVector(dir,-dir.z); pl.normalize();
  const ca=(la*la+dist*dist-lb*lb)/(2*la*dist), sa=Math.sqrt(Math.max(0,1-ca*ca));
  const want=_f.copy(dir).multiplyScalar(ca*la).addScaledVector(pl,sa*la).add(pa);
  aimBone(a,b,want.clone().sub(pa),w);
  const pb2=wpos(b,new THREE.Vector3()); const end=pa.clone().addScaledVector(dir,dist);
  aimBone(b,c,end.sub(pb2),w);
}

// ---------- bake clips into a bone-matrix texture for GPU crowd skinning ----------
// texture: width = nBones*3 (3 RGBA texels = rows of a 3x4 matrix), height = frames of all clips stacked
export function bakeCrowd(A,g,names,fps=24){
  const ch=makeChar(A,g,{body:new THREE.MeshBasicMaterial()}); const sk=ch.skeleton; const nb=sk.bones.length;
  const rows=[]; const info={}; let row=0;
  ch.root.updateMatrixWorld(true);
  const bind=ch.body.bindMatrix, m=new THREE.Matrix4();
  for(const n of names){ const clip=A.clipsFor[g][n]; if(!clip) continue; const act=ch.mixer.clipAction(clip); act.play();
    const nf=Math.max(2,Math.round(clip.duration*fps)); info[n]={row,nf,dur:clip.duration};
    for(let f=0;f<nf;f++){ ch.mixer.setTime(f/nf*clip.duration); ch.root.updateMatrixWorld(true);
      const r=new Float32Array(nb*12); for(let b=0;b<nb;b++){ m.multiplyMatrices(sk.bones[b].matrixWorld,sk.boneInverses[b]).multiply(bind); const e=m.elements;
        r.set([e[0],e[4],e[8],e[12], e[1],e[5],e[9],e[13], e[2],e[6],e[10],e[14]],b*12); }
      rows.push(r); row++; }
    act.stop(); }
  const data=new Float32Array(nb*12*rows.length); rows.forEach((r,i)=>data.set(r,i*nb*12));
  const tex=new THREE.DataTexture(data,nb*3,rows.length,THREE.RGBAFormat,THREE.FloatType); tex.needsUpdate=true; tex.minFilter=tex.magFilter=THREE.NearestFilter;
  return {tex,info,nb,headIndex:sk.bones.findIndex(b=>b.name==='Head')};
}
// body part id from the dominant bone (for the suit/clothing shaders): 0 torso 1 head 2 arm 3 hand 4 leg 5 foot
export function partAttr(geo,skeleton){
  const names=skeleton.bones.map(b=>b.name); const map=names.map(n=>/^(neck|Head)/.test(n)?1:/^(upperarm|lowerarm)/.test(n)?2:/^(hand|index|middle|ring|pinky|thumb)/.test(n)?3:/^(thigh|calf)/.test(n)?4:/^(foot|ball)/.test(n)?5:0);
  const si=geo.attributes.skinIndex, sw=geo.attributes.skinWeight, n=si.count; const a=new Float32Array(n);
  for(let i=0;i<n;i++){ let bw=-1,bi=0; for(let k=0;k<4;k++){ const w=sw.getComponent(i,k); if(w>bw){bw=w;bi=si.getComponent(i,k);} } a[i]=map[bi]; }
  geo.setAttribute('aPart',new THREE.BufferAttribute(a,1)); return geo;
}
