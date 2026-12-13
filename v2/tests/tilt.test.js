'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const TiltSteering=require('../public/tilt');
const Game=require('../public/game');

function phone(requestPermission) {
  const device=Object.assign(new EventTarget(),{
    DeviceOrientationEvent:{requestPermission}, isSecureContext:true,
    document:{hidden:false}, screen:{orientation:{angle:0}},
    setTimeout(fn){this.expire=fn;return 1;},
    clearTimeout(){this.expire=null;}
  });
  const messages=[];
  let move;
  const tilt=new TiltSteering(device,msg=>{if(msg)messages.push(msg);},(x,y)=>{move=[x,y];});
  function sample(beta,gamma){
    device.dispatchEvent(Object.assign(new Event('deviceorientation'),{beta,gamma}));
    return move;
  }
  return {device,tilt,messages,sample};
}

test('Tilt starts off, centers on the first valid sample, and stops immediately on recenter or Touch',async()=>{
  const {device,tilt,sample}=phone();
  assert.equal(sample(10,20),undefined);
  await tilt.enable();
  sample(null,20);sample(15,NaN);
  assert.equal(tilt.active,false);
  assert.deepEqual(sample(35,-8),[0,0]);
  assert.equal(device.expire,null);
  assert.equal(tilt.active,true);
  assert.ok(sample(32,-5).every(v=>v===0));
  assert.deepEqual(sample(35,15),[1,0]);
  assert.ok(sample(25,-8)[1]<0);
  assert.ok(sample(45,-8)[1]>0);
  assert.ok(sample(35,-20)[0]<0);
  tilt.recenter();
  assert.deepEqual(sample(null,null),[0,0]);
  assert.deepEqual(sample(8,5),[0,0]);
  assert.deepEqual(sample(31,28),[1,1]);
  tilt.disable();
  assert.deepEqual(sample(12,0),[0,0]);
});

test('Rightward tilt moves the racer right on the isometric display at every rotation',async()=>{
  const {device,tilt,sample}=phone();
  await tilt.enable();
  for(const [angle,beta,gamma] of [[0,0,23],[90,23,0],[180,0,-23],[270,-23,0]]){
    device.screen.orientation.angle=angle;
    assert.ok(sample(10,5).every(v=>v===0));
    const move=sample(10+beta,5+gamma);
    const g=Game.make([{id:0,name:'Rosie'}]);
    g.time=0;
    Game.step(g,[move]);
    const {vx,vy}=g.racers[0];
    assert.ok(vx-vy>0);
    assert.equal(vx+vy,0);
    assert.ok(sample(10-gamma,5+beta)[1]<0);
  }
  device.screen.orientation=undefined;
  device.orientation=-90;
  sample(0,0);
  assert.equal(sample(-23,0)[0],1);
});

test('Denied access, insecure connections and silent sensors leave Touch available',async()=>{
  for(const configure of [
    d=>{d.isSecureContext=false;},
    d=>{delete d.DeviceOrientationEvent;},
    d=>{d.DeviceOrientationEvent.requestPermission=async()=>'denied';},
    d=>{d.DeviceOrientationEvent.requestPermission=async()=>{throw Error();};},
    ()=>{}
  ]){
    const {device,tilt,sample,messages}=phone();
    configure(device);
    await tilt.enable();
    if(device.expire)device.expire();
    sample(0,0);sample(30,30);
    assert.equal(tilt.active,false);
    assert.equal(tilt.pending,false);
    assert.match(messages[0],/Touch/);
  }
});

test('A late permission response cannot re-enable tilt after leaving or switching to touch',async()=>{
  let grant;
  const {device,tilt,sample}=phone(()=>new Promise(resolve=>{grant=resolve;}));
  const pending=tilt.enable();
  tilt.disable();
  grant('granted');
  await pending;
  assert.equal(device.expire,null);
  device.DeviceOrientationEvent.requestPermission=async()=>'granted';
  await tilt.enable();
  device.document.hidden=true;
  sample(20,5);
  assert.equal(tilt.active,false);
  device.document.hidden=false;
  assert.deepEqual(sample(5,25),[0,0]);
  assert.equal(tilt.active,true);
});
