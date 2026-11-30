// v4 people: retarget CC0 clothed/textured characters (tevy, Grab3D) onto the UAL 65-bone skeleton so the existing
// UAL clips, hit reactions, IK and the GPU-crowd bake keep working. Run from /tmp/gt:  node ppl_build.mjs [id]
// 1) pose the source rig into the UAL T-pose (arms/legs aligned to UAL bone directions) and bake the mesh (LBS)
// 2) build a UAL skeleton (UAL rest rotations) whose joints sit on the posed source joints (source proportions)
// 3) remap weights by bone name, decimate (lod0 for skinned peds, lod for the crowd), textures -> jpg 1024/512
import {NodeIO, Document} from '@gltf-transform/core'; import {ALL_EXTENSIONS, EXTMeshoptCompression} from '@gltf-transform/extensions';
import {weld, simplify, prune, dedup, reorder, quantize} from '@gltf-transform/functions';
import {MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier} from 'meshoptimizer';
import * as THREE from 'three'; import sharp from 'sharp'; import fs from 'fs'; import vm from 'vm'; import {createRequire} from 'module';
globalThis.require=createRequire(import.meta.url); globalThis.__dirname='/tmp';
vm.runInThisContext(fs.readFileSync('/tmp/threepkg/node_modules/three/examples/jsm/libs/basis/basis_transcoder.js','utf8')+'\n;globalThis.__B=BASIS;');
const BAS=await globalThis.__B({wasmBinary:fs.readFileSync('/tmp/threepkg/node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm')}); BAS.initializeBasis();
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const ROOT='/workspace/webswing3d', SRC=ROOT+'/assets_src/ppl', OUT=ROOT+'/src/assets/ppl'; fs.mkdirSync(OUT,{recursive:true});

// ---- variants: id, source file, gender (for clip pelvis scale + fallbacks), lod0 src (or simplify ratio), crowd lod
const RB=(id,name,g,extra={})=>({id,f:'rb_'+name+'.glb',g,by:'rocketbox',slug:name,rb:name,tri0:20000,armDown:+(process.env.ARMDOWN||9),...extra});
export const PEOPLE=[
 RB('bf1','Business_Female_01','f',{suit:1}), RB('bf2','Business_Female_02','f',{suit:1}), RB('bf3','Business_Female_03','f',{suit:1}),
 RB('f01','Female_Adult_01','f'), RB('f04','Female_Adult_04','f'), RB('f11','Female_Adult_11','f'), RB('f13','Female_Adult_13','f'), RB('sf2','Sports_Female_02','f'),
 RB('bm2','Business_Male_02','m',{suit:1}), RB('bm4','Business_Male_04','m',{suit:1}), RB('bm6','Business_Male_06','m',{suit:1}), RB('dm1','Delivery_Male_01','m',{notint:1}),
 RB('m04','Male_Adult_04','m'), RB('m06','Male_Adult_06','m'), RB('m08','Male_Adult_08','m'), RB('m12','Male_Adult_12','m'),
];
export const PEOPLE_V4A=[
 {id:'casual',  f:'casual-walker_lod1.glb', fl:'casual-walker_lod2.glb', g:'m', by:'tevy', slug:'casual-walker'},
 {id:'dogwalk', f:'dog-walker_lod1.glb',    fl:'dog-walker_lod2.glb',    g:'m', by:'tevy', slug:'dog-walker'},
 {id:'hiker',   f:'hiker_lod1.glb',         fl:'hiker_lod2.glb',         g:'f', by:'tevy', slug:'hiker'},
 {id:'woman',   f:'g3_woman_rigged.glb',          g:'f', by:'grab3d', slug:'woman'},
 {id:'oldwoman',f:'g3_elderly_woman_rigged.glb',  g:'f', by:'grab3d', slug:'elderly-woman'},
 {id:'business',f:'g3_businessman_rigged.glb',    g:'m', by:'grab3d', slug:'businessman'},
 {id:'oldman',  f:'g3_elderly_man_rigged.glb',    g:'m', by:'grab3d', slug:'elderly-man'},
 {id:'hoodie',  f:'g3_hoodie_teen_rigged.glb',    g:'m', by:'grab3d', slug:'hoodie-teen'},
 {id:'man',     f:'g3_man_rigged.glb',            g:'m', by:'grab3d', slug:'man'},
 {id:'athlete', f:'g3_female_athlete_rigged.glb', g:'f', by:'grab3d', slug:'female-athlete'},
 {id:'doctor',  f:'g3_doctor_rigged.glb',         g:'m', by:'grab3d', slug:'doctor'},
];
const TRI0=+(process.env.TRI0||9000), TRI1=2200; // target triangles: skinned ped / crowd

// ---- source bone name -> UAL bone name
function ualName(n){
  if(/^Bip01 /.test(n)){ const m=n.slice(6); const sd=/^L /.test(m)?'l':/^R /.test(m)?'r':null; const b=m.replace(/^[LR] /,'');
    const C={Pelvis:'pelvis',Spine:'spine_01',Spine1:'spine_02',Spine2:'spine_03',Neck:'neck_01',Head:'Head'}; if(!sd) return C[b]||null;
    const S={Clavicle:'clavicle',UpperArm:'upperarm',Forearm:'lowerarm',Hand:'hand',Thigh:'thigh',Calf:'calf',Foot:'foot',Toe0:'ball'}; if(S[b]) return S[b]+'_'+sd;
    const f=b.match(/^Finger(\d)(\d?)$/); if(f){ const F=['thumb','index','middle','ring','pinky'][+f[1]]; return `${F}_0${(f[2]?+f[2]:0)+1}_${sd}`; } return null; }
  n=n.replace(/^mixamorig:?/,''); let s=null;
  if(/_L$|^Left/.test(n)) s='l'; else if(/_R$|^Right/.test(n)) s='r';
  const b=n.replace(/_[LR]$/,'').replace(/^(Left|Right)/,'');
  const sd=x=>x+'_'+s;
  const fing=b.match(/^(?:Hand)?(Index|Middle|Ring|Pinky|Thumb|index|middle|ring|pinky|thumb)_?0?(\d)$/); if(fing&&s) return `${fing[1].toLowerCase()}_0${fing[2]}_${s}`;
  const T={hips:'pelvis',Hips:'pelvis',spine:'spine_01',spine1:'spine_02',chest:'spine_03',Spine02:'spine_01',Spine01:'spine_02',Spine:'spine_03',neck:'neck_01',Neck:'neck_01',head:'Head',Head:'Head'};
  if(!s&&T[b]) return T[b];
  if(s){ const S={shoulder:'clavicle',Shoulder:'clavicle',upperarm:'upperarm',Arm:'upperarm',forearm:'lowerarm',ForeArm:'lowerarm',hand:'hand',Hand:'hand',thigh:'thigh',UpLeg:'thigh',calf:'calf',Leg:'calf',foot:'foot',Foot:'foot',toe:'ball',ToeBase:'ball'}; if(S[b]) return sd(S[b]); }
  return null; }

// ---- UAL skeleton template (from the built male.glb)
const ual=await io.read(ROOT+'/src/assets/male.glb'); const uSkin=ual.getRoot().listSkins()[0]; const uJ=uSkin.listJoints();
const uArm=ual.getRoot().listNodes().find(n=>n.getName()==='Armature');
const M4=a=>new THREE.Matrix4().fromArray(a);
const worldOf=n=>{ const ch=[]; let c=n; while(c){ ch.unshift(c); c=c.getParentNode(); } const m=new THREE.Matrix4(); for(const x of ch) m.multiply(M4(x.getMatrix())); return m; };
const uWorld={}; for(const j of uJ) uWorld[j.getName()]=worldOf(j); const uPos=n=>new THREE.Vector3().setFromMatrixPosition(uWorld[n]);

function decodeImage(tex){ const mime=tex.getMimeType(), b=tex.getImage();
  if(mime==='image/ktx2'){ const f=new BAS.KTX2File(new Uint8Array(b)); f.startTranscoding(); const w=f.getWidth(), h=f.getHeight(); const n=f.getImageTranscodedSizeInBytes(0,0,0,13); const d=new Uint8Array(n); f.transcodeImage(d,0,0,0,13,0,-1,-1); f.close(); f.delete(); return sharp(Buffer.from(d),{raw:{width:w,height:h,channels:4}}); }
  return sharp(Buffer.from(b)); }

async function build(V){
  const doc=await io.read(SRC+'/'+V.f); const r=doc.getRoot(); const skin=r.listSkins()[0]; const J=skin.listJoints();
  const meshNode=r.listNodes().find(n=>n.getMesh()&&n.getSkin()); const prims=meshNode.getMesh().listPrimitives();
  const ibm=skin.getInverseBindMatrices(); const IBM=J.map((j,i)=>M4(ibm.getElement(i,[])));
  const G=J.map(j=>worldOf(j)); const jIdx=new Map(J.map((j,i)=>[j,i]));
  const kids=J.map(j=>j.listChildren().filter(c=>jIdx.has(c)).map(c=>jIdx.get(c)));
  const names=J.map(j=>j.getName()); const map=names.map(n=>ualName(n));
  // nearest mapped ancestor for unmapped bones
  const tgt=J.map((j,i)=>{ let c=j; while(c){ const k=jIdx.get(c); if(k!==undefined&&map[k]) return map[k]; c=c.getParentNode(); } return 'pelvis'; });
  const find=u=>map.indexOf(u);
  const P=i=>new THREE.Vector3().setFromMatrixPosition(G[i]);
  const subtree=i=>{ const o=[i]; for(let k=0;k<o.length;k++) o.push(...kids[o[k]]); return o; };
  const align=(a,b,ua,ub,tilt=0)=>{ const ia=find(a), ib=find(b); if(ia<0||ib<0) return; const cur=P(ib).sub(P(ia)).normalize(); const want=uPos(ub).sub(uPos(ua)).normalize(); if(tilt){ want.y-=Math.tan(tilt*Math.PI/180); want.normalize(); }
    const q=new THREE.Quaternion().setFromUnitVectors(cur,want); const p=P(ia); const R=new THREE.Matrix4().makeTranslation(p.x,p.y,p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-p.x,-p.y,-p.z));
    for(const k of subtree(ia)) G[k].premultiply(R); };
  for(const s of ['l','r']){ const at=V.armDown||0; align(`upperarm_${s}`,`lowerarm_${s}`,`upperarm_${s}`,`lowerarm_${s}`,at); align(`lowerarm_${s}`,`hand_${s}`,`lowerarm_${s}`,`hand_${s}`,at);
    align(`thigh_${s}`,`calf_${s}`,`thigh_${s}`,`calf_${s}`); align(`calf_${s}`,`foot_${s}`,`calf_${s}`,`foot_${s}`); }
  const SK=G.map((g,i)=>g.clone().multiply(IBM[i]));
  // ---- target skeleton: UAL rotations, joints at posed source joints
  const out=new Document(); const buf=out.createBuffer(); const scene=out.createScene('S'); out.getRoot().setDefaultScene(scene);
  const arm=out.createNode('Armature').setTranslation(uArm.getTranslation()).setRotation(uArm.getRotation()).setScale(uArm.getScale()); scene.addChild(arm);
  const tW={}; const tNode={}; const hipsY=P(find('pelvis')).y, uHipsY=uPos('pelvis').y; const sc=hipsY/uHipsY;
  const order=[]; const visit=n=>{ order.push(n); for(const c of n.listChildren()) if(uJ.includes(c)) visit(c); }; visit(uJ.find(j=>j.getName()==='root'));
  for(const uj of order){ const nm=uj.getName(); const par=uj.getParentNode(); const pW= par&&tW[par.getName()]? tW[par.getName()] : worldOf(uArm);
    const k=find(nm); let wp;
    if(nm==='root') wp=new THREE.Vector3(0,0,0);
    else if(k>=0) wp=P(k);
    else { const lt=new THREE.Vector3(...uj.getTranslation()).multiplyScalar(sc); const pr=new THREE.Quaternion(); pW.decompose(new THREE.Vector3(),pr,new THREE.Vector3()); wp=lt.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3().setFromMatrixPosition(pW),pr,new THREE.Vector3(1,1,1))); }
    const lt=wp.clone().applyMatrix4(pW.clone().invert());
    const node=out.createNode(nm).setTranslation(lt.toArray()).setRotation(uj.getRotation()).setScale([1,1,1]); tNode[nm]=node;
    (par&&tNode[par.getName()]?tNode[par.getName()]:arm).addChild(node);
    tW[nm]=pW.clone().multiply(M4(node.getMatrix())); }
  const tJ=uJ.map(j=>tNode[j.getName()]); const tIndex=new Map(uJ.map((j,i)=>[j.getName(),i]));
  const ibmArr=new Float32Array(tJ.length*16); uJ.forEach((j,i)=>ibmArr.set(tW[j.getName()].clone().invert().elements,i*16));
  const tSkin=out.createSkin('ual').setSkeleton(tNode.root).setInverseBindMatrices(out.createAccessor().setType('MAT4').setArray(ibmArr).setBuffer(buf)); for(const n of tJ) tSkin.addJoint(n);
  // ---- bake mesh (merge prims sharing the first textured material; others keep their base colour via vertex colour)
  const Pp=[],Np=[],Up=[],Jp=[],Wp=[],Ip=[]; let vbase=0; const v=new THREE.Vector3(), n=new THREE.Vector3(), m=new THREE.Matrix4(), tmp=new THREE.Matrix4();
  let mainMat=null;
  for(const pr of prims){ const mat=pr.getMaterial(); if(!mainMat&&mat&&mat.getBaseColorTexture()) mainMat=mat; }
  for(const pr of prims){ const pos=pr.getAttribute('POSITION'), nor=pr.getAttribute('NORMAL'), uv=pr.getAttribute('TEXCOORD_0'), jo=pr.getAttribute('JOINTS_0'), we=pr.getAttribute('WEIGHTS_0'); const idx=pr.getIndices();
    if(pr.getMaterial()!==mainMat) { console.log('  skip prim',pr.getMaterial()?.getName()); continue; }
    const cnt=pos.getCount(); const e=[0,0,0], jj=[0,0,0,0], ww=[0,0,0,0], f=[0,0,0], u=[0,0];
    for(let i=0;i<cnt;i++){ pos.getElement(i,e); jo.getElement(i,jj); we.getElement(i,ww);
      m.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0); for(let k=0;k<4;k++){ if(ww[k]<=0) continue; tmp.copy(SK[jj[k]]); for(let q=0;q<16;q++) m.elements[q]+=tmp.elements[q]*ww[k]; }
      v.fromArray(e).applyMatrix4(m); Pp.push(v.x,v.y,v.z);
      if(nor){ nor.getElement(i,f); n.fromArray(f).transformDirection(m); Np.push(n.x,n.y,n.z); } else Np.push(0,1,0);
      if(uv){ uv.getElement(i,u); Up.push(u[0],u[1]); } else Up.push(0,0);
      const acc={}; for(let k=0;k<4;k++){ if(ww[k]<=0) continue; const t=tIndex.get(tgt[jj[k]]); acc[t]=(acc[t]||0)+ww[k]; }
      const top=Object.entries(acc).sort((a,b)=>b[1]-a[1]).slice(0,4); const s=top.reduce((a,b)=>a+b[1],0)||1;
      for(let k=0;k<4;k++){ Jp.push(top[k]?+top[k][0]:0); Wp.push(top[k]?top[k][1]/s:0); } }
    if(idx){ for(let k=0;k<idx.getCount();k++) Ip.push(idx.getScalar(k)+vbase); } else for(let k=0;k<cnt;k++) Ip.push(k+vbase);
    vbase+=cnt; }
  // feet on the ground
  let minY=1e9; for(let i=1;i<Pp.length;i+=3) minY=Math.min(minY,Pp[i]); console.log('  verts',Pp.length/3,'tris',Ip.length/3,'minY',minY.toFixed(3),'hips',hipsY.toFixed(3),'scale vs UAL',sc.toFixed(3));
  const acc=(t,a)=>out.createAccessor().setType(t).setArray(a).setBuffer(buf);
  const prim=out.createPrimitive().setAttribute('POSITION',acc('VEC3',new Float32Array(Pp))).setAttribute('NORMAL',acc('VEC3',new Float32Array(Np))).setAttribute('TEXCOORD_0',acc('VEC2',new Float32Array(Up)))
    .setAttribute('JOINTS_0',acc('VEC4',new Uint16Array(Jp))).setAttribute('WEIGHTS_0',acc('VEC4',new Float32Array(Wp))).setIndices(acc('SCALAR',new Uint32Array(Ip)));
  const omat=out.createMaterial('body').setRoughnessFactor(.7).setMetallicFactor(0); prim.setMaterial(omat);
  const mesh=out.createMesh('body').addPrimitive(prim); const mn=out.createNode('body').setMesh(mesh).setSkin(tSkin); scene.addChild(mn);
  return {out,mainMat,doc,meta:{hips:hipsY,height:(()=>{let h=0; for(let i=1;i<Pp.length;i+=3) h=Math.max(h,Pp[i]); return h;})()}};
}
async function bakeVC(V,res,c){ // sample the base-colour texture per vertex -> COLOR_0 (linear), drop UVs, average per position
  const t=res.mainMat.getBaseColorTexture(); const {data,info}=await decodeImage(t).resize(1024,1024).removeAlpha().raw().toBuffer({resolveWithObject:true}); const W=info.width,H=info.height;
  const s2l=x=>{ x/=255; return x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4); };
  const pr=c.getRoot().listMeshes()[0].listPrimitives()[0]; const uv=pr.getAttribute('TEXCOORD_0').getArray(); const pos=pr.getAttribute('POSITION').getArray(); const nv=pos.length/3;
  if(V.rb){ const ix=pr.getIndices().getArray(); const keep=[]; for(let t=0;t<ix.length;t+=3){ let op=0; for(let k=0;k<3;k++){ const i=ix[t+k]; if(uv[i*2]>.667&&uv[i*2+1]>.5) op++; } if(op<3) keep.push(ix[t],ix[t+1],ix[t+2]); } pr.getIndices().setArray(new Uint32Array(keep)); }
  const col=new Float32Array(nv*4); const key=new Map(); const sum=new Map();
  for(let i=0;i<nv;i++){ let u=uv[i*2]%1, v=uv[i*2+1]%1; if(u<0)u+=1; if(v<0)v+=1; const x=Math.min(W-1,Math.floor(u*W)), y=Math.min(H-1,Math.floor(v*H));
    let r=0,g=0,b=0,n=0; for(let dy=-2;dy<=2;dy++) for(let dx=-2;dx<=2;dx++){ const xx=Math.min(W-1,Math.max(0,x+dx)), yy=Math.min(H-1,Math.max(0,y+dy)); const o=(yy*W+xx)*3; r+=s2l(data[o]); g+=s2l(data[o+1]); b+=s2l(data[o+2]); n++; }
    col.set([r/n,g/n,b/n,1],i*4); const k=pos[i*3].toFixed(5)+','+pos[i*3+1].toFixed(5)+','+pos[i*3+2].toFixed(5); key.set(i,k); const S=sum.get(k)||[0,0,0,0]; S[0]+=r/n; S[1]+=g/n; S[2]+=b/n; S[3]++; sum.set(k,S); }
  for(let i=0;i<nv;i++){ const S=sum.get(key.get(i)); col.set([S[0]/S[3],S[1]/S[3],S[2]/S[3],1],i*4); }
  const nor=pr.getAttribute('NORMAL').getArray(); const ns=new Map(); for(let i=0;i<nv;i++){ const k=key.get(i); const S=ns.get(k)||[0,0,0]; S[0]+=nor[i*3]; S[1]+=nor[i*3+1]; S[2]+=nor[i*3+2]; ns.set(k,S); }
  for(let i=0;i<nv;i++){ const S=ns.get(key.get(i)); const l=Math.hypot(...S)||1; nor[i*3]=S[0]/l; nor[i*3+1]=S[1]/l; nor[i*3+2]=S[2]/l; }
  pr.setAttribute('COLOR_0',c.createAccessor().setType('VEC4').setArray(col).setBuffer(c.getRoot().listBuffers()[0])); pr.setAttribute('TEXCOORD_0',null); }
async function writeLOD(V,res,tris,file,mode='tex'){ const d=res.out; // clone by re-reading a serialized copy
  const tmpF='/tmp/gt/ppl/_'+V.id+'.glb'; await io.write(tmpF,d); const c=await io.read(tmpF);
  const p=c.getRoot().listMeshes()[0].listPrimitives()[0]; const t0=p.getIndices().getCount()/3;
  if(mode==='vc') await bakeVC(V,res,c);
  await c.transform(weld({tolerance:1e-5}));
  const t1=c.getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getCount()/3;
  if(t1>tris*1.05){ const pr=c.getRoot().listMeshes()[0].listPrimitives()[0]; const pos=pr.getAttribute('POSITION').getArray(); let ix=new Uint32Array(pr.getIndices().getArray());
    if(mode!=='vc'){ const uvA=pr.getAttribute('TEXCOORD_0').getArray(), nA=pr.getAttribute('NORMAL').getArray(); const nv0=pos.length/3; const at=new Float32Array(nv0*5); for(let i=0;i<nv0;i++){ at[i*5]=uvA[i*2]; at[i*5+1]=uvA[i*2+1]; at[i*5+2]=nA[i*3]; at[i*5+3]=nA[i*3+1]; at[i*5+4]=nA[i*3+2]; }
      const [o,err]=MeshoptSimplifier.simplifyWithAttributes(ix,pos,3,at,5,[1.5,1.5,.4,.4,.4],null,tris*3,+(process.env.TERR||V.terr||.004),[]); ix=o; console.log('    simplifyAttr',ix.length/3,'err',err.toFixed(4)); }
    else for(const fl of [['Prune'],['Prune','Permissive']]){ const [o,err]=MeshoptSimplifier.simplify(ix,pos,3,tris*3,.08,fl); ix=o; console.log('    simplify',fl.join('+'),ix.length/3,'err',err.toFixed(4)); if(ix.length<=tris*3*1.08) break; }
    // compact vertices
    const used=new Int32Array(pos.length/3).fill(-1); let nv=0; for(const i of ix) if(used[i]<0) used[i]=nv++;
    for(const sem of pr.listSemantics()){ const A=pr.getAttribute(sem); const el=A.getElementSize(); const src=A.getArray(); const dst=new src.constructor(nv*el);
      for(let i=0;i<used.length;i++) if(used[i]>=0) for(let k=0;k<el;k++) dst[used[i]*el+k]=src[i*el+k]; A.setArray(dst); }
    const ni=new Uint32Array(ix.length); for(let k=0;k<ix.length;k++) ni[k]=used[ix[k]]; pr.getIndices().setArray(ni); }
  await c.transform(prune({keepAttributes:true}),dedup(),reorder({encoder:MeshoptEncoder}),quantize({pattern:/^(POSITION|NORMAL|WEIGHTS_0|COLOR_0)$/,quantizeColor:8,quantizePosition:14,quantizeNormal:10,quantizeWeight:8}));
  c.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
  await io.write(OUT+'/'+file,c); const t2=c.getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getCount()/3;
  console.log('  ',file,t0,'->',t2,'tris',(fs.statSync(OUT+'/'+file).size/1024).toFixed(0)+'KB'); return t2; }
async function writeTex(V,mat){ const out={};
  if(V.rb){ const D='/workspace/webswing3d/assets_src/rb/'+V.rb+'/';
    const J=[['d',[[2304,1536,2048],[1152,768,1024],[768,512,512]],86],['n',[[1152,768,1024],[768,512,512]],88],['r',[[768,512,512]],85],['a',[[768,512,512]],90]];
    for(const [k,sz,q] of J){ const src=D+'atlas_'+k+'.png'; if(!fs.existsSync(src)) continue;
      for(const [w,h,tag] of sz){ const f=`${V.id}_${k}_${tag}.jpg`; await sharp(src).resize(w,h,{kernel:'lanczos3'}).removeAlpha().jpeg({quality:q,mozjpeg:true}).toFile(OUT+'/'+f); out[k+tag]=fs.statSync(OUT+'/'+f).size; } }
    console.log('   tex',JSON.stringify(out)); return out; }
  for(const [k,t,q] of [['d',mat.getBaseColorTexture(),82],['n',mat.getNormalTexture(),88]]){ if(!t) continue; const img=decodeImage(t);
    for(const s of [1024,512]){ const f=`${V.id}_${k}_${s}.jpg`; await img.clone().resize(s,s).removeAlpha().jpeg({quality:q,mozjpeg:true}).toFile(OUT+'/'+f); out[k+s]=fs.statSync(OUT+'/'+f).size; } }
  console.log('   tex',JSON.stringify(out)); }

const only=process.argv[2]; const SUF=process.env.SUF||''; const meta=fs.existsSync(OUT+'/ppl_meta.json')?JSON.parse(fs.readFileSync(OUT+'/ppl_meta.json')):{};
for(const V of PEOPLE){ if(only&&only!==V.id) continue; if(!fs.existsSync(SRC+'/'+V.f)){ console.log('missing',V.f); continue; } console.log(V.id);
  const res=await build(V); await writeLOD(V,res,V.tri0||TRI0,V.id+SUF+'.glb'); if(SUF) continue;
  await writeLOD(V,res,TRI1,V.id+'_lod.glb','vc'); await writeLOD(V,res,6000,V.id+'_mid.glb','vc');
  await writeTex(V,res.mainMat); meta[V.id]={g:V.g,hips:+res.meta.hips.toFixed(3),h:+res.meta.height.toFixed(3),by:V.by,slug:V.slug,...(V.rb?{rb:1,alpha:fs.existsSync('/workspace/webswing3d/assets_src/rb/'+V.rb+'/atlas_a.png')?1:0}:{}),...(V.suit?{suit:1}:{}),...(V.notint?{notint:1}:{})}; }
for(const k of Object.keys(meta)) if(!PEOPLE.find(v=>v.id===k)) delete meta[k];
fs.writeFileSync(OUT+'/ppl_meta.json',JSON.stringify(meta,null,0)); console.log('meta',Object.keys(meta).join(','));
