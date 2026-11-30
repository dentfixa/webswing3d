// Rocketbox (MIT) raw FBX2glTF output -> one skinned primitive, atlas UVs (body | head / opacity), Y-up, +Z forward.
// in: assets_src/rb/<name>/raw.glb + atlas_{d,n}.png ; out: assets_src/ppl/rb_<name>.glb  (run from /tmp/gt)
import {NodeIO} from '@gltf-transform/core'; import {ALL_EXTENSIONS} from '@gltf-transform/extensions'; import {MeshoptDecoder} from 'meshoptimizer';
import sharp from 'sharp'; import fs from 'fs';
await MeshoptDecoder.ready; const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const RB='/workspace/webswing3d/assets_src/rb', OUT='/workspace/webswing3d/assets_src/ppl';
for(const name of process.argv.slice(2)){
  const d=await io.read(`${RB}/${name}/raw.glb`); const r=d.getRoot(); const node=r.listNodes().find(n=>n.getMesh()&&n.getSkin()); const mesh=node.getMesh();
  const P=[],N=[],U=[],J=[],W=[],I=[]; let base=0;
  for(const pr of mesh.listPrimitives()){ const mn=(pr.getMaterial()?.getName()||'').toLowerCase();
    const reg= /head/.test(mn)?[2/3,0,1/3,.5] : /opacity/.test(mn)?[2/3,.5,1/3,.5] : [0,0,2/3,1];
    const pos=pr.getAttribute('POSITION'), nor=pr.getAttribute('NORMAL'), uv=pr.getAttribute('TEXCOORD_0'), jo=pr.getAttribute('JOINTS_0'), we=pr.getAttribute('WEIGHTS_0'); const n=pos.getCount(); const e=[0,0,0,0];
    for(let i=0;i<n;i++){ pos.getElement(i,e); P.push(e[0],e[1],e[2]); nor.getElement(i,e); N.push(e[0],e[1],e[2]); uv.getElement(i,e); let u=Math.min(1,Math.max(0,e[0])), v=Math.min(1,Math.max(0,e[1]));
      U.push(reg[0]+u*reg[2], reg[1]+v*reg[3]); jo.getElement(i,e); J.push(...e.slice(0,4)); we.getElement(i,e); W.push(...e.slice(0,4)); }
    const ix=pr.getIndices(); for(let k=0;k<ix.getCount();k++) I.push(ix.getScalar(k)+base); base+=n; console.log(' ',name,mn,n,'v',ix.getCount()/3,'t'); }
  for(const pr of mesh.listPrimitives()){ mesh.removePrimitive(pr); }
  const buf=r.listBuffers()[0]; const A=(t,a)=>d.createAccessor().setType(t).setArray(a).setBuffer(buf);
  const mat=d.createMaterial('rb').setRoughnessFactor(.7).setMetallicFactor(0);
  const tx=async(f,q)=>d.createTexture(f).setMimeType('image/jpeg').setImage(await sharp(`${RB}/${name}/${f}.png`).jpeg({quality:q}).toBuffer());
  mat.setBaseColorTexture(await tx('atlas_d',92)); mat.setNormalTexture(await tx('atlas_n',92));
  const prim=d.createPrimitive().setAttribute('POSITION',A('VEC3',new Float32Array(P))).setAttribute('NORMAL',A('VEC3',new Float32Array(N))).setAttribute('TEXCOORD_0',A('VEC2',new Float32Array(U)))
    .setAttribute('JOINTS_0',A('VEC4',new Uint16Array(J))).setAttribute('WEIGHTS_0',A('VEC4',new Float32Array(W))).setIndices(A('SCALAR',new Uint32Array(I))).setMaterial(mat);
  mesh.addPrimitive(prim);
  for(const m of r.listMaterials()) if(m!==mat) m.dispose();
  for(const t of r.listTextures()) if(!mat.listTextureInfos||true){} 
  const top=r.listScenes()[0].listChildren(); for(const t of top) t.setRotation([0,0,0,1]) /* joints already Y-up and +Z forward */;
  await io.write(`${OUT}/rb_${name}.glb`,d); console.log('wrote',name,(fs.statSync(`${OUT}/rb_${name}.glb`).size/1e6).toFixed(1)+'MB');
}
