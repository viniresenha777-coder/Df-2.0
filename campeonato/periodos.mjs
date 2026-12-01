export const fuso = 'America/Sao_Paulo';
export const temporada1 = Object.freeze({
  inicio:Date.parse('2026-11-30T00:00:00-03:00'),
  fim:Date.parse('2026-12-30T00:00:00-03:00'),
});

export function limitesTemporada(temporada,periodo,instante) {
  if (instante<temporada.inicio || instante>=temporada.fim) return null;
  if (periodo==='mensal') return [temporada.inicio,temporada.fim];
  const semana=7*86400000;
  const inicio=temporada.inicio+Math.floor((instante-temporada.inicio)/semana)*semana;
  const fim=inicio+semana;
  return fim<=temporada.fim?[inicio,fim]:null;
}
const calendario = new Intl.DateTimeFormat('en-GB', {
  year:'numeric', month:'numeric', day:'numeric', hour:'numeric', minute:'numeric',
  hourCycle:'h23', timeZone:fuso,
});

function horarioCivil(instante) {
  const partes = calendario.formatToParts(instante).filter(parte=>parte.type!=='literal');
  const {year, month, day, hour, minute} = Object.fromEntries(partes.map(parte=>[parte.type,Number(parte.value)]));
  return Date.UTC(year,month-1,day,hour,minute);
}

function meiaNoite(dia) {
  const estimativa = dia - (horarioCivil(dia) - dia);
  return estimativa - (horarioCivil(estimativa) - dia);
}

export function limites(periodo, agora) {
  const civil = new Date(horarioCivil(agora));
  const ano = civil.getUTCFullYear(), mes = civil.getUTCMonth();
  const segunda = civil.getUTCDate() - ((civil.getUTCDay()+6)%7);
  const marcos = periodo==='mensal'
    ? [Date.UTC(ano,mes,1),Date.UTC(ano,mes+1,1)]
    : [Date.UTC(ano,mes,segunda),Date.UTC(ano,mes,segunda+7)];
  return marcos.map(meiaNoite);
}
