// Sculpts our original products from signed distance fields and writes compact meshes.
// usage: node scripts/sculpt.mjs <name>
import fs from 'node:fs'
const V=(x,y,z)=>[x,y,z], sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], len=a=>Math.hypot(a[0],a[1],a[2])
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), mix=(a,b,t)=>a+(b-a)*t
const smin=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25}
const smax=(a,b,k)=>-smin(-a,-b,k)
const ell=(p,c,r)=>{const q=sub(p,c),a=Math.hypot(q[0]/r[0],q[1]/r[1],q[2]/r[2]),b=Math.hypot(q[0]/r[0]**2,q[1]/r[1]**2,q[2]/r[2]**2);return b<1e-6?-Math.min(...r):a*(a-1)/b}
const cap=(p,a,b,r1,r2)=>{const pa=sub(p,a),ba=sub(b,a),h=clamp((pa[0]*ba[0]+pa[1]*ba[1]+pa[2]*ba[2])/(ba[0]**2+ba[1]**2+ba[2]**2),0,1);return Math.hypot(pa[0]-ba[0]*h,pa[1]-ba[1]*h,pa[2]-ba[2]*h)-mix(r1,r2,h)}
const chain=(p,pts,k=.05)=>{let d=1e9;for(let i=0;i<pts.length-1;i++)d=smin(d,cap(p,pts[i],pts[i+1],pts[i][3],pts[i+1][3]),k);return d}
const curve=(ctrl,n)=>{const out=[];for(let i=0;i<=n;i++){const t=i/n*(ctrl.length-1),j=Math.min(Math.floor(t),ctrl.length-2),f=t-j,g=k=>ctrl[clamp(k,0,ctrl.length-1)],a=g(j-1),b=g(j),c=g(j+1),d=g(j+2);out.push(b.map((_,m)=>.5*(2*b[m]+(c[m]-a[m])*f+(2*a[m]-5*b[m]+4*c[m]-d[m])*f*f+(3*b[m]-a[m]-3*c[m]+d[m])*f**3)))}return out}
const rotY=(p,a)=>{const c=Math.cos(a),s=Math.sin(a);return[p[0]*c-p[2]*s,p[1],p[0]*s+p[2]*c]}

// ---- Elephant: faces +z, stands on y=0, trunk raised for luck
const trunk=curve([[0,1.42,.95,.27],[0,1.12,1.26,.21],[0,.98,1.56,.165],[0,1.16,1.84,.14],[0,1.5,1.93,.12],[0,1.78,1.8,.115],[0,1.86,1.62,.12]],26)
const tail=curve([[0,1.2,-1.02,.07],[.05,.95,-1.2,.05],[.1,.68,-1.2,.045],[.12,.55,-1.16,.075]],10)
const elephant=p=>{
  const m=[Math.abs(p[0]),p[1],p[2]]
  let d=ell(p,V(0,1.08,-.2),V(.68,.66,.9))
  d=smin(d,ell(p,V(0,1.18,-.52),V(.6,.6,.55)),.2)
  let h=ell(p,V(0,1.56,.74),V(.47,.5,.45))
  h=smin(h,ell(m,V(.17,1.92,.66),V(.23,.19,.25)),.16)
  h=smin(h,ell(m,V(.24,1.36,.92),V(.2,.2,.2)),.14)
  d=smin(d,h,.26)
  for(const [z,x] of [[.38,.36],[-.7,.36]]) d=smin(d,cap(m,V(x,.72,z),V(x+.02,.2,z+.01),.27,.235),.16)
  d=smax(d,-p[1]+.0,.05)
  let t=chain(p,trunk,.06); const a=Math.atan2(p[1]-1.42,p[2]-1.4); t+=.011*Math.sin(a*24)*clamp((p[2]-1.32)*5,0,1)
  d=smin(d,t,.15)
  d=smax(d,-cap(p,V(0,1.87,1.6),V(0,1.93,1.42),.06,.07),.03)
  // ears: thin, cupped, tilted
  const q=sub(m,V(.72,1.6,.5)); const c=Math.cos(.55),s=Math.sin(.55); const e=[q[0]*c-q[2]*-s,q[1],-q[0]*s*-1*-1+q[2]*c]
  const lo=clamp(-e[1]+.1,0,.8), ex=e[0]*(1+.75*lo)-.04, cup=.42*(e[0]*e[0]+e[1]*e[1]*.5)-.02*Math.sin(e[1]*9)*clamp(e[0]*2,0,1)
  let ear=ell([ex,e[1]+.1*Math.abs(e[0]),e[2]+cup],V(0,-.06,0),V(.5,.64,.1))*.85
  d=smin(d,ear,.07)
  // tusks
  d=smin(d,chain(m,[[.22,1.27,1.02,.08],[.27,1.12,1.24,.07],[.27,1.12,1.42,.052],[.24,1.2,1.56,.03]],.04),.03)
  d=smin(d,chain(p,tail,.04),.06)
  // eye: a carved lid line with a bead
  d=smax(d,-(len(sub(m,V(.41,1.6,1.02)))-.062),.03); d=Math.min(d,len(sub(m,V(.372,1.6,.985)))-.056)
  // toes
  for(const z of [.38,-.7]) for(const k of [-.55,0,.55]) d=smin(d,len(sub(m,V(.38+Math.sin(k)*.21,.06,z+Math.cos(k)*.21)))-.062,.025)
  // saddle cloth, embossed with a stepped border
  const band=Math.max(Math.abs(p[2]+.22)-.42,.78-p[1]); const body=ell(p,V(0,1.08,-.2),V(.68,.66,.9))
  d=Math.min(d,smax(body-.05,band,.03)); d=Math.min(d,smax(body-.085,Math.max(Math.abs(Math.abs(p[2]+.22)-.36)-.022,.78-p[1]),.02)); d=Math.min(d,smax(body-.085,Math.max(Math.abs(p[2]+.22)-.38,Math.abs(p[1]-.85)-.022),.02))
  const u=(p[2]+.22),dots=Math.hypot(((u+.36)%.18+.18)%.18-.09,((p[1])%.18+.18)%.18-.09)-.034
  if(Math.abs(u)<.3&&p[1]>.94) d=Math.min(d,smax(body-.075,dots,.02))
  return d}

// ---- Octopus: eight curling arms
const arms=[...Array(8)].map((_,i)=>{const a=i/8*6.283+.39,s=i%2?1:-1,l=i%2?1:.86;return curve([[0,.62,0,.2],[.42,.36,0,.17],[.78*l,.12,.1*s,.125],[1.12*l,.1,.3*s,.1],[1.22*l,.1,.62*s,.075],[.98*l,.1,.76*s,.055],[.86*l,.1,.58*s,.04]].map(q=>[...rotY(q,a),q[3]]),16)})
const octopus=p=>{const m=[Math.abs(p[0]),p[1],p[2]]
  let d=ell(p,V(0,1.18,-.06),V(.58,.62,.56)); d=smin(d,ell(p,V(0,.72,0),V(.42,.32,.42)),.2)
  for(const a of arms) d=smin(d,chain(p,a,.04),.1)
  d=smax(d,-p[1],.03)
  d=smin(d,len(sub(m,V(.25,1.0,.46)))-.135,.03); d=smax(d,-(len(sub(m,V(.27,1.02,.6)))-.055),.02)
  const sm=Math.max(Math.abs(Math.hypot(p[0],p[1]-.86)-.1)-.018,p[1]-.84); d=smax(d,-Math.max(sm,.38-p[2]),.02)
  return d}

// ---- Gyroid orb: impossible to mould, only printable
const gyroid=p=>{const c=V(0,1,0),q=sub(p,c),s=6.4,g=(Math.sin(q[0]*s)*Math.cos(q[1]*s)+Math.sin(q[1]*s)*Math.cos(q[2]*s)+Math.sin(q[2]*s)*Math.cos(q[0]*s))/s/1.25
  return smax(Math.abs(g)-.052,len(q)-1,.03)}

// ---- Cat, curled loaf, head up
const ctail=curve([[0,.3,-.8,.15],[.5,.2,-.95,.14],[.9,.17,-.55,.13],[.95,.17,.0,.12],[.8,.17,.4,.1]],18)
const cat=p=>{const m=[Math.abs(p[0]),p[1],p[2]]
  let d=ell(p,V(0,.58,-.2),V(.66,.6,.85)); d=smin(d,ell(p,V(0,.75,.3),V(.45,.55,.42)),.25)
  let h=ell(p,V(0,1.42,.5),V(.5,.42,.42)); h=smin(h,ell(m,V(.12,1.28,.87),V(.15,.11,.11)),.08)
  h=smin(h,cap(m,V(.3,1.68,.44),V(.4,2.0,.42),.16,.035),.09); h=smax(h,-cap(m,V(.32,1.74,.56),V(.4,1.95,.5),.075,.02),.03)
  d=smin(d,h,.16); d=smin(d,cap(m,V(.24,.5,.55),V(.24,.1,.78),.17,.14),.1); d=smin(d,chain(p,ctail,.05),.06)
  d=smax(d,-p[1],.04)
  const ex=Math.max(Math.abs(Math.hypot(m[0]-.21,p[1]-1.42)-.085)-.017,p[1]-1.42); d=smax(d,-Math.max(ex,.6-p[2]),.02)
  d=smin(d,ell(p,V(0,1.345,.98),V(.05,.035,.035)),.01)
  return d}

const SH={elephant:[elephant,[-1.35,-.06,-1.4],[1.35,2.3,2.15],178],octopus:[octopus,[-1.5,-.06,-1.5],[1.5,1.95,1.5],140],gyroid:[gyroid,[-1.08,-.08,-1.08],[1.08,2.08,1.08],84],cat:[cat,[-1.2,-.06,-1.25],[1.2,2.12,1.2],125]}

function nets(f,lo,hi,res){
  const size=hi.map((h,i)=>h-lo[i]),s=Math.max(...size)/res,n=size.map(v=>Math.ceil(v/s)+1),[nx,ny,nz]=n,F=new Float32Array(nx*ny*nz),id=(x,y,z)=>x+nx*(y+ny*z)
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)F[id(x,y,z)]=f([lo[0]+x*s,lo[1]+y*s,lo[2]+z*s])
  const vi=new Int32Array(F.length).fill(-1),P=[],Q=[]
  for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){let c=0,a=[0,0,0];const g=(i,j,k)=>F[id(x+i,y+j,z+k)]
    for(let e=0;e<12;e++){const ax=e>>2,u=e&1,v=(e>>1)&1,A=[0,0,0],B=[0,0,0];A[(ax+1)%3]=B[(ax+1)%3]=u;A[(ax+2)%3]=B[(ax+2)%3]=v;B[ax]=1;const fa=g(...A),fb=g(...B);if((fa<0)!==(fb<0)){const t=fa/(fa-fb);for(let k=0;k<3;k++)a[k]+=A[k]+(B[k]-A[k])*t;c++}}
    if(c){vi[id(x,y,z)]=P.length/3;P.push(lo[0]+(x+a[0]/c)*s,lo[1]+(y+a[1]/c)*s,lo[2]+(z+a[2]/c)*s)}}
  for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){const a=F[id(x,y,z)]<0;const st=[[1,0,0],[0,1,0],[0,0,1]]
    for(let ax=0;ax<3;ax++){const b=F[id(x+st[ax][0],y+st[ax][1],z+st[ax][2])]<0;if(a===b)continue;const u=st[(ax+1)%3],v=st[(ax+2)%3],w=(i,j)=>vi[id(x-i*u[0]-j*v[0],y-i*u[1]-j*v[1],z-i*u[2]-j*v[2])];let q=[w(0,0),w(1,0),w(1,1),w(0,1)];if(!a)q.reverse();Q.push(q)}}
  const N=[],e=s*.4;for(let i=0;i<P.length;i+=3){const p=[P[i],P[i+1],P[i+2]],g=[0,1,2].map(k=>{const a=[...p],b=[...p];a[k]+=e;b[k]-=e;return f(a)-f(b)}),l=len(g)||1;N.push(g[0]/l,g[1]/l,g[2]/l)}
  return{P,N,Q}}

const name=process.argv[2],lite=process.argv[3]==='lite',[f,lo,hi,res0]=SH[name],res=lite?Math.round(res0*.5):res0,file=`public/models/${name}${lite?'-lite':''}.json`,t0=Date.now()
const M=nets(f,lo,hi,res),W=nets(f,lo,hi,34)
const seen=new Set(),L=[];for(const q of W.Q)for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],k=a<b?a+'_'+b:b+'_'+a;if(!seen.has(k)){seen.add(k);L.push(a,b)}}
const I=[];for(const q of M.Q)I.push(q[0],q[1],q[2],q[0],q[2],q[3])
// layout: header(5 u32) | pos int16*3+pad | nor int8*4 | idx u32 | wire pos int16*4 | wire idx u16
const K=8000,q16=a=>{const o=new Int16Array(a.length/3*4);for(let i=0;i<a.length/3;i++)for(let k=0;k<3;k++)o[i*4+k]=Math.round(a[i*3+k]*K);return o},n8=new Int8Array(M.N.length/3*4);for(let i=0;i<M.N.length/3;i++)for(let k=0;k<3;k++)n8[i*4+k]=Math.round(M.N[i*3+k]*127)
const parts=[new Uint32Array([M.P.length/3,I.length,W.P.length/3,L.length,K]),q16(M.P),n8,new Uint32Array(I),q16(W.P),new Uint16Array(L)]
fs.writeFileSync(file,JSON.stringify([{data:Buffer.concat(parts.map(a=>Buffer.from(a.buffer))).toString("base64")}]))
console.log(name,M.P.length/3,'verts',I.length/3,'tris',(fs.statSync(file).size/1e6).toFixed(2)+'MB',Date.now()-t0+'ms')
