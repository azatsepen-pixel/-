import {ability,rank,stats} from './abilities.mjs';
import {allianceBonus,diplomacyAction,diplomacyOptions,reconcilePacts} from './diplomacy.mjs';
import {mountainChoices,mountainPick} from './events.mjs';
import {respondToSpell,spellConsentOptions} from './extra.mjs';
import {confirm,replace} from './setup.mjs';
import {attackCheck,options,tableAction} from './table.mjs';

const resources={Ю:'gold',Р:'faith',М:'mana',С:'influence'};
const rows=['front','back'];
const army=game=>rows.flatMap(row=>game[row].filter(Boolean));
const cost=card=>Number(card?.stats.split('/')[0])||0;
const isUnit=card=>/^\d+\/\d+\/\d+\/\d+$/.test(card?.stats||'');
const choose=choices=>choices.sort((a,b)=>b.score-a.score)[0];
const beneficial=new Set(['magicOffer','jointEvent','gear','prayer','blessing','build','cryptBuild','greaterCreation',
 'offering','crystal','shard','refined','dragonSpell','lastMercy','highFaith','relic','distill']);
const activePowers=new Set(['ruzdon','tides','brokilon','auregon','reynard','rulen','emhyr','wrath','morgulUse',
 'morgulSwitch','descent','wish','resurrect','elderSearch','merkulCopy','grimoireReturn',
 'dragonAttack','punishMercy','micDamage','micBless','summonAbility','unitDestruction','preach','permanentPreach']);

export function prepareBotHand(player,map){
 const g=player.game;
 for(let i=0;i<2&&!g.ready;i++){
  const canDeploy=g.hand.filter(id=>isUnit(map.get(id))&&cost(map.get(id))<=4).length;
  const worst=choose(g.hand.map((id,index)=>({index,score:cost(map.get(id))-(isUnit(map.get(id))?1:0)})));
  if(!worst||worst.score<4||canDeploy>=3)break;
  replace(g,worst.index);
 }
 if(!g.ready)confirm(g);
}

function incomeChoice(g,map){
 const early=army(g).length<3;
 const hand=g.hand.map(id=>map.get(id));
 return choose(Object.values(resources).map(resource=>{
  const normal=Math.min(10,g[resource]+1);
  const boosted=Math.min(10,normal+2);
  let value=(boosted-normal)*(resource==='gold'?2:resource==='faith'||resource==='mana'?1.4:.7);
  for(const card of hand.filter(c=>resources[c.id[0]]===resource)){
   if(cost(card)>normal&&cost(card)<=boosted)value+=isUnit(card)?(early?8:4):2;
  }
  return {resource,score:value};
 })).resource;
}

function combatScore(r,p,b,map){
 const {g,t,u,a,v,def,building}=attackCheck(r,p,b,map);
 const atk=stats(g,u,b.row,b.slot,r.round,map).atk;
 const pierce=Math.max(rank(a,'Пробитие'),...(u.blessings||[]).map(mark=>mark.pierce||0))+
  (u.id==='Ю-057'?3:0)+(!/Дальний бой/.test(a)?rank(a,'Фехтование'):0);
 const verdict=v&&/Вероломство|Неподконтрольность/.test(ability(v,map))?rank(a,'Приговор'):0;
 const damage=Math.max(1,atk+verdict+allianceBonus(r,r.turn,b.target)-Math.max(0,def-pierce));
 if(u.frozen)return 3;
 if(b.targetRow==='ruler')return damage>=t.game.hp?160:13+damage*1.85+(t.game.hp<=12?4:0);
 if(building)return damage>=building.hp?23+damage:4+damage;
 const threat=stats(t.game,v,b.targetRow,b.targetSlot,r.round,map).atk;
 const va=ability(v,map);
 const counter=rank(va,'Контратака')+(!/Дальний бой/.test(a)?rank(va,'Шипы'):0)+
  (damage>=v.hp?rank(va,'Возмездие'):0);
 const kill=damage>=v.hp;
 return 8+Math.min(damage,v.hp)*1.6+(b.targetRow==='front'?3:0)+
  (kill?12+threat*1.4:threat*.35)-(counter>=u.hp?8:counter*.8);
}

function placementScore(g,card,row,slot){
 const [,atk,hp,def]=card.stats.split('/').map(Number);
 const front=g.front.filter(Boolean).length;
 const a=card.ability;
 const neighbor=[g[row][slot-1],g[row][slot+1]].filter(Boolean).length;
 return 14+atk*.72+hp*.5+def*.45-cost(card)*.12+
  (row==='front'&&front===0?10:0)+(/Стремительность/.test(a)?5:0)+
  (/Страж/.test(a)&&row==='front'?4:0)+(/Строй|Воодушевление/.test(a)?neighbor*1.5:0)+
  (/Дальний бой/.test(a)&&row==='back'?2:0)+(/Магический источник|Предвидение|Регенерация/.test(a)?2:0);
}

function extraScore(r,p,move,card,map){
 const g=p.game,target=r.players[move.target]?.game;
 const victim=target?.[move.targetRow||move.row]?.[move.targetSlot??move.slot];
 const own=g[move.row]?.[move.slot];
 if(move.kind==='turnForesight'){
  const top=g.deck.slice(-g.foresight).reverse();
  const order=move.mode.split(',').map(Number);
  return 100+order.reduce((score,index,i)=>{
   const candidate=map.get(top[Number(index)]);
   const available=g[resources[candidate.id[0]]]||0;
   return score+(isUnit(candidate)?4:1)+(cost(candidate)<=available?4:0)-i*.15*cost(candidate)+
    (i===0&&cost(candidate)<=available?12:0);
  },0);
 }
 if(move.kind==='council'){
  if(move.mode==='hp')return g.hp<=18?31:-1;
  if(move.mode==='units')return army(g).reduce((n,u)=>n+Math.min(5,u.maxHp-u.hp),0)>7?30:-1;
  return Object.values(resources).filter(key=>g[key]<=6).length>=2?27:-1;
 }
 if(move.kind==='mercy'||move.kind==='tideHeal'){
  const healed=g[move.targetRow]?.[move.targetSlot];
  return healed?Math.max(0,healed.maxHp-healed.hp)*4:0;
 }
 if(move.kind==='buy')return g.territories<3&&g.gold>=5&&g.influence>=4?11:-1;
 if(move.kind==='magic'&&target){
  const power={'М-007':3,'М-009':4,'М-029':4,'М-030':0,'М-031':0}[card?.id]||0;
  return victim?17+power+(power>=victim.hp&&power>0?17:0)+victim.atk*.65:0;
 }
 if(move.kind==='magic'&&own&&card?.id==='М-011')return Math.min(3,own.maxHp-own.hp)*7;
 if(move.kind==='magic'&&own&&card?.id==='М-010')return 10+own.atk;
 if(move.kind==='gear')return own?16+own.atk*.65+own.hp*.35:9;
 if(move.kind==='magicOffer'||move.kind==='jointEvent')return -1;
 if(move.kind==='elderSearch'||move.kind==='merkulCopy')return move.mode?44:1;
 if(move.kind==='morgulSwitch')return g.morgulCharges?.includes(move.mode)?-1:29;
 if(move.kind==='wrath')return r.players.filter(other=>other!==p).reduce((n,other)=>n+army(other.game).length,0)>army(g).length?27:-1;
 if(move.kind==='auregon')return target?12+army(target).reduce((n,u)=>n+Math.min(u.hp,4)+(u.hp<=4?4:0),0):0;
 if(move.kind==='emhyr')return army(g).length>=2?28:-1;
 if(move.kind==='tides')return army(g).length>=2&&g.mana<=7?29:-1;
 if(move.kind==='brokilon'||move.kind==='reynard'||move.kind==='rulen')return g.front.some(u=>!u)?30:-1;
 if(move.kind==='wish'&&move.mode==='heal')return g.hp<=21?40:8;
 if(move.kind==='morgulUse'&&move.mode==='unyielding')return g.hp<=22?34:-1;
 if(activePowers.has(move.kind))return 24+(victim?.atk||0);
 if(beneficial.has(move.kind))return 15+(g.territories<3&&move.kind==='build'?2:0);
 if(move.kind==='move'||move.kind==='reform')return -1;
 return 8;
}

function candidates(r,p,map){
 const g=p.game,o=options(r,p,map),moves=[];
 const add=(action,data,score)=>moves.push({action,...data,score});
 for(const [from,targets] of Object.entries(o.attacks)){
  const [row,slot]=from.split(':');
  for(const targetKey of targets){
   const [target,targetRow,targetSlot]=targetKey.split(':');
   const data={row,slot:+slot,target:+target,targetRow,targetSlot:+targetSlot};
   add('attack',data,combatScore(r,p,data,map));
  }
 }
 for(const [i,targets] of Object.entries(o.plays)){
  const card=map.get(g.hand[i]);
  for(const key of targets){
   const [,row,slot]=key.split(':');
   add('play',{index:+i,row,slot:+slot},placementScore(g,card,row,+slot));
  }
 }
 for(const choice of o.special)add('extra',choice,extraScore(r,p,choice,null,map));
 for(const [i,choices] of Object.entries(o.extra))
  for(const choice of choices)add('extra',{index:+i,...choice},extraScore(r,p,choice,map.get(g.hand[i]),map));
 for(const [i,choices] of Object.entries(o.events))
  for(const choice of choices)add('event',{index:+i,...choice},13+(r.players[choice.target]?army(r.players[choice.target].game).length:0));
 if(o.ruler.enabled&&g.hp<=23)add('ruler',{},g.hp<=10?58:29);
 return moves;
}

export function hasBotWork(room,map){
 return room.phase==='battle'&&room.players.some(p=>p.bot&&(
  mountainChoices(room,p,map).length||spellConsentOptions(room,p,map).length||
  diplomacyOptions(room,p).some(c=>c.kind==='accept'))
 )||['income','battle'].includes(room.phase)&&room.players[room.turn]?.bot&&!room.mountainContest;
}

export function botStep(room,map){
 for(const p of room.players.filter(player=>player.bot)){
  const mountain=mountainChoices(room,p,map);
  if(mountain.length){
   const best=choose(mountain.map(choice=>{
    if(choice.mode==='pass')return {...choice,score:0};
    const [row,slot]=choice.mode.split(' ');
    const u=p.game[row][slot];const power=stats(p.game,u,row,+slot,room.round,map);
    return {...choice,score:power.atk+power.def+u.hp};
   }));
   mountainPick(room,p,best,map);return;
  }
  const consent=spellConsentOptions(room,p,map);
  if(consent.length){respondToSpell(room,p,consent[0],map);return;}
  const offers=diplomacyOptions(room,p).filter(choice=>choice.kind==='accept'||choice.kind==='decline');
  if(offers.length){
   const active=room.players[room.turn].game;
   diplomacyAction(room,p,offers.find(choice=>choice.kind===(active.hp>=p.game.hp+6?'accept':'decline')),map);
   return;
  }
 }
 const p=room.players[room.turn];
 if(!p?.bot||room.mountainContest)return;
 if(room.phase==='income'){
  p.botMoves=0;
  tableAction(room,p,{action:'income',resource:incomeChoice(p.game,map)},map);
 }else if(room.phase==='battle'){
  const moves=p.botMoves>=36?[]:candidates(room,p,map);
  for(const move of moves){
   const variation=p.bot==='easy'&&move.score<100?8:0;
   move.score+=Math.random()*variation;
  }
  moves.sort((a,b)=>b.score-a.score);
  for(const move of moves){
   if(move.score<=4)break;
   try{tableAction(room,p,move,map);p.botMoves++;reconcilePacts(room);return;}
   catch(error){console.warn('Действие бота недоступно:',move.action,move.kind||'',error.message);}
  }
  tableAction(room,p,{action:'end'},map);
 }
 reconcilePacts(room);
}
