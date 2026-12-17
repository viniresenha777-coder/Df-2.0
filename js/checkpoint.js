"use strict";
// =====================================================================
//  Checkpoint: salva TODO o progresso (personagem, mochila, armas,
//  dinheiro, área e posição) por cima do save antigo:
//   · a cada troca de área
//   · a cada 5 segundos de tempo real
//  e avisa no registro de mensagens. No .exe para Windows o save vai
//  para um arquivo no computador; no navegador, para o armazenamento local.
// =====================================================================
const NATIVE = typeof window !== "undefined" && !!window.__FM_NATIVE__;
const CP_EVERY = 5000;
let fmCheckpointBusy = false;
let fmCheckpointAttempt = performance.now();

function storeGet() {
  if (typeof fmCloud !== "undefined" && fmCloud.isActive()) return fmCloud.read();
  if (NATIVE) return window.__FM_SAVE__ || null;
  try { return localStorage.getItem(SAVE_KEY); } catch (error) { return null; }
}
function storeWrite(str) {
  if (typeof fmCloud !== "undefined" && fmCloud.isActive()) return fmCloud.write(str);
  if (NATIVE) {
    if (typeof window.fmSave !== "function") return Promise.reject(new Error("Gravador nativo indisponível."));
    return Promise.resolve().then(() => window.fmSave(str)).then(() => { window.__FM_SAVE__ = str; });
  }
  try {
    localStorage.setItem(SAVE_KEY, str);
    if (localStorage.getItem(SAVE_KEY) !== str) throw new Error("A gravação local não foi confirmada.");
    return Promise.resolve();
  } catch (error) { return Promise.reject(error); }
}

function runSnapshot() {
  if (typeof fmNormalizeInstalledImplants === "function") fmNormalizeInstalledImplants();
  if (typeof fmSaveInventoryLayout === "function") fmSaveInventoryLayout();
  rememberReindeerPositions();
  rememberCapatazPositions();
  const house = game.inside;
  const pos = house ? game.exitPos : player;
  const p = player;
  return {
    v: 1, mv: MAP_VERSION, cx: world.cell.cx, cy: world.cell.cy, x: Math.round(pos.x), y: Math.round(pos.y),
    ...(house ? { interior: { buildingX: house.x, buildingY: house.y, type: house.type,
      outpost: house.outpost ?? null, floor: house.level | 0, x: player.x, y: player.y,
      sealed: fieldShelterActive() } } : {}),
    p: { hp: p.hp, hunger: p.hunger, thirst: p.thirst, stamina: p.stamina, food: p.food, foodQ: p.foodQ, water: p.water, med: p.med,
         anti: p.anti, infect: p.infect || 0, slots: p.slots, pack: p.pack, reserve: p.reserve, tokenAmmo: p.tokenAmmo, bag: p.bag, cur: p.cur },
    g: { money: game.money, clock: game.clock, kills: game.kills, best: game.best, time: game.time },
    map: typeof MAP !== "undefined" && MAP ? {
      outposts: OUTPOSTS.map(({ cx, cy }) => cellCode(cx, cy)),
      // Serralume keeps its sectors outside the original map grid.
      cells: allCells().concat([...serralumeParts.values()].filter(cell =>
        cell.visited || cell.w || cell._savedLoot || cell._savedIn
      )).map((cell) => ({
        cx: cell.cx, cy: cell.cy, layout: cell._legacyHospitalLoot ? undefined : cell.layout,
        ...(cell.bossEncounter && (cell.bossXp || cell.bossHp || cell.bossLifeId || cell.reindeer || cell.capatazes || cell.bossRespawnAt || cell.cleared) ? {
          bossEncounter: cell.bossEncounter, bossXp: cell.bossXp, bossHp: cell.bossHp, bossLifeId: cell.bossLifeId, reindeer: cell.reindeer, capatazes: cell.capatazes,
          bossRespawnAt: cell.bossRespawnAt, cleared: cell.cleared
        } : {}),
        leftAt: cell.leftAt, visited: !!cell.visited,
        loot: cell.w ? cell.w.lootList.map((it) => it.opened ? Math.max(1, Math.round(it.openedAt || 0)) : null) : cell._savedLoot || null,
        ins: cell.w ? insideLootState(cell.w) : cell._savedIn || null
      }))
    } : null
  };
}
function grantMarcosMinigunToBackpack() {
  if (!canUseMarcosMinigun() || save.stats.minigunInfernalDuplaGranted ||
      !save.name || !save.prof || !player || packUsed() >= packCapacity()) return false;
  const id = "minigun_inf_dupla";
  const alreadyOwned = [...player.slots, ...player.pack, ...save.vault].some(item => item?.id === id);
  if (!alreadyOwned) player.pack.push({ ...newInst(id), semTroca:true });
  save.stats.minigunInfernalDuplaGranted = 1;
  if (!alreadyOwned) toast("Minigun Vulcão Gêmeo adicionada à mochila.");
  return true;
}
function checkpoint(reason) {
  if (!game || game.over || game.quitting || game.marketBusy || !save.name || !save.prof || !world) return Promise.resolve(false);
  let payload;
  try {
    grantMarcosMinigunToBackpack();
    save.run = runSnapshot();
    save.checkpointReason = String(reason || 'ação');
    payload = JSON.stringify(save);
  } catch (error) {
    console.error("Erro ao preparar checkpoint:", error);
    toast("ERRO: não foi possível preparar seu progresso.");
    return Promise.resolve(false);
  }
  game.cpT = 0; // evita salvar novamente enquanto uma gravação está pendente
  return storeWrite(payload).then(() => {
    game.lastSave = performance.now();
    // salvamento silencioso (sem aviso a cada minuto); só os erros aparecem na tela
    return true;
  }).catch((error) => {
    console.error("Erro ao gravar checkpoint:", error);
    toast("ERRO AO SALVAR: " + (error.message || "sem resposta do servidor"));
    return false;
  });
}
// O jogador permanece pausado enquanto o save remoto é confirmado.
function manualSave() {
  if (!game || game.savingExit) return;
  checkpoint("manual").then(ok => {
    if (ok) toast("Progresso salvo às " + new Date((typeof fmCloud !== "undefined" && fmCloud.lastConfirmedAt?.()) || Date.now()).toLocaleTimeString("pt-BR"));
  });
}
async function saveAndQuit() {
  if (!game || game.quitting || game.savingExit) return;
  game.savingExit = true;
  const ok = await checkpoint("saindo do jogo");
  if (!ok) { game.savingExit = false; game.paused = true; return; }
  try {
    if (NATIVE && typeof window.fmQuit === "function") {
      game.quitting = true;
      setTimeout(() => window.fmQuit(), 150);
    } else {
      if (typeof fmGifts !== "undefined") fmGifts.stop();
      if (typeof fmSocial !== "undefined") await fmSocial.stop();
      if (typeof fmCloud !== "undefined" && fmCloud.isActive()) await fmCloud.logout();
      game.quitting = true;
      // Abas abertas pelo próprio jogador não podem ser fechadas por JavaScript.
      // Retornar ao login equivale a "sair" sem perder o progresso.
      window.location.replace(window.location.pathname);
    }
  } catch (error) {
    game.quitting = false;
    game.savingExit = false;
    game.paused = true;
    console.error("Erro ao sair da conta:", error);
    toast("Partida salva, mas não foi possível encerrar a sessão: " + (error.message || "erro de conexão"));
  }
}
function drawQuitScreen() {
  ctx.fillStyle = "rgba(6,7,5,0.94)"; ctx.fillRect(0, 0, W, H);
  txt("Progresso salvo", W / 2, H / 2 - 40, 40, "#f2eedc", "center", true);
  txt(NATIVE ? "Fechando jogo..." : "Voltando à tela de login...", W / 2, H / 2, 16, "#a9a58f", "center");
}

// Save retained possessions immediately, before the player presses Enter or reloads.
function recordDeath() {
  if (game.over) return;
  const carried = Math.max(0, game.money);
  game.money = Math.min(carried, cashProtection());
  game.lost = carried - game.money;
  player.hp = 0; game.over = true; mouse.down = false;
  stat("deaths");
  const r = runSnapshot();
  r.respawn = true;
  delete r.interior;
  // Recovery restores health; inventory quantities and loaded ammo stay unchanged.
  r.p.hp = player.maxHp;
  r.p.hunger = 100; r.p.thirst = 100; r.p.stamina = 100; r.p.infect = 0;
  save.run = r;
  return storeWrite(JSON.stringify(save)).catch((error) => {
    console.error("Erro ao salvar os itens após morte:", error);
    toast("Não foi possível salvar o renascimento. Tente novamente ao voltar à base.");
  });
}
function respawnPlayer() {
  resetGame();
  restoreRun();
}

function movedOutpostCells(map) {
  const cells = new Set();
  for (const { id, cx, cy } of OUTPOSTS) {
    const current = cellCode(cx, cy);
    const old = map.outposts?.[id] ?? LEGACY_OUTPOST_CODES[id] ?? current;
    if (old !== current) { cells.add(old); cells.add(current); }
  }
  return cells;
}

function restoreRun() {
  const r = save.run;
  if (!r || r.v !== 1) return;
  try {
    // grade nova (mapa maior): o que foi salvo na grade antiga não vale mais; você volta ao Refúgio
    const sameMap = r.mv === MAP_VERSION;
    if (sameMap && r.map && Array.isArray(r.map.cells) && MAP) {
      const movedBases = movedOutpostCells(r.map);
      for (const previous of r.map.cells) {
        if (!previous || !Number.isInteger(previous.cx) || !Number.isInteger(previous.cy)) continue;
        const cell = cellAt(previous.cx, previous.cy);
        if (!cell) continue;
        if (cell.bossEncounter && previous.bossEncounter === cell.bossEncounter) {
          cell.bossXp = previous.bossXp ? cleanBossXp(previous.bossXp) : null;
          if (cell.boss === "renas_natal") cell.reindeer = cleanReindeerStates(previous.reindeer, cell.zone);
          if (cell.boss === "capataz") cell.capatazes = cleanCapatazStates(previous.capatazes, cell.zone);
          cell.bossHp = Number.isFinite(previous.bossHp) && previous.bossHp > 0 ? previous.bossHp : null;
          cell.bossLifeId = typeof previous.bossLifeId === "string" && previous.bossLifeId.length === 36 ? previous.bossLifeId : null;
          cell.bossRespawnAt = Number.isFinite(previous.bossRespawnAt) ? Math.max(0, previous.bossRespawnAt) : 0;
          cell.cleared = !!previous.cleared;
        }
        cell.leftAt = Number.isFinite(previous.leftAt) ? previous.leftAt : -1e9;
        cell.visited = !!previous.visited;
        // Os pontos de saque são indexados pela ordem da planta de cada área.
        const legacyHospitalLoot = cell.layout === "hospital-cinza" && previous.layout == null;
        if (!movedBases.has(cell.code) && (previous.layout === cell.layout || legacyHospitalLoot)) {
          cell._legacyHospitalLoot = legacyHospitalLoot;
          cell._savedLoot = Array.isArray(previous.loot) ? previous.loot.slice() : null;
          cell._savedIn = previous.ins && typeof previous.ins === "object" ? previous.ins : null;
        }
      }
      const deerByTier = new Map(bossCells().filter(cell => cell.boss === "renas_natal").map(cell => [cell.tier, cell]));
      for (const santa of bossCells()) {
        if (santa.boss !== "santa_natal" || !santa.bossXp) continue;
        const deer = deerByTier.get(santa.tier);
        if (!deer) continue;
        for (const key of REINDEER_KEYS) {
          if (santa.bossXp[key] == null) continue;
          const progress = deer.bossXp ??= {};
          progress[key] = Math.min(progress[key] ?? 1, santa.bossXp[key]);
          delete santa.bossXp[key];
        }
      }
    }
    const p = r.p;
    for (const k of ["hunger", "thirst", "stamina", "food", "water", "med", "anti", "infect", "cur"]) if (typeof p[k] === "number") player[k] = p[k];
    if (p.foodQ) player.foodQ = Object.assign({ podre: 0, comum: 0, fresca: 0 }, p.foodQ);
    if (Array.isArray(p.slots)) player.slots = p.slots.map((it) => (it && validItem(it) ? it : null)).slice(0, SLOT_N);
    while (player.slots.length < SLOT_N) player.slots.push(null);
    if (Array.isArray(p.pack)) player.pack = p.pack.filter(validItem).slice(0, PACK_MAX);
    if (p.reserve) for (const t in AMMO) player.reserve[t] = Math.max(0, p.reserve[t] | 0);
    for (const t in AMMO) {
      // Saves anteriores misturavam munição comum e do token na mesma reserva.
      const bound = p.tokenAmmo ? p.tokenAmmo[t] | 0 : save.shopFreeUntil > 0 ? player.reserve[t] : 0;
      player.tokenAmmo[t] = clamp(bound, 0, player.reserve[t]);
    }
    if (Array.isArray(p.bag)) player.bag = p.bag.map(cleanImplant).filter(Boolean);
    recalcImplants();
    player.hp = Math.max(1, Math.min(player.maxHp, p.hp || player.maxHp));
    game.money = r.g.money | 0; game.clock = r.g.clock || game.clock; game.kills = r.g.kills | 0; game.best = r.g.best | 0; if (Number.isFinite(r.g.time)) game.time = Math.max(0, r.g.time);
    const outpost = r.respawn ? save.respawnOutpost : r.interior?.outpost;
    const base = Number.isInteger(outpost) && save.outposts[outpost] ? opCell(outpost) : null;
    const c = cellAt(r.cx, r.cy);
    if (r.respawn && base && !(base.tier === 8 && player.level < GRAY_LEVEL)) {
      game.restoring = true;
      gotoCell(base, (wd) => doorFront(wd.outposts[outpost]));
      enterHouse(world.outposts[outpost]);
      game.restoring = false;
    } else if (sameMap && !r.respawn && base && base !== c && !(base.tier === 8 && player.level < GRAY_LEVEL)) {
      game.restoring = true;
      gotoCell(base, (wd) => doorFront(wd.outposts[outpost]));
      restoreInteriorPosition(r.interior);
      game.restoring = false;
    } else if (sameMap && !r.respawn && c && !(c.tier === 8 && player.level < GRAY_LEVEL)) {
      game.restoring = true;
      gotoCell(c, { x: r.x, y: r.y });
      if (r.interior) restoreInteriorPosition(r.interior);
      game.restoring = false;
    }
    game.snapCam = true;
    toast(r.respawn ? "Você voltou ao Refúgio com seus equipamentos e itens." : "Progresso carregado do último checkpoint");
    if (r.respawn) checkpoint("renascimento");
  } catch (e) { save.run = null; game.restoring = false; }
}
function checkpointTick(dt) {
  if (!game || game.over) return;
  const now = performance.now();
  if (now - Math.max(fmCheckpointAttempt, game.lastSave || 0) >= CP_EVERY && !fmCheckpointBusy) {
    fmCheckpointAttempt = now;
    fmCheckpointBusy = true;
    checkpoint("automático").finally(() => { fmCheckpointBusy = false; });
  }
}

document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") checkpoint("aba oculta"); });
window.addEventListener("pagehide", () => checkpoint("saída da página"));

// Compras e resgates do Passe usam o checkpoint e a revisão da partida aberta.
if (typeof BroadcastChannel === "function") {
  const fmPassChannel = new BroadcastChannel("fm-passe-operacao");
  fmPassChannel.addEventListener("message", async ({ data }) => {
    if (!["consulta", "compra", "resgate", "giro"].includes(data?.tipo) || typeof fmCloud === "undefined" ||
        !fmCloud.isActive()) return;
    const { id, tipo, aba, temporada, passe, etapa, calibre, preco, moeda, operacao } = data;
    const conta = fmCloud.userId();
    if (aba ? aba !== sessionStorage.getItem("fm-aba") : data.conta !== conta) return;
    if (data.conta && data.conta !== conta) return;
    const responder = detalhe => fmPassChannel.postMessage({ id, tipo: "resposta", ...detalhe });
    if (tipo === "consulta") {
      try {
        const db = fmCloud.socialClient();
        const [progresso, compras] = await Promise.all([
          db.rpc("fm_passe_abates_confirmados"), db.rpc("fm_passe_situacao_compra"),
        ]);
        if (fmCloud.userId() !== conta || progresso.error || !progresso.data)
          throw new Error("Não foi possível consultar a conta da partida.");
        const recompensas = progresso.data.ativa
          ? await db.rpc("fm_passe_situacao_recompensas", { p_temporada: progresso.data.temporada })
          : null;
        if (fmCloud.userId() !== conta) return;
        responder({ resultado: { conta, progresso: progresso.data, compras: compras.data, recompensas: recompensas?.data } });
      } catch (erro) {
        responder({ erro: erro.message });
      }
      return;
    }
    if (!game || !world || game.over || game.quitting || game.savingExit ||
        game.marketBusy || game.updateSaving || game.trans) {
      responder({ erro: "Aguarde a partida estabilizar para usar o passe." });
      return;
    }
    const gravacao = checkpoint("operação do passe");
    game.marketBusy = true;
    game.updateSaving = true;
    try {
      if (!await gravacao) throw new Error("O checkpoint não foi confirmado. Tente novamente após salvar.");
      const resultado = await fmCloud.passOperation(tipo, {
        ...(tipo === "compra"
          ? { p_passe: passe, p_preco: preco, p_moeda: moeda }
          : tipo === "giro" ? { p_temporada: temporada, p_operacao: operacao }
          : { p_temporada: temporada, p_passe: passe, p_etapa: etapa,
              p_calibre: etapa === 8 || etapa === 18 ? "mochila_por_exemplar"
                : temporada === 1 && passe === "black" && etapa === 5 ? "colete_corrupted" : calibre }),
      }, (progresso, compra) => {
        save.credits = progresso.credits;
        if (compra) {
          const anterior = game.money;
          game.money = progresso.run.g.money;
          if (anterior !== game.money) logMoney("Passe de Sobrevivência", "Compra", game.money - anterior);
          return;
        }
        game.money = progresso.run.g.money;
        save.companionRobots = progresso.companionRobots;
        game.syncPassRobots?.(progresso.companionRobots);
        const { reserve, pack, med, bag } = progresso.run.p;
        Object.assign(player, { reserve, pack, med, bag });
        save.run = progresso.run;
        save.giftVests = progresso.giftVests || {};
        save.clothesOwned = progresso.clothesOwned || {};
        save.passBackpacks = progresso.passBackpacks || {};
      });
      responder({ resultado });
    } catch (erro) {
      responder({ erro: erro.message });
    } finally {
      game.marketBusy = false;
      game.updateSaving = false;
    }
  });
}

