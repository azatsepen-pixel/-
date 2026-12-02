import {botStep,hasBotWork,prepareBotHand} from './bot.mjs';
import {starterDeck} from './decks.mjs';
import {diplomacyAction,diplomacyOptions,reconcilePacts} from './diplomacy.mjs';
import {mountainChoices,mountainPick} from './events.mjs';
import {spellConsentOptions,respondToSpell} from './extra.mjs';
import {canInclude} from './factions.mjs';
import {tokens} from './tokens.mjs';
import {initTable,tableAction,options} from './table.mjs';
import {stats} from './abilities.mjs';
import http from 'node:http';import {readFile} from 'node:fs/promises';import {randomBytes,randomInt} from 'node:crypto';import {prepare,replace,confirm,canStart} from './setup.mjs';
const cards=JSON.parse(await readFile(new URL('./cards.json',import.meta.url)));const map=new Map([...cards,...tokens].map(c=>[c.id,c]));const rooms=new Map();const limits=[4,3,2,1,1,1];const fail=m=>{throw Error(m)};const token=()=>randomBytes(24).toString('hex');
function validate(d,r){if(!map.has(r)||!r.startsWith('П-')||!Array.isArray(d)||d.length!==40)fail('Выберите правителя и ровно 40 карт');let counts={},rare=[0,0,0,0,0,0];for(const id of d){let c=map.get(id);if(!c||c.rarity==null||!Number.isInteger(c.rarity)||c.rarity<0||c.rarity>5)fail('Недопустимая карта');if(!canInclude(c,r))fail(c.name+' не входит в колоду этого правителя');counts[id]=(counts[id]||0)+1;rare[c.rarity]++;if(counts[id]>limits[c.rarity])fail('Превышен лимит копий')}if(rare[4]>4||rare[5]>2)fail('Превышен лимит редкости')}
const botRulers=['П-001','П-002','П-003','П-004','П-005','П-006','П-007','П-008','П-009'];
function addBot(room,difficulty){
 if(room.phase!=='lobby'||room.players.length>=room.capacity)fail('В комнате нет свободного места для бота');
 if(!['easy','tactical'].includes(difficulty))fail('Выберите сложность бота');
 const used=new Set(room.players.map(player=>player.ruler));
 const pool=botRulers.filter(ruler=>!used.has(ruler));
 const ruler=pool[randomInt(pool.length)];
 const deckList=starterDeck(cards,ruler);
 validate(deckList,ruler);
 let index=1;
 while(room.players.some(player=>player.name==='Бот '+index))index++;
 room.players.push({name:'Бот '+index,bot:difficulty,ruler,deckList,ready:true,
  side:ruler==='П-003'?(randomInt(2)?'royal':'rebels'):undefined});
}
function configurePlayer(player,body){
 validate(body.deck,body.ruler);
 if(body.ruler==='П-003'&&!['royal','rebels'].includes(body.side))fail('Выберите сторону Редании');
 player.deckList=[...body.deck];
 player.ruler=body.ruler;player.side=body.ruler==='П-003'?body.side:undefined;player.ready=true;
}
function startRoom(room){
 for(let i=room.players.length-1;i>0;i--){
  const j=randomInt(i+1);
  [room.players[i],room.players[j]]=[room.players[j],room.players[i]];
 }
 const games=prepare(room.players.map(player=>player.deckList));
 room.players.forEach((player,i)=>{
  player.game=games[i];if(player.bot)prepareBotHand(player,map);
 });
 room.phase='mulligan';
}
function scheduleBots(room){
 if(room.botTimer||!hasBotWork(room,map))return;
 room.botTimer=setTimeout(()=>{
  room.botTimer=null;
  if(rooms.get(room.code)!==room||!hasBotWork(room,map))return;
  try{
   botStep(room,map);
   room.updated=Date.now();
   scheduleBots(room);
  }catch(error){console.error('Ошибка хода бота:',error);}
 },process.env.KK_BOT_DELAY_MS===undefined?350:Math.max(5,Number(process.env.KK_BOT_DELAY_MS)||5));
 room.botTimer.unref();
}
function publicRow(x,row,r){return x.game?.[row]?.map((u,i)=>u?{...u,...stats(x.game,u,row,i,r.round,map)}:null)}
function view(r,p){return {tokens,options:options(r,p,map),diplomacy:[...diplomacyOptions(r,p),...spellConsentOptions(r,p,map),...mountainChoices(r,p,map)],pacts:r.pacts||[],dragon:r.dragon,log:r.log||[],code:r.code,phase:r.phase,capacity:r.capacity,turn:r.turn,round:r.round,host:r.host===p,players:r.players.map(x=>({name:x.name,bot:x.bot,ruler:x.ruler,side:x.side,hp:x.game?.hp,front:publicRow(x,"front",r),back:publicRow(x,"back",r),territories:x.game?.territories,buildings:x.game?.buildings,votes:x.game?.votes,deckCount:x.game?.deck.length,discard:x.game?[...(x.game.discard||[]),...(x.game.resurrectionSpent||[]),...(x.game.grimoireSpent||[])]:undefined,played:x.game?.played,ready:!!x.ready,configured:!!x.deckList,handCount:x.game?.hand.length,attempts:x.game?.attempts,confirmed:x.game?.ready,gold:x.game?.gold,faith:x.game?.faith,mana:x.game?.mana,influence:x.game?.influence})),me:r.players.indexOf(p),hand:p.game?.hand||[],attempts:p.game?.attempts,confirmed:p.game?.ready}}
const server=http.createServer(async(req,res)=>{try{let u=new URL(req.url,'http://localhost');if(u.pathname==='/api'){if(req.method!=='POST')fail('POST required');let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>30000)fail('Запрос слишком большой')}let b=JSON.parse(raw),r,p; if(['create','join','solo'].includes(b.action)){let name=String(b.name||'').trim().slice(0,30);if(!name)fail('Введите имя');if(b.action!=='join'){if(rooms.size>=500)fail('Сервер заполнен');let code;do{code=randomBytes(4).toString('hex').toUpperCase()}while(rooms.has(code));let capacity=b.action==='solo'?2:Number(b.capacity);if(![2,3,4].includes(capacity))fail('Выберите 2–4 игрока');r={code,capacity,phase:'lobby',players:[],updated:Date.now()};}else{r=rooms.get(String(b.code).toUpperCase());if(!r||r.phase!=='lobby'||r.players.length>=r.capacity)fail('Комната недоступна')}p={name,token:token()};r.host??=p;r.players.push(p);
if(b.action==='solo'){configurePlayer(p,b);addBot(r,b.difficulty||'tactical');startRoom(r);}
if(b.action!=='join')rooms.set(r.code,r);
}else{r=rooms.get(String(b.code).toUpperCase());p=typeof b.token==='string'?r?.players.find(x=>!x.bot&&x.token===b.token):undefined;if(!p)fail('Сессия не найдена');switch(b.action){case 'state':break;case 'ready':
 if(r.phase!=='lobby')fail('Раздача уже началась');
 configurePlayer(p,b);break;
case 'addBot':
 if(r.host!==p)fail('Добавлять ботов может создатель комнаты');
 addBot(r,b.difficulty||'tactical');break;
case 'removeBot':{
 if(r.phase!=='lobby'||r.host!==p||!r.players[b.seat]?.bot)fail('Убрать бота можно только в своей комнате до начала игры');
 r.players.splice(b.seat,1);break;
}
case 'start':
 if(r.phase!=='lobby'||r.host!==p||r.players.length!==r.capacity||!r.players.every(x=>x.ready))
  fail('Все игроки должны быть готовы');
 startRoom(r);break;case 'replace':case 'confirm':if(r.phase!=='mulligan')fail('Замена недоступна');if(b.action==='replace')replace(p.game,b.index);else confirm(p.game);if(canStart(r.players.map(x=>x.game)))initTable(r,map);break;case 'diplomacy':if(b.kind==='mountainPick')mountainPick(r,p,b,map);else if(r.mountainContest)fail('Сначала завершите состязание в Махакаме');else if(['spellAccept','spellDecline'].includes(b.kind))respondToSpell(r,p,b,map);else diplomacyAction(r,p,b);break;case 'extra':case 'event':case 'ruler':case 'spell':case 'attack':case 'income':case 'play':case 'end':tableAction(r,p,b,map);reconcilePacts(r);break;default:fail('Неизвестное действие')}}r.updated=Date.now();scheduleBots(r);const payload=JSON.stringify({...view(r,p),token:p.token});res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(payload)}let path=decodeURIComponent(u.pathname.slice(1))||'online.html';if(!['online.html','online.js','index.html','ui.js','theme.js','design.css','decks.mjs','factions.mjs','cards.json','rules.json'].includes(path)&&!(path.endsWith('.webp')&&map.has(path.slice(0,-5)))){res.writeHead(404);return res.end('Not found')}let data=await readFile(new URL('./'+encodeURIComponent(path),import.meta.url));let ext=path.split('.').pop();res.writeHead(200,{'Content-Type':({html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',webp:'image/webp'})[ext]});res.end(data)}catch(e){res.writeHead(req.url==='/api'?400:404,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:req.url==='/api'?e.message:'Not found'}))}});setInterval(()=>{for(const [k,r] of rooms)if(Date.now()-r.updated>3600000)rooms.delete(k)},60000).unref();server.listen(process.env.PORT||3000,'0.0.0.0');
