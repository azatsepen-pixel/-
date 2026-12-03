import {markUnitOwnership} from './card-state.mjs';
import {resolvePact,endPact} from './diplomacy.mjs';
import {backOnly} from './extra.mjs';
import {randomInt} from 'node:crypto';
import {protectedPair} from './identity.mjs';
import {sealed,takeFromDeck} from './legacy.mjs';
import {empireUnit} from './ruler-extras.mjs';
import {destroyObject,boostedHeal} from './objects.mjs';
import {sweep,stats,wardValue} from './abilities.mjs';
import {isMorgulServant} from './morgul.mjs';
import {removeHandCard} from './card-state.mjs';
import {summon} from './tokens.mjs';

const rows=['front','back'];
const keys=['gold','mana','faith','influence'];
const army=g=>rows.flatMap(row=>g[row].flatMap((u,slot)=>u&&!sealed(u)?[{u,row,slot}]:[]));
const gain=(g,key,n)=>g[key]=Math.max(0,Math.min(key==='mana'&&army(g).some(({u})=>u.equipment?.includes('М-063'))?20:10,g[key]+n));
const countFree=g=>rows.some(row=>g[row].some(u=>!u));
const wildlife=[14,15,16,17,18,19];
const areCreatures=id=>['Ю-014','Ю-015','Ю-016','Ю-033','Ю-034','Ю-043','Ю-044','Ю-045','Ю-056','Ю-059','Ю-060',
  ...wildlife.map(n=>'T-'+n)].includes(id);
const mark=(u,fields)=>(u.blessings??=[]).push(fields);
const players=(r,p)=>r.players.flatMap((x,target)=>x.game.hp>0&&
  !protectedPair(r,r.players.indexOf(p),target)?[{x,target}]:[]);
const objectDamage=(g,map,n)=>g.buildings.forEach((z,slot)=>{
  if(z&&map.get(z.id).type==='building')z.hp-=n;
});
const cleanObjects=(g,r)=>g.buildings.forEach((z,i)=>{if(z&&z.hp<=0)destroyObject(g,i,r);});
const conclave=c=>/^М-/.test(c.id)&&/Конклав/.test(c.ability)&&/^\d+\/\d+\/\d+\/\d+$/.test(c.stats);
const pactFor=(r,p)=> (r.pacts??[]).flatMap((z,i)=>z.expires>r.round&&[z.a,z.b].includes(r.players.indexOf(p))?[{z,i}]:[]);
function lists(ids){
  return [[],...ids.map(id=>[id]),...ids.flatMap((id,i)=>ids.slice(i+1).map(other=>[id,other]))];
}
export function greaterEventChoices(r,p,c,map){
  const g=p.game,options=(label='Разыграть')=>[{label}];
  if(!map)return [];
  switch(c.id){
    case 'С-037':return [{mode:'royal',label:'Королевская сторона'},{mode:'rebel',label:'Повстанцы'}];
    case 'С-039':return r.players.flatMap((recipient,target)=>recipient===p||recipient.game.hp<=0?[]:
      army(g).filter(({u})=>!u.token&&u.id.startsWith('Ю-')&&Number(map.get(u.id).stats.split('/')[0])<=5&&u.id!=='Ю-064')
        .flatMap(({u,row,slot})=>{
          const destRow=backOnly(map.get(u.id))?'back':'front';
          const slots=recipient.game[destRow].flatMap((u,i)=>u?[]:[i]);
          const gifts=[[]];
          for(let sum=1;sum<=3;sum++)for(const previous of gifts.filter(a=>a.length===sum-1))
            for(const key of keys)if((!previous.length||keys.indexOf(previous.at(-1))<=keys.indexOf(key))&&
              previous.filter(k=>k===key).length<g[key]-Number(key==='influence')*Number(c.stats))gifts.push([...previous,key]);
          return slots.flatMap(dest=>gifts.map(gift=>({row,target,mode:[slot,destRow,dest,...gift].join(':'),
            label:'Предложить '+map.get(u.id).name+' → '+recipient.name+' · '+destRow+' '+(dest+1)+(gift.length?' · '+gift.join(', '):'')})));
        }));
    case 'С-052':return pactFor(r,p).flatMap(({i,z})=>{
      const target=z.a===r.players.indexOf(p)?z.b:z.a;
      return r.players[target].game.hp>0?[{target,mode:i,label:'Предложить союз: '+r.players[target].name}]:[];
    });
    case 'С-041':return pactFor(r,p).map(({i})=>({mode:i,label:'Расторгнуть пакт '+(i+1)}));
    case 'С-049':return players(r,p).flatMap(({x,target})=>x===p?[]:x.game.buildings.flatMap((z,i)=>
      z&&z.hp<=8&&map.get(z.id).type==='building'?[{target,mode:i,label:'Уничтожить: '+map.get(z.id).name}]:[]));
    case 'С-050':case 'С-057':{
      const ids=[...new Set(g.deck.filter(id=>c.id==='С-050'?conclave(map.get(id)):['М-016','М-033','М-048'].includes(id)))];
      return lists(ids).map(ids=>({mode:ids.join(','),label:ids.length?'Найти: '+ids.map(id=>map.get(id).name).join(', '):'Без поиска'}));
    }
    case 'С-051':return countFree(g)?options():[];
    case 'С-064':return r.dragon?[]:options('Начать войну с драконом');
    case 'С-058':case 'С-061':case 'С-062':case 'С-063':return options();
    default:return [];
  }
}
const redania={royal:new Set(['Ю-006','Ю-026']),rebel:new Set(['Ю-027','Ю-039','Ю-054'])};
export function resolveGreaterEvent(r,p,b,c,map){
  const g=p.game,expires=r.round+3,sidePlayers=players(r,p);
  switch(c.id){
    case 'С-037':
      for(const {u} of army(g)){
        u.blessings=(u.blessings??[]).filter(b=>b.id!==c.id);
        if(redania[b.mode].has(u.id))mark(u,{id:c.id,atk:3,def:1,expires});
        else if(redania[b.mode==='royal'?'rebel':'royal'].has(u.id))mark(u,{id:c.id,atk:-2,expires});
      }
      break;
    case 'С-039': {
      const receiver=r.players[b.target].game;const [slot,row,dest,...gifts]=b.mode.split(':');
      const u=g[b.row][+slot];markUnitOwnership(u,r.players.indexOf(p));g[b.row][+slot]=null;receiver[row][+dest]=u;mark(u,{def:2,expires});
      for(const key of gifts){gain(g,key,-1);gain(receiver,key,1);}gain(g,'influence',3);break;
    }
    case 'С-052': {
      const partner=r.players[b.target].game,pact=r.pacts[b.mode];
      pact.allianceKey??='alliance-'+(r.pactSerial=(r.pactSerial??0)+1);
      for(const x of [g,partner]){gain(x,'gold',3);for(const {u} of army(x))mark(u,{atk:2,def:1,expires,pactKey:pact.allianceKey});}
      break;
    }
    case 'С-041':{
      const pact=endPact(r,b.mode);
      const opponent=pact.a===r.players.indexOf(p)?pact.b:pact.a;
      gain(r.players[opponent].game,'influence',-3);
      g.betrayalTarget=opponent;
      break;
    }
    case 'С-049':
      destroyObject(r.players[b.target].game,b.mode,r);gain(g,'gold',3);gain(g,'influence',3);
      for(const {u} of army(g))if(empireUnit(u.id))mark(u,{atk:2,expires});
      break;
    case 'С-050':takeFromDeck(g,b.mode.split(',').filter(Boolean));g.conclaveUntil=expires;break;
    case 'С-051':
      for(let i=0;i<2;i++)summon(g,map,wildlife[randomInt(6)],r.round);
      for(const {u} of army(g))if(areCreatures(u.id)){u.hp+=2;u.maxHp+=2;mark(u,{atk:2,hpBonus:2,expires});}
      break;
    case 'С-057':
      for(const {x} of sidePlayers){for(const {u} of army(x.game))u.hp-=2;objectDamage(x.game,map,2);}
      for(const {x} of sidePlayers){sweep(x.game,map);cleanObjects(x.game,r);}
      gain(g,'mana',4);takeFromDeck(g,b.mode.split(',').filter(Boolean));g.maharitUntil=expires;break;
    case 'С-058':{
      const roll=randomInt(1,7);
      r.log.push('Буря · D6: '+roll);
      const elemental=u=>/^T-(?:[1-9])$/.test(u.id);
      if(roll===1||roll===6){
        for(const {x} of sidePlayers)for(const {u} of army(x.game))if(x!==p||!elemental(u))u.hp-=4;
        for(const {x} of sidePlayers)sweep(x.game,map);
      }
      if(roll===2||roll===6)for(const {x} of sidePlayers){x.game.hp=Math.min(30,x.game.hp+4);for(const {u} of army(x.game))boostedHeal(x.game,u,4);}
      if(roll===3||roll===6){for(const {x} of sidePlayers)objectDamage(x.game,map,5);for(const {x} of sidePlayers)cleanObjects(x.game,r);}
      if(roll===4||roll===6)for(const {x} of sidePlayers){
        const game=x.game;
        if(game.hand.length){const i=randomInt(game.hand.length),id=game.hand[i];removeHandCard(game,i);game.discard.push(id);}
        for(let i=0;i<2;i++)if(game.deck.length)(game.hand.length<10?game.hand:game.discard).push(game.deck.pop());
      }
      if(roll===5)for(const key of keys)gain(g,key,3);
      break;
    }
    case 'С-061':
      r.eventDecision={kind:'makaham',entries:r.players.map(x=>({ready:x.game.hp<=0}))};
      r.phase='eventDecision';break;
    case 'С-062':
      for(const {x} of sidePlayers)if(x!==p)x.game.patronage=(x.game.patronage??[]).filter(z=>z.permanentMythic);
      gain(g,'faith',6);
      for(const {u} of army(g))if(isMorgulServant(u.id)&&!u.ascended){u.ascended=true;u.atk+=2;u.hp+=2;u.maxHp+=2;u.def+=2;}
      for(const x of r.players)if(x.game.hp>0)summon(x.game,map,wildlife[randomInt(6)],r.round);
      break;
    case 'С-064':r.dragon={hp:24,def:3,damage:{},until:r.round+2};break;
    case 'С-063':
      for(const {x} of sidePlayers)if(x!==p)for(const {u} of army(x.game))
        u.hp-=/Вероломство|Неподконтрольность/.test(map.get(u.id).ability)?5:2;
      for(const {x} of sidePlayers)if(x!==p)sweep(x.game,map);
      g.avengingUntil=expires;
      break;
  }
}
export function eventDecisionChoices(r,p,map){
  const pending=r.eventDecision;
  if(['consent','pact','castConsent'].includes(pending?.kind))return r.players[pending.target]===p?[{kind:'eventConsent',mode:'accept',label:'Принять предложение'},{kind:'eventConsent',mode:'reject',label:'Отклонить предложение'}]:[];
  const entry=pending?.entries[r.players.indexOf(p)];
  if(!entry||entry.ready)return [];
  return [{kind:'eventVote',mode:'pass',label:'Война за Махакам · пропустить'},
    ...army(p.game).map(({u,row,slot})=>({kind:'eventVote',row,slot,label:'Выставить: '+map.get(u.id).name}))];
}
export function resolveEventDecision(r,p,b,map,playEvent,extra){
  if(b.action!=='extra'||!eventDecisionChoices(r,p,map).some(c=>['kind','mode','row','slot'].every(k=>c[k]===b[k])))
    throw Error('Недопустимый выбор для войны за Махакам');
  if(r.eventDecision.kind==='castConsent'){const pending=r.eventDecision;delete r.eventDecision;r.phase='battle';if(b.mode==='accept')extra(r,r.players[r.turn],pending.action,map);return;}
  if(r.eventDecision.kind==='pact'){resolvePact(r,b);return;}
  if(r.eventDecision.kind==='consent'){
    const pending=r.eventDecision;delete r.eventDecision;r.phase='battle';
    if(b.mode==='accept')playEvent(r,r.players[r.turn],pending.action,map,true);
    return;
  }
  Object.assign(r.eventDecision.entries[r.players.indexOf(p)],{ready:true,row:b.row,slot:b.slot});
  if(r.eventDecision.entries.some(e=>!e.ready))return;
  const contestants=r.eventDecision.entries.flatMap((e,i)=>{
    if(!e.row)return [];
    const g=r.players[i].game,u=g[e.row][e.slot],{atk,def}=stats(g,u,e.row,e.slot,r.round,map);
    return [{g,u,atk,strength:atk+def+u.hp}];
  }).sort((a,b)=>b.strength-a.strength||b.atk-a.atk);
  const best=contestants[0];
  if(contestants.length===1){gain(best.g,'gold',2);gain(best.g,'mana',2);}
  if(contestants.length>1){
    for(const c of contestants){
      if(c.strength===best.strength&&c.atk===best.atk){gain(c.g,'gold',5);gain(c.g,'mana',5);gain(c.g,'influence',3);}
      else c.u.hp-=3;
    }
    for(const c of contestants)sweep(c.g,map);
  }
  delete r.eventDecision;
  r.phase='battle';
}

export function damageDragon(r,p,n){
  const dragon=r.dragon,index=r.players.indexOf(p),dealt=Math.min(dragon.hp,Math.max(0,n));
  dragon.hp-=dealt;
  if(dealt)dragon.damage[index]=(dragon.damage[index]??0)+dealt;
  if(dragon.hp>0)return;
  const max=Math.max(...Object.values(dragon.damage));
  for(const [player,done] of Object.entries(dragon.damage)){
    const g=r.players[+player].game;
    if(done===max){gain(g,'gold',5);gain(g,'mana',5);gain(g,'influence',3);}
    gain(g,'faith',2);
  }
  gain(p.game,'gold',3);gain(p.game,'influence',3);
  delete r.dragon;
}
export function dragonRoundEnd(r,map){
  const dragon=r.dragon;
  if(!dragon)return;
  for(const index of Object.keys(dragon.damage)){
    const g=r.players[+index].game,units=army(g);
    if(g.hp<=0||!units.length)continue;
    const {u}=units[randomInt(units.length)];
    const ward=wardValue(g,u,map);
    u.hp-=Math.max(0,4-ward);
  }
  for(const p of r.players)sweep(p.game,map);
  if(r.round>=dragon.until)delete r.dragon;
}
