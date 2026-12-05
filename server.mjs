import {botStep,hasBotWork,prepareBotHand} from './bot.mjs';
import {starterDeck,starterPlans} from './decks.mjs';
import { resourceLimit } from './objects.mjs';
import { faceName } from './morgul.mjs';
import { canonicalId } from './objects.mjs';
import {tokens} from './tokens.mjs';
import {initTable,tableAction,options,rulerDefense} from './table.mjs';
import {stats,regeneration} from './abilities.mjs';
import http from 'node:http';import {readFile} from 'node:fs/promises';import {randomBytes,randomInt} from 'node:crypto';import {prepare,replace,confirm,canStart,validPlayerCount} from './setup.mjs';
const cards=JSON.parse(await readFile(new URL('./cards.json',import.meta.url)));const map=new Map([...cards,...tokens].map(c=>[c.id,c]));const rules=JSON.parse(await readFile(new URL('./rules.json',import.meta.url)));
for(const id of rules.waterSpellIds??[]){
  const spell=map.get(id);
  if(!spell?.spell_school)throw Error('Недопустимый ID водного заклинания: '+id);
  spell.waterSpell=true;
}
const rooms=new Map();const limits=[4,3,2,1,1,1];const fail=m=>{throw Error(m)};const token=()=>randomBytes(24).toString('hex');
function validate(d,r){if(!map.has(r)||!r.startsWith('П-')||!Array.isArray(d)||d.length!==40)fail('Выберите правителя и ровно 40 карт');let counts={},rare=[0,0,0,0,0,0];for(const raw of d){const id=canonicalId(raw);let c=map.get(id);if(!c||c.rarity==null||!Number.isInteger(c.rarity)||c.rarity<0||c.rarity>5)fail('Недопустимая карта');counts[id]=(counts[id]||0)+1;rare[c.rarity]++;if(counts[id]>(c.type==='wonder'?1:limits[c.rarity]))fail('Превышен лимит копий')}if(rare[4]>4||rare[5]>2)fail('Превышен лимит редкости')}
function scheduleBots(room){
 if(room.botTimer||!hasBotWork(room,map))return;
 room.botTimer=setTimeout(()=>{
  delete room.botTimer;
  try{botStep(room,map);scheduleBots(room);}
  catch(error){console.error('Ошибка хода бота:',error);}
 },140);
 room.botTimer.unref();
}
function startBots(body,capacity,player){
 if(!['easy','tactical'].includes(body.mode))fail('Выберите режим ботов');
 validate(body.deck,body.ruler);
 if(body.ruler==='П-003'&&!['royal','rebel'].includes(body.redaniaSide))fail('Выберите сторону Редании');
 Object.assign(player,{ruler:body.ruler, deckList:body.deck.map(canonicalId), redaniaSide:body.redaniaSide,ready:true});
 const rulers=cards.filter(card=>card.id.startsWith('П-')&&card.id!==player.ruler);
 const players=[player];
 for(let i=1;i<capacity;i++){
  const ruler=rulers.splice(randomInt(rulers.length),1)[0].id;
  const variant=randomInt(starterPlans[ruler].length);
  const deckList=starterDeck(cards,ruler,variant);
  validate(deckList,ruler);
  players.push({name:'Бот '+i,bot:body.mode,ruler,redaniaSide:starterPlans[ruler][variant][3],deckList,ready:true});
 }
 for(let i=players.length-1;i>0;i--){
  const j=randomInt(i+1);
  [players[i],players[j]]=[players[j],players[i]];
 }
 const games=prepare(players.map(p=>p.deckList));
 for(const [i,p] of players.entries()){
  p.game=games[i];
  if(p.bot)prepareBotHand(p,map);
 }
 return players;
}
function publicRow(x,row,r){return x.game?.[row]?.map((u,i)=>{if(!u)return null;const passiveBonuses=[];regeneration(x.game,u,map,passiveBonuses);return {...u,...stats(x.game,u,row,i,r.round,map,passiveBonuses),passiveBonuses};})}
function deckContents(deck = []) {
 const counts = new Map();
 for(const id of deck) counts.set(id,(counts.get(id) || 0)+1);
 return [...counts].sort(([a],[b]) => a.localeCompare(b));
}
function choiceImages(r,p,choice,handIndex) {
 const {kind,mode,row,slot,target,targetRow,targetSlot} = choice;
 const source = p.game;
 const targetPlayer = r.players[target] ?? p;
 const destination = targetPlayer.game;
 const handCard = source?.hand[handIndex];
 const unitId = (game,line,index) => game?.[line]?.[index]?.id;
 const cardAt = (line,index) => line === 'building'
   ? destination?.buildings[index]?.id : line === 'ruler' ? targetPlayer.ruler : unitId(destination,line,index);
 const image = (...ids) => ids.filter(id=>map.has(id));
 const ids = typeof mode === 'string' && /^[ЮРМСЗЧ]-\d{3}(?:,[ЮРМСЗЧ]-\d{3})*$/.test(mode) ? mode.split(',') : [];
 if(kind === 'legacyRevive') return image(destination?.discard[Number(mode)]);
 if(kind === 'legacyGrimoire') return image(source.discard[Number(mode)]);
 if(kind === 'dragonSpell') return image('T-20');
 if(kind === 'magicBuilding') return image(cardAt('building',slot));
 if(kind === 'build' || kind === 'startObject') return image(handCard ?? source?.buildings[slot]?.id);
 if(handCard === 'С-049') return image(cardAt('building',mode));
 if(handCard === 'С-039') return image(unitId(source,row,Number(mode.split(':')[0])),targetPlayer.ruler);
 if(kind === 'namedPlacement' && source.namedPlacement?.effect === 'greatSummon' && mode !== 'skip')
   return image('T-'+mode.split(':')[0]);
 if(kind === 'namedPlacement' && source.namedPlacement?.id === 'М-076' && mode !== 'skip') return image('T-11');
 if(kind === 'highFaith' && ['Р-050','Р-053','Р-055'].includes(handCard) && mode) {
  return image(...mode.split(',').map(key=>{
   const parts = key.split(':');
   const [line,index] = parts.slice(-2);
   const game = parts.length === 3 ? r.players[Number(parts[0])]?.game : source;
   return unitId(game,line,Number(index));
  }));
 }
 if(ids.length) return image(...ids);
 if(targetRow) return image(cardAt(targetRow,targetSlot));
 if(row && Number.isInteger(slot)) return image(cardAt(row,slot));
 if(Number.isInteger(target)) return image(targetPlayer.ruler);
 return [];
}
function searchChoice(p,choice,handIndex) {
 const id = p.game?.hand[handIndex];
 const {kind,mode,row,slot} = choice;
 if(typeof mode !== 'string') return;
 const search = ['С-009','С-026','С-050','С-057'].includes(id)
   || kind === 'namedPlacement' && ['М-060','М-061'].includes(p.game.namedPlacement?.id)
   || kind === 'extraRuler' && p.ruler === 'П-002';
 if(search) return {cards:mode.split(',').filter(Boolean),group:kind ?? id};
 if(id === 'М-064' && kind === 'gear') return {cards:mode.split(',').filter(Boolean),group:kind+':'+row+':'+slot};
}
function clientOptions(r,p) {
 const out = options(r,p,map);
 const deck = p.game?.deck || [];
 function groupOrders(choices, handIndex) {
  const seen = new Set();
  return choices.flatMap(choice => {
   let orderCards, label;
   switch(choice.kind) {
    case 'foresight':
     orderCards = deck.slice(-3).reverse();
     label = 'Упорядочить карты';
     break;
    case 'alinaForesight':
     orderCards = deck.slice(-p.game.alinaForesight).reverse();
     label = 'Предвидение';
     break;
    case 'legacyFate':
     orderCards = deck.slice(-5).reverse();
     label = 'Обман судьбы';
     break;
    case 'highFaith':
     if(p.game.hand[handIndex] !== 'Р-051') return [choice];
     orderCards = deck.slice(0,Math.max(0,deck.length-2)).slice(-5).reverse();
     label = 'Писание Мудреца';
     break;
    default: {
     const images = choiceImages(r,p,choice,handIndex);
     const search = searchChoice(p,choice,handIndex);
     return [{...choice,images:images.length ? images : undefined,search}];
    }
   }
   const {mode,label: oldLabel,...action} = choice;
   const key = JSON.stringify(action);
   if(seen.has(key)) return [];
   seen.add(key);
   return [{...action,label,orderCards}];
  });
 }
 out.special = groupOrders(out.special);
 for(const [i,choices] of Object.entries(out.events)) out.events[i] = groupOrders(choices,i);
 for(const [i,choices] of Object.entries(out.extra)) out.extra[i] = groupOrders(choices,i);
 return out;
}
function view(r,p){return {tokens,diceResults:r.diceResults??[],attackAnimations:r.attackAnimations??[],dragon:r.dragon?{hp:r.dragon.hp,def:r.dragon.def}:null,options:clientOptions(r,p),deckContents:deckContents(p.game?.deck),log:r.log||[],code:r.code,phase:r.phase,capacity:r.capacity,turn:r.turn,round:r.round,host:r.players[0]===p,players:r.players.map(x=>({name:x.name,ruler:x.ruler,redaniaSide:x.redaniaSide,morgulFace:faceName(x.game?.morgul?.active),hp:x.game?.hp,rulerDefense:x.game?.front ? rulerDefense(x,map) : undefined,front:publicRow(x,"front",r),back:publicRow(x,"back",r),territories:x.game?.territories,buildings:x.game?.buildings,votes:x.game?.votes,deckCount:x.game?.deck.length,discard:x.game?.discard,played:x.game?.played,ready:!!x.ready,configured:!!x.deckList,handCount:x.game?.hand.length,attempts:x.game?.attempts,confirmed:x.game?.ready,gold:x.game?.gold,faith:x.game?.faith,mana:x.game?.mana,manaLimit:x.game?resourceLimit(x.game,'mana'):10,influence:x.game?.influence})),me:r.players.indexOf(p),hand:p.game?.hand||[],attempts:p.game?.attempts,confirmed:p.game?.ready}}
const server=http.createServer(async(req,res)=>{try{let u=new URL(req.url,'http://localhost');if(u.pathname==='/api'){if(req.method!=='POST')fail('POST required');let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>30000)fail('Запрос слишком большой')}let b=JSON.parse(raw),r,p; if(['create','join','createBots'].includes(b.action)){let name=String(b.name||'').trim().slice(0,30);if(!name)fail('Введите имя');if(b.action!=='join'){if(rooms.size>=500)fail('Сервер заполнен');let code;do{code=randomBytes(4).toString('hex').toUpperCase()}while(rooms.has(code));let capacity=Number(b.capacity);if(!validPlayerCount(capacity))fail('Выберите от 2 до 5 игроков');r={code,capacity,phase:'lobby',players:[],updated:Date.now()};rooms.set(code,r)}else{r=rooms.get(String(b.code).toUpperCase());if(!r||r.phase!=='lobby'||r.players.length>=r.capacity)fail('Комната недоступна')}p={name,token:token()};if(b.action==='createBots'){try{r.players=startBots(b,r.capacity,p);r.phase='mulligan';}catch(error){rooms.delete(r.code);throw error;}}else r.players.push(p)}else{r=rooms.get(String(b.code).toUpperCase());p=r?.players.find(x=>x.token===b.token);if(!p)fail('Сессия не найдена');switch(b.action){case 'state':break;case 'ready':if(r.phase!=='lobby')fail('Раздача уже началась');validate(b.deck,b.ruler);if(b.ruler==='П-003'&&!['royal','rebel'].includes(b.redaniaSide))fail('Выберите сторону Редании');p.redaniaSide=b.ruler==='П-003'?b.redaniaSide:undefined;p.deckList=b.deck.map(canonicalId);p.ruler=b.ruler;p.ready=true;break;case 'start':if(r.phase!=='lobby'||r.players[0]!==p||r.players.length!==r.capacity||!r.players.every(x=>x.ready))fail('Все игроки должны быть готовы');for(let i=r.players.length-1;i>0;i--){let j=randomInt(i+1);[r.players[i],r.players[j]]=[r.players[j],r.players[i]]}let games=prepare(r.players.map(x=>x.deckList));r.players.forEach((x,i)=>x.game=games[i]);r.phase='mulligan';break;case 'replace':case 'confirm':if(r.phase!=='mulligan')fail('Замена недоступна');if(b.action==='replace')replace(p.game,b.index);else confirm(p.game);if(canStart(r.players.map(x=>x.game)))initTable(r,map);break;case 'extra':case 'event':case 'ruler':case 'spell':case 'attack':case 'income':case 'play':case 'end':tableAction(r,p,b,map);break;default:fail('Неизвестное действие')}}r.updated=Date.now();scheduleBots(r);const response=JSON.stringify({...view(r,p),token:p.token});res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(response)}let path=decodeURIComponent(u.pathname.slice(1))||'online.html';if(!['online.html','online.js','index.html','ui.js','cards.json','rules.json','decks.mjs','factions.mjs','theme.js','design.css','encyclopedia.json','identity.mjs','royal-finish.css','citadel-backdrop.jpg'].includes(path)&&!(path.endsWith('.webp')&&map.has(path.slice(0,-5)))&&!((/^T-(?:[1-9]|1[0-9]|2[0-2])\.jpg$/).test(path)||path==='З-058.jpg'||map.get(path.slice(0,-4))?.neutral&&path.endsWith('.jpg'))){res.writeHead(404);return res.end('Not found')}let data=await readFile(new URL('./'+encodeURIComponent(path),import.meta.url));let ext=path.split('.').pop();res.writeHead(200,{'Content-Type':({html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',jpg:'image/jpeg',json:'application/json',webp:'image/webp'})[ext]});res.end(data)}catch(e){res.writeHead(req.url==='/api'?400:404,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:req.url==='/api'?e.message:'Not found'}))}});setInterval(()=>{for(const [k,r] of rooms)if(Date.now()-r.updated>3600000)rooms.delete(k)},60000).unref();server.listen(process.env.PORT||3000,'0.0.0.0');

