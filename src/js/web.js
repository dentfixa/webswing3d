// Web visuals: swing rope (verlet, sags when slack), shots, splats, cocoons, strands.
import * as THREE from 'three';
function webTex(kind){
  const c=document.createElement('canvas'); c.width=c.height=256; const g=c.getContext('2d');
  g.strokeStyle='#fff'; g.lineCap='round';
  if(kind==='radial'){
    const S=11; g.lineWidth=5;
    for(let i=0;i<S;i++){const a=i/S*Math.PI*2+(i%2)*.08; g.beginPath(); g.moveTo(128,128); g.lineTo(128+Math.cos(a)*124,128+Math.sin(a)*124); g.stroke();}
    g.lineWidth=3.5;
    for(let r=22;r<124;r+=17+r*.08){ g.beginPath(); for(let i=0;i<=S;i++){const a=i/S*Math.PI*2; const rr=r*(0.92+0.08*Math.sin(i*3.1+r)); const x=128+Math.cos(a)*rr, y=128+Math.sin(a)*rr; i?g.lineTo(x,y):g.moveTo(x,y);} g.stroke(); }
    g.fillStyle='#fff'; g.beginPath(); g.arc(128,128,14,0,7); g.fill();
  } else {
    g.lineWidth=3;
    for(let k=-256;k<512;k+=34){ g.beginPath(); g.moveTo(k,0); g.lineTo(k+256,256); g.stroke(); g.beginPath(); g.moveTo(k,256); g.lineTo(k+256,0); g.stroke(); }
    g.lineWidth=2.5; for(let k=0;k<256;k+=37){ g.beginPath(); g.moveTo(0,k); g.bezierCurveTo(80,k+12,170,k-12,256,k); g.stroke(); }
  }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4; return t;
}
export function makeWebFX(scene,R,P){
  const radial=webTex('radial'), net=webTex('net'); net.wrapS=net.wrapT=THREE.RepeatWrapping; net.repeat.set(4,3);
  const splatMat=new THREE.MeshStandardMaterial({color:0xe8ecf0,alphaMap:radial,alphaTest:.45,transparent:false,side:THREE.DoubleSide,roughness:.45,metalness:0,emissive:0x202428}); R.setupMat(splatMat);
  const netMat=new THREE.MeshStandardMaterial({color:0xe8ecf0,alphaMap:net,alphaTest:.45,side:THREE.DoubleSide,roughness:.5,emissive:0x1a1d20}); R.setupMat(netMat);
  const strandMat=new THREE.MeshStandardMaterial({color:0xdfe5ea,roughness:.4,emissive:0x2a2e33}); R.setupMat(strandMat);
  const splatGeo=new THREE.CircleGeometry(1,20); const cocoonGeo=new THREE.SphereGeometry(1,20,14); const strandGeo=new THREE.CylinderGeometry(1,1,1,4,1,true).translate(0,.5,0);
  const ropeMat=new THREE.MeshBasicMaterial({color:new THREE.Color(3.2,3.3,3.5),side:THREE.DoubleSide,fog:true});
  // ---- rope (ribbon) ----
  const N=24; const rp=[],rpo=[]; for(let i=0;i<N;i++){rp.push(new THREE.Vector3());rpo.push(new THREE.Vector3());}
  const rg=new THREE.BufferGeometry(); const rpos=new Float32Array(N*2*3); rg.setAttribute('position',new THREE.BufferAttribute(rpos,3));
  const ridx=[]; for(let i=0;i<N-1;i++){const a=i*2;ridx.push(a,a+1,a+2,a+1,a+3,a+2);} rg.setIndex(ridx);
  const rope=new THREE.Mesh(rg,ropeMat); rope.frustumCulled=false; rope.visible=false; scene.add(rope);
  const rope2=rope.clone(); rope2.geometry=rg.clone(); scene.add(rope2); // second rope (shot strand)
  const tmp=new THREE.Vector3(), side=new THREE.Vector3(), v=new THREE.Vector3();
  const ropeState={on:false,len:30,anchor:new THREE.Vector3(),hand:new THREE.Vector3(),fade:0,shoot:0,stretch:0,vib:0,vibPh:0,lastStretch:0,relV:new THREE.Vector3()};
  const dp=[]; for(let i=0;i<N;i++) dp.push(new THREE.Vector3()); const nrm1=new THREE.Vector3(), nrm2=new THREE.Vector3();
  function ropeAttach(hand,anchor,len){ ropeState.on=true; ropeState.len=len; ropeState.anchor.copy(anchor); ropeState.shoot=0;
    for(let i=0;i<N;i++){rp[i].lerpVectors(hand,hand,0);rpo[i].copy(rp[i]);} }
  function ropeRelease(){ ropeState.on=false; ropeState.fade=0.32; ropeState.recoil=ropeState.stretch; }
  function ribbon(geo,pts,cam,width,thin=1){ const a=geo.attributes.position.array;
    for(let i=0;i<pts.length;i++){ const p=pts[i]; const q=pts[Math.min(i+1,pts.length-1)], o=pts[Math.max(i-1,0)];
      tmp.subVectors(q,o).normalize(); v.subVectors(cam,p).normalize(); side.crossVectors(tmp,v).normalize().multiplyScalar(width*thin*(0.7+0.6*Math.min(1,p.distanceTo(cam)/40)));
      a[i*6]=p.x-side.x;a[i*6+1]=p.y-side.y;a[i*6+2]=p.z-side.z;a[i*6+3]=p.x+side.x;a[i*6+4]=p.y+side.y;a[i*6+5]=p.z+side.z;}
    geo.attributes.position.needsUpdate=true; }
  function ropeUpdate(dt,hand,cam){
    if(!ropeState.on && ropeState.fade<=0){rope.visible=false;return;}
    rope.visible=true;
    if(!ropeState.on){ ropeState.fade-=dt; // released: rope retracts toward anchor and falls
      const k=1-ropeState.fade/.32; ropeState.vibPh+=dt*40;
      for(let i=0;i<N;i++){ const u=i/(N-1); rp[i].lerp(ropeState.anchor,Math.min(1,dt*(10+ropeState.recoil*60)*(1.2-u*.4))); dp[i].copy(rp[i]); dp[i].y+=Math.sin(u*Math.PI*3-ropeState.vibPh)*(1-u)*(1-k)*.5; }
      ribbon(rg,dp,cam,.018); if(ropeState.fade<=0)rope.visible=false; return; }
    // shooting phase: tip travels to anchor
    ropeState.shoot=Math.min(1,ropeState.shoot+dt*7);
    const tip=tmp.clone().lerpVectors(hand,ropeState.anchor,ropeState.shoot);
    const seg=Math.max(ropeState.len,hand.distanceTo(tip))/(N-1)*ropeState.shoot;
    const g=-9.8*dt*dt;
    for(let i=1;i<N-1;i++){const p=rp[i],o=rpo[i]; const vx=(p.x-o.x)*.96,vy=(p.y-o.y)*.96,vz=(p.z-o.z)*.96; o.copy(p); p.x+=vx; p.y+=vy+g; p.z+=vz;}
    rp[0].copy(hand); rp[N-1].copy(tip);
    for(let it=0;it<10;it++){ for(let i=0;i<N-1;i++){const a=rp[i],b=rp[i+1]; v.subVectors(b,a); const d=v.length()||1e-6; const diff=(d-seg)/d;
        if(diff<0 && it>0) continue; // ropes resist stretching only
        const wa=i===0?0:.5, wb=i+1===N-1?0:.5; const s=wa+wb; if(!s)continue; a.addScaledVector(v,diff*wa/s); b.addScaledVector(v,-diff*wb/s);} rp[0].copy(hand); rp[N-1].copy(tip);}
    // stretched rubber: thins (volume ~conserved) and rings with transverse standing waves excited by load changes
    const L=hand.distanceTo(ropeState.anchor); const st=Math.max(0,L/ropeState.len-1)*ropeState.shoot; ropeState.stretch=st;
    const dst=Math.abs(st-ropeState.lastStretch)/Math.max(dt,1e-4); ropeState.lastStretch=st;
    ropeState.vib=Math.min(.9,ropeState.vib*Math.exp(-2.6*dt)+dst*dt*2.2+(ropeState.shoot<1?dt*1.5:0));
    ropeState.vibPh+=dt*(14+st*60);
    tmp.subVectors(ropeState.anchor,hand).normalize(); nrm1.crossVectors(tmp,v.set(0,1,0)); if(nrm1.lengthSq()<1e-4)nrm1.set(1,0,0); nrm1.normalize(); nrm2.crossVectors(tmp,nrm1);
    const amp=ropeState.vib*Math.min(1,L/25)*.35*(st>0?1:.3);
    for(let i=0;i<N;i++){ const u=i/(N-1); const w=Math.sin(Math.PI*u)*Math.sin(ropeState.vibPh)+.45*Math.sin(2*Math.PI*u)*Math.sin(ropeState.vibPh*1.93+1.1)+.2*Math.sin(3*Math.PI*u)*Math.sin(ropeState.vibPh*2.71);
      dp[i].copy(rp[i]).addScaledVector(nrm1,w*amp).addScaledVector(nrm2,w*amp*.45); }
    ribbon(rg,dp,cam,.017,1/Math.sqrt(1+st*4));
  }
  // ---- shots ----
  const shots=[];
  const shotGeo=new THREE.CylinderGeometry(.05,.05,1,5).rotateX(Math.PI/2);
  function shoot(from,to,onHit){ const m=new THREE.Mesh(shotGeo,ropeMat); m.frustumCulled=false; scene.add(m);
    const tr=new THREE.Mesh(strandGeo,ropeMat); tr.frustumCulled=false; scene.add(tr);
    shots.push({m,tr,from:from.clone(),to:to.clone(),t:0,dur:Math.max(.06,from.distanceTo(to)/110),onHit,life:.35}); }
  const up=new THREE.Vector3(0,1,0), q=new THREE.Quaternion();
  function orientStrand(mesh,a,b,r){ v.subVectors(b,a); const L=v.length(); mesh.position.copy(a); q.setFromUnitVectors(up,v.normalize()); mesh.quaternion.copy(q); mesh.scale.set(r,L,r); }
  function shotsUpdate(dt,handNow){
    for(let i=shots.length-1;i>=0;i--){const s=shots[i]; s.t+=dt;
      const k=Math.min(1,s.t/s.dur); const p=tmp.lerpVectors(s.from,s.to,k);
      s.m.position.copy(p); s.m.lookAt(s.to); s.m.scale.set(1,1,1.2);
      orientStrand(s.tr,s.from,p,.012);
      if(k>=1&&s.onHit){s.onHit();s.onHit=null;s.m.visible=false;}
      if(k>=1){s.life-=dt; s.tr.scale.x=s.tr.scale.z=.012*Math.max(0,s.life/.35); if(s.life<=0){scene.remove(s.m,s.tr);shots.splice(i,1);} }
    }
  }
  // ---- splats / cocoons / strands ----
  const wallSplats=[];
  function splat(parent,pos,normal,size){ const m=new THREE.Mesh(splatGeo,splatMat); m.castShadow=false; m.receiveShadow=true;
    m.position.copy(pos).addScaledVector(normal,.03); m.lookAt(tmp.copy(m.position).add(normal)); m.rotateZ(Math.random()*6); m.scale.setScalar(.001);
    m.userData.target=size; m.userData.grow=0; parent.add(m); growing.push(m);
    if(parent===scene){wallSplats.push(m); if(wallSplats.length>P.maxWallSplats){const o=wallSplats.shift();scene.remove(o);}}
    return m; }
  function cocoon(parent,pos,scale){ const m=new THREE.Mesh(cocoonGeo,netMat); m.position.copy(pos); m.userData.target=1; m.userData.sc=scale.clone(); m.scale.setScalar(.001); m.userData.grow=0; parent.add(m); growing.push(m); m.castShadow=true; return m; }
  function strand(parent,a,b,r=.02){ const m=new THREE.Mesh(strandGeo,strandMat); orientStrand(m,a,b,r); parent.add(m); m.castShadow=true; return m; }
  const growing=[];
  function growUpdate(dt){ for(let i=growing.length-1;i>=0;i--){const m=growing[i]; m.userData.grow=Math.min(1,m.userData.grow+dt*6); const e=1-Math.pow(1-m.userData.grow,3);
      if(m.userData.sc) m.scale.copy(m.userData.sc).multiplyScalar(e); else m.scale.setScalar(m.userData.target*e); if(m.userData.grow>=1)growing.splice(i,1);} }
  return {ropeState,ropeAttach,ropeRelease,ropeUpdate,shoot,shotsUpdate,splat,cocoon,strand,growUpdate,update(dt,hand,cam){ropeUpdate(dt,hand,cam);shotsUpdate(dt,hand);growUpdate(dt);}};
}
