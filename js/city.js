// Procedural Manhattan-like city: street grid, buildings with procedural facades (no textures),
// sidewalks, road markings, rooftop water towers, trees, street lights, traffic signals.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, clamp, addPatch, GLSL_COMMON } from './util.js';

export function makeGrid(P){
  const G={AV_SP:170,ST_SP:78,AVR:20,STR:11,SW_A:5,SW_S:4.5,NA:P.NA,NS:P.NS};
  G.ax0=-(G.NA-1)/2*G.AV_SP; G.sz0=-(G.NS-1)/2*G.ST_SP;
  G.avX=i=>G.ax0+i*G.AV_SP; G.stZ=j=>G.sz0+j*G.ST_SP;
  G.xmin=G.avX(0)-G.AVR/2; G.xmax=G.avX(G.NA-1)+G.AVR/2; G.zmin=G.stZ(0)-G.STR/2; G.zmax=G.stZ(G.NS-1)+G.STR/2;
  // traffic core (NPC region)
  G.coreA=P.coreA; G.coreS=P.coreS;
  return G;
}

const TYPE={BRICK:0,PREWAR:1,DECO:2,GLASS:3,MODERN:4,PLAIN:5};
const hex=h=>new THREE.Color(h);
const BRICKS=['#8a3b2a','#7a2f24','#9c4a33','#6b3426','#a5683f','#b89a7a','#5d4a3e','#8c5a44','#c9b79c','#7d8c7a','#a43c36','#6a6f86','#d0c2a8','#9d7b5b'];
const STONE=['#c8b89a','#b9a587','#d6c9ae','#a89a86','#c2a27d','#bfae98','#9e8c7a','#d9cfbd','#b48e6c'];
const DECO=['#d9c3a0','#e2cfab','#c49a6c','#d0a47a','#b88a62','#e6d8bd','#c98b5c'];
const GLASS_T=['#3f7fae','#2a6f86','#4f9ab0','#5d86a8','#3c6a5e','#6a8f9a','#2f7a6a','#8a7a5a','#2d5f9a','#5aa0b8','#7a9fb0','#4a8c7c'];
const MODERN=['#e6e1d6','#c9ccce','#8e9396','#efe9dc','#b5a58d','#c86f4a','#5c6b73'];
const TRIM=['#f2ede2','#e8dcc2','#1f3a2b','#141414','#7a2a22','#d8d2c4','#2b3a55'];
const SIGN=['#e63946','#f4a261','#2a9d8f','#e9c46a','#3a86ff','#ff006e','#8338ec','#06d6a0','#ffbe0b','#fb5607','#118ab2','#ef476f'];
const APT=['#b5654a','#c47a55','#d8c3a0','#c9b18f','#a0522d','#d2b48c','#e3d5bd','#9c6b4e','#bfa58a','#cfc6b8','#b8806a','#8f5b45','#c2a184'];
const AWN=['#b3202a','#1f6b3a','#1d3b78','#d0661a','#6b1f5e','#127a7a','#c9a21d','#2b2b2b','#8a1c1c'];

export function buildCity(scene,G,P,R){
  const rand=rng(1234567);
  const boxes=[];          // colliders: [x0,y0,z0,x1,y1,z1]
  const B={pos:[],nrm:[],col:[],aF:[],aG:[],aE:[],idx:[]};
  const M={pos:[],nrm:[],col:[],idx:[]};       // generic vertex-coloured standard (awnings, cornices metal, hvac)
  const waterTowers=[], hvacs=[];
  function face(T,c,f,g,p0,p1,p2,p3,n,e){const b=T.pos.length/3;for(const p of [p0,p1,p2,p3]){T.pos.push(p[0],p[1],p[2]);T.nrm.push(n[0],n[1],n[2]);T.col.push(c.r,c.g,c.b);if(T.aF){T.aF.push(f[0],f[1],f[2],f[3]);T.aG.push(g[0],g[1],g[2],g[3]);T.aE.push(e[0],e[1],e[2]);}}T.idx.push(b,b+1,b+2,b,b+2,b+3);}
  function box(T,x0,y0,z0,x1,y1,z1,c,f,g,collide=true,bottom=false){
    face(T,c,f,g,[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1],[-x1,-x0,y1]);
    face(T,c,f,g,[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],[0,0,-1],[x0,x1,y1]);
    face(T,c,f,g,[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[1,0,0],[z0,z1,y1]);
    face(T,c,f,g,[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[-1,0,0],[-z1,-z0,y1]);
    face(T,c,f,g,[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],[0,1,0],[0,0,y1]);
    if(bottom)face(T,c,f,g,[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[0,-1,0],[0,0,y0]);
    if(collide)boxes.push([x0,y0,z0,x1,y1,z1]);
  }
  const Z4=[0,0,0,0];
  function mbox(x0,y0,z0,x1,y1,z1,c,collide=false,bottom=true){box(M,x0,y0,z0,x1,y1,z1,c,null,null,collide,bottom);}
  const cx0=G.avX(0), cz0=G.stZ(0);
  const centreA=(G.NA-1)/2, centreS=(G.NS-1)/2;
  const parks=new Set(P.parks||[]);
  // t46: the old map is the downtown core; the big park and the apartment districts are around it
  const OLD=P.old||{i0:0,i1:G.NA-1,j0:0,j1:G.NS-1}, BP=P.bigPark||null; const randA=rng(7654321);
  const inOld=(i,j)=>i>=OLD.i0&&i<OLD.i1&&j>=OLD.j0&&j<OLD.j1, inBP=(i,j)=>!!BP&&i>=BP.i0&&i<BP.i1&&j>=BP.j0&&j<BP.j1;
  const aptStats={blocks:0,buildings:0};
  const PR=BP?{x0:G.avX(BP.i0)+G.AVR/2+G.SW_A,x1:G.avX(BP.i1)-G.AVR/2-G.SW_A,z0:G.stZ(BP.j0)+G.STR/2+G.SW_S,z1:G.stZ(BP.j1)-G.STR/2-G.SW_S}:null;
  // NYC-style residential blocks: brick/pre-war walk-up rows, courtyard mid-rise rings, modern towers with balcony bands on a plaza
  function apartments(b,r){ const {lx0,lx1,lz0,lz1}=b; const st=r(); const pc=()=>APT[Math.floor(r()*APT.length)]; aptStats.blocks++;
    const B2=(tp,x0,z0,x1,z1,H,face,c)=>{ building(tp,x0,z0,x1,z1,H,r,face,b,c); aptStats.buildings++; };
    if(st<.38){ for(const side of [-1,1]){ let x=lx0; const d=14+r()*6; const z0=side<0?lz0:lz1-d, z1=side<0?lz0+d:lz1;
        while(x<lx1-4){ let w=12+r()*14; if(x+w>lx1-6) w=lx1-x; const tp=r()<.55?TYPE.BRICK:TYPE.PREWAR; const fl=tp===TYPE.BRICK?5+Math.floor(r()*3):7+Math.floor(r()*6);
          B2(tp,x+.15,z0+.1,x+w-.15,z1-.1,4.5+fl*(tp===TYPE.BRICK?3.2:3.4),side,pc()); x+=w; } } }
    else if(st<.75){ const fl=8+Math.floor(r()*7), H=4.5+fl*3.3, d=16; const tp=r()<.5?TYPE.PREWAR:TYPE.BRICK; const c=pc(); const segs=3, L=(lx1-lx0)/segs;
      for(const side of [-1,1]){ const z0=side<0?lz0:lz1-d, z1=side<0?lz0+d:lz1; for(let k=0;k<segs;k++) B2(tp,lx0+k*L+.15,z0+.1,lx0+(k+1)*L-.15,z1-.1,H+(r()<.3?3.3*(1+Math.floor(r()*3)):0),side,c); }
      for(const xs of [[lx0,lx0+d],[lx1-d,lx1]]) B2(tp,xs[0]+.1,lz0+d+.1,xs[1]-.1,lz1-d-.1,H,0,c); }
    else { const n=2+Math.floor(r()*2), L=(lx1-lx0)/n; const bc=hex('#d9d4cc');
      for(let k=0;k<n;k++){ const w=Math.min(26,L-10), d=Math.min(22,lz1-lz0-12); const cx=lx0+L*(k+.5)+(r()-.5)*4, cz=(lz0+lz1)/2+(r()-.5)*Math.max(0,lz1-lz0-d-8);
        const fl=16+Math.floor(r()*16), fh=3.1, H=4.5+fl*fh, x0=cx-w/2, x1=cx+w/2, z0=cz-d/2, z1=cz+d/2; B2(TYPE.MODERN,x0,z0,x1,z1,H,0,pc());
        const bx0=x0+w*.18, bx1=x1-w*.18; for(let y=4.5+fh;y<H-2;y+=fh*2){ mbox(bx0,y-.15,z0-1.3,bx1,y+.25,z0,bc,false,false); mbox(bx0,y-.15,z1,bx1,y+.25,z1+1.3,bc,false,false); } } } }
  const blocks=[]; let detailOn=true;
  const WIN={0:{lx:.29,hx:.71,ly:.2,hy:.8,gfh:4.5},1:{lx:.3,hx:.7,ly:.18,hy:.82,gfh:4.5},2:{lx:.2,hx:.8,ly:.14,hy:.9,gfh:6}};
  const frames={0:[],1:[],2:[]}, fins=[], props=[];
  let nFrames=0;
  for(let i=0;i<G.NA-1;i++)for(let j=0;j<G.NS-1;j++){
    const bx0=G.avX(i)+G.AVR/2, bx1=G.avX(i+1)-G.AVR/2, bz0=G.stZ(j)+G.STR/2, bz1=G.stZ(j+1)-G.STR/2;
    const lx0=bx0+G.SW_A, lx1=bx1-G.SW_A, lz0=bz0+G.SW_S, lz1=bz1-G.SW_S;
    const key=i+','+j; const big=inBP(i,j); const park=parks.has(key)||big; const apt=!park&&!inOld(i,j);
    blocks.push({i,j,bx0,bx1,bz0,bz1,lx0,lx1,lz0,lz1,park,big,apt});
    if(park) continue;
    if(apt){ detailOn=false; apartments(blocks[blocks.length-1],randA); continue; } // t46: residential districts around the old downtown
    detailOn = i>=G.coreA[0] && i<G.coreA[1] && j>=G.coreS[0] && j<G.coreS[1];
    // density from distance to midtown centre (+ a downtown cluster)
    const mx=(lx0+lx1)/2, mz=(lz0+lz1)/2;
    const d1=Math.hypot(mx-P.mid[0],mz-P.mid[1]), d2=Math.hypot(mx-P.down[0],mz-P.down[1]);
    const dens=Math.max(Math.exp(-(d1*d1)/(2*330*330)),0.8*Math.exp(-(d2*d2)/(2*230*230)));
    let x=lx0;
    while(x<lx1-4){
      let r=rand();
      const tower=r<0.08+0.55*dens;
      let w= tower? 24+rand()*34 : 6.5+rand()*9;
      if(x+w>lx1-5) w=lx1-x;
      if(tower && w>14){
        const kind=rand(); let type= kind<0.42?TYPE.GLASS: kind<0.8?TYPE.DECO: TYPE.MODERN;
        const hmax=60+dens*260;
        let H=(0.35+0.65*Math.pow(rand(),0.8))*hmax; H=Math.max(H,40);
        building(type,x+0.3,lz0,x+w-0.3,lz1,H,rand,0,blocks[blocks.length-1]);
      } else {
        // two rows: north & south facing
        const midz=(lz0+lz1)/2 + (rand()-0.5)*6;
        for(const [z0,z1] of [[lz0,midz],[midz,lz1]]){
          const kind=rand();
          let type= kind<0.6?TYPE.BRICK : kind<0.92?TYPE.PREWAR: TYPE.MODERN;
          let fl = type===TYPE.BRICK? 4+Math.floor(rand()*4) : 8+Math.floor(rand()*(6+dens*16));
          if(type===TYPE.MODERN) fl=6+Math.floor(rand()*(8+dens*18));
          const fh= type===TYPE.BRICK?3.2: type===TYPE.PREWAR?3.4:3.6;
          building(type,x+0.15,z0+0.1,x+w-0.15,z1-0.1,4.5+fl*fh,rand,z0===lz0?-1:1,blocks[blocks.length-1]);
        }
      }
      x+=w;
    }
  }
  function facesFor(x0,z0,x1,z1,which){ const F=[
    {n:[0,1],u0:-x1,u1:-x0,pt:u=>[-u,z1],key:'s'},{n:[0,-1],u0:x0,u1:x1,pt:u=>[u,z0],key:'n'},
    {n:[1,0],u0:z0,u1:z1,pt:u=>[x1,u],key:'e'},{n:[-1,0],u0:-z1,u1:-z0,pt:u=>[x0,-u],key:'w'}]; return F.filter(f=>which.includes(f.key)); }
  function addFrames(type,x0,z0,x1,z1,base,top,fh,bw,which,tint){
    const W=WIN[type]; if(!W||!detailOn) return;
    for(const f of facesFor(x0,z0,x1,z1,which)){
      const yaw=Math.atan2(f.n[0],f.n[1]);
      for(let k=Math.ceil((f.u0+.25)/bw);(k+1)*bw<=f.u1-.25;k++){
        const uc=(k+.5)*bw, [x,z]=f.pt(uc);
        for(let n=0;;n++){ const yb=base+W.gfh+n*fh; if(yb+fh>top-.2) break; if(nFrames>=P.maxFrames) return;
          frames[type].push([x,yb+W.ly*fh,z,yaw,(W.hx-W.lx)*bw,tint]); nFrames++; }
      }
    }
  }
  function ring(x0,z0,x1,z1,y,h,o,c){ mbox(x0-o,y,z0-o,x1+o,y+h,z1+o,c,false); }
  function storefront(x0,z0,x1,z1,face,rand){
    if(!face) return; const z=face<0?z0:z1, s=face<0?-1:1;
    const sc=hex(AWN[Math.floor(rand()*AWN.length)]).multiplyScalar(.9);
    // fascia band + sign board (bright, colourful)
    mbox(x0+.1,3.4,Math.min(z,z+s*.18),x1-.1,4.45,Math.max(z,z+s*.18),hex('#1b1b1d'));
    const sg=hex(SIGN[Math.floor(rand()*SIGN.length)]);
    mbox(x0+.5,3.55,Math.min(z,z+s*.26),x1-.5,4.3,Math.max(z,z+s*.26),sg);
    if(rand()<.7){ const ac=hex(AWN[Math.floor(rand()*AWN.length)]); // sloped-look awning: two steps
      mbox(x0+.4,2.95,Math.min(z,z+s*1.4),x1-.4,3.15,Math.max(z,z+s*1.4),ac);
      mbox(x0+.4,3.15,Math.min(z,z+s*.9),x1-.4,3.35,Math.max(z,z+s*.9),ac);
      mbox(x0+.4,3.35,Math.min(z,z+s*.45),x1-.4,3.5,Math.max(z,z+s*.45),ac.clone().multiplyScalar(.85)); }
    if(rand()<.35){ const bx=rand()<.5?x0+.6:x1-.9; mbox(bx,4.6,Math.min(z,z+s*1.3),bx+.25,6.4,Math.max(z,z+s*1.3),hex(SIGN[Math.floor(rand()*SIGN.length)])); }
    // pilasters between shop bays
    for(let x=x0;x<=x1+.01;x+=Math.max(3,(x1-x0)/Math.max(1,Math.round((x1-x0)/4)))) mbox(Math.min(x,x1-.35),.15,Math.min(z,z+s*.12),Math.min(x,x1-.35)+.35,3.4,Math.max(z,z+s*.12),hex('#2a2827'));
  }
  function building(type,x0,z0,x1,z1,H,rand,face,blk,colO){
    const seed=Math.floor(rand()*997);
    let col, tint=hex(GLASS_T[Math.floor(rand()*GLASS_T.length)]), fh, bw;
    if(type===TYPE.BRICK){col=hex(BRICKS[Math.floor(rand()*BRICKS.length)]);fh=3.2;bw=2.4+rand()*0.6;}
    else if(type===TYPE.PREWAR){col=hex(rand()<0.6?STONE[Math.floor(rand()*STONE.length)]:BRICKS[Math.floor(rand()*BRICKS.length)]);fh=3.4;bw=2.0+rand()*0.6;}
    else if(type===TYPE.DECO){col=hex(DECO[Math.floor(rand()*DECO.length)]);fh=3.6;bw=1.7+rand()*0.5;}
    else if(type===TYPE.GLASS){col=hex('#9aa3a8');fh=4.0;bw=1.5;}
    else {col=hex(MODERN[Math.floor(rand()*MODERN.length)]);fh=3.7;bw=1.5+rand()*1.5;}
    if(colO) col=hex(colO);
    const base=0.15; const g=[tint.r,tint.g,tint.b,base];
    const F=(t)=>[t,fh,bw,seed];
    const y0=base;
    const trim=hex(TRIM[Math.floor(rand()*TRIM.length)]);
    const lighter=col.clone().lerp(hex('#efe6d2'),.45), darker=col.clone().multiplyScalar(.7);
    const which= face? (face<0?'n':'s')+(x0<blk.lx0+1?'w':'')+(x1>blk.lx1-1?'e':'') : 'nsew';
    if(type===TYPE.DECO){
      const t1=H*(0.45+rand()*0.15), t2=H*(0.72+rand()*0.1);
      const s1=Math.min(x1-x0,z1-z0)*0.12, s2=Math.min(x1-x0,z1-z0)*0.24;
      box(B,x0,y0,z0,x1,t1,z1,col,F(type),g); box(B,x0+s1,t1,z0+s1,x1-s1,t2,z1-s1,col,F(type),g); box(B,x0+s2,t2,z0+s2,x1-s2,H,z1-s2,col,F(type),g);
      // base podium in darker stone, setback parapets, vertical piers at corners
      ring(x0,z0,x1,z1,y0,6,.25,darker); ring(x0,z0,x1,z1,6,.6,.45,lighter);
      for(const [a,b2,c2,d2,t] of [[x0,z0,x1,z1,t1],[x0+s1,z0+s1,x1-s1,z1-s1,t2],[x0+s2,z0+s2,x1-s2,z1-s2,H]]){ ring(a,b2,c2,d2,t-1.2,1.2,.3,lighter); ring(a,b2,c2,d2,t-2.2,.35,.15,darker); }
      const s3=Math.min(x1-x0,z1-z0)*0.34; const ch=H*0.06;
      box(B,x0+s3,H,z0+s3,x1-s3,H+ch,z1-s3,col,F(TYPE.PLAIN),g);
      // crown ribs
      for(let k=0;k<5;k++){ const f=(k+1)/6; const cx=x0+s3+(x1-x0-2*s3)*f; mbox(cx-.3,H,z0+s3-.3,cx+.3,H+ch*1.05,z0+s3,lighter); mbox(cx-.3,H,z1-s3,cx+.3,H+ch*1.05,z1-s3+.3,lighter);} 
      if(rand()<0.6){ const cx=(x0+x1)/2,cz=(z0+z1)/2,sw=Math.min(x1-x0,z1-z0)*0.07; const gc=hex(rand()<0.5?'#d2a85a':'#b8b6ae');
        mbox(cx-sw*1.6,H+ch,cz-sw*1.6,cx+sw*1.6,H+ch+H*.04,cz+sw*1.6,gc); mbox(cx-sw,H+ch,cz-sw,cx+sw,H+ch+H*0.12,cz+sw,gc); mbox(cx-sw*.4,H+ch,cz-sw*.4,cx+sw*.4,H+ch+H*0.2,cz+sw*.4,gc); }
      addFrames(2,x0,z0,x1,z1,base,t1,fh,bw,which,trim);
    } else if(type===TYPE.GLASS){
      let tx0=x0,tz0=z0,tx1=x1,tz1=z1,tb=y0;
      if(rand()<0.5 && H>90){ const ph=12+rand()*10; box(B,x0,y0,z0,x1,ph,z1,col,F(TYPE.MODERN),g); ring(x0,z0,x1,z1,ph,.8,.2,hex('#6d7378'));
        const s=Math.min(x1-x0,z1-z0)*0.15; tx0+=s;tz0+=s;tx1-=s;tz1-=s;tb=ph; }
      box(B,tx0,tb,tz0,tx1,H,tz1,col,F(type),g);
      if(rand()<0.5){const s=Math.min(tx1-tx0,tz1-tz0)*0.25;box(B,tx0+s,H,tz0+s,tx1-s,H+H*0.06,tz1-s,col,F(type),g);} 
      else { mbox(tx0+1.5,H,tz0+1.5,tx1-1.5,H+3.5,tz1-1.5,hex('#3b3f44'),true); ring(tx0,tz0,tx1,tz1,H,1.1,.05,hex('#8c949a')); }
      // vertical aluminium fins every 3 m (real relief + shadow lines)
      if(detailOn && rand()<.65) for(const f of facesFor(tx0,tz0,tx1,tz1,'nsew')){ const yaw=Math.atan2(f.n[0],f.n[1]); const st=rand()<.5?3:4.5;
        for(let u=Math.ceil(f.u0/st)*st;u<=f.u1;u+=st){ const [x,z]=f.pt(u); fins.push([x,tb,z,yaw,H-tb]); } }
      ring(tx0,tz0,tx1,tz1,tb,.15,.02,hex('#2a2d30'));
    } else {
      box(B,x0,y0,z0,x1,H,z1,col,F(type),g);
      if(type===TYPE.MODERN){ // horizontal spandrel ledges every floor
        if(detailOn) for(let y=y0+5+fh*.28;y<Math.min(H-1,90);y+=fh) ring(x0,z0,x1,z1,y-.14,.14,.16,col.clone().multiplyScalar(.92));
        ring(x0,z0,x1,z1,H,1.0,.05,col.clone().multiplyScalar(.8));
        if(rand()<.6) mbox(x0+(x1-x0)*.3,H,z0+(z1-z0)*.3,x0+(x1-x0)*.6,H+4,z0+(z1-z0)*.6,hex('#7a7c7e'),true);
      } else {
        // classic cornice: frieze band + projecting cornice + crown moulding
        const cc= type===TYPE.BRICK? (rand()<0.5?hex('#2e2b29'):hex('#d8cdb6')) : lighter;
        ring(x0,z0,x1,z1,H-1.1,.9,.08,cc.clone().multiplyScalar(.9)); ring(x0,z0,x1,z1,H-.2,.35,.55,cc); ring(x0,z0,x1,z1,H+.15,.45,.25,cc.clone().multiplyScalar(1.05));
        // belt course above the shops, and every few floors on pre-war buildings
        ring(x0,z0,x1,z1,4.4,.35,.18,type===TYPE.BRICK?hex('#c9bfa8'):lighter);
        if(type===TYPE.PREWAR){ for(let y=4.5+fh*3;y<H-4;y+=fh*(3+Math.floor(rand()*2)*2)) ring(x0,z0,x1,z1,y-.25,.25,.12,lighter);
          // corner quoins
          for(const [qx,qz] of [[x0,z0],[x1,z0],[x0,z1],[x1,z1]]) mbox(qx-.18,4.8,qz-.18,qx+.18,H-1.2,qz+.18,lighter); }
        if(face) storefront(x0,z0,x1,z1,face,rand);
        addFrames(type,x0,z0,x1,z1,base,H-1.0,fh,bw,which,type===TYPE.BRICK?trim:lighter);
        // fire escapes on brick walk-ups (platforms, rails, ladders)
        if(type===TYPE.BRICK && face && detailOn && rand()<0.6){
          const z=face<0?z0:z1, s=face<0?-1:1; const fx0=x0+(x1-x0)*0.22, fx1=x1-(x1-x0)*0.22; const blk2=hex('#121212');
          const zz=(a,b)=>[Math.min(z+s*a,z+s*b),Math.max(z+s*a,z+s*b)];
          for(let y=4.5+3.2;y<H-1.5;y+=3.2){ const [za,zb]=zz(0,1.15); mbox(fx0,y-.06,za,fx1,y,zb,blk2);
            const [ra,rb]=zz(1.1,1.15); mbox(fx0,y+.95,ra,fx1,y+1.0,rb,blk2);
            for(let x=fx0;x<=fx1+.01;x+=(fx1-fx0)/3) mbox(x-.02,y,ra,x+.02,y+1,rb,blk2);
            const [la,lb]=zz(.55,.62); mbox(fx0+.3,y-3.2,la,fx0+.36,y,lb,blk2); mbox(fx0+.75,y-3.2,la,fx0+.81,y,lb,blk2);
            for(let k=0;k<5;k++) mbox(fx0+.3,y-3.2+k*.64,la,fx0+.81,y-3.2+k*.64+.04,lb,blk2); }
        }
      }
      const area=(x1-x0)*(z1-z0);
      if((type===TYPE.PREWAR||type===TYPE.BRICK&&H>16) && (!(blk&&blk.apt)||rand()<.3) && rand()<0.55 && area>60){
        waterTowers.push([x0+1.8+rand()*Math.max(0.1,x1-x0-3.6), H+0.6, z0+1.8+rand()*Math.max(0.1,z1-z0-3.6), rand()]);
      }
      // rooftop clutter: stair bulkhead, HVAC, vents
      if(area>50){ const bx=x0+(x1-x0)*(.15+rand()*.4), bz=z0+(z1-z0)*(.15+rand()*.4); mbox(bx,H,bz,bx+2.6,H+2.8,bz+3.2,col.clone().multiplyScalar(.75),true); }
      for(let k=0;k<1+Math.floor(rand()*3);k++){const hx=x0+(x1-x0)*(0.1+rand()*0.7),hz=z0+(z1-z0)*(0.1+rand()*0.7);mbox(hx,H,hz,hx+1.2+rand()*2,H+1+rand()*1.2,hz+1+rand()*1.6,hex(rand()<.5?'#a3a5a7':'#7d8083'));}
      if(rand()<.5){const hx=x0+(x1-x0)*rand(),hz=z0+(z1-z0)*rand(); mbox(hx,H,hz,hx+.35,H+1.6,hz+.35,hex('#5a5c5e'));}
    }
  }
  // ---------- t46 big park: lawn, paths, pond, plaza + fountain, benches, lamps, tall mature trees (web-swingable colliders) ----------
  const parkTrees=[]; const parkStats={trees:0,benches:0,lamps:0};
  if(PR){ const {x0,x1,z0,z1}=PR, Y=.32, pr=rng(31337), pathC=hex('#bdb5a4'), paths=[], W=4, ins=14;
    const addPath=(a,b,c,d)=>{ paths.push([a,b,c,d]); mbox(a,Y,b,c,Y+.05,d,pathC,false,false); };
    addPath(x0+ins,z0+ins,x1-ins,z0+ins+W); addPath(x0+ins,z1-ins-W,x1-ins,z1-ins); addPath(x0+ins,z0+ins,x0+ins+W,z1-ins); addPath(x1-ins-W,z0+ins,x1-ins,z1-ins);
    const cxm=(x0+x1)/2, czm=(z0+z1)/2; addPath(cxm-W/2,z0,cxm+W/2,z1);
    for(let k=1;k<4;k++){ const z=z0+(z1-z0)*k/4; addPath(x0,z-W/2,x1,z+W/2); }
    const pw=Math.min(150,(x1-x0)*.28), pd=Math.min(90,(z1-z0)*.2), pcx=x0+(x1-x0)*.73, pcz=z0+(z1-z0)*.375;
    const pond=[pcx-pw/2,pcz-pd/2,pcx+pw/2,pcz+pd/2]; const rim=hex('#8d887c');
    mbox(pond[0],Y-.05,pond[1],pond[2],Y+.02,pond[3],hex('#2c5565'),false,false);
    mbox(pond[0]-1,Y,pond[1]-1,pond[2]+1,Y+.35,pond[1],rim,false,false); mbox(pond[0]-1,Y,pond[3],pond[2]+1,Y+.35,pond[3]+1,rim,false,false);
    mbox(pond[0]-1,Y,pond[1],pond[0],Y+.35,pond[3],rim,false,false); mbox(pond[2],Y,pond[1],pond[2]+1,Y+.35,pond[3],rim,false,false);
    const pl=[cxm-20,czm-20,cxm+20,czm+20]; mbox(pl[0],Y,pl[1],pl[2],Y+.06,pl[3],hex('#c9c1ae'),false,false);
    mbox(cxm-5,Y,czm-5,cxm+5,Y+.7,czm+5,rim,false,false); mbox(cxm-4.4,Y+.7,czm-4.4,cxm+4.4,Y+.75,czm+4.4,hex('#3a6f84'),false,false);
    mbox(cxm-1.2,Y,czm-1.2,cxm+1.2,Y+2.2,czm+1.2,rim,false,false); mbox(cxm-.25,Y+2.2,czm-.25,cxm+.25,Y+3.6,czm+.25,hex('#e8f2f6'),false,false);
    const meadow=[x0+(x1-x0)*.12,z0+(z1-z0)*.56,x0+(x1-x0)*.42,z0+(z1-z0)*.86]; // open lawn (Sheep Meadow)
    const wood=hex('#6b4a2f'), iron=hex('#25272a'), glow=hex('#f6e7bf');
    for(const p of paths){ const alongX=(p[2]-p[0])>(p[3]-p[1]); const L0=alongX?p[0]:p[1], L1=alongX?p[2]:p[3];
      for(let u=L0+12,k=0;u<L1-12;u+=26,k++){ const inPl=(x,z)=>x>pl[0]-2&&x<pl[2]+2&&z>pl[1]-2&&z<pl[3]+2; 
        if(alongX){ const z=p[3]+1.6; if(!inPl(u,z)){ mbox(u-1,Y,z,u+1,Y+.45,z+.5,wood,false,false); mbox(u-1,Y+.45,z+.42,u+1,Y+.95,z+.5,wood,false,false); parkStats.benches++; }
          if(k%2===0){ const zl=p[1]-.8; mbox(u-.08,Y,zl-.08,u+.08,Y+4.2,zl+.08,iron,false,false); mbox(u-.25,Y+4.2,zl-.25,u+.25,Y+4.6,zl+.25,glow,false,false); parkStats.lamps++; } }
        else { const x=p[2]+1.6; if(!inPl(x,u)){ mbox(x,Y,u-1,x+.5,Y+.45,u+1,wood,false,false); mbox(x+.42,Y+.45,u-1,x+.5,Y+.95,u+1,wood,false,false); parkStats.benches++; }
          if(k%2===0){ const xl=p[0]-.8; mbox(xl-.08,Y,u-.08,xl+.08,Y+4.2,u+.08,iron,false,false); mbox(xl-.25,Y+4.2,u-.25,xl+.25,Y+4.6,u+.25,glow,false,false); parkStats.lamps++; } } } }
    const inR=(x,z,r,m)=>x>r[0]-m&&x<r[2]+m&&z>r[1]-m&&z<r[3]+m;
    const blocked=(x,z)=>paths.some(p=>inR(x,z,p,5))||inR(x,z,pond,6)||inR(x,z,pl,8)||inR(x,z,meadow,0);
    const sp=P.lite?24:18, maxT=P.lite?240:1100, cell=new Map(), ck=(x,z)=>Math.floor(x/sp)*7919+Math.floor(z/sp);
    for(let t=0;t<60000&&parkTrees.length<maxT;t++){ const x=x0+7+pr()*(x1-x0-14), z=z0+7+pr()*(z1-z0-14); if(blocked(x,z)) continue;
      let ok=true; for(let a=-1;a<=1&&ok;a++)for(let c=-1;c<=1&&ok;c++){ const L=cell.get(Math.floor(x/sp+a)*7919+Math.floor(z/sp+c)); if(L) for(const q of L) if((q[0]-x)**2+(q[2]-z)**2<sp*sp){ ok=false; break; } }
      if(!ok) continue; const sc=2.8+pr()*1.0, r=pr(); const tr=[x,Y,z,r,sc]; parkTrees.push(tr); const k=ck(x,z); let L=cell.get(k); if(!L) cell.set(k,L=[]); L.push(tr);
      // colliders: trunk + canopy core (webs stick in the branches; the hero can land on / bump into them)
      boxes.push([x-.17*sc,Y,z-.17*sc,x+.17*sc,Y+3.9*sc,z+.17*sc]); boxes.push([x-1.5*sc,Y+3.7*sc,z-1.5*sc,x+1.5*sc,Y+6.2*sc,z+1.5*sc]); }
    parkStats.trees=parkTrees.length; parkStats.rect=[+x0.toFixed(0),+z0.toFixed(0),+x1.toFixed(0),+z1.toFixed(0)]; }
  // ---------- building mesh with procedural facade shader ----------
  // t46: buildings + props are split into 400 m chunks so the camera and each shadow cascade only draw what they can see (5x map)
  function chunked(T,attrs,mat,name){ const CH=400, cells=new Map(), nF=T.pos.length/12;
    for(let f=0;f<nF;f++){ const o=f*12; const k=Math.floor((T.pos[o]+T.pos[o+6])/2/CH)*4099+Math.floor((T.pos[o+2]+T.pos[o+8])/2/CH); let L=cells.get(k); if(!L) cells.set(k,L=[]); L.push(f); }
    const out=[]; for(const L of cells.values()){ const g=new THREE.BufferGeometry();
      for(const [nm,sz,an] of attrs){ const src=T[nm], a=new Float32Array(L.length*4*sz); let w=0; for(const f of L){ const o=f*4*sz; for(let q=0;q<4*sz;q++) a[w++]=src[o+q]; } g.setAttribute(an,new THREE.BufferAttribute(a,sz)); }
      const n=L.length, idx=new Uint32Array(n*6); for(let i=0;i<n;i++){ const b=i*4, j=i*6; idx[j]=b; idx[j+1]=b+1; idx[j+2]=b+2; idx[j+3]=b; idx[j+4]=b+2; idx[j+5]=b+3; }
      g.setIndex(new THREE.BufferAttribute(idx,1)); g.computeBoundingSphere(); g.computeBoundingBox();
      const m=new THREE.Mesh(g,mat); m.castShadow=true; m.receiveShadow=true; m.name=name; scene.add(m); out.push(m); }
    return out; }
  const facadeMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.8,metalness:0,envMapIntensity:1});
  R.setupMat(facadeMat);
  addPatch(facadeMat,s=>patchFacade(s,R,P),'facade'+(P.hq?1:0));
  const bChunks=chunked(B,[['pos',3,'position'],['nrm',3,'normal'],['col',3,'color'],['aF',4,'aF'],['aG',4,'aG'],['aE',3,'aE']],facadeMat,'buildings'); const bm=bChunks[0];

  const miscMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.7,metalness:0.1}); R.setupMat(miscMat);
  const mChunks=chunked(M,[['pos',3,'position'],['nrm',3,'normal'],['col',3,'color']],miscMat,'props'); const mm=mChunks[0];

  // ---------- instanced window surrounds (sills, lintels, jambs) & curtain-wall fins ----------
  const frameMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.62,metalness:0}); R.setupMat(frameMat);
  const _m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_p=new THREE.Vector3(),_s=new THREE.Vector3(),_c=new THREE.Color(),Yax=new THREE.Vector3(0,1,0);
  for(const t of [0,1,2]){ const L=frames[t]; if(!L.length) continue; const W=WIN[t]; const fhT=t===0?3.2:t===1?3.4:3.6; const h=(W.hy-W.ly)*fhT;
    const parts= t===2? [new THREE.BoxGeometry(1.08,.1,.16).translate(0,-.05,.08)] :
      [new THREE.BoxGeometry(1.16,.09,.16).translate(0,-.045,.08), new THREE.BoxGeometry(1.2,.24,.12).translate(0,h+.12,.06), new THREE.BoxGeometry(.07,h,.06).translate(-.535,h/2,.03), new THREE.BoxGeometry(.07,h,.06).translate(.535,h/2,.03),
       new THREE.BoxGeometry(1.0,.05,.04).translate(0,h*.5,.02)];
    const geo=mergeGeometries(parts.map(g=>(g.index?g.toNonIndexed():g)));
    const im=new THREE.InstancedMesh(geo,frameMat,L.length);
    L.forEach((f,k)=>{ _q.setFromAxisAngle(Yax,f[3]); _m.compose(_p.set(f[0],f[1],f[2]),_q,_s.set(f[4],1,1)); im.setMatrixAt(k,_m); im.setColorAt(k,f[5]); });
    im.castShadow=true; im.receiveShadow=true; scene.add(im); }
  if(fins.length){ const fg=new THREE.BoxGeometry(.12,1,.55).translate(0,.5,.275); const fm=new THREE.MeshStandardMaterial({color:0xb8c0c6,roughness:.3,metalness:.85}); R.setupMat(fm);
    const im=new THREE.InstancedMesh(fg,fm,fins.length); fins.forEach((f,k)=>{ _q.setFromAxisAngle(Yax,f[3]); _m.compose(_p.set(f[0],f[1],f[2]),_q,_s.set(1,f[4],1)); im.setMatrixAt(k,_m); });
    im.castShadow=true; im.receiveShadow=true; scene.add(im); }
  // ---------- ground: roads (shader markings) ----------
  const W=(G.xmax-G.xmin)+2000, D=(G.zmax-G.zmin)+2000;
  const roadGeo=new THREE.PlaneGeometry(W,D).rotateX(-Math.PI/2);
  const roadMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.9,metalness:0}); R.setupMat(roadMat);
  addPatch(roadMat,s=>patchRoad(s,G,R),'road');
  const road=new THREE.Mesh(roadGeo,roadMat); road.receiveShadow=true; scene.add(road);
  // sidewalks: one slab per block (top 0.15) + park lawns
  const S={pos:[],nrm:[],col:[],idx:[]}; const PK={pos:[],nrm:[],col:[],idx:[]};
  const grey=hex('#8f8d88');
  for(const b of blocks){ box(S,b.bx0,0,b.bz0,b.bx1,0.15,b.bz1,grey,null,null,false);
    if(b.park&&!b.big){ box(PK,b.lx0,0.15,b.lz0,b.lx1,0.32,b.lz1,hex('#3f6b2a'),null,null,false); } }
  if(PR) box(PK,PR.x0,0.15,PR.z0,PR.x1,0.32,PR.z1,hex('#3f6b2a'),null,null,false); // t46 big park lawn (covers its inner streets)
  const sg=new THREE.BufferGeometry(); sg.setAttribute('position',new THREE.Float32BufferAttribute(S.pos,3)); sg.setAttribute('normal',new THREE.Float32BufferAttribute(S.nrm,3)); sg.setIndex(S.idx);
  const swMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.85}); R.setupMat(swMat); addPatch(swMat,s=>patchSidewalk(s,G),'sidewalk');
  const sw=new THREE.Mesh(sg,swMat); sw.receiveShadow=true; scene.add(sw);
  if(PK.pos.length){const pg=new THREE.BufferGeometry(); pg.setAttribute('position',new THREE.Float32BufferAttribute(PK.pos,3)); pg.setAttribute('normal',new THREE.Float32BufferAttribute(PK.nrm,3)); pg.setIndex(PK.idx);
    const pm=new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.95}); R.setupMat(pm); addPatch(pm,s=>patchGrass(s),'grass');
    const pk=new THREE.Mesh(pg,pm); pk.receiveShadow=true; scene.add(pk);}

  // ---------- water towers ----------
  if(waterTowers.length){
    const parts=[];
    const tank=new THREE.CylinderGeometry(1.7,1.7,3.2,18,1,false).translate(0,2.9+1.6,0); colorize(tank,hex('#6d4c35'));
    const roof=new THREE.ConeGeometry(1.85,1.4,18).translate(0,2.9+3.2+0.7,0); colorize(roof,hex('#3d3a36'));
    const plat=new THREE.CylinderGeometry(2.0,2.0,0.18,18).translate(0,2.85,0); colorize(plat,hex('#2a2826'));
    parts.push(tank,roof,plat);
    for(const [lx,lz] of [[1.2,1.2],[-1.2,1.2],[1.2,-1.2],[-1.2,-1.2]]){const l=new THREE.BoxGeometry(0.18,2.9,0.18).translate(lx,1.45,lz);colorize(l,hex('#1e1d1c'));parts.push(l);}
    const wg=mergeGeometries(parts.map(g=>(g.index?g.toNonIndexed():g)));
    const wm=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.85}); R.setupMat(wm); addPatch(wm,s=>patchStaves(s),'staves');
    const im=new THREE.InstancedMesh(wg,wm,waterTowers.length); const m=new THREE.Matrix4(),q=new THREE.Quaternion();
    waterTowers.forEach((w,k)=>{const sc=0.8+w[3]*0.5;q.setFromAxisAngle(new THREE.Vector3(0,1,0),w[3]*6);m.compose(new THREE.Vector3(w[0],w[1],w[2]),q,new THREE.Vector3(sc,sc,sc));im.setMatrixAt(k,m);
      boxes.push([w[0]-2*sc,w[1],w[2]-2*sc,w[0]+2*sc,w[1]+7*sc,w[2]+2*sc]);});
    im.castShadow=true; im.receiveShadow=true; scene.add(im);
  }
  // ---------- street trees, lamps, signals ----------
  const trees=[], lamps=[], signals=[];
  const r2=rng(99);
  for(const b of blocks){ if(b.big) continue;
    // trees along the street sides (not avenues), and lamps along everything
    for(const z of [b.bz0+1.3,b.bz1-1.3]) for(let x=b.bx0+9;x<b.bx1-9;x+=10.5){ if(r2()<(b.park?0.9:0.45)) trees.push([x+(r2()-0.5)*2,0.15,z,r2()]); }
    if(b.park){ for(let k=0;k<60;k++){trees.push([b.lx0+3+r2()*(b.lx1-b.lx0-6),0.32,b.lz0+3+r2()*(b.lz1-b.lz0-6),r2()]);} }
    for(const z of [b.bz0+0.6,b.bz1-0.6]) for(let x=b.bx0+14;x<b.bx1-10;x+=30) lamps.push([x,z,z<(b.bz0+b.bz1)/2?-1:1,0]);
    for(const x of [b.bx0+0.6,b.bx1-0.6]) for(let z=b.bz0+14;z<b.bz1-10;z+=28) lamps.push([x,z,x<(b.bx0+b.bx1)/2?-1:1,1]);
  }
  for(let i=0;i<G.NA;i++)for(let j=0;j<G.NS;j++){ const x=G.avX(i), z=G.stZ(j);
    if(BP&&i>BP.i0&&i<BP.i1&&j>BP.j0&&j<BP.j1){ for(let k=0;k<4;k++) signals.push([1e5,1e5,k]); continue; }
    signals.push([x-G.AVR/2-0.8,z-G.STR/2-0.8,0],[x+G.AVR/2+0.8,z+G.STR/2+0.8,2],[x+G.AVR/2+0.8,z-G.STR/2-0.8,1],[x-G.AVR/2-0.8,z+G.STR/2+0.8,3]); }
  { const cx=(G.avX(G.coreA[0])+G.avX(G.coreA[1]))/2, cz=(G.stZ(G.coreS[0])+G.stZ(G.coreS[1]))/2; const dd=(x,z)=>(x-cx)*(x-cx)+(z-cz)*(z-cz);
    trees.sort((a,b)=>dd(a[0],a[2])-dd(b[0],b[2])); lamps.sort((a,b)=>dd(a[0],a[1])-dd(b[0],b[1])); } // caps keep what's near the core
  const nTrees=Math.min(trees.length,P.maxTrees);
  if(nTrees){
    const trunk=new THREE.CylinderGeometry(0.12,0.2,3.2,7).translate(0,1.6,0);
    const lr=rng(5); const cards=[]; const blobs=[];
    for(let k=0;k<5;k++){const sb=new THREE.IcosahedronGeometry(1.0+lr()*.5,1);sb.translate((lr()-0.5)*1.8,4.4+lr()*1.4,(lr()-0.5)*1.8);blobs.push(sb);}
    for(let k=0;k<46;k++){ const pl=new THREE.PlaneGeometry(1.5,1.5); const e=new THREE.Euler(lr()*6,lr()*6,lr()*6); pl.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e));
      const th=lr()*6.28, ph=Math.acos(1-2*lr()*0.9), r=1.4+lr()*1.1; pl.translate(Math.sin(ph)*Math.cos(th)*r*1.15,4.9+Math.cos(ph)*r*.85,Math.sin(ph)*Math.sin(th)*r*1.15); cards.push(pl); }
    const cg=mergeGeometries(cards.map(g=>(g.index?g.toNonIndexed():g))); const bgeo=mergeGeometries(blobs.map(g=>(g.index?g.toNonIndexed():g)));
    for(const gg of [cg,bgeo]){ const pa=gg.attributes.position, na=gg.attributes.normal; const c=new THREE.Vector3(0,4.9,0), v=new THREE.Vector3();
      for(let k=0;k<pa.count;k++){v.fromBufferAttribute(pa,k).sub(c).normalize();na.setXYZ(k,v.x,v.y*.8+.2,v.z);} }
    const lc=document.createElement('canvas'); lc.width=lc.height=256; const lg=lc.getContext('2d'); const lr2=rng(77);
    for(let k=0;k<70;k++){ const x=30+lr2()*196, y=30+lr2()*196, a=lr2()*6.28, L=22+lr2()*20; lg.save(); lg.translate(x,y); lg.rotate(a);
      const sh=Math.floor(150+lr2()*90); lg.fillStyle=`rgb(${sh*.75|0},${sh},${sh*.55|0})`; lg.beginPath(); lg.ellipse(0,0,L*.5,L*.24,0,0,7); lg.fill();
      lg.strokeStyle='rgba(60,80,30,.6)'; lg.lineWidth=1.2; lg.beginPath(); lg.moveTo(-L*.5,0); lg.lineTo(L*.5,0); lg.stroke(); lg.restore(); }
    const ltex=new THREE.CanvasTexture(lc); ltex.colorSpace=THREE.SRGBColorSpace;
    const tm=new THREE.MeshStandardMaterial({color:hex('#3b2e24'),roughness:0.9}); R.setupMat(tm);
    const lm=new THREE.MeshStandardMaterial({color:0xffffff,map:ltex,alphaTest:.5,side:THREE.DoubleSide,roughness:0.7}); R.setupMat(lm); addPatch(lm,s=>patchLeaves(s),'leaves');
    const bm2=new THREE.MeshStandardMaterial({color:0x8a9a70,roughness:.9}); R.setupMat(bm2);
    const ti=new THREE.InstancedMesh(trunk,tm,nTrees), li=new THREE.InstancedMesh(cg,lm,nTrees), bi=new THREE.InstancedMesh(bgeo,bm2,nTrees);
    const m=new THREE.Matrix4(),q=new THREE.Quaternion(),col=new THREE.Color();
    const pal=['#6f9a3c','#7fa63a','#8fb24a','#5f9450','#a0b040','#55803a','#b0b84a'];
    for(let k=0;k<nTrees;k++){const t=trees[k];const sc=t[4]||0.75+t[3]*0.6;q.setFromAxisAngle(new THREE.Vector3(0,1,0),t[3]*20);m.compose(new THREE.Vector3(t[0],t[1],t[2]),q,new THREE.Vector3(sc,sc,sc));ti.setMatrixAt(k,m);li.setMatrixAt(k,m);bi.setMatrixAt(k,m);col.set(pal[Math.floor(t[3]*pal.length)%pal.length]);li.setColorAt(k,col);col.multiplyScalar(.45);bi.setColorAt(k,col);}
    ti.castShadow=li.castShadow=bi.castShadow=true; ti.receiveShadow=li.receiveShadow=bi.receiveShadow=true; scene.add(ti,li,bi);
    // t46 park trees: their own mature-tree geometry (~24 m: 13 m trunk, broad canopy of leaf clusters + normal-size leaf cards)
    if(parkTrees.length){ const pr2=rng(4711); const ptr=new THREE.CylinderGeometry(.42,.78,13.5,9).translate(0,6.75,0); const pb=[], pc=[];
      for(let k=0;k<9;k++){ const a=k/8*6.283+pr2(), rr=k===8?0:4.2+pr2()*1.6; const g=new THREE.IcosahedronGeometry(k===8?3.6:3.0+pr2()*1.5,1); g.translate(Math.cos(a)*rr,k===8?20.5:15.5+pr2()*3.5,Math.sin(a)*rr); pb.push(g); }
      for(let k=0;k<220;k++){ const pl=new THREE.PlaneGeometry(1.7,1.7); pl.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pr2()*6,pr2()*6,pr2()*6)));
        const th=pr2()*6.28, ph=Math.acos(1-2*pr2()*.92), r=.75+pr2()*.3; pl.translate(Math.sin(ph)*Math.cos(th)*r*8,17.2+Math.cos(ph)*r*5.2,Math.sin(ph)*Math.sin(th)*r*8); pc.push(pl); }
      const pcg=mergeGeometries(pc.map(g=>g.index?g.toNonIndexed():g)), pbg=mergeGeometries(pb.map(g=>g.index?g.toNonIndexed():g));
      for(const gg of [pcg,pbg]){ const pa=gg.attributes.position, na=gg.attributes.normal, c=new THREE.Vector3(0,17,0), v=new THREE.Vector3(); for(let k=0;k<pa.count;k++){ v.fromBufferAttribute(pa,k).sub(c).normalize(); na.setXYZ(k,v.x,v.y*.8+.2,v.z); } }
      const n=parkTrees.length, t2=new THREE.InstancedMesh(ptr,tm,n), l2=new THREE.InstancedMesh(pcg,lm,n), b2=new THREE.InstancedMesh(pbg,bm2,n);
      for(let k=0;k<n;k++){ const t=parkTrees[k], s2=t[4]/3.3; q.setFromAxisAngle(new THREE.Vector3(0,1,0),t[3]*20); m.compose(new THREE.Vector3(t[0],t[1],t[2]),q,new THREE.Vector3(s2,s2,s2)); t2.setMatrixAt(k,m); l2.setMatrixAt(k,m); b2.setMatrixAt(k,m); col.set(pal[Math.floor(t[3]*pal.length)%pal.length]); l2.setColorAt(k,col); b2.setColorAt(k,col.clone().multiplyScalar(.45)); }
      for(const im of [t2,l2,b2]){ im.castShadow=im.receiveShadow=true; im.computeBoundingSphere&&im.computeBoundingSphere(); } scene.add(t2,l2,b2); }
  }
  const nL=Math.min(lamps.length,P.maxLamps);
  if(nL){
    const parts=[new THREE.CylinderGeometry(0.08,0.12,7.5,6).translate(0,3.75,0),new THREE.BoxGeometry(0.1,0.1,2.2).translate(0,7.4,1.0),new THREE.BoxGeometry(0.35,0.18,0.6).translate(0,7.3,2.0)];
    const lg=mergeGeometries(parts.map(g=>(g.index?g.toNonIndexed():g)));
    const lmM=new THREE.MeshStandardMaterial({color:hex('#2b2f2c'),roughness:0.5,metalness:0.6}); R.setupMat(lmM);
    const li=new THREE.InstancedMesh(lg,lmM,nL); const m=new THREE.Matrix4(),q=new THREE.Quaternion();
    for(let k=0;k<nL;k++){const l=lamps[k]; const ang=l[3]? (l[2]<0?-Math.PI/2:Math.PI/2) : (l[2]<0?Math.PI:0); q.setFromAxisAngle(new THREE.Vector3(0,1,0),ang); m.compose(new THREE.Vector3(l[0],0.15,l[1]),q,new THREE.Vector3(1,1,1)); li.setMatrixAt(k,m);}
    li.castShadow=true; scene.add(li);
  }
  // street props: hydrants, litter bins, newspaper boxes, mailboxes, bollards (instanced)
  { const pr=rng(31); const H=[],T=[],N=[],Mb=[];
    for(const b of blocks){ if(b.park) continue; const det=b.i>=G.coreA[0]-1&&b.i<=G.coreA[1]&&b.j>=G.coreS[0]-1&&b.j<=G.coreS[1]; if(!det&&P.lite) continue;
      for(const [cx,cz,sx,sz] of [[b.bx0,b.bz0,1,1],[b.bx1,b.bz0,-1,1],[b.bx0,b.bz1,1,-1],[b.bx1,b.bz1,-1,-1]]){
        if(pr()<.55) H.push([cx+sx*(2.2+pr()*2),cz+sz*.75,pr()]);
        if(pr()<.8) T.push([cx+sx*.8,cz+sz*(2.5+pr()),pr()]);
        if(pr()<.5){ const n=1+Math.floor(pr()*3); for(let k=0;k<n;k++) N.push([cx+sx*(5+k*.62),cz+sz*1.0,Math.floor(pr()*6)]); }
        if(pr()<.25) Mb.push([cx+sx*1.0,cz+sz*5.0,0]); } }
    const mk=(parts)=>mergeGeometries(parts.map(([g,c])=>{g=(g.index?g.toNonIndexed():g);colorize(g,hex(c));return g;}));
    const hyd=mk([[new THREE.CylinderGeometry(.13,.15,.55,10).translate(0,.28,0),'#b8231c'],[new THREE.SphereGeometry(.14,10,6,0,6.3,0,1.6).translate(0,.56,0),'#c22a20'],[new THREE.CylinderGeometry(.05,.05,.36,6).rotateZ(1.5708).translate(0,.4,0),'#c9a21d'],[new THREE.CylinderGeometry(.2,.2,.06,10).translate(0,.03,0),'#7d1a14']]);
    const bin=mk([[new THREE.CylinderGeometry(.3,.25,.85,12,1,true).translate(0,.43,0),'#2f5a3a'],[new THREE.TorusGeometry(.3,.025,4,14).rotateX(1.5708).translate(0,.86,0),'#1e3a26'],[new THREE.CylinderGeometry(.26,.26,.6,10).translate(0,.35,0),'#262a24']]);
    const nbx=new THREE.BoxGeometry(.5,1.05,.45).translate(0,.53,0);
    const mbx=mk([[new THREE.BoxGeometry(.5,.8,.45).translate(0,.75,0),'#1f4fa0'],[new THREE.CylinderGeometry(.25,.25,.5,10,1,false,0,3.1416).rotateZ(1.5708).rotateY(1.5708).translate(0,1.15,0),'#1f4fa0'],[new THREE.BoxGeometry(.06,.35,.06).translate(.18,.17,.16),'#14306a'],[new THREE.BoxGeometry(.06,.35,.06).translate(-.18,.17,-.16),'#14306a']]);
    const vm=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.25}); R.setupMat(vm);
    const nm=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.45,metalness:.2}); R.setupMat(nm);
    const NC=['#d62828','#f77f00','#1d4e89','#2a9d8f','#e9c46a','#6a4c93'];
    const put=(geo,mat,L,f)=>{ if(!L.length) return; const im=new THREE.InstancedMesh(geo,mat,L.length); const m=new THREE.Matrix4(),q=new THREE.Quaternion(),Y=new THREE.Vector3(0,1,0);
      L.forEach((t,k)=>{q.setFromAxisAngle(Y,(t[2]||0)*6);m.compose(new THREE.Vector3(t[0],.15,t[1]),q,new THREE.Vector3(1,1,1));im.setMatrixAt(k,m); if(f) im.setColorAt(k,f(t));}); im.castShadow=true; im.receiveShadow=true; scene.add(im); };
    put(hyd,vm,H); put(bin,vm,T); put(nbx,nm,N.map(t=>[t[0],t[1],0,t[2]]),t=>hex(NC[t[3]])); put(mbx,vm,Mb);
  }
  // traffic signals: poles + heads (instanced), lights updated per frame
  const sigPole=mergeGeometries([new THREE.CylinderGeometry(0.1,0.13,5.5,6).translate(0,2.75,0),new THREE.BoxGeometry(0.42,1.15,0.38).translate(0,4.6,0)].map(g=>(g.index?g.toNonIndexed():g)));
  const spM=new THREE.MeshStandardMaterial({color:hex('#c9a21d'),roughness:0.5,metalness:0.3}); R.setupMat(spM);
  const sp=new THREE.InstancedMesh(sigPole,spM,signals.length); const m=new THREE.Matrix4();
  signals.forEach((s,k)=>{m.makeTranslation(s[0],0.15,s[1]);sp.setMatrixAt(k,m);}); sp.castShadow=true; scene.add(sp);
  const lampGeo=new THREE.SphereGeometry(0.13,8,6);
  const sigLights=new THREE.InstancedMesh(lampGeo,new THREE.MeshBasicMaterial({color:0xffffff}),signals.length*2);
  // each pole has two faces: one toward avenue traffic, one toward street traffic
  signals.forEach((s,k)=>{m.makeTranslation(s[0]+(s[2]%2?0.22:-0.22),4.6+0.15,s[1]);sigLights.setMatrixAt(k*2,m);m.makeTranslation(s[0],4.6+0.15,s[1]+(s[2]<2?-0.21:0.21));sigLights.setMatrixAt(k*2+1,m);});
  for(let k=0;k<signals.length*2;k++)sigLights.setColorAt(k,new THREE.Color(0,1,0));
  scene.add(sigLights);

  // ---------- vertical traversal props: skybridges, tower cranes, elevated rail, rooftop billboards, flagpoles ----------
  // all are colliders, so webs stick to them and the hero can stand on them (anchors 30-150 m up over the streets)
  const VP={pos:[],nrm:[],col:[],idx:[]}; const vstats={bridges:0,cranes:0,billboards:0,flags:0,el:0};
  { const vr=rng(4711); const vb=(x0,y0,z0,x1,y1,z1,c,col=false)=>box(VP,Math.min(x0,x1),Math.min(y0,y1),Math.min(z0,z1),Math.max(x0,x1),Math.max(y0,y1),Math.max(z0,z1),c,null,null,col,true);
    const X0=G.avX(G.coreA[0])-20, X1=G.avX(G.coreA[1])+20, Z0=G.stZ(G.coreS[0])-20, Z1=G.stZ(G.coreS[1])+20;
    const inCore=b=>b[0]>X0&&b[3]<X1&&b[2]>Z0&&b[5]<Z1;
    const base=boxes.filter(b=>b[1]<1&&inCore(b)&&(b[3]-b[0])>6&&(b[5]-b[2])>6);
    const steel=hex('#c8ccd0'), glassC=hex('#2b4a63'), yellow=hex('#f2b01e'), dark=hex('#2a2c30'), conc=hex('#9a968e');
    // skybridges across streets (z) and avenues (x) between towers
    const maxBr=P.lite?6:14; const used=[];
    for(let j=G.coreS[0];j<=G.coreS[1]&&vstats.bridges<maxBr;j++){ const z=G.stZ(j);
      const N=base.filter(b=>b[4]>50&&Math.abs(b[5]-(z-G.STR/2))<9), S=base.filter(b=>b[4]>50&&Math.abs(b[2]-(z+G.STR/2))<9);
      for(const a of N) for(const c of S){ const ox0=Math.max(a[0],c[0])+1, ox1=Math.min(a[3],c[3])-1; if(ox1-ox0<6||vstats.bridges>=maxBr) continue; const xm=(ox0+ox1)/2; if(used.some(u=>Math.abs(u[0]-xm)<60&&Math.abs(u[1]-z)<40)) continue;
        const y=clamp(Math.min(a[4],c[4])*(.4+vr()*.3),30,115); used.push([xm,z]);
        vb(xm-2.4,y,a[5]-.5,xm+2.4,y+3.8,c[2]+.5,glassC,true); vb(xm-2.6,y-.45,a[5]-.5,xm+2.6,y,c[2]+.5,steel); vb(xm-2.6,y+3.8,a[5]-.5,xm+2.6,y+4.25,c[2]+.5,steel);
        for(let zz=a[5];zz<c[2];zz+=3.2) vb(xm-2.55,y,zz,xm+2.55,y+3.8,zz+.18,steel); vstats.bridges++; } }
    for(let i=G.coreA[0];i<=G.coreA[1]&&vstats.bridges<maxBr+4;i++){ const x=G.avX(i);
      const W=base.filter(b=>b[4]>60&&Math.abs(b[3]-(x-G.AVR/2))<9), E=base.filter(b=>b[4]>60&&Math.abs(b[0]-(x+G.AVR/2))<9);
      for(const a of W) for(const c of E){ const oz0=Math.max(a[2],c[2])+1, oz1=Math.min(a[5],c[5])-1; if(oz1-oz0<6) continue; const zm=(oz0+oz1)/2; if(used.some(u=>Math.abs(u[0]-x)<40&&Math.abs(u[1]-zm)<60)) continue;
        const y=clamp(Math.min(a[4],c[4])*(.45+vr()*.25),35,120); used.push([x,zm]);
        vb(a[3]-.5,y,zm-2.4,c[0]+.5,y+3.8,zm+2.4,glassC,true); vb(a[3]-.5,y-.45,zm-2.6,c[0]+.5,y,zm+2.6,steel); vb(a[3]-.5,y+3.8,zm-2.6,c[0]+.5,y+4.25,zm+2.6,steel);
        for(let xx=a[3];xx<c[0];xx+=3.2) vb(xx,y,zm-2.55,xx+.18,y+3.8,zm+2.55,steel); vstats.bridges++; if(vstats.bridges>=maxBr+4) break; } }
    // tower cranes on low-rise roofs: lattice mast + jib out over the street
    const lows=base.filter(b=>b[4]>14&&b[4]<40&&(b[3]-b[0])>9&&(b[5]-b[2])>9); const nCr=P.lite?3:6; const crs=[];
    for(let k=0;k<lows.length*3&&crs.length<nCr;k++){ const b=lows[Math.floor(vr()*lows.length)]; const cx=(b[0]+b[3])/2, cz=(b[2]+b[5])/2; if(crs.some(c=>Math.hypot(c[0]-cx,c[1]-cz)<140)) continue; crs.push([cx,cz]);
      const y0=b[4], Hm=Math.min(150,y0+85+vr()*45); const m=1.1;
      vb(cx-m,y0,cz-m,cx+m,Hm,cz+m,yellow,true); boxes.pop(); boxes.push([cx-m,y0,cz-m,cx+m,Hm,cz+m]);
      VP.pos.length-=0; // mast drawn as chords + rungs (the solid collider box above is replaced visually below)
      VP.idx.length-=36; VP.pos.length-=72; VP.nrm.length-=72; VP.col.length-=72;
      for(const [sx,sz] of [[-1,-1],[1,-1],[1,1],[-1,1]]) vb(cx+sx*m-.13*sx-.13,y0,cz+sz*m-.13*sz-.13,cx+sx*m-.13*sx+.13,Hm,cz+sz*m-.13*sz+.13,yellow);
      for(let y=y0+1.6;y<Hm;y+=2.2){ vb(cx-m,y,cz-m,cx+m,y+.14,cz-m+.14,yellow); vb(cx-m,y,cz+m-.14,cx+m,y+.14,cz+m,yellow); vb(cx-m,y+1.1,cz-m,cx-m+.14,y+1.24,cz+m,yellow); vb(cx+m-.14,y+1.1,cz-m,cx+m,y+1.24,cz+m,yellow); }
      // jib direction: toward the nearest street edge
      const toS=Math.min(cz-(b[2]),b[5]-cz)<Math.min(cx-b[0],b[3]-cx); const dir=toS?(cz-b[2]<b[5]-cz?-1:1):(cx-b[0]<b[3]-cx?-1:1);
      const L1=50+vr()*12, L2=16; const yj=Hm, hj=2.2;
      if(toS){ vb(cx-.9,yj,cz,cx+.9,yj+hj,cz+dir*L1,yellow,true); vb(cx-1.3,yj-.2,cz,cx+1.3,yj+.0,cz-dir*L2,yellow,true); vb(cx-1.6,yj-3,cz-dir*(L2-1),cx+1.6,yj,cz-dir*(L2-5),conc,true); vb(cx-.6,yj+hj,cz-.6,cx+.6,yj+hj+6,cz+.6,yellow);
        vb(cx-.05,yj-0.0,cz+dir*L1*.7,cx+.05,yj-30,cz+dir*L1*.7+.1,dark); vb(cx-.4,yj-31.2,cz+dir*L1*.7-.4,cx+.4,yj-30,cz+dir*L1*.7+.4,hex('#d02020'),true); }
      else { vb(cx,yj,cz-.9,cx+dir*L1,yj+hj,cz+.9,yellow,true); vb(cx,yj-.2,cz-1.3,cx-dir*L2,yj,cz+1.3,yellow,true); vb(cx-dir*(L2-1),yj-3,cz-1.6,cx-dir*(L2-5),yj,cz+1.6,conc,true); vb(cx-.6,yj+hj,cz-.6,cx+.6,yj+hj+6,cz+.6,yellow);
        vb(cx+dir*L1*.7,yj,cz-.05,cx+dir*L1*.7+.1,yj-30,cz+.05,dark); vb(cx+dir*L1*.7-.4,yj-31.2,cz-.4,cx+dir*L1*.7+.4,yj-30,cz+.4,hex('#d02020'),true); }
      vb(cx-1.6,yj-2.6,cz-1.6,cx+1.6,yj,cz+1.6,hex('#e8e4da'),true); vstats.cranes++; }
    // elevated rail (el train) along one cross street: deck at ~8 m with steel columns on the sidewalks + a parked train
    { const j=Math.floor((G.coreS[0]+G.coreS[1])/2)+1; const z=G.stZ(j); const xa=G.avX(G.coreA[0])-30, xb=G.avX(G.coreA[1])+30; const yd=7.6;
      vb(xa,yd,z-4.2,xb,yd+1.1,z+4.2,hex('#4d5a52'),true); vb(xa,yd+1.1,z-4.2,xb,yd+1.6,z-3.9,hex('#3c463f'),true); vb(xa,yd+1.1,z+3.9,xb,yd+1.6,z+4.2,hex('#3c463f'),true);
      for(const zz of [-1.6,1.6]) for(const o of [-.75,.75]) vb(xa,yd+1.1,z+zz+o-.06,xb,yd+1.28,z+zz+o+.06,hex('#77797c'));
      for(let x=xa+6;x<xb;x+=19){ for(const s of [-1,1]){ const zc=z+s*(G.STR/2+1.0); vb(x-.35,0,zc-.35,x+.35,yd,zc+.35,hex('#3f4a43'),true); } vb(x-.3,yd-1.2,z-G.STR/2-1.2,x+.3,yd,z+G.STR/2+1.2,hex('#3f4a43')); }
      const tx=(xa+xb)/2-40; for(let c=0;c<5;c++){ const x0=tx+c*18.6; vb(x0,yd+1.3,z-1.6-1.5,x0+18,yd+1.3+3.6,z-1.6+1.5,hex('#b9bec4'),true); vb(x0+.6,yd+2.9,z-3.12,x0+17.4,yd+4.0,z-3.08,hex('#1a2430')); vb(x0+.6,yd+2.9,z-.12,x0+17.4,yd+4.0,z-.08,hex('#1a2430')); vb(x0,yd+4.9,z-3.0,x0+18,yd+5.0,z-.2,hex('#8d9298')); }
      vstats.el=1; }
    // rooftop billboards on low/mid roofs (classic NYC frames) facing the avenues
    const BBC=['#e63946','#f4a261','#2a9d8f','#e9c46a','#3a86ff','#ff006e','#8338ec','#fb5607','#06d6a0','#ffbe0b'];
    const nb=P.lite?10:26; let tries=0;
    while(vstats.billboards<nb&&tries++<nb*8){ const b=base[Math.floor(vr()*base.length)]; if(b[4]>45||b[4]<10) continue; const w=Math.min(14,(b[3]-b[0])-1), along=vr()<.5;
      const cx=(b[0]+b[3])/2, cz=(b[2]+b[5])/2, y0=b[4]; const c=hex(BBC[Math.floor(vr()*BBC.length)]);
      if(along){ const zf=vr()<.5?b[2]+1:b[5]-1; vb(cx-w/2,y0+2.6,zf-.2,cx+w/2,y0+7.6,zf+.2,c,true); vb(cx-w/2-.2,y0+2.4,zf-.25,cx+w/2+.2,y0+2.6,zf+.25,dark,true); for(let x=cx-w/2+.5;x<=cx+w/2;x+=w/3) vb(x-.12,y0,zf-.12,x+.12,y0+2.6,zf+.12,dark); vb(cx-w/2,y0+7.6,zf-.3,cx+w/2,y0+7.75,zf+.3,dark,true); }
      else { const d=Math.min(14,(b[5]-b[2])-1); const xf=vr()<.5?b[0]+1:b[3]-1; vb(xf-.2,y0+2.6,cz-d/2,xf+.2,y0+7.6,cz+d/2,c,true); vb(xf-.25,y0+2.4,cz-d/2-.2,xf+.25,y0+2.6,cz+d/2+.2,dark,true); for(let zz=cz-d/2+.5;zz<=cz+d/2;zz+=d/3) vb(xf-.12,y0,zz-.12,xf+.12,y0+2.6,zz+.12,dark); vb(xf-.3,y0+7.6,cz-d/2,xf+.3,y0+7.75,cz+d/2,dark,true); }
      vstats.billboards++; }
    // flagpoles sticking out of facades over the sidewalk (low anchors for street-level swings)
    const FL=['#c8102e','#ffffff','#1d4ed8','#ffcc00','#0f7b3e','#ff7a00']; const nf=P.lite?24:70; tries=0;
    while(vstats.flags<nf&&tries++<nf*6){ const b=base[Math.floor(vr()*base.length)]; if(b[4]<12) continue; const y=Math.min(b[4]-2,7+vr()*10); const side=Math.floor(vr()*4);
      const c=hex(FL[Math.floor(vr()*FL.length)]), c2=hex(FL[Math.floor(vr()*FL.length)]);
      if(side<2){ const z=side?b[5]:b[2], s=side?1:-1, x=b[0]+2+vr()*Math.max(1,(b[3]-b[0])-4); vb(x-.06,y,Math.min(z,z+s*3.2),x+.06,y+.12,Math.max(z,z+s*3.2),steel,true); vb(x-.03,y-1.8,Math.min(z+s*.6,z+s*2.9),x+.03,y,Math.max(z+s*.6,z+s*2.9),c); vb(x-.031,y-1.8,Math.min(z+s*.6,z+s*1.6),x+.031,y-.9,Math.max(z+s*.6,z+s*1.6),c2); }
      else { const x=side===3?b[3]:b[0], s=side===3?1:-1, z=b[2]+2+vr()*Math.max(1,(b[5]-b[2])-4); vb(Math.min(x,x+s*3.2),y,z-.06,Math.max(x,x+s*3.2),y+.12,z+.06,steel,true); vb(Math.min(x+s*.6,x+s*2.9),y-1.8,z-.03,Math.max(x+s*.6,x+s*2.9),y,z+.03,c); vb(Math.min(x+s*.6,x+s*1.6),y-1.8,z-.031,Math.max(x+s*.6,x+s*1.6),y-.9,z+.031,c2); }
      vstats.flags++; }
    if(VP.pos.length){ const vg=new THREE.BufferGeometry(); vg.setAttribute('position',new THREE.Float32BufferAttribute(VP.pos,3)); vg.setAttribute('normal',new THREE.Float32BufferAttribute(VP.nrm,3)); vg.setAttribute('color',new THREE.Float32BufferAttribute(VP.col,3)); vg.setIndex(VP.idx);
      const vm=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:.45,envMapIntensity:1.1}); R.setupMat(vm); const vmesh=new THREE.Mesh(vg,vm); vmesh.castShadow=true; vmesh.receiveShadow=true; scene.add(vmesh); }
  }
  // spatial hash for colliders
  const CELL=40, hash=new Map();
  boxes.forEach((b,k)=>{for(let cx=Math.floor(b[0]/CELL);cx<=Math.floor(b[3]/CELL);cx++)for(let cz=Math.floor(b[2]/CELL);cz<=Math.floor(b[5]/CELL);cz++){const key=cx*10007+cz;let a=hash.get(key);if(!a)hash.set(key,a=[]);a.push(k);}});
  function query(x0,z0,x1,z1,out){out.length=0; if(!(x1-x0<6000&&z1-z0<6000)){ return out; }const seen=query.seen||(query.seen=new Uint32Array(boxes.length));const st=(query.stamp=(query.stamp||0)+1);
    for(let cx=Math.floor(x0/CELL);cx<=Math.floor(x1/CELL);cx++)for(let cz=Math.floor(z0/CELL);cz<=Math.floor(z1/CELL);cz++){const a=hash.get(cx*10007+cz);if(!a)continue;for(const k of a){if(seen[k]!==st){seen[k]=st;out.push(k);}}}return out;}
  const tmpList=[];
  function raycast(o,d,maxD){ // returns {t,point,normal,box}
    const ex=o.x+d.x*maxD, ez=o.z+d.z*maxD;
    query(Math.min(o.x,ex)-1,Math.min(o.z,ez)-1,Math.max(o.x,ex)+1,Math.max(o.z,ez)+1,tmpList);
    let best=maxD, bn=-1, bk=-1;
    for(const k of tmpList){const b=boxes[k];let t0=0,t1=best,ax=-1;
      for(let a=0;a<3;a++){const oa=a===0?o.x:a===1?o.y:o.z, da=a===0?d.x:a===1?d.y:d.z;const lo=b[a],hi=b[a+3];
        if(Math.abs(da)<1e-9){if(oa<lo||oa>hi){t0=1e9;break;}continue;}
        let ta=(lo-oa)/da,tb=(hi-oa)/da;let sgn=-1;if(ta>tb){const t=ta;ta=tb;tb=t;sgn=1;}
        if(ta>t0){t0=ta;ax=a*2+(sgn>0?1:0);}if(tb<t1)t1=tb;if(t0>t1){t0=1e9;break;}}
      if(t0<best&&t0>0&&ax>=0){best=t0;bn=ax;bk=k;}}
    if(bk<0)return null;
    const n=new THREE.Vector3(); const a=bn>>1; const side=(bn&1)?1:-1; // entering through min face => normal -axis
    if(a===0)n.x=side; else if(a===1)n.y=side; else n.z=side;
    return {t:best,point:new THREE.Vector3().copy(o).addScaledVector(d,best),normal:n,box:bk};
  }
  function groundY(x,z){ // sidewalk/park height, road 0
    if(PR&&x>PR.x0&&x<PR.x1&&z>PR.z0&&z<PR.z1) return 0.32;
    const dx=x-G.ax0, dz=z-G.sz0; const ia=Math.round(dx/G.AV_SP), js=Math.round(dz/G.ST_SP);
    const inAv=Math.abs(dx-ia*G.AV_SP)<G.AVR/2 && ia>=0&&ia<G.NA, inSt=Math.abs(dz-js*G.ST_SP)<G.STR/2 && js>=0&&js<G.NS;
    if(inAv||inSt) return 0; if(x<G.xmin||x>G.xmax||z<G.zmin||z>G.zmax) return 0; return 0.15; }
  return {boxes,query,raycast,groundY,blocks,signals,sigLights,facadeMat,roadMat,swMat,meshes:{bm,mm,road,sw,chunks:bChunks.length+mChunks.length},stats:{...vstats,frames:nFrames,fins:fins.length,boxes:boxes.length,verts:B.pos.length/3+M.pos.length/3,waterTowers:waterTowers.length,trees:nTrees,lamps:nL,apt:aptStats,park:parkStats,map:[+(G.xmax-G.xmin).toFixed(0),+(G.zmax-G.zmin).toFixed(0)]},park:PR};
}
function colorize(g,c){const n=g.attributes.position.count;const a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b;}g.setAttribute('color',new THREE.BufferAttribute(a,3));}

// ===================== shader patches =====================
function patchFacade(s,R,P){
  s.uniforms.uNight=R.uniforms.uNight; s.uniforms.uInterior=R.uniforms.uInterior;
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
attribute vec4 aF; attribute vec4 aG; attribute vec3 aE; varying vec4 vF; varying vec4 vG; varying vec3 vE; varying vec3 vWPos; varying vec3 vWN;`)
  .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
vF=aF; vG=aG; vE=aE; vWPos=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normalize(mat3(modelMatrix)*objectNormal);`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
${GLSL_COMMON}
uniform float uNight; uniform float uInterior;
varying vec4 vF; varying vec4 vG; varying vec3 vE; varying vec3 vWPos; varying vec3 vWN;
float fRough,fMetal,fH; vec3 fEmis;
vec3 interior(vec2 f,vec2 cellSz,vec3 rdL,float rs,float depth){
  // interior mapping: ray from glass plane into a room box [0,cell.x]x[0,cell.y]x[0,depth]
  vec3 p=vec3(f*cellSz,0.);
  vec3 tt=vec3((rdL.x>0.?cellSz.x-p.x:-p.x)/rdL.x,(rdL.y>0.?cellSz.y-p.y:-p.y)/rdL.y,depth/max(rdL.z,1e-3));
  float t=min(min(tt.x,tt.y),tt.z); vec3 h=p+rdL*t;
  vec3 wallC=mix(vec3(.55,.5,.42),vec3(.35,.42,.5),h11(rs*7.1))*.8;
  vec3 c;
  if(t==tt.z){ c=wallC*.9; float sh=step(.55,h11(rs*3.3)); c=mix(c,vec3(.12,.1,.09),sh*bandAA(h.x/cellSz.x,.15,.6,.02)*bandAA(h.y/cellSz.y,.0,.45,.02)); }
  else if(t==tt.y){ c= rdL.y>0.? vec3(.75,.75,.72)*(1.+step(.6,fract(h.z*.5+rs))*1.2) : mix(vec3(.25,.18,.12),vec3(.32,.3,.28),h11(rs*5.))*.8; }
  else c=wallC;
  return c*mix(1.,.45,clamp(h.z/depth,0.,1.));
}
`)
  .replace('#include <color_fragment>',`#include <color_fragment>
{
  vec3 N=normalize(vWN); float type=floor(vF.x+.5), fh=vF.y, bw=vF.z, seed=vF.w;
  vec3 wall=diffuseColor.rgb; vec3 tint=vG.rgb;
  fRough=.85; fMetal=0.; fEmis=vec3(0.); fH=0.;
  if(N.y>.5){ // roof
    float n=fbm2(vWPos.xz*.7);
    float rt=h11(seed*3.7);
    vec3 rc= rt<.45? mix(vec3(.16,.155,.15),vec3(.24,.23,.21),n) : rt<.75? mix(vec3(.25,.24,.22),vec3(.4,.38,.35),n) : rt<.88? mix(vec3(.06,.1,.035),vec3(.12,.18,.06),n) : mix(vec3(.2,.07,.05),vec3(.3,.12,.08),n);
    vec2 rg=fract(vWPos.xz/1.2); rc*=.9+.1*step(.04,rg.x)*step(.04,rg.y);
    diffuseColor.rgb=rc;
    if(type>2.5&&type<3.5) diffuseColor.rgb=mix(vec3(.2,.21,.22),vec3(.26,.27,.28),n); /* t50: no pitch-black roofs */
    fRough=.95;
  } else if(N.y<-.5){ diffuseColor.rgb=wall*.3;
  } else {
    vec3 T=normalize(vec3(-N.z,0.,N.x));
    float u=dot(vWPos.xz,T.xz); float v=vWPos.y-vG.w;
    float gfh= type<1.5? 4.5 : (type<2.5? 6.: 5.);
    vec2 aaW=fwidth(vec2(u,v));
    float far=smoothstep(.12,.45,max(aaW.x/bw,aaW.y/fh)*2.);
    vec3 glassC=vec3(.018,.02,.024); float win=0., fill=.3, frame=0.; vec3 frameC=vec3(.8,.78,.72);
    vec2 g=vec2(u/bw,(v-gfh)/fh); vec2 cell=floor(g), f=fract(g); vec2 aa=fwidth(g)*.75+1e-4;
    float rs=h21(cell+seed*1.37);
    float inCell=step(vE.x+.25,cell.x*bw)*step((cell.x+1.)*bw,vE.y-.25)*step(vG.w+gfh+(cell.y+1.)*fh,vE.z-(type<1.5?1.2:.2)+(type>2.5&&type<3.5?10.:0.));
    bool curtain=false; bool store=v<gfh && type<5.;
    if(type>4.5){ win=0.; fill=0.; }
    else if(store){
      vec2 sg=vec2(u/(bw*2.),v); vec2 sf=vec2(fract(sg.x),v); float sid=h21(vec2(floor(sg.x),seed));
      win=bandAA(sf.x,.08,.92,aa.x*.5)*bandAA(v,.55,3.3,aaW.y);
      float sgnb=bandAA(v,3.55,4.25,aaW.y)*bandAA(sf.x,.04,.96,aa.x*.5)*step(type,1.5);
      vec3 sc=vec3(h11(sid*9.),h11(sid*17.),h11(sid*23.)); sc=sc*sc*.9+.03;
      wall=mix(wall*.75,sc,sgnb); fill=.6; frameC=vec3(.06);
      fEmis+= sgnb*sc*(.03+uNight*.6);
      rs=sid; cell=vec2(floor(sg.x),-1.);
    } else if(type<0.5){ // brick
      win=boxAA(f,vec2(.29,.2),vec2(.71,.8),aa); fill=.32;
      float lint=boxAA(f,vec2(.26,.8),vec2(.74,.88),aa)+boxAA(f,vec2(.27,.15),vec2(.73,.2),aa);
      // brick courses
      float cw=fwidth(v)*12.; float course=v/.0762; float bu=u/.2032+.5*mod(floor(course),2.);
      float mort=max(1.-smoothstep(.0,.13,fract(course))*smoothstep(1.,.87,fract(course)),1.-smoothstep(.0,.05,fract(bu))*smoothstep(1.,.95,fract(bu)));
      float bvar=h21(vec2(floor(bu),floor(course)));
      vec3 bc=wall*(.82+.36*bvar); bc=mix(bc,vec3(.42,.4,.37),mort*.7);
      wall=mix(bc,wall,smoothstep(.15,.6,cw));
      wall=mix(wall,vec3(.62,.58,.5),clamp(lint,0.,1.)); frame=0.;
    } else if(type<1.5){ // prewar stone
      win=boxAA(f,vec2(.3,.18),vec2(.7,.82),aa); fill=.3;
      float belt=bandAA(fract((v-gfh)/(fh*3.)),.0,.06,fwidth((v-gfh)/(fh*3.)));
      wall=mix(wall,wall*.78,belt); wall*=.92+.1*fbm2(vec2(u*.3,v*.15)+seed);
    } else if(type<2.5){ // art deco: continuous vertical window bays with dark spandrels
      float col=bandAA(f.x,.2,.8,aa.x); win=col*bandAA(f.y,.14,.9,aa.y); fill=.5;
      wall=mix(wall,mix(wall*.35,vec3(.16,.22,.2),.5),col*(1.-win));
      wall*=.94+.08*fbm2(vec2(u*.2,v*.05)+seed);
    } else if(type<3.5){ // glass curtain wall
      curtain=true; float mul=1.-bandAA(f.x,.03,.97,aa.x); float span=1.-bandAA(f.y,.16,.99,aa.y);
      win=1.-max(mul,span*.85); fill=.88; frameC=mix(vec3(.25,.27,.3),tint*.6,.3);
      wall=mix(frameC,tint*.55,span*(1.-mul));
    } else { // modern ribbon
      float rib=bandAA(f.y,.3,.94,aa.y); float mul=1.-bandAA(f.x,.04,.96,aa.x);
      win=rib*(1.-mul); fill=.58; frameC=vec3(.2,.21,.22); wall=mix(wall,frameC,rib*mul);
    }
    if(!(type>2.5&&type<3.5)&&!store){ win*=inCell; }
    if(store) win*=step(vE.x+.3,u)*step(u,vE.y-.3);
    // glass appearance
    float blind=step(.62,rs)*step(1.-(.2+.6*h11(rs*11.)),f.y);
    vec3 gC=curtain? tint*.55 : glassC;
    float lit=step(1.-(.22+.55*uNight),h11(rs*29.+3.))*(curtain?.5:1.);
    vec3 litC=mix(vec3(1.,.75,.45),vec3(.8,.9,1.),step(.7,h11(rs*41.)));
    vec3 em=vec3(0.);
    #ifdef HQ
    if(win>.01){
      vec3 V=normalize(vWPos-cameraPosition);
      vec3 rdL=vec3(dot(V,T),V.y,-dot(V,N));
      vec2 csz=store? vec2(bw*2.,3.3): vec2(bw,fh);
      vec2 ff=store? vec2(fract(u/(bw*2.)),clamp((v-.55)/2.75,0.,1.)) : f;
      em=interior(ff,csz,rdL,rs,store?7.:4.5)*(uInterior*(curtain?.15:.55)+lit*uNight*1.2*litC*(curtain?.5:1.));
      if(store) em*=.75+uNight*.8;
    }
    #else
    em=vec3(.35,.33,.3)*uInterior*(curtain?.12:.4)+lit*uNight*litC*.8;
    if(store) em*=2.;
    #endif
    vec3 gAlb=mix(gC,vec3(.7,.66,.58)*.6,blind);
    float gR= curtain? (.03+.05*h11(rs*5.+seed)) : .05;
    float gM= curtain? .92 : 0.;
    // detail
    vec3 alb=mix(wall,gAlb,win); float rough=mix(type>2.5&&type<3.5?.35:.82,mix(gR,.7,blind),win); float metal=mix(0.,gM*(1.-blind),win);
    vec3 emis=em*win*(1.-blind)+em*blind*win*.3;
    // far (pre-filtered) version
    vec3 albF=mix(wall,gAlb*.6+gC*.4,fill); float roughF=mix(.82,gR+.15,fill); float metalF=gM*fill*.8;
    vec3 emisF=(em*.6+vec3(lit*uNight)*litC*.3)*fill;
    alb=mix(alb,albF,far); rough=mix(rough,roughF,far); metal=mix(metal,metalF,far); emis=mix(emis,emisF,far);
    // ambient occlusion near street & dirt streaks
    float grime=vnoise(vec2(u*.9,v*.05+seed))*.6+vnoise(vec2(u*4.,v*.4))*.4;
    float ao=mix(.55,1.,smoothstep(0.,7.,v))*(.82+.18*grime)*mix(1.,.85,smoothstep(vE.z-3.,vE.z,vWPos.y)*step(type,1.5));
    if(N.y<.5 && type<2.5) alb=mix(alb,alb*vec3(.85,.82,.78),smoothstep(.55,.9,vnoise(vec2(u*.35,v*.03+seed*3.)))*(1.-win));
    alb*=ao;
    diffuseColor.rgb=alb; fRough=rough; fMetal=metal; fEmis+=emis;
    fH=-win*.12*(1.-far)+frame*.02;
  }
}
`)
  .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=fRough;')
  .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=fMetal;')
  .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=fEmis;')
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
#ifdef HQ
{ vec3 pv=-vViewPosition; vec2 dH=vec2(dFdx(fH)/max(length(dFdx(pv)),1e-4),dFdy(fH)/max(length(dFdy(pv)),1e-4)); dH=clamp(dH,-1.5,1.5); normal=perturbH(pv,normal,dH,faceDirection); }
#endif`);
  if(P.hq) s.fragmentShader='#define HQ\n'+s.fragmentShader;
}
function patchRoad(s,G,R){
  s.uniforms.uG={value:new THREE.Vector4(G.ax0,G.sz0,G.AV_SP,G.ST_SP)}; s.uniforms.uR={value:new THREE.Vector4(G.AVR,G.STR,G.NA,G.NS)};
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWPos;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvWPos=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
${GLSL_COMMON}
uniform vec4 uG; uniform vec4 uR; varying vec3 vWPos; float fRough;`)
  .replace('#include <color_fragment>',`#include <color_fragment>
{
  vec2 p=vWPos.xz; float ax=p.x-uG.x, sz=p.y-uG.y;
  float ia=floor(ax/uG.z+.5), js=floor(sz/uG.w+.5);
  float dxa=ax-ia*uG.z, dzs=sz-js*uG.w;
  float AVR=uR.x, STR=uR.y;
  bool inA=abs(dxa)<AVR*.5, inS=abs(dzs)<STR*.5;
  vec2 aa=fwidth(p)*.8+1e-4;
  float n=fbm2(p*.15), n2=vnoise(p*2.3);
  vec3 asph=vec3(.042,.043,.047)*(.75+.5*n)*(.9+.2*n2);
  // patches & repairs
  asph=mix(asph,vec3(.03,.03,.033),smoothstep(.62,.66,fbm2(p*.05+3.)));
  float paint=0.; vec3 paintC=vec3(.75,.74,.7);
  float dir=mod(ia,2.)<.5?1.:-1.;
  if(inA && !inS){
    for(int k=-1;k<=1;k+=2){ float b=float(k)*1.65; paint=max(paint,bandAA(dxa,b-.07,b+.07,aa.x)*step(.62,fract(p.y/9.)));}
    float bx=-dir*dxa; // distance to the right side
    float bus=bandAA(bx,4.95,AVR*.5,aa.x); asph=mix(asph,vec3(.19,.035,.03)*(.8+.3*n),bus*.9);
    paint=max(paint,bandAA(abs(dxa),4.88,5.02,aa.x));
    // crosswalk zebra & stop line near intersections
    float de=abs(dzs)-STR*.5;
    paint=max(paint,bandAA(de,.6,3.8,aa.y)*step(.5,fract(dxa/1.2)));
    paint=max(paint,bandAA(de,4.4,4.8,aa.y));
  }
  if(inS && !inA){
    paint=max(paint,bandAA(dzs,-.07,.07,aa.y)*step(.6,fract(p.x/7.)));
    paint=max(paint,bandAA(abs(dzs),STR*.5-2.3,STR*.5-2.2,aa.y));
    float de=abs(dxa)-AVR*.5;
    paint=max(paint,bandAA(de,.6,3.8,aa.x)*step(.5,fract(dzs/1.2)));
    paint=max(paint,bandAA(de,4.4,4.8,aa.x));
  }
  // manholes
  vec2 mc=floor(p/13.); vec2 mp=p-(mc+.5)*13.; float mh=step(.82,h21(mc))*(1.-smoothstep(.36,.4,length(mp)));
  paint*=.55+.45*smoothstep(.25,.6,vnoise(p*1.7));
  vec3 c=mix(asph,paintC*.75,paint); c=mix(c,vec3(.03,.028,.026),mh);
  diffuseColor.rgb=c; fRough=mix(.92,.65,paint)-mh*.3;
}
`).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=fRough;');
}
function patchSidewalk(s,G){
  s.uniforms.uG={value:new THREE.Vector4(G.ax0,G.sz0,G.AV_SP,G.ST_SP)}; s.uniforms.uR={value:new THREE.Vector4(G.AVR,G.STR,G.NA,G.NS)};
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWPos; varying vec3 vWN;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvWPos=(modelMatrix*vec4(transformed,1.)).xyz; vWN=objectNormal;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
${GLSL_COMMON}
uniform vec4 uG; uniform vec4 uR; varying vec3 vWPos; varying vec3 vWN;`)
  .replace('#include <color_fragment>',`#include <color_fragment>
{
  vec2 p=vWPos.xz; float ax=p.x-uG.x, sz=p.y-uG.y;
  float dxa=ax-floor(ax/uG.z+.5)*uG.z, dzs=sz-floor(sz/uG.w+.5)*uG.w;
  float dr=min(abs(dxa)-uR.x*.5,abs(dzs)-uR.y*.5);
  vec2 aa=fwidth(p)+1e-4;
  vec3 c=vec3(.30,.295,.28)*(.85+.25*fbm2(p*.4))*(.92+.1*vnoise(p*3.));
  vec2 sl=fract(p/1.52); float joint=1.-bandAA(sl.x,.015,.985,aa.x/1.52)*bandAA(sl.y,.015,.985,aa.y/1.52);
  c*=1.-joint*.35;
  float gum=step(.93,h21(floor(p*1.7)))*(1.-smoothstep(.05,.09,length(fract(p*1.7)-.5)));
  c=mix(c,vec3(.12),gum*.6);
  float curb=1.-smoothstep(.28,.32,dr); c=mix(c,vec3(.2,.2,.21),curb);
  if(vWN.y<.5) c=vec3(.2,.2,.21);
  diffuseColor.rgb=c;
}`);
}
function patchGrass(s){
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWPos;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvWPos=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\n${GLSL_COMMON}\nvarying vec3 vWPos;`)
  .replace('#include <color_fragment>',`#include <color_fragment>
{ vec2 p=vWPos.xz; float n=fbm2(p*.25), m=vnoise(p*4.);
  vec3 c=mix(vec3(.06,.13,.03),vec3(.13,.2,.05),n)*(.85+.3*m);
  float path=1.-smoothstep(1.6,1.9,abs(fract((p.x+p.y)/38.)*38.-19.)); path=max(path,1.-smoothstep(1.6,1.9,abs(fract((p.x-p.y)/38.)*38.-19.)));
  c=mix(c,vec3(.32,.28,.22),path); diffuseColor.rgb=c; }`);
}
function patchLeaves(s){
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvLP=position;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\n${GLSL_COMMON}\nvarying vec3 vLP;`)
  .replace('#include <color_fragment>',`#include <color_fragment>
{ float n=vnoise(vLP.xz*3.+vLP.y*2.)*.6+vnoise(vLP.xy*7.)*.4; diffuseColor.rgb*=.55+.7*n; diffuseColor.rgb*=mix(.7,1.15,clamp((vLP.y-3.5)/3.,0.,1.)); }`);
}
function patchStaves(s){
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvLP=position;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\n${GLSL_COMMON}\nvarying vec3 vLP;`)
  .replace('#include <color_fragment>',`#include <color_fragment>
{ float a=atan(vLP.z,vLP.x)*9.; float st=fract(a); float hoop=bandAA(fract(vLP.y*1.1),.0,.08,.02);
  diffuseColor.rgb*=(.8+.35*h11(floor(a)))*(1.-.4*(1.-smoothstep(0.,.08,st)))*(1.-.6*hoop*step(4.,vLP.y)*step(vLP.y,6.1)); }`);
}
