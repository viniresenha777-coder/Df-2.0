"use strict";
// Configuração compartilhada do evento. Calendário, nomes e bônus vêm do servidor;
// a duração inicial é 48 horas e pode ser alterada pelo administrador.
const EVENTO_BUG_DURATION_MS = 48 * 60 * 60 * 1000;
const EVENTO_HALLOWEEN = Object.freeze({ nome: "Halloween", bonus: Object.freeze({ exp: 50, hunter: 50, armorFind: 50, greed: 50, lootSpots: 20 }) });
const EVENTO_PASCOA = Object.freeze({ nome: "Páscoa", bonus: Object.freeze({ exp: 100, hunter: 100, armorFind: 100, greed: 100, lootSpots: 30, thick: 10 }) });
const FM_BUG_THEMES = ["natal", "halloween", "pascoa"];
const FM_BUG_STATS = [
  { key: "exp", label: "experiência", max: 1000 },
  { key: "hunter", label: "chance de achar armas", max: 1000 },
  { key: "armorFind", label: "chance de achar coletes", max: 1000 },
  { key: "greed", label: "dinheiro encontrado", max: 1000 },
  { key: "lootSpots", label: "lugares com saque", max: 100 },
  { key: "thick", label: "redução de dano", max: 95 }
];
function fmBugDefaultThemes() {
  return Object.fromEntries(FM_BUG_THEMES.map((key, i) => {
    const source = [EVENTO_NATAL, EVENTO_HALLOWEEN, EVENTO_PASCOA][i];
    return [key, { nome: ["Natal", "Halloween", "Páscoa"][i],
      bonus: Object.fromEntries(FM_BUG_STATS.map(stat => [stat.key, source.bonus[stat.key] ?? 0])),
      rotulos: Object.fromEntries(FM_BUG_STATS.map(stat => [stat.key, stat.label])) }];
  }));
}
function fmBugName(value, limit) {
  if (typeof value !== "string" || !value.trim() || Array.from(value.trim()).length > limit || /[\u0000-\u001f\u007f-\u009f]/.test(value))
    throw new Error("Informe um nome de 1 a " + limit + " caracteres.");
  return value.trim();
}
function fmBugReadThemes(value) {
  const exact = (obj, keys) => obj && typeof obj === "object" && !Array.isArray(obj) &&
    Object.keys(obj).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(obj, key));
  if (!exact(value, FM_BUG_THEMES)) throw new Error("Configuração dos bônus inválida.");
  const keys = FM_BUG_STATS.map(stat => stat.key), result = {};
  for (const id of FM_BUG_THEMES) {
    const theme = value[id];
    if (!exact(theme, ["nome", "bonus", "rotulos"]) || !exact(theme.bonus, keys) || !exact(theme.rotulos, keys))
      throw new Error("Configuração dos bônus inválida.");
    result[id] = { nome: fmBugName(theme.nome, 28), bonus: {}, rotulos: {} };
    for (const stat of FM_BUG_STATS) {
      const n = theme.bonus[stat.key];
      if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > stat.max || Math.abs(n * 100 - Math.round(n * 100)) > 1e-7)
        throw new Error("Use de 0 a " + stat.max + "% em " + stat.label + ", com até duas casas decimais.");
      result[id].bonus[stat.key] = n;
      result[id].rotulos[stat.key] = fmBugName(theme.rotulos[stat.key], 40);
    }
  }
  return result;
}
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
  let state = null, loading = false, saving = false, started = false, lastFetch = 0, lastKey = null, errorText = "";
  let generation = 0, channel = null, channelClient = null, channelUser = null, refreshAgain = false;
  const db = () => typeof fmCloud !== "undefined" && fmCloud.socialClient ? fmCloud.socialClient() : null;
  const loggedIn = () => typeof fmCloud !== "undefined" && fmCloud.userId && fmCloud.userId();
  function readState(row) {
    if (!row) return null;
    const start = row.inicio ? Date.parse(row.inicio) : 0, end = row.fim ? Date.parse(row.fim) : 0;
    const minutes = row.duracao_minutos ?? EVENTO_BUG_DURATION_MS / 60000;
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 43200 ||
        ((row.ativo === true || row.inicio || row.fim) && (!start || !end || !Number.isFinite(start) || !Number.isFinite(end) || end - start !== minutes * 60000)))
      throw new Error("A duração do evento precisa corresponder ao início e ao encerramento.");
    const legacyEnd = row.natal_legado_ate ? Date.parse(row.natal_legado_ate) : 0;
    if (!Number.isFinite(legacyEnd)) throw new Error("Agenda de Natal inválida.");
    if (row.tem_missao !== undefined && typeof row.tem_missao !== "boolean") throw new Error("Opção de missão inválida.");
    const themes = fmBugReadThemes(row.temas ?? fmBugDefaultThemes());
    const name = fmBugName(row.nome_evento ?? "Evento Bug", 40);
    const missions = row.tem_missao ?? true;
    return { ativo: row.ativo === true, inicio: start, fim: end,
      natalLegadoAte: row.natal_legado_ate === undefined ? start : legacyEnd,
      nome: name, temMissao: missions, duracaoMinutos: minutes, temas: themes,
      revisao: row.atualizado_em || null, configKey: JSON.stringify([name, missions, minutes, themes]) };
  }
  function accept(row) {
    if (!row) throw new Error("Configuração do evento indisponível.");
    const next = readState(row);
    // Uma consulta iniciada antes de outro administrador salvar não pode voltar no tempo.
    if (state?.revisao && next?.revisao && Date.parse(next.revisao) < Date.parse(state.revisao)) return false;
    state = next;
    errorText = "";
    transition();
    return true;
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
    if (!state.ativo) return now < state.fim ? "Desativado" : "Encerrado";
    if (now < state.inicio) return "Agendado";
    return now < state.fim ? "Ativo" : "Encerrado";
  }
  function transition() {
    const key = `${active()}:${natal()}:${state?.inicio || 0}:${state?.fim || 0}:${state?.natalLegadoAte || 0}:${state?.configKey || ""}`;
    if (key === lastKey) return;
    const wasActive = lastKey?.startsWith("true:");
    const previous = lastKey;
    lastKey = key;
    if (typeof player !== "undefined" && player && typeof save !== "undefined" && save && typeof recalcImplants === "function") recalcImplants();
    if (typeof MAP !== "undefined" && MAP && typeof syncBossSchedule === "function") syncBossSchedule();
    if (typeof game !== "undefined" && game && typeof expireNatalBoxes === "function") expireNatalBoxes();
    if (previous !== null && !wasActive && typeof game !== "undefined" && game && active())
      game.banner = { text: state.nome.toLocaleUpperCase("pt-BR"), sub: fmBugDuration(state.duracaoMinutos) + " · clique no aviso para ver as regras", t: 6500, gold: true };
  }
  function subscribe() {
    const client = db(), user = loggedIn();
    if (channel && (client !== channelClient || user !== channelUser)) {
      if (channelClient?.removeChannel) Promise.resolve(channelClient.removeChannel(channel)).catch(() => {});
      channel = channelClient = channelUser = null;
    }
    if (channel || !client?.channel || !user) return;
    try {
      channelClient = client; channelUser = user;
      channel = client.channel("fm-evento-bug-config")
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "fm_evento_bug" }, () => { refresh(); })
        .subscribe(status => { if (status === "SUBSCRIBED") refresh(); });
    } catch (_) { channel = null; }
  }
  async function refresh() {
    if (!db() || !loggedIn()) return false;
    if (loading || saving) { refreshAgain = true; return false; }
    loading = true;
    const ticket = generation;
    try {
      const { data, error } = await db().from("fm_evento_bug").select("ativo,inicio,fim,natal_legado_ate,nome_evento,tem_missao,duracao_minutos,temas,atualizado_em").eq("id", true).maybeSingle();
      if (error) throw error;
      if (ticket !== generation) return false;
      return accept(data);
    } catch (err) {
      if (ticket === generation) errorText = "Não foi possível consultar a configuração do evento.";
      return false;
    } finally {
      loading = false; lastFetch = Date.now();
      if (refreshAgain && !saving) { refreshAgain = false; refresh(); }
    }
  }
  async function update(patch) {
    if (!db() || !loggedIn() || !fmCloud.isAdmin()) throw new Error("Somente administradores podem configurar o evento.");
    if (!state) throw new Error("Aguarde a configuração do evento carregar.");
    if (saving) throw new Error("Aguarde a alteração anterior ser salva.");
    // Validar antes da chamada; 0 é um valor configurado, nunca um pedido de padrão.
    const changes = JSON.parse(JSON.stringify(patch));
    if (Object.prototype.hasOwnProperty.call(changes, "nome_evento")) changes.nome_evento = fmBugName(changes.nome_evento, 40);
    if (Object.prototype.hasOwnProperty.call(changes, "temas")) changes.temas = fmBugReadThemes(changes.temas);
    saving = true; generation++;
    let conflict = false;
    try {
      const { data, error } = await db().rpc("fm_evento_bug_editar", { p_alteracoes: changes, p_revisao: state.revisao });
      if (error) {
        conflict = error.code === "40001";
        throw new Error(conflict ? "Outro administrador alterou o evento. Confira os valores atualizados e tente novamente." : error.message || "Não foi possível salvar o evento.");
      }
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) throw new Error("O servidor não confirmou a alteração.");
      generation++;
      accept(row);
      return snapshot();
    } finally {
      saving = false;
      if (conflict) { generation++; await refresh(); }
      else if (refreshAgain) { refreshAgain = false; refresh(); }
    }
  }
  async function configure(start, enabled = true) {
    if (!db() || !loggedIn() || !fmCloud.isAdmin()) throw new Error("Somente administradores podem configurar o evento.");
    if (enabled && (!Number.isFinite(start) || start < fmBugNow() - 60000)) throw new Error("Escolha agora ou um horário futuro.");
    return update(enabled ? { inicio: new Date(Math.floor(start / 60000) * 60000).toISOString(), ativo: true } : { ativo: false });
  }
  function snapshot() {
    if (!state) return null;
    const { configKey, ...copy } = state;
    return { ...copy, temas: JSON.parse(JSON.stringify(state.temas)) };
  }
  function start() { if (!started) { started = true; subscribe(); refresh(); } }
  function tick() {
    if (started) subscribe();
    if (started && !loading && Date.now() - lastFetch >= 15000) refresh();
    transition();
  }
  return { start, tick, refresh, update, configure, active, natal, phase, state: snapshot,
    missions: () => state?.temMissao === true, saving: () => saving, error: () => errorText };
})();

function fmBugActive(now = fmBugNow()) { return fmEventoBug.active(now); }
function fmNatalActive(now = fmBugNow()) { return fmEventoBug.natal(now); }
function fmBugMissionsEnabled() { return fmEventoBug.missions(); }
function fmBugMissionsActive(now = fmBugNow()) { return fmBugMissionsEnabled() && fmBugActive(now); }
function fmHolidayBonus(now = fmBugNow()) {
  const totals = {};
  const themes = fmEventoBug.state()?.temas;
  if (!themes) return totals;
  if (fmNatalActive(now)) for (const key in themes.natal.bonus) totals[key] = themes.natal.bonus[key];
  if (fmBugActive(now)) for (const id of ["halloween", "pascoa"])
    for (const key in themes[id].bonus) totals[key] = (totals[key] ?? 0) + themes[id].bonus[key];
  return totals;
}
function fmBugTimeLeft() {
  const left = Math.max(0, (fmEventoBug.state()?.fim || 0) - fmBugNow());
  return `${Math.floor(left / 3600000)}h ${String(Math.floor(left / 60000) % 60).padStart(2, "0")}m`;
}
function fmHolidayLabel() {
  const s = fmEventoBug.state();
  return fmBugActive() ? `★ ${s.nome.toLocaleUpperCase("pt-BR")} · ${fmBugTimeLeft()} · clique para ver`
    : fmNatalActive() ? `★ ${s.temas.natal.nome.toLocaleUpperCase("pt-BR")} · BÔNUS PARA TODOS` : "";
}
function fmBugDuration(minutes = fmEventoBug.state()?.duracaoMinutos ?? 2880) {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return (hours ? hours + (hours === 1 ? " hora" : " horas") : "") + (rest ? (hours ? " e " : "") + rest + " min" : "");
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
  try { await fmEventoBug.configure(start, enabled); toast(enabled ? "Evento salvo por " + fmBugDuration() + "." : "Evento encerrado."); }
  catch (err) { toast(err.message || "Não foi possível alterar o evento."); }
}
async function fmBugAdminSave(patch) {
  try { await fmEventoBug.update(patch); toast("Salvo. Configuração aplicada no jogo."); }
  catch (err) { toast(err.message || "Não foi possível salvar. Os valores anteriores foram mantidos."); }
}
function fmBugAdminAsk(label, value, kind, onSave) {
  admAskText(label, onSave, { value: String(value ?? ""), maxLength: kind === "name" ? 40 : 24,
    accept: kind === "date" ? /[0-9/: ]/ : kind === "number" ? /[0-9.,]/ : /[\p{L}\p{N} _.\-/:,+%!?()'’]/u,
    hint: kind === "date" ? "DD/MM/AAAA HH:mm · Brasília · Enter salva · Esc cancela"
      : kind === "number" ? "Digite para substituir · aceita vírgula decimal · Enter salva"
      : "Digite para substituir · Enter salva · Esc cancela" });
}
function fmBugAdminDate(field) {
  const s = fmEventoBug.state();
  if (field === "fim" && !s?.inicio) { toast("Defina o início antes do encerramento."); return; }
  const value = s?.[field] ? fmBugDate(s[field]).replace(",", "") : "";
  fmBugAdminAsk(field === "inicio" ? "Início do evento · Brasília" : "Encerramento do evento · Brasília", value, "date", text => {
    const ms = fmBugParseDate(text);
    if (!Number.isFinite(ms)) { toast("Data inválida. Use DD/MM/AAAA HH:mm."); return; }
    fmBugAdminSave({ [field]: new Date(ms).toISOString() });
  });
}
function fmBugNumber(text, places = 2) {
  const value = String(text).trim();
  const valid = places === 4 ? /^\d+(?:[.,]\d{1,4})?$/ : /^\d+(?:[.,]\d{1,2})?$/;
  return valid.test(value) ? Number(value.replace(",", ".")) : NaN;
}
function fmBugPercent(value) { return (value > 0 ? "+" : "") + value.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%"; }
function fmBugAdminThemeSave(id, section, key, value) {
  const s = fmEventoBug.state();
  if (!s) return;
  if (section === "nome") s.temas[id].nome = value;
  else s.temas[id][section][key] = value;
  fmBugAdminSave({ temas: s.temas });
}
function fmBugAdminRows() {
  const s = fmEventoBug.state();
  const row = (label, value, fn) => ({ label, labelWidth: 500, valueWidth: 300,
    val: () => fmEventoBug.saving() ? "Salvando..." : value,
    act: (d, how) => {
      if (how !== "enter") return;
      if (!s) { toast("Aguarde a configuração carregar ou use Atualizar."); return; }
      if (fmEventoBug.saving()) { toast("Aguarde a alteração anterior."); return; }
      fn();
    } });
  const id = game.admBugTheme;
  if (FM_BUG_THEMES.includes(id) && s) {
    const theme = s.temas[id];
    return [
      row("Voltar à configuração do evento", "Voltar", () => { game.admBugTheme = null; game.ac = 0; }),
      row("Nome do bônus / tema", theme.nome, () => fmBugAdminAsk("Nome do bônus / tema · até 28 caracteres", theme.nome, "name", text => fmBugAdminThemeSave(id, "nome", null, text))),
      ...FM_BUG_STATS.flatMap(stat => [
        row("Percentual · " + stat.label, fmBugPercent(theme.bonus[stat.key]), () => fmBugAdminAsk(stat.label + " · 0 a " + stat.max + "%", theme.bonus[stat.key].toLocaleString("pt-BR", { useGrouping: false }), "number", text => {
          const value = fmBugNumber(text);
          if (!Number.isFinite(value) || value > stat.max) { toast("Use de 0 a " + stat.max + "%, com até duas casas decimais."); return; }
          fmBugAdminThemeSave(id, "bonus", stat.key, value);
        })),
        row("Nome exibido · " + stat.label, theme.rotulos[stat.key], () => fmBugAdminAsk("Nome exibido · " + stat.label, theme.rotulos[stat.key], "name", text => fmBugAdminThemeSave(id, "rotulos", stat.key, text)))
      ]),
      row("Zerar os bônus deste tema", "0%", () => {
        if (!window.confirm("Zerar todos os percentuais de " + theme.nome + "? A alteração vale para todos os jogadores.")) return;
        for (const stat of FM_BUG_STATS) s.temas[id].bonus[stat.key] = 0;
        fmBugAdminSave({ temas: s.temas });
      })
    ];
  }
  return [
    row("Estado do evento · Enter liga / desliga", fmEventoBug.phase(), () => {
      if (s.ativo && s.fim > fmBugNow()) {
        if (window.confirm("Desligar o evento para todos? Os itens já recebidos serão mantidos.")) fmBugAdminSave({ ativo: false });
      } else if (s.inicio && s.fim > fmBugNow()) {
        if (window.confirm("Ativar o evento no período configurado?")) fmBugAdminSave({ ativo: true });
      } else if (window.confirm("Iniciar o evento agora por " + fmBugDuration() + " para todos os jogadores?")) fmBugAdminChange(fmBugNow(), true);
    }),
    row("Início · horário de Brasília", fmBugDate(s?.inicio), () => fmBugAdminDate("inicio")),
    row("Encerramento · horário de Brasília", fmBugDate(s?.fim), () => fmBugAdminDate("fim")),
    row("Duração global", fmBugDuration(s?.duracaoMinutos), () => fmBugAdminAsk("Duração em horas · até 720 horas", (s.duracaoMinutos / 60).toLocaleString("pt-BR", { useGrouping: false, maximumFractionDigits: 4 }), "number", text => {
      const hours = fmBugNumber(text, 4), minutes = Math.round(hours * 60);
      if (!Number.isFinite(hours) || hours > 720 || minutes < 1 || minutes > 43200) { toast("Informe uma duração entre 1 minuto e 720 horas."); return; }
      fmBugAdminSave({ duracao_minutos: minutes });
    })),
    row("Nome do evento", s?.nome || "Carregando...", () => fmBugAdminAsk("Nome do evento · até 40 caracteres", s.nome, "name", text => fmBugAdminSave({ nome_evento: text }))),
    row("Tem missão? · chefes, materiais e receita", s ? (s.temMissao ? "SIM" : "NÃO") : "...", () => fmBugAdminSave({ tem_missao: !s.temMissao })),
    ...FM_BUG_THEMES.map(id => row("Editar bônus · " + (s?.temas[id].nome || id), "Nomes e porcentagens", () => { game.admBugTheme = id; game.ac = 0; })),
    row("Zerar todos os bônus do evento", "Todos em 0%", () => {
      if (!window.confirm("Zerar todos os bônus de todos os temas? Os atributos do evento ficarão em 0% para todos os jogadores.")) return;
      for (const theme of Object.values(s.temas)) for (const stat of FM_BUG_STATS) theme.bonus[stat.key] = 0;
      fmBugAdminSave({ temas: s.temas });
    }),
    row("Ver como aparece no jogo", "Abrir", () => { game.admBugPreview = true; game.menu = "evento_bug"; }),
    { label: "Atualizar configuração", val: () => "Atualizar", act: (d, how) => {
      if (how === "enter") fmEventoBug.refresh().then(ok => toast(ok ? "Configuração atualizada." : fmEventoBug.error() || "Aguarde a consulta em andamento."));
    } }
  ];
}

function drawEventoBug() {
  const s = fmEventoBug.state();
  if (!s) {
    menuFrame("Evento Bug", fmEventoBug.phase());
    txt("Aguardando a configuração do evento.", W / 2, 280, 18, "#e5e0c8", "center");
    hint("A configuração será exibida após a consulta · Esc fecha");
    return;
  }
  const themes = s.temas;
  menuFrame("", fmEventoBug.phase() + " · " + (fmBugActive() ? "Restam " + fmBugTimeLeft() : "Duração: " + fmBugDuration()));
  txt(s?.nome || "Evento Bug", W / 2, 42, 25, "#ffd96a", "center", true, 860);
  const columns = [48, 350, 650];
  FM_BUG_THEMES.forEach((id, i) => {
    const theme = themes[id], color = ["#e3b45a", "#ee8f4f", "#b4d87d"][i];
    txt(theme.nome.toLocaleUpperCase("pt-BR"), columns[i], 113, 16, color, "left", true, 274);
    FM_BUG_STATS.forEach((stat, j) => {
      const value = theme.bonus[stat.key];
      txt(fmBugPercent(value) + " " + theme.rotulos[stat.key], columns[i], 141 + j * 20, 11, value === 0 ? "#9c9b92" : "#e5e0c8", "left", false, 274);
    });
  });
  if (!s?.temMissao) {
    txt("MISSÃO DESATIVADA", W / 2, 310, 20, "#a9a58f", "center", true);
    txt("As duas receitas do Ovo do Pesadelo continuam disponíveis na Oficina com os materiais guardados.", W / 2, 344, 13, "#e5e0c8", "center", false, 850);
    txt("Os bônus acima funcionam conforme o período do evento. Itens já conquistados são mantidos.", W / 2, 374, 12, "#a9a58f", "center", false, 850);
    hint("Valores atualizados automaticamente · Esc fecha");
    return;
  }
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
