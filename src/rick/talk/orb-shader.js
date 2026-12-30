/* How the ball of Rick is drawn by the graphics card, in the looks that are not today's (orb-looks.js). For each point:
   `T` how far it turned, `L` how loud the voice is, `K` how much he thinks, `E` the energy of the mode, `M` where the eyes
   look, `BL` how closed they are, `EY` whether there are any, `B` the ground and `C` the four colours. `S` is the look,
   `R` the points drawn and `P` how many of the screen they become, for edges as soft as one of these.
   The user chose these pictures as they are: whatever makes them cheaper has to give the same ones. */
const ORB_SHADER = `precision highp float;
uniform vec2 R;
uniform float P,T,L,K,E,W,BL,EY;
uniform int S;
uniform vec3 C[4];
uniform vec3 B;
uniform vec2 M;

// noise
float h(vec3 p) {
  p=fract(p*.3183099+.1);
  p*=17.;
  return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
float n(vec3 x) {
  vec3 i=floor(x),f=fract(x);
  f=f*f*(3.-2.*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fb(vec3 p) {
  return n(p)*.55+n(p*2.03+3.1)*.3+n(p*4.1+7.7)*.15;
}
mat2 r2(float a) {
  float c=cos(a),s=sin(a);
  return mat2(c,-s,s,c);
}

// two shapes that melt into one
float sm(float a,float b,float k) {
  float q=clamp(.5+.5*(b-a)/k,0.,1.);
  return mix(b,a,q)-k*q*(1.-q);
}

// a glass ball with slow colours inside
vec4 plasma(vec2 u,float calm) {
  float r=length(u);
  float g=atan(u.y,u.x);
  float edge=1.+.012*sin(g*3.+T)+L*.05*sin(g*5.-T*3.);
  float a=1.-smoothstep(edge-.03,edge+.01,r);
  if(a<=0.)return vec4(0);
  float z=sqrt(max(0.,1.-r*r/(edge*edge)));
  vec3 N=vec3(u,z),p=N;
  p.xz*=r2(T*.32);
  p.yz*=r2(.35+T*.11);
   p*=1.-calm*.42;
  float e=mix(E,.25,calm);
  float q=fb(p*1.35+vec3(0,T*.16,0)),w=fb(p*1.7+q*2.3*e+T*.12);
  w=mix(w,w*.45+.42,calm);
  vec3 c=mix(B,C[0],smoothstep(.28,.62,w));
  c=mix(c,C[1],smoothstep(.46,.68,q));
  c=mix(c,C[2],smoothstep(.55,.78,fb(p*1.5-T*.13+4.)));
   float f=1.-abs(2.*fb(p*(1.7+e*.5)+w*1.9+T*.1)-1.);
  f=smoothstep(.86,1.,f);
  c+=C[3]*f*(.95-calm*.9)*(.6+L);
  c*=.42+.8*z;
   float fr=pow(1.-z,2.4);
  c+=mix(C[1],C[0],u.x*.5+.5)*fr*.85;
  c+=vec3(1)*pow(max(dot(N,normalize(vec3(-.45,.72,.58))),0.),38.)*.55;
  return vec4(c,a);
}

// liquid metal: a ball and three drops, that come loose while he thinks
float map(vec3 p) {
  float w=n(p*1.5+vec3(0,T*.7,T*.4))-.5;
  float d=length(p)-(.93-K*.21)-w*(.07+.09*E+L*.5);
  for(int i=0;i<3;i++) {
    float f=float(i),a=T*(.9+f*.23)+f*2.1;
    vec3 o=vec3(cos(a),sin(a)*sin(f*1.7+.6),sin(a)*cos(f*1.7+.6))*(.5+K*.62);
    d=sm(d,length(p-o)-(.17+K*.04-f*.03),.3-K*.13);
  }
  return d;
}
vec4 liquid(vec2 u) {
  vec3 o=vec3(u,2.6),d=vec3(0,0,-1);
  float t=0.,m=9.,near=0.;
  bool hit=false;
  for(int i=0;i<46;i++) {
    float v=map(o+d*t);
    if(v<m) {
      m=v;
      near=t;
    }
    if(v<.004) {
      hit=true;
      break;
    }
    t+=v*.72;
    if(t>5.)break;
  }
   float a=hit?1.:1.-smoothstep(0.,3.8/P,m);
  if(!hit)t=near;
  if(a<=0.)return vec4(0);
  vec3 p=o+d*t;
  vec2 e=vec2(.012,0);
  vec3 N=normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));
  vec3 q=reflect(d,N);
  float fr=pow(1.-max(N.z,0.),2.2);
   float y=q.y*.5+.5,b=q.x*.5+.5+.12*sin(T*.5);
  vec3 c=mix(B*.8,C[0],smoothstep(.12,.55,y));
  c=mix(c,C[1],smoothstep(.4,.95,b)*.85);
  c=mix(c,C[2],smoothstep(.66,.95,y)*.8);
  c=mix(c,B*.5,smoothstep(.2,.0,abs(y-.34+.05*sin(b*4.+T)))*.6);
  c+=C[3]*smoothstep(.055,.0,abs(y-.8+.05*sin(b*6.-T*.7)))*.95;
  c+=C[3]*fr*.5+C[1]*fr*.45;
  c+=vec3(1)*pow(max(dot(N,normalize(vec3(-.4,.75,.55))),0.),46.)*.9;
  return vec4(c,a);
}

// they look at the mouse, open with the voice, and close to blink
vec3 eyes(vec3 c,vec2 u,float z) {
  vec2 look=M*.34*z+K*vec2(.2*sin(T*.9),.26)*z;
  vec2 e=(u-look)/z;
  float open=(1.-BL)*(1.+L*.35)*(1.-K*.25);
  float d=9.;
  for(int i=0;i<2;i++) {
    float s=i==0?-1.:1.;
    vec2 q=e-vec2(s*.27,.04);
    q.x/=1.-.35*abs(look.x+s*.2);
    q.y/=max(open,.07);
    q.y-=clamp(q.y,-.13,.13);
    d=min(d,length(q)-.105);
  }
  float eye=1.-smoothstep(-.012,.02,d),sh=1.-smoothstep(-.02,.16,d);
  return mix(c*(1.-sh*.5),vec3(1.),eye);
}
vec4 smoothBall(vec2 u) {
  u.y-=.03*sin(T*1.1);
  return plasma(u,1.);
}

// a black hole: each ray bends on its way and picks up the light of the disc every time it goes through it
vec4 hole(vec2 u) {
  float z=4.9/(1.+L*.08),b0=length(u)*z;
  vec3 p=vec3(u*z,9.),v=vec3(0,0,-1);
  float tilt=.24+.07*sin(T*.33)+K*.16*sin(T*.6),roll=-.3+.1*sin(T*.21);
  p.xy*=r2(roll);
  v.xy*=r2(roll);
  p.yz*=r2(tilt);
  v.yz*=r2(tilt);
  vec3 H=cross(p,v);
  float h2=dot(H,H);
  vec3 c=vec3(0);
  float left=1.,dark=0.,near=99.;
   for(int i=0;i<170;i++) {
    float r=length(p);
    near=min(near,r);
    if(r<1.02) {
      dark=1.;
      break;
    }
    if(r>11.&&dot(p,v)>0.)break;
    float dt=clamp(r*.075,.03,.7);
    v+=-1.5*h2*p/pow(r,5.)*dt;
    vec3 o=p;
    p+=v*dt;
    if(o.y*p.y<0.) {
      vec3 q=mix(o,p,o.y/(o.y-p.y));
      float R0=length(q.xz);
      float end=5.9+L*.8;
      if(R0>2.1&&R0<end) {
        float g=atan(q.z,q.x)+T*6./pow(R0,1.5);
        float s=n(vec3(cos(g)*R0*.9,sin(g)*R0*.9,R0*2.2))*.6+n(vec3(cos(g)*2.,sin(g)*2.,R0*5.))*.4;
        float x=(R0-2.1)/(end-2.1);
        float den=smoothstep(0.,.07,x)*pow(1.-x,1.15)*mix(1.,smoothstep(.2,.75,s)*1.7,clamp(.35+E*.3,0.,.95));
        vec3 k=mix(C[3],C[2],smoothstep(0.,.22,x));
        k=mix(k,C[0],smoothstep(.12,.5,x));
        k=mix(k,C[1],smoothstep(.45,.95,x));
        float side=1.+.38*q.x/R0;
        c+=left*k*den*side*side*(1.35+L*1.2);
        left*=1.-clamp(den*.9,0.,.9);
      }
    }
  }
   float px=z*3.44/R.x,seen=z*3.44/P;
  float hole=1.-smoothstep(2.6-seen*.6,2.6+seen*.9,b0);
  c+=left*mix(C[3],C[2],.35)*exp(-pow((b0-2.72)/(.07+px*.7),2.))*1.1;
  dark=max(dark,hole);
  float jet=exp(-pow((u.x*cos(roll)+u.y*sin(roll))*9.,2.))*smoothstep(1.45,.5,length(u))*smoothstep(.4,.6,length(u))*K;
  c+=mix(C[3],C[1],.35)*jet*.85;
  c=1.-exp(-c*1.5);
  float al=max(dark,clamp(max(c.r,max(c.g,c.b))*1.25,0.,1.));
  return vec4(c,al);
}
void main() {
  vec2 u=(gl_FragCoord.xy*2.-R)/R.x*1.72;
  vec4 c=S==0?liquid(u):S==1?smoothBall(u):hole(u);
  if(EY>.5) {
    if(S==0&&c.a>.5)c.rgb=eyes(c.rgb,u+vec2(0,.14),.95);
    if(S==1)c.rgb=eyes(c.rgb,u,1.);
    if(S==2)c.rgb=mix(c.rgb,eyes(c.rgb,u,.7),step(length(u),.52));
  }
  float r=length(u);
  if(S<2) {
    float halo=exp(-max(r-.92,0.)*7.)*.42*(1.-c.a);
    c.rgb=mix(C[0],C[1],.4)*halo*W+c.rgb*c.a;
    c.a=max(c.a,halo*(W*.55+.32));
  } else {
    float sh=exp(-max(r-.5,0.)*3.2)*.5*(1.-c.a);
    c.a=max(c.a,sh);
  }
  c.rgb=min(c.rgb,vec3(1.));
  gl_FragColor=vec4(c.rgb,c.a);
}`;
