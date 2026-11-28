// Procedural vehicles modelled from real-world dimensions/reference photos (NYC street fleet):
//  sedan ~ Toyota Camry XV70 (4.88 x 1.84 x 1.45 m, wb 2.82), taxi = Camry hybrid yellow cab w/ roof sign,
//  suv ~ Ford Escape/Explorer class (5.05 x 2.0 x 1.78, wb 3.0), police ~ NYPD Explorer interceptor (white, blue stripes, lightbar, push bumper),
//  van ~ Sprinter high-roof delivery (5.93 x 2.02 x 2.62, wb 3.66), truck ~ cab-over box truck (8.2 x 2.45 x 3.55),
//  bus ~ MTA New Flyer Xcelsior 40' (12.5 x 2.6 x 3.25).
// Body = extruded side profile (bevelled) with plan taper + greenhouse tumblehome; glass plates for windows;
// separate parts: paint (vertex-coloured, multiplied by instance colour), glass, dark trim, chrome, lights (emissive codes).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const C=h=>new THREE.Color(h);
export const VTYPES={
  sedan:{L:4.88,W:1.84,H:1.45,need:1,speed:13,R:.335,wb:2.82,fo:.98},
  taxi:{L:4.88,W:1.84,H:1.5,need:1,speed:13,R:.335,wb:2.82,fo:.98},
  suv:{L:5.05,W:2.0,H:1.78,need:1,speed:12.5,R:.37,wb:3.0,fo:.9},
  police:{L:5.05,W:2.0,H:1.78,need:2,speed:14,R:.37,wb:3.0,fo:.9},
  van:{L:5.93,W:2.02,H:2.62,need:2,speed:11.5,R:.36,wb:3.66,fo:.95},
  truck:{L:8.2,W:2.45,H:3.55,need:3,speed:10,R:.47,wb:4.6,fo:1.2},
  bus:{L:12.5,W:2.6,H:3.25,need:4,speed:9.5,R:.5,wb:6.1,fo:2.6}};
function colorize(g,c){ const n=g.attributes.position.count; const a=new Float32Array(n*3); for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b;} g.setAttribute('color',new THREE.BufferAttribute(a,3)); return g; }
function ni(g){ return g.index?g.toNonIndexed():g; }
function strip(g){ for(const k of Object.keys(g.attributes)) if(!['position','normal','color'].includes(k)) g.deleteAttribute(k); return g; }
// side profile (z forward, y up) -> extruded along x, centred
function extrude(pts,width,bevel){ const sh=new THREE.Shape(pts.map(p=>new THREE.Vector2(p[0],p[1])));
  const g=new THREE.ExtrudeGeometry(sh,{depth:Math.max(.01,width-bevel*2),bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,curveSegments:8});
  g.rotateY(-Math.PI/2); g.translate(width/2-bevel,0,0); return ni(g); }
function spline(ctrl,n){ return new THREE.SplineCurve(ctrl.map(p=>new THREE.Vector2(p[0],p[1]))).getPoints(n).map(v=>[v.x,v.y]); }
function arch(pts,cz,r,y0,seg=10){ for(let k=0;k<=seg;k++){ const a=Math.PI*(k/seg); pts.push([cz+Math.cos(a)*r,y0+Math.sin(a)*r]); } }
// deform: plan taper near the ends + tumblehome above the belt
function deform(g,hl,belt,roof,taper,tb){ const p=g.attributes.position; for(let i=0;i<p.count;i++){ const z=p.getZ(i), y=p.getY(i); let k=1;
    const e=Math.abs(z)/hl; k*=1-taper*Math.pow(Math.max(0,(e-.72)/.28),2); if(y>belt) k*=1-tb*Math.min(1,(y-belt)/Math.max(.01,roof-belt)); p.setX(i,p.getX(i)*k); }
  g.computeVertexNormals(); return g; }
// flat plate (window/stripe/decal) on the side at x = sign*(w(y,z)+off), polygon in (z,y)
function sidePlate(poly,sign,wFn,off=.006){ const g=ni(new THREE.ShapeGeometry(new THREE.Shape(poly.map(p=>new THREE.Vector2(p[0],p[1]))))); const p=g.attributes.position;
  for(let i=0;i<p.count;i++){ const z=p.getX(i), y=p.getY(i); p.setXYZ(i,sign*(wFn(y,z)+off),y,z); }
  if(sign>0){ const a=p.array; for(let i=0;i<a.length;i+=9){ for(let k=0;k<3;k++){ const t=a[i+3+k]; a[i+3+k]=a[i+6+k]; a[i+6+k]=t; } } }
  g.computeVertexNormals(); return g; }
// quad strip across the car between two profile points (windshield / rear glass), inset from the sides
function slopePlate(a,b,wFn,inset,off,front){ const n=[0,b[0]-a[0],-(b[1]-a[1])]; const l=Math.hypot(n[1],n[2]); const ny=(front?1:-1)*(-(b[0]-a[0]))/l, nz=(front?1:-1)*(b[1]-a[1])/l;
  const v=[]; const P=(z,y,x)=>v.push(x,y+ny*off,z+nz*off); const wa=wFn(a[1],a[0])-inset, wb=wFn(b[1],b[0])-inset;
  P(a[0],a[1],-wa); P(a[0],a[1],wa); P(b[0],b[1],wb); P(a[0],a[1],-wa); P(b[0],b[1],wb); P(b[0],b[1],-wb);
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(v,3)); g.computeVertexNormals();
  const nn=g.attributes.normal; if((nn.getZ(0)>0)!==(nz>0)||(Math.abs(nz)<.2&&(nn.getY(0)>0)!==(ny>0))){ const A=g.attributes.position.array; for(let i=0;i<A.length;i+=9) for(let k=0;k<3;k++){ const t=A[i+3+k]; A[i+3+k]=A[i+6+k]; A[i+6+k]=t; } g.computeVertexNormals(); }
  return g; }
// glass strip that follows a run of profile points (in profile order), offset outward
function profStrip(pts,wFn,inset,off){ const v=[]; const N=pts.map((p,i)=>{ const a=pts[Math.max(0,i-1)], b=pts[Math.min(pts.length-1,i+1)]; const dz=b[0]-a[0], dy=b[1]-a[1], l=Math.hypot(dz,dy)||1; return [-dz/l,dy/l]; });
  const Q=pts.map((p,i)=>[p[0]+N[i][1]*off,p[1]+N[i][0]*off,Math.max(.05,wFn(p[1],p[0])-inset)]);
  const tri=(A,B,C,n)=>{ const ux=B[0]-A[0],uy=B[1]-A[1],uz=B[2]-A[2], vx=C[0]-A[0],vy=C[1]-A[1],vz=C[2]-A[2]; const ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; if(ny*n[0]+nz*n[1]<0){ const t=B; B=C; C=t; } v.push(...A,...B,...C); };
  for(let i=0;i<Q.length-1;i++){ const a=Q[i], b=Q[i+1], n=[(N[i][0]+N[i+1][0])/2,(N[i][1]+N[i+1][1])/2];
    const A0=[-a[2],a[1],a[0]], A1=[a[2],a[1],a[0]], B0=[-b[2],b[1],b[0]], B1=[b[2],b[1],b[0]]; tri(A0,A1,B1,n); tri(A0,B1,B0,n); }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(v,3)); g.computeVertexNormals(); return g; }
const box=(w,h,d,x,y,z,rx=0,ry=0)=>{ const g=new THREE.BoxGeometry(w,h,d); if(rx) g.rotateX(rx); if(ry) g.rotateY(ry); return ni(g.translate(x,y,z)); };
const HEAD=new THREE.Color(3.2,3.1,2.8), DRL=new THREE.Color(2.6,2.7,3.0), TAIL=new THREE.Color(1.7,.04,.03), AMBER=new THREE.Color(2.4,1.0,.05), RED_F=new THREE.Color(8,.15,.12), BLUE_F=new THREE.Color(.15,.35,8);

export function buildVehicleGeo(type){
  const T=VTYPES[type]; const L=T.L, W=T.W, hl=L/2, R=T.R; const wf=hl-T.fo, wr=wf-T.wb;
  const paint=[],glass=[],dark=[],chrome=[],lights=[]; const wheels=[[wf,R],[wr,R]];
  const P=(g,c)=>paint.push(colorize(g,c||C('#ffffff')));
  const D=(g,c)=>dark.push(colorize(g,c||C('#0b0b0c')));
  const Lt=(g,c)=>lights.push(colorize(g,c));
  const Ch=g=>chrome.push(colorize(g,C('#ffffff')));
  let top=[];
  if(type==='sedan'||type==='taxi'||type==='suv'||type==='police'){
    const suv=type==='suv'||type==='police'; const t=suv?1:0;
    const belt=suv?1.12:.94, roof=suv?1.78:1.445, sill=suv?.42:.3; const ar=R+.07;
    // lower body: nose -> hood -> belt -> trunk/tailgate -> bottom with wheel arches
    const up=suv? spline([[hl-.02,.5],[hl,.75],[hl-.12,.98],[hl-.7,1.06],[hl-1.35,belt],[-hl+.6,belt+.02],[-hl+.04,belt-.02],[-hl,.75],[-hl+.03,sill+.06]],40)
                : spline([[hl-.03,.32],[hl,.5],[hl-.04,.66],[hl-.35,.76],[hl-1.0,.85],[hl-1.5,belt],[-hl+1.15,belt+.03],[-hl+.25,.99],[-hl+.02,.93],[-hl,.66],[-hl+.04,sill+.04]],44);
    const lo=[...up]; lo.push([-hl+.12,sill]); lo.push([wr-ar,sill]); const a1=[]; arch(a1,wr,ar,sill,10); lo.push(...a1.reverse()); lo.push([wf-ar,sill]); const a2=[]; arch(a2,wf,ar,sill,10); lo.push(...a2.reverse()); lo.push([hl-.12,sill+.02]);
    P(deform(extrude(lo,W,.07),hl,9,10,.13,0));
    // greenhouse (cabin): windshield base -> roof -> rear glass base
    const gh=suv? spline([[hl-1.35,belt-.02],[hl-2.0,roof-.06],[hl-2.3,roof],[-hl+.5,roof+.01],[-hl+.12,roof-.08],[-hl+.08,belt]],36)
                : spline([[hl-1.5,belt-.02],[hl-2.18,roof-.05],[hl-2.45,roof],[-hl+1.85,roof],[-hl+1.45,roof-.1],[-hl+.95,belt+.02]],36);
    const Wc=W*.9, tb=suv?.1:.16; const wFn=(y)=>Wc/2*(1-tb*Math.min(1,Math.max(0,(y-belt)/(roof-belt))));
    P(deform(extrude(gh,Wc,.05),hl,belt,roof,0,tb));
    // glass: windshield + rear window plates, side daylight openings (front door / rear door / quarter)
    const ws0=gh[0], ws1=gh.find(p=>p[1]>roof-.07); const rw1=[...gh].reverse().find(p=>p[1]>roof-.12), rw0=gh[gh.length-1];
    const iw1=gh.indexOf(ws1), ir1=gh.indexOf(rw1); glass.push(profStrip(gh.slice(0,iw1+1),wFn,.07,.058)); glass.push(profStrip(gh.slice(ir1),wFn,.08,.058));
    const yb=belt+.04, yt=roof-.07; const zA=ws1[0]-.12, zC=rw1[0]+.1; const zB=(zA+zC)/2+.15;
    for(const s of [1,-1]){ const zA0=ws0[0]-.08;
      const fwin=[[zA0-.02,yb],[zA,yt],[zB+.05,yt],[zB+.05,yb]], rwin=[[zB-.05,yb],[zB-.05,yt],[zC,yt-.01],[suv?zC-.05:zC-.35,yb]];
      glass.push(sidePlate(fwin,s,wFn),sidePlate(rwin,s,wFn));
      Ch(sidePlate([[zA0,yb-.035],[zA0,yb-.005],[suv?zC-.05:zC-.35,yb-.005],[suv?zC-.05:zC-.35,yb-.035]],s,wFn,.012)); // belt chrome
      D(sidePlate([[zB+.05,yb],[zB+.05,yt],[zB-.05,yt],[zB-.05,yb]],s,wFn,.009)); // black B-pillar
      // mirror
      P(box(.2,.13,.09,s*(W/2+.07),belt+.1,ws0[0]-.18)); D(box(.04,.02,.06,s*(W/2+.02),belt+.06,ws0[0]-.18));
      // door handles + door seams
      for(const z of [zA0-.55,zB-.5]) Ch(box(.025,.03,.16,s*(W/2+.012),belt-.08,z));
      for(const z of [ws0[0]-.05,zB,suv?zC+.0:zC-.38]) D(sidePlate([[z-.006,sill+.12],[z-.006,belt-.01],[z+.006,belt-.01],[z+.006,sill+.12]],s,()=>W/2,.004));
      // side skirt
      D(box(.03,.08,wf-wr-2*ar-.1,s*(W/2-.0),sill+.04,(wf+wr)/2));
    }
    // front fascia: grille, headlights (slim), DRL strip, fog lights, plate; rear: tail lamps, plate, bumper insert
    D(box(W*.52,.16,.05,0,suv?.68:.5,hl-.005)); D(box(W*.7,.07,.05,0,suv?.5:.36,hl-.03));
    for(const s of [1,-1]){ Lt(box(.34,suv?.11:.08,.06,s*(W/2-.28),suv?.86:.63,hl-.05-(suv?0:.04),0,s*.25),HEAD); Lt(box(.3,.02,.05,s*(W/2-.3),suv?.8:.58,hl-.03,0,s*.25),DRL);
      Lt(box(.36,suv?.1:.09,.05,s*(W/2-.25),suv?1.0:.84,-hl+.04,0,-s*.2),TAIL); Lt(box(.08,.08,.05,s*(W/2-.15),.45,-hl+.04),TAIL); Lt(box(.07,.04,.06,s*(W/2+.0),belt-.02,hl-.95),AMBER); }
    P(box(.52,.12,.02,0,suv?.6:.42,hl+.012),C('#f2f2ee')); P(box(.52,.12,.02,0,suv?.7:.62,-hl-.01),C('#f2f2ee'));
    D(box(W*.8,.1,.06,0,.38,-hl+.02));
    if(type==='taxi'){ P(box(.92,.27,.32,0,roof+.16,-.25),C('#fafafa')); Lt(box(.84,.12,.3,0,roof+.24,-.25),new THREE.Color(2.6,2.4,1.6)); D(box(.9,.03,.32,0,roof+.03,-.25));
      for(const s of [1,-1]) D(sidePlate([[-.9,.6],[-.9,.68],[.7,.68],[.7,.6]],s,()=>W/2,.004)); }
    if(type==='police'){ // NYPD: blue stripe + light-blue pin stripe, lightbar, push bumper, spotlight
      for(const s of [1,-1]){ P(sidePlate([[hl-.45,.72],[hl-.45,.86],[-hl+.4,.86],[-hl+.4,.72]],s,(y,z)=>W/2*(1-.13*Math.pow(Math.max(0,(Math.abs(z)/hl-.72)/.28),2)),.006),C('#1b3f94'));
        P(sidePlate([[hl-.45,.89],[hl-.45,.92],[-hl+.4,.92],[-hl+.4,.89]],s,(y,z)=>W/2*(1-.13*Math.pow(Math.max(0,(Math.abs(z)/hl-.72)/.28),2)),.006),C('#7fb2e6')); }
      D(box(1.42,.1,.3,0,roof+.06,.1)); Lt(box(.66,.1,.26,.36,roof+.14,.1),RED_F); Lt(box(.66,.1,.26,-.36,roof+.14,.1),BLUE_F); Lt(box(.1,.06,.2,0,roof+.14,.1),new THREE.Color(3,3,3));
      D(box(1.2,.42,.08,0,.62,hl+.12)); D(box(.08,.42,.16,.45,.62,hl+.06)); D(box(.08,.42,.16,-.45,.62,hl+.06)); }
    top= suv? [[-hl+.1,hl-1.4,roof],[hl-1.4,hl,1.05]] : [[-hl+.95,-hl+1.4,1.25],[-hl+1.4,hl-2.2,roof],[hl-2.2,hl-1.5,1.2],[hl-1.5,hl,.82],[-hl,-hl+.95,.97]];
  } else if(type==='van'){ // Sprinter high roof
    const belt=1.25, roof=2.62, sill=.42, ar=R+.08;
    const up=spline([[hl-.02,.48],[hl,.78],[hl-.1,1.05],[hl-.55,1.18],[hl-.95,1.3],[hl-1.5,2.25],[hl-1.75,roof-.03],[hl-2.0,roof],[-hl+.08,roof],[-hl,roof-.08],[-hl,.6],[-hl+.05,sill+.05]],48);
    const lo=[...up]; lo.push([wr-ar,sill]); const a1=[]; arch(a1,wr,ar,sill,10); lo.push(...a1.reverse()); lo.push([wf-ar,sill]); const a2=[]; arch(a2,wf,ar,sill,10); lo.push(...a2.reverse()); lo.push([hl-.1,sill+.02]);
    P(deform(extrude(lo,W,.08),hl,belt,roof,.1,.06));
    const wFn=y=>W/2*(1-.06*Math.min(1,Math.max(0,(y-belt)/(roof-belt))));
    glass.push(profStrip([[hl-.98,1.33],[hl-1.48,2.2]],wFn,.06,.09));
    for(const s of [1,-1]){ glass.push(sidePlate([[hl-1.0,1.38],[hl-1.42,2.15],[hl-2.05,2.15],[hl-2.05,1.38]],s,wFn)); glass.push(sidePlate([[hl-2.25,1.45],[hl-2.25,2.1],[hl-3.0,2.1],[hl-3.0,1.45]],s,wFn));
      D(sidePlate([[hl-3.2,.5],[hl-3.2,2.3],[hl-3.22,2.3],[hl-3.22,.5]],s,wFn,.004)); D(box(.03,.05,1.3,s*(W/2+.01),2.32,hl-3.9)); // sliding door seam + rail
      P(box(.12,.3,.12,s*(W/2+.1),1.6,hl-1.1)); D(box(.03,.09,wf-wr-2*ar-.1,s*(W/2),sill+.05,(wf+wr)/2)); Ch(box(.025,.03,.18,s*(W/2+.01),1.15,hl-2.5)); }
    glass.push(box(W*.72,.62,.02,0,1.85,-hl-.006)); D(box(.02,1.6,.02,0,1.4,-hl-.01));
    D(box(W*.6,.32,.05,0,.82,hl-.01)); D(box(W*.96,.22,.12,0,.5,hl-.02)); D(box(W*.96,.22,.12,0,.5,-hl+.02));
    for(const s of [1,-1]){ Lt(box(.3,.16,.06,s*(W/2-.27),1.0,hl-.06,0,s*.3),HEAD); Lt(box(.12,.42,.06,s*(W/2-.1),.95,-hl+.01),TAIL); }
    P(box(.52,.12,.02,0,.68,hl+.02),C('#f2f2ee'));
    top=[[-hl,hl-1.9,roof],[hl-1.9,hl-1.1,1.9],[hl-1.1,hl,1.15]];
  } else if(type==='truck'){ // cab-over box truck
    const cabL=2.1, sill=.55, roof=2.75, ar=R+.06; const z0=hl-cabL;
    const cab=spline([[hl-.02,.6],[hl,1.0],[hl,2.25],[hl-.12,roof],[z0+.1,roof+.02],[z0,roof]],20); cab.push([z0,sill]); cab.push([wf-ar,sill]); const a2=[]; arch(a2,wf,ar,sill,10); cab.push(...a2.reverse()); cab.push([hl-.1,sill]);
    P(deform(extrude(cab,W*.98,.08),hl,9,10,.05,0),C('#f4f4f2'));
    const wFn=()=>W*.98/2;
    glass.push(profStrip([[hl+.0,1.55],[hl-.1,2.5]],wFn,.09,.16));
    for(const s of [1,-1]){ glass.push(sidePlate([[hl-.15,1.5],[hl-.2,2.45],[hl-1.25,2.45],[hl-1.25,1.5]],s,wFn)); P(box(.08,.42,.1,s*(W/2+.14),2.0,hl-.12)); D(box(.04,.5,.06,s*(W/2+.18),1.95,hl-.1)); }
    D(box(W*.7,.4,.05,0,1.0,hl+.012)); D(box(W,.28,.18,0,.6,hl-.02));
    for(const s of [1,-1]) Lt(box(.32,.16,.06,s*(W/2-.3),.95,hl-.01),HEAD);
    // cargo box (white) with roll-up door seams + red band; frame & side guards dark
    const bx0=-hl+.02, bx1=z0-.12, bh0=.98, bh1=3.55;
    P(box(W,bh1-bh0,bx1-bx0,0,(bh0+bh1)/2,(bx0+bx1)/2),C('#f7f7f5'));
    for(const s of [1,-1]){ P(sidePlate([[bx1-.2,1.6],[bx1-.2,1.95],[bx0+.2,1.95],[bx0+.2,1.6]],s,()=>W/2,.006),C('#c62828')); D(box(.04,.3,bx1-bx0-wf+wr+.6,s*(W/2-.05),.72,(bx0+wr)/2+.5)); }
    for(let y=bh0+.25;y<bh1;y+=.32) D(box(W-.1,.012,.012,0,y,-hl-.003));
    D(box(W*.9,.25,L-1,0,.72,-.3));
    for(const s of [1,-1]){ Lt(box(.18,.12,.05,s*(W/2-.2),1.15,-hl-.01),TAIL); Lt(box(.06,.06,.04,s*(W/2-.05),bh1-.05,-hl-.01),AMBER); Lt(box(.06,.06,.04,s*(W/2-.05),bh1-.05,z0-.13),AMBER); }
    wheels.push([wr-1.0,R]);
    top=[[-hl,z0-.1,bh1],[z0-.1,hl,roof+.02]];
  } else { // MTA bus
    const sill=.38, roof=3.0;
    const pr=spline([[hl-.02,.4],[hl,1.0],[hl-.02,2.7],[hl-.25,roof],[-hl+.25,roof],[-hl,2.75],[-hl,.42]],30); pr.push([-hl+.1,sill]); const ar=R+.08; pr.push([wr-ar,sill]); const a1=[]; arch(a1,wr,ar,sill,10); pr.push(...a1.reverse()); pr.push([wf-ar,sill]); const a2=[]; arch(a2,wf,ar,sill,10); pr.push(...a2.reverse()); pr.push([hl-.1,sill]);
    P(deform(extrude(pr,W,.12),hl,9,10,.05,0),C('#eef0f2'));
    const wFn=()=>W/2;
    P(box(W*.8,.28,3.6,0,roof+.14,-1.2),C('#e6e8ea')); // roof HVAC pod
    glass.push(profStrip([[hl+.0,1.1],[hl-.06,2.65]],wFn,.08,.13));
    for(const s of [1,-1]){ glass.push(sidePlate([[hl-1.25,1.5],[hl-1.25,2.65],[-hl+.5,2.65],[-hl+.5,1.5]],s,wFn)); // ribbon windows
      P(sidePlate([[hl-.2,1.12],[hl-.2,1.34],[-hl+.2,1.34],[-hl+.2,1.12]],s,wFn,.007),C('#1e5aa8')); // MTA blue band
      for(let z=hl-2.4;z>-hl+.6;z-=1.55) D(sidePlate([[z,1.5],[z,2.65],[z-.07,2.65],[z-.07,1.5]],s,wFn,.009)); }
    // doors (right side = -x for a +z facing bus driving on the right): front + middle
    for(const [z0,z1] of [[hl-.25,hl-1.2],[-.4,-1.6]]) glass.push(sidePlate([[z0,.45],[z0,2.65],[z1,2.65],[z1,.45]],-1,wFn,.012));
    Lt(box(1.7,.22,.04,0,2.82,hl+.012),AMBER); D(box(1.9,.3,.03,0,2.82,hl+.005));
    D(box(W*.9,.3,.06,0,.55,hl+.01)); D(box(W*.9,.3,.06,0,.55,-hl-.01)); glass.push(box(W*.75,.7,.02,0,2.25,-hl-.008));
    for(const s of [1,-1]){ Lt(box(.3,.16,.05,s*(W/2-.3),.85,hl+.015),HEAD); Lt(box(.22,.5,.05,s*(W/2-.2),1.0,-hl-.015),TAIL); P(box(.08,.5,.08,s*(W/2+.12),2.3,hl-.2)); }
    D(box(1.7,.6,.04,0,.95,hl+.02)); // bike rack
    top=[[-hl,hl,roof]];
  }
  const merge=a=>a.length?mergeGeometries(a.map(g=>strip(ni(g)))):null;
  const res={paint:merge(paint),glass:merge(glass.map(g=>colorize(g,C('#ffffff')))),dark:merge(dark),chrome:merge(chrome.length?chrome:[colorize(box(.001,.001,.001,0,-5,0),C('#fff'))]),lights:merge(lights),wheels,top};
  return res;
}
// unit wheel (radius 1, width 1 along x): tyre with rounded sidewalls + 5-spoke alloy rim. x+ is the outer face.
export function buildWheelGeo(){
  const prof=[]; const ri=.66; // rim radius
  for(let k=0;k<=12;k++){ const a=-Math.PI/2+Math.PI*k/12; prof.push(new THREE.Vector2(.86+.14*Math.cos(a),.45*Math.sin(a))); }
  prof.unshift(new THREE.Vector2(ri,-.45)); prof.push(new THREE.Vector2(ri,.45));
  const tyre=new THREE.LatheGeometry(prof,28); tyre.rotateZ(-Math.PI/2);
  const parts=[colorize(ni(tyre),C('#151517'))];
  const disc=new THREE.CylinderGeometry(ri,ri,.06,28,1); disc.rotateZ(Math.PI/2); disc.translate(.32,0,0); parts.push(colorize(ni(disc),C('#4a4d52')));
  const hub=new THREE.CylinderGeometry(.16,.18,.12,14); hub.rotateZ(Math.PI/2); hub.translate(.4,0,0); parts.push(colorize(ni(hub),C('#d9dce0')));
  for(let k=0;k<5;k++){ const s=new THREE.BoxGeometry(.08,.5,.14); s.translate(0,.38,0); s.rotateX(k*Math.PI*2/5); s.translate(.38,0,0); parts.push(colorize(ni(s),C('#cfd3d8'))); }
  const lip=new THREE.TorusGeometry(ri-.02,.035,6,28); lip.rotateY(Math.PI/2); lip.translate(.36,0,0); parts.push(colorize(ni(lip),C('#e4e7ea')));
  return mergeGeometries(parts.map(strip));
}
