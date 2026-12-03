import {readFileSync} from 'node:fs';
import {tableAction,initTable,options,attackCheck} from './table.mjs';
import {tokens} from './tokens.mjs';
const cards=JSON.parse(readFileSync(new URL('./cards.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
const unit=id=>({id,atk:4,baseAtk:4,def:1,hp:7,maxHp:7,used:false,acted:false});
function setup(){
  const r={players:[0,1].map(i=>({name:String(i),ruler:'П-002',game:{
    gold:10,mana:10,faith:10,influence:10,hand:[],deck:['Ю-003','Ю-004','М-007','М-008','М-009'],
  }}))};
  initTable(r,map);
  r.phase='battle';
  const [p,q]=r.players;
  p.game.front[0]=unit('Ю-001');
  p.game.front[1]=unit('Ю-004');
  q.game.front[0]=unit('Ю-001');
  q.game.discard.push('Ю-002');
  return {r,p,q};
}
const actions=[];
for(const id of ['Ю-056','Ю-062','Ю-064','М-039','М-049','М-051','М-057','М-058']){
  const {r,p}=setup();
  p.game.back[0]=unit(id);
  if(id==='Ю-064')p.game.back[0].sealsRemoved=10;
  if(id==='Ю-056')p.game.hypnosisPlacement=true;
  const offered=options(r,p,map).special.filter(b=>b.row==='back'&&b.slot===0||id==='Ю-056'&&b.kind==='legacyHypnosis');
  actions.push({id,name:map.get(id).name,count:offered.length,kinds:[...new Set(offered.map(b=>b.kind))]});
}
const missingSpells=[];
for(const card of cards.filter(c=>c.spell_school)){
  const {r,p}=setup();
  p.game.hand=[card.id];
  if(!options(r,p,map).extra[0].length)missingSpells.push({id:card.id,name:card.name});
}
const equipment=[];
for(const id of ['М-052','М-054','М-059','М-062','М-064']){
  const {r,p}=setup();
  p.game.back[0]=unit('М-002');
  p.game.hand=[id];
  if(!options(r,p,map).extra[0].length)equipment.push({id,name:map.get(id).name});
}
const {r,p,q}=setup();
q.game.front[0]=unit('Ю-064');
let djinnExposed=false;
try{attackCheck(r,p,{row:'front',slot:0,target:1,targetRow:'front',targetSlot:0},map);djinnExposed=true;}catch{}
console.log(JSON.stringify({actions,missingSpells,equipment,djinnExposed},null,2));
