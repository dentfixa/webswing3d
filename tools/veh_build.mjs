// v4 vehicle pipeline: CC0 GLBs (tevy.dev, 3dassets.dev) -> per type/LOD instancing-friendly GLBs in src/assets/veh/
// Output meshes: body (COLOR_0 rgba = base*AO, roughness; _MAT = metal, clearcoat, tint code), glass, lights, wheelL, wheelR.
// extras: {L,W,H,R,wb,wheels:[[x,y,z,r,front]],top:[[z0,z1,h]]}. Run from /tmp/gt (node deps).
import {NodeIO, Document} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {meshopt, weld, simplify, prune} from '@gltf-transform/functions';
import {MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier} from 'meshoptimizer';
import fs from 'fs'; import vm from 'vm'; import {createRequire} from 'module';
const require=createRequire(import.meta.url);
const ROOT='/workspace/webswing3d', SRC=ROOT+'/assets_src/veh', OUT=ROOT+'/src/assets/veh'; fs.mkdirSync(OUT,{recursive:true});
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
// basis transcoder for the baked-AO KTX2 textures
globalThis.require=require; globalThis.__dirname='/tmp';
vm.runInThisContext(fs.readFileSync('/tmp/threepkg/node_modules/three/examples/jsm/libs/basis/basis_transcoder.js','utf8')+'\n;globalThis.__B=BASIS;');
const BAS=await globalThis.__B({wasmBinary:fs.readFileSync('/tmp/threepkg/node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm')}); BAS.initializeBasis();
function decodeKTX2(u8){ const f=new BAS.KTX2File(u8); if(!f.isValid()) throw 'bad ktx2'; f.startTranscoding(); const w=f.getWidth(), h=f.getHeight(); const n=f.getImageTranscodedSizeInBytes(0,0,0,13); const d=new Uint8Array(n); f.transcodeImage(d,0,0,0,13,0,-1,-1); f.close(); f.delete(); return {w,h,d}; }
function decodeImg(tex){ const mime=tex.getMimeType(), b=tex.getImage(); if(mime==='image/ktx2') return decodeKTX2(new Uint8Array(b)); return null; }
const texCache=new Map();
function sample(img,u,v){ if(!img) return [1,1,1]; u=u-Math.floor(u); v=v-Math.floor(v); const x=u*(img.w-1), y=v*(img.h-1); const x0=Math.floor(x), y0=Math.floor(y), x1=Math.min(img.w-1,x0+1), y1=Math.min(img.h-1,y0+1), fx=x-x0, fy=y-y0;
  const g=(xx,yy,c)=>img.d[(yy*img.w+xx)*4+c]/255; const o=[]; for(let c=0;c<3;c++) o.push((g(x0,y0,c)*(1-fx)+g(x1,y0,c)*fx)*(1-fy)+(g(x0,y1,c)*(1-fx)+g(x1,y1,c)*fx)*fy); return o; }
// ---- matrix helpers (column-major 4x4) ----
const mul=(a,b)=>{ const o=new Array(16); for(let i=0;i<4;i++) for(let j=0;j<4;j++){ let s=0; for(let k=0;k<4;k++) s+=a[k*4+j]*b[i*4+k]; o[i*4+j]=s; } return o; };
function inv(m){ const [a00,a01,a02,a03,a10,a11,a12,a13,a20,a21,a22,a23,a30,a31,a32,a33]=m;
  const b00=a00*a11-a01*a10,b01=a00*a12-a02*a10,b02=a00*a13-a03*a10,b03=a01*a12-a02*a11,b04=a01*a13-a03*a11,b05=a02*a13-a03*a12,b06=a20*a31-a21*a30,b07=a20*a32-a22*a30,b08=a20*a33-a23*a30,b09=a21*a32-a22*a31,b10=a21*a33-a23*a31,b11=a22*a33-a23*a32;
  const d=1/(b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06);
  return [(a11*b11-a12*b10+a13*b09)*d,(a02*b10-a01*b11-a03*b09)*d,(a31*b05-a32*b04+a33*b03)*d,(a22*b04-a21*b05-a23*b03)*d,(a12*b08-a10*b11-a13*b07)*d,(a00*b11-a02*b08+a03*b07)*d,(a32*b02-a30*b05-a33*b01)*d,(a20*b05-a22*b02+a23*b01)*d,(a10*b10-a11*b08+a13*b06)*d,(a01*b08-a00*b10-a03*b06)*d,(a30*b04-a31*b02+a33*b00)*d,(a21*b02-a20*b04-a23*b00)*d,(a11*b07-a10*b09-a12*b06)*d,(a00*b09-a01*b07+a02*b06)*d,(a31*b01-a30*b03-a32*b00)*d,(a20*b03-a21*b01+a22*b00)*d]; }
const tp=(m,p)=>[m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];
function nmat(m){ const i=inv(m); return [i[0],i[4],i[8],0,i[1],i[5],i[9],0,i[2],i[6],i[10],0,0,0,0,1]; }
const tn=(m,n)=>{ const r=[m[0]*n[0]+m[4]*n[1]+m[8]*n[2],m[1]*n[0]+m[5]*n[1]+m[9]*n[2],m[2]*n[0]+m[6]*n[1]+m[10]*n[2]]; const l=Math.hypot(...r)||1; return r.map(x=>x/l); };
// ---- material classification ----
const BLUE_F=[.15,.35,8], RED_F=[8,.15,.12];
function classify(mat,type){ const nm=(mat?mat.getName():'').toLowerCase();
  const tr=mat&&mat.getExtension('KHR_materials_transmission'); const blend=mat&&mat.getAlphaMode()==='BLEND';
  const em=mat?mat.getEmissiveFactor():[0,0,0]; const es=mat&&mat.getExtension('KHR_materials_emissive_strength'); const emS=es?es.getEmissiveStrength():1;
  if(/glass|lens/.test(nm)||tr||blend) return {cls:'glass'};
  if(em&&Math.max(...em)>.02) return {cls:'light',em:em.map(x=>x*Math.min(emS,3)),nm};
  return {cls:'body'}; }
function tintCode(nm,type){ nm=nm.toLowerCase(); if(type==='police'&&/^(paint|livery)/.test(nm)) return 2; if(type==='bus'&&/^paint/.test(nm)) return 3; if(/^paint/.test(nm)) return 1; return 0; }
// ---- process one source GLB ----
async function build(type,file,outName,opts={}){
  const doc=await io.read(SRC+'/'+file); const root=doc.getRoot(); const scene=root.getDefaultScene()||root.listScenes()[0];
  const B={body:{p:[],n:[],c:[],m:[]},glass:{p:[],n:[],c:[],m:[]},light:{p:[],n:[],c:[],m:[]}}; const wheels=[];
  const addPrim=(prim,M,dst,wheelInfo)=>{ const mat=prim.getMaterial(); if(opts.drop&&mat&&opts.drop.test(mat.getName())) return; const cl=classify(mat,type); const pos=prim.getAttribute('POSITION'), nor=prim.getAttribute('NORMAL'), uv=prim.getAttribute('TEXCOORD_0'); if(!pos) return;
    const idx=prim.getIndices(); const NM=nmat(M); const nm=mat?mat.getName():'';
    let ao=null, aoS=1; if(mat&&mat.getOcclusionTexture()&&uv){ const t=mat.getOcclusionTexture(); if(!texCache.has(t)) texCache.set(t,decodeImg(t)); ao=texCache.get(t); aoS=mat.getOcclusionStrength(); }
    const base=mat?mat.getBaseColorFactor():[1,1,1,1];
    let btex=null; if(opts.texBase&&mat&&mat.getBaseColorTexture()&&uv){ const t=mat.getBaseColorTexture(); if(!texCache.has(t)) texCache.set(t,decodeImg(t)); btex=texCache.get(t); }
    const s2l=x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4); const rough=mat?mat.getRoughnessFactor():1, metal=mat?mat.getMetallicFactor():1; const cc=mat&&mat.getExtension('KHR_materials_clearcoat')?1:0;
    const tcode=tintCode(nm,type); let D=dst||B[cl.cls]; if(wheelInfo) D=wheelInfo.g; // wheels keep everything in one batch
    const cnt=idx?idx.getCount():pos.getCount(); const e=[0,0,0], f=[0,0,0], u=[0,0];
    for(let k=0;k<cnt;k++){ const i=idx?idx.getScalar(k):k; pos.getElement(i,e); const P=tp(M,e); D.p.push(...P);
      if(nor){ nor.getElement(i,f); D.n.push(...tn(NM,f)); } else D.n.push(0,1,0);
      let a=1; if(ao){ uv.getElement(i,u); const s=sample(ao,u[0],u[1]); a=1-aoS*(1-s[0]); if(tcode>0) a=.78+.22*a; } // per-vertex AO on big paint panels blotches (taxi door smudge): keep it soft; panel_gap material keeps the seams
      if(cl.cls==='light' && !wheelInfo){ let c=cl.em, fl=0; if(type==='police'&&/bar_blue/.test(cl.nm)){ fl=P[0]<0?1:2; c=fl===1?[.1,.25,1]:[1,.06,.04]; } const mx=Math.max(c[0],c[1],c[2],1e-3); D.c.push(c[0]/mx,c[1]/mx,c[2]/mx,1); D.m.push(Math.min(1,mx/3),fl/2,0); }
      else if(cl.cls==='glass' && !wheelInfo){ D.c.push(base[0],base[1],base[2],base[3]); D.m.push(0,0,0); }
      else { const t=tcode; let bb=base; if(btex){ uv.getElement(i,u); let s=sample(btex,u[0],u[1]).slice(0,3).map(x=>x>1?x/255:x); const mx=Math.max(...s), mn=Math.min(...s); if(opts.desat&&((mx-mn>.08&&mx>.12)||(opts.desat!=='sat'&&mx>.3))) s=[.86,.87,.87]; bb=[base[0]*s2l(s[0]),base[1]*s2l(s[1]),base[2]*s2l(s[2])]; }
        if(opts.bodyAs&&mat&&opts.bodyAs.test(mat.getName())) bb=[.72,.73,.73];
        const col= t>0?[a,a,a]:[bb[0]*a,bb[1]*a,bb[2]*a]; const mt=btex?Math.min(metal,.04):metal, rg=btex?Math.max(rough,.5):rough; D.c.push(col[0],col[1],col[2],rg); D.m.push(mt,cc,t); } } };
  const walk=(node,parentM,wheelCtx)=>{ const M=mul(parentM,node.getMatrix()); const name=node.getName()||'';
    if(opts.dropNodes&&opts.dropNodes.test(name)) return;
    let ctx=wheelCtx; if(!ctx && /^wheel[_-]/i.test(name) && !/_mesh$/.test(name)){ const w={name,M,g:{p:[],n:[],c:[],m:[]}}; wheels.push(w); ctx=w; }
    const mesh=node.getMesh(); if(mesh){ const MM= ctx? mul(inv(ctx.M),M) : M; for(const prim of mesh.listPrimitives()) addPrim(prim,MM,null,ctx); }
    for(const ch of node.listChildren()) walk(ch,M,ctx); };
  const I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]; for(const n of scene.listChildren()) walk(n,I,null);
  // ground: lowest wheel point
  let minY=1e9; for(const w of wheels){ const P=w.g.p; for(let i=1;i<P.length;i+=3) minY=Math.min(minY,P[i]+w.M[13]); } if(!wheels.length) for(let i=1;i<B.body.p.length;i+=3) minY=Math.min(minY,B.body.p[i]);
  const shift=a=>{ for(let i=1;i<a.length;i+=3) a[i]-=minY; }; shift(B.body.p); shift(B.glass.p); shift(B.light.p);
  if(opts.clip){ const [zc0,yc0]=opts.clip; for(const k of ['body','glass','light']){ const S=B[k], o={p:[],n:[],c:[],m:[]}; for(let t=0;t<S.p.length/9;t++){ const cz=(S.p[t*9+2]+S.p[t*9+5]+S.p[t*9+8])/3, cy=(S.p[t*9+1]+S.p[t*9+4]+S.p[t*9+7])/3; if(cz<zc0&&cy>yc0) continue;
      o.p.push(...S.p.slice(t*9,t*9+9)); o.n.push(...S.n.slice(t*9,t*9+9)); o.c.push(...S.c.slice(t*12,t*12+12)); o.m.push(...S.m.slice(t*9,t*9+9)); } B[k]=o; } }
  if(opts.cargo){ const c=opts.cargo; // plain aluminium box body: [x half width, y0, y1, z0 (rear), z1 (front)]
    const box=(D,x0,x1,y0,y1,z0,z1,col,m3,skip)=>{ const V=[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
      const F=[[[0,3,2,1],[0,0,-1]],[[4,5,6,7],[0,0,1]],[[0,4,7,3],[-1,0,0]],[[1,2,6,5],[1,0,0]],[[3,7,6,2],[0,1,0]],[[0,1,5,4],[0,-1,0]]];
      F.forEach(([q,nn],fi)=>{ if(skip&&skip.includes(fi)) return; for(const tri of [[q[0],q[1],q[2]],[q[0],q[2],q[3]]]){ let A=V[tri[0]],Bv=V[tri[1]],Cv=V[tri[2]];
        const u=[Bv[0]-A[0],Bv[1]-A[1],Bv[2]-A[2]], v=[Cv[0]-A[0],Cv[1]-A[1],Cv[2]-A[2]]; const cr=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]; if(cr[0]*nn[0]+cr[1]*nn[1]+cr[2]*nn[2]<0){ const t=Bv; Bv=Cv; Cv=t; }
        for(const P of [A,Bv,Cv]){ D.p.push(...P); D.n.push(...nn); D.c.push(...col); D.m.push(...m3); } } }); };
    const W=c[0], y0=c[1], y1=c[2], z0=c[3], z1=c[4]; const AL=[.80,.81,.80,.42], ALm=[.25,0,0], DK=[.05,.05,.055,.7], DKm=[.3,0,0], PO=[.70,.71,.70,.38];
    box(B.body,-W,W,y0+.16,y1,z0,z1,AL,ALm); // shell
    box(B.body,-W-.03,W+.03,y0,y0+.18,z0-.03,z1,DK,DKm); // bottom rail
    box(B.body,-W-.02,W+.02,y1-.07,y1+.02,z0-.02,z1+.02,PO,ALm); // top rail
    for(let z=z1-.02;z>z0+.05;z-=.62) for(const sx of [-1,1]) box(B.body,sx>0?W:-W-.025,sx>0?W+.025:-W,y0+.18,y1-.07,z-.035,z+.035,PO,ALm,[sx>0?2:3]); // side ribs
    for(const sx of [-1,1]) box(B.body,sx>0?W-.09:-W-.02,sx>0?W+.02:-W+.09,y0+.1,y1,z0-.06,z0+.02,DK,DKm); // rear corner posts
    for(let y=y0+.35;y<y1-.15;y+=.24) box(B.body,-W+.09,W-.09,y,y+.025,z0-.03,z0,[.72,.73,.72,.4],ALm,[1]); // roll-up door slats
    box(B.body,-W+.1,W-.1,y0-.25,y0-.12,z0-.08,z0+.25,DK,DKm); // rear bumper
    const L=(x0,x1,y0_,y1_,z0_,z1_,col,int)=>box(B.light,x0,x1,y0_,y1_,z0_,z1_,[col[0],col[1],col[2],1],[int/3,0,0]);
    for(const sx of [-1,1]){ L(sx*W-(sx>0?.22:-.06),sx*W-(sx>0?.06:-.22),y0+.02,y0+.16,z0-.07,z0-.04,[1,.05,.03],1.4); // tail lights
      L(sx*(W-.08)-.04,sx*(W-.08)+.04,y1-.06,y1+.0,z0-.05,z0-.025,[1,.05,.03],1.0); L(sx*(W-.08)-.04,sx*(W-.08)+.04,y1-.06,y1,z1+.02,z1+.05,[1,.5,.05],1.0); }
  }
  if(opts.snapN){ const P=B.body.p, N=B.body.n; for(let t=0;t<P.length/9;t++){ const o=t*9; const ux=P[o+3]-P[o],uy=P[o+4]-P[o+1],uz=P[o+5]-P[o+2],vx=P[o+6]-P[o],vy=P[o+7]-P[o+1],vz=P[o+8]-P[o+2];
      let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const l=Math.hypot(nx,ny,nz); if(l<1e-9) continue; nx/=l; ny/=l; nz/=l; const sg=Math.sign(nx*N[o]+ny*N[o+1]+nz*N[o+2])||1; nx*=sg; ny*=sg; nz*=sg;
      const ax=Math.abs(nx)>.985?[Math.sign(nx),0,0]:Math.abs(ny)>.985?[0,Math.sign(ny),0]:Math.abs(nz)>.985?[0,0,Math.sign(nz)]:null; if(!ax) continue;
      for(let k=0;k<3;k++){ const nn=N[o+k*3]*ax[0]+N[o+k*3+1]*ax[1]+N[o+k*3+2]*ax[2]; if(nn>.9){ N[o+k*3]=ax[0]; N[o+k*3+1]=ax[1]; N[o+k*3+2]=ax[2]; } } } }
  if(opts.lampMaxY){ const L=B.light, o={p:[],n:[],c:[],m:[]}; for(let t=0;t<L.p.length/9;t++){ let lo=1e9; for(let k=0;k<3;k++) lo=Math.min(lo,L.p[t*9+k*3+1]); if(lo>opts.lampMaxY) continue;
      o.p.push(...L.p.slice(t*9,t*9+9)); o.n.push(...L.n.slice(t*9,t*9+9)); o.c.push(...L.c.slice(t*12,t*12+12)); o.m.push(...L.m.slice(t*9,t*9+9)); } B.light=o; }
  // dims from body
  const P=B.body.p; let zmin=1e9,zmax=-1e9,ymax=0; const ax=[]; for(let i=0;i<P.length;i+=3){ zmin=Math.min(zmin,P[i+2]); zmax=Math.max(zmax,P[i+2]); ymax=Math.max(ymax,P[i+1]); if(i%9===0) ax.push(Math.abs(P[i])); }
  ax.sort((a,b)=>a-b); const W=2*ax[Math.floor(ax.length*.985)]; const L=zmax-zmin, zc=(zmax+zmin)/2;
  for(const a of [B.body.p,B.glass.p,B.light.p]) for(let i=2;i<a.length;i+=3) a[i]-=zc;
  const bx=(D,x0,x1,y0,y1,z0,z1,col,m3)=>{ const V=[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
      const F=[[[0,3,2,1],[0,0,-1]],[[4,5,6,7],[0,0,1]],[[0,4,7,3],[-1,0,0]],[[1,2,6,5],[1,0,0]],[[3,7,6,2],[0,1,0]],[[0,1,5,4],[0,-1,0]]];
      for(const [q,nn] of F) for(const tri of [[q[0],q[1],q[2]],[q[0],q[2],q[3]]]){ let A=V[tri[0]],Bv=V[tri[1]],Cv=V[tri[2]]; const u=[Bv[0]-A[0],Bv[1]-A[1],Bv[2]-A[2]], v=[Cv[0]-A[0],Cv[1]-A[1],Cv[2]-A[2]];
        const cr=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]; if(cr[0]*nn[0]+cr[1]*nn[1]+cr[2]*nn[2]<0){ const t=Bv; Bv=Cv; Cv=t; } for(const Pt of [A,Bv,Cv]){ D.p.push(...Pt); D.n.push(...nn); D.c.push(...col); D.m.push(...m3); } } };
  if(opts.police){ // Explorer-class NYPD-style interceptor: roof light bar (blue left / red right, flashing) + push bumper (centered coords, +Z front)
    const [zb,hw]=opts.police; let top=0; for(let i=0;i<P.length;i+=3) if(Math.abs(P[i])<.3&&Math.abs(P[i+2]-zb)<.2) top=Math.max(top,P[i+1]);
    const DK=[.03,.03,.035,.45], DKm=[.2,0,0];
    bx(B.body,-hw,hw,top-.01,top+.05,zb-.14,zb+.14,DK,DKm); for(const sx of [-1,1]) bx(B.body,sx*.35-.04,sx*.35+.04,top-.04,top,zb-.06,zb+.06,DK,DKm);
    bx(B.light,-hw+.02,-.06,top+.05,top+.13,zb-.12,zb+.12,[.1,.25,1,1],[1,.5,0]); bx(B.light,.06,hw-.02,top+.05,top+.13,zb-.12,zb+.12,[1,.06,.04,1],[1,1,0]);
    bx(B.body,-.05,.05,top+.05,top+.12,zb-.12,zb+.12,[.85,.86,.86,.3],[.6,0,0]);
    if(opts.push){ const zf=zmax-zc; const pz=zf+.02; for(const sx of [-1,1]) bx(B.body,sx*.36-.04,sx*.36+.04,.32,.9,pz,pz+.08,DK,DKm);
      bx(B.body,-.5,.5,.80,.86,pz+.02,pz+.08,DK,DKm); bx(B.body,-.5,.5,.48,.53,pz+.02,pz+.08,DK,DKm); }
    console.log('  police bar top',top.toFixed(2)); }
  if(opts.taxiSign!=null){ // modern NYC-style roof sign: slim white housing, lit panels front+back (steady), no lettering/logos
    const zb=opts.taxiSign; let top=0; for(let i=0;i<P.length;i+=3) if(Math.abs(P[i])<.25&&Math.abs(P[i+2]-zb)<.15) top=Math.max(top,P[i+1]);
    const WH=[.86,.86,.84,.35], WHm=[.1,.6,0], DK=[.03,.03,.035,.5], DKm=[.2,0,0];
    bx(B.body,-.36,.36,top-.01,top+.03,zb-.16,zb+.16,DK,DKm); bx(B.body,-.34,.34,top+.03,top+.22,zb-.11,zb+.11,WH,WHm);
    for(const sz of [-1,1]) bx(B.light,-.30,.30,top+.06,top+.19,zb+sz*.111-.004,zb+sz*.111+.004,[1,.93,.62,1],[1,0,0]);
    console.log('  taxi sign top',top.toFixed(2)); }
  // top profile: max y of central body verts per 0.3 m slice
  const NS=Math.ceil(L/.3), hs=new Array(NS).fill(0); for(let i=0;i<P.length;i+=3){ if(Math.abs(P[i])>W*.36) continue; const k=Math.min(NS-1,Math.max(0,Math.floor((P[i+2]+L/2)/.3))); hs[k]=Math.max(hs[k],P[i+1]); }
  const top=[]; for(let k=0;k<NS;k++){ const z0=-L/2+k*.3, z1=z0+.3, h=+hs[k].toFixed(2); if(top.length&&Math.abs(top[top.length-1][2]-h)<.06) top[top.length-1][1]=+z1.toFixed(2); else top.push([+z0.toFixed(2),+z1.toFixed(2),h]); }
  // wheels: centre + radius; pick a left and a right template
  const wd=[]; let wL=null,wR=null;
  for(const w of wheels){ const g=w.g.p; let r=0,xr=0; for(let i=0;i<g.length;i+=3){ r=Math.max(r,Math.hypot(g[i+1],g[i+2])); xr=Math.max(xr,Math.abs(g[i])); }
    const x=w.M[12], y=w.M[13]-minY, z=w.M[14]-zc; wd.push([+x.toFixed(3),+y.toFixed(3),+z.toFixed(3),+r.toFixed(3),0]); if(x<0&&(!wL||z>wL.z)) wL={w,z}; if(x>0&&(!wR||z>wR.z)) wR={w,z}; }
  // wheels: rotate nothing; normals already in wheel-local frame
  const zs=wd.map(w=>w[2]); const zF=Math.max(...zs), zR=Math.min(...zs); for(const w of wd) w[4]=Math.abs(w[2]-zF)<.3?1:0;
  const R=wd.length?Math.max(...wd.map(w=>w[3])):.35; const wb=zF-zR;
  const extras={type,src:file,L:+L.toFixed(3),W:+W.toFixed(3),H:+ymax.toFixed(3),R:+R.toFixed(3),wb:+wb.toFixed(3),wheels:wd,top};
  // ---- write ----
  const out=new Document(); const buf=out.createBuffer(); const sc=out.createScene(); out.getRoot().setDefaultScene(sc);
  const mk=(name,G)=>{ if(!G||!G.p.length) return; const n=G.p.length/3; const prim=out.createPrimitive()
      .setAttribute('POSITION',out.createAccessor().setType('VEC3').setArray(new Float32Array(G.p)).setBuffer(buf))
      .setAttribute('NORMAL',out.createAccessor().setType('VEC3').setArray(new Float32Array(G.n)).setBuffer(buf))
      .setAttribute('COLOR_0',out.createAccessor().setType('VEC4').setArray(new Float32Array(G.c)).setBuffer(buf))
      .setAttribute('_MAT',out.createAccessor().setType('VEC3').setArray(new Float32Array(G.m)).setBuffer(buf));
    const mesh=out.createMesh(name).addPrimitive(prim); sc.addChild(out.createNode(name).setMesh(mesh)); };
  mk('body',B.body); mk('glass',B.glass); mk('light',B.light); if(wL) mk('wheelL',wL.w.g); if(wR) mk('wheelR',wR.w.g);
  sc.setExtras(extras);
  const steps=[weld({tolerance:1e-4})]; if(opts.simplify) steps.push(simplify({simplifier:MeshoptSimplifier,ratio:opts.simplify,error:.004}));
  steps.push(meshopt({encoder:MeshoptEncoder,level:'medium'}));
  await out.transform(...steps);
  await io.write(OUT+'/'+outName+'.glb',out); const sz=fs.statSync(OUT+'/'+outName+'.glb').size;
  let tris=0; for(const m of out.getRoot().listMeshes()) for(const p of m.listPrimitives()) tris+=(p.getIndices()?p.getIndices().getCount():p.getAttribute('POSITION').getCount())/3;
  console.log(outName,(sz/1024).toFixed(0)+'KB',Math.round(tris),'tris',JSON.stringify({L:extras.L,W:extras.W,H:extras.H,R:extras.R,wb:extras.wb,nw:wd.length}));
  return extras;
}
const JOBS=[ // type, [lod0src, lod1src, lod2src]
 ['sedan',['family-sedan_lod0.glb','family-sedan_lod1.glb','family-sedan_lod2.glb']],
 ['wagon',['estate-car_lod0.glb','estate-car_lod1.glb','estate-car_lod2.glb']],
 ['hatch',['hatchback_lod0.glb','hatchback_lod1.glb','hatchback_lod2.glb']],
 ['taxi',['family-sedan_lod0.glb','family-sedan_lod1.glb','family-sedan_lod2.glb'],null,{taxiSign:-0.25}], // Camry-class hybrid taxi
 ['taxi2',['suv_lod0.glb','suv_lod1.glb','suv_lod2.glb'],null,{taxiSign:-0.2}], // RAV4-class hybrid taxi
 ['ev',['electric-gt_lod0.glb','electric-gt_lod1.glb','electric-gt_lod2.glb']],
 ['minivan',['family-minivan_lod0.glb','family-minivan_lod1.glb','family-minivan_lod2.glb']],
 ['pickup',['pickup-truck_lod0.glb','pickup-truck_lod1.glb','pickup-truck_lod2.glb']],
 ['suv',['suv_lod0.glb','suv_lod1.glb','suv_lod2.glb']],
 ['police',['suv_lod0.glb','suv_lod1.glb','suv_lod2.glb'],null,{police:[-0.15,0.62],push:true}],
 ['van',['delivery-van_lod0.glb','delivery-van_lod1.glb','delivery-van_lod2.glb']],
 ['bus',['city-bus_lod0.glb','city-bus_lod1.glb','city-bus_lod2.glb']],
 ['truck',['tow-truck_lod0.glb','tow-truck_lod1.glb','tow-truck_lod2.glb'],null,{texBase:true,desat:'sat',dropNodes:/^(boom|underlift|hook)/,drop:/^(beacon|screen)$/,lampMaxY:2.5,clip:[0.92,0.98],cargo:[1.24,1.02,3.4,-3.55,0.9]}],
];
const only=process.argv[2]; const meta={};
for(const [type,srcs,simp,jo] of JOBS){ if(only&&only!==type) continue; meta[type]=[];
  for(let l=0;l<3;l++){ const e=await build(type,srcs[l],`${type}_l${l}`,{simplify:simp&&simp[l]?simp[l]:0,...(jo||{})}); meta[type].push(e); } }
if(!only) fs.writeFileSync(OUT+'/veh_meta.json',JSON.stringify(meta));
