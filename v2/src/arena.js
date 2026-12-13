import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const {cos,sin,abs,PI,sqrt}=Math;
const v=(x,y,z)=>new T.Vector3(x,y,z);
const tau=PI*2;
const coats=[
  [0xfff5ff,0xff2484,0xff76b6,0x9e2363,0xffc9e0],
  [0xeefbff,0x3053ec,0x23d8ff,0x362591,0xace8ff],
  [0xfff7de,0xff7527,0xffdf34,0xb03c47,0xffdfa7],
  [0xeeffff,0x04bb97,0x41fbd9,0x156a89,0xa6ffe8]
];
let seed=81301;
function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
const sample=a=>a[Math.floor(rand()*a.length)];
const mat=new Map();
function surface(color){
  if(color.isMaterial)return color;
  if(!mat.has(color))mat.set(color,new T.MeshPhongMaterial({color,shininess:30,specular:0x262436}));
  return mat.get(color);
}
function place(parent,obj,x,y,z){obj.position.set(x,y,z);parent.add(obj);return obj;}
const group=(parent,x=0,y=0,z=0)=>place(parent,new T.Group(),x,y,z);
const mesh=(parent,geometry,color,x=0,y=0,z=0)=>place(parent,new T.Mesh(geometry,surface(color)),x,y,z);
const bulb=new T.SphereGeometry(1,20,13),bud=new T.SphereGeometry(1,8,6),rock=new T.DodecahedronGeometry(1,0);
function ball(o,col,x,y,z,w,h=w,d=w,geo=bulb){
  const m=mesh(o,geo,col,x,y,z);m.scale.set(w,h,d);return m;
}
const pebble=(o,col,x,y,z,w,h=w,d=w)=>ball(o,col,x,y,z,w,h,d,bud);
const tube=(o,col,x,y,z,r,b,h,n=14)=>mesh(o,new T.CylinderGeometry(r,b,h,n),col,x,y,z);
const box=(o,col,x,y,z,w,h,d,r)=>mesh(o,new RoundedBoxGeometry(w,h,d,1,r),col,x,y,z);
function lock(o,col,points,w){
  const path=new T.CatmullRomCurve3(points.map(p=>v(...p)));
  const geo=new T.TubeGeometry(path,12,w,8,false);
  const pos=geo.attributes.position;
  for(let i=0;i<=12;i++){
    const center=path.getPointAt(i/12);
    for(let j=0;j<9;j++){
      const a=i*9+j;
      const p=v().fromBufferAttribute(pos,a).sub(center).multiplyScalar(.04+.96*Math.pow(1-i/12,.43)).add(center);
      pos.setXYZ(a,p.x,p.y,p.z);
    }
  }
  geo.computeVertexNormals();return mesh(o,geo,col);
}
// Bake static parts to vertex colours. Each group becomes one draw call.
function bake(o,gloss=.12){
  o.updateWorldMatrix(true,true);
  const im=o.matrixWorld.clone().invert(),parts=[];
  o.traverse(m=>{
    if(!m.isMesh)return;
    const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
    geo.applyMatrix4(im.clone().multiply(m.matrixWorld));geo.deleteAttribute('uv');
    const count=geo.attributes.position.count,colors=new Float32Array(count*3);
    for(let i=0;i<count;i++)m.material.color.toArray(colors,i*3);
    geo.setAttribute('color',new T.BufferAttribute(colors,3));parts.push(geo);
  });
  o.clear();
  const cm=new T.MeshPhongMaterial({vertexColors:true,shininess:32,specular:new T.Color(gloss,gloss,gloss)});
  const m=mesh(o,mergeGeometries(parts),cm);
  for(const geo of parts)geo.dispose();
  return m;
}
const gold=0xffb023;
function starGeometry(r,inner,depth,b){
  const s=new T.Shape();
  for(let i=0;i<10;i++){
    const a=i*PI/5,rad=i%2?inner:r;
    s[i?'lineTo':'moveTo'](sin(a)*rad,cos(a)*rad);
  }
  s.closePath();
  return new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelSegments:4}).translate(0,0,-depth/2);
}
const charm=starGeometry(.092,.046,.015,.009);
function pony(parent,id){
  const [white,base,bright,dark,light]=coats[id];
  const root=group(parent),body=group(root),parts=group(body);
  // Local forward is +Z. Round haunches, chest and arched neck.
  ball(parts,white,0,.57,-.1,.38,.386,.60);
  ball(parts,white,0,.79,.24,.32,.49,.33).rotation.x=.21;
  ball(parts,light,0,.69,.285,.344,.1,.345);
  ball(parts,base,0,.707,.29,.35,.089,.35);
  mesh(parts,charm,gold,0,.65,.65);
  for(let s of [-1,1]){
    mesh(parts,charm,bright,s*.348,.583,-.28).rotation.y=s*1.57;
    ball(parts,gold,s*.354,.59,-.275,.025,.025,.025);
  }
  for(let i=0;i<5;i++){
    let y=.81+i*.087;
    lock(parts,i%2?bright:base,[[0,y,.06],[-.09,y+.07,-.22],[-.08,y+.025,-.46],[0,y-.11,-.57]],.164);
  }
  bake(parts,.058);
  const legs=[];
  for(let side of [-1,1])for(let step of [-1,1]){
    const leg=group(body,side*.215,.54,step*.345-.07);
    tube(leg,white,0,-.23,0,.133,.11,.4);
    ball(leg,white,0,-.085,0,.14,.18,.14);
    tube(leg,gold,0,-.37,.005,.122,.126,.05);
    ball(leg,dark,0,-.444,.018,.135,.101,.153);
    bake(leg);legs.push(leg);
  }
  const tail=group(body,0,.72,-.55);
  for(let i=-1;i<=1;i++){
    const x=i*.113;
    lock(tail,i===1?dark:i?base:bright,[[x*.6,0,0],[x,.055-i*.067,-.27],[x,.01-i*.078,-.42],
      [x,-.24-i*.085,-.59],[x+.06,-.38-i*.1,-.82],[x+.06,-.34-i*.12,-1.02]],.148);
  }
  bake(tail);
  const head=group(body,0,1.205,.414),face=group(head);
  ball(face,white,0,0,0,.486,.477,.491);
  ball(face,white,0,-.105,.125,.447,.339,.425);
  ball(face,light,0,-.174,.449,.34,.215,.276);
  lock(face,0x782c68,[[-.102,-.241,.694],[0,-.274,.696],[.1,-.245,.695]],.017);
  for(let s of [-1,1]){
    const ear=group(face,s*.304,.36,-.12);
    ear.rotation.z=-s*.36;
    ball(ear,white,0,.093,0,.128,.252,.116);
    ball(ear,0xff9fbc,0,.116,.061,.076,.155,.066);
    ball(face,0x683d71,s*.116,-.109,.697,.025,.034,.019);
    ball(face,0xff9bbb,s*.347,-.133,.347,.092,.043,.038).rotation.y=s*.75;
    const eye=group(face,s*.275,.043,.387);eye.rotation.y=s*.65;
    ball(eye,0x231339,0,0,0,.108,.151,.056);
    ball(eye,dark,0,-.038,.017,.093,.104,.049);
    ball(eye,0x190c37,0,.019,.038,.081,.102,.046);
    ball(eye,0xffffff,-.033,.062,.078,.036);
    ball(eye,0xfffdff,.034,-.019,.083,.014);
    lock(eye,0x231339,[[s*.055,.105,.019],[s*.12,.12,.024],[s*.16,.166,.01]],.021);
  }
  for(let i=0;i<5;i++){
    const h=.13*i,x=.08+.082*i;
    lock(face,i%2?bright:base,[[-.21,.356-h*.16,-.22],[-x,.435-h*.24,-.12],[-.47,.26-h*.29,.01],[-.49,-.06-h*.43,-.18],[-.395,-.21-h*.46,-.38]],.148);
  }
  for(let s of [-1,1]) {
    ball(face,base,s*.18,.397,-.155,.214,.182,.355);
    lock(face,base,[[s*.05,.4,.09],[s*.245,.395,.22],[s*.39,.251,.229],[s*.44,.125,.154]],.144);
  }
  lock(face,bright,[[.255,.411,.07],[.046,.47,.23],[-.158,.366,.371],[-.301,.21,.365]],.124);
  lock(face,base,[[.191,.36,.19],[.058,.348,.387],[-.076,.251,.463],[-.136,.162,.45]],.093);
  // A tapered spiral horn with raised gold bands.
  const horn=group(face,0,.373,.254);horn.rotation.x=.43;
  tube(horn,0xffdc50,0,.28,0,.012,.117,.57);
  for(let i=0;i<5;i++){
    const r=.121-i*.021;
    ball(horn,i===0?0xff900f:gold,0,i*.10+.074,0,r,.038,r).rotation.z=.24;
  }
  bake(face,.098);
  const barrier=mesh(root,bulb,new T.MeshPhongMaterial({color:bright,transparent:true,opacity:.19,depthWrite:false,shininess:60}),0,.85,0);
  barrier.scale.set(1.02,1.04,1.21);
  return {root,body,legs,head,tail,barrier};
}
function texture(size,draw){
  const el=document.createElement('canvas');el.width=el.height=size;draw(el.getContext('2d'),size);
  const t=new T.CanvasTexture(el);t.colorSpace=T.SRGBColorSpace;return t;
}
const soft=typeof document==="undefined"?null:texture(128,(c,n)=>{
  let glow=c.createRadialGradient(64,64,0,64,64,64);
  glow.addColorStop(0,'#fff');glow.addColorStop(.55,'#ffffff9a');glow.addColorStop(1,'#ffffff00');
  c.fillStyle=glow;c.fillRect(0,0,n,n);
});
function shade(parent,w,d,a){
  const o=mesh(parent,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:soft,transparent:true,opacity:a,color:0x192148,depthWrite:false}));
  o.rotation.x=-PI/2;o.position.y=.016;return o;
}
function lawn(){
  return texture(1024,(c,n)=>{
    c.fillStyle='#7cdd8d';c.fillRect(0,0,n,n);
    for(let i=0;i<10;i++)for(let j=0;j<10;j++){
      if((i+j)%2){c.fillStyle='#27946535';c.fillRect(i*n/10,j*n/10,n/10,n/10);}
    }
    for(let i=0;i<11500;i++){
      c.fillStyle=sample(['#39a56944','#f6fa8855','#d6ffbc22','#15876d1a']);
      const x=rand()*n,y=rand()*n;
      c.fillRect(x,y,rand()*5+1,rand()*3+1);
    }
    for(let i=0;i<4;i++){
      const grad=c.createLinearGradient(0,0,0,130);
      grad.addColorStop(0,'#0a4943ba');grad.addColorStop(.37,'#13726255');grad.addColorStop(1,'#08786d00');
      c.fillStyle=grad;c.fillRect(0,0,n,140);
      c.translate(n,0);c.rotate(PI/2);
    }
    for(let i=0;i<2;i++){
      c.strokeStyle=i?'#fbfdb555':'#0d7a6344';c.lineWidth=i?3:12;
      c.beginPath();c.arc(512,512,115,0,tau);c.stroke();c.strokeRect(26,26,972,972);
    }
  });
}
function island(scene){
  const ground=mesh(scene,new T.PlaneGeometry(12.1,12.1),new T.MeshBasicMaterial({map:typeof document==="undefined"?null:lawn()}));
  ground.rotation.x=-PI/2;
  const group1=group(scene),water=[];
  box(group1,0x1b7764,0,-.42,0,12.8,.79,12.8,.27);
  box(group1,0x765386,0,-.9,0,12.4,1.25,12.4,.3);
  box(group1,0x5c376f,0,-1.32,0,11.9,1.22,11.9,.42);
  const trees=[0xff70a0,0xf15099,0xffb0aa,0xff85b6];
  function tree(parent,x,z,r){
    const a=group(parent,x,-.16,z);a.scale.setScalar(r);
    tube(a,0x803d4f,0,.84,0,.12,.26,1.71,9);
    for(let j=-1;j<=1;j+=2)tube(a,0x9b5154,j*.22,1.16,.02,.076,.132,1.02,8).rotation.z=-j*.5;
    for(let j=0;j<13;j++){
      const side=j<7,ang=j*2.4,rad=side?.73:.41;
      const x=rad*cos(ang),y=(side?1.8:2.36)+rand()*.24,z=rad*sin(ang);
      const leaf=pebble(a,side?sample(trees.slice(0,2)):sample(trees.slice(2)),x,y,z,.68,.61,.68);
      leaf.rotation.y=ang;
      for(let i=0;i<4;i++)pebble(a,sample(trees),x+rand()-.5,y+rand()-.4,z+rand()-.5,.20+rand()*.2);
    }
    pebble(a,0xffadb8,.06,2.75,-.1,.67,.58,.67);
  }
  function turret(parent,x,z){
    const a=group(parent,x,-.09,z);
    tube(a,0xffdfbc,0,.86,0,.33,.46,1.9,10);
    tube(a,0xf9ae55,0,1.62,0,.47,.36,.22,10);
    tube(a,0xfff1ce,0,1.8,0,.47,.47,.14,10);
    tube(a,0x8b46de,0,2.38,0,.02,.56,1.07,12);
    tube(a,gold,0,2.94,0,.019,.028,.49,8);
    pebble(a,0xffd460,0,2.88,0,.103);
    box(a,0xf83180,.27,3.083,0,.52,.25,.052,.02);
    for(let i=0;i<6;i++)pebble(a,0x563881,.375*sin(i*PI/3),1.16,.375*cos(i*PI/3),.105,.24,.105);
  }
  function crystal(parent,x,z,h){
    const a=group(parent,x,-.075,z);
    a.rotation.z=(rand()-.5)*.77;
    tube(a,rand()>.48?0x9b5bff:0x25c1ff,0,h*.4,0,.18,.21,h*.96,5);
    tube(a,0x94fbff,0,h*.99,0,0,.18,h*.28,5);
  }
  for(let i=0;i<4;i++){
    const a=group(group1);a.rotation.y=i*PI/2;
    const back=i<2; // front (+Z, +X)
    const dir=i===2?-1:1;
    for(let j=0;j<16;j++){
      const x=6.08-(j+.5)*.76;
      const stream=back&&abs(x)<.68;
      box(a,stream?0x5cecf8:sample([0xf7cb96,0xffdfb2,0xffedc7]),x,-.064,6.114,.749,.21,.26,.058);
      box(a,stream?0x44caee:0x218b5d,x,-.26,6.36,.82,.47,.57,.13);
      if(stream)continue;
      // small ground cover and leaning crystals
      for(let j=0;j<5;j++){
        const y=rand()*.17-.15;
        pebble(a,sample([0x27a67e,0x55cc70,0x91db51,0x198865]),x+rand()*.64-.32,y,6.48+rand()*.12,.24,.23+rand()*.09,.26);
      }
      if(j%4===1||j%5===3){
        crystal(a,x,6.52,back?.34+rand()*.41:.55+rand()*.72);
        crystal(a,x+.23,6.59,.32+rand()*.26);
      }else if(j%2===0){
        const pink=sample([0xff5d96,0xffbb34,0xfff4b4]);
        for(let n=0;n<4;n++)pebble(a,pink,x+.13*cos(n*1.57),.25+.07*rand(),6.41+.13*sin(n*1.57),.106);
        pebble(a,0xffc821,x,.313,6.39,.11);
      }
      const len=.3+rand()*1.17;
      for(let n=0;n<len;n+=.205)pebble(a,n>.6?0x218363:0x4abe69,x+sin(n*7)*.09,-.37-n,6.61,.143-n*.05,.18,.126);
    }
    for(let j=0;j<23;j++){
      const x=-6.06+j*.55;
      const block=ball(a,sample([0x774a88,0x865378,0x523676,0x503574,0x62438c]),x,-1.18,6.09,.55,.83+rand()*1.37,.51,rock);
      block.rotation.set(rand()*.19,rand()*PI,(rand()-.5)*.52);
      block.scale.y=Math.min(block.scale.y,1.13);
      const chip=ball(a,sample([0x422c67,0x54427d,0x684487]),x,-1.29,6.02,.52,.45+rand()*.9,.45,rock);
      chip.rotation.set(rand()*.31,rand(),rand()*.28);
    }
    if(!back){
      tree(a,dir*2.23,6.71,.93);tree(a,dir*4.95,6.62,.59);
      turret(a,dir*(-2.21),6.49);
    }else{
      const cascade=group(scene);cascade.rotation.y=i*PI/2;
      for(let b=0;b<12;b++){
        const h=2.1+rand()*.9;
        const ribbon=box(cascade,new T.MeshBasicMaterial({color:sample([0x74edff,0x35c8fe,0x69ddff,0x30d5f2]),transparent:true,opacity:.78}),
          (b-5.5)*.121,-h/2+.02,6.72,.132,h,.155,.064);
        ribbon.userData.height=h;water.push(ribbon);
        pebble(a,0xaffaff,(b-5.5)*.121,-.015,6.68,.115);
      }
    }
  }
  bake(group1,.038);
  return water;
}
function token(scene){
  const spinner=group(scene);
  const shell=mesh(spinner,starGeometry(.30,.175,.078,.054),new T.MeshPhongMaterial({color:0xff9910,emissive:0x7f2700,shininess:40}));
  const face=mesh(spinner,starGeometry(.264,.153,.084,.029),new T.MeshPhongMaterial({color:0xffeb36,emissive:0xc66b02,shininess:35}));
  face.position.z=.065;
  const glow=new T.Sprite(new T.SpriteMaterial({map:soft,transparent:true,color:0xffff55,opacity:.62,blending:T.AdditiveBlending,depthWrite:false}));
  spinner.add(glow);glow.scale.set(1.65,1.65,1);glow.position.z=-.22;
  return {spinner,shadow:shade(scene,.96,.96,.44)};
}
export function init(canvas) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true})||canvas.getContext('webgl',{alpha:true,antialias:true});
  if(!gl)return null;
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-10,10,7,-7,.1,100);
  camera.position.set(22,22*Math.sqrt(2/3),22);camera.lookAt(0,0,0);
  const sky=new T.HemisphereLight(0xfff3ff,0xc09afa,1.74);
  const key=new T.DirectionalLight(0xffe9c2,2.12);
  key.position.set(-2,10,6);
  const rim=new T.DirectionalLight(0xffacc7,2.21);
  rim.position.set(-5,3,-6);
  const fill=new T.DirectionalLight(0xbee7ff,.98);fill.position.set(7,3,-1);
  scene.add(sky,key,rim,fill);
  const water=island(scene);
  const ponies=coats.map((_,i)=>Object.assign(pony(scene,i),{shadow:shade(scene,2.1,1.71,.64)}));
  const stars=Array.from({length:9},()=>token(scene));
  let k=1,last=0,ratio=1,frames=0,seconds=0,prevW,prevH,prevY;
  function resize(w,h,cx,cy,scale){
    k=scale;prevW=w;prevH=h;prevY=cy;
    const unit=k*105*Math.SQRT2/6;
    camera.left=-cx/unit;camera.right=(w-cx)/unit;camera.top=cy/unit;camera.bottom=(cy-h)/unit;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.6,devicePixelRatio||1,2050/w)*ratio);
    renderer.setSize(w,h,false);
  }
  function draw(m,t,live){
    const dt=Math.min(.1,t-last);last=t;
    if(dt>0&&dt<.25){frames++;seconds+=dt;}
    if(seconds>3){
      if(frames/seconds<24&&ratio>.68){ratio*=.8;resize(prevW,prevH,Math.round(prevW/2),prevY,k);}
      seconds=0;frames=0;
    }
    water.forEach((w,i)=>{w.scale.y=.96+sin(t*4+i)*.07;w.position.y=-w.userData.height*w.scale.y/2;});
    for(const {root,shadow} of ponies){root.visible=false;shadow.visible=false;}
    for(const p of m.racers){
      const {root,body,head,legs,tail,shadow,barrier}=ponies[p.id];
      root.visible=shadow.visible=true;
      const x=p.x*6,z=p.y*6;
      const walk=live&&Math.hypot(p.vx,p.vy)>.07&&m.phase==='race';
      const a=walk?Math.atan2(p.vx,p.vy):(p.face>0?1.72:-.25);
      if(!live||!root.userData.turned)root.rotation.y=a;
      else root.rotation.y+=Math.atan2(sin(a-root.rotation.y),cos(a-root.rotation.y))*(1-Math.exp(-dt*15));
      root.userData.turned=true;
      const f=t*(p.dash>0?25:15)+p.id;
      const lev=p.dash>0?.49*sin(Math.PI*p.dash/.24):0;
      root.position.set(x,lev,z);root.scale.setScalar(live?.807:.91);
      shadow.position.set(x+.05,.016,z-.02);
      shadow.material.opacity=.68-lev*.59;
      barrier.visible=p.shield>0||p.dash>0;
      const idle=sin(t*3+p.id);
      head.rotation.x=-.17+.073*(walk?sin(f):idle);
      head.rotation.y=(walk?.04:.21)*sin(t*1.73+p.id);
      body.position.y=walk?.058+.052*cos(2*f):.016*idle;
      body.rotation.z=p.stunned?sin(t*29)*.18:0;
      legs.forEach((leg,j)=>{leg.rotation.x=walk?(j===0||j===3?.73:-.73)*sin(f):0;});
      tail.rotation.y=.35*sin(t*(walk?8:2.6)+p.id);tail.rotation.x=.17*idle;
    }
    m.stars.forEach((s,i)=>{
      const {spinner,shadow}=stars[i];
      spinner.visible=shadow.visible=s.owner===-1;
      spinner.position.set(s.x*6,.51+.083*sin(i*2+t*3.5),s.y*6);
      shadow.position.set(s.x*6,.016,s.y*6);
      spinner.quaternion.copy(camera.quaternion);
      spinner.rotateY(sin(i+t*2.3)*.6);spinner.rotateZ(sin(t*1.9+i)*.14);
      spinner.scale.setScalar(m.mode==='rush'&&m.time>=50?1.23:1);
    });
    renderer.render(scene,camera);
  }
  return {draw,resize};
}
