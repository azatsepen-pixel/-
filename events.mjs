import {conclave,isMonster,morgulServant,nilfgaard} from './identity.mjs';
import {shuffle} from './setup.mjs';
import {endPact} from './diplomacy.mjs';
import {raceOf,protectedPair} from './identity.mjs';
import {summon} from './tokens.mjs';
import {randomInt} from 'node:crypto';
import {sweep} from './abilities.mjs';
const keys=['gold','faith','mana','influence'];
const supported=new Set([1,2,3,4,5,6,7,8,9,10,21,22,23,24,25,26,27,28,37,38,40,41,42,49,50,51,57,58,62,63]);
const num=c=>c?.id.startsWith('С-')?Number(c.id.slice(2)):0;
const change=(g,k,n)=>g[k]=Math.max(0,Math.min(10,g[k]+n));
export function eventChoices(r,p,c){const n=num(c),g=p.game;if(!supported.has(n)||!g||r.phase!=='battle'||r.players[r.turn]!==p||g.played>=3||g.influence<Number(c.stats))return [];const enemies=r.players.flatMap((x,i)=>x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),i)?[{target:i,label:x.name}]:[]);if([1,2,10].includes(n))return enemies;if(n===4&&!g.front.some(v=>!v))return [];if(n===3)return enemies.flatMap(e=>['front','back'].map(row=>({...e,row,label:e.label+' — '+(row==='front'?'передний':'задний')+' ряд'})));if(n===6)return enemies.flatMap(e=>{const a=r.players[e.target].game;const v=['front','back'].flatMap(row=>a[row].flatMap((u,slot)=>u&&u.id.startsWith('Ю-')&&Number(u.id.slice(2))<=20&&!/Неудержимость/.test(u.ability||'')?[row+':'+slot]:[]));return [[],...v.map(x=>[x]),...v.flatMap((x,i)=>v.slice(i+1).map(y=>[x,y]))].map(z=>({...e,mode:z.join(','),label:e.label+' — '+(z.join(', ')||'без целей')}))});if(n===9)return [...new Set(g.deck.filter(id=>['Ю-017','Ю-019','Ю-020','Ю-018'].includes(id)&&Number(id==='Ю-017'?1:3)<=2))].map(mode=>({mode,label:'Взять '+mode}));if(n===21)return new Set([...g.front,...g.back].filter(Boolean).map(u=>raceOf(u.id)).filter(Boolean)).size>=3?[{label:'Усилить союзников'}]:[];if(n===51&&!g.front.some(v=>!v)&&!g.back.some(v=>!v))return [];if(n===23||n===41)return (r.pacts||[]).flatMap((z,i)=>z.expires>r.round&&[z.a,z.b].includes(r.players.indexOf(p))?[{mode:i,label:'Расторгнуть пакт с '+r.players[z.a===r.players.indexOf(p)?z.b:z.a].name}]:[]);if(n===26){const ids=[...new Set(g.deck.filter(id=>/^Ю-0(0[1-9]|1[0-9]|20)$/.test(id)&&raceOf(id)))];return [[],...ids.map(id=>[id]),...ids.flatMap((id,i)=>ids.slice(i+1).filter(j=>raceOf(j)!==raceOf(id)).map(j=>[id,j]))].map(z=>({mode:z.join(','),label:z.join(', ')||'Без поиска'}));}if(n===49)return enemies.flatMap(({target,label})=>r.players[target].game.buildings.flatMap((z,slot)=>
 z&&z.hp<=8?[{target,mode:slot,label:label+' · участок '+(slot+1)}]:[]));
if(n===37)return [{mode:'royal',label:'Поддержать Рейнарда'},{mode:'rebels',label:'Поддержать Рулена'}];
if(n===50){
 const ids=[...new Set(g.deck.filter(id=>conclave.has(id)))];
 const pairs=ids.flatMap((id,i)=>ids.slice(i+1).map(other=>[id,other]));
 return [[],...ids.map(id=>[id]),...pairs].map(pick=>({mode:pick.join(','),label:pick.join(', ')||'Без поиска'}));
}
if(n===57){
 const artifacts=['М-016','М-033','М-048'].filter(id=>g.deck.includes(id));
 const picks=[[],...artifacts.map(id=>[id]),...artifacts.flatMap((id,i)=>artifacts.slice(i+1).map(other=>[id,other]))];
 return picks.map(ids=>({mode:ids.join(','),label:ids.length?ids.join(', '):'Не искать артефакты'}));
}if(n===38)return [{mode:0,label:'+4 веры, +2 влияния'},{mode:1,label:'+4 маны, +2 золота'}];return [{label:'Разыграть событие'}];}
export function playEvent(r,p,b,map){const g=p.game,c=map.get(g.hand[b.index]);if(!Number.isInteger(b.index))throw Error('Неверная карта');const choice=eventChoices(r,p,c).find(x=>x.target===b.target&&x.row===b.row&&x.mode===b.mode);if(!choice)throw Error('Событие недоступно или неверная цель');const n=num(c),enemy=r.players[choice.target]?.game;g.influence-=Number(c.stats);g.hand.splice(b.index,1);g.discard.push(c.id);g.played++;let roll;switch(n){case 1:change(enemy,'gold',-2);break;case 2:roll=randomInt(1,7);if(roll===1)change(g,'gold',-2);else if(roll<=4)change(enemy,'gold',-2);else change(g,'gold',3);break;case 3:for(const u of enemy[choice.row].filter(Boolean)){if(/Невосприимчивость/.test(map.get(u.id).ability))continue;u.hp--;u.disease=true;}sweep(enemy,map);break;case 4:roll=randomInt(1,7);summon(g,map,roll<=2?21:roll<=4?22:14,r.round);break;case 5:change(g,'gold',3);break;case 6:change(enemy,"influence",-2);for(const key of choice.mode.split(",").filter(Boolean)){const [row,slot]=key.split(":");enemy[row][slot].frozen=true;}break;case 9:{const i=g.deck.indexOf(choice.mode);g.deck.splice(i,1);(g.hand.length<10?g.hand:g.discard).push(choice.mode);for(let j=g.deck.length-1;j>0;j--){const k=randomInt(j+1);[g.deck[j],g.deck[k]]=[g.deck[k],g.deck[j]];}break;}case 7:change(g,'faith',3);break;case 8:roll=randomInt(1,7);change(g,'mana',roll===1?-2:roll<=3?2:4);break;case 10:change(enemy,'influence',-2);break;case 21:for(const u of [...g.front,...g.back].filter(Boolean))(u.blessings??=[]).push({id:c.id,atk:2,def:1,expires:r.round+3});break;case 23:{const z=endPact(r,choice.mode);change(r.players[z.a===r.players.indexOf(p)?z.b:z.a].game,'influence',2);break;}case 26:for(const id of choice.mode.split(',').filter(Boolean)){g.deck.splice(g.deck.indexOf(id),1);(g.hand.length<10?g.hand:g.discard).push(id);}for(let j=g.deck.length-1;j>0;j--){const k=randomInt(j+1);[g.deck[j],g.deck[k]]=[g.deck[k],g.deck[j]];}break;case 27:roll=randomInt(1,7);if(roll>=5)change(g,'mana',5);else for(const [i,x] of r.players.entries()){if(x.game.hp<=0||protectedPair(r,r.players.indexOf(p),i))continue;if(roll<=2)change(x.game,'mana',-3);else{for(const u of [...x.game.front,...x.game.back].filter(Boolean))if(u.id.startsWith('М-'))u.hp-=2;sweep(x.game,map);}}break;case 22:for(const k of keys)change(g,k,2);break;case 25:change(g,'faith',4);for(const u of [...g.front,...g.back].filter(v=>v?.id.startsWith('Р-')))(u.blessings??=[]).push({id:c.id,atk:2,ownStart:true});break;case 28:g.mobilization={left:2,first:true,expires:r.round+1};break;case 24:change(g,'gold',4);change(g,'influence',1);break;case 40:change(g,'faith',4);for(const u of [...g.front,...g.back].filter(v=>v?.id.startsWith('Р-'))){u.blessings=(u.blessings||[]).filter(z=>z.id!==c.id);u.blessings.push({id:c.id,atk:2,def:2,expires:r.round+3});}break;case 42:roll=randomInt(1,7);if(roll>=5)summon(g,map,19,r.round);else for(const [i,x] of r.players.entries()){if(x.game.hp<=0||protectedPair(r,r.players.indexOf(p),i))continue;if(roll<=2)change(x.game,'gold',-2);else{for(const u of [...x.game.front,...x.game.back].filter(Boolean))u.hp-=2;sweep(x.game,map);}}break;case 37:{
 for(const u of [...g.front,...g.back].filter(Boolean)){
  u.blessings=(u.blessings||[]).filter(mark=>mark.id!==c.id);
  const side=['Ю-006','Ю-007','Ю-026'].includes(u.id)?'royal':['Ю-027','Ю-054'].includes(u.id)?'rebels':null;
  if(side)u.blessings.push({id:c.id,atk:side===choice.mode?3:-2,def:Number(side===choice.mode),expires:r.round+3});
 }
 break;
}case 41:{
 const pact=endPact(r,choice.mode);
 const index=pact.a===r.players.indexOf(p)?pact.b:pact.a;
 change(r.players[index].game,'influence',-3);
 (g.betrayed??=[]).push(index);
 break;
}case 50:{
 for(const id of choice.mode.split(',').filter(Boolean)){
  g.deck.splice(g.deck.indexOf(id),1);
  (g.hand.length<10?g.hand:g.discard).push(id);
 }
 shuffle(g.deck);
 g.conclaveUntil=r.round+2;
 break;
}case 51:{
 summon(g,map,randomInt(14,20),r.round);
 summon(g,map,randomInt(14,20),r.round);
 for(const u of [...g.front,...g.back].filter(u=>u&&isMonster(u.id))){
  (u.blessings??=[]).push({id:c.id,atk:2,bonusHp:2,expires:r.round+3});
  u.hp+=2;u.maxHp+=2;
 }
 break;
}case 62:{
 for(const [index,x] of r.players.entries()){
  if(x!==p&&protectedPair(r,r.players.indexOf(p),index))continue;
  if(x!==p)for(const u of [...x.game.front,...x.game.back].filter(Boolean))
   u.blessings=(u.blessings||[]).filter(mark=>!mark.id?.startsWith('Р-')||map.get(mark.id)?.rarity===5);
 }
 change(g,'faith',6);
 for(const u of [...g.front,...g.back].filter(u=>u&&morgulServant(u.id)&&!u.conquestMarked)){
  u.atk+=2;u.def+=2;u.hp+=2;u.maxHp+=2;u.conquestMarked=true;
 }
 for(const x of r.players)if(x.game.hp>0)summon(x.game,map,randomInt(14,20),r.round);
 break;
}case 63:{
 const enemies=r.players.filter((x,i)=>x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),i));
 for(const x of enemies)for(const u of [...x.game.front,...x.game.back].filter(Boolean))
  u.hp-=u.seals>0?0:/Вероломство|Неподконтрольность/.test(map.get(u.id).ability)?5:2;
 for(const x of enemies)sweep(x.game,map);
 g.punishingUntil=r.round+2;
 break;
}case 49:{
 const building=enemy.buildings[choice.mode];
 enemy.discard.push(building.id);enemy.buildings[choice.mode]=null;
 change(g,'gold',3);change(g,'influence',3);
 for(const u of [...g.front,...g.back].filter(u=>u&&nilfgaard.has(u.id)))
  (u.blessings??=[]).push({id:c.id,atk:2,expires:r.round+3});
 break;
}case 58:{
 roll=randomInt(1,7);
 const eligible=r.players.filter((x,i)=>x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),i));
 const all=r.players.filter(x=>x.game.hp>0);
 if(roll===1||roll===6){
  for(const x of eligible)for(const u of [...x.game.front,...x.game.back].filter(Boolean))
   if(x!==p||!/^T-[1-9]$/.test(u.id))u.hp-=4;
  for(const x of eligible)sweep(x.game,map);
 }
 if(roll===2||roll===6)for(const x of all){
  x.game.hp=Math.min(30,x.game.hp+4);
  for(const u of [...x.game.front,...x.game.back].filter(Boolean))u.hp=Math.min(u.maxHp,u.hp+4);
 }
 if(roll===3||roll===6)for(const x of eligible){
  x.game.buildings.forEach((z,i)=>{
   if(!z)return;
   z.hp-=5;
   if(z.hp<=0){x.game.discard.push(z.id);x.game.buildings[i]=null;}
  });
 }
 if(roll===4||roll===6)for(const x of eligible){
  const game=x.game;
  if(game.hand.length)game.discard.push(...game.hand.splice(randomInt(game.hand.length),1));
  for(let i=0;i<2&&game.deck.length;i++){
   const id=game.deck.pop();
   (game.hand.length<10?game.hand:game.discard).push(id);
  }
 }
 if(roll===5)for(const key of keys)change(g,key,3);
 break;
}case 57:{
 const affected=r.players.filter((x,i)=>x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),i));
 for(const x of affected){
  for(const u of [...x.game.front,...x.game.back].filter(Boolean))u.hp-=2;
  for(const z of x.game.buildings.filter(Boolean))z.hp-=2;
 }
 for(const x of affected){
  sweep(x.game,map);
  x.game.buildings.forEach((z,i)=>{if(z&&z.hp<=0){x.game.discard.push(z.id);x.game.buildings[i]=null;}});
 }
 change(g,'mana',4);
 const artifacts=choice.mode.split(',').filter(Boolean);
 for(const id of artifacts){
  g.deck.splice(g.deck.indexOf(id),1);
  (g.hand.length<10?g.hand:g.discard).push(id);
  (g.maharitDiscount??={})[id]=r.round+2;
 }
 shuffle(g.deck);
 break;
}case 38:if(choice.mode===0){change(g,'faith',4);change(g,'influence',2)}else{change(g,'mana',4);change(g,'gold',2)}break;}r.log.push(p.name+': '+c.name+(roll?' · D6: '+roll:''));}
