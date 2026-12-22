// SIMFLATTC Realistic Cam: a gap-cam - a wide-angle camera on a short pole clamped to the boot, looking forward over the car (the pole itself is
// invisible, as in 360-camera footage) - recorded through a simulated automotive camera.
// It only READS the vehicle state. The normal camera keeps running underneath, so switching off always returns to exactly where it would have been.
// Every strength below can be changed live from the browser console, e.g.  RC.cfg.noise = 0.5
'use strict';
window.RC=(()=>{
const cfg={hfov:128,tilt:-17,          // horizontal field of view (16:9) and downward tilt, degrees
 back:1.30,up:.47,                      // pole: metres behind the tail and above the roof (or rear wing, whichever is higher)
 bend:1,fringe:1,softEdge:1,vignette:1, // lens: wide-angle bend (0 = straight lines, 1 = 360-camera look), colour fringing, corner softness, corner darkening
 noise:1,compress:1,sharpen:1,glare:1, // sensor noise, video compression, sharpening, veiling glare
 blur:1,rolling:1,readout:1/62,        // motion blur, rolling shutter, sensor read-out time (s)
 ev:0,brighten:1.7,darken:.5,          // exposure offset (stops); seconds to adapt when the scene gets darker / brighter
 mount:1,lens:1};                      // mount movement, water and dirt on the glass
const CYL={m140:6,m6:8,a4c:4,porsche:6}; // engine firing pulses reach the mount
const st={on:false,t:0,w:0,ok:null};
const D2=Math.PI/180,smooth=x=>x*x*x*(x*(x*6-15)+10);
// ---------- mount dynamics, stepped with the physics at 240 Hz ----------
// The pole is clamped to the real body transform (heave, pitch, roll from the suspension). On top of that it flexes as a damped spring driven by the
// actual acceleration of the mounting point, and the road surface under the rear axle (joints, texture, grass, potholes) shakes it in proportion to speed.
const N=()=>({ry:0,rv:0,p:0,pv:0,y:0,yv:0,o:0,ov:0});
let D=N(),P=N(),ref=null,pu=0,pv=0,pr=0,phz=0,ph=0,pdh=0,pt=0,pdt=0,eng=0,jx=0,jz=0,potHit=-1;const hist=[];
const vn=(x,y)=>{const h=(i,j)=>{const v=Math.sin(i*127.1+j*311.7)*43758.5453;return v-Math.floor(v);},i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,a=f*f*(3-2*f),b=g*g*(3-2*g);return (h(i,j)*(1-a)+h(i+1,j)*a)*(1-b)+(h(i,j+1)*(1-a)+h(i+1,j+1)*a)*b-.5;};
const road=(x,z,soft)=>.012*vn(x/13,z/13)+.005*vn(x/3.7+9,z/3.7)+.0022*vn(x/1.25,z/1.25+5)+(soft?.05*vn(x/4.2,z/4.2+3)+.016*vn(x/1.1+7,z/1.1):0);
function step(dt){
 if(!st.on&&st.t<=0){ref=null;return;}
 P=Object.assign(P,D);
 const S=Math.sin(s.psi),C=Math.cos(s.psi),fx=s.X-B_*S,fz=s.Z-B_*C,soft=surfaceAt(fx,fz)>.4,hl=road(fx+TR/2*C,fz-TR/2*S,soft),hr=road(fx-TR/2*C,fz+TR/2*S,soft),h=(hl+hr)/2;
 if(ref!==s){ref=s;D=N();P=N();pu=s.u;pv=s.v;pr=s.r;phz=s.hzV;ph=h;pdh=0;pt=hl-hr;pdt=0;jx=Math.floor((fx-5)/10);jz=Math.floor(fz/10);hist.length=0;st.cut=true;} // new run or respawn
 const du=s.u-pu,dv=s.v-pv,m=mReady?mp.z:-CR,sp=Math.hypot(s.u,s.v),lim=(v,a)=>clamp(v,-a,a),wn=2*Math.PI*6.5,z2=2*.17*wn;pu=s.u;pv=s.v;
 // ride: the body follows the road through each car's own spring rate and damping
 const dh=lim((h-ph)/dt,1.6),ddh=lim((dh-pdh)/dt,260);ph=h;pdh=dh;const ra=WN*WN*(h-D.ry)+2*ZT*WN*(dh-D.rv);D.rv+=ra*dt;D.ry+=D.rv*dt;
 const dt1=lim((hl-hr-pt)/dt,1.6),ddt=lim((dt1-pdt)/dt,260);pt=hl-hr;pdt=dt1;  // left / right difference twists the bracket
 let az=lim((s.hzV-phz)/dt,60)+ra+ddh*1.5;phz=s.hzV;
 eng+=s.rpm/60*CYL[MODE_LIST[modeI]]/2*dt*2*Math.PI;az+=Math.sin(eng)*(.5+1.1*s.thr)*(s.rpm<1400?1.3:.8); // engine firing pulses
 const ax=lim(du/dt-s.r*s.v,40),ay=lim(dv/dt+s.r*s.u+(s.r-pr)/dt*m,40);pr=s.r;
 // paving joints every 10 m and potholes: a short kick when the rear axle crosses one
 const cx=Math.floor((fx-5)/10),cz=Math.floor(fz/10);if((cx!==jx||cz!==jz)&&!soft)D.pv+=.0010*Math.min(sp,45)*.8;jx=cx;jz=cz;
 let hit=-1;for(let i=0;i<POT.length;i++){const q=POT[i];if(Math.abs(q[1]-fz)<2&&Math.abs(q[0]-fx)<2){const lx=(q[0]-fx)*C-(q[1]-fz)*S,lz=(q[0]-fx)*S+(q[1]-fz)*C;if(Math.abs(lz)<q[2]&&Math.min(Math.abs(lx-TR/2),Math.abs(lx+TR/2))<q[2]+.1){hit=i;if(potHit!==i&&sp>1.5){const k=Math.min(sp,28)*q[2];D.pv-=.055*k;D.ov+=.045*k*Math.sign(lx);D.rv-=.018*k;}}}}potHit=hit;
 // impacts: anything the tyres cannot produce in one step is a collision
 const imp=Math.hypot(du,dv);if(imp>.45&&sp+imp>1){D.pv+=clamp(-du*.30,-4.5,4.5);D.yv+=clamp(dv*.25,-3,3);D.ov+=clamp((dv||du*.2)*.30,-3.5,3.5);D.rv+=clamp(imp*.02,0,.35);}
 D.pv+=(-wn*wn*D.p-z2*D.pv+az*.85+ax*.55)*dt;D.p+=D.pv*dt;                     // nose lifts with drive, dips with braking
 D.ov+=(-wn*wn*D.o-z2*D.ov+ay*.55+ddt*.8)*dt;D.o+=D.ov*dt;D.yv+=(-wn*wn*D.y-z2*D.yv-ay*.35)*dt;D.y+=D.yv*dt;
 hist.unshift(s.psi+D.y*cfg.mount,-s.pitch+D.p*cfg.mount,s.roll+D.o*cfg.mount);if(hist.length>27)hist.length=27;
}
// ---------- mounting point: measured on the real bodywork (tail, roof line, rear wing) ----------
const mounts={},mp=new THREE.Vector3(),mt=new THREE.Vector3();let mReady=false;const FAR=new THREE.Vector3(0,1.9,-3.4);
function mountOf(k){const P0=carParts[k];let q=mounts[k];
 if(!q){if(!P0||activeWheels!==P0.wheels)return FAR;
  car.updateMatrixWorld(true);const r=new THREE.Raycaster(),B=body.matrixWorld,inv=B.clone().invert(),cast=(x,y,z,dx,dy,dz)=>{r.set(new THREE.Vector3(x,y,z).applyMatrix4(B),new THREE.Vector3(dx,dy,dz).transformDirection(B));const h=r.intersectObject(P0.root,true)[0];return h?h.point.clone().applyMatrix4(inv):null;};
  let tail=9,top=0;for(const x of [0,.3])for(const y of [.4,.55,.7,.85]){const h=cast(x,y,-6,0,0,1);if(h)tail=Math.min(tail,h.z);}
  if(!(tail<-.8&&tail>-3.6))tail=-CR;
  for(let z=tail-.35;z<.9;z+=.08)for(const x of [.12,.45]){const h=cast(x,4,z,0,-1,0);if(h)top=Math.max(top,h.y);}
  q=mounts[k]={tail,top:clamp(top||1.4,1.1,1.75)};}
 return mt.set(0,q.top+cfg.up,q.tail-cfg.back);}
const q1=new THREE.Quaternion(),q2=new THREE.Quaternion(),qB=new THREE.Quaternion(),qY=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI),v1=new THREE.Vector3(),v2=new THREE.Vector3(),eu=new THREE.Euler();
let alpha=0,lensK=0;const lensO=new THREE.Vector2(1,1);const VP=new THREE.Matrix4(),VP0=new THREE.Matrix4(),IVP=new THREE.Matrix4(),lastP=new THREE.Vector3();
function camera(fd,a){alpha=a;
 st.t=clamp(st.t+(st.on?fd/1.25:-fd/1.0),0,1);
 st.w=st.t<=0?0:Math.max(.0001,smooth(clamp((st.t-.30)/.70,0,1)));document.body.classList.toggle('rcam',st.w>.5);
 if(st.t<=0){st.drops=0;return;}
 const e=smooth(st.t),L=(k)=>(P[k]+(D[k]-P[k])*a)*cfg.mount;
 body.updateWorldMatrix(true,false);const M0=mountOf(MODE_LIST[modeI]);if(!mReady){mp.copy(M0);mReady=true;}mp.lerp(M0,1-Math.exp(-fd*7));
 // lens pose: body transform, then bracket flex in the camera's own axes
 v1.copy(mp);v1.x+=L('o')*1.1;v1.y+=L('p')*.5;v1.z+=L('p')*.9;v1.applyMatrix4(body.matrixWorld);v1.y+=L('ry');v1.x=clamp(v1.x,-1497,1497);v1.z=clamp(v1.z,-1497,1497);body.getWorldQuaternion(qB);
 q1.copy(qB).multiply(qY).multiply(q2.setFromEuler(eu.set(cfg.tilt*D2+L('p'),L('y'),-L('o'),'YXZ')));
 // lens: O = half-size of the picture on a stereographic (360-camera) image plane; the scene is rendered wide enough to cover its corners
 const oy=clamp(2*Math.tan(cfg.hfov*D2/4)/1.7778*Math.sqrt(1.7778/Math.min(cam.aspect,2.4)),.52,1.05),by=Math.tan(cam.fov*D2/2),Oy=by+(oy-by)*e;lensK=cfg.bend*st.w;lensO.set(Oy*cam.aspect,Oy);
 const vf=2*Math.atan(Oy/(1-lensK*Math.min(lensO.lengthSq(),3.2)/4))/D2;
 if(e<1){ // swing round the side of the car (never through it) from wherever the normal camera is
  const c=Math.cos(V.psi),n=Math.sin(V.psi),loc=p=>{const x=p.x-V.X,z=p.z-V.Z;return[x*c-z*n,x*n+z*c];},A=loc(cam.position),B=loc(v1),ra=Math.max(Math.hypot(...A),.01),rb=Math.hypot(...B),a0=Math.atan2(A[0],A[1]),a1=Math.atan2(B[0],B[1]);
  let da=a1-a0;da=Math.atan2(Math.sin(da),Math.cos(da));
  const an=a0+da*e,side=Math.abs(Math.sin(an)),r=Math.max(ra+(rb-ra)*e,side>.25&&e<.97?2.4:0),lx=Math.sin(an)*r,lz=Math.cos(an)*r,ty=cam.position.y+(v1.y-cam.position.y)*e;
  v2.set(V.X+lx*c+lz*n,Math.max(ty,.3),V.Z-lx*n+lz*c);if(e>.97)v2.lerp(v1,(e-.97)/.03);
  cam.quaternion.slerp(q1,smooth(clamp((st.t-.12)/.88,0,1)));cam.position.copy(v2);}
 else{cam.position.copy(v1);cam.quaternion.copy(q1);}
 cam.fov=vf;
 cam.updateProjectionMatrix();cam.updateMatrixWorld();cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
 lens(fd);
}
// ---------- water and dirt on the glass ----------
const ND=110,dr=[];let rainAcc=0,dust=0,mud=0,film=0,dropGeo,dropPts,dropScene,dropCam;
const dA=new Float32Array(ND*3),dR=new Float32Array(ND);
function wipe(){dust=mud=film=0;dr.length=0;}
function lens(fd){const sp=Math.hypot(s.u,s.v),S=Math.sin(s.psi),C=Math.cos(s.psi),grass=surfaceAt(s.X+A_*S,s.Z+A_*C)>.3,cover=tunnelAt(s.X,s.Z)?0:1;
 const wetness=WX.wet,rain=WX.rain*cover,k=cfg.lens;
 dust=clamp(dust+sp*fd*((grass?.0011:.000025)*(1-wetness))-rain*fd*.010,0,1);               // dry: dust builds with distance, quickly on grass, slowly on tarmac; rain rinses it
 mud=clamp(mud+(grass&&wetness>.2&&sp>3?sp*fd*.0006*wetness:0)-rain*fd*.003,0,1);          // wet grass throws mud
 film+=(clamp(rain*.8+wetness*clamp(sp/30,0,1)*.35,0,1)-film)*(1-Math.exp(-fd*.8));
 rainAcc+=fd*(rain*(3+sp*.55)+(cover?wetness*sp*.05:0))*k;while(rainAcc>=1){rainAcc-=1;const b=Math.random();if(dr.length<ND)dr.push({x:Math.random(),y:Math.random(),r:.006+.020*b*b*b+.004*Math.random(),vx:0,vy:0,j:Math.random()*9,life:4+Math.random()*9});}
 const asp=cam.aspect;for(let i=dr.length-1;i>=0;i--){const d=dr[i];d.life-=fd*(cover?1-.6*WX.rain:1.4);if(d.life<.8)d.r*=Math.exp(-fd*2);
  // gravity pulls big drops down, airflow at speed pushes them up and outward, cornering drags them sideways
  const big=clamp((d.r-.012)/.016,0,1),air=clamp((sp-9)/35,0,1),gx=(d.x-.5)*2.2*air-s.ayp*.012,gy=-.55*(1-air)+(1.0+(d.y-.5)*1.2)*air;
  d.vx+=(gx*big*.5-d.vx)*fd*4;d.vy+=(gy*big*.5*(.6+.4*Math.sin(d.j+=fd*5))-d.vy)*fd*4;d.x+=d.vx*fd/asp*1.6;d.y+=d.vy*fd;
  for(let j=i-1;j>=0&&big>.1;j--){const o=dr[j];if(Math.hypot((o.x-d.x)*asp,o.y-d.y)<(o.r+d.r)*.8){d.r=Math.min(.036,Math.cbrt(d.r**3+o.r**3));dr.splice(j,1);i--;}}
  if(d.life<=0||d.r<.003||d.x<-.05||d.x>1.05||d.y<-.05||d.y>1.05)dr.splice(i,1);}
}
const tunnelAt=(x,z)=>Math.abs(x-TUN.x)<TUN.hw+.6&&z>TUN.z0&&z<TUN.z1;
// ---------- image pipeline ----------
const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
const mk=(u,f)=>new THREE.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:u,vertexShader:VS,fragmentShader:'precision highp float;varying vec2 vUv;\n'+f});
const U=v=>({value:v});let rt=null,M=null,adI=0,snap=true,frame=0;
function build(){
 const down=mk({t:U(null),px:U(new THREE.Vector2()),cl:U(1e4)},`uniform sampler2D t;uniform vec2 px;uniform float cl;vec3 g(vec2 o){vec3 c=min(texture2D(t,vUv+px*o).rgb,vec3(cl));return c;}
  void main(){vec3 c=g(vec2(-1.0,-1.0))+g(vec2(1.0,-1.0))+g(vec2(-1.0,1.0))+g(vec2(1.0,1.0));gl_FragColor=vec4(max(c*0.25,vec3(0.0)),1.0);}`);
 const up=mk({t:U(null),b:U(null),px:U(new THREE.Vector2()),k:U(.6)},`uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec3 c=texture2D(t,vUv).rgb*4.0;
  c+=(texture2D(t,vUv+px*vec2(1.0,0.0)).rgb+texture2D(t,vUv-px*vec2(1.0,0.0)).rgb+texture2D(t,vUv+px*vec2(0.0,1.0)).rgb+texture2D(t,vUv-px*vec2(0.0,1.0)).rgb)*2.0;
  c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1.0,-1.0)).rgb+texture2D(t,vUv+px*vec2(-1.0,1.0)).rgb;gl_FragColor=vec4(mix(texture2D(b,vUv).rgb,c/16.0,k),1.0);}`);
 // light meter: road-weighted average of the picture, eased toward its target on the GPU (no read-back). r: log2 brightness, g/b: white-balance gains
 const meter=mk({t:U(null),p:U(null),fd:U(0),snap:U(1),tb:U(1),td:U(1)},`uniform sampler2D t,p;uniform float fd,snap,tb,td;void main(){float a=0.0,w=0.0;vec3 m=vec3(0.0);
  for(int y=0;y<8;y++)for(int x=0;x<12;x++){vec2 u=(vec2(float(x),float(y))+0.5)/vec2(12.0,8.0);float k=mix(1.0,0.35,abs(u.x-0.5)*2.0)*(u.y>0.55?0.45:1.0);vec3 c=texture2D(t,u).rgb;float l=dot(c,vec3(0.2126,0.7152,0.0722));a+=log2(max(l,0.0004))*k;m+=c/(l+0.02)*k;w+=k;}
  a/=w;m/=w;vec4 q=texture2D(p,vec2(0.5));float d=a-q.r;float tau=d>0.0?td:tb;float rate=(1.0-exp(-fd/tau))*mix(0.12,1.0,smoothstep(0.06,0.45,abs(d)));
  vec2 wb=clamp(pow(vec2(m.g/max(m.r,0.01),m.g/max(m.b,0.01)),vec2(0.55)),vec2(0.74),vec2(1.34));
  gl_FragColor=snap>0.5?vec4(a,wb,1.0):vec4(q.r+d*rate,mix(q.gb,wb,1.0-exp(-fd/2.6)),1.0);}`);
 // optics + sensor
 const optic=mk({t:U(null),dep:U(null),gl:U(null),ad:U(null),dirtT:U(null),drop:U(null),w:U(0),inv:U(IVP),pvp:U(VP0),eye:U(new THREE.Vector3()),fdI:U(60),rs:U([0,1,2,3,4].map(()=>new THREE.Vector3())),fv:U(new THREE.Vector2()),asp:U(1.7),
  kk:U(0),O:U(lensO),S:U(new THREE.Vector2(1,1)),cb:U(new THREE.Matrix4()),cz:U(new THREE.Vector2(-3,3)),fr:U(1),se:U(1),vg:U(1),nz:U(1),gk:U(1),bk:U(1),ev:U(0),seed:U(0),dust:U(0),mud:U(0),film:U(0),wet:U(0),expo:U(1),px:U(new THREE.Vector2()),taps:U(8),dbg:U(0)},`
  uniform sampler2D t,dep,gl,ad,dirtT,drop;uniform mat4 inv,pvp;uniform vec3 eye,rs[5];uniform vec2 fv,px,O,S,cz;uniform mat4 cb;uniform float w,fdI,asp,kk,fr,se,vg,nz,gk,bk,ev,seed,dust,mud,film,wet,expo,taps,dbg;
  float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  vec3 h3(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
  vec3 aces(vec3 c){c*=expo/0.6;c=mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777)*c;vec3 a=c*(c+0.0245786)-0.000090537,b=c*(0.983729*c+0.4329510)+0.238081;c=a/b;
   return clamp(mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602)*c,0.0,1.0);}
  vec3 enc(vec3 c){return mix(pow(c,vec3(0.41666))*1.055-0.055,c*12.92,vec3(lessThanEqual(c,vec3(0.0031308))));}
  float onCar(vec2 u){vec4 p=inv*vec4(vec3(u,texture2D(dep,u).r)*2.0-1.0,1.0);vec3 l=(cb*vec4(p.xyz/p.w,1.0)).xyz;return step(abs(l.x),1.16)*step(cz.x,l.z)*step(l.z,cz.y)*step(0.05,l.y)*step(l.y,1.9);}
  void main(){
   vec4 A=texture2D(ad,vec2(0.5));float gain=clamp(pow(0.20/max(exp2(A.r),0.0002),0.76)*exp2(ev),0.16,12.0),dark=smoothstep(1.6,11.0,gain);
   // wide-angle projection of a 360 camera: straight lines near the edge bend, but the car keeps its shape instead of stretching
   vec2 c=vUv-0.5,r2=c*vec2(asp,1.0);float rr=dot(r2,r2),rc=(asp*asp+1.0)*0.25,q=rr/rc;vec2 sp=c*2.0*O;vec2 uv=0.5+0.5*sp/(1.0-kk*min(dot(sp,sp),3.2)*0.25)/S;
   // rolling shutter: rows are read top to bottom, each with the camera angle of that instant (from the 240 Hz mount motion)
   float rt=clamp(vUv.y,0.0,1.0)*4.0;int ri=int(min(floor(rt),3.0));vec3 ro=vec3(0.0);for(int i=0;i<4;i++)if(i==ri)ro=mix(rs[i],rs[i+1],rt-float(i));ro*=w;
   uv+=vec2(-ro.x,ro.y)*fv;uv+=vec2(-(uv.y-0.5)/asp,(uv.x-0.5)*asp)*ro.z;
   // water on the glass bends the picture
   vec4 dw=vec4(0.5,0.5,0.0,0.0);float cov=0.0;if(wet>0.5){dw=texture2D(drop,vUv);cov=dw.b*w;uv-=(dw.rg*2.0-1.0)*0.085*cov;uv.y+=(sin(vUv.x*90.0+sin(vUv.y*23.0)*2.0)*0.5+sin(vUv.x*37.0+vUv.y*11.0))*0.0011*film*w;}
   uv=clamp(uv,vec2(0.001),vec2(0.999));
   // motion blur over the shutter time: 1/220 s in daylight, down to 1/45 s in the dark, like a real auto shutter
   float z=texture2D(dep,uv).r;vec4 wp=inv*vec4(vec3(uv,z)*2.0-1.0,1.0);wp/=wp.w;vec4 pp=pvp*vec4(wp.xyz,1.0);vec2 vel=pp.w>0.05?(uv-(pp.xy/pp.w*0.5+0.5)):vec2(0.0);
   float me=onCar(uv);if(me>0.5)vel=vec2(0.0);                              // the car travels with the camera, so it stays sharp while the road streaks
   vel*=fdI*mix(1.0/220.0,1.0/45.0,dark)*bk*w;float vl=length(vel*vec2(asp,1.0));vel*=min(1.0,0.055/max(vl,1e-5));
   float jt=h1(gl_FragCoord.xy+seed*61.0)-0.5;vec2 soft=px*(0.55+q*q*1.6*se)*w;vec3 col=vec3(0.0);float n=0.0;
   for(int i=0;i<10;i++){if(float(i)>=taps)break;float f=(float(i)+0.5+jt)/taps-0.5,a=float(i)*2.4;vec2 su=uv+vel*f+soft*vec2(cos(a),sin(a));float k=me<0.5&&vl>0.0008?1.0-onCar(su)*0.999:1.0;col+=min(texture2D(t,su).rgb,vec3(220.0))*k;n+=k;}col/=n;
   vec2 ca=c*q*0.0026*fr*w;col.r+=texture2D(t,uv+ca).r-texture2D(t,uv).r;col.b+=texture2D(t,uv-ca).b-texture2D(t,uv).b;col=max(col,vec3(0.0));
   vec3 raw=col,vb=texture2D(gl,uv).rgb;
   // dirt and glare: scattering lifts the blacks around bright light; dirt also blocks a little
   vec4 dt=texture2D(dirtT,vUv);float du=smoothstep(1.02-dust*0.9,1.30-dust*0.6,dt.r)*0.75*step(0.004,dust),mu=smoothstep(1.02-mud*0.72,1.38-mud*0.62,dt.g)*step(0.01,mud);
   col=mix(col,vb,clamp((0.030+0.05*film)*gk+du*0.40+cov*0.42,0.0,0.85));col*=1.0-0.20*du;col=mix(col,vb*vec3(0.27,0.21,0.15),mu*0.80);
   col*=1.0-0.35*cov*smoothstep(0.55,1.0,length(dw.rg*2.0-1.0));
   col*=mix(1.0,pow(1.0/(1.0+0.42*q),2.0)*1.06,0.72*vg*w);
   // sensor: white balance, exposure, shot + read noise that grows with gain, then clipping with a short shoulder
   vec3 e=col*vec3(A.g,1.0,A.b)*gain;float lum=dot(e,vec3(0.2126,0.7152,0.0722));
   vec2 np=floor(gl_FragCoord.xy);vec3 r1=h3(np+seed*vec2(113.0,71.0)),rb=h3(floor(np*0.5)+seed*vec2(37.0,91.0)+300.0),r3=h3(np.yx+seed*vec2(17.0,53.0)+900.0);
   float g1=(r1.x+r1.y+r3.x+r3.y-2.0)*1.7;vec3 gc=(rb+r3.zxy-1.0)*2.4;float sg=sqrt(0.00009*max(lum,0.0)*gain+0.00000050*gain*gain)*nz;
   e+=sg*(vec3(g1)*0.85+gc*(0.16+0.24*dark));e=max(e+0.0016,vec3(0.0));
   vec3 hi=0.66+0.34*(1.0-exp(-(e-0.66)/0.42));e=mix(e,hi,step(vec3(0.66),e));
   vec3 o=pow(e,vec3(0.4545));o=mix(o,o*o*(3.0-2.0*o),0.48);float yy=dot(o,vec3(0.299,0.587,0.114));o=mix(vec3(yy),o,mix(1.06,0.80,dark));
   gl_FragColor=vec4(mix(enc(aces(raw)),clamp(o,0.0,1.0),w),1.0);}`);
 // recorder: sharpening, 4:2:0 colour, 8 x 8 block compression that bites hardest in flat, dark or fast-moving areas
 const isp=mk({t:U(null),sz:U(new THREE.Vector2()),w:U(0),sh:U(1),cp:U(1),mv:U(0)},`uniform sampler2D t;uniform vec2 sz;uniform float w,sh,cp,mv;const vec3 Y=vec3(0.299,0.587,0.114);void main(){vec2 p=1.0/sz;vec3 c=textureLod(t,vUv,0.0).rgb;
  float y=dot(c,Y),l=dot(textureLod(t,vUv+vec2(p.x,0.0),0.0).rgb,Y),r=dot(textureLod(t,vUv-vec2(p.x,0.0),0.0).rgb,Y),u=dot(textureLod(t,vUv+vec2(0.0,p.y),0.0).rgb,Y),d=dot(textureLod(t,vUv-vec2(0.0,p.y),0.0).rgb,Y);
  float y2=y+clamp((y-(l+r+u+d)*0.25)*0.62*sh,-0.045,0.045);
  vec3 lo=textureLod(t,vUv,1.35).rgb;vec2 bk=(floor(vUv*sz/8.0)+0.5)*8.0/sz;float by=dot(textureLod(t,bk,3.0).rgb,Y),dt=y2-by,q=(0.020+0.022*mv+0.018*(1.0-smoothstep(0.05,0.35,by)))*cp;
  float dq=floor(dt/max(q,0.001)+0.5)*q;y2=mix(y2,by+dq,0.42*min(cp,1.5)*(1.0-smoothstep(0.05,0.22,abs(dt))));
  vec3 cr=lo-dot(lo,Y);cr=floor(cr/0.012+0.5)*0.012;vec3 o=vec3(y2)+cr;gl_FragColor=vec4(mix(c,o,w),1.0);}`);
 M={down,up,meter,optic,isp};
 // dirt map: r = where dust settles first, g = where mud lands first (kept lighter in the middle so the road stays readable)
 const W0=512,H0=288,R=seeded(77),px=new Uint8Array(W0*H0*4),f=new Float32Array(W0*H0),g=new Float32Array(W0*H0);
 for(let i=0;i<700;i++){const x=R()*W0,y=R()*H0,r=.7+Math.pow(R(),5)*7,a=.35+R()*.6;for(let v=-r*2|0;v<=r*2;v++)for(let u=-r*2|0;u<=r*2;u++){const X=x+u|0,Y0=y+v|0;if(X<0||Y0<0||X>=W0||Y0>=H0)continue;const k=a*Math.exp(-(u*u+v*v)/(r*r));const j=Y0*W0+X;f[j]=Math.max(f[j],k);}}
 const nz=(x,y)=>vn(x*.06,y*.06)*.9+vn(x*.17+9,y*.17)*.55+vn(x*.4,y*.4+5)*.3;
 for(let i=0;i<150;i++){const x=R()*W0,y=R()*H0,r=1.6+Math.pow(R(),3)*13,edge=Math.min(1,Math.hypot((x/W0-.5)*1.7,(y/H0-.5)*1.9)),a=(.25+.75*edge)*(.6+.4*R()),e=1+R()*1.1,th=R()*6.3,ct=Math.cos(th),sn=Math.sin(th);for(let v=-r*2|0;v<=r*2;v++)for(let u=-r*2|0;u<=r*2;u++){const X=x+u|0,Y0=y+v|0;if(X<0||Y0<0||X>=W0||Y0>=H0)continue;const d=Math.hypot((u*ct+v*sn)/e,(v*ct-u*sn)*e)/r+nz(X+i*31,Y0)*.75,k=a*clamp((1.25-d)/.95,0,1);const j=Y0*W0+X;g[j]=Math.max(g[j],k*k*(3-2*k));}}
 for(let i=0;i<W0*H0;i++){const x=i%W0,y=i/W0|0;px[i*4]=clamp((f[i]*.75+(gsN(x*.021+gsN(y*.03)*5)*.6+gsN(y*.05+x*.008)*.4)*.42)*255,0,255);px[i*4+1]=g[i]*255;px[i*4+3]=255;}
 const dT=new THREE.DataTexture(px,W0,H0,THREE.RGBAFormat);dT.magFilter=dT.minFilter=THREE.LinearFilter;dT.needsUpdate=true;optic.uniforms.dirtT.value=dT;
 dropGeo=new THREE.BufferGeometry();dropGeo.setAttribute('position',new THREE.BufferAttribute(dA,3).setUsage(THREE.DynamicDrawUsage));dropGeo.setAttribute('aR',new THREE.BufferAttribute(dR,1).setUsage(THREE.DynamicDrawUsage));
 dropPts=new THREE.Points(dropGeo,new THREE.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,toneMapped:false,vertexShader:'attribute float aR;varying float vS;void main(){vS=position.z;gl_Position=vec4(position.xy*2.0-1.0,0.0,1.0);gl_PointSize=aR*2.0*360.0;}',
  fragmentShader:'varying float vS;void main(){vec2 q=gl_PointCoord*2.0-1.0;q.y=-q.y;q.x+=0.10*sin(q.y*5.0+vS);float r=length(q);if(r>1.0)discard;gl_FragColor=vec4(q*0.5*smoothstep(0.0,1.0,r)+0.5,1.0,smoothstep(1.0,0.62,r));}'}));
 dropPts.frustumCulled=false;dropScene=new THREE.Scene();dropScene.add(dropPts);dropCam=new THREE.Camera();
}
function free(){if(!rt)return;Object.values(rt).flat().forEach(r=>{if(r&&r.dispose){if(r.depthTexture)r.depthTexture.dispose();r.dispose();}});rt=null;}
function alloc(){const sz=renderer.getDrawingBufferSize(new THREE.Vector2()),lv=GFX.level,sc=Math.min([1.1,1.75,1.8][lv],Math.sqrt([1.2e6,2.6e6,5.2e6][lv]/(sz.x*sz.y))),w=Math.max(8,Math.round(sz.x*sc)),h=Math.max(8,Math.round(sz.y*sc)),HF={type:THREE.HalfFloatType,format:THREE.RGBAFormat,depthBuffer:false};
 const o={type:THREE.HalfFloatType,format:THREE.RGBAFormat},a=lv===0?new THREE.WebGLRenderTarget(w,h,o):new THREE.WebGLMultisampleRenderTarget(w,h,o);if(lv>0)a.samples=4;a.depthTexture=new THREE.DepthTexture(w,h,THREE.UnsignedIntType);
 const rh=Math.round(Math.min([720,900,1080][lv],sz.y)/8)*8,rw=Math.round(rh*sz.x/sz.y/8)*8;
 rt={scene:a,g:[4,8,16,32].map(k=>new THREE.WebGLRenderTarget(Math.max(2,w/k|0),Math.max(2,h/k|0),HF)),u:[4,8,16].map(k=>new THREE.WebGLRenderTarget(Math.max(2,w/k|0),Math.max(2,h/k|0),HF)),
  ad:[0,1].map(()=>new THREE.WebGLRenderTarget(1,1,Object.assign({minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter},HF))),drop:new THREE.WebGLRenderTarget(640,360,{depthBuffer:false}),
  rec:new THREE.WebGLRenderTarget(rw,rh,{depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter})};
 rt.key=sz.x+'x'+sz.y+'@'+lv;snap=true;}
function render(fd){
 const sz=renderer.getDrawingBufferSize(v2),key=sz.x+'x'+sz.y+'@'+GFX.level;if(!M)build();if(!rt||rt.key!==key){free();alloc();}
 const tm=renderer.toneMapping;
 // 1. the normal scene, same lights, materials, shadows and reflections, into a linear high-range buffer
 renderer.toneMapping=THREE.NoToneMapping;renderer.setRenderTarget(rt.scene);renderer.render(scene,cam);
 VP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);IVP.copy(VP).invert();
 if(st.cut||lastP.distanceTo(cam.position)>12){VP0.copy(VP);if(st.cut)snap=true;st.cut=false;}lastP.copy(cam.position);
 // 2. glare pyramid
 let src=rt.scene;rt.g.forEach((g,i)=>{M.down.uniforms.t.value=src.texture;M.down.uniforms.px.value.set(1/src.width,1/src.height);M.down.uniforms.cl.value=i?1e4:70;quad(M.down,g);src=g;});
 let lo=rt.g[3];for(let i=2;i>=0;i--){const q=M.up.uniforms;q.t.value=lo.texture;q.b.value=rt.g[i].texture;q.px.value.set(1/lo.width,1/lo.height);q.k.value=.62;quad(M.up,rt.u[i]);lo=rt.u[i];}
 // 3. light meter
 const q=M.meter.uniforms,a=rt.ad[adI],b=rt.ad[1-adI];q.t.value=rt.g[3].texture;q.p.value=a.texture;q.fd.value=fd;q.snap.value=snap?1:0;q.tb.value=cfg.brighten;q.td.value=cfg.darken;quad(M.meter,b);adI=1-adI;snap=false;
 // 4. drops
 const o=M.optic.uniforms,nd=dr.length;o.wet.value=nd||film>.01?1:0;if(o.wet.value){dr.forEach((d,i)=>{dA[i*3]=d.x;dA[i*3+1]=d.y;dA[i*3+2]=d.j;dR[i]=d.r;});dropGeo.attributes.position.needsUpdate=dropGeo.attributes.aR.needsUpdate=true;dropGeo.setDrawRange(0,nd);
  const cc=renderer.getClearColor(new THREE.Color()),ca=renderer.getClearAlpha();renderer.setClearColor(0x808000,0);renderer.setRenderTarget(rt.drop);renderer.clear();if(nd)renderer.render(dropScene,dropCam);renderer.setClearColor(cc,ca);}
 // 5. lens + sensor, 6. recorder
 const tv=Math.tan(cam.fov*D2/2),HZ=i=>{const f=i*(cfg.readout*240/4),j=Math.min(Math.floor(f),hist.length/3-2),g=f-j;return j<0?[0,0,0]:[0,1,2].map(n=>hist[j*3+n]+(hist[j*3+3+n]-hist[j*3+n])*g);},h0=HZ(0);
 for(let i=0;i<5;i++){const h=HZ(i),k=cfg.rolling;o.rs.value[i].set((h[0]-h0[0])*k,(h[1]-h0[1])*k,(h[2]-h0[2])*k);if(o.rs.value[i].length()>.12)o.rs.value[i].setLength(.12);}
 o.t.value=rt.scene.texture;o.dep.value=rt.scene.depthTexture;o.gl.value=rt.u[0].texture;o.ad.value=b.texture;o.drop.value=rt.drop.texture;o.w.value=st.w;o.eye.value.copy(cam.position);o.fdI.value=1/Math.max(fd,.004);o.fv.value.set(1/(2*tv*cam.aspect),1/(2*tv));o.asp.value=cam.aspect;
 o.kk.value=lensK;o.S.value.set(tv*cam.aspect,tv);o.cb.value.copy(car.matrixWorld).invert();{const m=mounts[MODE_LIST[modeI]];o.cz.value.set((m?m.tail:-CR)-.35,CF+.35);}o.fr.value=cfg.fringe;o.se.value=cfg.softEdge;o.vg.value=cfg.vignette;o.nz.value=cfg.noise;o.gk.value=cfg.glare;o.bk.value=cfg.blur;o.ev.value=cfg.ev;o.seed.value=(frame=(frame+1)%997)/997;o.dust.value=dust*cfg.lens;o.mud.value=mud*cfg.lens;o.film.value=film*cfg.lens;o.expo.value=renderer.toneMappingExposure;
 o.px.value.set(1/rt.scene.width,1/rt.scene.height);o.taps.value=[5,7,10][GFX.level];quad(M.optic,rt.rec);
 const i=M.isp.uniforms;i.t.value=rt.rec.texture;i.sz.value.set(rt.rec.width,rt.rec.height);i.w.value=st.w;i.sh.value=cfg.sharpen;i.cp.value=cfg.compress;i.mv.value=clamp(Math.hypot(s.u,s.v)/60,0,1);quad(M.isp,null);
 renderer.toneMapping=tm;VP0.copy(VP);
}
function supported(){if(st.ok===null)st.ok=renderer.capabilities.isWebGL2&&!!(renderer.extensions.get('EXT_color_buffer_float')||renderer.extensions.get('EXT_color_buffer_half_float'));return st.ok;}
function ui(){const b=$('rcBtn');b.classList.toggle('on',st.on);b.setAttribute('aria-pressed',st.on);}
function toggle(v){const n=v===undefined?!st.on:!!v;if(n&&!supported()){showNote('Realistic Cam needs WebGL 2, which this browser does not provide');return;}
 if(n===st.on)return;st.on=n;if(n&&st.t<=0){ref=null;mReady=false;snap=true;st.cut=true;}ui();showNote(n?'REALISTIC CAM on':'REALISTIC CAM off');}
return{cfg,step,camera,render,toggle,wipe,resize(){if(rt&&st.t<=0)free();},init(){ui();addEventListener('keydown',e=>{if(e.code==='Enter'&&!e.repeat)wipe();});},
 get on(){return st.on;},get w(){return st.w;},get state(){return{t:st.t,w:st.w,D:Object.assign({},D),dust,mud,film,drops:dr.length,rt,adI,mount:mounts,hist:hist.slice(0,6)};},set dirt(v){[dust,mud]=v;}};
})();
