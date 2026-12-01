export const mensal = [
  ['Soberano da Fronteira',0], ['Senhor do Apocalipse',750],
  ['Lenda da Resistência',500], ['Carrasco da Fronteira',250], ['Elite dos Sobreviventes',100],
];
export const semanal = [[500,2000000,5],[250,1000000,3],[100,500000,2],[50,250000,1],[25,100000,1]];
export const nomes = {geral:'Geral',zumbis:'Zumbis',loot:'Loot',missoes:'Missões',bosses:'Bosses'};

export function descreverPremio(premio) {
  const n = new Intl.NumberFormat('pt-BR');
  const {creditos,dinheiro,nucleos,titulo,blackCard} = premio;
  return [creditos && `${n.format(creditos)} créditos`, dinheiro && `$${n.format(dinheiro)}`,
    nucleos && `${nucleos} ${nucleos===1?'núcleo raro':'núcleos raros'}`,
    titulo && `${titulo} · emblema permanente`, blackCard && 'Black Card da próxima temporada'].filter(Boolean).join(' · ');
}
