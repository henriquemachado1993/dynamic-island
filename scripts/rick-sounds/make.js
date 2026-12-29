/* Makes the sounds of Rick, from nothing but numbers, into src-tauri/src/rick/voice/cues: node scripts/rick-sounds/make.js
   One file for each set and moment. The user approved them by ear: change a number here only to change how it sounds. */

const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const SR=44100,TAU=Math.PI*2;
/* one note: partials [ratio, level, seconds to fade], glide in ratio, attack in seconds */
function note(out,at,f,o){const n=Math.floor(o.len*SR),s0=Math.floor(at*SR);for(const [r,l,d] of o.parts){let ph=0;for(let i=0;i<n&&s0+i<out.length;i++){const t=i/SR,g=o.glide?1+(o.glide-1)*(1-Math.exp(-t/(o.glideIn||.04))):1,v=o.vib?1+o.vib*Math.sin(TAU*5.5*t):1;ph+=TAU*f*r*g*v/SR;const a=t<o.attack?.5-.5*Math.cos(Math.PI*t/o.attack):Math.exp(-(t-o.attack)/d),e=Math.min(1,(n-i)/(.02*SR));out[s0+i]+=Math.sin(ph+(o.fm?o.fm*Math.exp(-t/.12)*Math.sin(ph*o.fmRatio):0))*l*a*e*(o.level||1)}}}
/* a small creature: a buzz through two mouth shapes, sliding in pitch */
function murmur(out,at,f0,f1,len,m0,m1,level=1){const n=Math.floor(len*SR),s0=Math.floor(at*SR);let ph=0;for(let i=0;i<n&&s0+i<out.length;i++){const x=i/n,t=i/SR,f=(f0+(f1-f0)*(x*x*(3-2*x)))*(1+.012*Math.sin(TAU*6*t));ph+=TAU*f/SR;const a=m0[0]+(m1[0]-m0[0])*x,b=m0[1]+(m1[1]-m0[1])*x;let v=0;for(let k=1;k<=14&&k*f<6000;k++){const h=k*f,q=Math.exp(-(((h-a)/170)**2))+.45*Math.exp(-(((h-b)/260)**2))+(k==1?.35:.02);v+=Math.sin(ph*k)*q/Math.sqrt(k)}out[s0+i]+=v*level*Math.sin(Math.PI*Math.pow(x,.6))**.8}}
function echo(out,time,back,wet){const d=[time,time*1.37,time*1.79].map(s=>Math.floor(s*SR)),w=new Float32Array(out.length);for(const k of d)for(let i=k;i<out.length;i++)w[i]+=(out[i-k]+back*w[i-k]*.33)*wet/3;for(let i=0;i<out.length;i++)out[i]+=w[i]}
const GLASS={attack:.003,len:.9,parts:[[1,.6,.22],[2.01,.22,.12],[2.76,.12,.07],[5.4,.05,.03]]},WOOD={attack:.002,len:.4,parts:[[1,.8,.085],[3.93,.2,.025],[9.2,.06,.01]]},DROP=g=>({attack:.004,len:.22,glide:g,glideIn:.035,parts:[[1,.8,.045],[2,.08,.02]]}),SILK={attack:.07,len:1,parts:[[1,.6,.2],[1.004,.35,.2],[2,.12,.12],[.5,.25,.2]]},STAR=g=>({attack:.02,len:1.1,glide:g,glideIn:.11,fm:1.6,fmRatio:1.5,parts:[[1,.5,.26],[1.007,.4,.24],[2.003,.14,.16]]});
const run=(kind,list)=>o=>list.forEach(([t,f,l=1])=>note(o,t,f,{...kind,level:l}));
const OO=[330,800],AH=[720,1250],EE=[300,2200],MM=[260,700];
const SETS={
 glass:{echo:[.06,.4,.35],on:run(GLASS,[[0,659],[.09,988]]),off:run(GLASS,[[0,988],[.09,659]]),ask:run(GLASS,[[0,880],[.13,880,.7],[.26,1319]]),done:run(GLASS,[[0,659],[.07,831],[.14,988],[.21,1319]]),unclear:run(GLASS,[[0,740],[.14,698]])},
 wood:{echo:[.03,.2,.18],on:run(WOOD,[[0,392],[.09,587]]),off:run(WOOD,[[0,587],[.09,392]]),ask:run(WOOD,[[0,523],[.11,523,.7],[.24,784]]),done:run(WOOD,[[0,392],[.08,494],[.16,587],[.24,784]]),unclear:run(WOOD,[[0,330],[.13,311]])},
 drop:{echo:[.045,.3,.25],on:o=>{note(o,0,420,DROP(1.7));note(o,.1,620,DROP(1.9))},off:o=>{note(o,0,980,DROP(.6));note(o,.1,640,DROP(.55))},ask:o=>{note(o,0,560,DROP(1.6));note(o,.11,560,DROP(1.6));note(o,.26,800,DROP(2))},done:o=>{[480,600,720,960].forEach((f,i)=>note(o,i*.065,f,DROP(1.7)))},unclear:o=>{note(o,0,430,DROP(.75));note(o,.13,380,DROP(.7))}},
 silk:{echo:[.08,.5,.4],on:run(SILK,[[0,392],[.12,587]]),off:run(SILK,[[0,587],[.12,392]]),ask:run(SILK,[[0,440],[.2,659]]),done:run(SILK,[[0,392],[.08,494],[.16,587]]),unclear:run(SILK,[[0,349],[.18,330]])},
 star:{echo:[.11,.6,.55],on:o=>{note(o,0,294,STAR(2));note(o,.12,880,{...STAR(1),level:.4})},off:o=>{note(o,0,587,STAR(.5));note(o,.02,880,{...STAR(.67),level:.3})},ask:o=>{note(o,0,440,STAR(1.5));note(o,.24,660,{...STAR(1.34),level:.8})},done:o=>{[440,554,659,880].forEach((f,i)=>note(o,i*.07,f,{...STAR(1),level:.7}))},unclear:o=>{note(o,0,370,{...STAR(.84),vib:.03})}},
 alive:{echo:[.03,.2,.15],on:o=>murmur(o,0,260,430,.26,OO,AH),off:o=>murmur(o,0,390,210,.32,AH,MM),ask:o=>{murmur(o,0,300,290,.14,MM,OO,.8);murmur(o,.18,310,520,.28,OO,EE)},done:o=>{murmur(o,0,330,350,.12,MM,AH);murmur(o,.15,440,470,.22,AH,EE)},unclear:o=>{murmur(o,0,290,250,.2,MM,OO);murmur(o,.2,250,330,.24,OO,MM)}}
};
/* the same loudness for all: the loudest 50 ms at one level */
function render(set,cue){const out=new Float32Array(SR*1.7),s=SETS[set];s[cue](out);echo(out,...s.echo);let end=out.length-1;const w=2205;let top=0;for(let i=0;i+w<out.length;i+=441){let e=0;for(let j=i;j<i+w;j++)e+=out[j]*out[j];top=Math.max(top,Math.sqrt(e/w))}let k=.13/top,peak=0;for(const v of out)peak=Math.max(peak,Math.abs(v*k));if(peak>.7)k*=.7/peak;for(let i=0;i<out.length;i++)out[i]*=k;while(end>0&&Math.abs(out[end])<.0008)end--;const cut=out.slice(0,Math.min(out.length,end+1)),f=Math.min(2205,cut.length);for(let i=0;i<f;i++)cut[cut.length-1-i]*=i/f;return cut}

const MOMENTS = ['on', 'off', 'ask', 'done', 'unclear'], FOLDER = join(__dirname, '../../src-tauri/src/rick/voice/cues'), HEAD = 44;
/* one channel of 16 bits */
function wav(samples) {
  const file = Buffer.alloc(HEAD + samples.length * 2);
  file.write('RIFF', 0); file.writeUInt32LE(file.length - 8, 4); file.write('WAVEfmt ', 8); file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22); file.writeUInt32LE(SR, 24); file.writeUInt32LE(SR * 2, 28); file.writeUInt16LE(2, 32); file.writeUInt16LE(16, 34);
  file.write('data', 36); file.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((sample, at) => file.writeInt16LE(Math.round(sample * 32767), HEAD + at * 2));
  return file;
}
mkdirSync(FOLDER, { recursive: true });
for (const set of Object.keys(SETS)) for (const moment of MOMENTS) writeFileSync(join(FOLDER, `${set}-${moment}.wav`), wav(render(set, moment)));
