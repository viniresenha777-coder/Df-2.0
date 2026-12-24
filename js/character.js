function fmBetaTitle(row) {
  if (!row || !Number.isInteger(row.pos) || row.pos<1 || row.pos>25) return null;
  if (row.patrono && row.usar_patrono)
    return {name:"Patrono da Fronteira",fx:{reload:15,firepower:10,hunter:15,greed:10}};
  const [name,hunter,armorFind,firepower,searchSpeed] = [
    ["Lenda da Fronteira",25,20,10,15],["Guardião da Fronteira",20,15,8,12],
    ["Sobrevivente Supremo",15,10,7,10],["Veterano da Fronteira",10,5,5,5],
    ["Pioneiro da Fronteira",5,5,3,3]
  ][row.pos<=3?row.pos-1:row.pos<=10?3:4];
  return {name,fx:{hunter,armorFind,firepower,searchSpeed}};
}
let fmBetaEquipped=null;
async function fmBetaLoad() {
  const uid=fmCloud.userId(),db=fmCloud.socialClient();
  if (!uid || !db) return;
  const button=document.getElementById('titulo-beta');
  if (!button) return;
  async function refresh(switchTo) {
    button.disabled=true;
    const table=db.from('fm_beta_podio');
    const {data,error}=await (switchTo===undefined?table.select():table.update({usar_patrono:switchTo}).select()).eq('jogador',uid).maybeSingle();
    if (uid!==fmCloud.userId()) return;
    button.disabled=false;
    if(error){button.title='Erro ao atualizar título';return;}
    const title=fmBetaTitle(data);
    fmBetaEquipped=title && {uid,...title};
    button.hidden=!title;
    if(title){
      button.textContent=title.name+(data.patrono?' ⇄':'');
      button.disabled=!data.patrono;
      button.title=data.patrono?'Alternar entre o título do ranking e Patrono':'Título permanente do Beta';
      button.onclick=()=>refresh(!data.usar_patrono);
    }
    if(typeof player!=='undefined' && player?.fx) recalcImplants();
  }
  await refresh();
}

"use strict";
// =====================================================================
//  Personagem: implantes, atributos, experiência, fome, sede e cura
// =====================================================================

// ---------- Implantes ----------
function newImplant(id) {
  const im = { id, alloc: {} };
  if (id === FM_MIMIC_ID) im.tokenBound = true;      // o Mimic do kit é intransferível
  return im;
}
// O saque comum usa apenas implantes marcados com drop que não sejam exclusivos de kit ou Oficina.
// O sorteio usa chance de achar implantes e exige raridade Lendária (ver lootImplantDrop em interact.js).
function dropImplantIds() { return IMP_IDS.filter((id) => IMP[id].drop && !IMP[id].kitOnly && !IMP[id].craftOnly); }
// O tier 1 tem peso maior que o tier 2.
const IMPLANT_TIER_WEIGHT = { 1: 6, 2: 3, 3: 1 };
function randomImplant() {
  const ids = dropImplantIds();
  if (!ids.length) return null;
  const w = (id) => IMP[id].err ? 0.5 : IMPLANT_TIER_WEIGHT[IMP[id].tier] || 1;
  let r = Math.random() * ids.reduce((a, id) => a + w(id), 0);
  for (const id of ids) { r -= w(id); if (r <= 0) return newImplant(id); }
  return newImplant(ids[ids.length - 1]);
}
function implantRarity(im) {
  if (IMP[im.id]?.rarity) return IMP[im.id].rarity;
  if (im.id === FM_MIMIC_ID) return SPECIAL_RARITY;
  const tier = IMP[im.id]?.tier;
  return RARITY[tier === 1 ? 2 : tier === 2 ? 3 : 4];
}
function impColor(im) { return implantRarity(im).color; }
function implantName(im) { return IMP[im.id].name; }
function allocUsed(im) { let n = 0; for (const k in im.alloc || {}) n += im.alloc[k]; return n; }
// save antigo ou mexido: só entra implante que existe, com os pontos dentro do limite
function cleanImplant(im) {
  if (!im || !IMP[im.id]) return null;
  const d = IMP[im.id], out = newImplant(im.id);
  // Preserva a referência do exemplar emitida pelo servidor durante o carregamento.
  if (typeof im.pixAssetId === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(im.pixAssetId)) out.pixAssetId = im.pixAssetId;
  if (im.id === "implante_28" && typeof im.betaGiftId === "string") {
    out.betaGiftId = im.betaGiftId;
    out.semTroca = true;
  }
  if (im.tokenBound === true) out.tokenBound = true;
  if (im.saleLocked === true) out.saleLocked = true;
  if (im.semTroca === true) out.semTroca = true;   // presente do ADM marcado como não transferível
  if (im.validadeDias && im.presente) Object.assign(out, { presente: im.presente, validadeDias: im.validadeDias, expiraEm: im.expiraEm, semTroca: true });
  if (d.alloc && im.alloc) {
    let left = d.alloc.points;
    for (const o of d.alloc.opts) { const n = Math.max(0, Math.min(left, im.alloc[o.key] | 0)); if (n) { out.alloc[o.key] = n; left -= n; } }
  }
  return out;
}
// efeitos de um implante (fixos + pontos distribuídos). O Mímico copia o da esquerda, com os negativos em dobro.
function implantFx(im, i, list) {
  const d = IMP[im.id], fx = {};
  if (d.mimic) {
    Object.assign(fx, d.fx);
    const left = list && i > 0 ? list[i - 1] : null;
    if (!left || !IMP[left.id] || (IMP[left.id].mimic && !d.copyDouble)) return fx;
    const src = implantFx(left, i - 1, list);
    for (const k in src) fx[k] = (fx[k] || 0) + ((d.copyDouble || src[k] < 0) ? src[k] * 2 : src[k]);
    return fx;
  }
  for (const k in d.fx) fx[k] = d.fx[k];
  if (d.alloc) for (const o of d.alloc.opts) { const n = (im.alloc && im.alloc[o.key]) || 0; if (n) fx[o.key] = (fx[o.key] || 0) + n * o.per; }
  if (im.id === "implante_28" && im.betaGiftId) {
    const beta = window.fmBetaAccess;
    const now = beta?.clockTime + (performance.now() - beta?.clockBase);
    if (!(beta?.implant_gift_id === im.betaGiftId && now < Date.parse(beta.beta_expires_at)))
      for (const key of Object.keys(fx)) fx[key] *= 0.5;
  }
  return fx;
}
function fxText(fx) { return Object.keys(fx).filter((k) => fx[k]).map((k) => `${sgn(fx[k])}% ${FX_LABEL[k] || k}`).join(" · "); }
function implantDesc(im) {
  const d = IMP[im.id], i = save.installed.indexOf(im), parts = [];
  if (d.mimic) {
    const left = i > 0 ? save.installed[i - 1] : null;
    if (left && IMP[left.id] && (d.copyDouble || !IMP[left.id].mimic)) parts.push(`Copiando ${implantName(left)}: ${fxText(implantFx(im, i, save.installed)) || "nada"}`);
  } else {
    const t = fxText(im.betaGiftId ? implantFx(im, i, save.installed) : d.fx || {});
    if (im.betaGiftId) parts.push("Beta Tester · bônus integral por 60 dias; depois metade permanente");
    if (t) parts.push(t);
    if (d.alloc) {
      const a = {}; for (const o of d.alloc.opts) if (im.alloc && im.alloc[o.key]) a[o.key] = im.alloc[o.key] * o.per;
      parts.push(`Pontos ${allocUsed(im)}/${d.alloc.points}${allocUsed(im) ? ": " + fxText(a) : " (arraste para o boneco para distribuir)"}`);
    }
  }
  if (d.text) parts.push(d.text);
  return parts.join(" · ");
}
// por que este implante não pode ser instalado agora (ou null se pode)
// A família exclusiva também impede misturar versões do mesmo implante.
function fmImplantInstallConflict(first, second) {
  const a = IMP[first], b = IMP[second];
  return first === second || !!(a?.mimic && b?.mimic && !a.copyDouble && !b.copyDouble) || !!(a?.family && a.family === b?.family);
}
function fmSplitInstalledImplants(list) {
  const installed = [], displaced = [];
  for (const im of Array.isArray(list) ? list : []) {
    if (!im || !IMP[im.id]) continue;
    if (installed.length >= IMPL_SLOTS || installed.some(other => fmImplantInstallConflict(other.id, im.id))) displaced.push(im);
    else installed.push(im);
  }
  return { installed, displaced };
}
// Preserva o exemplar e seus metadados ao corrigir um save antigo/inconsistente.
// A fila mantém os implantes até a mochila de implantes ter espaço.
function fmNormalizeInstalledImplants(bag = typeof player !== "undefined" && Array.isArray(player.bag) ? player.bag : null) {
  const normalized = fmSplitInstalledImplants(save.installed);
  save.installed = normalized.installed;
  const pending = [...(Array.isArray(save.implantRecovery) ? save.implantRecovery : []), ...normalized.displaced];
  save.implantRecovery = [];
  const liveBag = typeof player !== "undefined" && bag === player.bag;
  // Sem checkpoint, a fila mantém a recuperação durável no save.
  const canUseBag = bag && (!liveBag || save.run?.p);
  let bagChanged = false;
  for (const im of pending) {
    if (!im || !IMP[im.id]) continue;
    if (canUseBag && bag.length < BAG_MAX) { bag.push(im); bagChanged = true; }
    else save.implantRecovery.push(im);
  }
  if (bagChanged && liveBag) save.run.p.bag = bag;
  return normalized.displaced.length;
}
function installBlock(im) {
  if (!im || !IMP[im.id]) return "Implante desconhecido.";
  if (save.installed.some((x) => fmImplantInstallConflict(x.id, im.id)))
    return IMP[im.id].family === "ovo_pesadelo"
      ? "Equipe apenas um Ovo do Pesadelo: Inicial e Avançado não podem ser usados juntos."
      : "Já existe um implante igual ou com o mesmo efeito de cópia instalado.";
  if (save.installed.length >= implantUnlockedSlots(player.level))
    return "Slots ocupados. Próximo desbloqueio no nível " +
      (IMPLANT_SLOT_LEVELS[save.installed.length] || 200);
  return null;
}
function canSwapImplants() { return inSafe() || !!(player.flags && player.flags.hook); }
function characterMaxHp(endurance, vigor, vest, extraHp = 0) {
  const base = Number.isFinite(endurance) ? endurance : 25;
  const implantBonus = Math.max(-20, Math.min(35, vigor || 0));
  const vestBonus = Math.max(0, Math.min(25, vest?.hp || 0));
  return Math.max(1, Math.min(PLAYER_HP_CAP, base + implantBonus + vestBonus + extraHp));
}
let clanBonuses = {};
let playerClanName = "";
let clanBonusPlayer = null, clanBonusRefreshAt = 0, clanBonusRequest = 0;
function clanBonus(type, cap) {
  if (typeof fmCloud === "undefined" || fmCloud.userId() !== clanBonusPlayer) return 0;
  return Math.min(cap, Math.max(0, Number(clanBonuses[type]) || 0)) / 100;
}
function refreshClanBonuses(force = false) {
  if (typeof fmCloud === "undefined") return;
  const account = fmCloud.userId();
  if (account !== clanBonusPlayer) {
    clanBonusPlayer = account;
    clanBonuses = {};
    playerClanName = "";
    clanBonusRefreshAt = 0;
    if (player?.fxAll) recalcImplants();
  }
  const client = fmCloud.socialClient();
  if (!account || !client || (!force && Date.now() < clanBonusRefreshAt)) return;
  clanBonusRefreshAt = Date.now() + 60000;
  const request = ++clanBonusRequest;
  client.rpc("fm_cla_meu").then(({data,error}) => {
    if (!error && request === clanBonusRequest && fmCloud.userId() === account) {
      playerClanName = typeof data?.nome === "string" ? data.nome : "";
    }
  }).catch(() => {});
  client.rpc("fm_cla_estado_com_stats").then(({data,error}) => {
    if (error || request !== clanBonusRequest || fmCloud.userId() !== account) return;
    clanBonuses = Object.fromEntries((data?.construcoes || []).map(row => [row.tipo,row.bonus]));
    clanBonuses.doacoes = data?.statsDoacao?.ativos;
    if (player) recalcImplants();
  }).catch(() => {});
}
window.fmRefreshClanBonuses = () => refreshClanBonuses(true);
function recalcImplants() {
  fmNormalizeInstalledImplants();
  const all = {}, safe = {}, flags = {};
  STAT_KEYS.forEach((k) => { all[k] = 0; safe[k] = 0; });
  // Não perder implantes de saves antigos, mas suspender o efeito em slots
  // que ainda não foram desbloqueados após a migração.
  save.installed.slice(0, implantUnlockedSlots(player.level)).forEach((im, i) => {
    const fx = implantFx(im, i, save.installed);
    for (const k in fx) { all[k] = (all[k] || 0) + fx[k]; if (fx[k] > 0) safe[k] = (safe[k] || 0) + fx[k]; }
    if (IMP[im.id].flag) flags[IMP[im.id].flag] = true;
  });
  const pf = prof(); // bônus e penalidades da profissão
  if (pf && pf.fx) for (const k in pf.fx) { all[k] = (all[k] || 0) + pf.fx[k]; safe[k] = (safe[k] || 0) + pf.fx[k]; }
  // O evento usa o mesmo sistema FX de implantes/profissões, mas não ocupa slot.
  // Inserir no recálculo (e não no save) impede acúmulo ao reconectar ou trocar implantes.
  const holidayBonus = typeof fmHolidayBonus === "function" ? fmHolidayBonus() : EVENTO_NATAL.ativo ? EVENTO_NATAL.bonus : {};
  for (const k in holidayBonus) {
    const bonus = holidayBonus[k];
    all[k] = (all[k] || 0) + bonus;
    safe[k] = (safe[k] || 0) + bonus;
  }
  if (fmBetaEquipped && fmBetaEquipped.uid===fmCloud.userId()) {
    for (const [key, bonus] of Object.entries(fmBetaEquipped.fx)) {
      all[key]+=bonus;
      safe[key]+=bonus;
    }
  }
  const doacoes = clanBonuses.doacoes;
  if (doacoes && fmCloud.userId() === clanBonusPlayer) {
    for (const [key, bonus] of [["hunter", doacoes.armas], ["armorFind", doacoes.coletes], ["blueprintFind", doacoes.blueprints]]) {
      all[key] += bonus;
      safe[key] += bonus;
    }
  }
  for (const [key, bonus] of Object.entries(window.fmBusterSharedBonus?.() || {})) {
    all[key] = (all[key] || 0) + bonus;
    safe[key] = (safe[key] || 0) + bonus;
  }
  const mask = typeof clothingGet === "function" ? clothingGet("mask") : null;
  all.lootSpots += mask?.lootSpots || 0;
  safe.lootSpots += mask?.lootSpots || 0;
  all.firepower = Math.max(-80, all.firepower);
  player.fxAll = all; player.fxSafe = safe; player.flags = flags; player.fx = all;
  const vest = vestEff() ? vestDefinition(save.vest) : null;
  // Endurance vale a mesma quantidade em HP. Colete e implantes acrescentam
  // pontos de vida até o limite absoluto de 200, sem bônus automático por nível.
  player.maxHp = Math.round(characterMaxHp(A("endurance"), all.vigor, vest, mask?.hpPoints) * (1 + clanBonus("enfermaria", 10)));
  player.hp = Math.min(player.hp, player.maxHp);
  lastStandTick();
}
// Último Suspiro (Desafia-Morte): com a vida crítica, as penalidades dos implantes deixam de valer
function lastStandTick() {
  if (!player.fxAll) return;
  const beta = window.fmBetaAccess;
  if (beta?.beta_expires_at) {
    const expired = beta.clockTime + performance.now() - beta.clockBase >= Date.parse(beta.beta_expires_at);
    const changed = player.betaExpired !== undefined && player.betaExpired !== expired;
    player.betaExpired = expired;
    if (changed) { recalcImplants(); return; }
  }
  player.fx = player.flags.lastStand && player.hp / player.maxHp < 0.25 ? player.fxSafe : player.fxAll;
}
function makeStock() { return IMP_IDS.filter((id) => !IMP[id].kitOnly && !IMP[id].craftOnly && !IMP[id].noClinicSale && IMP[id].price > 0).sort((a, b) => IMP[a].price - IMP[b].price).map((id) => ({ id, price: IMP[id].price })); }


// ---------- Esquemas de implantes (presets) ----------
function implantPresetSave(name) {
  fmNormalizeInstalledImplants();
  name = String(name || "").trim().slice(0, 24);
  if (!name) { toast("Informe um nome para o esquema."); return false; }
  const installed = save.installed.slice(0, implantUnlockedSlots(player.level));
  if (!installed.length) { toast("Equipe pelo menos um implante antes de salvar um esquema."); return false; }
  const presets = save.implantPresets || (save.implantPresets = []);
  const existing = presets.findIndex(p => p.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"));
  if (existing < 0 && presets.length >= IMPLANT_PRESET_MAX) {
    toast("Limite de " + IMPLANT_PRESET_MAX + " esquemas. Exclua um para salvar outro.");
    return false;
  }
  const entry = { name, slots: installed.map(im => ({
    id: im.id, alloc: { ...(im.alloc || {}) }
  })) };
  if (existing >= 0) presets[existing] = entry; else presets.push(entry);
  game.implantPresetSelected = name;
  game.implantDropdown = false;
  checkpoint("salvou esquema de implantes");
  toast("Esquema " + name + " salvo (" + entry.slots.length + " implantes).");
  return true;
}
function implantPresetApply(name) {
  const preset = (save.implantPresets || []).find(p => p.name === name);
  if (!preset) { toast("Esquema não encontrado."); return false; }
  const slots = preset.slots || [];
  if (slots.length > implantUnlockedSlots(player.level)) {
    const needed = IMPLANT_SLOT_LEVELS[slots.length - 1];
    toast("Este esquema precisa do nível " + needed + " para equipar todos os slots.");
    return false;
  }
  // A montagem trabalha com referências reais dos implantes já possuídos:
  // presets não criam itens, não clonam implantes e não ignoram a mochila.
  const available = [...save.installed, ...player.bag];
  const remaining = available.slice(), chosen = [];
  for (const template of slots) {
    if (!template || !IMP[template.id] || chosen.some(({ actual }) => fmImplantInstallConflict(actual.id, template.id))) {
      toast("Esquema inválido: implante repetido, da mesma família ou desconhecido.");
      return false;
    }
    const idx = remaining.findIndex(im => im.id === template.id);
    if (idx < 0) { toast("Falta o implante " + implantName(template) + " para este esquema."); return false; }
    chosen.push({ actual: remaining.splice(idx, 1)[0], template });
  }
  if (save.installed.some((im, i) => im.saleLocked === true && chosen[i]?.actual !== im) ||
      chosen.some(({ actual }, i) => actual.saleLocked === true && save.installed[i] !== actual)) {
    toast("Destrave os implantes com Ctrl antes de trocar o esquema.");
    return false;
  }
  if (remaining.length > BAG_MAX ||
      (remaining.length > player.bag.length && packUsed() - player.bag.length + remaining.length > packCapacity())) {
    toast("Não há espaço na mochila para trocar este esquema (precisa de " + remaining.length + ").");
    return false;
  }
  for (const {actual} of chosen) {
    if (!fmGifts.ready(actual, () => implantPresetApply(name))) return false;
  }
  // Todas as verificações foram realizadas, agora a troca é atômica.
  for (const item of chosen) {
    const cleaned = cleanImplant(item.template);
    item.actual.alloc = { ...(cleaned ? cleaned.alloc : {}) };
  }
  save.installed = chosen.map(entry => entry.actual);
  player.bag = remaining;
  game.implantPresetSelected = name;
  game.implantDropdown = false;
  game.cur = 0;
  recalcImplants();
  checkpoint("ativou esquema de implantes");
  toast("Esquema " + name + " equipado.");
  return true;
}
function implantPresetRemove(name) {
  const presets = save.implantPresets || [];
  const index = presets.findIndex(p => p.name === name);
  if (index < 0) return false;
  presets.splice(index, 1);
  if (game.implantPresetSelected === name) game.implantPresetSelected = null;
  checkpoint("apagou esquema de implantes");
  toast("Esquema " + name + " excluído. Implantes preservados.");
  return true;
}
// Somente os bônus dos implantes do esquema; não soma evento, VIP ou profissão.
function implantPresetTotals(preset) {
  const raw = preset ? preset.slots : save.installed.slice(0, implantUnlockedSlots(player.level));
  const list = fmSplitInstalledImplants((raw || []).map(cleanImplant).filter(Boolean)).installed;
  const totals = {}, flags = [];
  for (let i = 0; i < list.length; i++) {
    const im = list[i], fx = implantFx(im, i, list);
    for (const key in fx) totals[key] = (totals[key] || 0) + fx[key];
    if (IMP[im.id].flag && !flags.includes(IMP[im.id].flag)) flags.push(IMP[im.id].flag);
  }
  return { totals, flags, count: list.length };
}

// ---------- Atributos ----------
function baseXpNeed(level) { return Math.round(200 + 100 * level + 0.6 * Math.pow(level, 2.5)); }
// O desconto inicial diminui gradualmente até o nível 20.
// Do nível 200 ao 250, a curva mantém a proporção original e soma 118.300.000 XP.
const SERRALUME_XP_200_TO_250 = Object.freeze([
  1775327, 1796848, 1818519, 1840356, 1862344, 1884495, 1906805, 1929272, 1951897, 1974686,
  1997637, 2020746, 2044018, 2067448, 2091046, 2114802, 2138721, 2162807, 2187052, 2211465,
  2236040, 2260778, 2285684, 2310754, 2335990, 2361395, 2386963, 2412703, 2438607, 2464678,
  2490917, 2517324, 2543904, 2570646, 2597562, 2624650, 2651906, 2679330, 2706932, 2734701,
  2762639, 2790753, 2819037, 2847497, 2876126, 2904932, 2933911, 2963063, 2992392, 3021895
]);

function xpNeed(level) {
  if (Number.isInteger(level) && level >= 200 && level < 250) return SERRALUME_XP_200_TO_250[level - 200];
  const base = baseXpNeed(level);
  if (level >= 20) return base;
  let percent;
  if (level <= 5) percent = 40 + (level - 1) * 2.5;
  else if (level <= 10) percent = 50 + (level - 5) * 4;
  else percent = 70 + (level - 10) * 3;
  return Math.round(base * percent / 100);
}
function A(id) {
  const value = player.attrs[id];
  return id === "endurance" ? value * (1 + (clothingGet("cape")?.endurancePct || 0) / 100) : value;
}
// Vest and implant protection stack additively; attribute armor remains a separate layer.
function vestArmorProtection(vest = vestDefinition(save.vest)) {
  return vest ? Math.min(vest.armorCap ?? .95, (vest.armor + vestUpgrade().armor) / 100) : 0;
}
function trindadeActive() { return (save.trindadeUntil || 0) > fmWorld.nowMs(); }
function armorRed(withVest = vestEff() > 0) {
  const a = A("armor") / (A("armor") + 150);
  const vest = withVest ? vestDefinition(save.vest) : null;
  const equipment = clamp(vestArmorProtection(vest) + (player.fx.thick || 0) / 100, -.5, .95);
  const baseline = Math.min(vest?.armorCap ?? 0.78, 1 - (1 - a) * (1 - equipment));
  const boosted = baseline * (trindadeActive() ? 1.35 : 1);
  // Urso de Ferro tem teto próprio de 80% de redução total.
  return Math.min(player.flags.jugger ? 0.8 : (vest?.armorCap ?? 0.95), boosted);
}
function moneyMult() { return (1 + player.fx.greed / 100) * (vipActive() ? 2 : 1); }
function xpMult() { return (1 + player.fx.exp / 100) * (vipActive() ? 2 : 1) * collectionMultiplier("xp"); }
function attrEffect(id, v) {
  switch (id) {
    case "endurance": return `${Math.round(v)} de vida-base (melhorias até 200 HP)`;
    case "str": return `+${v - 10}% de dano melee · exigência das armas`;
    case "armor": return `-${Math.round((v / (v + 150)) * 100)}% de dano recebido`;
    case "agi": return `+${Math.round((v - 10) * 0.4)}% de velocidade`;
    case "acc": return `dispersão em ${Math.round(100 * Math.max(0.15, 10 / v))}% · +${Math.round((v - 10) * 0.3)}% de dano à distância`;
    case "crit": return `${Math.min(75, v * 0.5).toFixed(1)}% de chance de crítico`;
    case "reload": return `recarrega em ${Math.round(100 / (1 + (v - 10) * 0.012))}% do tempo`;
    case "silence": return `zumbis te veem de ${Math.round(100 / (1 + (v - 10) * 0.015))}% da distância`;
    case "stealth": return `${Math.min(60, v)}% de chance de o zumbi não te ver`;
    default: return `+${Math.round((v - 10) * 0.5)}% de dano com ${CATNAME[id]}`;
  }
}
function syncChar(writeImmediately = true) {
  save.char.level = player.level; save.char.xp = player.xp; save.char.points = player.points; save.char.wpoints = player.wpoints; save.char.skillCurve = WEAPON_CURVE;
  save.char.weaponPointDebt = player.weaponPointDebt;
  if (writeImmediately) persist();
}
function creditWeaponPoints(points) {
  const pending = player.weaponPointDebt || 0;
  const offset = Math.min(points, pending);
  player.weaponPointDebt = pending - offset;
  player.wpoints += points - offset;
}
function grantLevelPoints(level) {
  creditWeaponPoints(weaponPointsForLevel(level));
  player.points += survivalPointsForLevel(level);
}
function gainXp(n, { applyBonus = true } = {}) {
  if (player.level >= MAX_LEVEL) return;
  player.xp += applyBonus ? n * xpMult() : n;
  let up = 0;
  while (player.level < MAX_LEVEL && player.xp >= xpNeed(player.level)) {
    player.xp -= xpNeed(player.level); player.level++;
    grantLevelPoints(player.level);
    up++;
    // O servidor aceita no máximo +3 níveis por revisão. Um ganho grande
    // de XP (boss/evento) precisa salvar etapas intermediárias ANTES que
    // o navegador continue subindo mais níveis na mesma chamada.
    // Sem isso o servidor restaurava silenciosamente o nível antigo,
    // embora aceitasse o dinheiro e os itens do jogador.
    if (up % 3 === 0 && player.level < MAX_LEVEL &&
        player.xp >= xpNeed(player.level)) {
      syncChar(false);
      if (typeof checkpoint === "function") checkpoint("progresso de nível");
    }
  }
  if (player.level >= MAX_LEVEL) player.xp = 0;
  if (up) {
    recalcImplants(); player.hp = Math.min(player.maxHp, player.hp + 10 * up);
    sfx.level();
    game.banner = { text: `Nível ${player.level}!`, sub: "Distribua seus pontos em Atributos, na base", t: 2600, gold: true };
  }
  syncChar(false);
  // cada subida de nível grava o save completo na hora (o servidor só aceita poucos níveis por salvamento)
  if (up && typeof checkpoint === "function") checkpoint("subiu de nível");
}

// ---------- Fome, sede, kit médico ----------
function drink() {
  if (player.water <= 0) { toast("Você não tem água"); return; }
  if (player.thirst >= 100) { toast("Sem sede"); return; }
  player.water--; player.thirst = Math.min(100, player.thirst + 40); toast("Você bebeu"); sfx.pickup(); stat("foodEaten");
}
function heal() {
  if (player.med <= 0) { toast("Você não tem kit médico"); return; }
  if (player.hp >= player.maxHp) { toast("Vida cheia"); return; }
  player.med--; player.hp = Math.min(player.maxHp, player.hp + 40 * (1 + profVal("med"))); toast("Você usou um kit médico"); sfx.pickup();
}
