const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Miniflare,convertV4MiniflareOptions}=require('miniflare');
const {buildSync}=require('esbuild');
const config=JSON.parse(require('node:fs').readFileSync('wrangler.jsonc','utf8'));

test('Worker and Durable Object run a race across two displays and three phone sockets',{timeout:25000},async t=>{
  const script=buildSync({entryPoints:[config.main],bundle:true,write:false,format:'esm',external:['cloudflare:workers']}).outputFiles[0].text;
  const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'unicorn-rush',modules:[{type:'ESModule',path:'index.mjs',contents:script}],compatibilityDate:config.compatibility_date,
    durableObjects:{ROOMS:{className:'Race',useSQLite:true}},
    ratelimits:{CONNECTIONS:config.ratelimits[0]}}]}));
  t.after(()=>mf.dispose());
  const origin='https://race.test';
  const metadata=await (await mf.dispatchFetch(origin+'/config')).json();
  assert.equal(metadata.transport,'ws');
  const sockets=[];
  async function join(role,n,code='FJXYT'){
    const res=await mf.dispatchFetch(origin+'/connect?code='+code,{headers:{Upgrade:'websocket',Origin:origin}});
    assert.equal(res.status,101);
    const ws=res.webSocket;
    const events=[];
    ws.addEventListener('message',e=>events.push(JSON.parse(e.data)));
    ws.accept();
    const send=obj=>ws.send(JSON.stringify(obj));
    send({role,code,key:n.toString(16).repeat(32)});
    async function until(fn){
      for(let i=0;i<240;i++){
        const match=events.find(fn);
        if(match)return match;
        await new Promise(resolve=>setTimeout(resolve,25));
      }
      throw new Error('No update for '+role+' '+JSON.stringify(events.at(-1)).slice(0,200));
    }
    sockets.push(ws);
    return {ws,send,until,events};
  }
  const tv=await join('host',1);
  await tv.until(m=>m.phase==='lobby');
  const watch=await join('watch',2);
  const phone=await join('player',3);
  await join('player',4);await join('player',5);
  await tv.until(m=>m.players?.length===3);
  phone.send({op:'start'});
  await watch.until(m=>m.phase==='race');
  for(let i=0;i<9;i++){
    phone.send({op:'move',x:1,y:0});
    await new Promise(r=>setTimeout(r,50));
  }
  phone.send({op:'move',x:0,y:0});
  await tv.until(m=>m.game?.racers[0].score===1);
  await phone.until(m=>m.scores?.[0]?.[1]===1);
  await watch.until(m=>m.game?.racers[0].score===1);
  phone.send({op:'dash'});
  await tv.until(m=>m.game?.racers[0].dash>0);
  phone.ws.close(1000,'refresh');
  await tv.until(m=>m.phase==='paused');
  const back=await join('player',3);
  assert.equal((await back.until(m=>m.ready)).id,0);
  back.send({op:'resume'});
  await back.until(m=>m.phase==='race');
  tv.send({op:'leave'});
  await watch.until(m=>m.error);
  for(const ws of sockets)try{ws.close(1000);}catch{}
});
