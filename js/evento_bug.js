"use strict";
// Calendário compartilhado do Evento Bug. A janela é definida pelo administrador
// no servidor: os jogadores nunca iniciam suas próprias 48 horas ao entrar.
const EVENTO_BUG_DURATION_MS = 48 * 60 * 60 * 1000;
const EVENTO_HALLOWEEN = Object.freeze({ nome: "Halloween", bonus: Object.freeze({ exp: 50, hunter: 50, armorFind: 50, greed: 50, lootSpots: 20 }) });
const EVENTO_PASCOA = Object.freeze({ nome: "Páscoa", bonus: Object.freeze({ exp: 100, hunter: 100, armorFind: 100, greed: 100, lootSpots: 30, thick: 10 }) });
const FM_BUG_BOSS_IDS = ["wendigo_pascoa", "hollowhop_pascoa", "happy_halloween", "coffin_halloween"];
Object.assign(BOSSES, {
  wendigo_pascoa: { name: "Wendigo da Páscoa", tiers: [0,1,2,3,4,5,6,7,8], r: 29, spd: 1.0, skin: "#a19578", cloth: "#624f3d", bug: true, holiday: "pascoa", bugArt: "wendigo", drop: "25% Pumpkin Head · material da faixa da região" },
  hollowhop_pascoa: { name: "Hollowhop", tiers: [0,1,2,3,4,5,6,7,8], r: 28, spd: 1.08, skin: "#a99681", cloth: "#5d4440", bug: true, holiday: "pascoa", bugArt: "hollowhop", drop: "25% Pumpkin Head · material da faixa da região" },
  happy_halloween: { name: "Happy Halloween", tiers: [0,1,2,3,4,5,6,7,8], r: 31, spd: 0.88, skin: "#b97632", cloth: "#3c3038", bug: true, holiday: "halloween", bugArt: "halloween", drop: "25% Horror Cup · material da faixa da região" },
  coffin_halloween: { name: "Caixão Assombrado", tiers: [0,1,2,3,4,5,6,7,8], r: 30, spd: 0.82, skin: "#6c4433", cloth: "#33272b", bug: true, holiday: "halloween", bugArt: "coffin", drop: "25% Horror Cup · material da faixa da região" }
});

function fmBugNow() {
  return typeof fmWorld !== "undefined" && fmWorld.nowMs ? fmWorld.nowMs() : Date.now();
}
function fmBugTier(zone) { return regionOf(zone) < 4 ? "inicial" : "avancado"; }
function fmBugDropId(bossId, zone) {
  const theme = BOSSES[bossId]?.holiday;
  if (!BOSSES[bossId]?.bug || !["pascoa", "halloween"].includes(theme)) return null;
  return (theme === "halloween" ? "horror_cup_" : "pumpkin_head_") + fmBugTier(zone);
}
function fmBugBossHp(zone) {
  const tier = regionOf(zone);
  const normal = Object.keys(BOSSES).filter(id => !BOSSES[id].natal && !BOSSES[id].bug && BOSSES[id].tiers.includes(tier));
  const largest = Math.max(1, ...normal.map(id => regionalBossHp(id, tier)));
  // Iniciais nunca excedem a vida do chefe normal mais forte daquela cor.
  return Math.round(largest * (tier < 4 ? 0.75 : 1.10));
}
function fmBugBossDamage(zone) {
  const tier = regionOf(zone);
  return (22 + zone) * REGIONS[tier].dmg * 0.6 * (tier < 4 ? 0.8 : 1);
}

const fmEventoBug = (() => {
  let state = null, loading = false, started = false, lastFetch = 0, lastKey = null, errorText = "";
  const db = () => typeof fmCloud !== "undefined" && fmCloud.socialClient ? fmCloud.socialClient() : null;
  const loggedIn = () => typeof fmCloud !== "undefined" && fmCloud.userId && fmCloud.userId();
  function readState(row) {
    if (!row) return null;
    const start = row.inicio ? Date.parse(row.inicio) : 0, end = row.fim ? Date.parse(row.fim) : 0;
    if ((row.ativo === true || row.inicio || row.fim) && (!start || !end || !Number.isFinite(start) || !Number.isFinite(end) || end - start !== EVENTO_BUG_DURATION_MS))
      throw new Error("A janela do evento precisa durar exatamente 48 horas.");
    const legacyEnd = row.natal_legado_ate ? Date.parse(row.natal_legado_ate) : 0;
    if (!Number.isFinite(legacyEnd)) throw new Error("Agenda de Natal inválida.");
    return { ativo: row.ativo === true, inicio: start, fim: end,
      natalLegadoAte: row.natal_legado_ate === undefined ? start : legacyEnd };
  }
  function active(now = fmBugNow()) { return !!(state?.ativo && state.inicio && now >= state.inicio && now < state.fim); }
  function natal(now = fmBugNow()) {
    // Sem uma agenda validada, uma falha de rede não pode reativar um evento encerrado.
    if (!state) return false;
    // Preserva o Natal já existente antes da primeira abertura do Bug.
    // Depois da abertura, os três temas obedecem ao mesmo encerramento.
    if (state?.natalLegadoAte && now >= state.natalLegadoAte) return active(now);
    return EVENTO_NATAL.ativo;
  }
  function phase(now = fmBugNow()) {
    if (!state) return errorText ? "Agenda indisponível" : "Consultando agenda";
    if (!state?.inicio) return "Não agendado";
    if (!state.ativo) return "Encerrado";
    if (now < state.inicio) return "Agendado";
    return now < state.fim ? "Ativo" : "Encerrado";
  }
  function transition() {
    const key = `${active()}:${natal()}:${state?.inicio || 0}:${state?.fim || 0}:${state?.natalLegadoAte || 0}`;
    if (key === lastKey) return;
    const previous = lastKey;
    lastKey = key;
    if (typeof player !== "undefined" && player && typeof save !== "undefined" && save && typeof recalcImplants === "function") recalcImplants();
    if (typeof MAP !== "undefined" && MAP && typeof syncBossSchedule === "function") syncBossSchedule();
    if (typeof game !== "undefined" && game && typeof expireNatalBoxes === "function") expireNatalBoxes();
    if (previous !== null && typeof game !== "undefined" && game && active())
      game.banner = { text: "EVENTO BUG", sub: "Natal + Halloween + Páscoa · 48 horas · clique no aviso para ver as regras", t: 6500, gold: true };
  }
  async function refresh() {
    if (loading || !db() || !loggedIn()) return false;
    loading = true;
    try {
      const { data, error } = await db().from("fm_evento_bug").select("ativo,inicio,fim,natal_legado_ate").eq("id", true).maybeSingle();
      if (error) throw error;
      state = readState(data);
      errorText = "";
      transition();
      return true;
    } catch (err) {
      errorText = "Não foi possível consultar a agenda do evento.";
      return false;
    } finally { loading = false; lastFetch = Date.now(); }
  }
  async function configure(start, enabled = true) {
    if (!db() || !loggedIn() || !fmCloud.isAdmin()) throw new Error("Somente administradores podem configurar o evento.");
    if (enabled && (!Number.isFinite(start) || start < fmBugNow() - 60000)) throw new Error("Escolha agora ou um horário futuro.");
    const { data, error } = await db().rpc("fm_evento_bug_configurar", { p_inicio: enabled ? new Date(start).toISOString() : null, p_ativo: enabled });
    if (error) throw new Error(error.message || "Não foi possível alterar o evento.");
    state = readState(Array.isArray(data) ? data[0] : data);
    errorText = "";
    transition();
    return state;
  }
  function start() { if (!started) { started = true; refresh(); } }
  function tick() {
    if (started && !loading && Date.now() - lastFetch >= 15000) refresh();
    transition();
  }
  return { start, tick, refresh, configure, active, natal, phase, state: () => state ? { ...state } : null, error: () => errorText };
})();

function fmBugActive(now = fmBugNow()) { return fmEventoBug.active(now); }
function fmNatalActive(now = fmBugNow()) { return fmEventoBug.natal(now); }
function fmHolidayBonus(now = fmBugNow()) {
  const totals = {};
  if (fmNatalActive(now)) for (const key in EVENTO_NATAL.bonus) totals[key] = EVENTO_NATAL.bonus[key];
  if (fmBugActive(now)) for (const event of [EVENTO_HALLOWEEN, EVENTO_PASCOA])
    for (const key in event.bonus) totals[key] = (totals[key] || 0) + event.bonus[key];
  return totals;
}
function fmBugTimeLeft() {
  const left = Math.max(0, (fmEventoBug.state()?.fim || 0) - fmBugNow());
  return `${Math.floor(left / 3600000)}h ${String(Math.floor(left / 60000) % 60).padStart(2, "0")}m`;
}
function fmHolidayLabel() {
  return fmBugActive() ? `★ EVENTO BUG · ${fmBugTimeLeft()} · clique para ver`
    : fmNatalActive() ? "★ EVENTO DE NATAL · BÔNUS PARA TODOS" : "";
}
function fmBugDate(ms) {
  return ms ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(ms) : "Não definido";
}
function fmBugParseDate(text) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})$/.exec(String(text).trim());
  if (!match) return NaN;
  const [, d, m, y, h, min] = match, ms = Date.parse(`${y}-${m}-${d}T${h}:${min}:00-03:00`);
  if (!Number.isFinite(ms)) return NaN;
  const check = new Date(ms - 3 * 3600000);
  return check.getUTCFullYear() === +y && check.getUTCMonth() + 1 === +m && check.getUTCDate() === +d && check.getUTCHours() === +h && check.getUTCMinutes() === +min ? ms : NaN;
}
async function fmBugAdminChange(start, enabled) {
  try { await fmEventoBug.configure(start, enabled); toast(enabled ? "Evento Bug agendado por 48 horas." : "Evento Bug encerrado."); }
  catch (err) { toast(err.message || "Não foi possível alterar o evento."); }
}
function fmBugAdminRows() {
  const s = fmEventoBug.state(), action = (label, fn) => ({ label, val: () => "Abrir", act: (d, how) => { if (how === "enter") fn(); } });
  return [
    { label: "Estado do Evento Bug", val: () => fmEventoBug.phase(), act() {} },
    { label: "Início · horário de Brasília", val: () => fmBugDate(s?.inicio), act() {} },
    { label: "Encerramento · horário de Brasília", val: () => fmBugDate(s?.fim), act() {} },
    { label: "Duração global", val: () => "48 horas", act() {} },
    action("Ver bônus, chefes e implante", () => { game.menu = "evento_bug"; }),
    action("Iniciar Evento Bug agora", () => { if (window.confirm("Iniciar Natal, Halloween e Páscoa juntos por 48 horas para todos os jogadores?")) fmBugAdminChange(fmBugNow(), true); }),
    action("Agendar início", () => admAskText("Início: DD/MM/AAAA HH:mm · Brasília", text => {
      const start = fmBugParseDate(text);
      if (!Number.isFinite(start)) { toast("Data inválida. Use DD/MM/AAAA HH:mm."); return; }
      fmBugAdminChange(start, true);
    })),
    action("Encerrar evento", () => { if (window.confirm("Encerrar os bônus e novos drops do Evento Bug? Os itens já recebidos serão mantidos.")) fmBugAdminChange(null, false); }),
    action("Atualizar agenda", () => fmEventoBug.refresh().then(ok => toast(ok ? "Agenda atualizada." : fmEventoBug.error())))
  ];
}

function drawEventoBug() {
  menuFrame("Evento Bug", `${fmEventoBug.phase()} · Natal + Halloween + Páscoa · ${fmBugActive() ? "Restam " + fmBugTimeLeft() : "Duração: 48 horas"}`);
  const columns = [48, 350, 650];
  [
    ["NATAL", "#e3b45a", ["+100% experiência", "+100% chance de armas e coletes", "+100% dinheiro encontrado", "+30% lugares com saque", "+10% redução de dano"]],
    ["HALLOWEEN", "#ee8f4f", ["+50% experiência", "+50% chance de armas e coletes", "+50% dinheiro encontrado", "+20% lugares com saque", "Horror Cup: chefes de Halloween"]],
    ["PÁSCOA", "#b4d87d", ["+100% experiência", "+100% chance de armas e coletes", "+100% dinheiro encontrado", "+30% lugares com saque", "+10% redução de dano"]]
  ].forEach(([title, color, lines], i) => {
    txt(title, columns[i], 113, 16, color, "left", true);
    lines.forEach((line, j) => txt(line, columns[i], 141 + j * 20, 11, "#e5e0c8", "left", false, 274));
  });
  txt("OVO DO PESADELO · ESPECIAL", 48, 270, 18, "#f04c52", "left", true);
  txt("Atributo", 48, 297, 12, "#a9a58f");
  txt("Inicial", 418, 297, 12, "#ffc88d", "right", true);
  txt("Avançado", 575, 297, 12, "#f04c52", "right", true);
  [["Velocidade", "−12,5%", "−25%"], ["Dano", "−10%", "−20%"], ["Chance de armas e coletes", "+35%", "+70%"], ["Chance de blueprint", "+7,5%", "+15%"], ["Chance de dinheiro", "+50%", "+100%"]]
    .forEach(([label, initial, advanced], i) => { const y = 322 + i * 22; txt(label, 48, y, 12, "#e5e0c8"); txt(initial, 418, y, 12, "#ffc88d", "right"); txt(advanced, 575, y, 12, "#ef9a9a", "right"); });
  txt("CHEFES E MATERIAIS", 650, 270, 16, "#efb484", "left", true);
  ["Páscoa: Wendigo e Hollowhop", "Halloween: Happy Halloween e Caixão", "25% de chance por chefe", "Horror Cup = Halloween", "Pumpkin Head = Páscoa", "Até Laranja: materiais iniciais", "Vermelha em diante: avançados"]
    .forEach((line, i) => txt(line, 650, 298 + i * 20, 11, "#e5e0c8", "left", false, 278));
  txt("Receita de cada versão", 48, 465, 14, "#efb484", "left", true);
  txt("6 Interfaces · 1 Bateria · 5 Placas de circuito · 5 Horror Cups · 5 Pumpkin Heads", 48, 489, 12, "#e5e0c8", "left", false, 850);
  txt("$2.000.000 antes dos descontos · todos os materiais de evento devem ser da mesma faixa", 48, 512, 11, "#a9a58f", "left", false, 850);
  hint("Só um Ovo do Pesadelo equipado por vez · itens recebidos são mantidos após o evento · Esc fecha");
}
