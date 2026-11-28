// HDR pipeline: RGBA16F scene target (MSAA on desktop) -> bloom (desktop) -> final pass:
// exposure, speed-blur/lines, Khronos PBR Neutral tonemapping, colour grading, vignette, dithering.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
const Final={uniforms:{tDiffuse:{value:null},uExposure:{value:1},uSpeed:{value:0},uTime:{value:0},uSat:{value:1.2},uWarm:{value:0},uRes:{value:new THREE.Vector2(1,1)}},
vertexShader:`varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`precision highp float; uniform sampler2D tDiffuse; uniform float uExposure,uSpeed,uTime,uSat,uWarm; uniform vec2 uRes; varying vec2 vUv;
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
vec3 neutral(vec3 color){const float sc=0.8-0.04; const float des=0.15; float x=min(color.r,min(color.g,color.b)); float off=x<0.08?x-6.25*x*x:0.04; color-=off;
  float peak=max(color.r,max(color.g,color.b)); if(peak<sc) return color; const float d=1.-sc; float np=1.-d*d/(peak+d-sc); color*=np/peak; float g=1.-1./(des*(peak-np)+1.); return mix(color,vec3(np),g);}
vec3 toSRGB(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
void main(){
  vec2 uv=vUv; vec2 d=uv-.5; float r=length(d*vec2(uRes.x/uRes.y,1.))/.85;
  vec3 c=texture2D(tDiffuse,uv).rgb;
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
  s=(s-.5)*1.05+.5;
  s*=mix(1.,.78,smoothstep(.55,1.25,r));
  float dn=hash(gl_FragCoord.xy+fract(uTime)*91.)+hash(gl_FragCoord.yx*1.37+fract(uTime*1.3)*57.)-1.;
  s+=dn/255.;
  gl_FragColor=vec4(clamp(s,0.,1.),1.);
}`};
export function makePost(renderer,scene,camera,P){
  const sz=renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt=new THREE.WebGLRenderTarget(sz.x,sz.y,{type:THREE.HalfFloatType,format:THREE.RGBAFormat,samples:P.msaa,depthBuffer:true});
  const composer=new EffectComposer(renderer,rt);
  composer.addPass(new RenderPass(scene,camera));
  let ao=null;
  if(P.ao){ ao=new GTAOPass(scene,camera,sz.x,sz.y); ao.output=GTAOPass.OUTPUT.Default; ao.blendIntensity=.85;
    ao.updateGtaoMaterial({radius:2.2,distanceExponent:1.5,thickness:4,scale:1,samples:12,distanceFallOff:1,screenSpaceRadius:false});
    ao.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,rings:2,samples:12}); composer.addPass(ao); }
  let bloom=null;
  if(P.bloom){ bloom=new UnrealBloomPass(new THREE.Vector2(sz.x/2,sz.y/2),.25,.6,7.0); composer.addPass(bloom); }
  const fin=new ShaderPass(Final); composer.addPass(fin);
  return {composer,fin,bloom,setSize(w,h){composer.setSize(w,h); fin.uniforms.uRes.value.set(w,h);}};
}
