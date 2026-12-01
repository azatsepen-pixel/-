const resources=['gold','faith','mana','influence'];
const fail=m=>{throw Error(m)};
export function initTable(r,map){for(const p of r.players){Object.assign(p.game,{hp:30,front:Array(4).fill(null),back:Array(4).fill(null),discard:[],territories:p.ruler==='П-002'?2:1,played:0});}r.log=[];r.turn=0;r.round=1;r.phase='income';}
export function tableAction(r,p,b,map){let g=p.game;if(r.players[r.turn]!==p)fail('Не ваш ход');if(b.action==='income'){if(r.phase!=='income'||!resources.includes(b.resource))fail('Выберите ресурс');for(const k of resources)g[k]=Math.min(10,g[k]+1+(k===b.resource?2:0));if(g.deck.length){let id=g.deck.pop();(g.hand.length<10?g.hand:g.discard).push(id)}else g.hp-=2;g.played=0;for(const u of [...g.front,...g.back])if(u)u.used=false;r.phase='battle';if(g.hp<=0)advance(r);return;}if(r.phase!=='battle')fail('Сначала выберите доход');if(b.action==='attack'){attack(r,p,b,map);return;}if(b.action==='end'){advance(r);return;}if(b.action==='play'){let i=b.index,j=b.slot,row=b.row;if(!Number.isInteger(i)||!Number.isInteger(j)||j<0||j>3||!['front','back'].includes(row)||!g.hand[i]||g[row][j]||g.played>=3)fail('Недопустимое размещение');let c=map.get(g.hand[i]);let m=c.stats.match(/^(\d+)\/(\d+)\/(\d+)\/(\d+)$/);if(!c.id.startsWith('Ю-')||!m)fail('Пока доступны только обычные юниты с числовой стоимостью');if(row==='back'&&!/задний ряд/i.test(c.ability))fail('Для теста задний ряд доступен только при явном указании');if(row==='front'&&/задний ряд/i.test(c.ability))fail('Для теста эта карта размещается в заднем ряду');let cost=+m[1];if(g.gold<cost)fail('Недостаточно золота');g.gold-=cost;g.hand.splice(i,1);g[row][j]={id:c.id,atk:+m[2],hp:+m[3],def:+m[4],used:!/Стремительность/.test(c.ability)};g.played++;return;}fail('Неизвестное действие');}
function advance(r){let alive=r.players.filter(p=>p.game.hp>0);if(alive.length<=1){r.phase='finished';return;}do{r.turn++;if(r.turn===r.players.length){r.log=[];r.turn=0;r.round++}}while(r.players[r.turn].game.hp<=0);r.phase='income';}

function attack(r,p,b,map){
 const g=p.game,t=r.players[b.target];
 if(!t||t===p||t.game.hp<=0||!['front','back'].includes(b.row)||!Number.isInteger(b.slot))fail('Недопустимая цель');
 const u=g[b.row][b.slot];if(!u||u.used)fail('Юнит не готов');
 const a=map.get(u.id).ability, ranged=/Дальний бой/.test(a), enemy=t.game;
 const front=enemy.front.some(Boolean);const rows=ranged||!front?['front','back']:['front'];
 const guards=!ranged&&rows.some(row=>enemy[row].some(v=>v&&/Страж/.test(map.get(v.id).ability)));
 let v,def;
 if(b.targetRow==='ruler'){if(front||guards)fail('Правитель защищён');if(t.ruler==='П-003')fail('Защита стороны Редании ещё не реализована');def=Number(map.get(t.ruler).stats.match(/(\d+) ЗЩТ/)[1]);}
 else {if(!rows.includes(b.targetRow)||!Number.isInteger(b.targetSlot))fail('Недопустимый ряд');v=enemy[b.targetRow][b.targetSlot];if(!v)fail('Нет цели');if(guards&&!/Страж/.test(map.get(v.id).ability))fail('Сначала Страж');def=v.def;}
 const pierce=rank(a,'Пробитие');const damage=Math.max(1,u.atk-Math.max(0,def-pierce));u.used=true;
 if(v){v.hp-=damage;const counter=rank(map.get(v.id).ability,'Контратака');if(counter)u.hp-=counter;if(v.hp<=0){enemy.discard.push(v.id);enemy[b.targetRow][b.targetSlot]=null;}if(u.hp<=0){g.discard.push(u.id);g[b.row][b.slot]=null;}}
 else {enemy.hp=Math.max(0,enemy.hp-damage);if(enemy.hp===0){for(const k of resources)g[k]=Math.min(10,g[k]+Math.floor(enemy[k]/2));g.territories+=enemy.territories;}}
 r.log.push(`${p.name}: ${map.get(u.id).name} → ${v?map.get(v.id).name:t.name}, урон ${damage}`);r.log=r.log.slice(-50);
 if(r.players.filter(x=>x.game.hp>0).length<=1)r.phase='finished';
}
function rank(a,key){const m=a.match(new RegExp(key+' (III|II|I|[0-9]+)'));return m?({I:1,II:2,III:3}[m[1]]||Number(m[1])):0;}
