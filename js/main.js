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
