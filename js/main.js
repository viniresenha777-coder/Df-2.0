"use strict";
// =====================================================================
//  Principal: estado, controles, atualização e laço do jogo
// =====================================================================
const canvas = document.getElementById("game");
const FM_AIM_COLORS = [
  ["Verde", "#4dff22"], ["Azul", "#22caff"], ["Roxo", "#d875ff"],
  ["Vermelho", "#ff3c46"], ["Branco", "#ffffff"]
];
let appliedAimColor = -1;
function syncAimCursor() {
  const color = save.aimColor || 0;
  if (appliedAimColor === color) return;
  const image = document.createElement("canvas");
  image.width = image.height = 25;
  const pen = image.getContext("2d");
  pen.beginPath();
  for (const [x, y, dx, dy] of [[2,12,6,0],[16,12,6,0],[12,2,0,6],[12,16,0,6]]) {
    pen.moveTo(x + .5, y + .5);
    pen.lineTo(x + dx + .5, y + dy + .5);
  }
  pen.strokeStyle = "#111";
  pen.lineWidth = 5;
  pen.stroke();
  pen.strokeStyle = FM_AIM_COLORS[color][1];
  pen.lineWidth = 2;
  pen.stroke();
  canvas.style.cursor = `url("${image.toDataURL()}") 12 12, crosshair`;
  appliedAimColor = color;
}
function cycleAimColor() {
  save.aimColor = ((save.aimColor || 0) + 1) % FM_AIM_COLORS.length;
  syncAimCursor();
  persist();
}
const mainCtx = canvas.getContext("2d");
let ctx = mainCtx; // troca para a tela escondida da cena quando o WebGL está ligado
let DPR = 1;
const keys = {};
const mouse = { x: W / 2, y: H / 2, down: false };
const cam = { x: 0, y: 0 };
let player, bullets, zombies, game;

// Câmera mais próxima (estilo Dead Frontier): enquanto o mundo é desenhado, a "tela" vira a área
// vista (VIEW_W x VIEW_H) e o DPR cresce na mesma proporção, então os mesmos pixels mostram menos mundo
// com mais detalhe. HUD e menus continuam em UI_W x UI_H.
function withView(fn) {
  const w = W, h = H, d = DPR;
  W = VIEW_W; H = VIEW_H; DPR = d * VIEW_ZOOM;
  try { return fn(); } finally { W = w; H = h; DPR = d; }
}
// mouse em coordenadas do mundo visível (a tela mostra VIEW_W x VIEW_H)
function viewMouseX() { return mouse.x / VIEW_ZOOM; }
function viewMouseY() { return mouse.y / VIEW_ZOOM; }
// Nitidez: o jogo desenha no tamanho em que aparece na tela (lógica 960x600 x escala da janela x densidade
// do monitor). Antes desenhava em 960x600 e o navegador esticava ~2x num monitor Full HD, deixando tudo borrado.
// Teto de densidade para não pesar: gráficos simples 1,5x; normal 3x.
function fitCanvas() {
  const s = Math.max(0.3, Math.min((window.innerWidth - 36) / W, (window.innerHeight - 70) / H));
  const cssW = Math.floor(W * s), cssH = Math.floor(H * s);
  const cap = save && save.gfx === 0 ? 1.5 : 3;
  DPR = Math.max(1, Math.min(cap, (window.devicePixelRatio || 1) * cssW / W));
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = cssW + "px";
  canvas.style.height = cssH + "px";
  canvas.getContext("2d").imageSmoothingQuality = "high";   // trocar o tamanho do canvas zera essa opção
  if (typeof gfxResize === "function") gfxResize();
}

function toast(text) {
  game.msg = text; game.msgT = 2800;
  // também vai para o registro de mensagens (canto de baixo à direita)
  game.log = game.log || [];
  const last = game.log[game.log.length - 1];
  if (last && last.text === text && performance.now() - last.real < 1500) { last.real = performance.now(); return; }
  game.log.push({ text, real: performance.now(), at: game.time });
  if (game.log.length > 12) game.log.shift();
}

function resetGame() {
  player = {
    x: 0, y: 0, r: 14, speed: 1.95, walk: 0, moving: false, flashlightOn: false, flashT: 0, reloadMax: 1,
    hp: 100, maxHp: 100, angle: -Math.PI / 2, level: save.char.level, xp: save.char.xp, points: save.char.points, wpoints: save.char.wpoints,
    weaponPointDebt: save.char.weaponPointDebt || 0, attrs: save.char.attrs, bag: [], fx: {},
    stamina: 100, exhausted: false, hunger: 100, thirst: 100, food: 1, foodQ: { podre: 0, comum: 1, fresca: 0 }, water: 1, med: 0, infect: 0, anti: 0,
    slots: [newInst("pistola"), newInst("faca"), null], pack: [],
    tokenAmmo: {},
    reserve: Object.fromEntries(Object.keys(AMMO).map((t) => [t, t === "9mm" ? 30 : 0])),
    cur: 0, reloading: 0, cooldown: 0, heat: 0, spin: 0, overheat: 0,
    glockMode: "single", glockBurstLeft: 0, glockBurstInst: null, passSingle: false, passBurst: null
  };
  recalcImplants(); player.hp = player.maxHp;
  bullets = []; zombies = [];
  game = {
    over: false, shop: false, menu: null, input: null, tab: 0, cur: 0, board: [], atBase: false, floats: [], parts: [], spits: [],
    stock: makeStock(), pings: [], lost: 0, inside: null, exitPos: null, area: 0, best: 0, score: 0, money: 0, kills: 0,
    spawnTimer: 5000, rowTimer: 0, msg: "", msgT: 0, slash: 0, slashT: 0, slashR: 60, slashA: 0.9,
    time: 0, clock: 8 * 60, shake: 0, hurtT: 0, gasDamageT: 0, banner: null, at: 0, ac: 0, snapCam: true,
    flashes: [], clicks: [], found: null, foundSrc: "", paused: false, inv: { sel: 0 },
    vside: 0, vcur: 0, ctab: 0, ccur: 0, cstat: 0,
    airdrops: [], horde: null, evAir: 150000, evHorde: 240000, objT: 0, lastHour: null, otab: 0, oscroll: 0, objDirty: false,
    search: null, hub: false, escort: null, pcur: 0, hazards: [], smoke: [], fuses: [], killSrc: null, trans: null, edgeT: 0, mapSel: null
  };
  world = makeWorld(20261113);
  const f = doorFront(world.outposts[0]);
  player.x = f.x; player.y = f.y;
  game.exitPos = { x: f.x, y: f.y };
  game.board = [];
  manageRows();
  if (!save.name) openNameScreen(false); // personagem novo: primeiro o nome, depois a profissão
  else if (!save.prof) game.menu = "prof";
  game.banner = { text: "Fronteira Morta", sub: "Refúgio · entre (E) para oficina, banco, clínica e missões · I abre Mensagens", t: 4200, gold: true };
}


// devolve todos os pontos investidos em atributos e proficiências (cartão ou créditos)
function resetAttrsCore(reason) {
  game.statBase = null;   // depois do reset, a nova distribuição começa do zero (pendente até confirmar)
  let normal = 0, weapons = 0;
  ATTRS.forEach(a => {
    const invested = Math.max(0, Math.round((player.attrs[a.id] || a.start) - a.start));
    if (WEAPON_SKILL_IDS.includes(a.id)) weapons += invested;
    else normal += invested;
    player.attrs[a.id] = a.start;
  });
  player.points += normal;
  creditWeaponPoints(weapons);
  recalcImplants();
  player.hp = Math.min(player.hp, player.maxHp);
  syncChar();
  checkpoint(reason);
  game.menu = "stats"; game.stab = 0; game.cur = 0;
  toast("Atributos resetados! Redistribua seus pontos.");
}
function useResetStatsCard() {
  if (!atBase()) { toast("Só dá para resetar atributos dentro da base"); return; }
  const it = player.pack.find(x => x && x.kind === "mat" && x.id === "reset_stats" && x.qty > 0);
  if (!it) { toast("Você não possui um cartão de reset."); return; }
  it.qty--;
  if (!it.qty) player.pack.splice(player.pack.indexOf(it), 1);
  resetAttrsCore("uso do cartão de reset de stats");
}
// Reset de atributos: o primeiro é grátis; depois, 1 reset grátis por mês (não acumula) e os outros custam 100 créditos.
const RESET_STATS_CREDITS = 100, RESET_FREE_MS = 30 * 24 * 3600e3;
function resetIsFree() { const t = Number(save.resetFreeAt) || 0; return !t || Date.now() - t >= RESET_FREE_MS; }
function resetStatsCost() { return resetIsFree() ? 0 : RESET_STATS_CREDITS; }
function resetStatsLabel() { return resetIsFree() ? "grátis" : RESET_STATS_CREDITS + " créditos"; }
// quando volta a ter reset grátis (texto curto, ex.: "em 12 dias")
function resetFreeIn() {
  if (resetIsFree()) return "disponível agora";
  const d = Math.ceil((Number(save.resetFreeAt) + RESET_FREE_MS - Date.now()) / 86400e3);
  return d <= 1 ? "amanhã" : `em ${d} dias`;
}
function resetStatsWithCredits() {
  if (!atBase()) { toast("Só dá para resetar atributos dentro da base"); return; }
  if (resetIsFree()) save.resetFreeAt = Date.now();
  else {
    if (save.credits < RESET_STATS_CREDITS) { toast(`Precisa de ${RESET_STATS_CREDITS} créditos (o próximo reset grátis vem ${resetFreeIn()})`); return; }
    save.credits -= RESET_STATS_CREDITS;
  }
  persist();
  resetAttrsCore("reset de atributos");
}

// Token da Loja: a Loja da base fica de graça por 1 dia (soma, se já estiver ativo).
function useTokenLoja(selected) {
  const it = selected || player.pack.find(x => x && x.kind === "mat" && x.id === "token_loja" && x.qty > 0);
  if (!it || !player.pack.includes(it) || it.id !== "token_loja" || it.qty < 1) { toast("Você não possui um Token da Loja."); return; }
  if (!fmGifts.ready(it, () => useTokenLoja(it))) return;
  save.collectionShopTokenFound = true;
  it.qty--;
  if (!it.qty) player.pack.splice(player.pack.indexOf(it), 1);
  save.shopFreeUntil = it.validadeDias ? Math.max(save.shopFreeUntil || 0, it.expiraEm) : Math.max(Date.now(), Number(save.shopFreeUntil) || 0) + TOKEN_LOJA_MS;
  checkpoint("Token da Loja ativado");
  sfx.level();
  toast("Token da Loja ativado: a Loja da base está de graça até " + new Date(save.shopFreeUntil).toLocaleString("pt-BR"));
}
// Consumo da Trindade: 100 anos de calendário desde a ativação.
function useTrindadeItem(selected) {
  const it = selected || player.pack.find(x => x && x.kind === "mat" && x.id === "trindade_eterna" && x.qty > 0);
  if (!it || !player.pack.includes(it) || it.id !== "trindade_eterna" || it.qty < 1) { toast("Você não possui uma Trindade."); return; }
  if (!fmGifts.ready(it, () => useTrindadeItem(it))) return;
  const exp = new Date(Math.max(Date.now(), Number(save.trindadeUntil) || 0));
  if (it.validadeDias) exp.setTime(Math.max(save.trindadeUntil || 0, it.expiraEm));
  else exp.setUTCFullYear(exp.getUTCFullYear() + 100);
  if (!Number.isFinite(exp.getTime())) { toast("Erro ao calcular validade."); return; }
  it.qty--;
  if (!it.qty) player.pack.splice(player.pack.indexOf(it), 1);
  save.trindadeUntil = exp.getTime();
  checkpoint("uso da Trindade");
  toast("Trindade ativa até " + exp.toLocaleString("pt-BR"));
}
// ---------- Controles ----------
function audioStart() {
  sndInit();
  if (SND.ac) {
    musicSetOn(save.music);
    musicStart();
    fmAudioAssetsStart(); // efeitos sonoros militares e zumbis, carregados sob demanda
    fmAmbientStart(); // trilha do ZIP Ambiente sond, só após gesto do jogador
  }
}
window.addEventListener("keydown", (e) => {
  audioStart();
  const k = e.key.toLowerCase();
  if (game) game.rawKey = e.key;
  if (typeof fmChat !== "undefined" && fmChat.typing()) return;   // digitando no chat: o jogo não recebe as teclas
  if (typeof fmBugs !== "undefined" && fmBugs.isOpen()) return;  // escrevendo um relatório de bug
  if (typeof fmPagamento !== "undefined" && fmPagamento.isOpen()) return;  // tela de compra de créditos aberta
  if (marketSearchKey(e)) return;
  if (["tab", " ", "arrowup", "arrowdown", "arrowleft", "arrowright", "backspace", "f2"].includes(k)) e.preventDefault();
  if (game.trans) return;
  keys[k] = true;
  if (e.repeat && (!game.menu || (k === "enter" && game.menu === "pack"))) return;
  if (game.marketBusy || game.updateSaving) return;
  if (k === "f2") { toggleAdmin(); return; }
  if (game.over) { if (k === "enter") respawnPlayer(); return; }
  if (game.quitting) return;
  if ((game.menu === "pack" || game.menu === "stash") && k === "control") {
    if (!e.repeat) {
      if (game.menu === "pack") toggleInventorySaleLock();
      else if (!game.fmStashDrag) {
        const entry = fmStashLockEntry(fmStashCellAt(mouse.x, mouse.y));
        if (entry) toggleInventorySaleLock(entry);
      }
    }
    return;
  }
  if (game.menu === "pack" && game.found) { menuKey(k); return; } // mochila sobre loot: preserva a oferta
  if (game.found) { foundKey(k); return; }
  if (game.menu) { menuKey(k); return; }
  if (game.shop) { creditShopKey(k); return; }
  if (k === "enter" && !game.paused && typeof fmChat !== "undefined") { fmChat.open(); return; }   // chat global
  if (game.hub && (k === "escape" || k === "e")) { leaveHouse(); return; }
  // Atalhos do jogo: só andar, correr, mirar, trocar arma, recarregar, usar (E), mochila (B), mapa (M), cidade (N),
  // Esc e Enter (chat). Comer, beber, kit, antibiótico, atributos, objetivos, amigos, mensagens, música, som e
  // a biblioteca de armas ficam como botões no menu do Esc.
  if (game.hub && k === "r") return;
  if (game.paused) {
    if (k === "escape" && game.settingsOpen) {
      game.settingsOpen = false; game.settingsDrag = null;
    } else if (k === "escape") togglePause();
    return;
  }
  if (k === "escape" && game.sectorMap) { game.sectorMap = false; return; }
  // Esc (menu) e B (mochila) não abrem na hora fora da base: contagem de 7 a 0 com o jogo correndo.
  // Apertar Esc ou B de novo durante a contagem cancela. Administrador abre na hora.
  if (k === "escape" || k === "b") {
    if (game.openWait) { game.openWait = null; toast("Cancelado"); return; }
    const kind = k === "b" ? "pack" : "pause";
    if (atBase() || canUseAdmin()) openWaitDone(kind); else game.openWait = { kind, t: OPEN_WAIT_MS };
    return;
  }
  if (k === "f" && fieldShelterKey()) return;
  if (k === "k" && !game.hub) { toggleFlashlight(); return; }
  if (k === "q" && !game.hub && curW().id === "escopeta_mt30") {
    if (e.repeat || game.paused || game.trans) return;
    player.mt30Focused = !player.mt30Focused;
    toast(player.mt30Focused ? "MT 30 · Tiro concentrado" : "MT 30 · Tiro espalhado");
    return;
  }
  if (k === "q" && !game.hub && curW().id === "glock") {
    player.glockMode = player.glockMode === "single" ? "burst" : "single";
    player.glockBurstLeft = 0;
    toast(`Glock 18 · ${player.glockMode === "burst" ? "RAJADA DE 3 TIROS" : "TIRO ÚNICO"} (Q para alternar)`);
    return;
  }
  if (k === "q" && !game.hub && curW().passOnly && curW().burst) {
    if (e.repeat) return;
    player.passSingle = !player.passSingle;
    player.passBurst = null;
    toast(`Empaladora RR-10 · ${player.passSingle ? "Tiro único" : "Rajada de 4 flechas"} · Q para alternar`);
    return;
  }
  if (k === "n") { game.menu = "map"; game.mapAsk = null; game.mapSel = { cx: world.cell.cx, cy: world.cell.cy }; return; }
  const n = k === "0" ? 10 : parseInt(k, 10);
  if (k === "r") startReload();
  else if (k === "e") interact();
  else if (k === "m") { game.sectorMap = !game.sectorMap; }
  else if (n >= 1 && n <= SLOT_N) selectWeapon(n - 1);
});
window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
window.addEventListener("blur", () => {
  for (const k in keys) keys[k] = false;
  mouse.down = false;
  game.fmStashDrag = null;
});
canvas.addEventListener("mousemove", (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * (W / r.width);
  mouse.y = (e.clientY - r.top) * (H / r.height);
  if (game.menu === "pack") invMouseMove(mouse.x, mouse.y);
  if (game.menu === "stash" && game.fmStashDrag) {
    if (e.buttons & 1) fmStashMouseMove(mouse.x, mouse.y);
    else game.fmStashDrag = null;
  }
  if (game.paused && game.settingsOpen && game.settingsDrag) pauseSettingsDrag(mouse.x);
  portraitMouseMove(mouse.x);
});
let previewGrenadeNext = 0, previewGrenadeHeld = null;
window.addEventListener("blur", () => { previewGrenadeHeld = null; });
window.addEventListener("mouseup", e => { if (e.button === 2) previewGrenadeHeld = null; });
function firePreviewMinigunGrenade() {
  if (curInst()?.id !== "minigun_inf_dupla" || game.menu || game.found || game.shop || game.paused || game.over || game.hub ||
      game.quitting || game.trans || game.updateSaving || game.inside || inSafe()) return;
  if (!canUse(curW())) { toast("Arma indisponível para esta conta"); return; }
  const now = performance.now();
  if (now < previewGrenadeNext) return;
  const weapon = curInst();
  const infinite = hasInfiniteVulcaoGrenades(weapon);
  if (!infinite && !(player.reserve.granada > 0)) { toast("Sem granadas na mochila"); return; }
  const launcher = WDEF.lancador;
  const angle = player.gunAngle ?? player.angle;
  const barrel = muzzlePoint(undefined, true);
  if (!barrel) return;
  const origin = wallShotOrigin(chestPoint(), barrel, angle);
  previewGrenadeNext = now + launcher.delay / VULCAO_GRENADE_RATE;
  if (!infinite) spendAmmo("granada", 1);
  if (origin.blocked) {
    blockedMuzzleImpact(origin);
  } else {
    const toX = viewMouseX() + cam.x, toY = viewMouseY() + cam.y;
    const distance = Math.hypot(toX - origin.x, toY - origin.y);
    const duration = clamp(140 + distance * 1.0, 150, 750);
    const arcLanding = {fromX:origin.x, fromY:origin.y, toX, toY};
    bullets.push({x:origin.x,y:origin.y,px:origin.x,py:origin.y,barrel,
      vx:0,vy:0,life:duration,max:duration,dmg:vulcaoGrenadeDamage(curInst())*dmgMult(launcher),hit:[],
      explode:launcher.explode*1.10,grenade:true,fx:launcher,arcLanding,vulcaoWeapon:weapon});
  }
  sfx.shot(launcher);
  weaponNoise(launcher, player.x, player.y, player.fx.silence);
}
canvas.addEventListener("mousedown", (e) => {
  audioStart();
  if (e.button === 2 && curInst()?.id === "minigun_inf_dupla") {
    e.preventDefault();
    const bounds = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - bounds.left) * W / bounds.width;
    mouse.y = (e.clientY - bounds.top) * H / bounds.height;
    updateWeaponAim();
    firePreviewMinigunGrenade();
    if (canUse(curW()) && (hasInfiniteVulcaoGrenades(curInst()) || player.reserve.granada > 0)) previewGrenadeHeld = curInst();
    return;
  }
  if (e.button !== 0 || game.trans || game.updateSaving) return;
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * (W / r.width); mouse.y = (e.clientY - r.top) * (H / r.height);
  if (game.menu === "pack" && (INV.fmBagPicker || game.implantDropdown || game.implantNameDraft != null || game.implantPresetDelete)) {
    handleClick(mouse.x, mouse.y);
    return;
  }
  // boneco 3D (inventário ou painel da base): arrastar gira; clique simples resolvido ao soltar
  const spinOk = (game.menu === "pack" && !INV.confirm && !allocOpen()) ||
    (game.hub && !game.menu && !game.shop && !game.found && !game.paused && !game.over && !game.quitting);
  if (spinOk && portraitMouseDown(mouse.x, mouse.y)) return;
  // inventário: começa a arrastar um item (o clique simples é resolvido ao soltar)
  if (game.menu === "pack" && !INV.confirm && !allocOpen() && invMouseDown(mouse.x, mouse.y)) return;
  if (game.menu === "stash" && fmStashMouseDown(mouse.x, mouse.y)) return;
  if (game.found || game.menu || game.shop || game.paused || game.over || game.hub || game.quitting) { handleClick(mouse.x, mouse.y); return; }
  const holidayRect = game.holidayLabelRect;
  if (typeof fmBugActive === "function" && fmBugActive() && holidayRect &&
      mouse.x >= holidayRect.x && mouse.x <= holidayRect.x + holidayRect.w &&
      mouse.y >= holidayRect.y && mouse.y <= holidayRect.y + holidayRect.h) {
    mouse.down = false; game.menu = "evento_bug"; return;
  }
  mouse.down = true;
  // Cada clique da Glock inicia uma única sequência; segurar não dispara automaticamente.
  if (curW().id === "glock" && player.glockBurstLeft <= 0) {
    player.glockBurstLeft = player.glockMode === "burst" ? 3 : 1;
    player.glockBurstInst = curInst();
  }
  const passGun = curW();
  if (passGun.passOnly && passGun.burst && !player.passBurst && player.reloading <= 0) {
    const count = player.passSingle ? 1 : passGun.burst;
    player.passBurst = { inst: curInst(), left: count, count, single: player.passSingle };
  }
});
window.addEventListener("mouseup", (e) => {
  if (e.button !== 0) return;
  mouse.down = false;
  resetBrasaBurst();
  game.settingsDrag = null;
  portraitMouseUp();
  if (INV.drag) { if (game.menu === "pack") invMouseUp(mouse.x, mouse.y); else INV.drag = null; }
  if (e.button === 0 && game.fmStashDrag) {
    if (game.menu === "stash" && !game.trans && !game.updateSaving) {
      const r = canvas.getBoundingClientRect();
      fmStashMouseUp((e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height));
    } else game.fmStashDrag = null;
  }
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("wheel", (e) => {
  if (game.menu === "market" && market.filterOpen) {
    e.preventDefault();
    market.filterOffset = clamp(market.filterOffset + Math.sign(e.deltaY), 0, MARKET_FILTERS.length - MARKET_VISIBLE);
    return;
  }
  e.preventDefault();
  if (game.shop || game.menu === "creditshop") {
    if (!game.input && !game.creditConfirm && e.deltaY) creditShopKey(e.deltaY > 0 ? "arrowdown" : "arrowup");
    return;
  }
  if (game.menu === "stash") {
    if (e.deltaY) stashKey(e.deltaY > 0 ? "arrowright" : "arrowleft");
    return;
  }
  if (game.menu === "obj" || (game.menu === "clinic" && game.tab === 2)) {
    if (!game.collectionPurchase && !game.trans && e.deltaY) {
      const key = e.deltaY > 0 ? "arrowdown" : "arrowup";
      if (game.menu === "obj") objKey(key);
      else clinicKey(key);
    }
    return;
  }
  if (game.menu === "map") {                                     // rola a lista de jogadores online
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (W / r.width); mouse.y = (e.clientY - r.top) * (H / r.height);
    mapWheel(e.deltaY); return;
  }
  if (game.menu || game.shop || game.over || game.found || game.paused || game.hub) return;
  cycleWeapon(e.deltaY > 0 ? 1 : -1);
}, { passive: false });
window.addEventListener("resize", fitCanvas);

// ---------- Atualização ----------
const OPEN_WAIT_MS = 7000;
function openWaitDone(kind) {
  if (kind === "pack") { game.menu = "pack"; mouse.down = false; }
  else if (!game.paused) togglePause();
}
function update(dt) {
  syncAimCursor();
  refreshClanBonuses();
  const isModerator = canUseAdmin();
  if (isModerator) {
    player.hunger = 100;
    player.thirst = 100;
  }
  if (game.over || game.trans || game.hub) game.openWait = null;
  if (game.quitting) return;
  if (game.over || game.shop || game.menu || game.found || game.paused || game.trans || game.hub) { player.glockBurstLeft = 0; player.passBurst = null; }
  if (game.updateSaving) return;
  if (game.trans) return;
  if (game.over) return;
  if (game.shop || game.menu || game.found || game.paused) {
    player.moving = player.sprinting = false;
    if (!game.hub) {
      game.time += dt;
      const k = dt / 16.67;
      updateBullets(dt, k);
      updateSpits(dt, k);
      updateHazards(dt);
      updateFuses(dt);
      updateParts(dt, k);
      tickZombieCombat(dt, k);
    }
    return;
  }
  const k = dt / 16.67, sec = dt / 1000;
  game.time += dt;
  if (game.openWait && (game.openWait.t -= dt) <= 0) { const kind = game.openWait.kind; game.openWait = null; openWaitDone(kind); }
  // Horário da cidade sincronizado pelo servidor em fmWorld.tick().

  if (!isModerator) {
    const meta = 1 - Math.min(0.8, player.fx.metabolism / 100);
    player.hunger = Math.max(0, player.hunger - 0.084 * sec * meta);
    player.thirst = Math.max(0, player.thirst - 0.119 * sec * meta);
  }
  const fed = player.hunger > 0 && player.thirst > 0;
  if (fed && player.fx.regen > 0) player.hp = Math.min(player.maxHp, player.hp + player.fx.regen * sec);
  if (inSafe() && fed) player.hp = Math.min(player.maxHp, player.hp + 1.5 * sec); // descanso no posto
  infectTick(sec);
  if (game.hub) { player.stamina = Math.min(100, player.stamina + 22 * sec); return; } // na tela da base o mundo espera

  // movimento
  let dx = 0, dy = 0;
  if (keys.w || keys.arrowup) dy--;
  if (keys.s || keys.arrowdown) dy++;
  if (keys.a || keys.arrowleft) dx--;
  if (keys.d || keys.arrowright) dx++;
  const moving = dx || dy;
  const sprinting = moving && keys.shift && player.stamina > 0 && !player.exhausted;
  player.sprinting = !!sprinting; player.moving = !!moving;
  if (adm.infStamina) { player.stamina = 100; player.exhausted = false; }
  game.objT -= dt;
  if (game.objT <= 0) { game.objT = 1000; objectivesTick(); }
  if (!fmWorld.isFollower()) eventsTick(dt);
  gfxTick(dt);
  // Aceleração/desaceleração curta, baseada em dt: elimina o aspecto de
  // deslocamento aos solavancos sem alterar a velocidade máxima do personagem.
  let goalVX = 0, goalVY = 0;
  if (moving) {
    const slow = (player.flags.jugger ? 0 : (save.vest >= 0 ? vestDefinition(save.vest).slow || 0 : 0) + (curW().slow || 0)) - (player.fx.adren && player.hp / player.maxHp < 0.5 ? player.fx.adren : 0);
    const len = Math.hypot(dx, dy);
    const sp = (sprinting ? 3.38 * (1 + profVal("sprint")) : player.speed) *
      (1 + (player.fx.agility + vestSpeedBonus()) / 100) *
      (1 + (A("agi") - 10) * 0.004) * (1 - slow / 100) *
      (1 - (fmBackpackEquipped()?.speedPenalty || 0) / 100) *
      (sprinting && trindadeActive() ? 1.35 : 1) * collectionMultiplier("speed") * (1 + (game.serralumeTraining?.speed || 0)/10000);
    goalVX = dx / len * sp; goalVY = dy / len * sp;
  }
  const motionLerp = 1 - Math.exp(-dt / 55);
  player.moveVX = (player.moveVX || 0) + (goalVX - (player.moveVX || 0)) * motionLerp;
  player.moveVY = (player.moveVY || 0) + (goalVY - (player.moveVY || 0)) * motionLerp;
  const actualSpeed = Math.hypot(player.moveVX, player.moveVY);
  player.walkBlend = (player.walkBlend || 0) + ((moving ? 1 : 0) - (player.walkBlend || 0)) * (1 - Math.exp(-dt / 100));
  player.moving = actualSpeed > 0.08;
  if (actualSpeed > 0.01) {
    player.moveAng = Math.atan2(player.moveVY, player.moveVX);
    // Movimento em passos curtos e por eixo: impede cruzar a hitbox
    // de carros, paredes e contêineres em corridas rápidas ou lag.
    // Ao encostar, o corpo desliza pelo obstáculo em vez de atravessá-lo.
    const mvX = player.moveVX * k, mvY = player.moveVY * k;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mvX), Math.abs(mvY)) / 7));
    const enemies = Zs();
    for (let step = 0; step < steps; step++) {
      stepPlayerAroundEnemies(mvX / steps, 0, enemies);
      stepPlayerAroundEnemies(0, mvY / steps, enemies);
    }
    player.animT = (player.animT || 0) + dt;
    player.lastSp = actualSpeed;
    if (!game.inside) save.stats.dist = S("dist") + actualSpeed * k;
    player.walk += actualSpeed * k * 0.16;
    if (sprinting && Math.random() < dt / 70) dust(player.x - player.moveVX / actualSpeed * 8, player.y - player.moveVY / actualSpeed * 8);
  }
  if (sprinting) {
    // 100 pontos consumidos em 7 segundos de corrida contínua sem modificadores.
    // Mantém os efeitos de resistência e os bônus/penalidades das profissões.
    player.stamina -= (100 / 7) * sec * (1 - Math.min(0.8, player.fx.endurance / 100)) * (1 + profVal("stamina"));
    if (player.stamina <= 0) { player.stamina = 0; player.exhausted = true; }
  } else if (fed) {
    player.stamina = Math.min(100, player.stamina + (moving ? 12 : 22) * sec);
    if (player.exhausted && player.stamina >= 20) player.exhausted = false;
  }
  if (game.inside) {
    player.x = clamp(player.x, 56, IW() - 56); player.y = clamp(player.y, 56, IH() - 56);
  } else {
    player.x = clamp(player.x, player.r, WORLD_W - player.r); player.y = clamp(player.y, player.r, WORLD_H - player.r);
  }
  pushOut(player, player.r);
  // Atualiza a câmera ANTES de calcular o ângulo e disparar; isso elimina
  // o frame de atraso entre ponteiro, cano da arma e projétil.
  updateCam(dt);
  const ox = cam.x, oy = cam.y;
  // Só o centro do pivô conserva a direção anterior. O cursor pode girar
  // sobre o tronco sem ficar preso na direção do último disparo.
  const aimX = viewMouseX() + ox, aimY = viewMouseY() + oy;
  const aimDX = aimX - player.x, aimDY = aimY - (player.y - 14);
  const aimDistance = Math.hypot(aimDX, aimDY);
  if (aimDistance > 1) {
    player.angle = Math.atan2(aimDY, aimDX);
  }
  // quadril: o tronco gira com a mira até 60° para cada lado; passando disso o quadril gira junto e o
  // limite recomeça do zero (o tronco e a arma continuam na mira). Pernas: direção do corpo ou da passada.
  {
    const LIM = Math.PI / 3, angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
    if (player.bodyAng == null) player.bodyAng = player.angle;
    const d = angDiff(player.angle, player.bodyAng);
    if (Math.abs(d) > LIM) player.bodyAng += d - Math.sign(d) * LIM;
    player.bodyAng = Math.atan2(Math.sin(player.bodyAng), Math.cos(player.bodyAng));
  }
  spriteTick(dt);
  updateWeaponAim(); // arma, clarão e projétil seguem a mesma direção

  // tiro e recarga
  const w = curW(), inst = curInst();
  player.cooldown -= dt;
  if (player.reloading > 0) {
    player.reloading -= dt;
    if (player.reloading <= 0) finishReload();
  }
  // minigun de munição infinita: gira para acelerar (sem superaquecer)
  if (previewGrenadeHeld) {
    if (previewGrenadeHeld !== inst || (!hasInfiniteVulcaoGrenades(inst) && !player.reserve.granada) || !canUse(w)) previewGrenadeHeld = null;
    else firePreviewMinigunGrenade();
  }
  const firingInf = (w.infinite || w.spinup) && mouse.down && player.reloading === 0;
  player.spin = firingInf ? Math.min(1, player.spin + sec * 1.3) : Math.max(0, player.spin - sec * 2);
  // Armas comuns permanecem automáticas. Na Glock, só dispara se há tiros pendentes do clique.
  if (w.id !== "glock") player.glockBurstLeft = 0;
  if (player.passBurst?.inst !== inst) player.passBurst = null;
  const burst = w.passOnly && w.burst ? player.passBurst : null;
  const trigger = w.passOnly && w.burst ? !!burst : w.id === "glock"
    ? player.glockBurstLeft > 0 && player.glockBurstInst === inst
    : mouse.down;
  if (trigger && player.cooldown <= 0 && player.reloading === 0) {
    if (!canUse(w)) { toast(`Requisitos: ${reqText(w)}`); player.cooldown = 600; player.glockBurstLeft = 0; player.passBurst = null; }
    else if (burst?.count === burst?.left && burst && inst.ammo < burst.count && !adm.infAmmo) {
      player.passBurst = null;
      startReload();
    }
    else if (w.melee || inst.ammo > 0) {
      attack(w.id === "escopeta_mt30" && player.mt30Focused);
      if (w.id === "glock") player.glockBurstLeft = Math.max(0, player.glockBurstLeft - 1);
      if (player.passBurst && --player.passBurst.left <= 0) player.passBurst = null;
    }
    else if (infiniteReserve(w, inst)) startReload();
    else if (player.reserve[w.ammo] > 0) { player.glockBurstLeft = 0; startReload(); }
    else { toast("Sem munição"); sfx.empty(); player.cooldown = 500; player.glockBurstLeft = 0; }
  }

  fieldShelterTick(dt);
  searchTick(dt);
  escortTick(dt, k);
  if (!game.inside && !fmWorld.isFollower()) tickWeekendHordes();
  updateBullets(dt, k);
  tickBaseGuards(dt);
  updateSpits(dt, k);
  updateHazards(dt);
  updateFuses(dt);
  updateParts(dt, k);

  if (!fmWorld.isFollower()) mapTick();
  if (game.trans) return;
  if (!game.inside) {
    manageRows();
    const pr = world.cell.zone;
    game.spawnTimer -= dt;
    if (game.spawnTimer <= 0) { if (!fmWorld.isFollower()) trickleSpawn(); game.spawnTimer = Math.max(2500, 6500 - pr * 250) * (isNight() ? 0.7 : 1); }
    world.corpses = world.corpses.filter((c) => (c.life -= dt) > 0);
  }

  tickZombieCombat(dt, k);
}

function tickZombieCombat(dt, k) {
  if (!fmWorld.isFollower()) {
    updateZombies(dt, k);
    landmarkReinforcementsTick(dt);
  }
  else fmWorld.localZombieThreats(dt);
  clearPlayerEnemyOverlap();
  zombies = zombies.filter((z) => z.hp > 0);
  if (game.inside) game.inside.zombies = game.inside.zombies.filter((z) => z.hp > 0);
  if (adm.god) player.hp = player.maxHp;
  if (player.hp <= 0 && Math.random() * 100 < player.fx.deathDefy) {       // Desafia-Morte
    player.hp = Math.max(1, player.maxHp * 0.1); player.defyUntil = performance.now() + 1200;
    game.banner = { text: "Golpe fatal evitado!", sub: "O implante Desafia-Morte te segurou em pé", t: 1800, gold: true };
  }
  lastStandTick();
  if (player.hp <= 0) recordDeath();
}

function updateCam(dt) {
  camLeanTick(dt);
  // dentro de prédios grandes a câmera também segue o personagem
  const tx = clamp(player.x - VIEW_W / 2 + (viewMouseX() - VIEW_W / 2) * 0.18, 0, Math.max(0, IW() - VIEW_W));
  const ty = clamp(player.y - VIEW_H / 2 + (viewMouseY() - VIEW_H / 2) * 0.18, 0, Math.max(0, IH() - VIEW_H));
  if (game.snapCam) { cam.x = tx; cam.y = ty; game.snapCam = false; return; }
  const f = Math.min(1, dt / 90);
  cam.x += (tx - cam.x) * f; cam.y += (ty - cam.y) * f;
}

// ---------- Desenho ----------
function draw() {
  if (junkCodeInput && (game.menu !== "junk" || !game.jconfirm?.entry)) junkCodeInput.hidden = true;
  game.clicks = [];
  if (game.hub && !game.over) {
    ctx = mainCtx; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawHub();
    game.previewFlyingCompanionDrawHub?.();
    if (game.shop || game.menu || game.found) game.clicks = [];   // com um menu aberto, a base atrás não recebe clique
    if (game.shop) { drawCreditShop(); menuToast(); }
    if (game.menu) drawMenu();
    if (game.found && game.menu !== "pack") drawFound();
    if (game.banner && !game.menu && !game.shop) { const a = Math.min(1, game.banner.t / 500); ctx.globalAlpha = a; ctx.fillStyle = "rgba(8,9,7,0.82)"; rr(566 - 190, 57, 380, 28, 6); ctx.fill(); txt(game.banner.text, 566, 77, 18, game.banner.gold ? "#ffd96a" : "#e5e0c8", "center", true); ctx.globalAlpha = 1; }
    if (game.msgT > 0 && !game.menu && !game.shop) { ctx.globalAlpha = Math.min(1, game.msgT / 300); txt(game.msg, 566, H - 30, 14, "#ffd96a", "center", true, 560); ctx.globalAlpha = 1; }
    return;
  }
  const sh = game.shake > 0.3 ? game.shake : 0;
  const shx = (Math.random() - 0.5) * sh, shy = (Math.random() - 0.5) * sh;
  withView(() => drawWorldView(shx, shy));
  ctx = mainCtx; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawHUD();
  drawUiLayer();
}
// mundo (cena, luz, efeitos e números de dano), desenhado dentro de withView()
function drawWorldView(shx, shy) {
  ctx = GFX.on ? GFX.sctx : mainCtx;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = "#0d0e0c"; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(-Math.round(cam.x) + shx, -Math.round(cam.y) + shy);
  if (game.inside) drawInterior(); else { drawWorld(); drawAirdrops(); }
  drawThunderShots(true);
  drawGroundDrops(); // itens recusados continuam visíveis por 10s reais
  drawHazards();
  if (game.inside) {
    if (game.inside) drawInteriorWalls("back");   // paredes atrás do personagem
    for (const z of Zs()) { drawZombie(z); drawZombieExtra(z); }
    for (const online of fmSocial.inSector()) drawOnlinePlayer(online);
    drawProjectiles(); drawNetShots();
    if (game.escort && !game.over) drawSurvivor(game.escort.x, game.escort.y, game.escort.ang, game.escort.stepDist, game.escort.moving);
    if (!game.over && !drawPlayerSprite()) drawPlayer();
    game.previewDroneDrawEntry?.()?.f();
    drawInteriorWalls("front");   // paredes da frente por cima do personagem
  } else {
    drawSortedScene(); // câmera inclinada: prédios, postes, zumbis e você ordenados pela profundidade (pés)
    drawProjectiles(); drawNetShots(); drawCanopiesP(); drawSmoke();
  }
  ctx.restore();
  if (GFX.on) {
    // luz, sombras, clima e efeitos no WebGL; o HUD vai na tela de cima (transparente)
    ctx = mainCtx;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    gfxRender();
  } else {
    drawLighting();
    drawScreenFx();
  }
  drawAtmosphere(); // cone da lanterna, neblina azulada e vinheta
  applyGameBrightness(); // ajuste do jogador, sem modificar brilho dos menus/HUD
  drawGasDamageEdges();
  // números de dano ficam acima da luz, sempre legíveis
  ctx.save();
  ctx.translate(-Math.round(cam.x) + shx, -Math.round(cam.y) + shy);
  if (!game.inside) { game.previewFlyingCompanionDraw?.(); game.previewCombatDroneDraw?.(); }
  for (const f of game.floats) {
    ctx.globalAlpha = Math.min(1, f.t / 300);
    txt(f.text, f.x, f.y - (700 - f.t) / 20, f.crit ? 16 : 12, f.money ? "#8fe08a" : f.thunderCrit ? "#ff4f4f" : f.crit ? "#ffd96a" : "#ffb0a0", "center", true);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
function drawUiLayer() {
  if (game.openWait && !game.menu && !game.paused) {
    const s = Math.max(0, Math.ceil(game.openWait.t / 1000));
    // só o texto e o tempo, embaixo da tela, sem caixa
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.95)"; ctx.shadowBlur = 4; ctx.shadowOffsetX = 1; ctx.shadowOffsetY = 1;
    txt(`${game.openWait.kind === "pack" ? "ABRINDO MOCHILA" : "ABRINDO MENU"} (${s})`, W / 2, H - 22, 16, "#e0402a", "center", true);
    ctx.restore();
  }
  drawBonusPanel();
  drawObjTracker();
  drawEventHud();
  if (game.sectorMap && !game.over && !game.menu && !game.shop && !game.found && !game.paused) drawSectorOverlay();
  if (game.shop && !game.over) { drawCreditShop(); menuToast(); }
  if (game.menu && !game.over) drawMenu();
  if (game.found && !game.over && game.menu !== "pack") drawFound();
  if (game.paused && !game.over && !game.menu && !game.shop) drawPause();
  if (game.over) drawGameOver();
  if (game.quitting) drawQuitScreen();
}

// ---------- Laço principal ----------
loadSave();
if (fmWeaponCurveMsg) setTimeout(() => toast("Pontos de arma refeitos pela regra nova (4 por nível até o 50, 3 depois). Redistribua em Atributos (C)."), 5000);
SND.muted = save.muted;
fitCanvas();
gfxInit();
initRender();
resetGame();
const serralumeVoids = new Set(["21,0","7,2","8,2","1,4","20,5","23,10","19,14","20,14",
  "14,17","0,18","8,18","26,18","25,22","25,23","7,25","17,29"]);
const serralumeBases = new Map(OUTPOSTS.filter(base => base.serralume)
  .map(base => [String(base.cx - 30) + "," + base.cy, base]));

const serralumeTiers = [
  ["Cinza forte", "#656b6f"], ["Aço", "#385b70"], ["Azul petróleo", "#306f76"],
  ["Verde musgo", "#586a43"], ["Âmbar", "#9a682a"], ["Ferrugem", "#a4452c"],
  ["Vinho", "#783144"], ["Violeta", "#673e83"], ["Magenta", "#92356e"]
];
function serralumeTier(x, y) {
  if (x === 4 && y === 0) return 0;
  const distanceFromSouth = 29 - y;
  const spread = Math.hypot((x - 4) * .66, distanceFromSouth * 1.1);
  const wave = Math.sin(x * .32 + distanceFromSouth * .11) * 1.10
    + Math.cos(distanceFromSouth * .43 - x * .20) * .85;
  return Math.min(8, Math.max(0, Math.floor((spread + wave) / 4)));
}

const originalCellAt = cellAt;
const serralumeParts = new Map();
const firstColumn = 30;
const regionSize = 30;
const firstTier = REGIONS.length;
const gray = REGIONS[firstTier - 1];
for (const [index, [name, color]] of serralumeTiers.entries()) {
  REGIONS.push({...gray, name, color, diff: "Faixa " + (index + 1),
    serralume: true, serralumeBaseRegion: firstTier - 1,
    hp: gray.hp * 2.5 * (1 + 3.5 * index / (serralumeTiers.length - 1)),
    dmg: gray.dmg * 3.5 * (1 + 3.5 * index / (serralumeTiers.length - 1))});
  ECON.push(ECON[firstTier - 1]);
  BOSS_ARMOR_BY_REGION.push(BOSS_ARMOR_BY_REGION[firstTier - 1]);
  ZOMBIE_ARMOR_BY_REGION.push(ZOMBIE_ARMOR_BY_REGION[firstTier - 1]);
}
for (let y = 0; y < regionSize; y++) {
  for (let x = 0; x < regionSize; x++) {
    if (serralumeVoids.has(x + "," + y)) continue;
    const source = originalCellAt(26 + ((x - 4 + regionSize) % 2), 14 + (y % 2));
    const cx = firstColumn + x;
    const code = cellCode(cx, y);
    const initialArea = x >= 4 && x <= 5 && y <= 1;
    const seed = initialArea ? source.seed : (source.seed ^ Math.imul(cx + 1, 73856093) ^ Math.imul(y + 1, 19349663)) >>> 0;
    const tier = firstTier + serralumeTier(x, y);
    const part = {...source, cx, cy: y, code, seed, tier, zone: tier * REGION_ROWS,
      layoutZone: source.zone, regionId: "serralume", expandedBlocks: true, name: "Serralume", w: null,
      boss: null, op: serralumeBases.get(x + "," + y)?.id ?? null, layout: null, landmark: code === "BC20" ? "prisao" : source.landmark, visited: false, _savedLoot: null, _savedIn: null};
    serralumeParts.set(cx + "," + y, part);
  }
}
function serralumeBossPopulation(cell, ordinary) {
  if (!cell.serralumeBossArena) return ordinary;
  return Math.round(ordinary * 1.5);
}
function serralumeVindicatorChance(hunter) {
  return .0009 * (1 + Math.min(100, Math.max(0, Number(hunter) || 0)) / 100);
}
function spawnSerralumeSectorBoss(cell, bossId, manual = true) {
  const id = bossId;
  if (!id || !REGIONS[cell.tier].serralume || game.inside || game.hub || cell.op != null) return null;
  const active = zombies.find(z => z.bossId === id && z.hp > 0 && !z.dead);
  if (active && !manual) return active;
  if (!manual && (!cell.serralumeBossArena || cell.serralumeBossDefeated?.has(id))) return null;
  let point = null;
  if (manual) {
    for (const distance of [115, 90, 65]) {
      for (const offset of [0, -.22, .22, -.44, .44]) {
        const angle = player.angle + offset;
        const x = player.x + Math.cos(angle) * distance;
        const y = player.y + Math.sin(angle) * distance;
        if (!walkable(x, y, BOSSES[id].r) || !losClear(player.x, player.y, x, y)) continue;
        point = {x,y};
        break;
      }
      if (point) break;
    }
  } else {
    for (let attempt = 0; attempt < 10 && !point; attempt++) {
      const candidate = randomInArea(540);
      if (candidate && !zombies.some(z => z.boss && z.hp > 0 && Math.hypot(z.x - candidate.x, z.y - candidate.y) < 110)) {
        point = candidate;
      }
    }
  }
  if (!point) return null;
  const z = active || spawnBoss(point.x, point.y, cell.zone, id);
  if (z) {
    if (!manual && cell.serralumeBossHealth?.has(id)) z.hp = cell.serralumeBossHealth.get(id);
    if (manual) Object.assign(z, {x:point.x, y:point.y, previewHarmless:true, abilT:0, atkT:0, angle:Math.atan2(player.y-point.y,player.x-point.x)});
    alertZombie(z);
  }
  return z;
}
const serralumeArenaBossIds = Object.keys(BOSSES).filter(id => BOSSES[id].model);
function spawnSerralumeArenaBosses(cell) {
  if (!cell.serralumeBossArena || fmWorld.isFollower()) return;
  for (const id of cell.serralumeBossIds) spawnSerralumeSectorBoss(cell, id, false);
}
const serralumeBossSprites = new Map();
const serralumeArtLoads = new Map();
function loadSerralumeBossSprites(model) {
  if (serralumeArtLoads.has(model)) return;
  const asset = "/serralume-art/chefes-v1/" + model + ".json";
  serralumeArtLoads.set(model, fetch(asset).then(response => {
    if (!response.ok) throw new Error("Sprites indisponíveis: " + model);
    return response.json();
  }).then(frames => {
    for (const [pose, encoded] of Object.entries(frames)) {
      const image = new Image();
      image.src = "data:image/webp;base64," + encoded;
      serralumeBossSprites.set(pose === "sprite" ? model : model + "-" + pose, image);
    }
  }).catch(error => console.warn("Arte de Serralume:", error)));
}
function drawSerralumeBossSprite(context, name, x, y, angle, state, time) {
  const dx = Math.cos(angle || 0), dy = Math.sin(angle || 0);
  const side = Math.abs(dx) >= Math.abs(dy);
  // O modelo do Slasher encara o eixo oposto aos outros modelos.
  const slasher = name === "slasher";
  const northPose = slasher ? "south" : "north";
  const southPose = slasher ? "north" : "south";
  const direction = side ? "east" : dy < 0 ? northPose : southPose;
  const directionKey = direction === "south" ? "" : direction + "-";
  let pose = "idle";
  if (state === "move") {
    pose = "walk-" + (Math.floor(time * 4 / (2 * Math.PI)) % 4);
  } else if (state === "attack") {
    pose = "attack-" + (time < .34 ? 0 : time < .70 ? 1 : 2);
  } else if (state === "death") {
    pose = "death-" + (time < .42 ? 0 : time < .95 ? 1 : 2);
  }
  const candidates = [
    name + "-" + directionKey + pose,
    name + "-" + directionKey + "idle",
    name + "-" + pose,
    name
  ];
  const image = candidates.map(key => serralumeBossSprites.get(key)).find(sprite => sprite?.naturalWidth);
  if (!image?.naturalWidth) return false;
  context.save();
  context.translate(x, y);
  if (side && (slasher ? dx > 0 : dx < 0)) context.scale(-1, 1);
  const fallen = state === "death";
  if (fallen && !serralumeBossSprites.get(name + "-" + pose)?.naturalWidth) {
    const progress = Math.max(0, Math.min(time, 1));
    context.rotate(progress * 1.25);
    context.scale(1, 1 - progress * .35);
  }
  const size = name === "slasher" ? 176 : name === "aranha" ? 488 : 244;
  context.drawImage(image, -size / 2, -size * (fallen ? .5 : .59), size, size);
  context.restore();
  return true;
}
function drawSerralumeModel(target, dead) {
  const model = BOSSES[target.bossId].model;
  loadSerralumeBossSprites(model);
  const moving = !dead && game.time - (target.bossMovedAt ?? -Infinity) < 140;
  const state = dead ? "death" : target.abilT > 0 ? "attack" : moving ? "move" : "idle";
  const angle = dead ? target.ang : state === "move" ? target.bossTravelAngle : target.angle;
  const phase = dead ? (game.time - target.deathTime) / 1000 :
    state === "attack" ? 1 - target.abilT / REAPER_SWING_MS : target.bossTravelPhase || 0;
  return drawSerralumeBossSprite(ctx, model,
    target.x + (dead ? target.w/2 : 0), target.y + (dead ? target.h/2 : 0), angle, state, phase);
}
let activeSerralumeMissionSector = null;
const serralumeLandmarkIcons = {prisao: "P", hospital: "H", bunker: "B"};
for (let tier = firstTier; tier < firstTier + serralumeTiers.length; tier++) {
  const sites = [...serralumeParts.values()].filter(cell => cell.tier === tier && !cell.landmark &&
    !serralumeBases.has((cell.cx - firstColumn) + "," + cell.cy) &&
    !(cell.cx >= 34 && cell.cx <= 35 && cell.cy <= 1) && cell.code !== "AK4");
  const types = ["prisao", "hospital", "bunker", "prisao", "hospital", "bunker"];
  types.forEach((type, index) => {
    const site = sites[Math.floor((index + 0.5) * sites.length / types.length)];
    if (site && !site.landmark) site.landmark = type;
  });
}
const serralumeBossArenas = new Map();
const formerBossSectors = new Set(serralumeArenaBossIds.map(id => BOSSES[id].sector));
for (let tier = firstTier; tier < firstTier + serralumeTiers.length; tier++) {
  const available = [...serralumeParts.values()].filter(cell => cell.tier === tier && !cell.landmark &&
    !serralumeBases.has((cell.cx - firstColumn) + "," + cell.cy) &&
    !(cell.cx >= 34 && cell.cx <= 35 && cell.cy <= 1) && cell.code !== "AK4");
  const arena = available.find(cell => formerBossSectors.has(cell.code)) || available[Math.floor(available.length / 2)];
  if (!arena) throw new Error("Faixa sem setor para os chefes: " + tier);
  arena.serralumeBossArena = true;
  arena.serralumeBossIds = serralumeArenaBossIds;
  serralumeBossArenas.set(tier, arena);
  const index = tier - firstTier;
  const soloCount = index < 4 ? 4 : 3;
  const sites = [arena];
  for (let slot = 0; slot < soloCount; slot++) {
    const spacing = cell => Math.min(...sites.map(site => Math.hypot(site.cx - cell.cx, site.cy - cell.cy)));
    const street = available.filter(cell => !cell.serralumeBossArena).sort((a, b) => spacing(b) - spacing(a))[0];
    if (!street) throw new Error("Faixa sem setor para chefe solitário: " + tier);
    street.serralumeBossArena = true;
    street.serralumeBossIds = [serralumeArenaBossIds[(index + slot) % serralumeArenaBossIds.length]];
    sites.push(street);
  }
}
cellAt = function (x, y) {
  return x >= firstColumn ? serralumeParts.get(x + "," + y) ?? null : originalCellAt(x, y);
};
const originalNearbyAreaExit = nearbyAreaExit;
nearbyAreaExit = function () {
  const exit = originalNearbyAreaExit();
  return world.cell.cx >= firstColumn && exit?.cell.cx < firstColumn ? null : exit;
};

function canTeleportInSerralume() {
  return canUseAdmin() && save.name?.trim().toLowerCase() === "marcos adm";
}
function requestSerralumeTeleport(cell) {
  if (!canTeleportInSerralume() || !isSerralumeArea(cell) || cell === world.cell) return;
  game.mapAsk = {kind:"cell",cx:cell.cx,cy:cell.cy};
}
const originalDrawMap = drawMap;
const originalMapKey = mapKey;
drawMap = function () {
  if (world.cell.cx < firstColumn) return originalDrawMap();
  const event = weekendHordeSchedule(), now = performance.now();
  const here = world.cell;
  if (!isSerralumeArea(cellAt(game.mapSel?.cx, game.mapSel?.cy))) game.mapSel = {cx: here.cx, cy: here.cy};
  const online = fmSocial.online();
  const localOnline = online.filter(p => isSerralumeArea(cellAt(p.cx, p.cy)));
  const sectors = [...serralumeParts.values()];
  const bosses = sectors.filter(cell => cell.serralumeBossArena).length;
  menuFrame("Mapa de Serralume", "");
  txt(`${sectors.length} setores · ${localOnline.length + 1} jogador(es) online · ☠ = área de chefe (${bosses})`, 34, 67, 13, "#c9c4ad");
  const clock = bossNow();
  const countdown = seconds => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  txt("Próximo ciclo dos chefes em " + countdown(Math.ceil((BOSS_CYCLE_MS - clock % BOSS_CYCLE_MS) / 1000)), W - 34, 46, 14, "#ffd96a", "right", true);
  if (event) {
    const pending = clock < event.spawnAt;
    const left = Math.max(0, Math.ceil(((pending ? event.spawnAt : event.ends) - clock) / 1000));
    txt((pending ? "Hordas chegam em " : "Hordas mudam de setor em ") + countdown(left), W - 34, 68, 14, "#ff615b", "right", true);
  }
  const step = Math.floor(Math.min(490 / regionSize, (H - 202) / regionSize));
  const left = 24, top = 82;
  for (let i = 0; i < regionSize; i++) {
    txt(cellCode(firstColumn + i, 0).slice(0,-1), left + (i + 1.5) * step, top + step - 4, 9, "#e3d9b9", "center", true);
    txt(String(i + 1), left + step / 2, top + (i + 1.75) * step, 9, "#e3d9b9", "center", true);
  }
  for (let y = 0; y < regionSize; y++) for (let x = 0; x < regionSize; x++) {
    const cell = cellAt(firstColumn + x, y);
    const px = left + (x + 1) * step, py = top + (y + 1) * step;
    ctx.fillStyle = cell ? REGIONS[cell.tier].color : "#080908";
    ctx.fillRect(px + 1, py + 1, step - 2, step - 2);
    if (!cell) continue;
    if (clock >= (event?.spawnAt ?? Infinity) && event.sectors.has(cell)) {
      drawDailyHordeMapCell(px, py, step, now, true);
    }
    if (cell === world.cell || (game.mapSel?.cx === cell.cx && game.mapSel?.cy === y)) {
      ctx.strokeStyle = cell === world.cell ? "#ffe18b" : "#fff4d2";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 1, py + 1, step - 2, step - 2);
    }
    const icon = cell.code === "AI1" ? "E" : serralumeBases.has(x + "," + y) ? "⌂" : (serralumeLandmarkIcons[cell.landmark] || "");
    if (icon) txt(icon, px + step / 2, py + step - 3, 10, "#fff3c9", "center", true);
    if (cell.serralumeBossArena) drawMapBossIcon(px + step / 2, py + step / 2, Math.max(.52, step / 30), px);
    if (cell.code === activeSerralumeMissionSector) {
      ctx.strokeStyle = "#ffe477";
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 1, py + 1, step - 2, step - 2);
    }
    regClick(px, py, step, step, () => {
      game.mapSel = {cx: cell.cx, cy: y};
      requestSerralumeTeleport(cell);
    });
  }
  const groups = new Map();
  for (const player of localOnline) {
    const key = player.cx + "," + player.cy;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(player);
  }
  for (const group of groups.values()) {
    const {cx, cy} = group[0];
    const x = left + (cx - firstColumn + 1.5) * step, y = top + (cy + 1.5) * step;
    ctx.fillStyle = group.some(p => fmSocial.isFriend(p.uid)) ? "#8fe0a8" : "#73ceff";
    circle(x, y, 5);
    txt(String(group.length), x, y + 3, 8, "#101613", "center", true);
  }
  const legendY = top + (regionSize + 1) * step + 14;
  serralumeTiers.forEach(([name, color], i) => {
    const x = left + (i % 3) * 160, y = legendY + Math.floor(i / 3) * 16;
    ctx.fillStyle = color;
    ctx.fillRect(x, y - 9, 11, 11);
    txt(name, x + 16, y, 11, "#e3d9b9", "left", true, 142);
  });
  txt("⌂ Base · ☠ Chefe · P Prisão · H Hospital · B Bunker", left, legendY + 52, 11, "#e3d9b9");
  drawMapSectorDetails(cellAt(game.mapSel.cx, game.mapSel.cy), here, event, 540);
  hint(canTeleportInSerralume() ? "Clique numa área para teletransportar · N ou Esc fecha" : "N ou Esc fecha");
  drawMapAsk();
};
mapKey = function (key) {
  if (world.cell.cx < firstColumn) return originalMapKey(key);
  if (key === "enter") {
    requestSerralumeTeleport(cellAt(game.mapSel?.cx, game.mapSel?.cy));
    return;
  }
  const offsets = {arrowup:[0,-1], w:[0,-1], arrowdown:[0,1], s:[0,1],
    arrowleft:[-1,0], a:[-1,0], arrowright:[1,0], d:[1,0]};
  if (!offsets[key]) return;
  const [x,y] = offsets[key];
  const from = game.mapSel ?? world.cell;
  const cell = cellAt(from.cx + x, from.cy + y);
  if (cell?.cx >= firstColumn) game.mapSel = {cx:cell.cx, cy:cell.cy};
};

function installQuarantineEntrance(area) {
  const pairs = [];
  const originalBuildings = area.buildings.filter(building => building.x < oldEastEdge[0]);
  for (const armory of originalBuildings) for (const bunker of originalBuildings) {
    if (armory === bunker || armory.facing !== bunker.facing || armory.landmark || bunker.landmark) continue;
    const verticalGap = Math.abs(doorFront(armory).y - doorFront(bunker).y);
    const distance = Math.abs(doorFront(armory).x - doorFront(bunker).x);
    if (verticalGap > 90 || distance < 90 || distance > 320) continue;
    pairs.push({armory, bunker, score: distance + verticalGap + (armory.type === "armaria" ? 0 : 300)});
  }
  pairs.sort((a,b) => a.score - b.score);
  const pair = pairs[0];
  if (!pair) throw new Error("Lote do bunker não encontrado");
  const {armory, bunker} = pair;
  Object.assign(armory, {type:"armaria", def:BTYPES.armaria, name:"Posto de Armas", roof:BTYPES.armaria.roof, enter:true});
  armory.door.name = armory.name;
  if (!area.loot.query(armory.door.x, armory.door.y, armory.door.x+armory.door.w, armory.door.y+armory.door.h).includes(armory.door))
    area.loot.add(armory.door);
  area.loot.remove(bunker.door);
  Object.assign(bunker, {type:"bunker", def:BTYPES.bunker, name:"Abrigo de Quarentena",
    roof:BTYPES.bunker.roof, color:BTYPES.bunker.colors[0], enter:false, quarantine:true});
  Object.assign(bunker.door, {kind:"quarantine", name:"Terminal de Quarentena"});
  area.loot.add(bunker.door);

  const left = bunker.x - 10, right = bunker.x + bunker.w + 10;
  const top = bunker.y - 12, bottom = bunker.y + bunker.h + 12;
  const thickness = 5;
  const entrance = bunker.door.x + bunker.door.w / 2;
  const gap = 44;
  const front = bunker.facing === "up" ? top : bottom;
  const back = bunker.facing === "up" ? bottom : top;
  fence(area, left, top, thickness, bottom - top + thickness);
  fence(area, right - thickness, top, thickness, bottom - top + thickness);
  fence(area, left, back, right - left, thickness);
  fence(area, left, front, entrance - gap - left, thickness);
  fence(area, entrance + gap, front, right - entrance - gap, thickness);

  // Mantém os postes iluminando o bunker sem cruzar a passagem da calçada.
  const approach = doorFront(bunker);
  const entranceLamps = area.lamps.filter(lamp =>
    lamp.x >= left && lamp.x <= right && Math.abs(lamp.y - approach.y) <= 34);
  entranceLamps.sort((a, b) => a.x - b.x);
  for (const [index, lamp] of entranceLamps.entries()) {
    lamp.x = lamp.x < entrance ? left + 12 : right - 12;
    lamp.y = bunker.y + bunker.h * (index + 1) / (entranceLamps.length + 1);
  }
  return bunker;
}
const quarantineArt = new Image();
quarantineArt.src = "img/estruturas/bunker.webp";
const standardDoorDraw = drawDoor;
drawDoor = function (building) {
  if (!building.quarantine) return standardDoorDraw(building);
};
const prisonFenceArt = new Image();
prisonFenceArt.src = "/serralume-art/grade-prisao.png";
const standardLandmark = genLandmark;
genLandmark = function (area, block, inner, type, random) {
  const start = area.fences.length;
  standardLandmark(area, block, inner, type, random);
  if (area.cell.code === "BC20" && type === "prisao") {
    for (const fence of area.fences.slice(start)) fence.prisonGrid = true;
  }
};
const standardFenceDraw = drawFence;
drawFence = function (fence) {
  if (!fence.prisonGrid || !prisonFenceArt.naturalWidth) return standardFenceDraw(fence);
  const horizontal = fence.w > fence.h;
  const length = horizontal ? fence.w : fence.h;
  const panels = Math.ceil(length / 48);
  const width = length / panels;
  ctx.save();
  ctx.translate(fence.x, fence.y);
  if (!horizontal) {
    ctx.translate(fence.w, 0);
    ctx.transform(0, 1, -.32, 0, 0, 0);
  }
  for (let i = 0; i < panels; i++) {
    ctx.drawImage(prisonFenceArt, 69, 16, 246, 352, i * width, -42, width, 46);
  }
  ctx.restore();
};
const standardBuildingTall = drawBuildingTall;
drawBuildingTall = function (building, eyePosition) {
  if (world.cell.code === "BC20" && building.type === "prisao") {
    return standardBuildingTall({...building, roof: "pitched"}, eyePosition);
  }
  if (!building.quarantine || !quarantineArt.naturalWidth) return standardBuildingTall(building, eyePosition);
  // O bunker ocupa a metade esquerda da folha de texturas.
  const cropWidth = 600, cropHeight = 626;
  const width = building.w * 1.10, height = building.h * 1.18;
  const up = building.facing === "up";
  const entranceX = building.door.x + building.door.w / 2;
  const frontageY = up ? building.y : building.y + building.h;
  ctx.save();
  ctx.translate(entranceX, frontageY);
  if (up) ctx.scale(1, -1);
  ctx.drawImage(quarantineArt, 0, 0, cropWidth, cropHeight, -width / 2, -height, width, height);
  ctx.restore();
};
const normalSpotPrompt = spotPrompt;
spotPrompt = function (spot) {
  return spot.kind === "quarantine" ? "E · Terminal de Quarentena" : normalSpotPrompt(spot);
};
const normalInteract = interact;
interact = function () {
  if (world.cell.code === "AI1" && !game.inside && nearSpot()?.kind === "quarantine") {
    toast("Terminal de Quarentena · ponto de missão de Serralume");
    return;
  }
  return normalInteract();
};

// Entrada de Serralume pelo portão, usada na validação de publicação.
const serralumeUsesCheckpoint = true;
const serralumeEntry = serralumeParts.get("34,0");
const serralumeBaseWidth = WORLD_W;
const serralumeBaseStreets = V_STREETS.slice();
const oldEastEdge = serralumeBaseStreets.at(-1);
const serralumeGoto = gotoCell;
gotoCell = function (cell, position) {
  const expansion = cell?.regionId === "serralume";
  WORLD_W = serralumeBaseWidth + (expansion ? BLOCK_W + ST_W : 0);
  V_STREETS.splice(0,V_STREETS.length,...serralumeBaseStreets);
  if (expansion) {
    V_STREETS.pop();
    V_STREETS.push([oldEastEdge[0],oldEastEdge[0]+ST_W],[WORLD_W-AREA_EDGE,WORLD_W]);
  }
  if (cell === serralumeEntry) {
    return serralumeGoto(cell, area => {
      if (!area.buildings.some(b => b.quarantine)) installQuarantineEntrance(area);
      return typeof position === "function" ? position(area) : position;
    });
  }
  return serralumeGoto(cell, position);
};
const serralumeExitNear = nearbyAreaExit;
nearbyAreaExit = function () {
  const exit = serralumeExitNear();
  if (exit && (world.cell.regionId === "serralume") !== (exit.cell.regionId === "serralume")) return null;
  return exit;
};
const beforeGateDraw = drawSerralumeGate;
function serralumeReturnPoint() {
  if (game.inside || world.cell !== serralumeEntry) return null;
  const quarantine = world.buildings.find(b => b.quarantine);
  if (!quarantine) return null;
  const door = doorFront(quarantine);
  for (const offset of [240, 224, 256, 208]) {
    if (walkable(door.x, door.y + offset, 24)) return {x:door.x, y:door.y + offset};
  }
  return {x:door.x, y:door.y + 94};
}
function nearSerralumeReturn() {
  const point = serralumeReturnPoint();
  return !!point && Math.hypot(player.x - point.x, player.y - point.y) <= 66;
}
drawSerralumeGate = function () {
  beforeGateDraw();
  const point = serralumeReturnPoint();
  if (!point) return;
  const visible = inView(point.x - 184, point.y - 80, 368, 105);
  const x = clamp(point.x, cam.x + 126, cam.x + W - 126);
  const y = clamp(point.y - 28, cam.y + 106, cam.y + H - 55);
  if (visible) drawSerralumeMetalGate(point.x, point.y - 39, "PORTÃO DE SAÍDA", nearSerralumeReturn() ? "E · Voltar pelo portão" : "");
  if (visible && point.x >= cam.x + 115 && point.x <= cam.x + W - 115 &&
      point.y >= cam.y + 80 && point.y <= cam.y + H - 50) return;
  const angle = Math.atan2(point.y - player.y, point.x - player.x);
  const arrows = ["→","↘","↓","↙","←","↖","↑","↗"];
  const arrow = arrows[(Math.round(angle * 4 / Math.PI) + 8) % 8];
  const distance = Math.round(Math.hypot(player.x - point.x, player.y - point.y) / 20);
  const label = nearSerralumeReturn() ? "E · Voltar pelo portão" : visible ? "Saída para o mapa original" : arrow + " Saída · " + distance + " m";
  ctx.save();
  ctx.fillStyle = "rgba(25,20,12,.93)";
  ctx.strokeStyle = "#daa658";
  ctx.lineWidth = 1;
  rr(x - 111, y - 18, 222, 25, 5);
  ctx.fill();
  ctx.stroke();
  txt(label, x, y, 13, "#ffdf99", "center", true);
  ctx.restore();
};

const beforeGateInteract = interact;
interact = function () {
  if (nearbySerralumeGate()) {
    if (!save.serralumeUnlocked && !save.serralumeAccessCard) {
      toast("Cartão de Acesso a Serralume necessário.");
      return;
    }
    return startLocationLoad(() => {
      gotoCell(serralumeEntry, area => {
        const bunker = area.buildings.find(b => b.quarantine) || installQuarantineEntrance(area);
        return doorFront(bunker);
      });
      if (!save.serralumeUnlocked) {
        save.serralumeUnlocked = true;
        save.serralumeAccessCard = false;
        toast("Acesso permanente a Serralume liberado.");
      }
    }, "entrada em Serralume");
  }
  if (nearSerralumeReturn()) {
    const gate = originalCellAt(29, 0);
    return startLocationLoad(() => gotoCell(gate, {x:SERRALUME_GATE_X,y:SERRALUME_GATE_Y+28}), "retorno de Serralume");
  }
  return beforeGateInteract();
};

const shotBarrels = new WeakMap();
const normalAttack = attack;
attack = function (mt30Focused) {
  const first = bullets.length;
  const barrel = muzzlePoint(2);
  const result = normalAttack(mt30Focused);
  if (barrel) {
    for (let i = first; i < bullets.length; i++) shotBarrels.set(bullets[i], curW().dualVolley ? bullets[i].barrel : barrel);
  }
  return result;
};

function renderedBarrelAngle(weapon, pose) {
  if (weapon.id === "escopeta_mt30") return mt30BarrelTilt(player.gunAngle ?? player.angle);
  if (weapon.dual) return dualBarrelAngle(weapon, pose);
  if (WEAPON_3D[weapon.id]?.poseLayer)
    return twistBaseAngle(pose, player.sRow | 0, spriteFrame());
  return player.gunAngle ?? player.angle;
}

function drawSerralumeTracer(bullet) {
  let x = bullet.px - bullet.vx * .6, y = bullet.py - bullet.vy * .6;
  const barrel = shotBarrels.get(bullet);
  if (barrel) {
    const speedSquared = bullet.vx ** 2 + bullet.vy ** 2;
    const tip = ((bullet.x - barrel.x) * bullet.vx + (bullet.y - barrel.y) * bullet.vy);
    if (tip <= 0 || speedSquared === 0) return;
    const trail = ((x - barrel.x) * bullet.vx + (y - barrel.y) * bullet.vy);
    if (trail < 0) {
      x -= bullet.vx * trail / speedSquared;
      y -= bullet.vy * trail / speedSquared;
    }
  }
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(bullet.x, bullet.y);
  ctx.stroke();
}

function serralumeBlockedMuzzle(barrel) {
  const chest = chestPoint();
  const steps = Math.max(1, Math.ceil(Math.hypot(barrel.x - chest.x, barrel.y - chest.y)));
  for (let i = 1; i <= steps; i++) {
    const x = chest.x + (barrel.x - chest.x) * i / steps;
    const y = chest.y + (barrel.y - chest.y) * i / steps;
    if (hitObstacle(x, y)) {
      sparks(x, y);
      return;
    }
  }
}

function serralumeWallShotOrigin(chest, muzzle, angle) {
  if (muzzlePathClear(chest.x, chest.y, muzzle.x, muzzle.y)) return muzzle;
  const feet = {x: player.x, y: player.y};
  if (muzzlePathClear(feet.x, feet.y, muzzle.x, muzzle.y)) return muzzle;

  // Um ajuste lateral curto mantém o projétil do lado do jogador quando o cano
  // apenas raspa um obstáculo. A direção do disparo e a colisão continuam iguais.
  const dx = Math.cos(angle), dy = Math.sin(angle);
  for (let distance = 2; distance <= 12; distance += 2) {
    for (const sign of [-1, 1]) {
      const x = muzzle.x - dy * distance * sign;
      const y = muzzle.y + dx * distance * sign;
      if (muzzlePathClear(feet.x, feet.y, x, y) &&
          muzzlePathClear(x, y, x + dx * 10, y + dy * 10)) return {x,y};
    }
  }
  return {...muzzle, blocked:true};
}

const brickSurfaces = ["tijolo-ocre", "tijolo-vermelho"].map(name => {
  const image = new Image();
  image.src = "/serralume-art/" + name + ".webp";
  return {image, patterns: new Map()};
});
let slatePattern;
function materialRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function serralumeBrickFill(building, tone) {
  const color = shade(building.color, tone);
  if (world.cell.cx < 30 || (building.type !== "casa" &&
      !(building.type === "prisao" && world.cell.code === "BC20"))) return color;
  const surface = brickSurfaces[bHash(building, 81) < .5 ? 0 : 1];
  if (!surface.image.naturalWidth) return color;
  if (!surface.patterns.has(color)) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 256;
    const paint = tile.getContext("2d");
    paint.fillStyle = color;
    paint.fillRect(0, 0, tile.width, tile.height);
    paint.globalAlpha = .38;
    paint.drawImage(surface.image, 0, 0, tile.width, tile.height);
    paint.globalAlpha = 1;
    const grain = materialRandom(3059);
    for (let i = 0; i < 3600; i++) {
      paint.fillStyle = i % 2 ? "rgba(30,27,23,.12)" : "rgba(230,220,202,.13)";
      paint.fillRect(grain() * tile.width, grain() * tile.height, 1, 1);
    }
    surface.patterns.set(color, ctx.createPattern(tile, "repeat"));
  }
  return surface.patterns.get(color) || color;
}

function serralumeSlatePattern() {
  if (slatePattern) return slatePattern;
  const texture = document.createElement("canvas");
  texture.width = 144;
  texture.height = 112;
  const paint = texture.getContext("2d");
  const random = materialRandom(90177);
  paint.fillStyle = "#282b33";
  paint.fillRect(0,0,144,112);
  for (let row = 0; row < 16; row++) for (let column = -1; column < 12; column++) {
    const x = column * 12 + (row % 2) * 6, y = row * 7;
    const light = Math.round(37 + random()*51);
    paint.fillStyle = "rgb(" + light + "," + (light+5) + "," + (light+13) + ")";
    paint.fillRect(x+.5,y,10.8,6.2);
    paint.fillStyle = "rgba(208,216,222,.38)";
    paint.fillRect(x+.5,y+5.3,10.8,.8);
    paint.fillStyle = "rgba(23,20,21,.16)";
    paint.fillRect(x+2+random()*4,y+1,2+random()*4,1+random()*3);
  }
  slatePattern = ctx.createPattern(texture,"repeat");
  return slatePattern;
}

const serralumeWindowArt = ["janela-grade","janela-persiana"].map(name => {
  const image = new Image();
  image.src = "/serralume-art/" + name + ".png?v=fachada-2";
  return image;
});
function drawSerralumeWindow(building, floor, index, bottomLeft, bottomRight, topRight, topLeft) {
  const choice = Math.floor(bHash(building, 711 + floor * 13 + index) * serralumeWindowArt.length);
  const image = serralumeWindowArt[choice];
  if (!image.naturalWidth) return false;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(bottomLeft.x, bottomLeft.y);
  for (const point of [bottomRight, topRight, topLeft]) ctx.lineTo(point.x,point.y);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = "#28292a";
  ctx.fill();
  ctx.transform(topRight.x - topLeft.x, topRight.y - topLeft.y,
    bottomLeft.x - topLeft.x, bottomLeft.y - topLeft.y, topLeft.x, topLeft.y);
  const crop = choice === 0 ? [9,71,365,242] : [91,9,202,204];
  ctx.drawImage(image,...crop,0,0,1.04,1.04);
  ctx.restore();
  return true;
}

const sceneryArt = Object.fromEntries(
  ["arvore", "grama", "poste"].map(name => {
    const image = new Image();
    image.src = "/serralume-art/" + name + "-serralume.png";
    return [name, image];
  })
);
function isSerralumeScenery() {
  return world.cell.cx >= firstColumn;
}

let grassPattern;
function serralumeGroundPattern(ground) {
  const grass = sceneryArt.grama;
  if (!isSerralumeScenery() || (ground !== "grass" && ground !== "park") || !grass.naturalWidth)
    return PAT[ground];
  if (!grassPattern) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 192;
    const paint = tile.getContext("2d");
    paint.fillStyle = "#52663c";
    paint.fillRect(0, 0, 192, 192);
    // Keep the lawn continuous. The tufts add fine detail to its opaque base.
    paint.globalAlpha = .18;
    const random = materialRandom(4425);
    for (let i = 0; i < 760; i++) {
      const x = random() * 192, y = random() * 192, size = 7 + random() * 7;
      paint.drawImage(grass, x, y, size, size);
      if (x + size > 192) paint.drawImage(grass, x - 192, y, size, size);
      if (y + size > 192) paint.drawImage(grass, x, y - 192, size, size);
      if (x + size > 192 && y + size > 192) paint.drawImage(grass, x - 192, y - 192, size, size);
    }
    grassPattern = ctx.createPattern(tile, "repeat");
  }
  return grassPattern || PAT[ground];
}

const standardCanopies = drawCanopiesP;
drawCanopiesP = function () {
  const tree = sceneryArt.arvore;
  if (!isSerralumeScenery() || !tree.naturalWidth) return standardCanopies();
  const cameraEye = eye();
  for (const t of world.trees) {
    if (!inView(t.x - t.r * 2.5, t.y - t.r * 4, t.r * 5, t.r * 5)) continue;
    const elevation = 48 + t.r * 1.2;
    const crown = proj(t.x, t.y, elevation, cameraEye);
    const radius = t.r * projK(elevation);
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.28)";
    circle(t.x + 8, t.y + 4, t.r * .95);
    ctx.lineCap = "round";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#3a2a1a";
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(crown.x, crown.y);
    ctx.stroke();
    ctx.globalAlpha = Math.hypot(player.x - crown.x, player.y - crown.y) < radius * 1.05 ? .38 : .96;
    // The model render contains two trees. Use a single crown per map tree.
    ctx.drawImage(tree, 0, 0, 165, 150, crown.x - radius, crown.y - radius, radius * 2, radius * 2);
    ctx.restore();
  }
};

const standardStreetLamp = drawLampTall;
drawLampTall = function (lamp, cameraEye) {
  const image = sceneryArt.poste;
  if (!isSerralumeScenery() || !image.naturalWidth) return standardStreetLamp(lamp, cameraEye);
  const height = lamp.big ? 53 : 40;
  const width = height * image.naturalWidth / image.naturalHeight;
  const lightY = lamp.y - height + 3;
  ctx.save();
  ctx.translate(lamp.x, lamp.y);
  ctx.scale(-1, 1);
  ctx.drawImage(image, -width * .13, -height, width, height);
  ctx.restore();
  const lightX = lamp.x - width * .73;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const radius = lamp.big ? 19 : 14;
  const glow = ctx.createRadialGradient(lightX, lightY, 0, lightX, lightY, radius);
  glow.addColorStop(0, "rgba(222,241,255,.55)");
  glow.addColorStop(1, "rgba(184,219,255,0)");
  ctx.fillStyle = glow;
  circle(lightX, lightY, radius);
  ctx.restore();
};

restoreRun();

// Campanha de Serralume.
const serralumeCampaign = (() => {
  const chapters = [
    {name:"O último aviso", at:[34,0], tasks:[
      ["Sinal de Quarentena","inspect","Ligue o terminal e leia o alerta de evacuação."],
      ["Rua interditada","kill","Elimine os primeiros infectados perto do abrigo.",4],
      ["Última entrega","search","Revire três locais para localizar os suprimentos da equipe de evacuação.",3],
      ["Registro de saída","inspect","Recupere a lista de sobreviventes que deixaram o abrigo."],
      ["Rota da Vigília","inspect","Registre no terminal o destino do comboio."]]},
    {name:"O comboio desaparecido", at:[36,3], tasks:[
      ["Posto da Vigília","inspect","Procure a ordem de marcha do comboio no posto."],
      ["Estrada bloqueada","kill","Limpe a rua onde os veículos foram abandonados.",6],
      ["Carga desaparecida","search","Vasculhe quatro locais em busca da carga médica.",4],
      ["Canal de emergência","inspect","Anote a frequência deixada pela escolta."],
      ["O último chamado","inspect","Transmita a frequência e descubra a origem do pedido de socorro."]]},
    {name:"Vozes no rádio", at:[53,6], tasks:[
      ["Torre de Rádio","inspect","Localize o painel de controle da torre."],
      ["Antena cercada","kill","Elimine os infectados ao redor da torre.",8],
      ["Peças de reposição","search","Procure componentes em cinco locais do setor.",5],
      ["Sinal restaurado","inspect","Reative o transmissor de emergência."],
      ["Mensagem da prisão","inspect","Decifre a mensagem e anote o destino da escolta."]]},
    {name:"Pavilhão fechado", at:[54,19], tasks:[
      ["Portaria da prisão","inspect","Leia o registro de entrada dos detentos e da escolta."],
      ["Pátio tomado","kill","Elimine os infectados no setor da prisão.",10],
      ["Chaves do pavilhão","search","Vasculhe seis locais atrás das chaves e dos registros.",6],
      ["Ala de isolamento","inspect","Recupere o expediente sobre os primeiros infectados."],
      ["Transferência clandestina","inspect","Descubra quem mandou transferir os detentos para o laboratório."]]},
    {name:"Amostra zero", at:[47,18], tasks:[
      ["Laboratório do Dique","inspect","Localize o terminal de controle de amostras."],
      ["Contenção rompida","kill","Elimine os infectados que cercam o laboratório.",12],
      ["Cadeia de custódia","search","Vasculhe sete locais à procura de caixas lacradas.",7],
      ["Amostra zero","inspect","Copie o registro da primeira amostra infectada."],
      ["Ordens da Pedreira","inspect","Identifique a unidade que guardou o estoque final."]]},
    {name:"Fronteira Morta", at:[56,26], tasks:[
      ["Forte da Pedreira","inspect","Registre a chegada ao depósito militar."],
      ["Última linha","kill","Elimine os infectados no setor do forte.",16],
      ["Depósito selado","search","Vasculhe oito locais em busca do código do cofre.",8],
      ["Protocolo de abertura","inspect","Registre o código e recupere a ordem final de quarentena."],
      ["Fim da quarentena","inspect","Envie a prova e libere os estoques militares de Serralume."]]}
  ];
  const missions = chapters.flatMap((chapter, index) => chapter.tasks.map(([title, event, description, goal = 1], point) =>
    ({title, event, description, goal, at:chapter.at, chapter:index, point})));
  const extraGroups = [["AI1","casa",7,7,6,20,"Casas abandonadas","Rua sem saída","Atrás da barricada","Rádio quebrado","Frequência de socorro","Módulo de Rádio"],["hospital","hospital",8,8,8,25,"Estoque de emergência","Triagem tomada","Último plantão","Reserva lacrada","Remédio a caminho","Maleta de Antibióticos"],["AK4","veiculos",7,9,6,30,"Pela rota da escolta","Estrada congestionada","Motorista desaparecido","Último destino","Carga rastreada","Manifesto de Carga"],["BC20","prisao",10,10,10,35,"Armários da portaria","Corredor interditado","Cela de proteção","Chave mestra","Registro sob custódia","Chaveiro do Carcereiro"],["bunker","bunker",9,9,10,40,"Abrigo sem energia","Acesso comprometido","Quem manteve as luzes","Peça de reposição","Gerador de volta","Regulador de Tensão"],["AV19","rua",11,11,12,45,"Amostras abandonadas","Perímetro contaminado","Pesquisadora isolada","Prova da origem","Transporte selado","Frasco D-17"],["BE27","rua",11,11,12,50,"Rações da última linha","Portão sob pressão","Batedor perdido","Ordem de retirada","Mensagem ao comando","Ordem de Evacuação"],["AW2","rua",11,8,15,60,"Suprimentos para a travessia","Limpe a rota final","Último operador","O núcleo do farol","Serralume no ar","Núcleo do Transmissor"]];
  for (const group of extraGroups) {
    const [origin,kind,safe,delivery,search,kill,lootTitle,killTitle,rescueTitle,huntTitle,deliveryTitle,item] = group;
    const cells = [...serralumeParts.values()];
    const site = cells.find(cell => cell.code === origin) ||
      cells.filter(cell => cell.landmark === origin).sort((a,b) => a.tier-b.tier)[0];
    if (!site) throw Error("Setor de missão indisponível: " + origin);
    const base = OUTPOSTS[delivery], safeBase = OUTPOSTS[safe], at=[site.cx,site.cy];
    missions.push(
      {title:lootTitle,event:"search",description:"Vasculhe "+search+(kind==="veiculos"?" veículos abandonados.":kind==="rua"?" pontos do setor.":" pontos em "+kind+"."),goal:search,at,kind,extra:true},
      {title:killTitle,event:"kill",description:"Elimine "+kill+" infectados no setor.",goal:kill,at,damage:20,extra:true},
      {title:rescueTitle,event:"rescue",description:"Resgate o sobrevivente e escolte-o até "+safeBase.name+".",goal:2,at,kind,safe,speed:10,extra:true},
      {title:huntTitle,event:"hunt",description:"Encontre "+item+" no ponto marcado.",goal:1,at,kind,item,extra:true},
      {title:deliveryTitle,event:"delivery",description:"Entregue "+item+" em "+base.name+".",goal:1,at:[base.cx,base.cy],delivery,item,damage:50,speed:25,extra:true}
    );
  }
  const implantChance = .0005;
  const legendaryChance = .02;
  const normalize = state => {
    const index = Math.max(0, Math.min(missions.length, Number.isInteger(state?.index) ? state.index : 0));
    const goal = missions[index]?.goal || 1;
    const count = Math.max(0, Math.min(goal - 1, Number.isInteger(state?.count) ? state.count : 0));
    return {index, count};
  };
  function advance(state, event, x, y) {
    const mission = missions[state.index];
    if (!mission || mission.event !== event || (event !== "rescue" || state.count === 0) && (mission.at[0] !== x || mission.at[1] !== y)) return state;
    return state.count + 1 >= mission.goal ? {index:state.index + 1, count:0} : {index:state.index, count:state.count + 1};
  }
  function creditPools(catalog) {
    const eligible = Object.entries(catalog)
      .filter(([, item]) => item.price > 0 && !item.mimic && !item.kitOnly && !item.craftOnly && !item.event && !item.noTrade)
      .sort(([a, x], [b, y]) => x.price - y.price || a.localeCompare(b));
    return [eligible.filter(([, item]) => !item.tier).slice(0,3),
      eligible.filter(([, item]) => item.tier === 2).slice(0,2),
      Object.entries(catalog).filter(([, item]) => item.tier === 3 && !item.err && !item.mimic && !item.event && !item.kitOnly && !item.noTrade).sort(([a], [b]) => a.localeCompare(b)).slice(0,2)].map(pool => pool.map(([id]) => id));
  }
  function reward(index, requiredChapter, implantRoll, weaponRoll, hunter = 0) {
    const weaponBonus = Math.min(100, Math.max(0, Number(hunter) || 0));
    const chapter = Math.floor(index / 5);
    return {tier: chapter < requiredChapter ? 0 : chapter >= 5 ? 3 : chapter >= 3 ? 2 : chapter >= 1 ? 1 : 0,
      legendary: chapter >= 6 && chapter >= requiredChapter && weaponRoll < legendaryChance * (1 + weaponBonus / 100),
      implant: implantRoll < implantChance, permitted:chapter >= requiredChapter};
  }
  return {chapters, missions, normalize, advance, creditPools, reward, implantChance, legendaryChance};
})();
if (typeof module !== "undefined") module.exports = serralumeCampaign;

const serralumeConvoyCargo = (() => {
  // Cada peso é uma chance por carga em 10.000. Um sorteio, no máximo um prêmio.
  const prizes = [
    ["weapon", "besta", "Besta", 35],
    ["implant", "implante_24", "Tambor do Caos", 20],
    ["mat", "cofre1m", "Cofre 1.000.000", 15],
    ["implant", "implante_10", "Coluna de Titânio", 20],
    ["implant", "implante_23", "Máscara da Folia", 33],
    ["clothing", "mask_vendetta", "Máscara Vendetta", 99],
    ["clothing", "cape_hood", "Capa com Capuz", 89],
    ["mat", "reset_stats", "Cartão de Reset", 9],
    ["weapon", "vingador_saque", "Sniper do Vingador (Saqueada)", 4],
    ["implant", "x_salvage", "X-Salvage", 9]
  ].map(([kind,id,name,weight])=>Object.freeze({kind,id,name,weight}));
  function select(ticket) {
    if (!Number.isInteger(ticket) || ticket < 0 || ticket >= 10000) throw new RangeError("Sorteio da carga inválido");
    let remaining = ticket;
    for (const prize of prizes) {
      if (remaining < prize.weight) return prize;
      remaining -= prize.weight;
    }
    return null;
  }
  return Object.freeze({prizes:Object.freeze(prizes),select});
})();
if (typeof module !== "undefined") module.exports = serralumeConvoyCargo;

// Evento disponível somente na prévia de Serralume.
function installSerralumeConvoy(campaignProgress) {
  const params = new URLSearchParams(location.search);
  const accountCheckpoint = typeof serralumeUsesCheckpoint !== "undefined" && serralumeUsesCheckpoint;
  const demo = false;
  
  const key = "fm-serralume-comboio-v1" + (demo ? "-demo" : "");
  const sector = cellAt(36, 3);
  const cargoValue = 1800, bonusValue = 1200, guardCount = 4;
  const stages = ["cargo", "choice", "rescue", "done", "rescued"];
  const {prizes, select} = serralumeConvoyCargo;
  let state = {stage:"cargo", kills:0, prize:-1, collected:false};

  try {
    const saved = accountCheckpoint ? {
      stage:stages[save.stats?.serralumeConvoyStage],
      kills:save.stats?.serralumeConvoyKills,
      prize:save.stats?.serralumeConvoyPrize,
      collected:save.stats?.serralumeConvoyCollected === 1
    } : JSON.parse(localStorage.getItem(key));
    if (stages.includes(saved?.stage)) state = {
      stage:saved.stage, kills:Math.min(guardCount, Math.max(0, saved.kills | 0)),
      prize:Number.isInteger(saved.prize) && prizes[saved.prize] ? saved.prize : -1,
      collected:saved.collected === true
    };
  } catch {}
  let announced = false;
  let payoutPending = false;
  let activeWorld, cargo, driver;
  let guards = new Set();
  const panel = document.createElement("aside");
  panel.setAttribute("aria-label", "Rádio do comboio");
  Object.assign(panel.style, {position:"fixed", right:"14px", bottom:"22px", zIndex:30,
    width:"min(350px, 48vw)", background:"#141812ed", border:"1px solid #b08b49", borderRadius:"8px",
    padding:"10px 12px", color:"#f4e8cc", font:"14px system-ui", pointerEvents:"none"});
  const heading = document.createElement("strong");
  heading.textContent = "Rádio · Comboio Perdido";
  const message = document.createElement("p");
  message.setAttribute("role", "status");
  message.style.margin = "6px 0";
  const choices = document.createElement("div");
  function button(label, action) {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = label;
    node.style.cssText = "margin:3px 6px 0 0;pointer-events:auto";
    node.onclick = action;
    choices.append(node);
    return node;
  }
  const leave = button("Ficar com a carga", () => choose(false));
  const rescue = button("Procurar o motorista", () => choose(true));
  const rare = document.createElement("div");
  const claim = document.createElement("button");
  claim.type = "button";
  claim.style.pointerEvents = "auto";
  claim.onclick = collectPrize;
  rare.append(claim);
  panel.append(heading, message, choices, rare);
  document.body.append(panel);

  function persist() {
    if (accountCheckpoint) {
      save.stats ||= {};
      save.stats.serralumeConvoyStage = stages.indexOf(state.stage);
      save.stats.serralumeConvoyKills = state.kills;
      save.stats.serralumeConvoyPrize = state.prize;
      save.stats.serralumeConvoyCollected = Number(state.collected);
    } else {
      try { localStorage.setItem(key, JSON.stringify(state)); } catch {}
    }
  }
  function eligible() { return demo || campaignProgress() >= 5; }
  function atSite() { return world.cell === sector && !game.inside; }
  function closeTo(point) { return point && Math.hypot(player.x - point.x, player.y - point.y) <= 42; }
  function freePoint(origin, min, max, enemy = false) {
    for (let radius = min; radius <= max; radius += 16)
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8;
        const x = origin.x + Math.cos(angle) * radius, y = origin.y + Math.sin(angle) * radius;
        if (x >= 45 && y >= 45 && x < WORLD_W - 45 && y < WORLD_H - 45 &&
            walkable(x, y, 18) && (!enemy || (serralumeStreetSpawnClear(x,y,120) &&
              ![...guards].some(guard => Math.hypot(guard.x-x,guard.y-y)<40)))) return {x, y};
      }
    return null;
  }
  function sites() {
    const center = {x:MID_X, y:MID_Y};
    const car = world.cars.filter(car => Number.isFinite(car.x) && Number.isFinite(car.y))
      .sort((a,b) => Math.hypot(a.x-center.x, a.y-center.y) - Math.hypot(b.x-center.x, b.y-center.y))[0];
    cargo = freePoint(car || center, 40, 136) || freePoint(center, 0, 320);
    driver = cargo && (freePoint(cargo, 210, 386) || freePoint(cargo, 90, 194));
  }
  function reconcileGuards() {
    for (const guard of guards) if (!zombies.includes(guard) || guard.dead) guards.delete(guard);
    if (state.stage !== "rescue" || !driver) return;
    const missing = guardCount - state.kills - guards.size;
    for (let i = 0; i < missing; i++) {
      const zone = 80 + (i + guards.size) * 24;
      const pos = freePoint(driver, zone, zone + 128, true);
      if (!pos) break;
      const guard = makeZombie(pos.x, pos.y, "walker", world.cell.zone);
      // Os infectados ficam perto do motorista e começam fora da interação.
      zombies.push(guard);
      guards.add(guard);
    }
  }
  function claimPending() {
    const amount = state.stage === "cargo" ? 0 : cargoValue + (state.stage === "rescued" ? bonusValue : 0);
    const ledger = demo ? "serralumeConvoyDemoPaid" : "serralumeConvoyPaid";
    save.stats ||= {};
    const paid = Number(save.stats[ledger]) || 0;
    const delta = amount - paid;
    if (delta <= 0 || payoutPending) return;
    payoutPending = true;
    game.money += delta;
    save.stats[ledger] = amount;
    logMoney("Missão", ledger, delta);
    const convoyEntry = save.dinLog.at(-1);
    checkpoint("recompensa do Comboio Perdido").then(ok => {
      if (ok) return;
      game.money -= delta;
      save.stats[ledger] = paid;
      const entryIndex = save.dinLog.indexOf(convoyEntry);
      if (entryIndex >= 0) save.dinLog.splice(entryIndex, 1);
    }).finally(() => { payoutPending = false; });
  }
  function collectPrize() {
    const prize = prizes[state.prize];
    if (!prize || state.collected || !atSite() || !closeTo(cargo) || payoutPending) return;
    if (prize.kind === "weapon") {
      const inst = newInst(prize.id);
      inst.loot = true;
      if (!addWeapon(inst)) { toast("Mochila cheia. O prêmio continua na carga."); return; }
      registerWeapon(inst.id);
    } else if (prize.kind === "implant") {
      if (player.bag.length >= BAG_MAX || packUsed() >= packCapacity()) {
        toast("Abra espaço para o implante. O prêmio continua na carga.");
        return;
      }
      player.bag.push(newImplant(prize.id));
    } else if (prize.kind === "mat") {
      if (!addMat(prize.id, 1)) { toast("Mochila cheia. O prêmio continua na carga."); return; }
    } else {
      save.clothesOwned ||= {};
      save.clothesOwned[prize.id] = true;
    }
    state.collected = true;
    persist();
    checkpoint("prêmio da carga do Comboio Perdido");
    toast("Prêmio da carga: " + prize.name);
    update();
  }
  function choose(findDriver) {
    if (!atSite() || !closeTo(cargo) || state.stage !== "choice" || (findDriver && !driver)) return;
    state.stage = findDriver ? "rescue" : "done";
    persist();
    reconcileGuards();
    toast(findDriver ? "Rádio: o motorista está adiante. Elimine os infectados que o cercam." :
      "Rádio: carga recuperada. Você pode voltar ao refúgio.");
    update();
  }
  function direction(point) {
    if (!point) return "";
    if (closeTo(point)) return " · E para interagir";
    const dx = point.x - player.x, dy = point.y - player.y;
    const bearing = [Math.abs(dx)>25 && (dx>0 ? "leste" : "oeste"), Math.abs(dy)>25 && (dy>0 ? "sul" : "norte")].filter(Boolean).join(" / ");
    return " · " + bearing + " · " + Math.round(Math.hypot(dx,dy)) + " m";
  }
  function update() {
    panel.hidden = !eligible() || world.cell.cx < firstColumn || !!game.menu ||
      ((state.stage === "done" || state.stage === "rescued") && !atSite());
    if (panel.hidden) return;
    if (!announced && state.stage === "cargo") {
      announced = true;
      toast("Rádio: comboio perdido em " + sector.code + ". Carga abandonada. Motorista desaparecido.");
    }
    if (atSite() && activeWorld !== world) {
      activeWorld = world;
      sites();
    }
    if (atSite()) reconcileGuards();
    claimPending();
    choices.hidden = state.stage !== "choice" || !atSite() || !closeTo(cargo);
    rescue.disabled = !driver;
    const prize = prizes[state.prize];
    rare.hidden = !prize || state.collected || !atSite() || !closeTo(cargo);
    claim.textContent = prize ? "Recolher " + prize.name : "";
    claim.disabled = payoutPending;
    leave.disabled = payoutPending;
    message.textContent = state.stage === "cargo" ? "Localize a carga do comboio em " + sector.code + (atSite() ? direction(cargo) : "") :
      state.stage === "choice" ? "Carga recuperada · $1.800. Parta ou procure o motorista por mais $1.200." + (atSite() && !closeTo(cargo) ? direction(cargo) : "") :
      state.stage === "rescue" ? "Resgate o motorista em " + sector.code + " · Infectados " + state.kills + "/" + guardCount + (atSite() ? direction(driver) : "") :
      state.stage === "rescued" ? "Motorista resgatado · $3.000 em recompensas." : "Comboio encerrado · $1.800 pela carga.";
  }

  const priorInteract = interact;
  interact = function () {
    if (eligible() && atSite() && !game.menu && !game.found) {
      if (state.stage === "cargo" && closeTo(cargo)) {
        const prize = select(Math.floor(Math.random() * 10000));
        state.prize = prize ? prizes.indexOf(prize) : -1;
        state.stage = "choice";
        persist();
        update();
        return;
      }
      if (state.stage === "rescue" && closeTo(driver)) {
        if (state.kills < guardCount) toast("O motorista está cercado. Elimine os infectados primeiro.");
        else {
          state.stage = "rescued";
          persist();
          toast("Motorista resgatado · bônus de $1.200");
          update();
        }
        return;
      }
    }
    return priorInteract();
  };
  const priorKill = killZombie;
  killZombie = function (enemy, ...args) {
    const tagged = guards.has(enemy) && !enemy.dead;
    const result = priorKill(enemy, ...args);
    if (tagged && enemy.dead && state.stage === "rescue") {
      guards.delete(enemy);
      state.kills++;
      persist();
      update();
    }
    return result;
  };
  const priorWorld = drawWorld;
  drawWorld = function () {
    priorWorld();
    if (!eligible() || !atSite()) return;
    const target = state.stage === "rescue" ? driver : ["cargo","choice"].includes(state.stage) ? cargo : null;
    if (!target) return;
    ctx.save();
    ctx.strokeStyle = "#ffda7d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(target.x, target.y, 17, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    txt(state.stage === "rescue" ? "MOTORISTA" : "CARGA DO COMBOIO", target.x, target.y - 21, 11, "#ffe1a2", "center", true);
    ctx.restore();
  };

  if (demo) {
    gotoCell(sector, () => { sites(); return cargo || {x:MID_X,y:MID_Y}; });
    updateCam(0);
  }
  setInterval(update, 250);
  update();
}

(() => {
  const {missions, normalize, advance, creditPools, reward} = serralumeCampaign;
  const storageKey = "fm-serralume-campanha-v1";
  const accountCheckpoint = typeof serralumeUsesCheckpoint !== "undefined" && serralumeUsesCheckpoint;
  let state = accountCheckpoint ? normalize({
    index:save.stats?.serralumeMission, count:save.stats?.serralumeMissionCount
  }) : normalize(null);
  if (!accountCheckpoint) { try { state = normalize(JSON.parse(localStorage.getItem(storageKey))); } catch {} }
  function syncTraining() {
    game.serralumeTraining = missions.slice(30,state.index).reduce((sum,mission) => ({
      damage:sum.damage+(mission.damage || 0),speed:sum.speed+(mission.speed || 0)
    }),{damage:0,speed:0});
  }
  syncTraining();
  const pools = creditPools(IMP);
  const legendary = SERRALUME_GOLD_WEAPONS;
  const reducedMissionMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const missionStyle = document.createElement("style");
  missionStyle.textContent = "@keyframes fmSerralumeMissionGlow{50%{box-shadow:0 0 20px #e7a7358c,inset 0 0 12px #8b662b4d}}.fm-serralume-mission-active{box-shadow:0 0 12px #e7a73552,inset 0 0 8px #8b662b38;animation:fmSerralumeMissionGlow 2s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.fm-serralume-mission-active{animation:none}}";
  document.head.append(missionStyle);
  const hud = document.createElement("aside");
  Object.assign(hud.style, {position:"fixed", zIndex:30, width:"206px", maxHeight:"38px",
    boxSizing:"border-box", overflowY:"auto", scrollbarWidth:"thin", overscrollBehavior:"contain",
    transformOrigin:"top left", background:"#141812ed", border:"1px solid #b08b49",
    borderRadius:"5px", padding:"3px 6px", color:"#f4e8cc", font:"10px/1.25 system-ui"});
  hud.setAttribute("aria-label", "Missão de Serralume");
  document.body.append(hud);
  function positionMissionHud() {
    const box = document.getElementById("game").getBoundingClientRect();
    const scale = box.width / UI_W;
    const inHub = game.hub && !game.over;
    hud.style.width = inHub ? "606px" : "206px";
    hud.style.left = (box.left + (inHub ? 311 : 523) * scale) + "px";
    hud.style.top = (box.top + (inHub ? 552 : 8) * box.height / UI_H) + "px";
    hud.style.transform = "scale(" + scale + ")";
  }
  new ResizeObserver(() => {
    hud.style.pointerEvents = hud.scrollHeight > hud.clientHeight ? "auto" : "none";
  }).observe(hud);
  new ResizeObserver(positionMissionHud).observe(document.getElementById("game"));
  window.addEventListener("resize", positionMissionHud);
  const inRegion = () => world?.cell?.cx >= firstColumn;
  const isHere = mission => mission && world.cell.cx === mission.at[0] && world.cell.cy === mission.at[1];
  // Ajuda somente visual: não altera o progresso nem os saves da campanha.
  const MISSION_HINT_DELAY_MS = 120000;
  let hintEnteredAt = null;
  let hintMissionIndex = -1;
  function missionHintActive(mission) {
    if (!mission || !isHere(mission)) {
      hintEnteredAt = null;
      hintMissionIndex = state.index;
      return false;
    }
    if (hintMissionIndex !== state.index || hintEnteredAt === null) {
      hintMissionIndex = state.index;
      hintEnteredAt = Date.now();
    }
    return Date.now() - hintEnteredAt >= MISSION_HINT_DELAY_MS;
  }
  function objective(mission) {
    if (!isHere(mission) || game.inside) return null;
    const houses = world.buildings.filter(building => building.door);
    if (!houses.length) return null;
    const site = mission.chapter === 0 && mission.point === 0 ? houses.find(b => b.quarantine) : null;
    const prison = mission.chapter === 3 && mission.point === 0 ? houses.find(b => b.type === "prisao") : null;
    const house = site || prison || houses[Math.min(houses.length - 1, mission.point)];
    const door = doorFront(house);
    if (prison) {
      const direction = prison.facing === "up" ? -1 : 1;
      for (const distance of [68, 56, 44]) {
        const y = door.y + direction * distance;
        if (walkable(door.x, y, player.r + 4)) return {x:door.x,y};
      }
    }
    return door;
  }
  function updateHud() {
    setupExtraMission();
    hud.hidden = !inRegion() || !!game.menu;
    if (hud.hidden) return;
    positionMissionHud();
    const mission = missions[state.index];
    hud.classList.toggle("fm-serralume-mission-active", !!mission);
    activeSerralumeMissionSector = mission ? cellCode(...((mission.event === "rescue" && state.count) ? [OUTPOSTS[mission.safe].cx,OUTPOSTS[mission.safe].cy] : mission.at)) : null;
    if (!mission) {
      hud.textContent = "Campanha concluída · Estoques militares liberados · Dano +5,60% · Velocidade +2,80%";
      return;
    }
    const sector = cellCode(...((mission.event === "rescue" && state.count) ? [OUTPOSTS[mission.safe].cx,OUTPOSTS[mission.safe].cy] : mission.at));
    const hint = missionHintActive(mission);
    const target = mission.event === "inspect" && objective(mission);
    let action = "";
    if (hint) {
      action = mission.event === "inspect"
        ? (target ? " · AJUDA: procure o círculo dourado no chão e pressione E."
          : " · AJUDA: procure a entrada de um prédio no setor e pressione E no marcador.")
        : mission.event === "kill" ? " · AJUDA: elimine infectados neste setor."
        : " · AJUDA: vasculhe os locais deste setor.";
    }
    if (target && !hint) {
      const dx = target.x - player.x, dy = target.y - player.y;
      if (Math.hypot(dx, dy) <= 42) action = " · E para investigar";
      else action = " · " + [Math.abs(dx) > 26 && (dx > 0 ? "leste" : "oeste"),
        Math.abs(dy) > 26 && (dy > 0 ? "sul" : "norte")].filter(Boolean).join(" / ");
    }
    hud.textContent = `${state.index + 1}/${missions.length} · ${mission.title} · ${sector} — ${mission.description}` +
      (mission.goal > 1 ? " " + state.count + "/" + mission.goal : "") + action +
      (mission.damage || mission.speed ? " · Recompensa: " + [mission.damage && "+"+(mission.damage/100).toFixed(2)+"% dano",mission.speed && "+"+(mission.speed/100).toFixed(2)+"% velocidade"].filter(Boolean).join(" · ") : "") +
      (state.index >= 30 ? " · Dano +" + (game.serralumeTraining.damage/100).toFixed(2) + "% · Velocidade +" + (game.serralumeTraining.speed/100).toFixed(2) + "%" : "");
  }
  function record(event) {
    if (!inRegion()) return;
    const next = advance(state, event, world.cell.cx, world.cell.cy);
    if (next === state) return;
    if (next.index !== state.index) toast("Missão concluída: " + missions[state.index].title);
    state = next;
    syncTraining();
    hintEnteredAt = null;
    hintMissionIndex = state.index;
    if (accountCheckpoint) {
      save.stats ||= {};
      save.stats.serralumeMission = state.index;
      save.stats.serralumeMissionCount = state.count;
      checkpoint("campanha de Serralume");
    } else {
      try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
    }
    updateHud();
  }
  function matchesExtraSearch(mission, spot) {
    if (!mission?.extra || mission.event !== "search" || !isHere(mission)) return false;
    if (mission.kind === "veiculos") return !game.inside && spot.kind === "car";
    return mission.kind === "rua" || game.inside?.type === mission.kind;
  }
  function extraBuilding(mission) {
    const candidates = world.buildings.filter(h => h.enter && !h.safe && h.door);
    return candidates.find(h => h.type === mission.kind) || candidates.find(h => h.type === "casa") || candidates[0];
  }
  function extraTarget(mission) {
    if (mission.event === "delivery" || (mission.event === "rescue" && state.count)) {
      const id = mission.delivery ?? mission.safe;
      const base = OUTPOSTS[id];
      if (world.cell.cx !== base.cx || world.cell.cy !== base.cy || game.inside) return null;
      const building = world.outposts[id];
      return building ? doorFront(building) : null;
    }
    if (!isHere(mission)) return null;
    if (mission.event === "hunt" && mission.kind === "veiculos") {
      const car = !game.inside && world.cars.find(spot => spot.kind === "car");
      return car ? {x:car.x+car.w/2,y:car.y+car.h/2} : null;
    }
    if (mission.event === "rescue" || mission.event === "hunt") {
      const building = extraBuilding(mission);
      if (!game.inside) return building ? doorFront(building) : null;
      if (game.inside !== building || game.inside.level !== 0) return null;
      const npc = game.inside.interior.find(s => s.serralumeMission === state.index);
      if (mission.event === "rescue") return npc && {x:npc.x+14,y:npc.y+14};
      return missionInteriorPoint(building);
    }
    if (mission.event === "search" && !game.inside && !["rua","veiculos"].includes(mission.kind)) {
      const building = extraBuilding(mission);
      return building ? doorFront(building) : null;
    }
    const points = mission.event === "kill" ? Zs().filter(z=>z.hp>0&&!z.boss&&!z.dead) :
      (game.inside ? game.inside.interior : world.lootList).filter(spot=>spot.table && !spot.opened &&
        spot.searchable!==false && matchesExtraSearch(mission,spot))
        .map(spot=>({x:spot.x+spot.w/2,y:spot.y+spot.h/2}));
    if (!points.length && mission.event === "search" && mission.kind === "rua" && !game.inside) { const h=extraBuilding(mission); if(h)return doorFront(h); }
    return points.reduce((nearest,point)=>!nearest ||
      Math.hypot(point.x-player.x,point.y-player.y)<Math.hypot(nearest.x-player.x,nearest.y-player.y)?point:nearest,null);
  }
  function missionInteriorPoint(h) {
    const level=h.levels[0];
    if (!level.serralumePoints) level.serralumePoints = new Map();
    if (!level.serralumePoints.has(state.index)) {
      const point=interiorSpot(level.interior,level.iw,level.ih);
      if (point) level.serralumePoints.set(state.index,point);
    }
    return level.serralumePoints.get(state.index);
  }
  const beforeExtraSurvivor = placeSurvivor;
  placeSurvivor = function(h) {
    beforeExtraSurvivor(h);
    const mission=missions[state.index];
    if (mission?.event!=="rescue" || !mission.extra || state.count || !isHere(mission) || h!==extraBuilding(mission)) return;
    const p=missionInteriorPoint(h);
    const list=h.levels[0].interior;
    if(p && !list.some(s=>s.serralumeMission===state.index))
      list.push({x:p.x-14,y:p.y-14,w:28,h:28,kind:"survivor",name:"Sobrevivente",opened:false,items:[],serralumeMission:state.index});
  };
  const beforeExtraPickup = pickupSurvivor;
  pickupSurvivor = function(spot) {
    const hadEscort=!!game.escort;
    beforeExtraPickup(spot);
    if(!hadEscort && game.escort && spot.serralumeMission===state.index){
      game.escort.serralumeMission=state.index;
      record("rescue");
    }
  };
  const beforeExtraDeliver = deliverSurvivor;
  deliverSurvivor = function() {
    if(game.escort?.serralumeMission!==state.index) return beforeExtraDeliver();
    const mission=missions[state.index];
    if(game.inside?.outpost!==mission.safe) {toast("Leve o sobrevivente a "+OUTPOSTS[mission.safe].name+".");return;}
    game.escort=null;
    record("rescue");
  };
  function setupExtraMission() {
    const mission=missions[state.index];
    if(!game.serralumeTraining) syncTraining();
    if(!mission?.extra) return;
    if(mission.event==="rescue"&&state.count&&!game.escort)
      game.escort={x:player.x,y:player.y,ang:0,stepDist:0,moving:false,serralumeMission:state.index};
    if(mission.event==="search"&&mission.kind==="veiculos"&&isHere(mission))
      for(const car of world.cars.slice(0,mission.goal)) {
        car.searchable=true;
        if(!world.lootList.includes(car)) lootable(world,car);
      }
  }
  function handleExtraInteract(mission) {
    if (game.menu || game.found) return false;
    if (mission.event !== "hunt" && mission.event !== "delivery") return false;
    if (mission.event==="hunt"&&!game.inside&&mission.kind!=="veiculos") return false;
    const target=extraTarget(mission);
    if(!target||Math.hypot(player.x-target.x,player.y-target.y)>42) return false;
    const item=mission.item;
    record(mission.event);
    toast(mission.event==="hunt"?item+" guardado para a entrega.":item+" entregue.");
    return true;
  }

  const drawBeforeMission = drawSerralumeGate;
  drawSerralumeGate = function () {
    drawBeforeMission();
    paintSerralumeMissionMarker();
  };
  const drawBeforeInteriorMission = drawInterior;
  drawInterior = function() {drawBeforeInteriorMission();paintSerralumeMissionMarker();};
  function paintSerralumeMissionMarker() {
    const mission = missions[state.index];
    if (!mission || (!mission.extra && (!isHere(mission) || game.inside))) return;
    let target = mission.event === "inspect" ? objective(mission) : null;
    if (mission.extra) target = extraTarget(mission);
    else if (mission.event !== "inspect") {
      const points = mission.event === "kill" ? zombies.filter(z => z.hp > 0 && !z.dead && !z.boss) :
        world.lootList.filter(spot => spot.table && !spot.opened && spot.searchable !== false && !SAFE_KINDS.includes(spot.kind))
          .map(spot => ({x:spot.x + spot.w / 2, y:spot.y + spot.h / 2}));
      target = points.reduce((nearest,point) => !nearest ||
        Math.hypot(point.x-player.x,point.y-player.y) < Math.hypot(nearest.x-player.x,nearest.y-player.y) ? point : nearest, null);
    }
    if (!target || !inView(target.x-53,target.y-35,106,70)) return;
    const pulse = reducedMissionMotion.matches ? .9 : .86 + Math.sin(game.time / 300) * .12;
    ctx.save();
    ctx.strokeStyle = "#ffe173";
    ctx.fillStyle = "rgba(249,176,49,.25)";
    ctx.lineWidth = 5;
    ctx.shadowColor = "#ffb841";
    ctx.shadowBlur = 19;
    ctx.globalAlpha = pulse;
    ctx.beginPath();
    ctx.ellipse(target.x, target.y + 6, 40, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    const actionable = mission.event === "inspect" || mission.event === "delivery" || (mission.event === "hunt" && (game.inside || mission.kind === "veiculos")) || (mission.event === "rescue" && game.inside && !state.count);
    const close = actionable && Math.hypot(player.x-target.x,player.y-target.y) <= 42;
    txt(close ? "E · INVESTIGAR" : "MISSÃO", target.x, target.y - 24, 15, "#fff2b3", "center", true);
    ctx.restore();
  };
  const priorInteract = interact;
  interact = function () {
    const mission = missions[state.index];
    if (mission?.extra && handleExtraInteract(mission)) return;
    const target = inRegion() && mission?.event === "inspect" && objective(mission);
    const nearby = target && mission.chapter === 3 && mission.point === 0 ? nearSpot() : null;
    const atPrisonDoor = nearby?.kind === "door" && nearby.house?.type === "prisao";
    if (target && !game.menu && !game.found && (atPrisonDoor || Math.hypot(player.x-target.x, player.y-target.y) <= 42)) {
      record("inspect");
      return;
    }
    return priorInteract();
  };
  const priorProgress = missionProgress;
  missionProgress = function (event, ...args) {
    const result = priorProgress(event, ...args);
    if (event === "kill" || (event === "search" && !missions[state.index]?.extra)) record(event);
    return result;
  };
  const priorOpen = openSpot;
  const priorPrepared = spotLootPrepared;
  let opening = null;
  openSpot = function (spot) {
    if (!inRegion() || spot.opened || game.found || !spot.table) return priorOpen(spot);
    opening = spot;
    try {
      const canCount = matchesExtraSearch(missions[state.index],spot);
      const result = priorOpen(spot);
      if (canCount && spot.opened) record("search");
      return result;
    } finally { opening = null; }
  };
  spotLootPrepared = function (spot, interior) {
    const items = priorPrepared(spot, interior);
    if (spot !== opening || (spot.table === "boss" && BOSSES[spot.bossId]?.model)) return items;
    const tier = serralumeTier(world.cell.cx - firstColumn, world.cell.cy);
    const chapterRequired = Math.min(5, Math.floor(tier * 6 / 9));
    const rules = reward(state.index, chapterRequired, Math.random(), Math.random(), player.fx.hunter);
    const grade = rules.permitted ? Math.min(3, Math.floor(state.index / 10) + 1) : 1;
    const cleaned = items.filter(item => {
      if (item.type === "implant") return false;
      if (item.type === "weapon") return (WDEF[item.inst?.id]?.rar ?? 4) <= grade;
      if (item.type === "vest") return rules.permitted && state.index >= 5;
      if (item.type === "mat" && item.id === "nucleo") return rules.permitted && state.index >= 20;
      return true;
    });
    if (rules.implant && rules.tier) {
      const areaTier = Math.min(rules.tier, 1 + Math.floor(chapterRequired / 2));
      const pool = pools[areaTier - 1];
      if (pool.length) cleaned.unshift({type:"implant", im:newImplant(pick(pool))});
    }
    if (rules.legendary && legendary.length) cleaned.unshift({type:"weapon", inst:newInst(pick(legendary))});
    if (!rules.permitted && !cleaned.length) cleaned.push({type:"mat", id:"sucata", amt:1});
    return cleaned;
  };
  setInterval(updateHud, 180);
  updateHud();
  installSerralumeConvoy(() => state.index);
  window.fmSerralumeCampaign = () => ({
    ...state, missions:missions.length, pools:pools.map(pool => pool.map(id => IMP[id].name)),
    sector:world.cell.code,
    target:missions[state.index]?.extra ? extraTarget(missions[state.index]) : missions[state.index] ? objective(missions[state.index]) : null
  });
})();



loadSprites();
ensureDaily();

fmInstallWeaponAudio();
fmBugs.start(); // botão "Reportar bug" (F8) e entrega das recompensas
fmPagamento.start(); // entrega dos créditos comprados (Pix/cartão)
if (grantMarcosMinigunToBackpack()) checkpoint("entrega da Minigun Vulcão Gêmeo");
fmGifts.start(); // correio: entrega presentes do ADM quando o jogo está pronto
fmWorld.start(); // consulta relógio oficial do servidor Supabase
fmEventoBug.start(); // carrega calendário, missão e bônus compartilhados por todos
if (save.name) fmSocial.start(); // publica posição somente após autenticação e nome definitivo
if (save.name) fmChat.start();   // chat global
// rodando pelo servidor local instalado: avisa que o jogo está aberto (o servidor fecha sozinho quando você sai)
if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
  setInterval(() => { fetch("/__ping", { cache: "no-store" }).catch(() => {}); }, 15000);
}
let last = performance.now();
function loop(now) {
  const dt = Math.max(0, Math.min(now - last, 50));
  last = now;
  if (game.msgT > 0) game.msgT -= dt;
  if (typeof statsWatch === "function") statsWatch();   // saiu dos atributos sem confirmar: devolve os pontos pendentes
  if (game.slashT > 0) game.slashT -= dt;
  if (game.banner && (game.banner.t -= dt) <= 0) game.banner = null;
  game.shake = Math.max(0, game.shake - dt * 0.03);
  game.hurtT = Math.max(0, game.hurtT - dt);
  player.flashT = Math.max(0, player.flashT - dt);
  game.pings = game.pings.filter((p) => (p.t -= dt) > 0);
  game.flashes = game.flashes.filter((f) => (f.t -= dt) > 0);
  game.floats = game.floats.filter((f) => (f.t -= dt) > 0);
  fmEventoBug.tick();
  syncBossSchedule();
  fmWorld.tick(); // relógio global e snapshots dos zumbis, inclusive durante pausas
  floorPursuitTick(now); // perseguidores atravessam a escada após 2 segundos
  groundDropsTick(now); // o prazo dos itens continua correndo mesmo com menus abertos
  fmGifts.expire(now);
  update(dt);
  tickWeaponAudio();
  tickCreeperScreams();
  missionAutoTick(now);
  if (!game.trans) {
    if (save.collection.implantReward === "pending" && !game.marketBusy && !game.updateSaving && !game.over && !game.quitting) deliverCollectionImplantReward();
    checkpointTick(dt);
  }
  draw();
  

requestAnimationFrame(loop);
}
// O VIP aparece apenas no rodapé HTML, nunca dentro do canvas.
function refreshVipFooter() {
  const el = document.getElementById("vip-footer");
  if (!el) return;
  let label, inactive = false;
  if (save.gm) label = "★ VIP ATIVO · Sem vencimento";
  else if (Number(save.vipUntil) > Date.now()) {
    label = "★ VIP ATIVO · Expira em " + new Date(save.vipUntil).toLocaleDateString("pt-BR");
  } else {
    inactive = true;
    label = Number(save.vipUntil) > 0 ? "VIP EXPIRADO" : "VIP INATIVO";
  }
  if (el.textContent !== label) el.textContent = label;
  el.classList.toggle("inactive", inactive);
}
refreshVipFooter();
setInterval(refreshVipFooter, 1000);
// Somente os três bônus da Trindade ficam visíveis fora da área do jogo.
function refreshTrindadeFooter() {
  const el = document.getElementById("trindade-footer");
  if (!el) return;
  const active = trindadeActive();
  el.hidden = !active;
  if (active) el.textContent = "TRINDADE ATIVA · Dano +35% · Corrida +35% · Armadura +35%";
}
refreshTrindadeFooter();
setInterval(refreshTrindadeFooter, 1000);
requestAnimationFrame(loop);

var equipmentPagesUI=window.fmEquipmentPages?.install({save,get player(){return player;},get game(){return game;},canvas:document.getElementById("game"),authenticated:()=>fmCloud.isActive(),userId:()=>fmCloud.userId(),atBase,now:()=>fmWorld.nowMs(),name:instName,packFree:()=>packCapacity()-packUsed(),vaultMax:fmVaultCapacity,selectFirst:()=>{player.cur=0;player.reloading=0;player.glockBurstLeft=0;player.passBurst=null;},checkpoint});if(equipmentPagesUI){const layoutEquipmentPages=()=>{equipmentPagesUI.layout();requestAnimationFrame(layoutEquipmentPages);};requestAnimationFrame(layoutEquipmentPages);}


fmBetaLoad().catch(console.warn);
