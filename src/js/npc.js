// Pedestrians (skinned, procedural) and traffic (procedural vehicles) with web-hit reactions.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildBody, makeSkinned, Pose, applyPose, gait, BI } from './body.js';
import { rng, clamp, damp, addPatch } from './util.js';
import { REST } from './body.js';

const C=h=>new THREE.Color(h);
const SKIN=['#f1c7a5','#e0ac85','#c68863','#a66a45','#7a4a2f','#5a3624','#f5d2b8'];
const TOP=['#b4232c','#1f4e9c','#f2b705','#2e8b57','#efefea','#222326','#7b3fa0','#ff7a1a','#14a3a3','#d94f8a','#556b2f','#8b5a2b','#4a6fa5'];
const BOT=['#1d2a44','#2b2b2b','#4b4f57','#6b5b45','#18324f','#c8b89a','#3b2f2a','#2f4f3f'];
const SHOE=['#111','#eee','#5a3a22','#b0201c','#223'];
const HAIR=['#1a1410','#3b2416','#6b4a2a','#c9a464','#2a2a2a','#8b2a1a','#d8d0c0'];

export function makeNPCs(scene,R,P,city,G,web){
  const rand=rng(4242);
  const pedMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78,metalness:0}); R.setupMat(pedMat);
  const variants=[], crowdVariants=[];
  for(let k=0;k<P.pedVariants;k++){
    const skin=C(SKIN[k%SKIN.length]), top=C(TOP[Math.floor(rand()*TOP.length)]), bot=C(BOT[Math.floor(rand()*BOT.length)]), shoe=C(SHOE[Math.floor(rand()*SHOE.length)]), hair=C(HAIR[Math.floor(rand()*HAIR.length)]);
    const short=rand()<.35, jacket=rand()<.4;
    const colorFn=(part,pt)=>{
      if(part===7) return hair; if(part===1) return skin; if(part===3) return skin; if(part===5) return shoe;
      if(part===4) return pt.y<.12?shoe:bot; if(part===2){ if(short && pt.y<1.24) return skin; return jacket?top.clone().multiplyScalar(.6):top; }
      if(part===0){ if(pt.y>1.47) return skin; if(pt.y<1.0) return bot; return top; } return top; };
    variants.push(buildBody({seg:P.lite?10:14,ring:P.lite?6:8,muscle:.15,hair:true,color:colorFn}));
    if(P.crowd>0) crowdVariants.push(buildBody({seg:P.lite?7:9,ring:6,muscle:.15,hair:true,color:colorFn}));
  }
  // ---------- pedestrians ----------
  const peds=[]; const blocks=city.blocks.filter(b=>b.i>=G.coreA[0]&&b.i<G.coreA[1]&&b.j>=G.coreS[0]&&b.j<G.coreS[1]);
  for(let k=0;k<P.peds+(P.pedPool||0);k++){
    const b=blocks[Math.floor(rand()*blocks.length)];
    const {mesh,bones}=makeSkinned(variants[k%variants.length],pedMat); mesh.castShadow=true; mesh.receiveShadow=false;
    const root=new THREE.Object3D(); root.add(mesh); scene.add(root);
    const sc=.9+rand()*.15; root.scale.set(sc*(.95+rand()*.12),sc,sc);
    const off=1.3+rand()*2.2;
    const rect=[b.bx0+off,b.bz0+off,b.bx1-off,b.bz1-off];
    const per=2*((rect[2]-rect[0])+(rect[3]-rect[1]));
    peds.push({root,mesh,bones,pose:new Pose(),rect,per,s:rand()*per,dir:rand()<.5?1:-1,speed:1.1+rand()*.6,phase:rand()*9,state:'walk',t:0,
      vel:new THREE.Vector3(),theta:0,omega:0,yaw:0,scale:sc,hits:0,fleeT:0,kind:'ped',variant:k%variants.length});
    if(k>=P.peds){ const q=peds[peds.length-1]; q.state='reserve'; q.root.visible=false; }
  }
  function pedPos(p,s){ const r=p.rect,w=r[2]-r[0],h=r[3]-r[1]; s=((s%p.per)+p.per)%p.per;
    if(s<w) return [r[0]+s,r[1],0]; s-=w; if(s<h) return [r[2],r[1]+s,1]; s-=h; if(s<w) return [r[2]-s,r[3],2]; s-=w; return [r[0],r[3]-s,3]; }

  // ---------- crowd: hundreds of instanced walkers, gait done in the vertex shader ----------
  // Each variant body is one InstancedMesh. Limb chains (hip->knee, shoulder->elbow) are rotated on the GPU from a
  // per-instance phase. When a crowd member is webbed they are swapped for a fully skinned ped from the reserve pool.
  const crowd=[]; const crowdMeshes=[];
  const hipL=REST[BI.thighL],hipR=REST[BI.thighR],kneeL=REST[BI.shinL],kneeR=REST[BI.shinR],shL=REST[BI.upperArmL],shR=REST[BI.upperArmR],elL=REST[BI.foreArmL],elR=REST[BI.foreArmR];
  const V3=v=>`vec3(${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)})`;
  if(P.crowd>0){
    const cmat=pedMat.clone(); R.setupMat(cmat);
    addPatch(cmat,sh=>{
      sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
attribute vec4 aLimb; attribute vec4 aJoint; attribute vec2 iWalk;
mat3 rX(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
vec3 chain(vec3 p,vec3 piv,vec3 j,float a1,float a2,float wj){ vec3 q=mix(p,j+rX(a2)*(p-j),wj); return piv+rX(a1)*(q-piv); }`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      { float ph=iWalk.x, amt=iWalk.y; float s=sin(ph); float run=clamp(amt-1.,0.,1.); amt=min(amt,1.);
        float A=(.45+.45*run)*amt, K=(.5+run)*amt, AA=(.4+.5*run)*amt;
        vec3 p=transformed; vec3 d=vec3(0.);
        float wt=aLimb.x+aLimb.y+aLimb.z+aLimb.w;
        if(wt>.001){
          d+=aLimb.x*(chain(p,${V3(hipL)},${V3(kneeL)},-s*A+run*.15*amt,max(0.,sin(ph+1.4))*K+.05,aJoint.x/max(aLimb.x,1e-3))-p);
          d+=aLimb.y*(chain(p,${V3(hipR)},${V3(kneeR)},s*A+run*.15*amt,max(0.,sin(ph+1.4+3.14159))*K+.05,aJoint.y/max(aLimb.y,1e-3))-p);
          d+=aLimb.z*(chain(p,${V3(shL)},${V3(elL)},s*AA,-(.25+1.1*run)*amt-.1,aJoint.z/max(aLimb.z,1e-3))-p);
          d+=aLimb.w*(chain(p,${V3(shR)},${V3(elR)},-s*AA,-(.25+1.1*run)*amt-.1,aJoint.w/max(aLimb.w,1e-3))-p);
        }
        transformed=p+d; transformed.y+=abs(cos(ph))*.04*amt;
      }`);
    },'crowd');
    const skIdx=(g,i,k)=>g.attributes.skinIndex.getComponent(i,k), skW=(g,i,k)=>g.attributes.skinWeight.getComponent(i,k);
    const per=Array.from({length:variants.length},()=>[]);
    for(let k=0;k<P.crowd;k++){ const b=blocks[Math.floor(rand()*blocks.length)]; const off=1.2+rand()*2.6; const rect=[b.bx0+off,b.bz0+off,b.bx1-off,b.bz1-off];
      const vi=Math.floor(rand()*variants.length); const a={kind:'crowd',vi,rect,per:2*((rect[2]-rect[0])+(rect[3]-rect[1])),s:0,dir:rand()<.5?1:-1,speed:1.0+rand()*.7,phase:rand()*9,scale:.9+rand()*.15,sx:.95+rand()*.12,alive:true,fleeT:0,yaw:0,pos:new THREE.Vector3(),idx:per[vi].length,stand:rand()<.08};
      a.s=rand()*a.per; per[vi].push(a); crowd.push(a); }
    for(let vi=0;vi<variants.length;vi++){ if(!per[vi].length) continue;
      const g=crowdVariants[vi].clone(); const n=g.attributes.position.count; const L=new Float32Array(n*4), J=new Float32Array(n*4);
      const CH=[[BI.thighL,BI.shinL,BI.footL],[BI.thighR,BI.shinR,BI.footR],[BI.upperArmL,BI.foreArmL,BI.handL],[BI.upperArmR,BI.foreArmR,BI.handR]];
      for(let i=0;i<n;i++) for(let k=0;k<4;k++){ const bi=skIdx(g,i,k), w=skW(g,i,k); if(!w) continue;
        for(let c=0;c<4;c++){ const ci=CH[c].indexOf(bi); if(ci>=0){ L[i*4+c]+=w; if(ci>0) J[i*4+c]+=w; } } }
      g.setAttribute('aLimb',new THREE.BufferAttribute(L,4)); g.setAttribute('aJoint',new THREE.BufferAttribute(J,4));
      g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
      const m=new THREE.InstancedMesh(g,cmat,per[vi].length); m.frustumCulled=false; m.castShadow=true; m.receiveShadow=false;
      const wa=new THREE.InstancedBufferAttribute(new Float32Array(per[vi].length*2),2); wa.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iWalk',wa);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); crowdMeshes[vi]={m,wa,list:per[vi]}; }
  }
  const _m=new THREE.Matrix4(), _q=new THREE.Quaternion(), _s=new THREE.Vector3(), _y=new THREE.Vector3(0,1,0), Z0=new THREE.Matrix4().makeScale(0,0,0);
  function updateCrowd(dt){
    for(const cm of crowdMeshes){ if(!cm) continue; const arr=cm.wa.array;
      for(const a of cm.list){
        if(!a.alive){ cm.m.setMatrixAt(a.idx,Z0); continue; }
        let sp=a.stand?0:a.speed; if(a.fleeT>0){ a.fleeT-=dt; sp=3.6; }
        a.s+=a.dir*sp*dt; const [x,z]=pedPos(a,a.s); const [x2,z2]=pedPos(a,a.s+a.dir*.5);
        a.pos.set(x,.15,z); if(sp>0) a.yaw=lerpAng(a.yaw,Math.atan2(x2-x,z2-z),damp(8,dt));
        a.phase+=dt*sp*3.4/a.scale;
        _q.setFromAxisAngle(_y,a.yaw); _s.set(a.scale*a.sx,a.scale,a.scale); _m.compose(a.pos,_q,_s); cm.m.setMatrixAt(a.idx,_m);
        arr[a.idx*2]=a.phase; arr[a.idx*2+1]=sp>0?(a.fleeT>0?1.6:1):0;
      }
      cm.m.instanceMatrix.needsUpdate=true; cm.wa.needsUpdate=true; }
  }
  // swap a crowd instance for a skinned ped from the reserve pool so it can play the full hit reaction
  function promote(a){
    let p=peds.find(q=>q.state==='reserve'&&q.variant===a.vi)||peds.find(q=>q.state==='reserve');
    if(!p){ // recycle the furthest webbed ped
      let bd=-1; for(const q of peds) if(q.state!=='walk'&&q.state!=='flee'){ const d=q.root.position.distanceTo(a.pos); if(d>bd){bd=d;p=q;} } }
    if(!p) return null;
    if(p.variant!==a.vi){ p.mesh.geometry=variants[a.vi]; p.variant=a.vi; }
    for(const c of [...p.mesh.children]) if(c.isMesh) p.mesh.remove(c); // old webs
    p.root.visible=true; p.root.position.copy(a.pos); p.yaw=a.yaw; p.root.rotation.set(0,a.yaw,0); p.scale=a.scale; p.root.scale.set(a.scale*a.sx,a.scale,a.scale);
    p.rect=a.rect; p.per=a.per; p.s=a.s; p.dir=a.dir; p.phase=a.phase; p.state='walk'; p.hits=0; p.wall=false; p.theta=0; p.omega=0; p.vel.set(0,0,0);
    const P2=p.pose.reset(); gait(P2,p.phase,1,0); applyPose(p.bones,P2,1); p.root.updateMatrixWorld(true);
    a.alive=false; return p;
  }
  // ---------- vehicles ----------
  const paintMat=new THREE.MeshPhysicalMaterial({vertexColors:true,metalness:.45,roughness:.32,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.2}); R.setupMat(paintMat);
  const glassMat=new THREE.MeshPhysicalMaterial({color:0x0b0f14,metalness:.2,roughness:.04,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.4}); R.setupMat(glassMat);
  const darkMat=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.35,roughness:.55}); R.setupMat(darkMat);
  const lightMat=new THREE.MeshBasicMaterial({vertexColors:true,fog:true,color:new THREE.Color(4,4,4)});
  const TYPES={
    sedan:{L:4.8,W:1.86,H:1.45,need:1,speed:13},taxi:{L:4.9,W:1.86,H:1.5,need:1,speed:13},suv:{L:5.0,W:2.0,H:1.8,need:1,speed:12.5},
    van:{L:5.6,W:2.1,H:2.4,need:2,speed:11.5},truck:{L:8.2,W:2.5,H:3.5,need:3,speed:10},bus:{L:12.2,W:2.6,H:3.25,need:4,speed:9.5}};
  const geoCache={};
  function colorize(g,c){const n=g.attributes.position.count;const a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b;}g.setAttribute('color',new THREE.BufferAttribute(a,3));return g;}
  function ext(pts,width,bevel=.04){ const sh=new THREE.Shape(pts.map(p=>new THREE.Vector2(p[0],p[1])));
    const g=new THREE.ExtrudeGeometry(sh,{depth:width-bevel*2,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,curveSegments:6});
    g.rotateY(-Math.PI/2); g.translate(width/2-bevel,0,0); return (g.index?g.toNonIndexed():g); }
  function arch(pts,cz,r,y0){ for(let k=0;k<=8;k++){const a=Math.PI*(k/8); pts.push([cz+Math.cos(a)*r,y0+Math.sin(a)*r]);} }
  function vgeo(type){
    if(geoCache[type])return geoCache[type];
    const T=TYPES[type]; const L=T.L, W=T.W, hl=L/2; const paint=[],glass=[],dark=[],lights=[];
    const wheelR= type==='bus'||type==='truck'?.5: type==='van'?.38:.35;
    let wz=[hl-1.15,-hl+1.15]; if(type==='bus')wz=[hl-2.6,-hl+3.0]; if(type==='truck')wz=[hl-1.4,-hl+1.8];
    if(type==='sedan'||type==='taxi'||type==='suv'){
      const tall=type==='suv'?0.35:0; const belt=.98+tall*.6;
      const lo=[[hl,.32]]; lo.push([wz[0]+wheelR+.08,.32]); arch(lo,wz[0],wheelR+.08,.32); lo.push([wz[1]+wheelR+.08,.32]); arch(lo,wz[1],wheelR+.08,.32); lo.push([-hl,.32]);
      lo.push([-hl,.78+tall*.4],[-hl+.4,belt],[hl-1.2,belt],[hl-.1,.84+tall*.3],[hl,.62]);
      // reverse arch winding: arch goes from +r to -r along z (front->rear) — order already front->rear
      paint.push(ext(lo,W,.05));
      const cw=W*.86, rt=1.44+tall; const cab= type==='suv'? [[-hl+.25,belt],[-hl+.35,rt],[hl-1.75,rt],[hl-1.1,belt]] : [[-hl+.95,belt],[-hl+1.6,rt],[hl-2.05,rt],[hl-1.25,belt]];
      glass.push(ext(cab,cw,.03));
      const roof= type==='suv'? [[-hl+.3,rt-.06],[-hl+.36,rt+.02],[hl-1.74,rt+.02],[hl-1.8,rt-.06]] : [[-hl+1.55,rt-.07],[-hl+1.62,rt+.02],[hl-2.06,rt+.02],[hl-2.12,rt-.07]];
      paint.push(ext(roof,cw+.04,.02));
      // pillars
      const bz=(cab[1][0]+cab[2][0])/2;
      for(const s of [1,-1]){ const pl=new THREE.BoxGeometry(.04,rt-belt,.12).translate(s*(cw/2+.005),(rt+belt)/2,bz).toNonIndexed(); paint.push(pl); }
      if(type==='taxi'){ const s=new THREE.BoxGeometry(.75,.22,.3).translate(0,rt+.13,-.2).toNonIndexed(); lights.push(colorize(s,new THREE.Color(2.2,1.9,1.2))); }
      lights.push(colorize(new THREE.BoxGeometry(.38,.12,.05).translate(W/2-.3,.72,hl+.005).toNonIndexed(),new THREE.Color(3,3,2.6)),colorize(new THREE.BoxGeometry(.38,.12,.05).translate(-W/2+.3,.72,hl+.005).toNonIndexed(),new THREE.Color(3,3,2.6)));
      lights.push(colorize(new THREE.BoxGeometry(.35,.12,.05).translate(W/2-.28,.8+tall*.4,-hl-.005).toNonIndexed(),new THREE.Color(1.6,.03,.03)),colorize(new THREE.BoxGeometry(.35,.12,.05).translate(-W/2+.28,.8+tall*.4,-hl-.005).toNonIndexed(),new THREE.Color(1.6,.03,.03)));
      dark.push(colorize(new THREE.BoxGeometry(W*.9,.2,.1).translate(0,.42,hl+.02).toNonIndexed(),new THREE.Color(.03,.03,.03)));
    } else if(type==='van'){
      const lo=[[hl,.35],[-hl,.35],[-hl,2.35],[hl-1.3,2.4],[hl-.25,1.3],[hl,1.0]];
      paint.push(ext(lo,W,.06));
      glass.push(ext([[hl-1.25,1.35],[hl-1.25,2.2],[hl-.32,1.36]],W+.01,.0));
      glass.push(new THREE.BoxGeometry(W-.06,.8,.05).rotateX(-.62).translate(0,1.78,hl-.78).toNonIndexed());
      lights.push(colorize(new THREE.BoxGeometry(.3,.15,.05).translate(W/2-.3,.9,hl+.01).toNonIndexed(),new THREE.Color(3,3,2.6)),colorize(new THREE.BoxGeometry(.3,.15,.05).translate(-W/2+.3,.9,hl+.01).toNonIndexed(),new THREE.Color(3,3,2.6)));
      lights.push(colorize(new THREE.BoxGeometry(.14,.5,.05).translate(W/2-.12,1.0,-hl-.01).toNonIndexed(),new THREE.Color(1.6,.03,.03)),colorize(new THREE.BoxGeometry(.14,.5,.05).translate(-W/2+.12,1.0,-hl-.01).toNonIndexed(),new THREE.Color(1.6,.03,.03)));
    } else if(type==='truck'){
      paint.push(ext([[hl,.5],[hl-2.3,.5],[hl-2.3,2.9],[hl-.5,2.9],[hl,1.9]],W,.06));
      glass.push(new THREE.BoxGeometry(W-.1,.9,.05).rotateX(-.25).translate(0,2.35,hl-.18).toNonIndexed());
      glass.push(ext([[hl-1.9,1.85],[hl-1.9,2.7],[hl-.5,2.7],[hl-.2,1.85]],W+.01,0));
      const cargo=new THREE.BoxGeometry(W,3.0,L-2.5).translate(0,2.0,-1.2).toNonIndexed(); paint.push(cargo);
      dark.push(colorize(new THREE.BoxGeometry(W*.9,.25,L).translate(0,.62,0).toNonIndexed(),new THREE.Color(.04,.04,.04)));
      lights.push(colorize(new THREE.BoxGeometry(.3,.15,.05).translate(W/2-.3,1.0,hl+.01).toNonIndexed(),new THREE.Color(3,3,2.6)),colorize(new THREE.BoxGeometry(.3,.15,.05).translate(-W/2+.3,1.0,hl+.01).toNonIndexed(),new THREE.Color(3,3,2.6)));
      lights.push(colorize(new THREE.BoxGeometry(.3,.15,.05).translate(W/2-.2,.8,-hl+.04).toNonIndexed(),new THREE.Color(1.6,.03,.03)),colorize(new THREE.BoxGeometry(.3,.15,.05).translate(-W/2+.2,.8,-hl+.04).toNonIndexed(),new THREE.Color(1.6,.03,.03)));
    } else { // bus
      paint.push(new THREE.BoxGeometry(W,2.75,L).translate(0,.45+1.375,0).toNonIndexed());
      const band=new THREE.BoxGeometry(W+.02,1.05,L-1.6).translate(0,2.05,-.4).toNonIndexed(); glass.push(band);
      glass.push(new THREE.BoxGeometry(W-.1,1.5,.04).translate(0,1.95,hl+.01).toNonIndexed());
      lights.push(colorize(new THREE.BoxGeometry(1.4,.22,.04).translate(0,2.95,hl+.02).toNonIndexed(),new THREE.Color(2.4,1.4,.2)));
      lights.push(colorize(new THREE.BoxGeometry(.3,.18,.05).translate(W/2-.3,.8,hl+.02).toNonIndexed(),new THREE.Color(3,3,2.6)),colorize(new THREE.BoxGeometry(.3,.18,.05).translate(-W/2+.3,.8,hl+.02).toNonIndexed(),new THREE.Color(3,3,2.6)));
      lights.push(colorize(new THREE.BoxGeometry(.25,.5,.05).translate(W/2-.2,1.0,-hl-.02).toNonIndexed(),new THREE.Color(1.6,.03,.03)),colorize(new THREE.BoxGeometry(.25,.5,.05).translate(-W/2+.2,1.0,-hl-.02).toNonIndexed(),new THREE.Color(1.6,.03,.03)));
      dark.push(colorize(new THREE.BoxGeometry(W-.4,.8,.05).translate(0,1.0,-hl-.01).toNonIndexed(),new THREE.Color(.05,.05,.05)));
    }
    for(const z of wz)for(const s of [1,-1]){
      const t=new THREE.CylinderGeometry(wheelR,wheelR,.26,16).rotateZ(Math.PI/2).translate(s*(W/2-.14),wheelR,z).toNonIndexed(); dark.push(colorize(t,new THREE.Color(.025,.025,.027)));
      const r=new THREE.CylinderGeometry(wheelR*.6,wheelR*.6,.27,10).rotateZ(Math.PI/2).translate(s*(W/2-.14),wheelR,z).toNonIndexed(); dark.push(colorize(r,new THREE.Color(.55,.56,.58)));
      if(type==='truck'||type==='bus'){ const r2=t.clone(); }
    }
    const strip=g=>{for(const k of Object.keys(g.attributes)) if(!['position','normal','color'].includes(k)) g.deleteAttribute(k); return g;};
    const res={paint:mergeGeometries(paint.map(g=>strip(g.index?(g.index?g.toNonIndexed():g):g))),glass:mergeGeometries(glass.map(g=>strip(g.index?(g.index?g.toNonIndexed():g):g))),dark:mergeGeometries(dark.map(strip)),lights:mergeGeometries(lights.map(strip))};
    if(!res.paint.attributes.color) colorize(res.paint,new THREE.Color(1,1,1));
    { const ca=res.paint.attributes.color, pa=res.paint.attributes.position; const wb=C('#e9e9e4'), bb=C('#1c4f9c');
      for(let k=0;k<ca.count;k++){ let c=null; if(type==='bus') c=pa.getY(k)<1.1?wb:bb; if(c) ca.setXYZ(k,c.r,c.g,c.b); } }
    geoCache[type]=res; return res;
  }
  const PAINTS=['#7a0d12','#0d2a5c','#e8e8e6','#121212','#5f6468','#9aa0a6','#1e4d3a','#8a5a12','#3a1a4f','#b51e1e','#0e5e6f','#c4b9a0'];
  const vehicles=[];
  const laneDefs=[];
  for(let i=G.coreA[0];i<=G.coreA[1];i++){ const dir=i%2===0?1:-1; for(const bx of [-3.3,0,3.3,6.6]) laneDefs.push({axis:'z',c:G.avX(i)-dir*bx,dir,bus:bx>5,i,s0:G.stZ(G.coreS[0])-30,s1:G.stZ(G.coreS[1])+30}); }
  for(let j=G.coreS[0];j<=G.coreS[1];j++){ const dir=j%2===0?1:-1; for(const dz of [-1.6,1.6]) laneDefs.push({axis:'x',c:G.stZ(j)+dz,dir,bus:false,j,s0:G.avX(G.coreA[0])-30,s1:G.avX(G.coreA[1])+30}); }
  laneDefs.forEach((l,k)=>{l.id=k;l.list=[];});
  const pickType=(l)=>{ const r=rand(); if(l.bus) return r<.6?'bus':'taxi'; if(l.axis==='x') return r<.35?'taxi':r<.65?'sedan':r<.8?'suv':r<.93?'van':'truck'; return r<.38?'taxi':r<.6?'sedan':r<.72?'suv':r<.84?'van':r<.93?'truck':'bus'; };
  // instanced batches: one InstancedMesh per vehicle type x material (paint / glass / trim / lights)
  const VB={}; const vcap=P.cars+P.parked+16;
  function vbatch(type){ if(VB[type]) return VB[type]; const g=vgeo(type);
    const mk=(geo,mat,sh)=>{ const m=new THREE.InstancedMesh(geo,mat,vcap); m.count=0; m.frustumCulled=false; m.castShadow=sh; m.receiveShadow=sh; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
    VB[type]={n:0,ms:[mk(g.paint,paintMat,true),mk(g.glass,glassMat,true),mk(g.dark,darkMat,true),mk(g.lights,lightMat,false)]}; return VB[type]; }
  function addVehicle(l,s,type,parked){
    const T=TYPES[type]; const B=vbatch(type); if(B.n>=vcap) return null;
    const col= type==='taxi'?C('#f2b705'): type==='bus'?C('#ffffff'): C(PAINTS[Math.floor(rand()*PAINTS.length)]);
    const root=new THREE.Group(), body=new THREE.Group(); root.add(body); scene.add(root);
    const bi=B.n++; for(const m of B.ms) m.count=B.n; B.ms[0].setColorAt(bi,col); B.ms[0].instanceColor.needsUpdate=true;
    const v={kind:'veh',type,T,root,body,B,bi,lane:l,s,speed:parked?0:T.speed*(.8+rand()*.3),vmax:T.speed*(.85+rand()*.3),hits:0,need:T.need,state:parked?'parked':'drive',
      lat:0,latT:0,pitch:0,pv:0,roll:0,rv:0,yawOff:0,yv:0,vf:0,vl:0,webs:[],tStop:0,lc:null,blocked:0,turn:null,plan:null};
    if(!parked) l.list.push(v); vehicles.push(v); placeVeh(v); return v;
  }
  function placeVeh(v){ const l=v.lane; const lat=v.lat;
    if(l.axis==='z'){ v.root.position.set(l.c+lat,0,v.s); v.root.rotation.y=l.dir>0?0:Math.PI; }
    else { v.root.position.set(v.s,0,l.c+lat); v.root.rotation.y=l.dir>0?Math.PI/2:-Math.PI/2; } }
  function syncVehicles(){ for(const v of vehicles){ v.root.updateMatrixWorld(true); for(const m of v.B.ms) m.setMatrixAt(v.bi,v.body.matrixWorld); }
    for(const k in VB) for(const m of VB[k].ms) m.instanceMatrix.needsUpdate=true; }
  // ---- turning at intersections (quadratic Bezier through the lane-line corner) ----
  const TR=7; const turning=[];
  function crossLanes(l,key){ return laneDefs.filter(t=>t.axis!==l.axis&&!t.bus&&(l.axis==='z'?t.j===key:t.i===key)); }
  function nextCross(v){ const l=v.lane; let best=null;
    if(l.axis==='z'){ for(let j=G.coreS[0];j<=G.coreS[1];j++){ const d=(G.stZ(j)-v.s)*l.dir; if(d>TR+4&&(!best||d<best.d)) best={d,key:j}; } }
    else { for(let i=G.coreA[0];i<=G.coreA[1];i++){ const d=(G.avX(i)-v.s)*l.dir; if(d>TR+4&&(!best||d<best.d)) best={d,key:i}; } }
    return best; }
  function maybeTurn(v,prevS){ const l=v.lane; if(l.bus||v.type==='bus'&&l.bus) return;
    if(!v.plan){ const nc=nextCross(v); if(!nc) return; const opts=crossLanes(l,nc.key); if(!opts.length) return;
      const go=rand()<.32; if(!go){ v.plan={key:nc.key,turn:false}; return; }
      const t=opts[Math.floor(rand()*opts.length)]; v.plan={key:nc.key,turn:true,t}; }
    const t=v.plan.t; const sTrig= v.plan.turn? t.c-l.dir*TR : null;
    if(!v.plan.turn){ const cc=l.axis==='z'?G.stZ(v.plan.key):G.avX(v.plan.key); if((v.s-cc)*l.dir>0) v.plan=null; return; }
    if((prevS-sTrig)*l.dir<0 && (v.s-sTrig)*l.dir>=0){
      const S=l.axis==='z'? new THREE.Vector3(l.c,0,sTrig): new THREE.Vector3(sTrig,0,l.c);
      const Cn=l.axis==='z'? new THREE.Vector3(l.c,0,t.c): new THREE.Vector3(t.c,0,l.c);
      const E=l.axis==='z'? new THREE.Vector3(t.c+t.dir*TR,0,t.c): new THREE.Vector3(t.c,0,l.c+t.dir*TR);
      const i=l.list.indexOf(v); if(i>=0) l.list.splice(i,1);
      v.turn={S,C:Cn,E,u:0,t}; v.lat=0; v.lc=null; turning.push(v); v.plan=null; }
    else if((v.s-sTrig)*l.dir>2) v.plan=null; }
  const _p=new THREE.Vector3(), _d=new THREE.Vector3();
  function updateTurning(dt){ for(let k=turning.length-1;k>=0;k--){ const v=turning[k]; const tr=v.turn;
      if(v.state!=='drive'&&v.state!=='slowed'){ turning.splice(k,1); v.turn=null; continue; }
      v.speed+=clamp(Math.min(v.vmax,7.5)-v.speed,-6*dt,2.5*dt);
      const u=tr.u; _d.set(0,0,0).addScaledVector(tr.S,-2*(1-u)).addScaledVector(tr.C,2*(1-2*u)).addScaledVector(tr.E,2*u); const L=_d.length()||1;
      tr.u=Math.min(1,u+v.speed*dt/L);
      const w=tr.u; _p.set(0,0,0).addScaledVector(tr.S,(1-w)*(1-w)).addScaledVector(tr.C,2*w*(1-w)).addScaledVector(tr.E,w*w);
      _d.set(0,0,0).addScaledVector(tr.S,-2*(1-w)).addScaledVector(tr.C,2*(1-2*w)).addScaledVector(tr.E,2*w);
      v.root.position.copy(_p); v.root.rotation.y=Math.atan2(_d.x,_d.z);
      v.roll+=(-.035*Math.sign((tr.E.x-tr.S.x)*(tr.C.z-tr.S.z)-(tr.E.z-tr.S.z)*(tr.C.x-tr.S.x))-v.roll)*damp(5,dt); v.body.rotation.set(v.pitch,0,v.roll);
      if(tr.u>=1){ const t=tr.t; v.lane=t; v.s=t.axis==='z'?tr.E.z:tr.E.x; t.list.push(v); v.turn=null; turning.splice(k,1); v.roll=0; placeVeh(v); } } }
  // spawn
  for(let k=0,n=0;k<P.cars*4&&n<P.cars;k++){ const l=laneDefs[Math.floor(rand()*laneDefs.length)]; const s=l.s0+rand()*(l.s1-l.s0);
    if(l.list.some(o=>Math.abs(o.s-s)<15)) continue; if(addVehicle(l,s,pickType(l),false)) n++; }
  // a guaranteed bus near the start for testing
  // parked cars along streets
  const parkedLanes=[]; for(let j=G.coreS[0];j<=G.coreS[1];j++) for(const sd of [-1,1]) parkedLanes.push({axis:'x',c:G.stZ(j)+sd*4.3,dir:sd,s0:G.avX(G.coreA[0]),s1:G.avX(G.coreA[1]),list:[],id:-1});
  for(let k=0,n=0;k<P.parked*4&&n<P.parked;k++){ const l=parkedLanes[Math.floor(rand()*parkedLanes.length)]; let s=l.s0+rand()*(l.s1-l.s0);
    const ax=s-G.ax0, dxa=ax-Math.round(ax/G.AV_SP)*G.AV_SP; if(Math.abs(dxa)<G.AVR/2+9) continue; if(l.list.some(o=>Math.abs(o.s-s)<6.5)) continue; n++; l.list.push({s}); addVehicle(l,s,rand()<.2?'van':rand()<.5?'sedan':'suv',true); }

  // ---------- streaming: keep people and traffic concentrated around the player ----------
  const RS=P.lite?{pf:140,pn:115,vf:165,vn:140}:{pf:220,pn:190,vf:250,vn:215};
  let near=[], nearAt=new THREE.Vector3(1e9,0,0), slice=0, first=true;
  function nearBlocks(f){ if(nearAt.distanceToSquared(f)<900&&near.length) return near; nearAt.copy(f);
    near=blocks.filter(b=>{ const cx=clamp(f.x,b.bx0,b.bx1), cz=clamp(f.z,b.bz0,b.bz1); return Math.hypot(cx-f.x,cz-f.z)<RS.pn; }); if(!near.length) near=blocks; return near; }
  function reRect(a,f){ const nb=nearBlocks(f); const b=nb[Math.floor(rand()*nb.length)]; const off=1.2+rand()*2.6;
    a.rect=[b.bx0+off,b.bz0+off,b.bx1-off,b.bz1-off]; a.per=2*((a.rect[2]-a.rect[0])+(a.rect[3]-a.rect[1])); a.s=rand()*a.per; }
  function streamUpdate(f){
    if(!f) return; const all=first; first=false;
    const n=all?crowd.length:Math.min(crowd.length,60);
    for(let k=0;k<n;k++){ const a=crowd[(slice+k)%crowd.length]; if(!a.alive) continue;
      if(all||Math.hypot(a.pos.x-f.x,a.pos.z-f.z)>RS.pf){ reRect(a,f); const [x,z]=pedPos(a,a.s); a.pos.set(x,.15,z); } }
    for(const p of peds){ if(p.state!=='walk'&&p.state!=='flee') continue; const c=p.root.position;
      if(all||Math.hypot(c.x-f.x,c.z-f.z)>RS.pf){ reRect(p,f); } }
    const nv=all?vehicles.length:Math.min(vehicles.length,12);
    for(let k=0;k<nv;k++){ const v=vehicles[(slice+k)%vehicles.length]; if(v.state!=='drive'||v.turn) continue; const c=v.root.position;
      if(!(all||Math.hypot(c.x-f.x,c.z-f.z)>RS.vf)) continue;
      for(let tries=0;tries<6;tries++){ const l=laneDefs[Math.floor(rand()*laneDefs.length)]; if(v.type==='bus'&&!l.bus&&rand()<.7) continue; if(l.bus&&v.type!=='bus'&&v.type!=='taxi') continue;
        const off=l.axis==='z'?Math.abs(l.c-f.x):Math.abs(l.c-f.z); if(off>RS.vn) continue;
        const span=Math.sqrt(RS.vn*RS.vn-off*off); const fc=l.axis==='z'?f.z:f.x; const s=clamp(fc+(rand()*2-1)*span,l.s0+5,l.s1-5);
        if(l.list.some(o=>Math.abs(o.s-s)<13)) continue;
        const i=v.lane.list.indexOf(v); if(i>=0) v.lane.list.splice(i,1); v.lane=l; v.s=s; v.lat=0; v.lc=null; v.plan=null; v.speed=v.vmax*.8; l.list.push(v); placeVeh(v); break; } }
    slice+=60; }
  // ---------- traffic signals ----------
  const CYC=32; let simT=0;
  function avGreen(i,j,t){ const ph=((t+j*2.3+i*0.7)%CYC+CYC)%CYC; return ph<14?'g':ph<17?'y':'r'; }
  function stGreen(i,j,t){ const ph=((t+j*2.3+i*0.7)%CYC+CYC)%CYC; return ph>=17&&ph<28?'g':ph>=28&&ph<31?'y':'r'; }
  const sigCol={g:new THREE.Color(.3,9,2.2),y:new THREE.Color(10,6,.3),r:new THREE.Color(11,.3,.2)};
  function updateSignals(){ let k=0; for(let i=0;i<G.NA;i++)for(let j=0;j<G.NS;j++){ const a=avGreen(i,j,simT), s=stGreen(i,j,simT);
      for(let p=0;p<4;p++){ city.sigLights.setColorAt(k*2,sigCol[s]); city.sigLights.setColorAt(k*2+1,sigCol[a]); k++; } }
    city.sigLights.instanceColor.needsUpdate=true; }
  // ---------- per-frame ----------
  const tmp=new THREE.Vector3();
  function laneLight(v){ // distance to stop line & whether must stop
    const l=v.lane; const front=v.s+l.dir*v.T.L/2;
    if(l.axis==='z'){ let best=1e9,col='g'; for(let j=0;j<G.NS;j++){ const zs=G.stZ(j)-l.dir*(G.STR/2+5.0); const d=(zs-front)*l.dir; if(d>-.5&&d<best){best=d;col=avGreen(l.i,j,simT);} } return [best,col]; }
    let best=1e9,col='g'; for(let i=0;i<G.NA;i++){ const xs=G.avX(i)-l.dir*(G.AVR/2+5.0); const d=(xs-front)*l.dir; if(d>-.5&&d<best){best=d;col=stGreen(i,l.j,simT);} } return [best,col];
  }
  function updateVehicles(dt){
    for(const l of laneDefs) l.list.sort((a,b)=>(a.s-b.s)*l.dir);
    for(const l of laneDefs){ const L=l.list;
      for(let k=0;k<L.length;k++){ const v=L[k]; if(v.state!=='drive'&&v.state!=='slowed') continue;
        let vt=v.vmax*(v.state==='slowed'?Math.max(.25,1-v.hits/v.need*.7):1);
        const [ds,col]=laneLight(v); if(col!=='g' && ds<45 && !(col==='y'&&ds<v.speed*.9)) vt=Math.min(vt,Math.sqrt(2*4.5*Math.max(0,ds-.8)));
        const ahead=L[k+1]; if(ahead){ const gap=(ahead.s-v.s)*l.dir-(ahead.T.L+v.T.L)/2; vt=Math.min(vt,Math.sqrt(2*5*Math.max(0,gap-2.5)),ahead.state==='drive'||ahead.state==='slowed'?ahead.speed+Math.max(0,gap-8)*.5:1e9);
          if(ahead.state==='stopped'||ahead.state==='stopping'){ v.blocked+=dt; if(v.blocked>1.2&&!v.lc) tryLaneChange(v); } else v.blocked=0; }
        const a=vt>v.speed?3.2:-8; v.speed+=clamp(vt-v.speed,-8*dt,3.2*dt); v.speed=Math.max(0,v.speed);
        const prevS=v.s; v.s+=l.dir*v.speed*dt; maybeTurn(v,prevS); if(v.turn) continue;
        if(v.lc){ v.lc.t+=dt/1.6; const e=v.lc.t<1? (1-Math.cos(Math.PI*v.lc.t))/2 : 1; v.lat=v.lc.from*(1-e); v.yawOff=Math.sin(Math.PI*Math.min(1,v.lc.t))*.12*Math.sign(v.lc.from)*-l.dir; if(v.lc.t>=1){v.lc=null;v.lat=0;v.yawOff=0;} }
        if((v.s-l.s1)*l.dir>0 && l.dir>0 || (l.dir<0 && v.s<l.s0)){ v.s= l.dir>0? l.s0 : l.s1; v.plan=null; }
        // gentle suspension response to accel
        v.pitch+=( (a<0&&v.speed>.5? .012:-.004*(vt>v.speed?1:0)) - v.pitch)*damp(4,dt);
        placeVeh(v); v.body.rotation.set(v.pitch,v.yawOff,v.roll);
      }}
    for(const v of vehicles){ if(v.state==='stopping'||v.state==='stopped'||v.state==='parked') reactVehicle(v,dt); }
  }
  function tryLaneChange(v){ const l=v.lane; const cands=laneDefs.filter(o=>o.axis===l.axis&&o.dir===l.dir&&o!==l&&Math.abs(o.c-l.c)<3.5&&(o.i===l.i||o.j===l.j)&&(!o.bus||v.type==='bus'||v.type==='taxi'));
    for(const o of cands){ if(o.list.every(w=>Math.abs((w.s-v.s))> (w.T.L+v.T.L)/2+6)){ l.list.splice(l.list.indexOf(v),1); o.list.push(v); v.lc={t:0,from:(l.c-o.c)}; v.lane=o; v.lat=v.lc.from; v.blocked=0; return; } } }
  function reactVehicle(v,dt){
    // body dynamics: damped springs on pitch/roll/yaw offset, sliding with friction
    const r=v.reaction; if(v.state==='parked' && !r){ v.pv+=(-60*v.pitch-8*v.pv)*dt; v.pitch+=v.pv*dt; v.rv+=(-60*v.roll-8*v.rv)*dt; v.roll+=v.rv*dt; v.body.rotation.set(v.pitch,0,v.roll); return; }
    if(v.state==='stopping'){
      const decel=r==='front'?24:r==='rear'?10:13;
      v.vf=Math.max(0,v.vf-decel*dt);
      const sgn=Math.sign(v.vl); v.vl=sgn*Math.max(0,Math.abs(v.vl)-7*dt);
      const yaw=v.root.rotation.y; const fx=Math.sin(yaw), fz=Math.cos(yaw), rx=Math.cos(yaw), rz=-Math.sin(yaw);
      v.root.position.x+=(fx*v.vf+rx*v.vl)*dt; v.root.position.z+=(fz*v.vf+rz*v.vl)*dt;
      v.root.rotation.y+=v.yv*dt;
      if(r==='rear'){ v.yv+=(-9*(v.root.rotation.y-v.yaw0)-1.6*v.yv)*dt; }
      else v.yv*=Math.exp(-4*dt);
      if(v.vf<=0.01&&Math.abs(v.vl)<0.01&&Math.abs(v.yv)<.05){ v.state='stopped'; v.tStop=0; }
    }
    // suspension springs (targets depend on deceleration)
    const tp= v.state==='stopping'? (r==='front'?.085:r==='rear'?.03:.02) * (v.T.L>7?.5:1) : 0;
    const tr= v.state==='stopping'&&r==='side'? -Math.sign(v.vl)*.07*(v.T.L>7?.6:1) : 0;
    v.pv+=(-55*(v.pitch-tp)-7*v.pv)*dt; v.pitch+=v.pv*dt; v.rv+=(-55*(v.roll-tr)-7*v.rv)*dt; v.roll+=v.rv*dt;
    v.body.rotation.set(v.pitch,0,v.roll);
  }
  function updatePeds(dt){
    for(const p of peds){ if(p.state==='reserve') continue;
      const P2=p.pose.reset(); let a=damp(10,dt);
      if(p.state==='walk'||p.state==='flee'){
        const sp=p.state==='flee'?3.8:p.speed; if(p.state==='flee'){p.fleeT-=dt;if(p.fleeT<=0)p.state='walk';}
        p.s+=p.dir*sp*dt; const [x,z,side]=pedPos(p,p.s); const [x2,z2]=pedPos(p,p.s+p.dir*.5);
        const gy=.15; p.root.position.set(x,gy,z); const ty=Math.atan2(x2-x,z2-z); p.yaw=lerpAng(p.yaw,ty,damp(8,dt)); p.root.rotation.set(0,p.yaw,0);
        p.phase+=dt*(sp*3.4/p.scale); gait(P2,p.phase,1,p.state==='flee'?.6:0);
        if(p.state==='flee'){ P2.set(BI.upperArmL,Math.sin(p.phase)*.6,0,.3).set(BI.upperArmR,-Math.sin(p.phase)*.6,0,-.3).set(BI.foreArmL,-1.3).set(BI.foreArmR,-1.3); }
      } else {
        p.t+=dt; const t=p.t;
        if(p.state==='trip'){ // topple forward like an inverted pendulum about the feet
          if(p.theta<1.5){ p.omega+=1.5*9.81/1.75*Math.sin(Math.max(p.theta,.12))*dt; p.theta=Math.min(1.5,p.theta+p.omega*dt); if(p.theta>=1.5){p.omega=0;} }
          p.root.position.addScaledVector(p.vel,dt); p.vel.multiplyScalar(Math.exp(-3*dt));
          p.root.rotation.set(0,p.yaw,0); p.root.rotateX(p.theta);
          p.root.position.y=.15+Math.sin(p.theta)*.12;
          P2.set(BI.thighL,0,0,-.04).set(BI.thighR,0,0,.04).set(BI.shinL,.05+.1*Math.sin(t*9)*(t>1?1:0)).set(BI.shinR,.05+.1*Math.sin(t*9+1)*(t>1?1:0));
          const k=clamp(p.theta/1.2,0,1); P2.set(BI.upperArmL,-2.4*k,0,.35).set(BI.upperArmR,-2.4*k,0,-.35).set(BI.foreArmL,-.3).set(BI.foreArmR,-.3).set(BI.neck,-.6*k).set(BI.spine,-.1*k);
        } else if(p.state==='knock'){
          if(p.wall){ // glued to wall: slide back to wall then stay
            p.root.position.lerp(p.wallPos,damp(6,dt));
            const w=Math.sin(t*7)*Math.exp(-t*.2);
            P2.set(BI.upperArmL,0,0,1.25).set(BI.upperArmR,0,0,-1.25).set(BI.foreArmL,-.1).set(BI.foreArmR,-.1).set(BI.thighL,-.15+.25*w).set(BI.thighR,-.15-.25*w).set(BI.shinL,.4).set(BI.shinR,.4).set(BI.head,.2*Math.sin(t*3),.3*Math.sin(t*2),0);
          } else {
            if(p.theta>-1.5){ p.omega-= (1.5*9.81/1.75*Math.sin(Math.max(-p.theta,.12)))*dt; p.theta=Math.max(-1.5,p.theta+p.omega*dt); }
            p.root.position.addScaledVector(p.vel,dt); p.vel.multiplyScalar(Math.exp(-2.2*dt));
            p.root.rotation.set(0,p.yaw,0); p.root.rotateX(p.theta); p.root.position.y=.15+Math.sin(-p.theta)*.12;
            const w=Math.sin(t*8)*(t>1?1:0);
            P2.set(BI.upperArmL,0,0,1.3).set(BI.upperArmR,0,0,-1.3).set(BI.thighL,-.3+.3*w).set(BI.thighR,-.3-.3*w).set(BI.shinL,.5).set(BI.shinR,.5).set(BI.neck,.5);
          }
        } else if(p.state==='pinned'){ // arms pinned to body, struggling
          const w=Math.sin(t*9), w2=Math.sin(t*5.3);
          P2.set(BI.upperArmL,0,0,-.02).set(BI.upperArmR,0,0,.02).set(BI.foreArmL,0).set(BI.foreArmR,0)
            .set(BI.spine,.1*w2,.25*w,.12*w).set(BI.chest,0,.2*w,.08*w2).set(BI.head,.15*w2,.4*Math.sin(t*6),.2*w)
            .set(BI.thighL,-.5*Math.max(0,w),0,.05).set(BI.thighR,-.5*Math.max(0,-w),0,-.05).set(BI.shinL,.9*Math.max(0,w)).set(BI.shinR,.9*Math.max(0,-w));
          P2.root.y=Math.abs(Math.sin(t*4.5))*.12*(t<6?1:.3);
          p.root.rotation.set(0,p.yaw+.15*Math.sin(t*2.1),0);
        }
      }
      applyPose(p.bones,P2,a);
    }
  }
  // ---------- hits ----------
  const ray=new THREE.Ray(), inv=new THREE.Matrix4(), box=new THREE.Box3();
  function pick(o,d,maxD,cone){ // returns nearest NPC hit along ray (or within cone radians as auto-aim)
    let best=null,bt=maxD;
    for(const p of peds){ if(p.state==='reserve') continue; const c=p.root.position; const lying=p.state==='trip'||(p.state==='knock'&&!p.wall);
      const cy=lying?.35:.9*p.scale, hh=lying?.4:.95*p.scale, rr=lying?1.0:.4;
      const dh=Math.hypot(d.x,d.z)||1e-6; const t=((c.x-o.x)*d.x+(c.z-o.z)*d.z)/(dh*dh); if(t<1||t>bt) continue; // closest approach to the body axis
      const px=o.x+d.x*t-c.x, pz=o.z+d.z*t-c.z, py=o.y+d.y*t-(c.y+cy); const lat=Math.hypot(px,pz);
      if(lat<rr&&Math.abs(py)<hh){ bt=t; best={npc:p,t,point:new THREE.Vector3().copy(o).addScaledVector(d,t),lat,auto:false}; }
    }
    for(const a of crowd){ if(!a.alive) continue; const c=a.pos; const cy=.9*a.scale, hh=.95*a.scale, rr=.4;
      const dh=Math.hypot(d.x,d.z)||1e-6; const t=((c.x-o.x)*d.x+(c.z-o.z)*d.z)/(dh*dh); if(t<1||t>bt) continue;
      const px=o.x+d.x*t-c.x, pz=o.z+d.z*t-c.z, py=o.y+d.y*t-(c.y+cy); const lat=Math.hypot(px,pz);
      if(lat<rr&&Math.abs(py)<hh){ bt=t; best={npc:a,t,point:new THREE.Vector3().copy(o).addScaledVector(d,t),lat,auto:false}; } }
    for(const v of vehicles){ inv.copy(v.root.matrixWorld).invert(); ray.origin.copy(o).applyMatrix4(inv); ray.direction.copy(d).transformDirection(inv);
      box.min.set(-v.T.W/2,0,-v.T.L/2); box.max.set(v.T.W/2,v.T.H,v.T.L/2); const hp=ray.intersectBox(box,tmp); if(!hp)continue;
      const lp=hp.clone(); const wp=hp.clone().applyMatrix4(v.root.matrixWorld); const t=wp.distanceTo(o); if(t<bt){bt=t;best={npc:v,t,point:wp,local:lp,auto:false};} }
    if(best||!cone) return best;
    // auto-aim: nearest npc within cone
    let ba=cone; for(const n of [...peds.filter(q=>q.state!=='reserve'),...crowd.filter(a=>a.alive),...vehicles]){ const c=(n.kind==='crowd'?n.pos:n.root.position).clone(); c.y+= n.kind==='veh'?n.T.H*.55:1.1; tmp.subVectors(c,o); const t=tmp.length(); if(t>maxD*.8||t<2)continue; const ang=Math.acos(clamp(tmp.dot(d)/t,-1,1)); if(ang<ba){ba=ang;best={npc:n,t,point:c,auto:true};} }
    if(best&&best.auto&&best.npc.kind==='veh'){ inv.copy(best.npc.root.matrixWorld).invert(); best.local=best.point.clone().applyMatrix4(inv); }
    return best;
  }
  function hit(h,shotDir){ let n=h.npc; const onFlee=n=>{ for(const p of peds) if(p.state==='walk'&&p!==n&&p.root.position.distanceTo(n.root.position)<20){p.state='flee';p.fleeT=6+Math.random()*3;p.dir=-p.dir;}
      for(const a of crowd) if(a.alive&&a.fleeT<=0&&a.pos.distanceTo(n.root.position)<22){ a.fleeT=5+Math.random()*3; a.dir=-a.dir; a.stand=false; } };
    if(n.kind==='crowd'){ const p=promote(n); if(!p) return {type:'ped',region:'none',state:'walk'}; n=p; h.npc=p; }
    if(n.kind==='ped'){ n.hits++;
      const ly=(h.point.y-.15)/n.scale; const c=n.root.position; const lat=h.lat??0;
      let region= ly<.85?'legs': ly>1.5?'head': (lat>.24?'arms':'torso'); if(h.auto) region='torso';
      if(n.state!=='walk'&&n.state!=='flee'){ // extra webs
        web.splat(n.mesh,n.mesh.worldToLocal(h.point.clone()),new THREE.Vector3(0,0,1),.35); return {type:'ped',region:'extra',state:n.state}; }
      n.t=0; n.theta=0; n.omega=0; const fw=new THREE.Vector3(Math.sin(n.yaw),0,Math.cos(n.yaw));
      if(region==='legs'){ n.state='trip'; n.vel.copy(fw).multiplyScalar((n.state==='flee'?3.8:n.speed)*.8); n.theta=.12; n.omega=.6;
        web.cocoon(n.mesh,new THREE.Vector3(0,.4,0),new THREE.Vector3(.16,.36,.15)); }
      else if(region==='torso'){ n.state='knock'; const sd=shotDir.clone().setY(0).normalize(); n.vel.copy(sd).multiplyScalar(5.5);
        // face the shooter (fall backwards along shot)
        n.yaw=Math.atan2(-sd.x,-sd.z); n.theta=-.12; n.omega=-.8;
        const hw=city.raycast(c.clone().setY(1.2),sd,4); n.wall=!!hw; if(hw){ n.wallPos=hw.point.clone().addScaledVector(hw.normal,.25); n.wallPos.y=.45; n.yaw=Math.atan2(hw.normal.x,hw.normal.z);
          web.splat(scene,hw.point.clone().setY(1.25),hw.normal,.9); }
        web.cocoon(n.mesh,new THREE.Vector3(0,1.2,.0),new THREE.Vector3(.23,.26,.16)); }
      else { n.state='pinned'; web.cocoon(n.mesh,new THREE.Vector3(0,1.2,0),new THREE.Vector3(.29,.3,.17)); if(region==='head') web.cocoon(n.mesh,new THREE.Vector3(0,1.7,.02),new THREE.Vector3(.13,.15,.14)); }
      n.root.rotation.set(0,n.yaw,0); onFlee(n);
      return {type:'ped',region,state:n.state};
    }
    // vehicle
    const v=n; if(v.state==='stopped'||v.state==='stopping'){ addVehWeb(v,h,true); return {type:'veh',region:'extra',hits:v.hits,need:v.need,veh:v.type}; }
    v.hits++; const lp=h.local||new THREE.Vector3(); const hl=v.T.L/2;
    let region= lp.z>hl*.45?'front': lp.z<-hl*.45?'rear':'side';
    addVehWeb(v,h,false);
    if(v.hits<v.need && v.state!=='parked'){ v.state='slowed'; v.rv+= (lp.x>0?-1:1)*.4; return {type:'veh',region,hits:v.hits,need:v.need,veh:v.type,stopped:false}; }
    if(v.hits<v.need){ v.rv+=(lp.x>0?-1:1)*.5; return {type:'veh',region,hits:v.hits,need:v.need,veh:v.type,stopped:false}; }
    // full stop with region-specific motion
    const wasParked=v.state==='parked';
    if(v.lane&&v.lane.list){const i=v.lane.list.indexOf(v); if(i>=0)v.lane.list.splice(i,1);} if(v.turn){const i=turning.indexOf(v); if(i>=0)turning.splice(i,1); v.turn=null;} 
    v.state='stopping'; v.reaction=region; v.vf=wasParked?0:Math.max(v.speed,4); v.yaw0=v.root.rotation.y; v.yv=0; v.vl=0;
    if(region==='rear'){ v.yv=(lp.x>=0?1:-1)*(1.4+v.speed*.06)*(v.T.L>7?.5:1); v.vl=(lp.x>=0?-1:1)*1.2; }
    if(region==='side'){ const sdl=shotDir.clone().transformDirection(inv.copy(v.root.matrixWorld).invert()); v.vl=-(Math.sign(sdl.x)||1)*-1*(4.5+v.speed*.15)*(v.T.L>7?.6:1); v.yv=(lp.z>0?1:-1)*.25; }
    if(region==='front'){ v.pv=1.2; }
    if(wasParked){ v.vf=0; if(region==='side') v.vl*=.4; }
    // strands to the ground
    const T=v.T; for(let k=0;k<3+Math.min(3,v.need);k++){ const z=(region==='front'?hl*.8:region==='rear'?-hl*.8:(Math.random()-.5)*T.L*.7); const x=(Math.random()<.5?-1:1)*T.W*.45;
      web.strand(scene,new THREE.Vector3(x,T.H*.7,z).applyMatrix4(v.root.matrixWorld),new THREE.Vector3(x*2.2+(Math.random()-.5),0.02,z+(Math.random()-.5)*2).applyMatrix4(v.root.matrixWorld).setY(.02),.025); }
    onFlee(v);
    return {type:'veh',region,hits:v.hits,need:v.need,veh:v.type,stopped:true};
  }
  function addVehWeb(v,h,extra){ const lp=h.local||new THREE.Vector3(0,v.T.H*.6,0); const T=v.T;
    // outward normal of the box face that was hit
    const ex=[Math.abs(Math.abs(lp.x)-T.W/2),Math.abs(lp.y-T.H),Math.abs(Math.abs(lp.z)-T.L/2)]; const mi=ex.indexOf(Math.min(...ex));
    const nrm=new THREE.Vector3(mi===0?Math.sign(lp.x):0,mi===1?1:0,mi===2?Math.sign(lp.z):0);
    const sz=(.55+v.hits*.18)*(T.L>7?1.6:1);
    web.splat(v.body,lp.clone(),nrm,sz);
    if(v.hits>=2||extra) web.cocoon(v.body,new THREE.Vector3(lp.x*.6,T.H*.55,lp.z*.85),new THREE.Vector3(T.W*.5,T.H*.32,Math.min(T.L*.3,1.2+v.hits*.5)));
  }
  function update(dt,focus){ simT+=dt; streamUpdate(focus); updateSignals(); updateVehicles(dt); updateTurning(dt); syncVehicles(); updatePeds(dt); updateCrowd(dt); }
  return {peds,vehicles,turning,update,pick,hit,laneDefs,addVehicle,TYPES,crowd,stats:()=>({peds:peds.filter(p=>p.state!=='reserve').length,crowd:crowd.length,pedPool:peds.filter(p=>p.state==='reserve').length,vehicles:vehicles.length})};
}
function lerpAng(a,b,t){let d=b-a;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return a+d*t;}
