// HDR pipeline: RGBA16F scene target (MSAA on desktop) -> bloom (desktop) -> final pass:
// exposure, speed-blur/lines, Khronos PBR Neutral tonemapping, colour grading, vignette, dithering.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
// Ultra: screen-space crepuscular rays (sun shafts). Sky pixels (depth==1 in the GTAO depth buffer) are marched toward
// the sun's screen position with exponential decay, so buildings cut the light into beams.
const Shafts={uniforms:{tDiffuse:{value:null},tDepth:{value:null},uSun:{value:new THREE.Vector2(.5,.5)},uOn:{value:0},uCol:{value:new THREE.Color(1,1,1)},uAsp:{value:1}},
vertexShader:`varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`precision highp float; uniform sampler2D tDiffuse,tDepth; uniform vec2 uSun; uniform float uOn,uAsp; uniform vec3 uCol; varying vec2 vUv;
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; if(uOn<.002){gl_FragColor=vec4(c,1.);return;}
  const int N=48; vec2 d=(uSun-vUv); float L=length(d*vec2(uAsp,1.)); vec2 st=d*(min(1.,.9/max(L,1e-3))*L)/float(N);
  vec2 uv=vUv+st*hash(gl_FragCoord.xy); float il=1., acc=0.;
  for(int i=0;i<N;i++){ uv+=st; vec2 cu=clamp(uv,0.,1.); float sky=step(.99999,texture2D(tDepth,cu).x);
    float lum=dot(texture2D(tDiffuse,cu).rgb,vec3(.2126,.7152,.0722)); acc+=sky*min(lum,24.)*il; il*=.962; }
  acc/=float(N);
  c+=uCol*acc*exp(-L*1.4)*uOn;
  gl_FragColor=vec4(c,1.); }`};
const Final={uniforms:{tDiffuse:{value:null},uExposure:{value:1},uSpeed:{value:0},uTime:{value:0},uSat:{value:1.2},uWarm:{value:0},uRes:{value:new THREE.Vector2(1,1)},uGrain:{value:0},uCA:{value:0},uContrast:{value:1.05}},
vertexShader:`varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`precision highp float; uniform sampler2D tDiffuse; uniform float uExposure,uSpeed,uTime,uSat,uWarm,uGrain,uCA,uContrast; uniform vec2 uRes; varying vec2 vUv;
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
vec3 neutral(vec3 color){const float sc=0.8-0.04; const float des=0.15; float x=min(color.r,min(color.g,color.b)); float off=x<0.08?x-6.25*x*x:0.04; color-=off;
  float peak=max(color.r,max(color.g,color.b)); if(peak<sc) return color; const float d=1.-sc; float np=1.-d*d/(peak+d-sc); color*=np/peak; float g=1.-1./(des*(peak-np)+1.); return mix(color,vec3(np),g);}
vec3 toSRGB(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
void main(){
  vec2 uv=vUv; vec2 d=uv-.5; float r=length(d*vec2(uRes.x/uRes.y,1.))/.85;
  vec3 c=texture2D(tDiffuse,uv).rgb;
  if(uCA>0.){ vec2 o=d*uCA*r*r; c.r=texture2D(tDiffuse,uv-o).r; c.b=texture2D(tDiffuse,uv+o).b; } // lateral chromatic aberration toward the edges
  if(uSpeed>.01){ float m=smoothstep(.25,.95,r)*uSpeed; vec3 acc=c; float w=1.;
    for(int i=1;i<7;i++){ float k=float(i)/6.; vec3 s=texture2D(tDiffuse,uv-d*k*.07*m).rgb; acc+=s*(1.-k*.5); w+=1.-k*.5; } c=acc/w;
    float a=atan(d.y,d.x); float n=hash(vec2(floor(a*110.),floor(uTime*14.))); float st=step(.955,n)*smoothstep(.45,1.05,r)*smoothstep(.0,.35,fract(r*1.7-uTime*6.+n*7.));
    c+=vec3(1.1,1.12,1.15)*st*uSpeed*.8; }
  c*=uExposure;
  c=neutral(c);
  float L=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(L),c,uSat);
  c*=mix(vec3(.97,1.0,1.04),vec3(1.04,1.0,.95)+uWarm*vec3(.03,0.,-.03),smoothstep(.05,.6,L));
  c=max(c,0.);
  vec3 s=toSRGB(c);
  s=(s-.5)*uContrast+.5;
  s*=mix(1.,.78,smoothstep(.55,1.25,r));
  float dn=hash(gl_FragCoord.xy+fract(uTime)*91.)+hash(gl_FragCoord.yx*1.37+fract(uTime*1.3)*57.)-1.;
  s+=dn/255.;
  if(uGrain>0.){ float g=hash(gl_FragCoord.xy*.731+fract(uTime*7.31)*137.)-.5; float Ls=dot(s,vec3(.299,.587,.114)); s+=g*uGrain*(1.-Ls*.7)*(.35+Ls); } // luminance-weighted film grain
  gl_FragColor=vec4(clamp(s,0.,1.),1.);
}`};
// t30 black-box fix: a sub-pixel specular hot spot (sun mirrored in car glass / clearcoat, roughness .02-.05) can exceed the half-float
// max (65504) -> Inf, and Inf*0 in a blur -> NaN. UnrealBloom's mip chain (1/2..1/32 res) then smears that NaN into huge screen-aligned
// black blocks (exactly the stepped rectangle in the user's screenshot). This pass replaces non-finite values (checked on the raw bits so
// no driver can optimise the test away) and clamps HDR to 256 before GTAO's output reaches shafts/bloom.
const Sanitize={uniforms:{tDiffuse:{value:null}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`uniform sampler2D tDiffuse;varying vec2 vUv;
vec3 fix3(vec3 c){ uvec3 u=floatBitsToUint(c); bvec3 ex=equal(u&uvec3(0x7f800000u),uvec3(0x7f800000u)); bvec3 nan=bvec3(ex.x&&(u.x&0x7fffffu)!=0u,ex.y&&(u.y&0x7fffffu)!=0u,ex.z&&(u.z&0x7fffffu)!=0u);
  if(nan.x||nan.y||nan.z) return vec3(0.); vec3 r=c; if(ex.x) r.x=c.x>0.?256.:0.; if(ex.y) r.y=c.y>0.?256.:0.; if(ex.z) r.z=c.z>0.?256.:0.; return clamp(r,0.,256.); }
void main(){ vec4 t=texture2D(tDiffuse,vUv); gl_FragColor=vec4(fix3(t.rgb),1.); }`};
export function makePost(renderer,scene,camera,P){
  const sz=renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt=new THREE.WebGLRenderTarget(sz.x,sz.y,{type:THREE.HalfFloatType,format:THREE.RGBAFormat,samples:P.msaa,depthBuffer:true});
  const composer=new EffectComposer(renderer,rt);
  composer.addPass(new RenderPass(scene,camera));
  let ao=null;
  if(P.ao){ ao=new GTAOPass(scene,camera,sz.x,sz.y); ao.output=GTAOPass.OUTPUT.Default; ao.blendIntensity=.85;
    ao.updateGtaoMaterial({radius:2.2,distanceExponent:1.5,thickness:4,scale:1,samples:12,distanceFallOff:1,screenSpaceRadius:false});
    ao.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,rings:2,samples:12}); composer.addPass(ao); }
  const sanitize=new ShaderPass(Sanitize); composer.addPass(sanitize); // t30: kill Inf/NaN before shafts + bloom
  let shafts=null;
  if(P.shafts&&ao){ shafts=new ShaderPass(Shafts); shafts.uniforms.tDepth.value=ao.depthTexture; composer.addPass(shafts); }
  let bloom=null;
  if(P.bloom){ bloom=new UnrealBloomPass(new THREE.Vector2(sz.x/2,sz.y/2),P.ultra?.32:.25,P.ultra?.7:.6,P.ultra?6.0:7.0); composer.addPass(bloom); }
  const fin=new ShaderPass(Final); composer.addPass(fin);
  if(P.grain){ fin.uniforms.uGrain.value=.045; fin.uniforms.uCA.value=.0035; fin.uniforms.uContrast.value=1.09; fin.uniforms.uSat.value=1.22; }
  let smaa=null; if(P.smaa){ smaa=new SMAAPass(sz.x,sz.y); composer.addPass(smaa); }
  const _p=new THREE.Vector3();
  function updateShafts(camera,sunDir,sunCol){ if(!shafts) return; _p.copy(camera.position).addScaledVector(sunDir,1000).project(camera);
    const inFront=new THREE.Vector3().copy(sunDir).dot(camera.getWorldDirection(new THREE.Vector3()))>0;
    const u=_p.x*.5+.5, v=_p.y*.5+.5; const off=Math.max(0,Math.max(Math.abs(u-.5),Math.abs(v-.5))-.5);
    shafts.uniforms.uSun.value.set(u,v); shafts.uniforms.uOn.value=inFront?Math.max(0,1-off*1.6):0; shafts.uniforms.uCol.value.copy(sunCol).multiplyScalar(.55);
    shafts.uniforms.uAsp.value=camera.aspect; }
  return {composer,fin,bloom,shafts,smaa,ao,sanitize,updateShafts,setSize(w,h){composer.setSize(w,h); fin.uniforms.uRes.value.set(w,h);}};
}
