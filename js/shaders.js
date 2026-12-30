// GLSL ES 3.00 sources for the ASCENSION renderer.
const H = '#version 300 es\nprecision highp float;\n';

const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<o;i++){s+=a*vn(p);p=p*2.03+vec3(17.1,3.7,9.2);a*=.5;}return s;}
float ridge(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<o;i++){s+=a*(1.-abs(vn(p)*2.-1.));p=p*2.07+vec3(5.3,11.9,2.1);a*=.5;}return s;}
vec3 dirOf(vec2 uv){float t=uv.x*6.2831853,p=(uv.y-.5)*3.14159265;return vec3(cos(p)*cos(t),sin(p),cos(p)*sin(t));}
`;
const EQ = `vec2 uvOf(vec3 d){return vec2(atan(d.z,d.x)/6.2831853+.5+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
`;

export const quadVS = H + `out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,.9999,1);}`;

// Nebula, faint stars and galaxies, drawn once into a texture and reused for sky and reflections.
export const skyBakeFS = H + NOISE + `in vec2 uv;out vec4 o;
vec3 galaxy(vec3 d,vec3 c,float size,float tilt,vec3 ca,vec3 cb){
 vec3 u=normalize(cross(c,vec3(.3,1,.2))),v=cross(c,u);vec2 p=vec2(dot(d,u),dot(d,v))/size;if(dot(d,c)<0.)return vec3(0);
 float s=sin(tilt),k=cos(tilt);p=mat2(k,-s,s,k)*p;p.y*=2.3;float r=length(p);if(r>1.6)return vec3(0);
 float a=atan(p.y,p.x);float arm=pow(.5+.5*cos(2.*a+log(r+.05)*5.5),2.);float n=.6+.8*vn(vec3(p*9.,1.));
 return ca*exp(-r*r*26.)*1.6+mix(ca,cb,smoothstep(.0,.8,r))*arm*n*exp(-r*3.2)*.85;}
void main(){vec3 d=dirOf(uv);
 vec3 q=d*1.7;vec3 w=vec3(fbm(q+3.1,5),fbm(q+7.7,5),fbm(q+13.3,5));
 float a=fbm(q*1.3+w*2.4,7),b=fbm(q*1.1+w*2.1+21.,7),c=ridge(q*1.6+w*1.4+5.,6);
 float band=exp(-pow((d.y*.86+d.x*.32+.18*(w.x-.5))*1.9,2.));
 vec3 col=vec3(.0028,.0034,.0085);
 col+=vec3(.36,.045,.92)*pow(smoothstep(.36,.8,a),1.6)*(.07+.42*band);
 col+=vec3(1.,.05,.42)*pow(smoothstep(.44,.82,b),1.9)*(.04+.62*band);
 col+=vec3(.0,.36,1.)*pow(smoothstep(.42,.84,fbm(q*1.2+w*2.2+40.,7)),1.8)*(.06+.55*band);
 col*=(.2+1.0*smoothstep(.34,.8,c))*.5;
 col+=galaxy(d,normalize(vec3(.35,.5,-.9)),.13,.7,vec3(1.,.85,.75),vec3(.35,.5,1.));
 col+=galaxy(d,normalize(vec3(-.8,-.2,-.6)),.09,2.1,vec3(1.,.75,.9),vec3(.8,.25,.9));
 col+=galaxy(d,normalize(vec3(.75,.38,.62)),.12,1.2,vec3(.9,.95,1.),vec3(.2,.6,1.));
 for(int k=0;k<3;k++){float s=70.+float(k)*85.;vec3 g=d*s,i=floor(g);float h=h31(i+float(k)*9.);
  if(h>.965){vec3 f=fract(g)-.5-.55*(vec3(h31(i+1.),h31(i+2.),h31(i+3.))-.5);
   float t=h31(i+5.);col+=mix(vec3(.6,.78,1.),vec3(1.,.82,.72),t)*exp(-dot(f,f)*46.)*(.12+1.1*pow(h31(i+4.),5.));}}
 o=vec4(pow(col,vec3(1./2.2))+(h31(vec3(gl_FragCoord.xy,1.))-.5)/255.,1);}`;

export const skyFS = H + EQ + `in vec2 uv;out vec4 o;uniform sampler2D uSky;uniform mat4 uInv;uniform float uDim,uSpin;
void main(){vec4 a=uInv*vec4(uv*2.-1.,1,1);vec3 d=normalize(a.xyz/a.w);float s=sin(uSpin),c=cos(uSpin);d.xz=mat2(c,-s,s,c)*d.xz;
 o=vec4(textureLod(uSky,uvOf(d),0.).rgb*uDim,1);}`;

// Physically based surface: one shadowed key light, pink and blue rims, reflections from the nebula.
export const bodyVS = H + `layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec3 c;layout(location=3) in vec3 m;
uniform mat4 uVP,uM,uLight;out vec3 vP,vN,vC,vM,vO;out vec4 vL;
void main(){vec4 w=uM*vec4(p,1);vP=w.xyz;vN=mat3(uM)*n;vC=c;vM=m;vO=p;vL=uLight*w;gl_Position=uVP*w;}`;
export const bodyFS = H + EQ + `in vec3 vP,vN,vC,vM,vO;in vec4 vL;out vec4 o;
uniform vec3 uEye,uKey;uniform sampler2D uSky;uniform highp sampler2DShadow uShadow;uniform float uPanel,uShadowOn,uPulse;
float hh(vec2 p){return fract(sin(dot(p,vec2(12.989,78.233)))*43758.545);}
float ggx(float nh,float r){float a=r*r,a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(3.1416*d*d);}
float vis(float nv,float nl,float r){float k=(r+1.)*(r+1.)/8.;return .25/((nv*(1.-k)+k)*(nl*(1.-k)+k));}
void main(){vec3 N=normalize(vN),V=normalize(uEye-vP);vec3 alb=vC;float metal=vM.x,ro=vM.y;
 if(uPanel>0.&&vM.z<.1&&ro>.1){vec2 q=abs(normalize(vN).y)>.3?vO.xz*vec2(4.2,2.6):vO.yz*vec2(6.,2.6);q.x+=step(.5,fract(floor(q.y)*.5))*.5;
  vec2 f=fract(q),w=fwidth(q)*1.1+.012;vec2 e=min(f,1.-f);float line=1.-min(smoothstep(0.,w.x,e.x),smoothstep(0.,w.y,e.y));float id=hh(floor(q));
  alb*=(.8+.34*id)*(1.-.62*line);ro=clamp(ro+(id-.5)*.2+line*.3,.12,1.);}
 vec3 F0=mix(vec3(.04),alb,metal);float nv=max(dot(N,V),.03);vec3 c=vec3(0);
 float sh=1.;if(uShadowOn>.5){vec3 s=vL.xyz/vL.w*.5+.5;float b=.0016+.004*(1.-max(dot(N,uKey),0.));vec2 t=1./vec2(textureSize(uShadow,0));sh=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)sh+=texture(uShadow,vec3(s.xy+vec2(x,y)*t*1.3,s.z-b));sh/=9.;}
 vec3 L[3];L[0]=uKey;L[1]=normalize(vec3(-.9,.15,-.55));L[2]=normalize(vec3(.95,-.25,-.3));
 vec3 C[3];C[0]=vec3(3.6,3.45,3.3)*sh;C[1]=vec3(2.7,.2,1.35);C[2]=vec3(.08,1.7,3.6);
 for(int i=0;i<3;i++){float nl=max(dot(N,L[i]),0.);if(nl<=0.)continue;vec3 h=normalize(L[i]+V);float nh=max(dot(N,h),0.);
  vec3 F=F0+(1.-F0)*pow(1.-max(dot(h,V),0.),5.);vec3 sp=F*ggx(nh,max(ro,.09))*vis(nv,nl,ro);c+=((1.-F)*(1.-metal)*alb/3.1416+min(sp,vec3(8.)))*C[i]*nl;}
 vec3 R=reflect(-V,N);vec3 env=pow(textureLod(uSky,uvOf(R),1.5+ro*6.).rgb,vec3(2.2));env=env*3.4+vec3(.05,.055,.085)*(.6+.6*R.y)+vec3(.9,.95,1.1)*pow(max(dot(R,normalize(vec3(.1,.95,.35))),0.),mix(40.,3.,ro))*.5;
 vec3 F=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-nv,5.);float ao=.7+.3*N.y;c+=env*F*ao+alb*(1.-metal)*vec3(.05,.052,.085)*ao;
 c+=vC*vM.z*uPulse;o=vec4(pow(aces(c),vec3(1./2.2)),1);}`;
export const depthVS = H + `layout(location=0) in vec3 p;uniform mat4 uLight,uM;void main(){gl_Position=uLight*uM*vec4(p,1);}`;
export const depthFS = H + `void main(){}`;

// Planet: terrain colour + gloss, then height, clouds and settlement lights.
export const planetBakeFS = H + NOISE + `in vec2 uv;layout(location=0) out vec4 o;uniform int uPass;
float height(vec3 d){vec3 w=vec3(fbm(d*2.+1.,5),fbm(d*2.+9.,5),fbm(d*2.+17.,5))-.5;float c=fbm(d*1.55+w*1.5+4.2,8);float m=ridge(d*4.2+w*2.,7);return c+.22*(m-.5)*smoothstep(.44,.62,c);}
void main(){vec3 d=dirOf(uv);float h=height(d),sea=.492,lat=abs(d.y);
 if(uPass==0){float l=smoothstep(sea-.004,sea+.006,h),e=clamp((h-sea)*5.,0.,1.),n=fbm(d*9.,6),moist=fbm(d*3.1+30.,5);
  vec3 ocean=mix(vec3(.006,.022,.085),vec3(.012,.13,.27),smoothstep(sea-.11,sea,h));
  vec3 low=mix(vec3(.16,.075,.13),vec3(.05,.085,.11),smoothstep(.42,.6,moist));vec3 land=mix(low,vec3(.24,.16,.19),smoothstep(.12,.55,e+n*.25-.1));land=mix(land,vec3(.62,.56,.66),smoothstep(.62,.95,e+n*.2));land*=.5+.6*n;
  float ice=smoothstep(.8,.9,lat+.16*(n-.5)+.05*l);vec3 c=mix(mix(ocean,land,l),vec3(.72,.8,.92),ice);o=vec4(pow(c,vec3(1./2.2)),(1.-l)*(1.-ice));}
 else{vec3 w=vec3(fbm(d*2.4+50.,5),fbm(d*2.4+60.,5),fbm(d*2.4+70.,5))-.5;vec3 q=d*vec3(2.2,4.2,2.2)+w*3.2;float cl=smoothstep(.5,.76,fbm(q,8));cl*=.45+.75*smoothstep(.35,.6,fbm(d*1.6+80.,4));
  float city=step(sea+.012,h)*smoothstep(.56,.68,fbm(d*5.+90.,4))*pow(vn(d*95.),5.)*3.*step(lat,.75);o=vec4(clamp((h-.3)*2.2,0.,1.),clamp(cl,0.,1.),clamp(city,0.,1.),1);}}`;
export const planetVS = H + `layout(location=0) in vec3 p;uniform mat4 uVP,uM;uniform float uScale;out vec3 vP,vO;void main(){vec4 w=uM*vec4(p*uScale,1);vP=w.xyz;vO=p;gl_Position=uVP*w;}`;
export const planetFS = H + EQ + `in vec3 vP,vO;out vec4 o;uniform sampler2D uA,uB;uniform vec3 uEye,uKey,uC;uniform mat4 uM;uniform float uCloud;
vec4 S(sampler2D t,vec2 u){vec2 a=dFdx(u),b=dFdy(u);a.x-=floor(a.x+.5);b.x-=floor(b.x+.5);return textureGrad(t,u,a,b);}
void main(){vec3 d=normalize(vO);vec2 u=uvOf(d);vec3 N0=normalize(vP-uC),V=normalize(uEye-vP);vec4 a=S(uA,u);vec3 alb=pow(a.rgb,vec3(2.2));
 vec2 e=vec2(1.)/vec2(textureSize(uB,0));float h=S(uB,u).r,hx=S(uB,u+vec2(e.x,0)).r-h,hy=S(uB,u+vec2(0,e.y)).r-h;
 vec3 T=normalize(vec3(-d.z,0,d.x)+1e-5),B=cross(d,T);vec3 n=normalize(d-(T*hx+B*-hy)*7.*(1.-a.a));vec3 N=normalize(mat3(uM)*n);
 vec2 cu=u+vec2(uCloud,0);float cl=S(uB,cu).g,cs=S(uB,cu+vec2(.0035,.002)).g;
 float nl0=dot(N0,uKey),day=smoothstep(-.12,.28,nl0);float nl=max(dot(N,uKey),0.);
 vec3 c=alb*nl*2.5*(1.-.55*cs);vec3 H2=normalize(uKey+V);c+=vec3(1.,.9,.85)*pow(max(dot(N0,H2),0.),140.)*a.a*.8*(1.-cl)*step(0.,nl0);
 vec3 sun=mix(vec3(1.,.28,.42),vec3(1.),smoothstep(.0,.35,nl0));c=mix(c,sun*(max(nl0,0.)*.85+.012),cl*.88);
 c+=vec3(1.,.55,.75)*S(uB,u).b*(1.-day)*1.3*(1.-cl*.8);float fr=pow(1.-max(dot(N0,V),0.),3.2);
 c+=mix(vec3(1.,.12,.5),vec3(.05,.5,1.),smoothstep(-.05,.45,nl0))*fr*(day*.95+.04);c+=alb*vec3(.01,.012,.03);
 o=vec4(pow(aces(c),vec3(1./2.2)),1);}`;
export const airFS = H + `in vec3 vP,vO;out vec4 o;uniform vec3 uEye,uKey,uC;
void main(){vec3 N=normalize(vP-uC),V=normalize(uEye-vP);float f=max(-dot(N,V),0.);float g=pow(smoothstep(0.,.52,f),2.6);float l=dot(N,uKey);
 vec3 c=mix(vec3(1.,.1,.5),vec3(.08,.5,1.),smoothstep(-.1,.5,l));o=vec4(c*g*smoothstep(-.42,.4,l)*1.15,0);}`;

// Traveling stars. uStretch turns each one into a short trail.
export const starVS = H + `layout(location=0) in vec4 a;uniform mat4 uP;uniform float uT,uSpeed,uDepth,uStretch,uPx,uMode;out vec4 vC;
void main(){float z=mod(a.z*uDepth+uT*uSpeed,uDepth);float tail=uMode>.5?float(gl_VertexID&1):0.;vec3 p=vec3(a.xy,-(uDepth-z)-tail*uStretch);
 gl_Position=uP*vec4(p,1);float near=uDepth-z;float fade=smoothstep(0.,.25,z/uDepth)*smoothstep(.4,3.,near);
 gl_PointSize=clamp(uPx*(.5+a.w*1.6)*9./near,1.,uPx*7.);
 vec3 c=mix(vec3(.72,.86,1.),vec3(1.,.72,.88),step(.72,fract(a.w*7.3)));c=mix(c,vec3(.35,.8,1.),step(.86,fract(a.w*3.1)));vC=vec4(c,fade*(1.-tail)*(uMode>.5?.4:1.));}`;
export const starFS = H + `in vec4 vC;out vec4 o;uniform float uMode;void main(){float a=1.;if(uMode<.5){vec2 p=gl_PointCoord*2.-1.;a=exp(-dot(p,p)*3.6)-.027;}o=vec4(vC.rgb*vC.a*max(a,0.),0);}`;

// Additive sprites: 0 glow, 1 trail, 2 ring, 3 engine plume.
export const glowVS = H + `layout(location=0) in vec3 p;layout(location=1) in vec3 u;layout(location=2) in vec3 c;uniform mat4 uVP;out vec3 vU,vC;void main(){vU=u;vC=c;gl_Position=uVP*vec4(p,1);}`;
export const glowFS = H + `in vec3 vU,vC;out vec4 o;uniform float uT;void main(){vec2 p=vU.xy*2.-1.;float a;
 if(vU.z<.5){float r=dot(p,p);a=max(exp(-r*5.)-.0067,0.)+.7*exp(-r*60.);}
 else if(vU.z<1.5)a=exp(-p.y*p.y*9.)*pow(vU.x,2.2)*smoothstep(1.,.965,vU.x);
 else if(vU.z<2.5){float r=length(p);a=exp(-pow((r-.86)*26.,2.))+.35*exp(-pow((r-.86)*7.,2.));a*=smoothstep(1.,.96,r);}
 else{float x=vU.x,w=mix(.62,.16,x);float f=.88+.12*sin(uT*47.+x*22.);a=(exp(-pow(p.y/w,2.)*2.6)+.8*exp(-pow(p.y/(w*.38),2.)))*pow(1.-x,1.7)*smoothstep(0.,.03,x)*f;}
 o=vec4(vC*a,0);}`;
