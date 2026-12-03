import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { readFileSync } from 'node:fs';

const probe=createServer();
probe.listen(0,'127.0.0.1');
await once(probe,'listening');
const port=probe.address().port;
await new Promise((resolve,reject)=>probe.close(error=>error?reject(error):resolve()));
const base='http://127.0.0.1:'+port;
const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},stdio:['ignore','ignore','inherit']});
const cards=JSON.parse(readFileSync(new URL('./cards.json',import.meta.url),'utf8'));
const fillers=cards.filter(c=>c.rarity===0&&c.id.startsWith('Ю-')).slice(0,10);
const deck=['Ч-007',...fillers.flatMap(c=>Array(4).fill(c.id))].slice(0,40);
const request=async (fields,status=200)=>{
  const response=await fetch(base+'/api',{method:'POST',body:JSON.stringify(fields)});
  const body=await response.json();
  assert.equal(response.status,status,JSON.stringify(body));
  return body;
};
try {
  let online=false;
  for(let i=0;i<40&&!online;i++) {
    try { online=(await fetch(base+'/online.html')).ok; }
    catch { await new Promise(resolve=>setTimeout(resolve,50)); }
  }
  assert.ok(online);
  assert.equal((await (await fetch(base+'/cards.json')).json()).length,394);
  for (const capacity of [2,3,4]) {
    const host=await request({action:'create',capacity,name:'Хозяин'});
    const clients=[{code:host.code,token:host.token}];
    for(let i=1;i<capacity;i++) {
      const player=await request({action:'join',code:host.code,name:'Игрок '+(i+1)});
      clients.push({code:host.code,token:player.token});
    }
    await request({...clients[0],action:'ready',ruler:'П-001',deck:[...deck.slice(0,-1),'С-056']},400);
    if(capacity>=3) await request({...clients[2],action:'ready',ruler:'П-003',deck},400);
    for (const [i,client] of clients.entries()) await request({...client,action:'ready',ruler:'П-00'+(i+1),redaniaSide:i===2?'rebel':undefined,deck});
    await request({...clients[0],action:'start'});
    let state;
    for(const client of clients)state=await request({...client,action:'confirm'});
    assert.equal(state.phase,'income');
    const states=await Promise.all(clients.map(c=>request({...c,action:'state'})));
    const active=clients[states.findIndex(s=>s.me===s.turn)];
    state=await request({...active,action:'income',resource:'gold'});
    assert.equal(state.phase,'battle');
    assert.equal(state.players.length,capacity);
    await request({...active,action:'end'});
    console.log('HTTP: комната на '+capacity+', колоды, раздача, доход, завершение хода');
  }
} finally {
  child.kill();
  await once(child,'exit');
}

