// SIMFLATTC world: photographed skies, airfield ground, scenery, tunnel, weather, car paint. Visual only - nothing here touches the vehicle state or the physics.
// Skies: Poly Haven (CC0). Asphalt / concrete: Poly Haven (CC0). Grass: ambientCG (CC0). Trees rendered with ez-tree (MIT). See README.md.
'use strict';
const TUN={x:60,z0:500,z1:760,hw:8,h:6};                       // tunnel on the access road
// sunU: where the sun sits across each photo; sky: mean sky colour; hz: colour of the horizon band (measured when the files were made)
const SKYI={dawn:{sunU:.5969,sky:[.888,1.004,1.295],hz:[1.43,1.19,1.11]},morning:{sunU:.6008,sky:[.587,1.041,1.811],hz:[2.53,3.22,3.75]},noon:{sunU:.595,sky:[.848,.998,1.471],hz:[.97,1.04,1.27]},
 afternoon:{sunU:.5999,sky:[.899,1.01,1.198],hz:[.95,1.02,1.08]},golden:{sunU:.5999,sky:[.762,1.023,1.469],hz:[2.56,2.28,1.67]},dusk:{sunU:.6057,sky:[.982,.968,1.373],hz:[2,1.71,1.31]},
 night:{sunU:.6003,sky:[.607,1.048,1.684],hz:[2.7,2.94,3.05]},rain:{sunU:.4695,sky:[1.007,.998,1.002],hz:[.6,.57,.54]}};
const V4=(x=0,y=0,z=0,w=0)=>new THREE.Vector4(x,y,z,w);
const WU={tSkyA:{value:null},tSkyB:{value:null},tSkyR:{value:null},uSA:{value:V4()},uSB:{value:V4()},uSR:{value:V4()},uSkyMix:{value:0},uRain:{value:0},uWet:{value:0},uVis:{value:6000},uTime:{value:0},
 uSunD:{value:new THREE.Vector3(0,1,0)},uSunE:{value:new THREE.Vector3()},uSkyE:{value:new THREE.Vector3()},uLampK:{value:0},
 tAsp:{value:null},tAspN:{value:null},tCrk:{value:null},tCrkN:{value:null},tWear:{value:null},tGr:{value:null},tGrN:{value:null},tCon:{value:null},tPR:{value:null},uPM:{value:new THREE.Matrix4()},uPR:{value:0},uBInv:{value:new THREE.Matrix4()}};
const WX={on:false,rain:0,wet:0};
const GFX={level:2,reflEvery:1,planar:true,user:false};
const TUN_GLSL=`
float tunDepth(vec3 p){return (abs(p.x-${TUN.x.toFixed(1)})<${(TUN.hw+.6).toFixed(1)}&&p.y<${(TUN.h+.5).toFixed(1)})?min(p.z-${TUN.z0.toFixed(1)},${TUN.z1.toFixed(1)}-p.z):-1.0;}
float tunSun(vec3 p){return 1.0-smoothstep(0.0,2.5,tunDepth(p));}
float tunAmb(vec3 p){return exp(-max(tunDepth(p),0.0)/9.0);}
vec3 tunLamp(vec3 p){float d=tunDepth(p);return d<=0.0?vec3(0.0):vec3(1.0,0.90,0.74)*0.50*smoothstep(0.0,14.0,d)*(0.80+0.20*cos(p.z*0.6283185));}
`;
// every built-in lit material (cars included) loses sun and sky light inside the tunnel and picks up the tunnel lamps instead
function patchChunks(){const C=THREE.ShaderChunk;
 C.common+=TUN_GLSL;
 C.lights_fragment_begin='vec3 wPos=cameraPosition+(-vViewPosition)*mat3(viewMatrix);\n'+C.lights_fragment_begin
  .replace('getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );','getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );\n directLight.color*=tunSun(wPos);')
  +'\n#if defined( RE_IndirectDiffuse )\n irradiance=irradiance*tunAmb(wPos)+tunLamp(wPos);\n#endif\n';}
const WORLD_GLSL=`
uniform sampler2D tSkyA,tSkyB,tSkyR;uniform vec4 uSA,uSB,uSR;uniform float uSkyMix,uRain,uVis;
vec3 skT(sampler2D t,vec4 p,vec3 d){float az=atan(d.x,d.z);
 vec2 uv=vec2(p.x-(az-p.y)*0.15915494,max(1.0-acos(clamp(d.y,-1.0,1.0))*0.31830989/0.5293,0.0565));
 vec3 e=texture2D(t,uv).rgb;e*=e;return e/(1.003-e)*4.0*p.z;}
vec3 skySample(vec3 d){vec3 c=uSkyMix<0.999?skT(tSkyA,uSA,d):vec3(0.0);
 if(uSkyMix>0.001)c=mix(c,skT(tSkyB,uSB,d),uSkyMix);
 if(uRain>0.001)c=mix(c,skT(tSkyR,uSR,d),smoothstep(0.0,0.8,uRain));
 return c;}`;
const LAYOUT_GLSL=`
float bx(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.0))+min(max(d.x,d.y),0.0);}
float ringD(vec2 p){return bx(p,vec2(1292.0))-100.0;}
float surfD(vec2 p){ // distance to the nearest paved edge (negative = on tarmac)
 float d=min(bx(p+vec2(3.5,0.0),vec2(30.0,1376.0)),bx(p,vec2(1376.0,30.0)));
 d=min(d,bx(p,vec2(140.0))-10.0);d=min(d,bx(p-vec2(60.0,765.0),vec2(7.0,630.0)));
 d=min(d,bx(p+vec2(195.0,0.0),vec2(60.0,150.0)));return min(d,abs(ringD(p))-8.0);}`;
const surfaceAt=(x,z)=>{const bx=(px,pz,hx,hz)=>{const dx=Math.abs(px)-hx,dz=Math.abs(pz)-hz;return Math.hypot(Math.max(dx,0),Math.max(dz,0))+Math.min(Math.max(dx,dz),0);};
 return Math.min(bx(x+3.5,z,30,1376),bx(x,z,1376,30),bx(x,z,140,140)-10,bx(x-60,z-765,7,630),bx(x+195,z,60,150),Math.abs(bx(x,z,1292,1292)-100)-8);};
// fog, street lamps (one row on the access road, one round the perimeter road) and the dipped beam, shared by every world material
const LIT_GLSL=`
uniform vec3 uSunD,uSunE,uSkyE;uniform float uLampK,uWet,uTime;
vec3 fogged(vec3 c,vec3 p){vec3 d=p-cameraPosition;float L=length(d);d/=max(L,0.001);float f=1.0-exp(-pow(L/uVis,1.2));d.y=max(d.y,0.012);return mix(c,skySample(normalize(d)),f*tunAmb(p));}
float lmp(float along,vec2 off){float a=mod(along+22.5,45.0)-22.5,k=dot(off,off),E=0.0,d=a*a+k;E+=1.0/(d*sqrt(d));a-=45.0*sign(a+0.0001);d=a*a+k;E+=1.0/(d*sqrt(d));return E;}
vec3 lampE(vec3 p){if(uLampK<0.01)return vec3(0.0);float h=8.0-p.y,E=0.0;
 if(p.z>120.0&&p.z<1400.0&&abs(p.x-60.0)<60.0)E+=lmp(p.z,vec2(p.x-65.0,h))*tunAmb(p)*step(135.0,p.z);
 vec2 q=abs(p.xz);float m=max(q.x,q.y);if(m>1330.0&&m<1470.0){float al=q.x>q.y?p.z:p.x;if(abs(al)<1300.0)E+=lmp(al,vec2(m-1397.0,h));}
 return vec3(1.0,0.78,0.50)*E*8.0*22.0*uLampK;}`;
// headlight illuminance -> scene light: the pool starts a few metres ahead and rolls off instead of burning out
const BML='\nfloat bmL(float lux,vec3 p){float d=min(distance(p,uLamp[0]),distance(p,uLamp[1]));return (1.0-exp(-pow(lux/11.0,0.72)))*smoothstep(0.8,7.0,d);}\n';
const HASH_GLSL=`
float gH(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float gN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(gH(i),gH(i+vec2(1.0,0.0)),f.x),mix(gH(i+vec2(0.0,1.0)),gH(i+vec2(1.0,1.0)),f.x),f.y);}`;
const GROUND_HEAD=HASH_GLSL+LAYOUT_GLSL+`
uniform sampler2D tAsp,tAspN,tCrk,tCrkN,tWear,tGr,tGrN,tPR;uniform mat4 uPM;uniform float uPR;
vec3 dc(vec3 c){return pow(c,vec3(2.2));}
float ln(float d,float hw,float fw){return (1.0-smoothstep(hw-fw*0.5,hw+fw*0.5,abs(d)))*min(1.0,2.0*hw/fw);}`;
const GROUND_MAP=`
 vec2 wp=vBW.xz,gdx=dFdx(wp),gdy=dFdy(wp),fw2=max(fwidth(wp),vec2(0.002));float gDist=length(vBW-cameraPosition),fwm=max(fw2.x,fw2.y);
 float n1=gN(wp*0.045),n2=gN(wp*0.0075+17.0),n3=gN(wp*0.7+3.0),n4=gN(wp*3.1),nB=gN(wp*0.33+9.0);
 float gSd=surfD(wp),gE=gSd+(n3-0.5)*0.5+(n4-0.5)*0.22,ew=max(0.05,fwm);
 float gPave=1.0-smoothstep(-ew,ew,gE),gP=0.0,gFilm=0.0,gPud=0.0;vec2 gNx=vec2(0.0);vec3 gA=vec3(0.0);float gR=0.92;
 if(gPave>0.003){
  const mat2 RT=mat2(0.8,0.6,-0.6,0.8);vec2 u1=wp/2.4,u2=RT*wp/3.3+0.37;float m=smoothstep(0.38,0.62,nB);
  vec3 a=mix(dc(textureGrad(tAsp,u1,gdx/2.4,gdy/2.4).rgb),dc(textureGrad(tAsp,u2,RT*gdx/3.3,RT*gdy/3.3).rgb),m);
  vec2 n=mix(textureGrad(tAspN,u1,gdx/2.4,gdy/2.4).xy,textureGrad(tAspN,u2,RT*gdx/3.3,RT*gdy/3.3).xy,m)*2.0-1.0;
  float ck=smoothstep(0.50,0.72,n1)*smoothstep(0.3,0.6,gN(wp*0.11+40.0));
  if(ck>0.01){vec2 u3=wp.yx/5.2;a=mix(a,dc(textureGrad(tCrk,u3,gdx.yx/5.2,gdy.yx/5.2).rgb),ck);n=mix(n,textureGrad(tCrkN,u3,gdx.yx/5.2,gdy.yx/5.2).yx*2.0-1.0,ck);}
  float w=dc(textureGrad(tWear,wp/31.0,gdx/31.0,gdy/31.0).rgb).g*5.0;
  a*=mix(1.0,w,0.95)*(0.58+0.42*n1+0.34*n2+0.22*smoothstep(0.35,0.65,gN(wp*vec2(0.11,0.024)+70.0)));a*=mix(vec3(1.0),vec3(1.05,1.0,0.93),n2);
  // repaired patches: newer, darker tarmac with a sealed edge
  vec2 ci=floor(wp/vec2(23.0,37.0)),cf=wp-(ci+0.5)*vec2(23.0,37.0);float ph=gH(ci+7.0);
  if(ph<0.17){float pd=bx(cf+(ph*40.0-3.0),vec2(1.2+ph*14.0,2.5+gH(ci)*7.0));a*=mix(1.0,0.62,1.0-smoothstep(-0.02,0.02,pd));a*=1.0-0.6*ln(pd+(n4-0.5)*0.03,0.03,fwm);}
  // paving joints every 10 m, sealed with bitumen
  vec2 jt=abs(mod(wp+vec2(0.0,5.0),10.0)-5.0),jw=vec2(gN(vec2(wp.y*0.9,ci.x))-0.5,gN(vec2(wp.x*0.9,ci.y))-0.5)*0.07;
  float sj=max(ln(jt.x+jw.x,0.022,fw2.x),ln(jt.y+jw.y,0.022,fw2.y));a*=1.0-0.62*sj;n*=1.0-0.7*sj;gR-=0.25*sj;
  // tyre rubber on the runway, polished wheel tracks on the roads, oil spots on the apron
  float rx=wp.x+3.5,ring=ringD(wp),rd=min(abs(rx)<30.0&&abs(wp.y)>150.0?99.0:99.0,min(wp.y>150.0?abs(wp.x-60.0):99.0,abs(ring)));
  float rub=smoothstep(0.42,0.9,gN(vec2(rx*1.7,wp.y*0.013)))*exp(-rx*rx/160.0)*smoothstep(40.0,240.0,abs(wp.y));
  a*=1.0-0.5*rub;gR-=0.12*rub;
  if(rd<8.0){float tr=exp(-pow((abs(rd-3.2)-0.78)/0.32,2.0));a*=1.0-0.16*tr;gR-=0.08*tr;}
  float oil=smoothstep(0.80,0.93,gN(wp*1.1+5.0))*smoothstep(0.5,0.8,n1)*(1.0-smoothstep(120.0,170.0,abs(wp.y)));a*=1.0-0.45*oil;gR-=0.08*oil;
  // painted markings
  float az=abs(wp.y),ax=abs(wp.x),yl=0.0;
  if(abs(rx)<30.5&&az<1376.0){
   gP=ln(rx,0.23,fw2.x)*step(20.0,mod(wp.y+15.0,50.0))*step(33.0,az)*step(az,1290.0);
   gP=max(gP,ln(abs(rx)-27.0,0.22,fw2.x)*step(150.0,az)*step(az,1335.0));
   gP=max(gP,step(1300.0,az)*step(az,1332.0)*step(abs(rx),25.2)*smoothstep(0.0,fw2.x,1.8-mod(abs(rx),3.6)));
   gP=max(gP,step(930.0,az)*step(az,975.0)*step(5.0,abs(rx))*step(abs(rx),11.0));}
  if(az<30.5&&ax>150.0&&ax<1376.0){gP=max(gP,ln(wp.y,0.23,fw2.y)*step(20.0,mod(wp.x,50.0))*step(ax,1290.0));gP=max(gP,ln(az-27.0,0.22,fw2.y));}
  if(ax<150.0&&az<150.0){yl=max(ln(length(wp-vec2(75.0,-75.0))-40.0,0.08,fwm),max(ln(wp.x-75.0,0.08,fw2.x)*step(-35.0,-abs(wp.y+75.0))*0.0,ln(wp.x+75.0,0.08,fw2.x)));}
  float al=0.0,ac=99.0;if(abs(wp.x-60.0)<7.2&&wp.y>152.0&&wp.y<1383.0){al=wp.y;ac=wp.x-60.0;}if(abs(ring)<8.2){al=ax>az?wp.y:wp.x;ac=ring;}
  if(abs(ac)<8.5){float hw=ring>-9.0&&ring<9.0?7.4:6.5;gP=max(gP,ln(ac,0.06,fwm)*step(mod(al,9.0),3.0));gP=max(gP,ln(abs(ac)-hw,0.06,fwm));}
  float wr=smoothstep(0.12,0.62,n4*0.45+n3*0.35+gN(wp*9.0)*0.25)*smoothstep(0.02,0.10,a.g*1.4+0.02);
  gP*=0.30+0.66*wr;yl*=0.4+0.55*wr;
  a=mix(a,vec3(0.50,0.50,0.47)*(0.62+2.6*min(a.g,0.16))*(0.82+0.25*gN(vec2(wp.x*2.2,wp.y*0.16)+31.0)),gP);a=mix(a,vec3(0.50,0.33,0.04),yl);gP=max(gP,yl);
  n*=(1.0-smoothstep(12.0,70.0,gDist))*(1.0-0.35*gP);
  // rain: a dark film everywhere, standing water in the low patches
  gFilm=uWet*(1.0-0.999*step(0.5,tunDepth(vBW)*0.12));gPud=smoothstep(0.60,0.72,n1*0.5+nB*0.42+n3*0.14)*smoothstep(0.35,0.95,gFilm);
  a*=1.0-0.50*gFilm-0.12*gPud;gR=mix(gR,0.42,gFilm);gR=mix(gR,0.06,gPud);n*=(1.0-0.45*gFilm)*(1.0-0.95*gPud);
  if(gPud>0.01&&uRain>0.05&&gDist<30.0){vec2 rc=wp*5.0,ri=floor(rc),rf=fract(rc)-0.5;float t=fract(uTime*1.6+gH(ri));float q=length(rf);n+=normalize(rf+1e-4)*sin((q-t*0.5)*42.0)*exp(-abs(q-t*0.5)*18.0)*(1.0-t)*0.35*gPud*uRain;}
  gA=a;gNx=n;}
 if(gPave<0.997){
  vec2 v1=wp/1.7,v2=wp.yx/4.9+0.3;float gm=smoothstep(0.3,0.7,nB);
  vec3 g=mix(dc(textureGrad(tGr,v1,gdx/1.7,gdy/1.7).rgb),dc(textureGrad(tGr,v2,gdx.yx/4.9,gdy.yx/4.9).rgb),0.35+0.4*gm);
  vec2 gn=(textureGrad(tGrN,v1,gdx/1.7,gdy/1.7).xy*2.0-1.0)*(1.0-smoothstep(10.0,60.0,gDist));
  g*=0.62+0.5*n1+0.35*n2;g*=mix(vec3(1.0),vec3(1.30,1.06,0.62),smoothstep(0.45,0.85,gN(wp*0.018+60.0))*0.75);
  float ds=(1.0-smoothstep(0.1,0.9,gE))+smoothstep(0.72,0.86,gN(wp*0.09+80.0))*0.55;g=mix(g,vec3(0.105,0.080,0.055)*(0.6+0.8*n4),clamp(ds,0.0,1.0)*0.85);
  g*=1.0-0.35*uWet;gA=mix(g,gA,gPave);gNx=mix(gn*0.8,gNx,gPave);gR=mix(0.97-0.25*uWet,gR,gPave);}
 diffuseColor.rgb=gA;`;
const GROUND_SPEC=`{
 vec3 V=normalize(cameraPosition-vBW),N=normalize(vec3(gNx.x*0.4,1.0,gNx.y*0.4)),Rr=reflect(-V,N);Rr.y=abs(Rr.y)+0.01;
 float F=0.02+0.98*pow(1.0-clamp(dot(V,N),0.0,1.0),5.0),k=gPave*mix(0.055,mix(0.62,1.0,gPud),gFilm);
 vec3 rf=skySample(normalize(Rr))*tunAmb(vBW)+tunLamp(vBW)*0.5;
 rf=min(rf,mix(uSkyE*1.1,vec3(60.0),gPud)); // only standing water mirrors the sun itself; the rough surface gets its glint from the sun light
 if(uPR>0.5&&gFilm>0.01){vec4 pc=uPM*vec4(vBW,1.0);vec2 pu=pc.xy/pc.w*0.5+0.5+gNx*vec2(0.05,0.09);float ld=mix(2.6,0.3,gPud),sv=mix(1.0,0.06,gPud);
  vec3 pr=vec3(0.0);float pw=0.0;for(int i=-4;i<=4;i++){float o=float(i)*0.25,q=exp(-abs(o)*2.2);pr+=min(textureLod(tPR,pu+vec2(gNx.x*0.02*o,o*abs(o)*0.30*sv),ld).rgb,vec3(60.0))*q;pw+=q;}pr/=pw; // a wet road smears reflections vertically
  rf=mix(rf,min(pr,vec3(30.0)),smoothstep(0.0,0.4,gFilm));}
 reflectedLight.indirectSpecular+=rf*F*k;}`;
function worldPatch(mat,kind){const isG=kind==='ground',con=kind==='concrete',turf=kind==='turf';
 mat.customProgramCacheKey=()=>'world-'+kind;
 mat.onBeforeCompile=sh=>{Object.assign(sh.uniforms,WU,BU);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vBW;varying vec3 vBN;')
   .replace('#include <project_vertex>',`#include <project_vertex>
   {vec4 bw=vec4(transformed,1.0);vec3 bn=objectNormal;
   #ifdef USE_INSTANCING
   bw=instanceMatrix*bw;bn=mat3(instanceMatrix)*bn;
   #endif
   vBW=(modelMatrix*bw).xyz;vBN=normalize(mat3(modelMatrix)*bn);}`);
  let f=sh.fragmentShader.replace('#include <common>','#include <common>\n'+WORLD_GLSL+LIT_GLSL+BEAM_GLSL+BML+(isG?GROUND_HEAD:'')+(con?'uniform sampler2D tCon;':'')+(turf?'uniform sampler2D tGr;':''));
  if(isG)f=f.replace('#include <map_fragment>',GROUND_MAP).replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(gR,0.05,1.0);')
   .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(gNx.x*0.9,1.0,gNx.y*0.9,0.0)).xyz);');
  if(turf)f=f.replace('#include <map_fragment>','diffuseColor.rgb=pow(mix(texture2D(tGr,vBW.xz*0.45).rgb,texture2D(tGr,vBW.zx*0.13).rgb,0.5),vec3(2.2))*(0.75+0.5*texture2D(tGr,vBW.xz*0.021).g);');
  if(con)f=f.replace('#include <map_fragment>',`{vec3 an=abs(normalize(vBN));vec2 cu=an.y>0.6?vBW.xz:an.x>an.z?vBW.zy:vBW.xy;
   vec3 c=pow(texture2D(tCon,cu*vec2(0.21,0.21)).rgb,vec3(2.2))*pow(texture2D(tCon,cu*0.037+0.4).rgb,vec3(2.2))*3.2;
   if(an.y<0.6){float pj=abs(mod(cu.x+3.0,6.0)-3.0);c*=1.0-0.55*(1.0-smoothstep(0.01,0.03+fwidth(cu.x),pj));c*=0.72+0.28*smoothstep(0.0,0.7,vBW.y);}
   diffuseColor.rgb*=c;}`);
  f=f.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
   {vec3 dl=lampE(vBW)*max(vBN.y*0.7+0.3,0.25);if(uK>0.001)dl+=uT*uK*bmL(beamE(vBW,normalize(vBN)),vBW)*3.0;
   reflectedLight.directDiffuse+=diffuseColor.rgb*dl*0.3183;}`+(isG?GROUND_SPEC:''))
   .replace('#include <tonemapping_fragment>','gl_FragColor.rgb=fogged(gl_FragColor.rgb,vBW);\n#include <tonemapping_fragment>');
  // the travelling street-lamp light exists only for the car: the ground already has every lamp built in
  f=f.replace('#include <lights_fragment_begin>',THREE.ShaderChunk.lights_fragment_begin.replace('( NUM_SPOT_LIGHTS > 0 )','( 0 > 1 )'));
  sh.fragmentShader=f;};
 mat.needsUpdate=true;return mat;}
// self-lit world shader (trees, hills, grass): same sun, sky, lamps, beam and fog as the standard materials
const litFrag=(decl,body)=>'#include <common>\n'+WORLD_GLSL+LIT_GLSL+BEAM_GLSL.replace('varying vec3 vBN;','')+BML+decl+`void main(){${body}
 #include <tonemapping_fragment>
 #include <encodings_fragment>
 }`;
const OUT_LIT=`vec3 E=uSkyE*(0.6+0.4*n.y)*0.95+uSunE*max(dot(n,uSunD)*0.6+0.4,0.0)*sh+lampE(vBW)*0.6;if(uK>0.001)E+=uT*uK*bmL(beamE(vBW,normalize(cameraPosition-vBW)),vBW)*1.6;
 gl_FragColor=vec4(fogged(alb*E*0.3183,vBW),1.0);`;
const seeded=s0=>{let a=s0;return()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296;};};
const texLd=new THREE.TextureLoader();
const loadT=(f,cb)=>texLd.load(f,t=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(GFX.level===2?16:8,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;if(cb)cb(t);},undefined,()=>console.warn('texture missing: '+f));
// ---- sky photos ----
const skyTex={};let skyMix=1,skyWant=null;
function skyLoad(f,cb){if(skyTex[f]&&skyTex[f].ok){cb(skyTex[f].t);return;}
 texLd.load('sky_'+f+'.webp',t=>{t.wrapS=THREE.RepeatWrapping;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;skyTex[f]={t,ok:true};cb(t);todKey++;},undefined,()=>console.warn('sky missing',f));}
function skyTo(T,instant){skyWant=T.f;skyLoad(T.f,t=>{if(skyWant!==T.f)return;
 if(WU.tSkyB.value&&(skyMix>0.5)){WU.tSkyA.value=WU.tSkyB.value;WU.uSA.value.copy(WU.uSB.value);}
 WU.tSkyB.value=t;WU.uSB.value.set(SKYI[T.f].sunU,T.az*Math.PI/180,todCur.sk,0);if(!WU.tSkyA.value||instant){WU.tSkyA.value=t;WU.uSA.value.copy(WU.uSB.value);skyMix=1;}else skyMix=0;});}
function applyWorldLight(c){const r=WX.rain,I=SKYI[TOD[todI].f],mx=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),se=c.se*(1-0.95*r),sk=c.sk*(1-0.12*r),sc=mx(I.sky,SKYI.rain.sky,r),up=Math.max(SUN_DIR.y,0);
 sun.color.setRGB(...c.sun);sun.intensity=se;const skE=sk*Math.PI,g=[0.15,0.15,0.12].map((a,i)=>a*(1+se*up*c.sun[i]/(skE*sc[i])));
 hemi.color.setRGB(...sc);hemi.groundColor.setRGB(...g);hemi.intensity=skE;
 WU.uSunD.value.copy(SUN_DIR);WU.uSunE.value.set(...c.sun).multiplyScalar(se);WU.uSkyE.value.set(...sc).multiplyScalar(skE);
 WU.uSA.value.z=WU.uSB.value.z=c.sk;WU.uSR.value.set(SKYI.rain.sunU,0,sk*1.05,0);WU.uRain.value=r;WU.uWet.value=WX.wet;WU.uVis.value=c.vis+(1100-c.vis)*Math.pow(r,0.5);
 WU.uLampK.value=clamp((c.dark-0.15)/0.3,0,1);
 const hz=mx(I.hz,SKYI.rain.hz,r).map(v=>Math.pow(Math.min(1,v*sk*c.exp*1.1),1/2.2));scene.background.setRGB(...hz);}
// ---- weather ----
function setRain(on){WX.on=on;const b=$('wxBtn');b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);showNote(on?'Rain on (looks only - grip is unchanged)':'Rain off');}
let rainMesh=null;
function makeRain(){const N=5200,p=new Float32Array(N*6),e=new Float32Array(N*2),R=seeded(5);
 for(let i=0;i<N;i++){const x=R(),y=R(),z=R();p.set([x,y,z,x,y,z],i*6);e[i*2+1]=1;}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('aE',new THREE.BufferAttribute(e,1));
 const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uTime:WU.uTime,uRain:WU.uRain,uSkyE:WU.uSkyE,uV:{value:new THREE.Vector3()},uCol:{value:1}},
  vertexShader:TUN_GLSL+`attribute float aE;uniform float uTime;uniform vec3 uV;varying float vA;void main(){vec3 B=vec3(26.0,13.0,26.0),fall=vec3(1.2,-9.5,0.6);
   vec3 w=position*B+fall*uTime,c=cameraPosition;w=mod(w-c+B*0.5,B)-B*0.5+c;vec3 q=w+(fall-uV)*aE*0.016;float d=length(w-c);
   vA=(1.0-smoothstep(6.0,13.0,d))*smoothstep(0.4,1.5,d)*step(0.0,-tunDepth(w))*step(0.02,q.y);gl_Position=projectionMatrix*viewMatrix*vec4(q,1.0);}`,
  fragmentShader:`uniform float uRain;uniform vec3 uSkyE;varying float vA;void main(){gl_FragColor=vec4(uSkyE*0.5,vA*0.34*uRain);
   #include <tonemapping_fragment>
   #include <encodings_fragment>
   }`});
 rainMesh=new THREE.LineSegments(g,m);rainMesh.frustumCulled=false;rainMesh.visible=false;rainMesh.renderOrder=4;scene.add(rainMesh);}
function sprayFrom(i,w,vwx,vwz,fd){ // tyre spray on a wet road, drawn with the existing smoke particles
 const sp=Math.hypot(s.u,s.v);if(WX.wet<0.15||sp<7||w.Fz<=0)return;const S=Math.sin(s.psi),C=Math.cos(s.psi),px=s.X+w.x*S+w.y*C,pz=s.Z+w.x*C-w.y*S;
 smAcc[i]+=fd*Math.min(34,sp*0.8)*WX.wet;while(smAcc[i]>=1){smAcc[i]-=1;const q=sm[smI];smI=(smI+1)%SMN;const r=Math.random;
  q.x=px+(r()-.5)*.3-S*.3;q.y=0.12;q.z=pz+(r()-.5)*.3-C*.3;q.vx=vwx*.45+(r()-.5)*1.6;q.vy=0.7+r()*1.1;q.vz=vwz*.45+(r()-.5)*1.6;q.age=0;q.life=.5+r()*.7;q.a0=.10*clamp((sp-7)/22,0,1);q.s0=.35+r()*.3;}}
// ---- scenery ----
const W3={};
function initWorld(){
 for(const [k,f] of [['tAsp','asphalt'],['tAspN','asphalt_n'],['tCrk','cracked'],['tCrkN','cracked_n'],['tWear','wear'],['tGr','grass'],['tGrN','grass_n'],['tCon','concrete']])loadT(f+'.webp',t=>{WU[k].value=t;todKey++;});
 makeRain();makeLamps();makeTunnel();makeBuildings();makeTrees();makeHills();makeGrass();makePotholes();
 W3.lamp=new THREE.SpotLight(0xffc780,0,30,1.15,0.6,2);scene.add(W3.lamp,W3.lamp.target);
 W3.pr=new THREE.WebGLRenderTarget(640,360,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});W3.pc=new THREE.PerspectiveCamera();WU.tPR.value=W3.pr.texture;
 const on=(id,f)=>$(id).addEventListener('click',e=>{e.preventDefault();e.currentTarget.blur();f();});
 on('rcBtn',()=>RC.toggle());on('wxBtn',()=>setRain(!WX.on));on('gfxBtn',()=>setGfx((GFX.level+1)%3,true));
 if(TOUCH||matchMedia('(pointer:coarse)').matches)['rcBtn','wxBtn','gfxBtn'].forEach(id=>$('tTop').appendChild($(id)));
 let lv=null;try{lv=localStorage.getItem('simflat.gfx');}catch(e){}
 setGfx(lv===null?(TOUCH?1:2):clamp(+lv||0,0,2),false);GFX.user=lv!==null;}
function setGfx(l,user){GFX.level=l;if(user){GFX.user=true;try{localStorage.setItem('simflat.gfx',l);}catch(e){}showNote('Graphics: '+['low','medium','high'][l]);}
 $('gfxBtn').textContent='GFX '+['LOW','MED','HIGH'][l];
 const pr=[1,1.5,2][l];renderer.setPixelRatio(Math.min(devicePixelRatio,TOUCH?Math.min(pr,1.5):pr));
 GFX.reflEvery=[4,2,1][l];liveRefl=!!reflRT&&(l===2||(l===1&&!TOUCH));GFX.planar=l===2;
 const sz=l===0?1024:2048;if(sun.shadow.mapSize.x!==sz){sun.shadow.mapSize.set(sz,sz);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
 if(W3.trees)W3.trees.geometry.instanceCount=Math.round(W3.trees.userData.n*[.45,.75,1][l]);
 if(W3.grass){W3.grass.geometry.instanceCount=[1,4500,11000][l];W3.grass.visible=l>0;}
 rainMesh.geometry.setDrawRange(0,[1800,3600,5200][l]*2);if(window.RC)RC.resize();}
const stdM=(c,o={},k='plain')=>worldPatch(new THREE.MeshStandardMaterial(Object.assign({color:new THREE.Color(c).convertSRGBToLinear(),roughness:.8},o)),k);
function inst(geo,mat,list){const m=new THREE.InstancedMesh(geo,mat,list.length),d=new THREE.Object3D();list.forEach((q,i)=>{d.position.set(q[0],q[1],q[2]);d.rotation.set(0,q[3]||0,0);d.scale.setScalar(q[4]||1);d.updateMatrix();m.setMatrixAt(i,d.matrix);});m.frustumCulled=false;scene.add(m);return m;}
const glowPts=[];
function makeLamps(){const L=[]; // [x, z, rotation]: heads hang 5 m in from the road edge line, matching lampE() in the shader
 for(let z=135;z<=1350;z+=45)if(z<TUN.z0-10||z>TUN.z1+10)L.push([69,z,Math.PI]);
 for(let a=-1260;a<=1260;a+=45){L.push([1402,a,Math.PI],[-1402,a,0],[a,1402,Math.PI/2],[a,-1402,-Math.PI/2]);}
 const pole=new THREE.CylinderGeometry(.06,.1,8.1,7),arm=new THREE.BoxGeometry(4,.07,.07),head=new THREE.BoxGeometry(.75,.09,.26);
 const steel=stdM(0x9a9fa3,{metalness:.35,roughness:.55});W3.lampHead=new THREE.MeshStandardMaterial({color:0x222222,emissive:0xffc98a,emissiveIntensity:0});
 pole.translate(0,4.05,0);arm.translate(2,8.12,0);head.translate(4.2,8.07,0);
 const at=L.map(q=>[q[0],0,q[1],q[2]]);inst(pole,steel,at);inst(arm,steel,at);inst(head,W3.lampHead,at);W3.lampPos=L.map(q=>[q[0]+Math.cos(q[2])*4.2,8,q[1]-Math.sin(q[2])*4.2]);
 W3.lampPos.forEach(q=>glowPts.push([q[0],7.95,q[2],1.0,.74,.42,2.6]));
 const el=[];for(let z=-1320;z<=1320;z+=60){if(Math.abs(z)<155)continue;el.push([-3.5+29,.12,z],[-3.5-29,.12,z],[z,.12,29],[z,.12,-29]);} // runway edge lights
 W3.edge=new THREE.MeshStandardMaterial({color:0x8a8d90,emissive:0xfff2d8,emissiveIntensity:0});const eg=new THREE.SphereGeometry(.11,8,6);inst(eg,W3.edge,el);el.forEach(q=>glowPts.push([q[0],.2,q[2],1,.93,.8,.7]));}
function makeTunnel(){const T=TUN,len=T.z1-T.z0,mz=(T.z0+T.z1)/2,wall=stdM(0xe6e4de,{},'concrete'),B=(w,h,d,x,y,z,m)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);scene.add(o);return o;};
 B(.6,T.h,len,T.x-T.hw-.3,T.h/2,mz,wall);B(.6,T.h,len,T.x+T.hw+.3,T.h/2,mz,wall);B(T.hw*2+1.2,.5,len,T.x,T.h+.25,mz,wall);
 for(const z of [T.z0-.3,T.z1+.3]){B(T.hw*2+6,2,.6,T.x,T.h+1,z,wall);B(3,T.h,.6,T.x-T.hw-1.5,T.h/2,z,wall);B(3,T.h,.6,T.x+T.hw+1.5,T.h/2,z,wall);}
 W3.tl=new THREE.MeshBasicMaterial({color:new THREE.Color(4.2,3.7,2.9)});const l=[];for(let z=T.z0+5;z<T.z1;z+=10)l.push([T.x-3,T.h-.06,z],[T.x+3,T.h-.06,z]);inst(new THREE.BoxGeometry(.28,.08,2.6),W3.tl,l);
 const st=stdM(0xd8d23a,{roughness:.6});[-1,1].forEach(sd=>B(.02,.16,len,T.x+sd*(T.hw-.01),1.0,mz,st));
 // grassed-over roof: flat top, two banks, concrete wing walls at the mouths
 const turf=stdM(0xffffff,{roughness:1,side:THREE.DoubleSide},'turf'),hw=T.hw+.6,H1=T.h+.62,poly=(pts,ix,m)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));g.setIndex(ix);g.computeVertexNormals();const o=new THREE.Mesh(g,m);o.position.set(T.x,0,0);scene.add(o);},a=T.z0,b=T.z1;
 poly([-hw,H1,a,hw,H1,a,hw,H1,b,-hw,H1,b],[0,3,2,0,2,1],turf);
 [-1,1].forEach(sd=>{poly([sd*hw,H1,a,sd*26,-.2,a,sd*26,-.2,b,sd*hw,H1,b],sd>0?[0,2,1,0,3,2]:[0,1,2,0,2,3],turf);
  for(const z of [a-.05,b+.05])poly([sd*hw,H1+.7,z,sd*26,-.2,z,sd*hw,-.2,z],[0,1,2],stdM(0xe6e4de,{side:THREE.DoubleSide},'concrete'));});}
function stripes(w,h,f){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t;}
function makeBuildings(){const R=seeded(11);
 const sheet=(r,g,b)=>stripes(512,512,(x,w,h)=>{for(let i=0;i<w;i++){const k=.80+.2*Math.sin(i/w*Math.PI*2*32);x.fillStyle=`rgb(${r*k|0},${g*k|0},${b*k|0})`;x.fillRect(i,0,1,h);}for(let i=0;i<240;i++){const px=R()*w,py=R()*h,l=30+R()*160;x.fillStyle=`rgba(${70+R()*30|0},${50+R()*20|0},35,${.03+R()*.07})`;x.fillRect(px,py,1+R()*5,l);}x.fillStyle='rgba(0,0,0,.25)';for(let y=0;y<h;y+=128)x.fillRect(0,y,w,2);});
 const arch=new THREE.Shape();arch.moveTo(-22,0);arch.lineTo(-22,6);for(let i=0;i<=20;i++){const a=Math.PI-i/20*Math.PI;arch.lineTo(22*Math.cos(a),6+6.5*Math.sin(a));}arch.lineTo(22,0);
 [[-262,-92,[150,158,160]],[-262,0,[120,136,128]],[-262,92,[164,160,148]]].forEach(([x,z,c])=>{const t=sheet(...c);t.repeat.set(.09,.09);const g=new THREE.ExtrudeGeometry(arch,{depth:58,bevelEnabled:false,curveSegments:1}),m=new THREE.Mesh(g,stdM(0xffffff,{map:t,roughness:.6,metalness:.25}));m.rotation.y=-Math.PI/2;m.position.set(x+22,0,z);m.castShadow=false;scene.add(m);
  const dt=stripes(512,256,(q,w,h)=>{q.fillStyle='#3b4246';q.fillRect(0,0,w,h);for(let i=0;i<8;i++){q.fillStyle=`rgb(${100+R()*18|0},${110+R()*16|0},${116+R()*14|0})`;q.fillRect(i*64+2,3,60,h-6);for(let j=0;j<3;j++){q.fillStyle=i%2?'#1c2226':'#232b30';q.fillRect(i*64+8+j*17,h*.12,14,h*.14);}q.fillStyle='rgba(0,0,0,.22)';q.fillRect(i*64+2,h*.5,60,2);}});
  const d=new THREE.Mesh(new THREE.PlaneGeometry(34,8.5),stdM(0xffffff,{map:dt,roughness:.65}));d.rotation.y=Math.PI/2;d.position.set(x+22.08,4.25,z);scene.add(d);});
 const cs=[[178,64,38],[52,92,128],[196,160,60],[88,108,84],[150,150,150]].map(c=>{const t=sheet(...c);t.repeat.set(1,1);return stdM(0xffffff,{map:t,roughness:.6,metalness:.2});});
 for(let i=0;i<13;i++){const m=new THREE.Mesh(new THREE.BoxGeometry(2.44,2.6,12.2),cs[i%5]);const st=i>8;m.position.set(-222+(st?(i-9)*3:i*3)%27,st?3.9:1.3,-168-(i%3)*.2);scene.add(m);}
 // control tower
 const con=stdM(0xdedcd6,{},'concrete'),gl=stdM(0x1a2a30,{roughness:.08,metalness:.6}),rf=stdM(0x55595c),TX=-236,TZ=152,add=(g,m,y)=>{const o=new THREE.Mesh(g,m);o.position.set(TX,y,TZ);scene.add(o);return o;};
 add(new THREE.BoxGeometry(14,4.2,10),con,2.1);add(new THREE.CylinderGeometry(3,3.3,17,10),con,8.5);add(new THREE.CylinderGeometry(5,3.2,1.6,10),con,17.6);add(new THREE.CylinderGeometry(5.6,4.7,3,10),gl,19.9);add(new THREE.CylinderGeometry(6,6,.5,10),rf,21.6);add(new THREE.CylinderGeometry(.06,.08,7,6),rf,25);}
function billb(count,place){const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3));g.setIndex([0,1,2,0,2,3]);
 const a=new Float32Array(count*4),b=new Float32Array(count*2);for(let i=0;i<count;i++){const q=place(i);a.set(q.slice(0,4),i*4);b.set(q.slice(4,6),i*2);}
 g.setAttribute('iA',new THREE.InstancedBufferAttribute(a,4));g.setAttribute('iB',new THREE.InstancedBufferAttribute(b,2));g.instanceCount=count;return g;}
function makeTrees(){const R=seeded(3),P=[];
 const put=(x,z,h)=>{const pine=R()<.3,k=pine?5+(R()*2|0):[0,0,1,2,2,3,4][R()*7|0];P.push([x,z,h*(pine?1.15:1)*(k===1||k===3?1.5:1),k,R(),R()]);};
 for(let i=0;i<1500;i++){const t=0,sd=i&3,o=1512+Math.pow(R(),1.6)*150,a=(R()*2-1)*1650;const c=gsN(a*.006+sd*9);if(c<.3&&R()<.8)continue;const q=[[o,a],[-o,a],[a,o],[a,-o]][sd];put(q[0],q[1],9+R()*8);} // belt outside the boundary wall
 for(let i=0;i<30;i++){let x,z,n=0;do{x=(R()*2-1)*1250;z=(R()*2-1)*1250;}while(n++<40&&(surfaceAt(x,z)<60||Math.hypot(x+240,z)<210||Math.abs(x-60)<75));const c=12+R()*26|0,sp=8+R()*26;for(let j=0;j<c;j++){const px=x+(R()+R()-1)*sp*1.6,pz=z+(R()+R()-1)*sp;if(surfaceAt(px,pz)>14)put(px,pz,7+R()*8);}} // copses in the grass
 for(let i=0;i<150;i++){const z=175+R()*1190;put(60+(R()<.5?-1:1)*(19+R()*16)+(z>TUN.z0-20&&z<TUN.z1+20?(R()<.5?-22:22):0),z,6+R()*6);} // avenue along the access road
 for(let i=P.length-1;i>0;i--){const j=R()*(i+1)|0;[P[i],P[j]]=[P[j],P[i]];}
 for(let i=P.length-1;i>=0;i--)if(surfaceAt(P[i][0],P[i][1])<4||(Math.abs(P[i][0]-60)<11&&P[i][1]>TUN.z0-5&&P[i][1]<TUN.z1+5))P.splice(i,1);
 const g=billb(P.length,i=>P[i]),u=Object.assign({tTree:{value:null}},WU,BU);
 loadT('trees.webp',t=>{t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;u.tTree.value=t;todKey++;});
 const m=new THREE.ShaderMaterial({side:THREE.DoubleSide,alphaToCoverage:true,uniforms:u,
  vertexShader:`attribute vec4 iA;attribute vec2 iB;varying vec3 vBW,vR;varying vec2 vU,vQ;varying float vT;void main(){vec3 c=vec3(iA.x,0.0,iA.y);vec3 f=vec3(viewMatrix[0][2],0.0,viewMatrix[2][2]);f=normalize(f+vec3(1e-4,0.0,0.0));
   vec3 to=cameraPosition-c;to.y=0.0;f=normalize(mix(f,normalize(to+vec3(1e-4)),0.7));vec3 r=vec3(f.z,0.0,-f.x);float fl=iB.x<0.5?-1.0:1.0;vQ=vec2(position.x*2.0*fl,position.y);vR=r;vT=iB.y;
   vec2 cell=vec2(mod(iA.w,4.0),1.0-floor(iA.w/4.0));vU=(cell+vec2(clamp(position.x*fl+0.5,0.004,0.996),clamp(position.y,0.004,0.996)))*vec2(0.25,0.5);
   vBW=c+r*position.x*iA.z*1.02+vec3(0.0,position.y*iA.z-0.12,0.0);gl_Position=projectionMatrix*viewMatrix*vec4(vBW,1.0);}`,
  fragmentShader:litFrag('uniform sampler2D tTree;varying vec3 vR;varying vec2 vU,vQ;varying float vT;',`vec4 t=texture2D(tTree,vU);float a=clamp((t.a-0.45)/max(fwidth(t.a),0.0001)+0.5,0.0,1.0);if(a<0.25)discard;
   vec3 toC=normalize(cameraPosition-vBW);vec3 n=normalize(vR*vQ.x*0.9+vec3(0.0,vQ.y*1.5-0.45,0.0)+toC*0.55);float sh=0.55+0.45*smoothstep(0.15,0.8,vQ.y);
   vec3 alb=pow(t.rgb,vec3(2.2))*mix(vec3(1.25,0.92,0.80),vec3(1.95,1.05,0.60),vT*vT)*(0.8+0.5*vT)*(0.45+0.55*smoothstep(0.0,0.35,vQ.y));`+OUT_LIT+'gl_FragColor.a=a;')});
 const o=new THREE.Mesh(g,m);o.frustumCulled=false;o.userData.n=P.length;scene.add(o);W3.trees=o;}
const gsN=x=>{const h=i=>{const v=Math.sin(i*127.1+3.7)*43758.5453;return v-Math.floor(v);},i=Math.floor(x),f=x-i,t=f*f*(3-2*f);return h(i)+(h(i+1)-h(i))*t;};
function makeHills(){const n=360,p=[],ix=[];for(let i=0;i<=n;i++){const a=i/n*Math.PI*2,q=i%n,h=26+95*Math.pow(gsN(q*.05)*.6+gsN(q*.17+40)*.28+gsN(q*.6+80)*.12,1.7),c=Math.sin(a)*3900,s_=Math.cos(a)*3900;p.push(c,-8,s_,c*1.09,h,s_*1.09);if(i<n){const k=i*2;ix.push(k,k+1,k+2,k+1,k+3,k+2);}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);
 const o=new THREE.Mesh(g,new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:Object.assign({},WU,BU),vertexShader:'varying vec3 vBW;void main(){vBW=(modelMatrix*vec4(position,1.0)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vBW,1.0);}',
  fragmentShader:litFrag(HASH_GLSL,'vec2 q=vec2(atan(vBW.x,vBW.z)*620.0,vBW.y*0.9);float k=gN(q*0.35)*0.6+gN(q*1.7)*0.4;vec3 n=normalize(vec3(-vBW.x*0.0002,0.9,-vBW.z*0.0002)),alb=mix(vec3(0.035,0.050,0.022),vec3(0.085,0.095,0.040),smoothstep(0.35,0.65,k));float sh=1.0;'+OUT_LIT)}));o.frustumCulled=false;scene.add(o);}
function makeGrass(){const R=seeded(9),N=11000,g=billb(N,()=>[R(),R(),R(),R(),R(),R()]);
 const t=stripes(128,128,(x,w,h)=>{x.clearRect(0,0,w,h);for(let i=0;i<46;i++){const b=12+R()*104,l=36+R()*88,k=(R()-.5)*50,v=90+R()*120|0;x.strokeStyle=`rgb(${v},${v},${v})`;x.lineWidth=2+R()*2.4;x.beginPath();x.moveTo(b,h);x.quadraticCurveTo(b+k*.2,h-l*.6,b+k,h-l);x.stroke();}});t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;
 const m=new THREE.ShaderMaterial({side:THREE.DoubleSide,alphaToCoverage:true,uniforms:Object.assign({tB:{value:t}},WU,BU),
  vertexShader:HASH_GLSL+LAYOUT_GLSL+`attribute vec4 iA;attribute vec2 iB;varying vec3 vBW;varying vec2 vU;varying vec3 vC;uniform float uTime;void main(){const float B=52.0;vec2 c=mod(iA.xy*B-cameraPosition.xz,B)-B*0.5+cameraPosition.xz;
   float sd=surfD(c),d=length(c-cameraPosition.xz),h=step(0.55,sd)*(1.0-smoothstep(17.0,25.5,d))*(0.10+0.17*iA.z*iA.z+0.10*gN(c*0.4));if(abs(c.x-60.0)<31.0&&c.y>484.0&&c.y<776.0)h=0.0;
   float a=iA.w*6.2832;vec3 r=vec3(cos(a),0.0,sin(a));vec3 p=vec3(c.x,0.0,c.y)+r*position.x*(0.34+0.2*iB.x)*step(0.001,h)+vec3(0.0,position.y*h,0.0);p.xz+=position.y*h*0.25*sin(uTime*1.7+c*0.6);
   vU=vec2(position.x+0.5,position.y);vBW=p;float n=gN(c*0.018+60.0);vC=mix(vec3(0.060,0.088,0.026),vec3(0.115,0.105,0.034),smoothstep(0.35,0.85,n)*0.8+0.3*iB.y);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0);}`,
  fragmentShader:litFrag('uniform sampler2D tB;varying vec2 vU;varying vec3 vC;','vec4 t=texture2D(tB,vU);if(t.a<0.4)discard;vec3 n=vec3(0.0,1.0,0.0),alb=vC*(0.35+1.1*vU.y)*(0.6+t.r*0.9)*(1.0-0.3*uWet);float sh=0.8;'+OUT_LIT+'gl_FragColor.a=smoothstep(0.4,0.6,t.a);')});
 const o=new THREE.Mesh(g,m);o.frustumCulled=false;scene.add(o);W3.grass=o;}
// potholes on the access and perimeter roads: decals here, a jolt for Realistic Cam in realcam.js (the vehicle physics ignores them)
const POT=[];
function makePotholes(){const R=seeded(21);for(let z=190;z<1370;z+=40+R()*75)if(z<TUN.z0-15||z>TUN.z1+15)POT.push([60+(R()<.5?-1:1)*(1.6+R()*3.4),z,.32+R()*.4]);
 for(let a=-1240;a<1240;a+=70+R()*130){const o=1392+(R()<.5?-1:1)*(1.6+R()*4);[[o,a],[-o,-a],[a,o],[-a,-o]].forEach(q=>{if(R()<.6)POT.push([q[0],q[1],.3+R()*.45]);});}
 const t=stripes(256,256,(x,w,h)=>{x.clearRect(0,0,w,h);const blob=(r,j)=>{x.beginPath();for(let i=0;i<=40;i++){const a=i/40*Math.PI*2,q=r*(1+j*(Math.sin(a*3+1)+.6*Math.sin(a*7)+.4*Math.sin(a*11+2)));x.lineTo(128+Math.cos(a)*q,128+Math.sin(a)*q);}x.closePath();};
  x.fillStyle='rgba(58,57,55,.55)';blob(108,.05);x.fill();x.fillStyle='rgb(24,23,22)';blob(88,.06);x.fill();x.save();x.translate(5,7);x.fillStyle='rgb(66,61,54)';blob(78,.06);x.fill();x.restore();blob(82,.06);x.clip();for(let i=0;i<900;i++){const v=36+R()*76|0;x.fillStyle=`rgb(${v+4},${v},${v-6})`;x.fillRect(40+R()*180,40+R()*180,2+R()*4,2+R()*4);}});
 const g=new THREE.PlaneGeometry(2.3,2.3);g.rotateX(-Math.PI/2);inst(g,stdM(0xffffff,{map:t,transparent:true,depthWrite:false,roughness:.95,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),POT.map(q=>[q[0],.006,q[1],q[2]*9,q[2]]));}
function makeGlowPts(){const n=glowPts.length,p=new Float32Array(n*3),c=new Float32Array(n*3),z=new Float32Array(n);glowPts.forEach((q,i)=>{p.set(q.slice(0,3),i*3);c.set(q.slice(3,6),i*3);z[i]=q[6];});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('aC',new THREE.BufferAttribute(c,3));g.setAttribute('aS',new THREE.BufferAttribute(z,1));
 const o=new THREE.Points(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uK:{value:0},uH:{value:600}},vertexShader:'attribute vec3 aC;attribute float aS;varying vec3 vC;uniform float uH;varying float vF;void main(){vec4 m=viewMatrix*vec4(position,1.0);vC=aC;float z=max(-m.z,0.5);vF=clamp(1.4-z/1500.0,0.1,1.0);gl_PointSize=clamp(aS*uH/z,2.5,220.0);gl_Position=projectionMatrix*m;}',
  fragmentShader:`uniform float uK;varying vec3 vC;varying float vF;void main(){float r=length(gl_PointCoord*2.0-1.0);if(r>1.0)discard;float g=pow(1.0-r,3.0)*0.35+exp(-r*r*60.0)*1.6;gl_FragColor=vec4(vC*g*uK*vF,1.0);
   #include <tonemapping_fragment>
   #include <encodings_fragment>
   }`}));o.frustumCulled=false;o.renderOrder=3;scene.add(o);W3.glow=o;}
// ---- cars: specular data, paint, tyres, underbody shadow, blurred wheels ----
function gltfLoader(){const l=new THREE.GLTFLoader();l.setMeshoptDecoder(MeshoptDecoder);l.register(parser=>{const N='KHR_materials_specular',ext=i=>{const m=parser.json.materials[i];return m.extensions&&m.extensions[N];}; // the bundled loader predates this extension: every model uses it
 return{name:N,getMaterialType:i=>ext(i)?THREE.MeshPhysicalMaterial:null,extendMaterialParams:(i,p)=>{const e=ext(i);if(e){const f=(e.specularFactor===undefined?1:e.specularFactor)*Math.max(...(e.specularColorFactor||[1,1,1]));p.reflectivity=Math.min(1,.5*Math.sqrt(Math.max(f,0)));}return Promise.resolve();}};});return l;}
function paintPatch(m,flake,dust){m.customProgramCacheKey=()=>'paint'+flake+'-'+dust;m.onBeforeCompile=sh=>{sh.uniforms.uBInv=WU.uBInv;sh.uniforms.uWet=WU.uWet;
 sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform mat4 uBInv;varying vec3 vBP;').replace('#include <project_vertex>','#include <project_vertex>\nvBP=(uBInv*modelMatrix*vec4(transformed,1.0)).xyz;');
 sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vBP;uniform float uWet;'+HASH_GLSL)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   {vec3 fq=vBP*620.0;float fd=1.0-smoothstep(0.35,1.6,max(length(dFdx(fq)),length(dFdy(fq))));if(fd>0.01){vec3 fi=floor(fq);normal=normalize(normal+(vec3(gH(fi.xy+fi.z*7.1),gH(fi.yz+fi.x*5.3),gH(fi.zx+fi.y*3.7))-0.5)*${(.34*flake).toFixed(3)}*fd);}}`)
  .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   float dst=clamp(smoothstep(0.62,0.10,vBP.y)*(0.35+0.9*gN(vBP.zy*vec2(3.0,7.0)+vBP.x))+0.05,0.0,1.0)*${dust.toFixed(2)}*(1.0-0.6*uWet);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.17,0.145,0.11),dst);roughnessFactor=mix(roughnessFactor,0.92,dst);`)
  .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n#ifdef CLEARCOAT\nmaterial.clearcoat*=1.0-0.9*dst;\n#endif');};m.needsUpdate=true;}
const CARMAT={m140:{paint:/^iBody1$/,flake:1,tyre:/^iTyres1$/,disc:/^iBreak1$/},m6:{paint:/^material$/,flake:0,tyre:/^tire$/,disc:/^rotor$/},a4c:{paint:/Paint_Material1$/,flake:.35},porsche:{paint:/^remap$/,flake:0,tyre:/^tyre$/,disc:/^brakes$/}};
const carParts={};
function tuneCar(k,root,wheels){const q=CARMAT[k],seen=new Set(),each=o=>{if(!o.isMesh)return;(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{if(seen.has(m))return;seen.add(m);
  if(q.paint.test(m.name)){m.clearcoat=1;m.clearcoatRoughness=.035;if(k==='m6'||k==='porsche'){m.metalness=0;m.roughness=.38;}if(k!=='m140'){m.reflectivity=.28;m.envMapIntensity=.75;}paintPatch(m,q.flake,.2);}
  else if(q.tyre&&q.tyre.test(m.name)){m.metalness=0;m.roughness=.88;m.envMapIntensity=.35;if(!m.map)m.color.setRGB(.022,.022,.023);if('reflectivity' in m)m.reflectivity=.4;}
  else if(q.disc&&q.disc.test(m.name)){m.metalness=.85;m.roughness=.36;}});};
 root.traverse(each);wheels.forEach(w=>w.g.traverse(each));carParts[k]={root,wheels,ao:null};}
const quad=(()=>{let S,C,M;return(mat,rt)=>{if(!S){S=new THREE.Scene();C=new THREE.OrthographicCamera(-1,1,1,-1,0,1);M=new THREE.Mesh(new THREE.PlaneGeometry(2,2));M.frustumCulled=false;S.add(M);}M.material=mat;const a=renderer.autoClear;renderer.autoClear=false;renderer.setRenderTarget(rt);renderer.render(S,C);renderer.autoClear=a;};})();
const QV='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
function bakeCar(k){const P=carParts[k],rt0=renderer.getRenderTarget(),tm=renderer.toneMapping,au=renderer.shadowMap.autoUpdate,cc=new THREE.Color(),ca=renderer.getClearAlpha();renderer.getClearColor(cc);
 renderer.toneMapping=THREE.NoToneMapping;renderer.shadowMap.autoUpdate=false;const S=new THREE.Scene(),hid=[],par=car.parent;
 try{
  // underbody occlusion: the car seen from below, darker the closer it is to the road, then blurred
  car.traverse(o=>{if((o.isSprite||o===blob||wheelAO.includes(o)||(o.userData&&o.userData.blur))&&o.visible){hid.push(o);o.visible=false;}});
  const cp=car.position.clone(),cr=car.rotation.y,br=body.rotation.clone(),bp=body.position.clone();car.position.set(0,0,0);car.rotation.y=0;body.rotation.set(0,0,0);body.position.set(0,0,0);S.add(car);
  S.overrideMaterial=new THREE.ShaderMaterial({side:THREE.DoubleSide,vertexShader:'varying float h;void main(){vec4 w=modelMatrix*vec4(position,1.0);h=w.y;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'varying float h;void main(){gl_FragColor=vec4(vec3(exp(-max(h,0.0)*2.4)),1.0);}'});
  const oc=new THREE.OrthographicCamera(-1.5,1.5,3.1,-3.1,0,3);oc.up.set(0,0,1);oc.position.set(0,-.05,0);oc.lookAt(0,1,0);oc.updateMatrixWorld();
  const mk=()=>new THREE.WebGLRenderTarget(128,256),A=mk(),B=mk(),D=mk();renderer.setClearColor(0,1);renderer.setRenderTarget(A);renderer.clear();renderer.render(S,oc);S.overrideMaterial.dispose();S.overrideMaterial=null;
  const bl=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:null},d:{value:new THREE.Vector2()}},vertexShader:QV,fragmentShader:'uniform sampler2D t;uniform vec2 d;varying vec2 vUv;void main(){float a=0.0,w=0.0;for(int i=-8;i<=8;i++){float k=exp(-float(i*i)/26.0);a+=texture2D(t,vUv+d*float(i)).g*k;w+=k;}gl_FragColor=vec4(vec3(a/w),1.0);}'});
  const pass=(a,b,x,y)=>{bl.uniforms.t.value=a.texture;bl.uniforms.d.value.set(x,y);quad(bl,b);};pass(A,B,.010,0);pass(B,D,0,.005);pass(D,B,.022,0);pass(B,A,0,.011);
  const cb=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{a:{value:D.texture},b:{value:A.texture}},vertexShader:QV,fragmentShader:'uniform sampler2D a,b;varying vec2 vUv;void main(){vec2 u=vec2(1.0-vUv.x,1.0-vUv.y);float k=texture2D(a,u).g*0.62+texture2D(b,u).g*0.42;vec2 e=smoothstep(vec2(0.0),vec2(0.10,0.05),vUv)*smoothstep(vec2(0.0),vec2(0.10,0.05),1.0-vUv);gl_FragColor=vec4(vec3(min(k,0.96)*e.x*e.y),1.0);}'});
  const F=mk();quad(cb,F);[A,B,D].forEach(r=>r.dispose());P.ao=F;P.mat=new THREE.MeshBasicMaterial({color:0,alphaMap:F.texture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  // wheels: a rotationally averaged picture of each wheel, faded in at speed so the spokes smear instead of strobing
  S.remove(car);const hl=new THREE.HemisphereLight(0xffffff,0x999999,2.6),dl=new THREE.DirectionalLight(0xffffff,1.2);S.add(hl,dl);
  P.wheels.forEach((w,i)=>{const sd=Math.sign(w.g.position.x)||1;S.add(w.sp);const q0=w.sp.quaternion.clone();w.sp.quaternion.set(0,0,0,1);w.sp.updateMatrixWorld(true);const bb=new THREE.Box3().setFromObject(w.sp),r=(bb.max.y-bb.min.y)/2;
   const c=new THREE.OrthographicCamera(-r,r,r,-r,0,3);c.position.set(sd*1.5,0,0);c.lookAt(0,0,0);c.updateMatrixWorld();dl.position.set(sd*2,2,1);
   const X=new THREE.WebGLRenderTarget(256,256,{type:THREE.HalfFloatType}),Y=new THREE.WebGLRenderTarget(256,256,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
   renderer.setClearColor(0,0);renderer.setRenderTarget(X);renderer.clear();renderer.render(S,c);
   const am=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:X.texture}},vertexShader:QV,fragmentShader:'uniform sampler2D t;varying vec2 vUv;void main(){vec2 p=vUv*2.0-1.0;vec4 a=vec4(0.0);for(int i=0;i<72;i++){float k=float(i)*0.0872665,c=cos(k),s=sin(k);vec4 q=texture2D(t,vec2(c*p.x-s*p.y,s*p.x+c*p.y)*0.5+0.5);a+=vec4(min(q.rgb,vec3(1.5))*q.a,q.a);}gl_FragColor=vec4(a.rgb/max(a.a,0.001),a.a/72.0*step(length(p),0.995));}'});quad(am,Y);am.dispose();X.dispose();
   const d=new THREE.Mesh(new THREE.CircleGeometry(r,40),worldless(new THREE.MeshStandardMaterial({map:Y.texture,transparent:true,depthWrite:false,roughness:.55,metalness:0})));d.rotation.y=sd*Math.PI/2;d.position.x=sd>0?bb.max.x+.003:bb.min.x-.003;d.renderOrder=1;d.visible=false;d.userData.blur=1;
   w.sp.quaternion.copy(q0);w.g.add(w.sp);w.g.add(d);w.blur=d;});
  car.position.copy(cp);car.rotation.y=cr;body.rotation.copy(br);body.position.copy(bp);
 }catch(e){console.warn('car bake failed',e);P.ao=P.ao||false;P.wheels.forEach(w=>{if(w.sp.parent!==w.g)w.g.add(w.sp);});}
 par.add(car);hid.forEach(o=>o.visible=true);renderer.setClearColor(cc,ca);renderer.setRenderTarget(rt0);renderer.toneMapping=tm;renderer.shadowMap.autoUpdate=au;}
const worldless=m=>m;
const blobMat0={m:null};
function worldCapture(on){[rainMesh,W3.grass].forEach(o=>{if(o){if(on){o.userData.v=o.visible;o.visible=false;}else o.visible=o.userData.v;}});}
const slow={t:0,n:0,g:0};
function worldFrame(fd){
 if(!W3.glow)makeGlowPts();
 WU.uTime.value=(WU.uTime.value+fd)%1000;WU.uBInv.value.copy(body.matrixWorld).invert();
 if(skyMix<1){skyMix=Math.min(1,skyMix+fd/1.6);todKey++;}WU.uSkyMix.value=skyMix*skyMix*(3-2*skyMix);
 // weather eases in and out; the road dries more slowly than the rain stops
 const r0=WX.rain,w0=WX.wet;if(WX.on&&!WU.tSkyR.value&&!W3.rq){W3.rq=1;skyLoad('rain',t=>WU.tSkyR.value=t);}
 const go=WX.on&&WU.tSkyR.value?1:0;WX.rain+=clamp(go-WX.rain,-fd/3,fd/3);WX.wet+=clamp((go||WX.rain>.3?1:0)-WX.wet,-fd/20,fd/5);if(r0!==WX.rain||w0!==WX.wet)applyTod();
 rainMesh.visible=WX.rain>.02;if(rainMesh.visible){const S=Math.sin(s.psi),C=Math.cos(s.psi),k=RC.w>0||camMode===0?1:0;rainMesh.material.uniforms.uV.value.set((s.u*S+s.v*C)*k,0,(s.u*C-s.v*S)*k);}
 const lk=WU.uLampK.value;W3.lampHead.emissiveIntensity=lk*14;W3.edge.emissiveIntensity=lk*3;W3.glow.visible=lk>.02;W3.glow.material.uniforms.uK.value=lk;W3.glow.material.uniforms.uH.value=renderer.domElement.height/(2*Math.tan(cam.fov*Math.PI/360));
 // the nearest street lamp lights the car
 if(lk>.02){let b=null,bd=1e9;for(const q of W3.lampPos){const d=(q[0]-s.X)**2+(q[2]-s.Z)**2;if(d<bd){bd=d;b=q;}}W3.lamp.position.set(...b);W3.lamp.target.position.set(b[0],0,b[2]);W3.lamp.intensity=bd<900?lk*150*clamp((900-bd)/500,0,1):0;}else W3.lamp.intensity=0;
 const k=MODE_LIST[modeI],P=carParts[k];
 if(P&&P.ao===null&&activeWheels===P.wheels)bakeCar(k);
 if(P&&P.ao&&activeWheels===P.wheels){if(!blobMat0.m)blobMat0.m=blob.material;blob.material=P.mat;blob.scale.set(1,6.2/5.8,1);wheelAO.forEach(m=>m.visible=false);
  P.wheels.forEach((w,i)=>{if(!w.blur)return;const o=clamp((Math.abs(W[i].w)-24)/42,0,1)*.93;w.blur.visible=o>.02;w.blur.material.opacity=o;});}
 else if(blobMat0.m){blob.material=blobMat0.m;wheelAO.forEach(m=>m.visible=true);}
 // wet road: one mirrored view of the scene (high quality only; lower settings reflect the sky photo)
 const pl=GFX.planar&&WX.wet>.03;WU.uPR.value=pl?1:0;
 if(pl){const c=W3.pc,f=new THREE.Vector3(),u=new THREE.Vector3();cam.updateMatrixWorld();cam.getWorldDirection(f);u.set(0,1,0).applyQuaternion(cam.quaternion);
  c.position.set(cam.position.x,-cam.position.y,cam.position.z);c.up.set(u.x,-u.y,u.z);c.lookAt(cam.position.x+f.x,-(cam.position.y+f.y),cam.position.z+f.z);c.projectionMatrix.copy(cam.projectionMatrix);c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);c.updateMatrixWorld();c.matrixWorldInverse.copy(c.matrixWorld).invert();
  WU.uPM.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);const tm=renderer.toneMapping,au=renderer.shadowMap.autoUpdate,hd=[ground,blob,skMesh,smoke,rainMesh,W3.grass].map(o=>[o,o.visible]);hd.forEach(h=>h[0].visible=false);
  renderer.toneMapping=THREE.NoToneMapping;renderer.shadowMap.autoUpdate=false;WU.uPR.value=0;WU.tPR.value=null;const gk=W3.glow.material.uniforms.uK;gk.value*=16;renderer.setRenderTarget(W3.pr);renderer.render(scene,c);renderer.setRenderTarget(null);gk.value/=16;WU.tPR.value=W3.pr.texture;WU.uPR.value=1;renderer.toneMapping=tm;renderer.shadowMap.autoUpdate=au;hd.forEach(h=>h[0].visible=h[1]);}
 // step the quality down by itself if the frame rate stays low, unless a level was picked by hand
 if(!GFX.user&&GFX.level>0){slow.g+=fd;if(slow.g>8){slow.t+=fd;slow.n++;if(slow.t>4){if(slow.n/slow.t<27){setGfx(GFX.level-1,false);showNote('Graphics lowered to '+['low','medium'][GFX.level]+' to keep it smooth');slow.g=0;}slow.t=slow.n=0;}}}
}
