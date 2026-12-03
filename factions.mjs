const groups = {
  temeria: ['Ю-001','Ю-002','Ю-003','Ю-021','Ю-037','М-002','М-025','М-058','М-061'],
  redania: ['Ю-006','Ю-007','Ю-026','Ю-027','Ю-054','М-004'],
  nilfgaard: ['Ю-004','Ю-005','Ю-024','Ю-025','Ю-038','Ю-055','Ю-058','М-003','М-024'],
  skellige: ['Ю-008','Ю-009','Ю-028','Ю-029','Ю-040','М-005','М-022'],
  sea: ['Ю-010','Ю-011','Ю-030','Ю-031','Ю-041','Ю-059'],
  brokilon: ['Ю-012','Ю-013','Ю-032','Ю-042'],
  cidaris: ['М-023','М-037'],
  aedirn: ['М-021'],
  monsters: ['Ю-014','Ю-015','Ю-016','Ю-033','Ю-034','Ю-043','Ю-044','Ю-045','Ю-056','Ю-059','Ю-060'],
  religion: ['Ю-035','Ю-036','Ю-046','Ю-047']
};

const permittedFactions = {
  'П-001': ['religion'],
  'П-002': ['temeria','redania','nilfgaard','skellige','brokilon','cidaris','aedirn','religion'],
  'П-003': ['redania','religion'],
  'П-004': ['nilfgaard','religion'],
  'П-006': ['brokilon','religion'],
  'П-007': ['monsters','religion']
};

export function canInclude(card, ruler) {
  if (!card || card.rarity == null || /^[ПД]-/.test(card.id)) return false;
  if (card.neutral || !ruler || card.id.startsWith('С-')) return true;
  const isUnit = /^\d+\/\d+\/\d+\/\d+$/.test(card.stats);
  if (ruler === 'П-005') {
    return groups.sea.includes(card.id) || (card.id.startsWith('М-') && !isUnit);
  }
  if (card.id.startsWith('Р-') || (card.id.startsWith('М-') && !isUnit)) return true;
  if (ruler === 'П-008' || ruler === 'П-009') return !groups.monsters.includes(card.id);
  const factions = Object.keys(groups).filter(faction => groups[faction].includes(card.id));
  return !factions.length || permittedFactions[ruler]?.some(faction => factions.includes(faction)) === true;
}
