import {extra,extraChoices,extraStart,extraEnd,expire,backOnly,rulerChoices,magicLink} from './extra.mjs';
import {eventChoices,playEvent} from './events.mjs';
import {stats,startEffects,endEffects,sweep,onHit,onKill,heal} from './abilities.mjs';
const resources=['gold','faith','mana','influence'];
const fail=m=>{throw Error(m)};
export function initTable(r,map){for(const p of r.players){Object.assign(p.game,{hp:30,front:Array(4).fill(null),back:Array(4).fill(null),discard:[],territories:p.ruler==='П-002'?2:1,played:0,buildings:[],votes:0,ruler:p.ruler});}r.log=[];r.turn=0;r.round=1;r.phase='income';}
export function tableAction(r,p,b,map){let g=p.game;if(r.players[r.turn]!==p)fail('Не ваш ход');if(b.action==='income'){if(r.phase!=='income'||!resources.includes(b.resource))fail('Выберите ресурс');for(const k of resources)g[k]=Math.min(10,g[k]+1+(k===b.resource?2:0));if(g.deck.length){let id=g.deck.pop();(g.hand.length<10?g.hand:g.discard).push(id)}else g.hp-=2;g.played=0;g.bought=false;startEffects(g,map);extraStart(r,p,map);for(const u of [...g.front,...g.back])if(u)u.greed=false;r.phase='battle';if(g.hp<=0)advance(r);return;}if(r.phase!=='battle')fail('Сначала выберите доход');if(b.action==='extra'){extra(r,p,b,map);return;}if(b.action==='event'){playEvent(r,p,b,map);return;}if(b.action==='ruler'){const o=rulerOption(r,p);if(!o.enabled)fail(o.reason);g.rulerUsed=true;g.hp=Math.min(30,g.hp+6);for(const u of [...g.front,...g.back].filter(Boolean)){heal(u,6);u.poison=0;u.burn=0;}r.log.push(p.name+': Алители — исцеление и очищение');return;}if(b.action==='spell'){extra(r,p,{...b,kind:'magic'},map);return;}if(b.action==='attack'){attack(r,p,b,map);return;}if(b.action==='end'){extraEnd(g,map);endEffects(g,map);advance(r);return;}if(b.action==='play'){let i=b.index,j=b.slot,row=b.row;if(!Number.isInteger(i)||!Number.isInteger(j)||j<0||j>3||!['front','back'].includes(row)||!g.hand[i]||g[row][j]||g.played>=3)fail('Недопустимое размещение');let c=map.get(g.hand[i]);let m=c.stats.match(/^(\d+)\/(\d+)\/(\d+)\/(\d+)$/);if(!['Ю','Р','М'].includes(c.id[0])||!m)fail('Пока доступны только обычные юниты с числовой стоимостью');if(row==='back'&&!backOnly(c))fail('Для теста задний ряд доступен только при явном указании');if(row==='front'&&backOnly(c))fail('Для теста эта карта размещается в заднем ряду');let cost=+m[1], resource=({Ю:"gold",Р:"faith",М:"mana"})[c.id[0]];if(g[resource]<cost)fail('Недостаточно ресурса: '+resource);g[resource]-=cost;if(c.id[0]==="Р"&&p.ruler==="П-001")g.votes=Math.min(6,g.votes+1);g.hand.splice(i,1);g[row][j]={id:c.id,atk:+m[2],hp:+m[3],maxHp:+m[3],baseAtk:+m[2],summonedRound:r.round,def:+m[4],acted:false,used:!/Стремительность/.test(c.ability)};if(c.id.startsWith("М-"))magicLink(g,map);g.played++;return;}fail('Неизвестное действие');}
function advance(r){let alive=r.players.filter(p=>p.game.hp>0);if(alive.length<=1){r.phase='finished';return;}do{r.turn++;if(r.turn===r.players.length){r.log=[];r.turn=0;r.round++;expire(r)}}while(r.players[r.turn].game.hp<=0);r.phase='income';}

function attack(r,p,b,map){
 const {g,t,u,a,ranged,enemy,v,def}=attackCheck(r,p,b,map);
 const pierce=rank(a,'Пробитие')+(ranged?0:rank(a,'Фехтование'));const damage=Math.max(1,stats(g,u,b.row,b.slot,r.round,map).atk+(v&&/Вероломство|Неподконтрольность/.test(map.get(v.id).ability)?rank(a,'Приговор'):0)-Math.max(0,def-pierce));u.used=true;u.acted=true;if(u.frozen){delete u.frozen;return;}
 if(v){v.hp-=damage;onHit(u,v,map);const va=map.get(v.id).ability+" "+(v.equipment||[]).map(id=>map.get(id).ability).join(" ");const counter=rank(va,'Контратака')+(ranged?0:rank(va,'Шипы'));u.hp-=Math.max(0,counter-rank(a,'Оберег'));if(v.hp<=0){u.hp-=Math.max(0,rank(va,'Возмездие')-rank(a,'Оберег'));if(u.hp>0)onKill(g,u,map);}sweep(enemy,map);sweep(g,map);}
 else {enemy.hp=Math.max(0,enemy.hp-damage);if(enemy.hp===0){for(const k of resources)g[k]=Math.min(10,g[k]+Math.floor(enemy[k]/2));g.territories+=enemy.territories;}}
 r.log.push(`${p.name}: ${map.get(u.id).name} → ${v?map.get(v.id).name:t.name}, урон ${damage}`);r.log=r.log.slice(-50);
 if(r.players.filter(x=>x.game.hp>0).length<=1)r.phase='finished';
}
function rank(a,key){const m=a.match(new RegExp(key+' (III|II|I|[0-9]+)'));return m?({I:1,II:2,III:3}[m[1]]||Number(m[1])):0;}

export function attackCheck(r,p,b,map){
 if(r.phase!=="battle"||r.players[r.turn]!==p||p.game.hp<=0)fail("Не ваш ход");
 const g=p.game,t=r.players[b.target];
 if(!t||t===p||t.game.hp<=0||!['front','back'].includes(b.row)||!Number.isInteger(b.slot))fail('Недопустимая цель');
 const u=g[b.row][b.slot];if(!u||u.used)fail('Юнит не готов');
 const a=map.get(u.id).ability+" "+(u.equipment||[]).map(id=>map.get(id).ability).join(" "), ranged=/Дальний бой/.test(a), enemy=t.game;
 const front=enemy.front.some(Boolean);const rows=ranged||/Проникновение/.test(a)||!front?['front','back']:['front'];
 const guards=!ranged&&rows.some(row=>enemy[row].some(v=>v&&/Страж/.test(map.get(v.id).ability)));
 let v,def;
 if(b.targetRow==='ruler'){if(front)fail('Правитель защищён');if(t.ruler==='П-003')fail('Защита стороны Редании ещё не реализована');def=Number(map.get(t.ruler).stats.match(/(\d+) ЗЩТ/)[1]);}
 else {if(!rows.includes(b.targetRow)||!Number.isInteger(b.targetSlot))fail('Недопустимый ряд');v=enemy[b.targetRow][b.targetSlot];if(!v)fail('Нет цели');if(guards&&!/Страж/.test(map.get(v.id).ability))fail('Сначала Страж');def=stats(enemy,v,b.targetRow,b.targetSlot,r.round,map).def;}
 return {g,t,u,a,ranged,enemy,v,def};
}

export function options(r,p,map){const out={attacks:{},plays:{},events:{},extra:{},special:[],ruler:rulerOption(r,p)};if(r.phase!=='battle'||r.players[r.turn]!==p)return out;const g=p.game;out.special=rulerChoices(r,p,map);for(const row of ['front','back'])for(let slot=0;slot<4;slot++){if(!g[row][slot])continue;const targets=[];for(let target=0;target<r.players.length;target++)for(const targetRow of ['front','back','ruler'])for(let targetSlot=0;targetSlot<(targetRow==='ruler'?1:4);targetSlot++){try{attackCheck(r,p,{row,slot,target,targetRow,targetSlot},map);targets.push(`${target}:${targetRow}:${targetSlot}`)}catch{}}out.attacks[`${row}:${slot}`]=targets;}for(let i=0;i<g.hand.length;i++){const c=map.get(g.hand[i]),m=c.stats.match(/^(\d+)\/(\d+)\/(\d+)\/(\d+)$/),targets=[];if(g.played<3)for(const row of ['front','back'])for(let j=0;j<4;j++){if(['Ю','Р','М'].includes(c.id[0])&&m&&g[({Ю:'gold',Р:'faith',М:'mana'})[c.id[0]]]>=+m[1]&&!g[row][j]&&(row==='back')===backOnly(c))targets.push(`${r.players.indexOf(p)}:${row}:${j}`);}out.plays[i]=targets;out.events[i]=eventChoices(r,p,c);out.extra[i]=extraChoices(r,p,c,map);}return out;}

function rulerOption(r,p){if(p.ruler!=="П-009")return {enabled:false,reason:"Активная способность этого правителя ещё не реализована"};if(p.game?.rulerUsed)return {enabled:false,reason:"Заряд уже использован"};if(r.phase!=="battle"||r.players[r.turn]!==p)return {enabled:false,reason:"Доступно в свою основную фазу"};if(p.game.hp<5)return {enabled:false,reason:"Вторая ипостась пока не реализована"};return {enabled:true,reason:"Исцеление на 6 ОЗ и очищение яда и горения; раз за партию"};}
