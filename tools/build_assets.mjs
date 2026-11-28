// Builds site/assets from the CC0 Quaternius packs in assets_src/ (run with node from /tmp/gt for deps).
import {NodeIO, Document} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune, dedup, weld, simplify, resample} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';
import fs from 'fs';
const ROOT='/workspace/webswing3d', OUT=ROOT+'/src/assets'; fs.mkdirSync(OUT,{recursive:true});
const X=ROOT+'/assets_src/x', UBC=X+'/ubc/Universal Base Characters[Standard]', BC=UBC+'/Base Characters/Godot - UE', HR=UBC+'/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;
// ---------- animations ----------
const KEEP1=['Idle_Loop','Walk_Loop','Jog_Fwd_Loop','Sprint_Loop','Jump_Start','Jump_Loop','Jump_Land','Roll','Hit_Chest','Hit_Head','Death01','Idle_Talking_Loop','Walk_Formal_Loop','Crouch_Idle_Loop','Punch_Jab','Push_Loop','Swim_Fwd_Loop'];
const KEEP2=['Hit_Knockback','LayToIdle','NinjaJump_Start','NinjaJump_Idle_Loop','NinjaJump_Land','Slide_Start','Slide_Loop','Slide_Exit','ClimbUp_1m','Idle_TalkingPhone_Loop','Walk_Carry_Loop','Idle_FoldArms_Loop','Idle_No_Loop','Yes'];
{
  const out=new Document(); const buf=out.createBuffer(); const scene=out.createScene('S'); out.getRoot().setDefaultScene(scene);
  const src1=await io.read(ROOT+'/assets_src/UAL1_Standard.glb'), src2=await io.read(X+'/ual2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb');
  const map={};
  const clone=n=>{ const m=out.createNode(n.getName()).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale()); map[n.getName()]=m; for(const c of n.listChildren()) m.addChild(clone(c)); return m; };
  const arm=src1.getRoot().listNodes().find(n=>n.getName()==='root'); scene.addChild(clone(arm));
  let nch=0;
  for(const [src,keep] of [[src1,KEEP1],[src2,KEEP2]]){
    for(const a of src.getRoot().listAnimations()){ if(!keep.includes(a.getName())) continue;
      const A=out.createAnimation(a.getName()); const cache=new Map();
      const acc=s=>{ if(cache.has(s)) return cache.get(s); const c=out.createAccessor().setType(s.getType()).setArray(s.getArray().slice()).setBuffer(buf); cache.set(s,c); return c; };
      for(const ch of a.listChannels()){ const nm=ch.getTargetNode().getName(), path=ch.getTargetPath();
        if(path==='scale') continue; if(path==='translation' && nm!=='pelvis') continue; if(nm==='root') continue; if(/_leaf_/.test(nm)) continue;
        const s=ch.getSampler(); const S=out.createAnimationSampler().setInput(acc(s.getInput())).setOutput(acc(s.getOutput())).setInterpolation(s.getInterpolation());
        A.addSampler(S); A.addChannel(out.createAnimationChannel().setTargetNode(map[nm]).setTargetPath(path).setSampler(S)); nch++; } } }
  await out.transform(resample({tolerance:2e-4}),prune({keepLeaves:true}),dedup());
  await io.write(OUT+'/anims.glb',out); console.log('anims',nch,fs.statSync(OUT+'/anims.glb').size);
}
// ---------- characters ----------
async function char(file,name,keepFace){
  const d=await io.read(file); const r=d.getRoot();
  for(const t of r.listTextures()) t.dispose(); for(const m of r.listMaterials()){ m.setBaseColorTexture(null); m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); }
  for(const m of r.listMeshes()) for(const p of m.listPrimitives()){ for(const s of p.listSemantics()) if(/TEXCOORD_[1-9]|COLOR_/.test(s)) p.setAttribute(s,null); }
  for(const a of r.listAnimations()) a.dispose();
  for(const n of r.listNodes()) if(n.getMesh() && !keepFace && n.getName()!==name.body) { n.getMesh().dispose(); n.dispose(); }
  await d.transform(prune(),dedup());
  await io.write(OUT+'/'+name.out+'.glb',d); console.log(name.out,fs.statSync(OUT+'/'+name.out+'.glb').size);
  // crowd LOD: body only, simplified
  const d2=await io.read(OUT+'/'+name.out+'.glb'); const r2=d2.getRoot();
  for(const n of r2.listNodes()) if(n.getMesh() && n.getName()!==name.body){ n.getMesh().dispose(); n.dispose(); }
  for(const m of r2.listMeshes()) for(const p of m.listPrimitives()) p.setAttribute('TEXCOORD_0',p.getAttribute('TEXCOORD_0'));
  await d2.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio:name.ratio,error:.004,lockBorder:false}),prune());
  let vc=0; for(const m of r2.listMeshes()) for(const p of m.listPrimitives()) vc+=p.getAttribute('POSITION').getCount();
  await io.write(OUT+'/'+name.out+'_lod.glb',d2); console.log(name.out+'_lod',vc,fs.statSync(OUT+'/'+name.out+'_lod.glb').size);
}
await char(BC+'/Superhero_Male_FullBody.gltf',{out:'male',body:'SuperHero_Male',ratio:.2},true);
await char(BC+'/Superhero_Female_FullBody.gltf',{out:'female',body:'Superhero_Female',ratio:.2},true);
// ---------- hair: one glb, meshes named by style; plus simplified copies for the crowd ----------
{
  const out=new Document(); const buf=out.createBuffer(); const scene=out.createScene('S'); out.getRoot().setDefaultScene(scene);
  for(const st of ['Hair_SimpleParted','Hair_Buzzed','Hair_Beard','Hair_Long','Hair_Buns','Hair_BuzzedFemale']){
    for(const lod of [0,1]){
      const d=await io.read(HR+'/'+st+'.gltf'); for(const t of d.getRoot().listTextures()) t.dispose();
      if(lod) await d.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio:.25,error:.003}));
      const p=d.getRoot().listMeshes()[0].listPrimitives()[0];
      const mesh=out.createMesh(st+(lod?'_lod':'')); const P=out.createPrimitive();
      for(const s of ['POSITION','NORMAL','TEXCOORD_0']){ const a=p.getAttribute(s); P.setAttribute(s,out.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setBuffer(buf)); }
      const idx=p.getIndices(); if(idx) P.setIndices(out.createAccessor().setType('SCALAR').setArray(idx.getArray().slice()).setBuffer(buf));
      mesh.addPrimitive(P); scene.addChild(out.createNode(st+(lod?'_lod':'')).setMesh(mesh));
      console.log(st,lod,p.getAttribute('POSITION').getCount()); } }
  await out.transform(prune(),dedup()); await io.write(OUT+'/hair.glb',out); console.log('hair',fs.statSync(OUT+'/hair.glb').size);
}
