import * as THREE from 'three';
export function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
export const clamp=(x,a,b)=>x<a?a:x>b?b:x;
export const lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export const damp=(k,dt)=>1-Math.exp(-k*dt);
export function srgb(hex){const c=new THREE.Color(hex);return c;} // THREE.Color(hex) converts sRGB->linear by default (ColorManagement)
// Chain a patch into a material's onBeforeCompile (keeps CSM's hook)
export function addPatch(mat,fn,key){const prev=mat.onBeforeCompile;mat.onBeforeCompile=(s,r)=>{if(prev)prev.call(mat,s,r);fn(s,r);};
  const pk=mat.customProgramCacheKey?mat.customProgramCacheKey.bind(mat):()=>'';mat.customProgramCacheKey=()=>pk()+'|'+key;}
export const GLSL_COMMON=`
float h11(float n){return fract(sin(n)*43758.5453123);}
float h21(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm2(vec2 p){return .55*vnoise(p)+.3*vnoise(p*2.13+7.1)+.15*vnoise(p*4.7+3.3);}
float bandAA(float x,float lo,float hi,float aa){return smoothstep(lo-aa,lo+aa,x)*(1.-smoothstep(hi-aa,hi+aa,x));}
float boxAA(vec2 f,vec2 lo,vec2 hi,vec2 aa){return bandAA(f.x,lo.x,hi.x,aa.x)*bandAA(f.y,lo.y,hi.y,aa.y);}
vec3 perturbH(vec3 surf_pos,vec3 surf_norm,vec2 dHdxy,float faceDirection){
  vec3 vSigmaX=normalize(dFdx(surf_pos)),vSigmaY=normalize(dFdy(surf_pos));vec3 vN=surf_norm;
  vec3 R1=cross(vSigmaY,vN),R2=cross(vN,vSigmaX);float fDet=dot(vSigmaX,R1)*faceDirection;
  vec3 vGrad=sign(fDet)*(dHdxy.x*R1+dHdxy.y*R2);return normalize(abs(fDet)*surf_norm-vGrad);}
`;
