'use strict';
const $=id=>document.getElementById(id);
const icon=id=>'<svg aria-hidden="true"><use href="#i-'+id+'"/></svg>';
const btn=(id,label,style='action gold')=>'<button class="'+style+'" id="'+id+'">'+label+'</button>';
const show=(id,yes=true)=>$(id).hidden=!yes;
const html=(id,value)=>$(id).innerHTML=value;
const on=(id,fn)=>{if($(id))$(id).onclick=fn};
const thumb=Art.horses.map((_,i)=>'icon'+i+'.webp');
const pic=i=>'<img alt="" src="'+thumb[i]+'">';
const color=i=>Art.colors[i];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const keys=new Set();
const renderer=makeRenderer($('world'));

let audio=null,muted=false,g=null,role='',aim=null,solo=false,seen=0,clock=0,scoreKey='',lastCount='',state=null,notice,back=null;
let channel=null,code='',myId=-1,config=null,prevView='',locked=null,wake=null;
let dashPending=false,mode='rush',snapshotTime=0;
let move=[0,0],pointer=null,seq=0,wasMoving=false;
const touchDevice=matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints>0;
const tilt=new TiltSteering(window,updateTilt,(x,y)=>{
  if(pointer===null)steer(x,y);
});
function toast(t,ms=3000){
  clearTimeout(notice);$('status').textContent=t;show('status',!!t);
  if(t)notice=setTimeout(()=>show('status',false),ms);
}
function unlock(){
  try{if(!audio)audio=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();}catch{}
}
function note(hz,d=.12,delay=0,shape='sine'){
  if(!audio||muted)return;
  const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime+delay;
  o.type=shape;o.frequency.value=hz;v.gain.setValueAtTime(.0001,t);
  v.gain.exponentialRampToValueAtTime(.07,t+.008);v.gain.exponentialRampToValueAtTime(.0001,t+d);
  o.connect(v);v.connect(audio.destination);o.start(t);o.stop(t+d+.02);
}
function sound(kind){
  if(kind==='star'){note(880);note(1320,.2,.065);}
  else if(kind==='over')[523,659,784,1047,1319].forEach((hz,i)=>note(hz,.38,i*.09));
  else{note(164,.14,0,'triangle');note(95,.22,.065,'triangle');}
}
async function stayAwake(){
  try{if(navigator.wakeLock&&(!wake||wake.released)&&!document.hidden)wake=await navigator.wakeLock.request('screen');}catch{}
}
document.addEventListener('click',e=>{if(e.target.closest('button')){unlock();note(622,.075);}},true);
on('sound',()=>{muted=!muted;html('sound',icon(muted?'muted':'volume'));$('sound').setAttribute('aria-label',muted?'Enable sound':'Mute sound');});
on('full',async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{toast('Use the full screen option in your browser.');}
});
if(!document.fullscreenEnabled)show('full',false);
function modal(title,body,close=null,wide=false){
  back=close;$('stage').setAttribute('inert','');
  $('panel').className=wide?'wide':'';
  html('panel',(close?'<button id="close" class="small" aria-label="Close">'+icon('close')+'</button>':'')+'<h2 id="heading">'+title+'</h2>'+body);
  show('overlay');on('close',close);
  const el=$('panel').querySelector('input,button.action:not([disabled])')||$('close')||$('panel').querySelector('button');
  if(el)el.focus({preventScroll:true});
}
function clearModal(){$('stage').removeAttribute('inert');show('overlay',false);html('panel','');back=null;}
function home(leave=true){
  if(leave&&channel)send({op:'leave'});
  if(channel)channel.close();
  channel=null;role='';g=null;solo=false;aim=null;keys.clear();state=null;
  prevView='';code='';myId=-1;lastCount='';seen=0;scoreKey='';move=[0,0];pointer=null;tilt.disable();
  ['home','brand','help','stage'].forEach(id=>show(id));
  ['control','scores','raceFooter','count','guide'].forEach(id=>show(id,false));
  clearModal();toast('');html('control','');
  if(location.hash)history.replaceState(null,'',location.pathname);
  try{sessionStorage.removeItem('race');if(wake)wake.release();}catch{}
}
function help(){
  modal('How to play',
    '<div class="row"><img class="avatar" src="'+Art.star.src+'"><div><strong>Grab the stars</strong>Rush lasts 60 seconds. Stars come back, and each is worth two points in the final 10 seconds.</div></div>'+
    '<div class="row">'+pic(0)+'<div><strong>Watch the edge</strong>Bump a rival or the rim to lose one star. Dash through rivals to dodge. In Classic you drop all your stars, and the last pickup ends the race.</div></div>'+
    '<div class="row">'+pic(1)+'<div><strong>Play together</strong>Host on a TV or laptop. Up to four phones can scan the QR or enter the room code. Drag the joystick to steer.</div></div>'+
    '<p>On a phone, choose Tilt and lean toward the direction you want to go. Recenter if you change your grip.</p>'+
    '<p>Solo also supports tapping the island, arrow keys or WASD. Space dashes.</p>'+btn('ok','Got it'),clearModal);
  on('ok',clearModal);
}
on('help',help);
function dash(){
  if(solo)dashPending=true;
  else if(role==='player')send({op:'dash'});
}
function readyDash(t){
  const b=$('dash');
  if(!b)return;
  b.disabled=t>0;
  const value=t>0?'Dash '+(t/10).toFixed(1):'Dash';
  if(b.textContent!==value)b.textContent=value;
}
function hud(){
  if(!g)return;
  if(g.mode==='rush'&&$('clock')){
    const secs=Math.min(60,Math.max(0,Math.ceil(60-g.time)));
    const val=(secs<=10?'2×  ':'')+(secs===60?'1:00':'0:'+String(secs).padStart(2,'0'));
    if($('clock').textContent!==val){
      $('clock').textContent=val;
      $('clock').classList.toggle('hot',secs<=10);
      if(secs===10){note(659);note(988,.27,.09);toast('Double stars!',1600);}
    }
    if(solo)readyDash(Math.ceil(g.racers[0].cooldown*10));
  }
  const sig=g.racers.map(p=>p.name+':'+p.id+':'+p.score).join();
  if(sig!==scoreKey){
    scoreKey=sig;
    html('scores',g.racers.map(p=>'<div class="score" style="border-color:'+color(p.id)+'">'+pic(p.id)+'<span>'+esc(p.name)+'</span><b>'+p.score+'</b></div>').join(''));
  }
  const text=g.phase==='paused'||g.phase==='over'?'':g.time<0?String(Math.ceil(-g.time)):g.time<.48?'Go!':'';
  if(lastCount!==text){lastCount=text;$('count').textContent=text;show('count',!!text);if(text)note(text==='Go!'?960:480,.26);}
  for(const e of g.events){
    if(e.seq<=seen)continue;
    seen=e.seq;renderer.burst(e,clock);sound(e.type);
    if(solo&&e.id===0&&e.type!=='star')aim=null;
  }
}
function playUI(){
  clearModal();seen=0;scoreKey='';lastCount='';aim=null;keys.clear();
  show('home',false);show('brand',false);show('help',false);show('scores');show('raceFooter');show('count',false);
  const info=solo?soloHint():'Room '+code;
  html('raceFooter','<span class="hint">'+info+'</span>'+(g.mode==='rush'?'<b id="clock"></b>'+(solo?btn('dash','Dash','action gold'):''):'')+(role==='watch'?btn('exit','Leave','plain'):btn('pause',icon('pause'),'small')));
  on('dash',dash);on('exit',()=>home());on('pause',()=>operate('pause'));
  if($('pause'))$('pause').setAttribute('aria-label','Pause');
  updateTilt();
  hud();
}
function startSolo(){
  solo=true;role='solo';stayAwake();
  dashPending=false;g=Game.make(Game.names.map((name,id)=>({id,name:id?name:'You',bot:!!id})),mode);
  playUI();
}
function options(selected){
  return '<div class="modes modeSelect"><button id="rushMode" aria-pressed="'+(selected==='rush')+'">Rush</button><button id="classicMode" aria-pressed="'+(selected==='classic')+'">Classic</button></div><p class="rules">'+
    (selected==='rush'?'60 seconds. Dash past rivals. Double points in the last 10!':'Grab all nine stars to finish. A bump costs your whole score.')+'</p>';
}
function chooseMode(fn){
  on('rushMode',()=>fn('rush'));on('classicMode',()=>fn('classic'));
}
function soloMenu(){
  modal('Solo race',options(mode)+steeringOptions()+btn('race',icon('play')+'Start race'),()=>{
    tilt.disable();clearModal();toast('');
  });
  bindSteering();
  chooseMode(m=>{mode=m;soloMenu();});on('race',startSolo);
}
on('solo',soloMenu);
function operate(op){
  if(!solo)return send({op});
  if(op==='pause'&&g&&g.phase!=='over'){
    g.phase='paused';lastCount='';show('count',false);aim=null;keys.clear();paused();
  }else if(op==='resume'){g.phase=g.time<0?'count':'race';clearModal();}
  else if(op==='start')startSolo();
}
function paused(){
  const missing=state&&state.players.filter(p=>!p.online).map(p=>esc(p.name));
  const msg=state&&!state.display?'Waiting for the main display…':missing&&missing.length?'Reconnecting '+missing.join(', ')+'…':'';
  modal('Paused',(msg?'<p>'+msg+'</p>':'')+(solo?steeringOptions():'')+(role==='watch'?'<p>Waiting for the host</p>':msg?'':btn('resume','Resume'))+
    (role==='host'?'<div>'+btn('lobby','Back to lobby','plain')+'</div>':'')+'<div>'+btn('quit',role==='host'?'End room':'Leave game','plain')+'</div>');
  on('quit',()=>home());on('lobby',()=>operate('lobby'));on('resume',()=>operate('resume'));
  if(solo)bindSteering();
}
function results(){
  const best=Game.winners(g);sound('over');
  const title=best.length>1?'Tie game!':esc(best[0].name)+(best[0].name==='You'?' win!':' wins!');
  modal(title,'<div class="ranks">'+g.racers.slice().sort((a,b)=>b.score-a.score).map(p=>
    '<div class="row">'+pic(p.id)+'<span>'+esc(p.name)+'</span><b>'+p.score+' ★</b></div>').join('')+'</div>'+
    (role==='watch'?'<p>Waiting for another race</p>':btn('again','Race again'))+
    '<div>'+btn('return',role==='host'?'Back to lobby':'Main menu','plain')+'</div>');
  on('again',()=>operate('start'));on('return',()=>role==='host'?operate('lobby'):home());
}
const has=(a,b)=>keys.has(a)||keys.has(b)?1:0;
function steering(){
  const dir=[has('ArrowRight','d')-has('ArrowLeft','a'),has('ArrowDown','s')-has('ArrowUp','w')];
  if(dir[0]||dir[1])return dir;
  return aim&&solo?renderer.target(g.racers[0],...aim):move;
}
document.addEventListener('keydown',e=>{
  if(e.code==='Space'&&(solo||role==='player')&&((g||state).phase==='race')){
    e.preventDefault();if(!e.repeat)dash();return;
  }
  if(e.key==='Escape'||e.keyCode===10009||e.keyCode===461){
    if(back)back();
    else if(g&&role!=='watch'&&g.phase!=='over')operate(g.phase==='paused'?'resume':'pause');
    return;
  }
  if(e.target.tagName==='INPUT'){
    if(e.key==='ArrowDown'&&$('nick')){e.preventDefault();(e.target===$('room')?$('nick'):$('connect')).focus();}
    return;
  }
  if(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','w','a','s','d'].includes(e.key)){
    e.preventDefault();aim=null;keys.add(e.key);
    if(!solo&&role!=='player'){
      const area=$('overlay').hidden?$('stage'):$('panel');
      const list=Array.from(area.querySelectorAll('button,a,input')).filter(b=>b.offsetWidth&&!b.disabled);
      if(!role&&$('overlay').hidden&&!list.includes(document.activeElement)){$('host').focus();return;}
      const i=list.indexOf(document.activeElement);
      if(list.length)list[i===-1?0:(i+list.length+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1))%list.length].focus();
    }
  }
  if(e.key==='Enter'&&document.activeElement===document.body&&!role&&$('overlay').hidden)$('host').click();
});
document.addEventListener('keyup',e=>keys.delete(e.key));
function release(){keys.clear();pointer=null;aim=null;steer(0,0);if(tilt.active)tilt.recenter();}
window.addEventListener('blur',release);
document.addEventListener('visibilitychange',()=>{
  release();
  if(document.hidden&&solo&&g&&g.phase==='race')operate('pause');
  if(!document.hidden&&role)stayAwake();
});
function pointAt(e){
  if(!solo||!g||!['count','race'].includes(g.phase))return;
  aim=[e.clientX,e.clientY+Math.min(innerHeight/348,innerWidth/468)*8];
  if(tilt.active)$('world').setPointerCapture(e.pointerId);
}
$('world').onpointerdown=pointAt;
$('world').onpointermove=e=>{if(e.buttons)pointAt(e)};
$('world').onlostpointercapture=()=>{if(tilt.active)aim=null;};
let prev=0,pool=0;
function frame(ms){
  clock=ms/1000;
  if(solo&&g){
    pool+=Math.min(.12,(ms-prev)/1000);
    if(g.phase!=='paused'&&g.phase!=='over'){
      while(pool>=1/60){Game.step(g,[[...steering(),dashPending]]);dashPending=false;pool-=1/60;}
      hud();if(g.phase==='over')results();
    }else pool=0;
  }
  prev=ms;
  if(role!=='player'){
    // Between 20 Hz snapshots, advance at most one tick from the last known
    // velocity. A lost connection can never leave a racer running off the map.
    let view=g;
    if(g&&!solo&&g.phase==='race'){
      const d=Math.min(.05,Math.max(0,(ms-snapshotTime)/1000));
      view={...g,racers:g.racers.map(p=>({...p,
        x:Game.clamp(p.x+p.vx*d,-.947,.947),
        y:Game.clamp(p.y+p.vy*d,-.947,.947)}))};
    }
    renderer.draw(view,clock);
  }
  requestAnimationFrame(frame);
}
frame(0);

// Session keys are random and independent of the room code and nickname.
const alphabet='ABCDEFGHJKMNPQRSTUVWXYZ';
function random(n,chars){return Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>chars[b%chars.length]).join('');}
function send(m){if(channel)channel.send(m);}
function joinForm(value='',name=''){
  modal('Join game','<form id="entry"><label for="room">Room code</label>'+
    '<input required autocapitalize="characters" autocomplete="off" maxlength="5" spellcheck="false" class="pixel" id="room" placeholder="ABCDE">'+
    '<label for="nick">Nickname (optional)</label><input id="nick" maxlength="12" placeholder="Use my unicorn’s name" autocomplete="off">'+
    btn('connect','Join race')+'</form>'+btn('watch',icon('tv')+'Watch on this TV','plain'),()=>home());
  $('room').value=value;$('nick').value=name;
  function join(mode){
    const room=$('room').value.toUpperCase().trim();
    if(room.length!==5||Array.from(room).some(c=>!alphabet.includes(c)))return toast('Enter the five letters from the TV.');
    begin(mode,room,$('nick').value);
  }
  $('entry').onsubmit=e=>{e.preventDefault();join('player')};
  on('watch',()=>join('watch'));
}
on('join',()=>joinForm());
on('host',()=>begin('host',random(5,alphabet)));
async function begin(kind,room,name='',key=random(32,'0123456789abcdef')){
  const hello={role:kind,code:room,name,key};
  role=kind;code=room;stayAwake();
  modal('Connecting','<p>Opening room '+esc(code)+'…</p>'+btn('cancel','Cancel','plain'));
  on('cancel',()=>home());
  let io,stream,closed=false,attempt=0,retry,heartbeat,last,good=false;
  const link=channel={
    close(){closed=true;clearTimeout(retry);clearInterval(heartbeat);if(io)io.close();},
    send(m){
      if(closed||!io||io.readyState!==1)return;
      if(config.transport==='ws'){io.send(JSON.stringify(m));return;}
      if(!stream)return;
      const saved=io;
      fetch('/input',{method:'POST',headers:{'X-Stream':stream,'Content-Type':'application/json'},body:JSON.stringify(m),keepalive:m.op==='leave'})
      .then(r=>{if(!r.ok&&io===saved)lost();}).catch(()=>{if(io===saved)lost();});
    }
  };
  function fail(msg){
    link.close();home(false);
    if(kind!=='host')joinForm(room,name);
    toast(msg,4300);
  }
  function lost(){
    if(closed||retry)return;
    if(io){const prev=io;io=null;prev.close();}
    if(++attempt>(good?13:3))return fail('Connection lost. Check your network and try again.');
    toast('Reconnecting…',4000);
    retry=setTimeout(()=>{retry=null;open();},Math.min(attempt*550,2500));
  }
  function open(){
    if(closed)return;
    last=Date.now();stream=null;
    const ws=config.transport==='ws';
    const s=io=ws?new WebSocket(location.origin.replace(/^http/,'ws')+'/connect?code='+room):new EventSource('/stream');
    s.onopen=()=>{if(ws&&io===s)link.send(hello)};
    s.onmessage=e=>{
      if(closed||s!==io)return;
      const data=JSON.parse(e.data);last=Date.now();
      if(data.stream){stream=data.stream;return link.send(hello);}
      if(data.error==='Code taken'&&kind==='host'&&!good){link.close();return begin('host',random(5,alphabet));}
      if(data.error)return fail(data.error);
      if(data.left){home(false);return toast('You left the room.');}
      if(data.ready){
        attempt=0;good=true;myId=data.id;toast('');
        try{sessionStorage.setItem('race',JSON.stringify(hello));}catch{}
        history.replaceState(null,'',location.pathname+'#'+room);
        return;
      }
      receive(data);
    };
    s.onerror=s.onclose=()=>{if(s===io)lost()};
  }
  try{
    if(!config){
      const r=await fetch('/config',{cache:'no-store'});
      if(!r.ok)throw Error('Game host unavailable');
      config=await r.json();
    }
    if(closed)return;
    open();heartbeat=setInterval(()=>{
      if(Date.now()-last>9500)lost();else link.send({op:'ping'});
    },4000);
  }catch{if(!closed)fail('This page needs the game server. Check the host and try again.');}
}
function qr(canvas,url){
  const q=new QRCode(-1,0);q.addData(url);q.make();
  const n=q.getModuleCount();
  canvas.width=canvas.height=(n+8)*6;
  const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#1a1037';
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))ctx.fillRect((j+4)*6,(i+4)*6,6,6);
}
function lobby(){
  g=null;show('brand');show('scores',false);show('count',false);show('raceFooter',false);show('home',false);
  const base=config.base||location.origin,host=role==='host';
  modal('Race lobby','<div class="lobby"><div class="pair"><canvas id="qr" aria-label="Scan to join this room"></canvas>'+
    '<div><div class="pixel code">'+code+'</div><div class="address">'+esc(base.replace(/^https?:\/\//,''))+'</div></div></div>'+
    '<div class="roster"><p>Scan with a phone or enter the code.</p><div id="racers"></div>'+
    (host?options(state.mode):'')+
    (host?btn('start',icon('play')+'Start race'):'<p>Waiting for the host</p>')+'</div></div>'+
    btn('leave',host?'Close room':'Leave display','plain'),null,true);
  qr($('qr'),base+'/#'+code);
  chooseMode(mode=>send({op:'mode',mode}));
  on('leave',()=>home());on('start',()=>operate('start'));
}
function roster(){
  const list=state.players;
  html('racers',Array.from({length:4},(_,id)=>{
    const s=list.find(p=>p.id===id);
    return '<div class="seat'+(s?'':' vacant')+'" style="--seat:'+color(id)+'">'+pic(id)+
      '<span>'+(s?esc(s.name)+(s.online?'':' · Offline'):'Open')+'</span>'+
      (s&&role==='host'?'<button aria-label="Remove '+esc(s.name)+'" id="kick'+id+'">'+icon('close')+'</button>':'')+'</div>';
  }).join(''));
  for(const p of list)on('kick'+p.id,()=>send({op:'remove',id:p.id}));
  if($('start')){
    const wasDisabled=$('start').disabled;
    $('start').disabled=!list.length||list.some(p=>!p.online);
    if(wasDisabled&&!$('start').disabled&&document.activeElement===document.body)$('start').focus();
  }
}
function receive(data){
  const old=state;
  state=data;
  const changed=JSON.stringify(old&&old.players)!==JSON.stringify(data.players)||!old||old.display!==data.display;
  const key=data.phase+':'+data.round+':'+data.mode;
  const transition=prevView!==key;prevView=key;
  if(role==='player')return controller(transition,changed);
  g=data.game;snapshotTime=performance.now();
  if(data.phase==='lobby'){
    if(transition)lobby();
    if(changed||transition)roster();
  }else if(g){
    if(!old||old.round!==data.round||old.phase==='lobby')playUI();
    if(data.phase==='paused'&&(transition||changed))paused();
    if(data.phase==='over'&&transition)results();
    if(['count','race'].includes(data.phase)&&transition)clearModal();
    hud();
  }
}
function controller(transition,changed){
  const me=state.players.find(p=>p.id===myId);
  if(!me)return home(false);
  const captain=state.players[0].id===myId;
  if(!$('pad')){
    clearModal();show('stage',false);show('control');
    $('control').style.setProperty('--me',color(myId));
    html('control','<div class="padHeader"><div class="identity">'+pic(myId)+'<div><strong>'+esc(me.name)+'</strong><div class="pixel">'+code+'</div></div></div>'+
      '<div class="pixel" id="points"></div>'+btn('leave','Leave','plain')+'</div>'+
      '<section class="padCenter"><div id="instruction"></div><div id="pad" role="application" aria-label="Drag to steer your unicorn">'+
      '<i></i><i></i><i></i><i></i><div id="knob"></div></div></section>'+
      '<div class="padBottom"><div id="commands"></div>'+steeringOptions()+'</div>');
    on('leave',()=>home());
    bindSteering();bindPad();
  }
  const score=state.scores.find(s=>s[0]===myId);
  $('points').textContent=(score?score[1]:0)+' ★';
  const phase=state.phase;
  if(transition||changed){
    if(phase!=='race')steer(0,0);
    const waiting=!state.display||state.players.some(p=>!p.online);
    const action=phase==='over'?'Race again':phase==='paused'?'Resume':phase==='lobby'?'Start race':'Pause';
    const op=phase==='over'||phase==='lobby'?'start':phase==='paused'?'resume':'pause';
    const button=captain&&!waiting?btn('command',action,op==='pause'?'plain':'action gold'):'';
    const leap=phase==='race'&&state.mode==='rush'?btn('dash','Dash','action gold'):'';
    html('commands',leap+button);on('dash',dash);
    if(captain&&phase==='lobby'){
      $('commands').insertAdjacentHTML('beforeend',btn('mode',state.mode,'plain'));
      on('mode',()=>send({op:'mode',mode:state.mode==='rush'?'classic':'rush'}));
    }
    on('command',()=>operate(op));
    if(captain&&['paused','over'].includes(phase)){
      $('commands').insertAdjacentHTML('beforeend',btn('goLobby','Lobby','plain'));
      on('goLobby',()=>operate('lobby'));
    }
    if(phase==='over')sound('over');
  }
  if(score)readyDash(score[2]);
  const previous=Number($('points').dataset.last||0),current=score?score[1]:0;
  $('points').dataset.last=current;
  if(phase==='race'&&current!==previous){
    if(navigator.vibrate)navigator.vibrate(current>previous?20:[35,35,35]);
  }
  const win=phase==='over'&&score&&state.scores.every(s=>s[1]<=score[1]);
  const labels={lobby:state.players.length+' of 4 joined',count:'Get ready… '+Math.max(1,state.time),race:(tilt.active?'Tilt':'Drag')+' to steer'+(state.mode==='rush'?' · '+state.time+'s':''),paused:'Race paused',over:win?'You won!':'Race finished'};
  $('instruction').textContent=labels[phase];
}
function steer(x,y){
  const n=Math.max(1,Game.norm(x,y));
  move=[x/n,y/n];
  if($('knob'))$('knob').style.transform='translate('+move[0]*92+'%,'+move[1]*92+'%)';
}
function bindPad(){
  const pad=$('pad');
  function drag(e){
    if(pointer!==e.pointerId)return;
    const b=pad.getBoundingClientRect(),r=b.width*.35;
    steer((e.clientX-b.left-b.width/2)/r,(e.clientY-b.top-b.height/2)/r);
  }
  pad.onpointerdown=e=>{
    pointer=e.pointerId;pad.setPointerCapture(pointer);drag(e);
  };
  pad.onpointermove=drag;
  pad.onpointercancel=pad.onpointerup=pad.onlostpointercapture=e=>{
    if(pointer===e.pointerId){pointer=null;steer(0,0);}
  };
}
function soloHint(){
  if(tilt.active)return 'Tilt to steer';
  return touchDevice?'Tap a star to move':'WASD / arrows or click to move';
}
function steeringOptions(){
  if(role!=='player'&&!touchDevice)return '';
  return '<div class="steering" role="group" aria-label="Steering">'+
    '<div class="modes modeSelect">'+btn('touch','Touch','')+btn('tilt','Tilt','')+'</div>'+
    btn('center','Recenter','')+'</div>';
}
function recenter(){
  aim=null;tilt.recenter();toast('Hold still to set your center.',1500);
}
on('quickCenter',recenter);
function bindSteering(){
  on('touch',()=>tilt.disable());
  on('tilt',()=>tilt.enable());
  on('center',recenter);
  updateTilt();
}
function updateTilt(message){
  if($('tilt')){
    $('touch').setAttribute('aria-pressed',String(!tilt.active));
    $('tilt').setAttribute('aria-pressed',String(tilt.active));
    $('tilt').textContent=tilt.pending?'Hold still…':'Tilt';
    show('center',tilt.active);
  }
  show('quickCenter',solo&&tilt.active);
  if(solo)$('raceFooter').querySelector('.hint').textContent=soloHint();
  if(tilt.active)aim=null;
  if(message)toast(message,3500);
}
setInterval(()=>{
  if(role!=='player'||!state||!['count','race'].includes(state.phase))return;
  const [x,y]=steering();
  if(x||y||wasMoving)send({op:'move',x,y,seq:++seq});
  wasMoving=!!(x||y);
},50);
const fragment=location.hash.slice(1).toUpperCase();
if(/^[ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/.test(fragment)){
  let session;
  try{session=JSON.parse(sessionStorage.getItem('race'));}catch{}
  if(session&&session.code===fragment)begin(session.role,fragment,session.name,session.key);
  else joinForm(fragment);
}
