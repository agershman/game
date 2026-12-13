// Pre-render the same Three.js meshes for TVs without a usable WebGL context.
// Supersampled orthographic renderer with a depth buffer and screen-space occlusion.
const fs=require('node:fs'),sharp=require('sharp'),esbuild=require('esbuild');
const mod={exports:{}};
const code=esbuild.buildSync({stdin:{contents:fs.readFileSync('src/arena.js','utf8')+'\nexport {island,pony,T,token};',resolveDir:process.cwd()},format:'cjs',bundle:true,platform:'node',write:false});
Function('module','exports','require',code.outputFiles[0].text)(mod,mod.exports,require);
const {island,pony,T,token}=mod.exports;
const {min,max,abs,round,floor,sqrt,PI,cos,sin}=Math;
const s2=Math.SQRT1_2, camera=new T.OrthographicCamera(-1,1,1,-1,.1,100);
camera.position.set(22,22*sqrt(2/3),22);camera.lookAt(0,0,0);
const view=camera.position.clone().normalize();
function render(scene,w,h,cx,cy,scale,land=false){
  scene.updateMatrixWorld();
  const buf=Buffer.alloc(4*w*h),z=new Float32Array(w*h).fill(-1000);
  const lights=[[-2,10,6,1,.86,.71],[-5,3,-6,.79,.44,.58],[7,3,-1,.30,.35,.52]].map(([x,y,z,...rgb])=>{
    const pos=new T.Vector3(x,y,z).normalize(),half=pos.clone().add(view).normalize();return {pos,half,rgb};
  });
  const vertex=new T.Vector3(),normal=new T.Vector3();
  const project=(p)=>[(p.x-p.z)*s2*scale+cx,((p.x+p.z)*s2*.5-p.y*.866025)*scale+cy,p.dot(view)];
  const gamma=v=>Math.min(255,Math.round(255*Math.pow(Math.max(0,v),.4545)));
  scene.traverseVisible(o=>{
    if(!o.isMesh||o.material.opacity<.6)return;
    const A=o.geometry.attributes,ind=o.geometry.index?.array;
    const normalM=new T.Matrix3().getNormalMatrix(o.matrixWorld);
    const lawn=land&&o.geometry.type==='PlaneGeometry';
    const V=[];
    for(let j=0;j<A.position.count;j++){
      vertex.fromBufferAttribute(A.position,j).applyMatrix4(o.matrixWorld);
      normal.fromBufferAttribute(A.normal,j).applyNormalMatrix(normalM);
      const coords=project(vertex);
      let col=A.color?new T.Color().fromBufferAttribute(A.color,j):o.material.color;
      const up=.5+.5*normal.y;
      let r=.22+.2*up,g=.14+.28*up,b=.32+.21*up;
      let spec=.085*Math.pow(1-max(0,normal.dot(view)),3);
      for(const {pos,half,rgb} of lights){
        const diffuse=max(0,normal.dot(pos));
        spec+=(land?.055:.25)*Math.pow(max(0,normal.dot(half)),40);
        r+=diffuse*rgb[0];g+=diffuse*rgb[1];b+=diffuse*rgb[2];
      }
      V.push([...coords,gamma(col.r*r+spec),gamma(col.g*g+spec),gamma(col.b*b+spec)]);
    }
    const n=ind?ind.length:V.length;
    for(let k=0;k<n;k+=3){
      const a=V[ind?ind[k]:k],b=V[ind?ind[k+1]:k+1],c=V[ind?ind[k+2]:k+2];
      const x0=max(0,floor(min(a[0],b[0],c[0]))),x1=min(w-1,floor(max(a[0],b[0],c[0])));
      const y0=max(0,floor(min(a[1],b[1],c[1]))),y1=min(h-1,floor(max(a[1],b[1],c[1])));
      const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-dy*ex;
      if(!det)continue;
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const s=x+.5-a[0],t=y+.5-a[1],u=(s*ey-t*ex)/det,p=(t*dx-s*dy)/det,f=1-u-p;
        if(u<0||p<0||f<0)continue;
        const i=y*w+x,d=f*a[2]+u*b[2]+p*c[2];
        if(d<z[i])continue;
        z[i]=d;
        if(lawn){
          const X=((y-cy)+(x-cx)*.5)/s2/scale,Z=((y-cy)-(x-cx)*.5)/s2/scale;
          const grid=(floor((X+6)/1.2)+floor((Z+6)/1.2))%2;
          const edge=max(abs(X),abs(Z));
          const d2=sqrt(X*X+Z*Z);
          const glow=abs(d2-1.33)<.025||abs(edge-5.75)<.021?28:0;
          const k=grid*9+sin(13*X+7*Z)*1.1+sin(Z*28+X*27)*1.3+(Math.random()-.5)*13+glow;
          const shade=max(0,edge-4.9)**2*36;
          buf[i*4]=max(0,97+k*1.55-shade);buf[i*4+1]=min(255,195+k-shade);buf[i*4+2]=115+k*.7-shade*.42;
        } else for(let j=0;j<3;j++)buf[i*4+j]=round(a[j+3]*f+b[j+3]*u+c[j+3]*p);
        buf[i*4+3]=255;
      }
    }
  });
  const offsets=[];
  for(let i=0;i<26;i++){
    const r=scale*(land?.56:.19)*((i+1)/26)**1.6;
    offsets.push([round(r*cos(i*2.4))+w*round(r*sin(i*2.4)),r/scale]);
  }
  for(let i=0;i<w*h;i++){
    if(z[i]<-999)continue;
    let ao=0;
    for(const [k,r] of offsets){
      const dz=z[i+k]-z[i];
      if(dz>r*.9&&dz<r*10)ao+=.029;
    }
    for(let j=0;j<3;j++)buf[i*4+j]*=1-ao*(j===2?.7:1);
  }
  return sharp(buf,{raw:{width:w,height:h,channels:4}});
}
async function main(){
  const land=new T.Scene();
  island(land);
  await render(land,3120,2064,1560,978,6*105*Math.SQRT2/6,true).resize(1560).webp({quality:94}).toFile('public/island.webp');
  const tokens=new T.Scene();
  const {spinner}=token(tokens);spinner.quaternion.copy(camera.quaternion);
  await render(tokens,300,300,150,150,330).resize(128).webp({quality:95}).toFile('public/star.webp');
  for(let id=0;id<4;id++){
    const scene=new T.Scene();
    const {root,body,legs,head,tail,barrier}=pony(scene,id);barrier.visible=false;
    let items=[];
    for(let row=0;row<3;row++)for(let col=0;col<8;col++){
      root.rotation.y=PI/4+PI*col/4;
      const pose=[0,1,-1][row];
      head.rotation.x=-.24+.05*pose;tail.rotation.y=.26*pose;
      legs.forEach((leg,j)=>leg.rotation.x=pose*(j===0||j===3?.73:-.73));
      const input=await render(scene,320,320,160,245,100).resize(160).png().toBuffer();
      items.push({input,top:row*160,left:col*160});
    }
    await sharp({create:{width:1280,height:480,channels:4,background:'#00000000'}}).composite(items).webp({quality:93}).toFile('public/pony'+id+'.webp');
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
