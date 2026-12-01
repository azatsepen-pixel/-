import {takeHandCard} from './hand.mjs';
import {allianceBonus,reconcilePacts} from './diplomacy.mjs';
import {conclave,elderBlood,isMonster,morgulServant,updateCryptBonuses,protectedPair,sinCount,sins} from './identity.mjs';
import {summon} from './tokens.mjs';
import {extra,extraChoices,extraStart,extraEnd,expire,backOnly,rulerChoices,magicLink} from './extra.mjs';
import {attackDragon,dragonRoundEnd,eventChoices,playEvent} from './events.mjs';
import {ability,stats,startEffects,endEffects,sweep,onHit,onKill,heal,hurt,manaCap,spendMagic} from './abilities.mjs';
const resources=['gold','faith','mana','influence'];
const fail=m=>{throw Error(m)};
export function initTable(r,map){for(const p of r.players){Object.assign(p.game,{hp:30,front:Array(4).fill(null),back:Array(4).fill(null),discard:[],territories:p.ruler==='П-002'?2:1,played:0,buildings:Array(5).fill(null),votes:0,ruler:p.ruler,side:p.side});}r.log=[];r.turn=0;r.round=1;r.phase='income';}
export function tableAction(r,p,b,map){
 if(r.mountainContest)fail('Сначала завершите состязание в Махакаме');
 const tracked=r.players.filter(player=>player.ruler==='П-008');
 if(!tracked.length){const result=applyTableAction(r,p,b,map);updateCryptBonuses(r);return result;}
 const units=game=>[...game.front,...game.back].filter(Boolean);
 const before=r.players.map(player=>({player,hp:player.game.hp,units:units(player.game)}));
 const played=p.game.played;
 const card=p.game.hand[b.index];
 const result=applyTableAction(r,p,b,map);
 updateCryptBonuses(r);
 const remaining=new Set(r.players.flatMap(player=>units(player.game)));
 for(const {player,hp,units:oldUnits} of before){
  const g=player.game;
  if(player.ruler!=='П-008')continue;
  const progress=g.morgulProgress??={};
  progress.hpLost=(progress.hpLost||0)+Math.max(0,hp-g.hp);
  progress.servantsLost=(progress.servantsLost||0)+oldUnits.filter(unit=>unit.hp<=0&&!remaining.has(unit)&&morgulServant(unit.id)).length;
  if(player!==p)continue;
  if(p.game.played>played&&/^[РМ]-/.test(card||''))progress.cards=(progress.cards||0)+1;
  if(['preach','permanentPreach'].includes(b.kind)||(['morgulUse','descent'].includes(b.kind)&&b.mode==='ruler'))
   progress.conversions=(progress.conversions||0)+1;
  if(['attack','extra','event','spell'].includes(b.action))
   progress.kills=(progress.kills||0)+before.filter(entry=>entry.player!==p)
    .flatMap(entry=>entry.units).filter(unit=>unit.hp<=0&&!remaining.has(unit)).length;
 }
 return result;
}
function applyTableAction(r,p,b,map){let g=p.game;if(r.players[r.turn]!==p)fail('Не ваш ход');if(b.action==='income'){if(r.phase!=='income'||!resources.includes(b.resource))fail('Выберите ресурс');for(const k of resources)g[k]=Math.min(k==='mana'?manaCap(g):10,g[k]+1+(k===b.resource?2:0));g.played=0;g.bought=false;g.morgulSwitched=false;g.morgulFaithPlayed=false;g.sinPlayed=false;g.goldCardPlayed=false;g.monsterPlayed=false;g.emhyrKill=false;startEffects(g,map);extraStart(r,p,map);for(const u of [...g.front,...g.back])if(u)u.greed=false;
r.phase='battle';
const sources=[...g.front,...g.back].filter(u=>u&&u.hp>0&&!u.seals);
const depth=Math.min(g.deck.length,Math.max(0,...sources.map(u=>Math.max(rank(ability(u,map),'Предвидение'),
 ...(u.equipment||[]).map(id=>rank(map.get(id).ability,'Предвидение'))))));
if(g.hp>0&&depth>1){g.foresight=depth;return;}
finishDraw(r,g,map);return;}if(r.phase!=='battle')fail('Сначала выберите доход');if(g.foresight){
 const choice=b.action==='extra'&&b.kind==='turnForesight'&&foresightChoices(g,map).find(x=>x.mode===b.mode);
 if(!choice)fail('Сначала завершите Предвидение');
 const count=g.foresight;
 const top=g.deck.splice(-count).reverse();
 g.deck.push(...choice.mode.split(',').map(i=>top[Number(i)]).reverse());
 delete g.foresight;finishDraw(r,g,map);return;
}if(b.action==='extra'&&b.kind==='dragonAttack'){attackDragon(r,p,b,map);return;}if(b.action==='extra'){extra(r,p,b,map);return;}if(b.action==='event'){playEvent(r,p,b,map);return;}if(b.action==='ruler'){const o=rulerOption(r,p);if(!o.enabled)fail(o.reason);g.rulerUsed=true;g.hp=Math.min(30,g.hp+6);for(const u of [...g.front,...g.back].filter(Boolean)){heal(u,6);u.poison=0;u.burn=0;}r.log.push(p.name+': Алители — исцеление и очищение');return;}if(b.action==='spell'){extra(r,p,{...b,kind:'magic'},map);return;}if(b.action==='attack'){attack(r,p,b,map);return;}if(b.action==='end'){if(g.descent?.pending)fail('Выберите лик Моргула');extraEnd(g,map,r.round);endEffects(g,map);advance(r,map);return;}if(b.action==='play'){let i=b.index,j=b.slot,row=b.row;if(!Number.isInteger(i)||!Number.isInteger(j)||j<0||j>3||!['front','back'].includes(row)||!g.hand[i]||g[row][j]||g.played>=3)fail('Недопустимое размещение');let c=map.get(g.hand[i]);let m=c.stats.match(/^(\d+)\/(\d+)\/(\d+)\/(\d+)$/);if(!['Ю','Р','М'].includes(c.id[0])||!m)fail('Пока доступны только обычные юниты с числовой стоимостью');if(row==='back'&&!backOnly(c))fail('Для теста задний ряд доступен только при явном указании');if(row==='front'&&backOnly(c))fail('Для теста эта карта размещается в заднем ряду');const cost=unitCost(r,g,c,+m[1]),resource=({Ю:'gold',Р:'faith',М:'mana'})[c.id[0]];if(g[resource]<cost)fail('Недостаточно ресурса: '+resource);if(resource==='mana')spendMagic(g,cost);else g[resource]-=cost;if(resource==='faith')g.morgulFaithPlayed=true;if(resource==='gold')g.goldCardPlayed=true;if(isMonster(c.id))g.monsterPlayed=true;if(sins.has(c.id))g.sinPlayed=true;if(c.id[0]==="Р"&&p.ruler==="П-001")g.votes=Math.min(6,g.votes+1);takeHandCard(g,i);g[row][j]={id:c.id,atk:+m[2],hp:+m[3],maxHp:+m[3],baseAtk:+m[2],summonedRound:r.round,def:+m[4],acted:false,used:!/Стремительность/.test(c.ability)&&!(g.rebelRally&&c.id==='Ю-027')};if(c.id==='Ю-063'&&g.deck.some(id=>id!==c.id&&elderBlood.has(id)))g[row][j].elderSearch=true;
if(c.id==='Ю-049')g[row][j].merkulPending=true;if(c.id==='Ю-064')g[row][j].seals=g.azrahalDeparted?0:10;if(c.id==='Ю-057')for(const v of [...g.front,...g.back])if(v&&v!==g[row][j])(v.blessings??=[]).push({atk:2,def:1,expires:r.round+2});if(resource==='gold'&&g.mobilization?.left&&r.round<=g.mobilization.expires){if(g.mobilization.first){g[row][j].used=false;g.mobilization.first=false;}g.mobilization.left--;}if(/^Р-03[0-3]$/.test(c.id))summon(g,map,Number(c.id.slice(2))-29,r.round);if(c.id==='Ю-043')summon(g,map,21,r.round);if(c.id==='М-025'){summon(g,map,11,r.round);summon(g,map,11,r.round);}if(c.id==='М-004')summon(g,map,11,r.round);if(c.id==='М-006'&&g.mana>=1&&summon(g,map,10,r.round))g.mana--;if(c.id.startsWith("М-"))magicLink(g,map);g.played++;return;}fail('Неизвестное действие');}
function finishDraw(room,game,map){
 if(game.hp>0){
  if(game.deck.length){const id=game.deck.pop();(game.hand.length<10?game.hand:game.discard).push(id);}
  else damageRuler(game,2);
 }
 if(game.hp<=0)advance(room,map);
}
function foresightChoices(game,map){
 const top=game.deck.slice(-game.foresight).reverse();
 const permutations=values=>values.length
  ? values.flatMap((value,index)=>permutations(values.filter((_,i)=>i!==index)).map(rest=>[value,...rest]))
  : [[]];
 return permutations(top.map((_,index)=>index)).map(order=>({
  kind:'turnForesight',mode:order.join(','),label:'Предвидение · '+order.map(i=>map.get(top[i]).name).join(' → ')
 }));
}
function advance(r,map){r.pactOffers=[];delete r.spellOffer;reconcilePacts(r);let alive=r.players.filter(p=>p.game.hp>0);if(alive.length<=1){r.phase='finished';return;}do{r.turn++;if(r.turn===r.players.length){r.log=[];dragonRoundEnd(r,map);r.turn=0;r.round++;expire(r);reconcilePacts(r,true)}}while(r.players[r.turn].game.hp<=0);r.phase='income';}

function attack(r,p,b,map){
 const {g,t,u,a,ranged,enemy,v,def,building}=attackCheck(r,p,b,map);
 const splash=u.id==='Ю-061'&&u.judgeBy===undefined&&u.rage>=3&&![...g.front,...g.back].some(ally=>ally?.id==='Ю-049');
 const verdictTarget=v&&/Вероломство|Неподконтрольность/.test(map.get(v.id).ability);
 const verdict=Math.max(rank(a,'Приговор'),...(u.blessings||[]).map(b=>b.verdict||0));
 if(verdictTarget&&verdict>0&&p.ruler==='П-008'){const progress=g.morgulProgress??={};progress.verdicts=(progress.verdicts||0)+1;}
 const pierce=(u.id==='Ю-057'?3:0)+Math.max(rank(a,'Пробитие'),...(u.blessings||[]).map(b=>b.pierce||0))+(ranged?0:rank(a,'Фехтование'));const damage=Math.max(1,stats(g,u,b.row,b.slot,r.round,map).atk+(v&&g.betrayed?.includes(b.target)?2:0)+allianceBonus(r,r.players.indexOf(p),b.target)+(verdictTarget?verdict+(g.morgulFace==='judge'&&verdict>0?2:0):0)-Math.max(0,def-pierce));u.used=true;u.acted=true;if(u.frozen){delete u.frozen;return;}
 if(building){building.hp-=damage;if(building.hp<=0){enemy.discard.push(building.id);enemy.buildings[b.targetSlot]=null;}}else if(v){hurt(v,damage);onHit(u,v,map);const va=ability(v,map)+" "+(v.equipment||[]).map(id=>map.get(id).ability).join(" ");const counter=rank(va,'Контратака')+(ranged?0:rank(va,'Шипы'));u.hp-=Math.max(0,counter-rank(a,'Оберег'));if(v.hp<=0){u.hp-=Math.max(0,Math.max(rank(va,'Возмездие')+(enemy.morgulFace==='punisher'&&rank(va,'Возмездие')>0?2:0),...(v.blessings||[]).map(b=>b.revenge||0))-rank(a,'Оберег'));if(u.hp>0)onKill(g,u,map);}
 const hit=[v];
 if(splash)for(const slot of [b.targetSlot-1,b.targetSlot+1]){
  const neighbor=enemy[b.targetRow][slot];
  if(neighbor){hurt(neighbor,2);hit.push(neighbor);}
 }
 sweep(enemy,map);sweep(g,map);
 if(hit.some(unit=>unit.hp<=0)){
  const expansion=rank(a,'Экспансия');
  if(expansion&&u.expansionRound!==r.round){
   u.expansionRound=r.round;
   g.influence=Math.min(10,g.influence+expansion);
  }
  if(p.ruler==='П-004'&&!g.emhyrKill){
   g.emhyrKill=true;
   g.gold=Math.min(10,g.gold+2);
   g.influence=Math.min(10,g.influence+1);
  }
  if(g.micentriusRound!==r.round&&['Р-016','Р-017','Р-018','Р-035'].includes(u.id)&&
     [...g.front,...g.back].some(ally=>ally?.id==='Р-062')){
   g.micentriusRound=r.round;
   g.faith=Math.min(10,g.faith+2);
  }
 }}
 else {damageRuler(enemy,damage);if(enemy.hp===0){for(const k of resources)g[k]=Math.min(k==='mana'?manaCap(g):10,g[k]+Math.floor(enemy[k]/2));g.territories+=enemy.territories;}}
 r.log.push(`${p.name}: ${map.get(u.id).name} → ${v?map.get(v.id).name:t.name}, урон ${damage}`);r.log=r.log.slice(-50);
 reconcilePacts(r);
 if(r.players.filter(x=>x.game.hp>0).length<=1)r.phase='finished';
}
function unitCost(room,game,card,base){
 const mobilized=card.id.startsWith('Ю-')&&game.mobilization?.left&&room.round<=game.mobilization.expires;
 const sinDiscount=sins.has(card.id)&&!game.sinPlayed&&sinCount(game)>=5;
 const aelindor=card.id.startsWith('М-')&&!game.magicCardPlayed&&[...game.front,...game.back].some(u=>u?.id==='Ю-063'&&u.judgeBy===undefined);
 const sage=game.morgulFace==='sage'&&!game.morgulFaithPlayed&&card.id.startsWith('Р-');
 const aur=game.ruler==='П-007'&&!game.monsterPlayed&&isMonster(card.id);
 const conclaveDiscount=room.round<=game.conclaveUntil&&conclave.has(card.id)?2:0;
 const ruz=game.ruzdonDiscount?.[card.id]>=room.round?2:0;
 const palace=card.id.startsWith('Ю-')&&!game.goldCardPlayed&&game.buildings?.some(z=>z?.id==='С-055');
 return mobilized||sinDiscount||palace||aelindor||aur||ruz||conclaveDiscount||sage
  ?Math.max(1,base-(mobilized?2:0)-Number(sinDiscount)-Number(Boolean(palace))-(aelindor?2:0)-Number(aur)-ruz-conclaveDiscount-Number(sage)):base;
}
function damageRuler(game, damage){
 game.hp=Math.max(0,game.hp-damage);
 if(game.hp===0&&game.lastMercy&&!game.lastMercy.used){
  game.hp=1;
  game.lastMercy.used=true;
 }
}
function rank(a,key){const m=a.match(new RegExp(key+' (IV|III|II|I|V|[0-9]+)'));return m?({I:1,II:2,III:3,IV:4,V:5}[m[1]]||Number(m[1])):0;}

export function attackCheck(r,p,b,map){
 if(r.phase!=="battle"||r.players[r.turn]!==p||p.game.hp<=0)fail("Не ваш ход");
 const g=p.game,t=r.players[b.target];
 if(!t||t===p||t.game.hp<=0||!['front','back'].includes(b.row)||!Number.isInteger(b.slot))fail('Недопустимая цель');
 const u=g[b.row][b.slot];if(!u||u.used||u.seals>0||(u.magicPrison&&!/Неудержимость/.test(map.get(u.id).ability))||['Р-061','Р-062'].includes(u.id))fail('Юнит не готов');
 const a=ability(u,map)+" "+(u.equipment||[]).map(id=>map.get(id).ability).join(" "), ranged=/Дальний бой/.test(a), enemy=t.game;
 if(!(sins.has(u.id)&&sinCount(g)>=7)&&protectedPair(r,r.players.indexOf(p),b.target)&&!/Вероломство/.test(a)&&!(['front','back'].includes(b.targetRow)&&/Неподконтрольность/.test(a)))fail('Действует договор');
 const front=enemy.front.some(Boolean);const rows=ranged||/Проникновение/.test(a)||!front?['front','back']:['front'];
 const guards=!ranged&&rows.some(row=>enemy[row].some(v=>v&&(v.judgeBy===undefined&&/Страж/.test(map.get(v.id).ability))));
 let v,def,building;
 if(b.targetRow==='building'){building=enemy.buildings?.[b.targetSlot];if(!building)fail('Нет сооружения');def=building.def;}else if(b.targetRow==='ruler'){if(front)fail('Правитель защищён');def=(t.ruler==='П-003'?(enemy.side==='rebels'?2:3):Number(map.get(t.ruler).stats.match(/(\d+) ЗЩТ/)[1]))+(enemy.morgulFace==='unyielding'?2:0);}
 else {if(!rows.includes(b.targetRow)||!Number.isInteger(b.targetSlot))fail('Недопустимый ряд');v=enemy[b.targetRow][b.targetSlot];if(!v||v.seals>0||v.id==='Ю-064')fail('Нет цели');if(guards&&!(v.judgeBy===undefined&&/Страж/.test(map.get(v.id).ability)))fail('Сначала Страж');def=stats(enemy,v,b.targetRow,b.targetSlot,r.round,map).def;}
 return {g,t,u,a,ranged,enemy,v,def,building};
}

export function options(r,p,map){const out={attacks:{},plays:{},events:{},extra:{},special:[],ruler:rulerOption(r,p)};if(r.mountainContest||r.phase!=='battle'||r.players[r.turn]!==p)return out;const g=p.game;if(g.foresight){out.ruler.enabled=false;out.special=foresightChoices(g,map);return out;}out.special=rulerChoices(r,p,map);for(const row of ['front','back'])for(let slot=0;slot<4;slot++){if(!g[row][slot])continue;const targets=[];for(let target=0;target<r.players.length;target++)for(const targetRow of ['front','back','ruler','building'])for(let targetSlot=0;targetSlot<(targetRow==='ruler'?1:targetRow==='building'?5:4);targetSlot++){try{attackCheck(r,p,{row,slot,target,targetRow,targetSlot},map);targets.push(`${target}:${targetRow}:${targetSlot}`)}catch{}}out.attacks[`${row}:${slot}`]=targets;}for(let i=0;i<g.hand.length;i++){const c=map.get(g.hand[i]),m=c.stats.match(/^(\d+)\/(\d+)\/(\d+)\/(\d+)$/),targets=[];if(g.played<3)for(const row of ['front','back'])for(let j=0;j<4;j++){if(['Ю','Р','М'].includes(c.id[0])&&m&&g[({Ю:'gold',Р:'faith',М:'mana'})[c.id[0]]]>=unitCost(r,g,c,+m[1])&&!g[row][j]&&(row==='back')===backOnly(c))targets.push(`${r.players.indexOf(p)}:${row}:${j}`);}out.plays[i]=targets;out.events[i]=eventChoices(r,p,c);out.extra[i]=extraChoices(r,p,c,map);}return out;}

function rulerOption(r,p){if(p.ruler!=="П-009")return {enabled:false,reason:"Активная способность этого правителя ещё не реализована"};if(p.game?.rulerUsed)return {enabled:false,reason:"Заряд уже использован"};if(r.phase!=="battle"||r.players[r.turn]!==p)return {enabled:false,reason:"Доступно в свою основную фазу"};if(p.game.hp<5)return {enabled:false,reason:"Вторая ипостась пока не реализована"};return {enabled:true,reason:"Исцеление на 6 ОЗ и очищение яда и горения; раз за партию"};}
