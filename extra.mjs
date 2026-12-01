import {aliteli,elderBlood,morgulFaces,hasLoyalty,isBrokilonUnit,nilfgaard,protectedPair,sins} from './identity.mjs';
import {dragonAttacks,strikeDragon} from './events.mjs';
import {randomInt,randomUUID} from 'node:crypto';
import {shuffle} from './setup.mjs';
import {summon} from './tokens.mjs';
import {ability,hasSphere,manaCap,heal,sweep,rank,hurt,spendMagic} from './abilities.mjs';
const units=g=>['front','back'].flatMap(row=>g[row].map((u,slot)=>({u,row,slot}))).filter(x=>x.u);
const gain=(g,k,n)=>g[k]=Math.min(k==='mana'?manaCap(g):10,g[k]+n);
export const backOnly=c=>c.id==='Ю-049'||/задний ряд/i.test(c.ability);
const gear={'М-063':['accessory',0,0],'М-064':['accessory',0,0],'М-055':['accessory',0,0],'М-052':['head',2,2],'М-054':['head',0,1],'М-059':['armor',3,3],'М-062':['weapon',6,0],'М-045':['gloves',3,0],'М-046':['boots',0,0],'М-047':['weapon',2,0],'М-048':['accessory',0,0],'М-017':['accessory',0,0],'М-020':['weapon',0,0],'М-018':['weapon',1,0],'М-019':['accessory',0,1],'М-034':['accessory',0,0],'М-035':['accessory',0,0],'М-036':['weapon',1,0]};
const buildings={'С-060':[null,0],'С-059':['mana',3],'С-053':['faith',3],'С-054':['mana',3],'С-055':['gold',3],'С-056':[null,0],'С-043':['influence',2],'С-044':['gold',3],'С-045':['gold',2],'С-047':['faith',2],'С-048':[null,0],'С-011':[null,0],'С-013':[null,0],'С-016':[null,0],'С-017':[null,0],'С-019':[null,0],'С-012':['gold',2],'С-014':['faith',2],'С-015':['mana',2],'С-018':['faith',2],'С-020':['influence',2],'С-046':['faith',2],'С-029':['mana',1],'С-030':['gold',2],'С-031':[null,0],'С-032':['mana',2],'С-033':[null,0],'С-034':['mana',2],'С-035':[null,0],'С-036':['faith',2]};
const corps=id=>{const n=Number(id.slice(2));return id.startsWith('Р-')?(n>=21&&n<=26?n-20:n>=37&&n<=42?n-36:n>=1&&n<=4?n:0):0};
const morgul=g=>units(g).filter(x=>corps(x.u.id));
const prayers={'Р-009':3,'Р-010':2};
const blessings={'Р-005':{def:2},'Р-011':{ward:2},'Р-014':{def:1,stubborn:true},'Р-015':{haste:true}};
function clear(u){for(const k of ['poison','burn','disease','frozen','immobilized','suppressed','magicPrison'])delete u[k]}
export function extraChoices(r,p,c,map){const g=p.game;if(!c||!g)return [];const a=[];const cost=cardCost(g,c,r.round);const add=(label,kind,x={})=>a.push({label,kind,...x});if(c.id==='Р-020'&&g.faith>=1)add('Получить 2 веры','offering');if(c.id==='М-015'&&g.mana>=1)add('Получить 2 маны','crystal');if(g.played>=3)return a;
if(['С-039','С-052'].includes(c.id)&&g.influence>=cost&&!r.spellOffer){
 for(const [target,partner] of r.players.entries()){
  if(partner===p||partner.game.hp<=0)continue;
  if(c.id==='С-052'){
   if(activePact(r,p,target))add(c.name+' · '+partner.name,'jointEvent',{target});
   continue;
  }
  for(const {u,row,slot} of units(g)){
   if(!u.id.startsWith('Ю-')||u.token||u.borrowed||u.seals>0||u.id==='Ю-064'||Number(map.get(u.id).stats.split('/')[0])>5)continue;
   for(const [targetSlot,occupant] of partner.game[row].entries())if(!occupant)
    for(const transfer of resourceTransfers(g,partner.game,cost))
     add(map.get(u.id).name+' → '+partner.name+' · '+(targetSlot+1)+' · '+describeTransfer(transfer),
      'jointEvent',{target,row,slot,targetRow:row,targetSlot,mode:transfer.join(',')});
  }
 }
}if(['Р-029','Р-036','Р-054'].includes(c.id)&&g.faith>=cost&&!(g.relics||[]).some(z=>z.id===c.id))add(c.name,'relic');
if(c.id==='Р-064'&&p.ruler==='П-008'&&!g.descent&&g.faith>=cost)a.push(...descentChoices(r,p,map));
if(c.id==='Р-063'&&p.ruler==='П-009'&&!g.lastMercy&&g.faith>=cost)add(c.name,'lastMercy');
if(g.faith>=cost){
if(c.id==='Р-050'){add('Судья: без целей','highFaith',{mode:''});const v=r.players.flatMap((x,target)=>x===p||x.game.hp<=0||protectedPair(r,r.players.indexOf(p),target)?[]:units(x.game).map(y=>({...y,target})));for(let i=0;i<v.length;i++)for(let j=i;j<v.length;j++)for(let k=j;k<v.length;k++){const chosen=[...new Set([i,j,k])].map(n=>v[n]);add('Судья: '+chosen.map(x=>map.get(x.u.id).name).join(', '),'highFaith',{mode:chosen.map(x=>[x.target,x.row,x.slot].join(':')).join(',')});}}
if(['Р-049','Р-058','Р-060'].includes(c.id))add(c.name,'highFaith');
if(c.id==='Р-052'&&new Set(morgul(g).map(x=>corps(x.u.id))).size>=2)add(c.name,'highFaith');
if(c.id==='Р-059')for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target))add(c.name+' → '+x.name,'highFaith',{target});
if(c.id==='Р-057')for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target))for(const v of units(x.game))if(!v.u.token&&!v.u.borrowed&&!(v.u.blessings||[]).some(b=>b.loyalty)&&v.u.id.startsWith('Ю-')&&Number(map.get(v.u.id).stats.split('/')[0])<=5&&!/Верность|Невосприимчивость/.test(map.get(v.u.id).ability)&&!(v.u.blessings||[]).some(b=>b.loyalty))for(let slot=0;slot<4;slot++)if(!g[v.row][slot])add(c.name+' → '+map.get(v.u.id).name+' '+(slot+1),'highFaith',{target,targetRow:v.row,targetSlot:v.slot,row:v.row,slot});

if(c.id==='Р-053'){const v=units(g).filter(x=>x.u.hp<x.u.maxHp);for(let i=0;i<v.length;i++)for(let j=i;j<v.length;j++)for(let k=j;k<v.length;k++){const selected=[...new Set([i,j,k])].map(n=>v[n]);add('Исцелить: '+selected.map(x=>map.get(x.u.id).name).join(', '),'highFaith',{mode:selected.map(x=>x.row+':'+x.slot).join(',')});}}
if(c.id==='Р-056')for(const {u,row,slot} of units(g))if(['Р-016','Р-017','Р-034','Р-035','Р-047','Р-048','Р-062'].includes(u.id))add('Дар: '+map.get(u.id).name,'highFaith',{row,slot});
if(c.id==='Р-055'){const v=units(g).filter(x=>/^T-[1-8]$/.test(x.u.id));for(let i=0;i<v.length;i++)for(let j=i+1;j<v.length;j++)if((+v[i].u.id.slice(2)-1)%4!==( +v[j].u.id.slice(2)-1)%4)for(const row of ['front','back'])for(let slot=0;slot<4;slot++)if(!g[row][slot]||[v[i].u,v[j].u].includes(g[row][slot]))add('Слияние: '+map.get(v[i].u.id).name+' + '+map.get(v[j].u.id).name+' → '+row+' '+(slot+1),'highFaith',{row,slot,mode:[v[i],v[j]].map(x=>x.row+':'+x.slot).join(',')});}
if(c.id==='Р-051'){const top=g.deck.slice(0,Math.max(0,g.deck.length-2)).slice(-5).reverse();for(const order of permutations(top.map((_,i)=>i)))add('Мудрец: '+order.map(i=>map.get(top[i]).name).join(' → '),'highFaith',{mode:order.join(',')});}
}
if(c.id==='М-033'&&g.mana>=cost)add('Получить 5 маны','refined');if(c.id==='М-016'&&g.mana>=cost)add('Бросить D6','shard');
if(!g.magicSilence&&c.id==='М-056'&&g.mana>=spellCost(g,c)&&g.front.some(u=>!u))add(c.name,'greaterCreation');
if(c.spell_school&&!g.magicSilence&&g.mana>=spellCost(g,c)){
 if(r.dragon&&['М-007','М-009','М-029'].includes(c.id))
  add('Заклинание · Древний дракон','dragonSpell');
 if(c.id==='М-043'){
  add('Снять временные отрицательные эффекты со своих юнитов','dispelAllies');
  for(const [target,enemy] of r.players.entries())
   if(enemy!==p&&enemy.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target))
    add('Снять временные магические усиления · '+enemy.name,'dispelEnemies',{target});
  for(const {u,row,slot} of units(g))for(const id of u.equipment||[])
   if(['М-055','М-059','М-062'].includes(id))
    add('Снять проклятие · '+map.get(id).name,'dispelCurse',{row,slot,mode:id});
 }
 if(c.id==='М-044'||c.id==='М-053')for(const [target,enemy] of r.players.entries()){
  if(enemy===p||enemy.game.hp<=0||protectedPair(r,r.players.indexOf(p),target))continue;
  if(c.id==='М-053')add('Безмолвие · '+enemy.name,'magicSilence',{target});
  else for(const {u,row,slot} of units(enemy.game))if(u.seals===undefined||u.seals===0)
   add('Темница · '+map.get(u.id).name,'magicPrison',{target,row,slot});
 }if(c.id==='М-042')for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target))for(const row of ['front','back'])if(x.game[row].some(Boolean))add('Огненный шторм: '+x.name+' '+row,'storm',{target,row});if(c.id==='М-014'&&[...g.front,...g.back].some(v=>!v))add('Призвать иллюзию','illusion');if(['М-007','М-008','М-009','М-029','М-030','М-031'].includes(c.id))for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target)){for(const {u,row,slot} of units(x.game))if(!u.seals&&(c.id!=='М-008'||!/Неудержимость/.test(map.get(u.id).ability)))add('Цель: '+map.get(u.id).name,'magic',{target,row,slot});if(c.id==='М-009')for(const [slot,z] of x.game.buildings.entries())if(z)add('Сооружение: '+map.get(z.id).name,'magicBuilding',{target,slot});}if(['М-010','М-011'].includes(c.id))for(const [target,partner] of r.players.entries()){
 if(partner===p||partner.game.hp<=0||!magicPartners(r,p,target))continue;
 for(const {u,row,slot} of units(partner.game)){
  if(u.seals>0)continue;
  const grant=r.spellConsent;
  if(grant?.unit===u&&grant.id===c.id&&grant.target===target)
   add('Согласовано: '+map.get(u.id).name,'magic',{target,row,slot});
  else if(!r.spellOffer)
   add('Запросить согласие · '+partner.name+' · '+map.get(u.id).name,'magicOffer',{target,row,slot});
 }
}if(['М-010','М-011','М-031'].includes(c.id))for(const {u,row,slot} of units(g))add('Цель: '+map.get(u.id).name,'magic',{row,slot});if(['М-012','М-032'].includes(c.id))for(const {u,row,slot} of units(g))for(const targetRow of ['front','back'])for(let targetSlot=0;targetSlot<4;targetSlot++)if(!u.immobilized&&!u.magicPrison&&!g[targetRow][targetSlot]&&(targetRow==='back')===backOnly(map.get(u.id)))add(map.get(u.id).name+' → '+targetRow+' '+(targetSlot+1),'move',{row,slot,targetRow,targetSlot});if(c.id==='М-013'){const top=g.deck.slice(-3).reverse();for(const order of permutations(top.map((_,i)=>i)))add(order.map(i=>map.get(top[i]).name).join(' → '),'foresight',{mode:order.join(',')});}}
if(gear[c.id]&&g.mana>=equipmentCost(g,c,r.round))for(const {u,row,slot} of units(g))if(!u.token&&(!['М-017','М-020','М-034','М-035','М-036','М-048','М-054','М-055','М-063','М-064'].includes(c.id)||u.id.startsWith('М-'))&&!(u.equipment||[]).some(id=>gear[id]?.[0]===gear[c.id][0])){
 if(c.id==='М-064'){
  for(const ids of grimoirePicks(g,map))
   add('Гримуар · '+map.get(u.id).name+(ids.length?' · '+ids.map(id=>map.get(id).name).join(', '):' · без поиска'),'gear',{row,slot,mode:ids.join(',')});
 }else add('Экипировать: '+map.get(u.id).name,'gear',{row,slot});
}if(prayers[c.id]&&g.faith>=cost)for(const {u,row,slot} of units(g))add('Исцелить: '+map.get(u.id).name,'prayer',{row,slot});if(blessings[c.id]&&g.faith>=cost)for(const {u,row,slot} of units(g))add('Благословить: '+map.get(u.id).name,'blessing',{row,slot});if(['Р-006','Р-018'].includes(c.id)&&g.faith>=cost)for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target))for(const {u,row,slot} of units(x.game))add('Разрушение: '+map.get(u.id).name,'destruction',{target,row,slot});if(buildings[c.id]&&g.influence>=cost&&!g.buildings.some(b=>b?.id===c.id))for(let slot=0;slot<g.territories;slot++)if(!g.buildings[slot]){
 if(c.id==='С-060'){
  const ids=[...new Set(g.deck.filter(id=>elderBlood.has(id)))];
  for(const mode of ids.length?ids:[''])add('Построить на территории '+(slot+1)+(mode?' · '+map.get(mode).name:''),'cryptBuild',{slot,mode});
 }else add('Построить на территории '+(slot+1),'build',{slot});
}return a}
export function rulerChoices(r,p,map){const g=p.game,a=[];if(!g)return a;a.push(...dragonAttacks(r,p,map));for(const {u,row,slot} of units(g))if(u.elderSearch)
 for(const mode of new Set(g.deck.filter(id=>id!==u.id&&elderBlood.has(id))))
  a.push({kind:'elderSearch',row,slot,mode,label:'Найти: '+map.get(mode).name});
for(const {u,row,slot} of units(g))if(u.merkulPending){
 const choices=new Map();
 for(const [target,enemy] of r.players.entries()){
  if(enemy===p||enemy.game.hp<=0||protectedPair(r,r.players.indexOf(p),target))continue;
  for(const {u:v} of units(enemy.game))for(const key of copyableKeywords){
   const value=Math.min(2,rank(ability(v,map),key));
   if(value)choices.set(key+' '+['','I','II'][value],true);
  }
 }
 for(const mode of choices.keys())a.push({kind:'merkulCopy',row,slot,mode,label:'Меркул · '+mode});
 a.push({kind:'merkulCopy',row,slot,mode:'',label:'Меркул · пропустить копирование'});
}
if(!g.grimoireUsed&&g.mana>=3&&units(g).some(({u})=>(u.equipment||[]).includes('М-064')))
 for(const [index,id] of g.discard.entries())if(map.get(id)?.spell_school)
  a.push({kind:'grimoireReturn',mode:String(index),label:'Гримуар · вернуть '+map.get(id).name});
if(p.ruler==='П-008')a.push(...morgulChoices(r,p,map));if(g.descent?.pending)a.push(...descentChoices(r,p,map));const cost=g.territories+1-Number(p.ruler==='П-004');if(!g.bought&&g.territories<5&&g.gold>=cost&&g.influence>=cost)a.push({kind:'buy',label:`Открыть территорию: ${cost} золота и влияния`});if(!g.rulerUsed){
 if(p.ruler==='П-002'){
  const found=[...new Set(g.deck.filter(id=>sins.has(id)))];
  for(const ids of [...found.map(id=>[id]),...found.flatMap((id,i)=>found.slice(i+1).map(other=>[id,other]))])
   a.push({kind:'ruzdon',mode:ids.join(','),label:'Руздон · '+ids.map(id=>map.get(id).name).join(', ')});
 }
 if(p.ruler==='П-005')a.push({kind:'tides',label:'Нарах’Зул · оба цикла и 3 маны'});
 if(p.ruler==='П-006')a.push({kind:'brokilon',label:'Эйлен’Тара · призыв энтов и усиление рощи'});
 if(p.ruler==='П-007')for(const [target,enemy] of r.players.entries())
  if(enemy!==p&&enemy.game.hp>0&&units(enemy.game).length&&!protectedPair(r,r.players.indexOf(p),target))
   a.push({kind:'auregon',target,label:'Аурегон · 4 магического урона юнитам '+enemy.name});
}
if(!g.rulerUsed&&g.side==='royal'&&g.front.some(u=>!u))a.push({kind:'reynard',label:'Рейнард · призвать королевских гвардейцев'});
if(!g.rulerUsed&&g.side==='rebels')a.push({kind:'rulen',label:'Рулен · поднять повстанцев'});
if(!g.rulerUsed&&p.ruler==='П-004'&&units(g).some(({u})=>nilfgaard.has(u.id)))a.push({kind:'emhyr',label:'Эмгыр · усилить нильфгаардцев'});if(!g.rulerUsed&&p.ruler==='П-001'&&g.votes>=6)for(const [mode,label] of [['hp','Исцелить правителя на 10'],['units','Исцелить армию на 5'],['resources','Получить по 4 золота, веры и влияния']])a.push({kind:'council',mode,label});if(!g.rulerUsed&&p.ruler==='П-009'&&g.hp<5)a.push({kind:'wrath',label:'Алители: 5 прямого урона всем юнитам и сооружениям'});for(const {u,row,slot} of units(g)){if(u.id==='Ю-054'&&!u.reformed&&!u.suppressed&&u.judgeBy===undefined&&!u.frozen&&( !u.used||u.acted))for(const v of units(g))if(v.u!==u&&!v.u.immobilized&&!v.u.magicPrison)for(const destRow of ['front','back'])for(let dest=0;dest<4;dest++)if(!g[destRow][dest]&&(!backOnly(map.get(v.u.id))||destRow==='back'))a.push({kind:'reform',row,slot,targetRow:v.row,targetSlot:v.slot,mode:destRow+':'+dest,label:'Перестроение: '+map.get(v.u.id).name+' → '+destRow+' '+(dest+1)});if(u.used||u.suppressed||u.magicPrison||((u.equipment||[]).includes('М-055')&&u.hp<=u.maxHp/2)||u.seals>0||u.judgeBy!==undefined||(g.magicSilence&&u.id.startsWith('М-')))continue;if(u.id==='Ю-062'&&g.mana>=3&&u.resurrectionRound!==r.round)
 for(const [target,owner] of r.players.entries())for(const id of new Set(owner.game.discard)){
  const card=map.get(id);
  if(!card||![0,1].includes(card.rarity)||!/^\d+\/\d+\/\d+\/\d+$/.test(card.stats))continue;
  const destRow=backOnly(card)?'back':'front';
  for(const [dest,occupied] of g[destRow].entries())if(!occupied)
   a.push({kind:'resurrect',row,slot,target,targetRow:destRow,targetSlot:dest,mode:id,label:'Воскресить '+card.name+' · '+owner.name+' · '+(dest+1)});
 }
if(u.id==='Ю-064'&&!g.azrahalDeparted&&!u.seals&&u.wishRound!==r.round){
 for(const [mode,label] of [['resources','Получить по 3 ресурса'],['heal','Полностью исцелить правителя и армию'],['bless','Усилить союзников на +2 АТК и +1 ЗЩТ']])
  if(!u.wishes?.includes(mode))a.push({kind:'wish',row,slot,mode,label:'Азрахаль · '+label});
}if(u.id==='Р-062'&&!u.frozen){for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target)){for(const v of units(x.game))a.push({kind:'micDamage',row,slot,target,targetRow:v.row,targetSlot:v.slot,label:'Мицентриус: '+map.get(v.u.id).name});for(const [i,z] of x.game.buildings.entries())if(z)a.push({kind:'micDamage',row,slot,target,targetRow:'building',targetSlot:i,label:'Мицентриус: '+map.get(z.id).name});}if(g.faith>=2)for(const v of units(g))if(['Р-016','Р-017','Р-018','Р-035'].includes(v.u.id)&&!v.u.micBlessed)a.push({kind:'micBless',row,slot,targetRow:v.row,targetSlot:v.slot,label:'Мицентриус: благословить '+map.get(v.u.id).name});}if(u.id==='Р-061'&&!g.isildurUsed){a.push({kind:'isildur',row,slot,mode:'ruler',label:'Исильдур: исцелить правителя'});for(const v of units(g))a.push({kind:'isildur',row,slot,targetRow:v.row,targetSlot:v.slot,label:'Исильдур: '+map.get(v.u.id).name});}if(u.id==='М-037'&&g.mana>=2)for(const v of units(g))a.push({kind:'tideHeal',row,slot,targetRow:v.row,targetSlot:v.slot,label:'Власть над приливами: '+map.get(v.u.id).name});for(const [id,n,cost] of [['М-026',10,2],['М-034',11,1],['М-036',12,2]])if((u.id===id||(u.equipment||[]).includes(id))&&g.mana>=cost&&(n===12?g.front:[...g.front,...g.back]).some(v=>!v))a.push({kind:'summonAbility',row,slot,mode:id,label:map.get(id).name+' — призыв'});const basePreach=rank(ability(u,map),'Проповедь');const preach=basePreach+Number(basePreach>0&&g.morgulFace==='ruler')+(u.blessings||[]).reduce((n,b)=>n+(b.preach||0),0);if(preach)for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target))for(const v of units(x.game))if(!v.u.token&&!v.u.borrowed&&!(v.u.blessings||[]).some(b=>b.loyalty)&&v.u.id.startsWith('Ю-')&&Number(map.get(v.u.id).stats.split('/')[0])<=preach&&!/Верность|Невосприимчивость/.test(map.get(v.u.id).ability))for(let dest=0;dest<4;dest++)if(!g[v.row][dest]){const choice={kind:'preach',row,slot,target,targetRow:v.row,targetSlot:v.slot,mode:String(dest),label:map.get(u.id).name+' → '+map.get(v.u.id).name+' (ячейка '+(dest+1)+')'};a.push(choice);if(u.id==='Р-040'&&!g.permanentPreachUsed)a.push({...choice,kind:'permanentPreach',label:'Власть над разумом: '+choice.label});}const n=rank(ability(u,map),'Милосердие');
if(n&&u.id!=='Р-061'&&aliteli.has(u.id)&&g.punishingUntil>=r.round)
 for(const [target,enemy] of r.players.entries())if(enemy!==p&&enemy.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target))
  for(const v of units(enemy.game))if(!v.u.seals)a.push({kind:'punishMercy',row,slot,target,targetRow:v.row,targetSlot:v.slot,label:'Карающее Милосердие · '+map.get(v.u.id).name});
if(n)for(const v of units(g))if(v.u!==u||/Очищение/.test(map.get(u.id).ability))addMercy(a,row,slot,v,map);const d=Math.max(u.grantedDestruction||0,rank(ability(u,map),'Разрушение'));if(d&&g.faith>=1&&!u.destructionUsed)for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target))for(const v of units(x.game))a.push({kind:'unitDestruction',row,slot,target,targetRow:v.row,targetSlot:v.slot,label:map.get(u.id).name+' → Разрушение: '+map.get(v.u.id).name});}return a}
function addMercy(a,row,slot,v,map){a.push({kind:'mercy',row,slot,targetRow:v.row,targetSlot:v.slot,label:'Милосердие: '+map.get(v.u.id).name})}
export function extra(r,p,b,map){const g=p.game,c=map.get(g.hand[b.index]);const choices=b.index===undefined?rulerChoices(r,p,map):extraChoices(r,p,c,map);if(!choices.some(x=>['kind','row','slot','mode','target','targetRow','targetSlot'].every(k=>x[k]===b[k])))throw Error('Недопустимое действие');if(b.kind==='grimoireReturn'){
 const index=Number(b.mode);
 const [id]=g.discard.splice(index,1);
 g.grimoireUsed=true;g.mana-=3;
 g.grimoireRecovered??=[];
 if(g.hand.length<10){g.hand.push(id);g.grimoireRecovered.push(id);}
 else (g.grimoireSpent??=[]).push(id);
 return;
}
if(b.kind==='dragonSpell'){
 const strength={'М-007':3,'М-009':4,'М-029':4};
 spendMagic(g,spellCost(g,c),true);g.spellPlayed=true;g.played++;
 g.hand.splice(b.index,1);discardPlayed(g,c);
 strikeDragon(r,p,strength[c.id]+spellPower(g,map));
 return;
}if(b.kind==='elderSearch'){
 delete g[b.row][b.slot].elderSearch;
 giveFromDeck(g,b.mode);
 return;
}if(b.kind==='cryptBuild'){
 const [,hp,def]=c.stats.split('/').map(Number);
 g.hand.splice(b.index,1);g.played++;g.influence-=Number(c.stats.split('/')[0]);
 g.buildings[b.slot]={id:c.id,hp,def,expires:r.round+2};
 if(b.mode)giveFromDeck(g,b.mode);
 return;
}if(b.kind==='jointEvent'){
 r.spellOffer={key:randomUUID(),caster:p,target:b.target,index:b.index,id:c.id,event:{...b},
  unit:g[b.row]?.[b.slot]};
 return;
}if(b.kind==='magicOffer'){
 r.spellOffer={key:randomUUID(),caster:p,target:b.target,index:b.index,id:c.id,row:b.row,slot:b.slot,
  unit:r.players[b.target].game[b.row][b.slot]};
 return;
}if(b.kind==='merkulCopy'){
 const unit=g[b.row][b.slot];
 delete unit.merkulPending;
 unit.copiedAbility=b.mode;
 return;
}
if(b.kind==='morgulSwitch'){
 g.morgulFace=b.mode;g.morgulSwitched=true;return;
}
if(b.kind==='morgulUse'){applyMorgul(r,p,b,map);return;}
if(b.kind==='punishMercy'){
 const source=g[b.row][b.slot];
 direct(r.players[b.target].game,b.targetRow,b.targetSlot,rank(map.get(source.id).ability,'Милосердие'),map);
 source.used=true;source.acted=true;
 return;
}if(['ruzdon','tides','brokilon','auregon'].includes(b.kind)){
 g.rulerUsed=true;
 if(b.kind==='ruzdon'){
  for(const id of b.mode.split(',')){
   g.deck.splice(g.deck.indexOf(id),1);
   (g.hand.length<10?g.hand:g.discard).push(id);
   (g.ruzdonDiscount??={})[id]=r.round+1;
  }
  shuffle(g.deck);
 }
 if(b.kind==='tides'){gain(g,'mana',3);g.dualTide=r.round+2;}
 if(b.kind==='brokilon'){
  for(let i=0;i<2;i++){
   const slot=g.front.findIndex(u=>!u);
   if(slot<0)break;
   const id='Ю-042';
   const [,atk,hp,def]=map.get(id).stats.split('/').map(Number);
   g.front[slot]={id,atk,baseAtk:atk,hp,maxHp:hp,def,summonedRound:r.round,used:true,acted:false};
  }
  for(const {u} of units(g))if(isBrokilonUnit(u.id)){u.hp+=2;u.maxHp+=2;}
 }
 if(b.kind==='auregon'){
  const enemy=r.players[b.target].game;
  for(const {u} of units(enemy)){
   const ward=Math.max(rank(fullAbility(u,map),'Оберег'),...(u.blessings||[]).map(mark=>mark.ward||0));
   hurt(u,Math.max(0,4-ward));
  }
  sweep(enemy,map);
 }
 return;
}if(b.kind==='reynard'){
 g.rulerUsed=true;
 for(let i=0;i<2;i++){
  const slot=g.front.findIndex(u=>!u);
  if(slot<0)break;
  const id='Ю-026';
  const [,atk,hp,def]=map.get(id).stats.split('/').map(Number);
  g.front[slot]={id,atk,baseAtk:atk,hp,maxHp:hp,def,summonedRound:r.round,used:true,acted:false};
 }
 return;
}if(b.kind==='rulen'){
 g.rulerUsed=true;g.rebelRally=true;
 for(const {u} of units(g))if(u.id==='Ю-027'){
  (u.blessings??=[]).push({atk:3,ownEnd:r.round});
  if(u.summonedRound===r.round&&!u.acted)u.used=false;
 }
 return;
}if(b.kind==='resurrect'){
 const source=r.players[b.target].game;
 source.discard.splice(source.discard.indexOf(b.mode),1);
 const [,atk,maxHp,def]=map.get(b.mode).stats.split('/').map(Number);
 g[b.targetRow][b.targetSlot]={id:b.mode,atk,baseAtk:atk,hp:Math.ceil(maxHp/2),maxHp,def,
  resurrected:true,used:true,acted:false,summonedRound:r.round};
 g[b.row][b.slot].resurrectionRound=r.round;
 g.mana-=3;
 return;
}if(b.kind==='wish'){
 const djinn=g[b.row][b.slot];
 (djinn.wishes??=[]).push(b.mode);djinn.wishRound=r.round;
 if(b.mode==='resources')for(const key of ['gold','faith','mana','influence'])gain(g,key,3);
 if(b.mode==='heal'){g.hp=30;for(const {u} of units(g))u.hp=u.maxHp;}
 if(b.mode==='bless')for(const {u} of units(g))if(u!==djinn){u.atk+=2;u.def++;}
 if(djinn.wishes.length===3){
  g[b.row][b.slot]=null;g.discard.push(djinn.id);g.azrahalDeparted=true;
 }
 return;
}if(['dispelAllies','dispelEnemies','dispelCurse'].includes(b.kind)){
 spendMagic(g,spellCost(g,c),true);g.spellPlayed=true;g.played++;
 g.hand.splice(b.index,1);discardPlayed(g,c);
 if(b.kind==='dispelAllies')for(const {u} of units(g))delete u.magicPrison;
 if(b.kind==='dispelEnemies')for(const {u} of units(r.players[b.target].game))
  u.blessings=(u.blessings||[]).filter(mark=>!mark.id?.startsWith('М-')||mark.expires===undefined&&!mark.ownStart);
 if(b.kind==='dispelCurse'){
  const u=g[b.row][b.slot];
  const [,atk,def]=gear[b.mode];
  u.equipment.splice(u.equipment.indexOf(b.mode),1);g.discard.push(b.mode);
  u.atk-=atk;u.def-=def;
  if(b.mode==='М-059'){u.maxHp-=4;u.hp=Math.max(1,u.hp-4);}
 }
 return;
}if(b.kind==='magicSilence'||b.kind==='magicPrison'){
 const enemy=r.players[b.target].game;
 spendMagic(g,spellCost(g,c),true);
 g.hand.splice(b.index,1);
 discardPlayed(g,c);
 g.played++;g.spellPlayed=true;
 if(b.kind==='magicSilence')enemy.magicSilence=true;
 else enemy[b.row][b.slot].magicPrison=true;
 return;
}if(b.kind==='greaterCreation'){
 if(!summon(g,map,13,r.round))throw Error('Нет места');
 g.hand.splice(b.index,1);
 discardPlayed(g,c);
 spendMagic(g,spellCost(g,c),true);
 g.spellPlayed=true;g.played++;
 return;
}if(b.kind==='emhyr'){
 g.rulerUsed=true;
 for(const {u} of units(g))if(nilfgaard.has(u.id))(u.blessings??=[]).push({atk:3,pierce:2,ownEnd:r.round+1});
 return;
}if(b.kind==='descent'){
 if(c){
  g.faith-=Number(c.stats);
  g.hand.splice(b.index,1);
  g.played++;
  g.descent={id:c.id,used:[],expires:r.round+4,pending:true};
 }
 applyDescent(r,p,b,map);
 return;
}if(b.kind==='lastMercy'){
 g.faith-=Number(c.stats);
 g.hand.splice(b.index,1);
 g.lastMercy={used:false};
 g.played++;
 return;
}const u=b.kind==='magic'&&r.spellConsent?.id===c.id&&r.spellConsent?.target===b.target?r.players[b.target].game[b.row][b.slot]:g[b.row]?.[b.slot];if(b.kind==='micDamage'||b.kind==='micBless'){if(b.kind==='micBless'){const v=g[b.targetRow][b.targetSlot];g.faith-=2;v.atk+=2;v.hp+=2;v.maxHp+=2;v.micBlessed=true;}else{const e=r.players[b.target].game;if(b.targetRow==='building'){const z=e.buildings[b.targetSlot];z.hp-=5;if(z.hp<=0){e.discard.push(z.id);e.buildings[b.targetSlot]=null;}}else direct(e,b.targetRow,b.targetSlot,5,map);}u.used=true;u.acted=true;return;}if(b.kind==='reform'){const [dr,ds]=b.mode.split(':');g[dr][+ds]=g[b.targetRow][b.targetSlot];g[b.targetRow][b.targetSlot]=null;u.reformed=true;return;}if(b.kind==='isildur'){if(b.mode==='ruler')g.hp=30;else {const v=g[b.targetRow][b.targetSlot];v.hp=v.maxHp;}g.isildurUsed=true;u.used=true;u.acted=true;return;}if(b.kind==='highFaith'){g.faith-=cardCost(g,c,r.round);g.morgulFaithPlayed=true;g.hand.splice(b.index,1);discardPlayed(g,c);g.played++;if(p.ruler==='П-001')g.votes=Math.min(6,g.votes+1);const selected=()=>b.mode.split(',').map(x=>{const [row,slot]=x.split(':');return {row,slot:+slot,u:g[row][+slot]}});const buff=(v,fields)=>(v.blessings??=[]).push({...fields,expires:r.round+2});
if(c.id==='Р-050'){for(const x of b.mode.split(',').filter(Boolean)){const [target,row,slot]=x.split(':');r.players[+target].game[row][+slot].judgeBy=r.players.indexOf(p);}for(const {u:v} of morgul(g))if(corps(v.id)===2)buff(v,{verdict:3});}
if(c.id==='Р-049')for(const {u:v} of morgul(g))buff(v,{atk:2,...(corps(v.id)===1?{onslaught:2}:{})});
if(c.id==='Р-052'){const v=morgul(g);for(const {u:w} of v){buff(w,{atk:1,def:1});heal(w,3)}gain(g,'faith',Math.min(4,new Set(v.map(x=>corps(x.u.id))).size));}
if(c.id==='Р-058'){for(const {u:v} of morgul(g))buff(v,{def:2,loyalty:true,...(corps(v.id)===5?{ward:2}:{})});g.hp=Math.min(30,g.hp+5);}
if(c.id==='Р-059'){const e=r.players[b.target].game;for(const v of units(e))direct(e,v.row,v.slot,3,map);for(const {u:v} of morgul(g))if(corps(v.id)===6)buff(v,{revenge:3});}
if(c.id==='Р-057'){const e=r.players[b.target].game;g[b.row][b.slot]=e[b.targetRow][b.targetSlot];e[b.targetRow][b.targetSlot]=null;for(const {u:v} of morgul(g))if(corps(v.id)===4)buff(v,{preach:1});}
if(c.id==='Р-060'){g.hp=30;clear(g);for(const {u:v} of units(g)){v.hp=v.maxHp;clear(v);}}
if(['Р-049','Р-050','Р-057','Р-058','Р-059'].includes(c.id))(g.scriptures??=[]).push(c.id);
if(c.id==='Р-053')for(const x of selected())x.u.hp=x.u.maxHp;if(c.id==='Р-056'){u.atk+=3;u.hp+=3;u.maxHp+=3;u.grantedDestruction=3;}if(c.id==='Р-055'){for(const x of selected())g[x.row][x.slot]=null;summon(g,map,9,r.round,b.row,b.slot);}if(c.id==='Р-051'){for(let i=0;i<2;i++){if(g.deck.length)(g.hand.length<10?g.hand:g.discard).push(g.deck.pop());else g.hp-=2;}gain(g,'mana',2);const top=g.deck.splice(Math.max(0,g.deck.length-5)).reverse();g.deck.push(...b.mode.split(',').filter(Boolean).map(i=>top[+i]).reverse());(g.scriptures??=[]).push(c.id);}return;}if(b.kind==='tideHeal'){g.mana-=2;heal(g[b.targetRow][b.targetSlot],4);u.used=true;u.acted=true;return}if(b.kind==='summonAbility'){const [n,cost]=({'М-026':[10,2],'М-034':[11,1],'М-036':[12,2]})[b.mode];if(!summon(g,map,n,r.round))throw Error('Нет места');g.mana-=cost;u.used=true;u.acted=true;return}if(['preach','permanentPreach'].includes(b.kind)){const enemy=r.players[b.target].game,v=enemy[b.targetRow][b.targetSlot];enemy[b.targetRow][b.targetSlot]=null;g[b.targetRow][+b.mode]=v;if(b.kind==='preach')v.borrowed={owner:b.target};else g.permanentPreachUsed=true;u.used=true;u.acted=true;return}if(b.kind==='mercy'){const v=g[b.targetRow][b.targetSlot];if(/Очищение/.test(map.get(u.id).ability))clear(v);heal(v,rank(map.get(u.id).ability,'Милосердие')+(p.ruler==='П-009'&&g.hp>=5?1:0)+relicBonus(g,'Р-029'));u.used=true;u.acted=true;return}if(b.kind==='unitDestruction'){g.faith--;u.destructionUsed=true;direct(r.players[b.target].game,b.targetRow,b.targetSlot,Math.max(u.grantedDestruction||0,rank(map.get(u.id).ability,'Разрушение'))+relicBonus(g,'Р-036'),map);return}if(b.kind==='buy'){const cost=g.territories+1-Number(p.ruler==='П-004');g.gold-=cost;g.influence-=cost;g.territories++;g.bought=true;return}if(b.kind==='council'){g.votes-=6;g.rulerUsed=true;if(b.mode==='hp')g.hp=Math.min(30,g.hp+10);if(b.mode==='units')for(const {u} of units(g))heal(u,5);if(b.mode==='resources')for(const k of ['gold','faith','influence'])gain(g,k,4);return}if(b.kind==='wrath'){g.rulerUsed=true;for(const x of r.players){for(const {u} of units(x.game))u.hp-=5;for(const z of x.game.buildings.filter(Boolean))z.hp-=5;}for(const x of r.players){sweep(x.game,map);cleanBuildings(x.game);}return}const cost=c.spell_school?spellCost(g,c):cardCost(g,c,r.round);g.hand.splice(b.index,1);
if(['storm','magic','magicBuilding','move','foresight','crystal','shard','illusion','refined'].includes(b.kind)){spendMagic(g,cost,Boolean(c.spell_school));discardPlayed(g,c);if(c.spell_school)g.spellPlayed=true;if(b.kind==='storm'){const enemy=r.players[b.target].game;for(let i=0;i<4;i++)if(enemy[b.row][i])direct(enemy,b.row,i,4+spellPower(g,map),map);}else if(b.kind==='illusion')summon(g,map,11,r.round);else if(b.kind==='refined')gain(g,'mana',5);else if(b.kind==='crystal')gain(g,'mana',2);else if(b.kind==='shard'){const d=1+Math.floor(Math.random()*6);if(d===1)g.mana=Math.max(0,g.mana-1);else gain(g,'mana',d<=3?2:d<=5?4:5);r.log.push('D6: '+d);}else if(b.kind==='move'){g[b.targetRow][b.targetSlot]=u;g[b.row][b.slot]=null;}else if(b.kind==='foresight'){const top=g.deck.splice(-Math.min(3,g.deck.length)).reverse();g.deck.push(...b.mode.split(',').filter(Boolean).map(i=>top[+i]).reverse());}else if(b.kind==='magicBuilding'){const enemy=r.players[b.target].game;enemy.buildings[b.slot].hp-=4+spellPower(g,map);cleanBuildings(enemy);}else if(c.id==='М-010'){(u.blessings??=[]).push({id:c.id,def:2,ownStart:true});}else if(c.id==='М-011')heal(u,3);else if(c.id==='М-029'){const enemy=r.players[b.target].game;for(const i of [b.slot-1,b.slot+1])if(enemy[b.row][i])direct(enemy,b.row,i,2+spellPower(g,map),map);direct(enemy,b.row,b.slot,4+spellPower(g,map),map);}else if(c.id==='М-030'){const v=r.players[b.target].game[b.row][b.slot];if(!/Неудержимость/.test(map.get(v.id).ability))v.frozen=true;v.immobilized=true;}else if(c.id==='М-031'){if(b.target===undefined){delete u.burn;delete u.frozen;delete u.immobilized;}else{const v=r.players[b.target].game[b.row][b.slot];v.blessings=(v.blessings||[]).filter(z=>!z.id.startsWith('М-'));}}else if(c.id==='М-008')r.players[b.target].game[b.row][b.slot].frozen=true;else direct(r.players[b.target].game,b.row,b.slot,(c.id==='М-007'?3:4)+spellPower(g,map),map);magicLink(g,map);if(b.kind!=='crystal')g.played++;r.log.push(p.name+': '+c.name);return;}if(b.kind==='gear'){spendMagic(g,equipmentCost(g,c,r.round));g.equipmentPlayed=true;const [,atk,def]=gear[c.id];u.atk+=atk;u.def+=def;if(c.id==='М-059'){u.hp+=4;u.maxHp+=4;}(u.equipment??=[]).push(c.id);
if(c.id==='М-064'){
 for(const id of b.mode.split(',').filter(Boolean)){
  g.deck.splice(g.deck.indexOf(id),1);(g.hand.length<10?g.hand:g.discard).push(id);
 }
 shuffle(g.deck);
}}else if(b.kind==='build'){g.influence-=cost;const [,hp,def]=c.stats.split('/').map(Number);g.buildings[b.slot]={id:c.id,hp,def,expires:r.round+2}}else{g.faith-=cost;if(c.id.startsWith('Р-')&&b.kind!=='offering')g.morgulFaithPlayed=true;g.discard.push(c.id);if(b.kind==='relic'){g.discard.pop();(g.relics??=[]).push({id:c.id,expires:r.round+(c.id==='Р-029'?3:2)});}else if(b.kind==='offering')gain(g,'faith',2);else if(b.kind==='blessing'){(u.blessings??=[]).push({...blessings[c.id],id:c.id,expires:r.round+2});if(c.id==='Р-015'&&u.summonedRound===r.round&&!u.acted)u.used=false;}else if(b.kind==='destruction'){direct(r.players[b.target].game,b.row,b.slot,c.id==='Р-006'?2:3,map);}else{heal(u,prayers[c.id]+relicBonus(g,'Р-029'));if(c.id==='Р-010')clear(u)}if(p.ruler==='П-001')g.votes=Math.min(6,g.votes+1)}if(b.kind==='gear')magicLink(g,map);if(b.kind!=='offering')g.played++;r.log.push(p.name+': '+c.name)}
function cleanBuildings(g){g.buildings.forEach((z,i)=>{if(z&&z.hp<=0){g.discard.push(z.id);g.buildings[i]=null}})}
export function extraStart(r,p,map){const g=p.game;for(const x of r.players)for(const {u} of units(x.game))if(u.judgeBy===r.players.indexOf(p))delete u.judgeBy;g.relicUsed={};g.equipmentPlayed=false;g.grimoireUsed=false;for(const {u} of units(g)){delete u.merkulPending;delete u.elderSearch;}
if(g.phylactery){
 const {unit,row,slot}=g.phylactery;
 const dest=g[row][slot]?g[row].findIndex(v=>!v):slot;
 if(dest>=0){unit.hp=5;unit.used=false;unit.acted=false;g[row][dest]=unit;delete g.phylactery;}
}
for(const x of r.players)for(const {u} of units(x.game)){
 if(u.descentJudgeBy===r.players.indexOf(p))delete u.descentJudgeBy;
}
delete g.descentFace;
if(g.descent)g.descent.pending=g.descent.used.length<3;for(const {u,row,slot} of units(g))if(u.id==='Р-061'&&u.judgeBy===undefined)for(const i of [slot-1,slot+1])if(g[row][i])g[row][i].hp=g[row][i].maxHp;for(const {u,row,slot} of units(g))if(u.borrowed){const owner=r.players[u.borrowed.owner].game;delete u.borrowed;g[row][slot]=null;const dest=owner[row].findIndex(v=>!v);if(dest>=0)owner[row][dest]=u;else owner.discard.push(u.id,...(u.equipment||[]));}if(g.side==='royal')gain(g,'gold',1);if(p.ruler==='П-001')gain(g,'faith',1);if(p.ruler==='П-009'){if(g.hp>=5){
 const amount=g.lastMercy?2:1;
 g.hp=Math.min(30,g.hp+amount);
 for(const {u} of units(g))heal(u,amount);
}else{
 const affected=r.players.filter((x,i)=>!g.lastMercy||(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),i)));
 for(const x of affected)for(const {u} of units(x.game)){
  const ward=Math.max(rank(fullAbility(u,map),'Оберег'),...(u.blessings||[]).map(b=>b.ward||0));
  hurt(u,Math.max(0,3-ward));
 }
 for(const x of affected)sweep(x.game,map);
}}for(const z of g.buildings.filter(Boolean)){
 if(p.ruler==='П-006'&&['С-019','С-056'].includes(z.id))z.hp=Math.min(Number(map.get(z.id).stats.split('/')[1]),z.hp+2);
 const [k,n]=buildings[z.id];if(k)gain(g,k,n);
 if(z.id==='С-059'){
  const roll=randomInt(1,7);
  r.log.push('Аномалия Махакама · D6: '+roll);
  if(roll===1){for(const {u} of units(g))if(!u.seals)u.hp-=2;sweep(g,map);}
  if(roll===2)g.mana=Math.max(0,g.mana-3);
  if(roll===3)summon(g,map,15,r.round);
  if(roll===4)gain(g,'gold',3);
  if(roll===5)gain(g,'mana',4);
  if(roll===6){
   const index=g.deck.findLastIndex(id=>gear[id]||['М-016','М-033'].includes(id));
   if(index>=0){const [id]=g.deck.splice(index,1);(g.hand.length<10?g.hand:g.discard).push(id);shuffle(g.deck);}
  }
 }if(z.id==='С-032'&&g.deck.length){const id=g.deck.pop();(g.hand.length<10?g.hand:g.discard).push(id);}if(z.id==='С-056')for(const {u} of units(g))if(['Ю-012','Ю-013','Ю-032','Ю-042'].includes(u.id)){
 heal(u,2);u.hp++;u.maxHp++;
}if(z.id==='С-019')for(const {u} of units(g))if(['Ю-012','Ю-013','Ю-032','Ю-042'].includes(u.id))heal(u,1);if(z.id==='С-014')g.hp=Math.min(30,g.hp+1);if(z.id==='С-046'){g.hp=Math.min(30,g.hp+2);for(const {u} of units(g))heal(u,1)}}}
export function extraEnd(g,map,round){
 for(const {u} of units(g)){
  const curses=(u.equipment||[]).filter(id=>id==='М-059'||id==='М-062').length;
  u.hp-=curses*(/Избранная Кровь/.test(map.get(u.id).ability)?1:2)+
   ((u.equipment||[]).includes('М-055')?2:0);
 }
 sweep(g,map);delete g.rebelRally;delete g.betrayed;delete g.magicSilence;for(const {u} of units(g))delete u.magicPrison;for(const {u} of units(g))u.blessings=(u.blessings||[]).filter(b=>b.ownEnd===undefined||round<b.ownEnd);for(const {u} of units(g)){delete u.immobilized;if((u.equipment||[]).includes('М-035'))u.hp--;}sweep(g,map);for(const {u} of units(g))u.blessings=(u.blessings||[]).filter(b=>!b.haste)}
const copyableKeywords=['Алчность','Бездействие','Братство','Возвращение','Возмездие','Воодушевление','Гордыня',
 'Горение','Единство','Командование','Контратака','Магический источник','Милосердие','Натиск','Оберег','Отлив',
 'Пожирание','Приговор','Прилив','Пробитие','Проповедь','Разрастание','Разрушение','Регенерация','Стая',
 'Строй','Усиление чар','Фехтование','Шипы','Экспансия','Яд','Ярость'];
function morgulChoices(r,p,map){
 const g=p.game;
 const choices=[];
 for(const [face,[name,key,count]] of Object.entries(morgulFaces)){
  if(!g.morgulSwitched&&g.morgulFace!==face&&(g.morgulProgress?.[key]||0)>=count)
   choices.push({kind:'morgulSwitch',mode:face,label:'Моргул · принять лик '+name});
 }
 const face=g.morgulFace;
 if(!face||g.morgulCharges?.includes(face))return choices;
 const add=(label,fields={})=>choices.push({kind:'morgulUse',mode:face,label:'Моргул · '+label,...fields});
 if(['sage','conqueror','unyielding','punisher'].includes(face))add(morgulFaces[face][0]);
 for(const [target,enemy] of r.players.entries()){
  if(enemy===p||enemy.game.hp<=0||protectedPair(r,r.players.indexOf(p),target))continue;
  for(const {u,row,slot} of units(enemy.game)){
   if(u.seals>0)continue;
   const card=map.get(u.id);
   if(face==='judge'&&!u.morgulJudged&&u.judgeBy===undefined)add('Судить '+card.name,{target,targetRow:row,targetSlot:slot});
   if(face!=='ruler'||u.token||u.borrowed||u.id==='Ю-064'||hasLoyalty(enemy.game,u,card)||
      /Невосприимчивость/.test(card.ability)||Number(card.stats.split('/')[0])>5)continue;
   for(const [dest,occupied] of g[row].entries())if(!occupied)
    add('Переманить '+card.name+' → '+(dest+1),{target,targetRow:row,targetSlot:slot,row,slot:dest});
  }
 }
 return choices;
}
function applyMorgul(r,p,b,map){
 const g=p.game;
 (g.morgulCharges??=[]).push(b.mode);
 switch(b.mode){
 case 'sage':
  gain(g,'faith',4);
  for(let i=0;i<3&&g.deck.length;i++){const id=g.deck.pop();(g.hand.length<10?g.hand:g.discard).push(id);}
  break;
 case 'conqueror':
  for(const {u} of units(g))(u.blessings??=[]).push({atk:3,ownEnd:r.round});
  break;
 case 'unyielding':
  g.hp=Math.min(30,g.hp+8);
  for(const {u} of units(g))(u.blessings??=[]).push({def:2,expires:r.round+3});
  break;
 case 'judge':
  r.players[b.target].game[b.targetRow][b.targetSlot].morgulJudged=true;
  break;
 case 'ruler':{
  const source=r.players[b.target].game[b.targetRow];
  g[b.row][b.slot]=source[b.targetSlot];source[b.targetSlot]=null;
  break;
 }
 case 'punisher':{
  const enemies=r.players.filter((x,i)=>x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),i));
  for(const x of enemies)for(const {u} of units(x.game))if(!u.seals)u.hp-=3;
  for(const x of enemies)sweep(x.game,map);
  break;
 }
 }
}
function descentChoices(r,p,map){
 const used=p.game.descent?.used||[];
 const targets=r.players.flatMap((x,i)=>x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),i)?[{x,i}]:[]);
 const options=[];
 const add=(mode,label,fields={})=>{if(!used.includes(mode))options.push({kind:'descent',mode,label,...fields});};
 add('conqueror','Завоеватель · +3 АТК армии');
 add('sage','Мудрец · 3 карты и 3 веры');
 add('unyielding','Несокрушимый · +3 ЗЩТ и лечение правителя');
 add('punisher','Каратель · 4 прямого урона противникам');
 for(const {x,i} of targets){
  add('judge','Судья · '+x.name,{target:i});
  for(const {u,row,slot} of units(x.game)){
   const targetCard=map.get(u.id);
   if(!u.id.startsWith('Ю-')||Number(targetCard.stats.split('/')[0])>5||
      u.borrowed||u.hp<=0||u.id==='Ю-064'||(u.equipment||[]).includes('М-052')||hasLoyalty(x.game,u,targetCard)||/Невосприимчивость/.test(targetCard.ability)||
      (u.blessings||[]).some(b=>b.loyalty))continue;
   for(const [dest,v] of p.game[row].entries())if(!v)add('ruler','Властитель · '+targetCard.name+' → '+(dest+1),
    {target:i,targetRow:row,targetSlot:slot,row,slot:dest});
  }
 }
 return options;
}
function applyDescent(r,p,b,map){
 const g=p.game;
 g.descent.used.push(b.mode);
 g.descent.pending=false;
 switch(b.mode){
 case 'conqueror': case 'unyielding':
  g.descentFace=b.mode;
  if(b.mode==='unyielding')g.hp=Math.min(30,g.hp+5);
  break;
 case 'sage':
  gain(g,'faith',3);
  for(let i=0;i<3&&g.deck.length;i++){
   const id=g.deck.pop();
   (g.hand.length<10?g.hand:g.discard).push(id);
  }
  break;
 case 'judge':
  for(const {u} of units(r.players[b.target].game))u.descentJudgeBy=r.players.indexOf(p);
  break;
 case 'ruler':{
  const enemy=r.players[b.target].game;
  g[b.row][b.slot]=enemy[b.targetRow][b.targetSlot];
  enemy[b.targetRow][b.targetSlot]=null;
  break;
 }
 case 'punisher':{
  const enemies=r.players.filter((x,i)=>x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),i));
  for(const x of enemies)for(const {u} of units(x.game)){
   const ward=Math.max(rank(fullAbility(u,map),'Оберег'),...(u.blessings||[]).map(b=>b.ward||0));
   hurt(u,Math.max(0,4-ward));
  }
  for(const x of enemies)sweep(x.game,map);
  break;
 }
 }
}
function equipmentCost(game,card,round){
 const discount=game.equipmentPlayed?0:(game.buildings?.some(z=>z?.id==='С-054')?2:0)+
  (game.buildings?.some(z=>z?.id==='С-059')?3:0)+
  (units(game).some(({u})=>u.id==='М-060'&&u.judgeBy===undefined)?2:0);
 return Math.max(1,cardCost(game,card,round)-discount);
}
function cardCost(game, card, round){
 const base=Number(card.stats.split('/')[0]);
 const maharit=round<=(game.maharitDiscount?.[card.id]??0)?2:0;
 const discount=card.id.startsWith('М-')?firstMagicDiscount(game):card.id.startsWith('Р-')&&game.morgulFace==='sage'&&!game.morgulFaithPlayed?1:0;
 return maharit||discount?Math.max(1,base-maharit-discount):base;
}
function direct(g,row,slot,n,map){const u=g[row][slot];const ward=Math.max(rank(fullAbility(u,map),"Оберег"),...(u.blessings||[]).map(b=>b.ward||0));hurt(u,Math.max(0,n-ward));sweep(g,map)}
export function expire(r){for(const p of r.players){const g=p.game;delete g.rebelLoss;delete g.staffExhausted;
if(g.punishingUntil<r.round){
 for(const {u} of units(g))if(aliteli.has(u.id))heal(u,3);
 delete g.punishingUntil;
}
for(const {u} of units(g)){
 const expired=(u.blessings||[]).filter(mark=>mark.bonusHp&&mark.expires<=r.round);
 for(const mark of expired){u.maxHp-=mark.bonusHp;u.hp=Math.max(1,u.hp-mark.bonusHp);}
}
if(g.descent&&r.round>=g.descent.expires){
 g.discard.push(g.descent.id);
 delete g.descent;
}g.relics=(g.relics||[]).filter(z=>{if(r.round<z.expires)return true;g.discard.push(z.id);return false});}for(const p of r.players)for(const {u} of units(p.game))u.blessings=(u.blessings||[]).filter(b=>b.ownStart||b.ownEnd!==undefined||r.round<b.expires);for(const p of r.players)p.game.buildings.forEach((z,i)=>{if(z&&r.round>z.expires){p.game.discard.push(z.id);p.game.buildings[i]=null}})}

function permutations(a){return a.length?a.flatMap((x,i)=>permutations(a.filter((_,j)=>i!==j)).map(v=>[x,...v])):[[]]}
function giveFromDeck(game,id){
 game.deck.splice(game.deck.indexOf(id),1);
 (game.hand.length<10?game.hand:game.discard).push(id);
 shuffle(game.deck);
}
const transferableResources=['gold','faith','mana','influence'];
const transferNames=['золото','вера','мана','влияние'];
function resourceTransfers(g,to,cost){
 const choices=[];
 for(let gold=0;gold<=3;gold++)for(let faith=0;faith<=3-gold;faith++)
 for(let mana=0;mana<=3-gold-faith;mana++)for(let influence=0;influence<=3-gold-faith-mana;influence++){
  const amounts=[gold,faith,mana,influence];
  if(amounts.every((amount,i)=>g[transferableResources[i]]-(i===3?cost:0)>=amount&&to[transferableResources[i]]+amount<=10))
   choices.push(amounts);
 }
 return choices;
}
function describeTransfer(amounts){
 return amounts.flatMap((amount,i)=>amount?[transferNames[i]+' '+amount]:[]).join(', ')||'без передачи ресурсов';
}
function activePact(r,p,target){
 const from=r.players.indexOf(p);
 return (r.pacts||[]).find(pact=>pact.expires>r.round&&
  (pact.a===from&&pact.b===target||pact.a===target&&pact.b===from));
}
function resolveJointEvent(r,recipient,offer,map){
 const {caster,target,index,id,event,unit}=offer;
 const g=caster.game;
 const other=recipient.game;
 const card=map.get(id);
 if(r.players[r.turn]!==caster||g.hand[index]!==id||
    !extraChoices(r,caster,card,map).some(choice=>choice.kind==='jointEvent'&&
     ['target','row','slot','targetRow','targetSlot','mode'].every(k=>choice[k]===event[k]))||
    unit&&g[event.row][event.slot]!==unit)throw Error('Условия события изменились');
 g.influence-=Number(card.stats);
 g.hand.splice(index,1);g.discard.push(id);g.played++;
 if(id==='С-052'){
  const pact=activePact(r,caster,target);
  for(const army of [g,other]){
   gain(army,'gold',3);
   for(const {u} of units(army))(u.blessings??=[]).push({id,atk:2,def:1,expires:r.round+3,pact});
  }
 }else{
  g[event.row][event.slot]=null;
  other[event.targetRow][event.targetSlot]=unit;
  (unit.blessings??=[]).push({id,def:2,expires:r.round+3});
  const amounts=event.mode.split(',').map(Number);
  for(const [i,key] of transferableResources.entries()){
   g[key]-=amounts[i];other[key]+=amounts[i];
  }
  gain(g,'influence',3);
 }
 r.log.push(caster.name+' · '+card.name);
}
function magicPartners(r,p,target){
 const from=r.players.indexOf(p);
 return (r.pacts||[]).some(pact=>pact.type==='magic'&&pact.expires>r.round&&
  (pact.a===from&&pact.b===target||pact.a===target&&pact.b===from));
}
export function spellConsentOptions(r,p,map){
 const offer=r.spellOffer;
 if(r.phase!=='battle'||!offer||r.players[offer.target]!==p||p.game.hp<=0)return [];
 const description=map.get(offer.id).name+
  (offer.unit?' · '+map.get(offer.unit.id).name:'')+
  (offer.event?.mode?' · '+describeTransfer(offer.event.mode.split(',').map(Number)):'');
 return [
  {kind:'spellAccept',id:offer.key,label:'Разрешить: '+description},
  {kind:'spellDecline',id:offer.key,label:'Отклонить: '+description}
 ];
}
export function respondToSpell(r,p,b,map){
 const choice=spellConsentOptions(r,p,map).find(option=>option.kind===b.kind&&option.id===b.id);
 if(!choice)throw Error('Запрос заклинания недоступен');
 const offer=r.spellOffer;
 delete r.spellOffer;
 if(choice.kind==='spellDecline')return;
 const {caster,target,index,id,row,slot,unit}=offer;
 if(offer.event){
  resolveJointEvent(r,p,offer,map);
  return;
 }
 if(r.players[r.turn]!==caster||caster.game.hand[index]!==id||p.game[row][slot]!==unit||!magicPartners(r,caster,target))
  throw Error('Цель, карта или соглашение изменились');
 r.spellConsent=offer;
 try{extra(r,caster,{kind:'magic',index,target,row,slot},map);}
 finally{delete r.spellConsent;}
}
function fullAbility(u,map){if(u.judgeBy!==undefined)return '';return [ability(u,map),...(u.equipment||[]).map(id=>map.get(id).ability)].join(' ')}
function firstMagicDiscount(game){
 return !game.magicCardPlayed&&units(game).some(({u})=>u.id==='Ю-063'&&u.judgeBy===undefined)?2:0;
}
function discardPlayed(game,card){
 const returned=card.spell_school?game.grimoireRecovered?.indexOf(card.id):-1;
 if(returned>=0){
  game.grimoireRecovered.splice(returned,1);
  (game.grimoireSpent??=[]).push(card.id);
 }else game.discard.push(card.id);
}
function grimoirePicks(g,map){
 const choices=[[]];
 for(const id of new Set(g.deck.filter(id=>map.get(id)?.spell_school))){
  for(const chosen of choices.slice()){
   if(chosen.length>=3||chosen.some(other=>map.get(other).spell_school===map.get(id).spell_school))continue;
   choices.push([...chosen,id]);
  }
 }
 return choices;
}
function spellCost(g,c){
 if(hasSphere(g)&&g.sphereCharges===5)return 0;
 const grimoire=units(g).some(({u})=>(u.equipment||[]).includes('М-064'))?2:0;
 return Math.max(1,Number(c.stats)-grimoire-firstMagicDiscount(g)-(!g.spellPlayed&&g.buildings?.some(b=>b?.id==='С-060')?2:0)-(g.spellPlayed?0:units(g).some(({u})=>(u.equipment||[]).includes('М-017')||u.id==='М-040')?1:0))}
function spellPower(g,map){return Math.max(0,...units(g).flatMap(({u})=>[u.id,...(u.equipment||[])].map(id=>rank(map.get(id).ability,'Усиление чар'))))}
export function magicLink(g,map){if(g.magicPlayed)return;g.magicPlayed=true;for(const {u} of units(g))heal(u,Math.max(...[u.id,...(u.equipment||[])].map(id=>rank(map.get(id).ability,'Магическая связь'))))}

function relicBonus(g,id){if(!(g.relics||[]).some(z=>z.id===id)||(g.relicUsed||{})[id])return 0;(g.relicUsed??={})[id]=true;return 1;}
