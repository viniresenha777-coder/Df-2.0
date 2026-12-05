"use strict";
// =====================================================================
//  Objetivos: história em capítulos, conquistas com 3 níveis, desafios
//  do dia, coleção de armas, estatísticas e eventos no mapa (hordas e
//  caixas de suprimentos que caem do céu). Tecla O abre o menu.
// =====================================================================
const STAT_IDS = ["kills", "dogs", "monsters", "bosses", "bossR5", "searches", "itemsTaken", "legendaries", "crafts", "upgrades", "nights",
  "dist", "foodEaten", "meleeKills", "rifleKills", "fireKills", "nightKills", "hordes", "airdrops", "travels", "deaths", "bestRarity"];
function S(id) { return (save.stats && save.stats[id]) || 0; }
function stat(id, n) { save.stats[id] = S(id) + (n == null ? 1 : n); game.objDirty = true; }
function statMax(id, v) { if (v > S(id)) { save.stats[id] = v; game.objDirty = true; } }
function registerWeapon(id) {
  const d = WDEF[id];
  if (!d || d.fists) return;
  if (!save.coll.includes(id)) { save.coll.push(id); game.objDirty = true; toast(`Nova arma na coleção: ${d.name} (${save.coll.length}/${COLL_TOTAL})`); }
  statMax("bestRarity", d.rar);
}
const COLL_TOTAL = WLIST.filter((d) => !d.fists).length;
function basesFound() { return save.outposts.filter(Boolean).length; }

// ---------- História ----------
const STORY = [
  { name: "Primeiro saque", text: "O rádio da base chia: 'Ninguém sobrevive de mãos vazias. Vasculhe o bairro.'", goal: "Vasculhe 5 lugares", val: () => S("searches"), n: 5, rw: { money: 1000, food: 2 } },
  { name: "Mãos à obra", text: "Os errantes estão chegando perto do Refúgio. Afaste-os.", goal: "Elimine 15 zumbis", val: () => S("kills"), n: 15, rw: { money: 1500, xp: 40 } },
  { name: "Arma de verdade", text: "Uma pistola não vai bastar lá fora. Ache algo melhor.", goal: "Consiga uma arma Incomum ou melhor", val: () => S("bestRarity"), n: 1, rw: { mats: { pecas: 2 } } },
  { name: "Catador", text: "Cada lata conta. Cada bala conta.", goal: "Pegue 30 itens", val: () => S("itemsTaken"), n: 30, rw: { money: 2000, med: 1 } },
  { name: "A primeira noite", text: "Quando o sol some, eles ficam mais numerosos. Aguente até o amanhecer.", goal: "Sobreviva a uma noite", val: () => S("nights"), n: 1, rw: { money: 2000, med: 1, xp: 80 } },
  { name: "Rumo ao leste", text: "Há sinal de rádio vindo da velha ferrovia. Talvez existam outros.", goal: "Descubra a Base 2", val: () => basesFound(), n: 2, rw: { money: 4000, mats: { sucata: 3 } } },
  { name: "Matilha", text: "Os cães infectados caçam em grupo. Diminua a matilha.", goal: "Elimine 10 cães infectados", val: () => S("dogs"), n: 10, rw: { money: 4000, xp: 150 } },
  { name: "Ferreiro", text: "A oficina dos postos transforma sucata em sobrevivência.", goal: "Melhore uma arma na oficina", val: () => S("upgrades"), n: 1, rw: { mats: { pecas: 4 } } },
  { name: "Maré morta", text: "O barulho atraiu uma horda inteira. Segure a linha.", goal: "Sobreviva a uma horda", val: () => S("hordes"), n: 1, rw: { money: 6000, xp: 250 } },
  { name: "Presente do céu", text: "Um avião ainda voa. Ele joga caixas de suprimentos na cidade.", goal: "Abra uma caixa de suprimentos", val: () => S("airdrops"), n: 1, rw: { mats: { eletronicos: 2 } } },
  { name: "O Forte", text: "Dizem que o Forte resistiu ao primeiro inverno. Descubra se é verdade.", goal: "Descubra a Base 3", val: () => basesFound(), n: 3, rw: { money: 10000, xp: 400 } },
  { name: "Mestre artesão", text: "Com as peças certas, dá para criar armas que ninguém mais tem.", goal: "Crie uma arma especial", val: () => S("crafts"), n: 1, rw: { mats: { nucleo: 1 } } },
  { name: "Mata-gigantes", text: "Os chefes guardam núcleos raros. Cace-os.", goal: "Derrote 3 chefes", val: () => S("bosses"), n: 3, rw: { money: 15000, xp: 600 } },
  { name: "Bastião", text: "Além do Forte, a cidade fica mais escura. O Bastião é o último ponto conhecido.", goal: "Descubra a Base 4", val: () => basesFound(), n: 4, rw: { money: 25000, xp: 800 } },
  { name: "Carne que não morre", text: "Os mutantes investem sem aviso. Aprenda a desviar.", goal: "Elimine 15 mutantes ou abominações", val: () => S("monsters"), n: 15, rw: { mats: { nucleo: 2 } } },
  { name: "A Muralha", text: "Bem a leste, uma muralha de contêineres. Há gente viva lá?", goal: "Descubra a Base 5", val: () => basesFound(), n: 5, rw: { money: 50000, xp: 1500 } },
  { name: "Lenda", text: "Armas lendárias só aparecem onde quase ninguém volta.", goal: "Consiga uma arma Lendária", val: () => S("bestRarity"), n: 4, rw: { money: 50000 } },
  { name: "Fim do mundo", text: "O que comanda a horda está nas áreas pretas e roxas do leste. Acabe com isso.", goal: "Derrote um chefe de área preta, roxa ou cinza", val: () => S("bossR5"), n: 1, rw: { money: 100000, xp: 4000, mats: { nucleo: 3 } } }
];

// ---------- Conquistas (bronze, prata, ouro) ----------
const ACH = [
  { id: "kills", name: "Exterminador", desc: "Elimine zumbis", val: () => S("kills"), t: [100, 1000, 10000] },
  { id: "dogs", name: "Domador", desc: "Elimine cães infectados", val: () => S("dogs"), t: [25, 150, 600] },
  { id: "monsters", name: "Caçador de monstros", desc: "Elimine mutantes e abominações", val: () => S("monsters"), t: [10, 80, 300] },
  { id: "bosses", name: "Mata-chefes", desc: "Derrote chefes", val: () => S("bosses"), t: [1, 10, 40] },
  { id: "searches", name: "Saqueador", desc: "Vasculhe lugares", val: () => S("searches"), t: [50, 500, 3000] },
  { id: "coll", name: "Colecionador", desc: "Encontre armas diferentes", val: () => save.coll.length, t: [10, 25, COLL_TOTAL] },
  { id: "legend", name: "Lendário", desc: "Pegue armas lendárias", val: () => S("legendaries"), t: [1, 5, 15] },
  { id: "dist", name: "Andarilho", desc: "Ande pela cidade (km)", val: () => Math.floor(S("dist") / 10000), t: [5, 50, 250] },
  { id: "nights", name: "Insone", desc: "Sobreviva a noites", val: () => S("nights"), t: [3, 15, 50] },
  { id: "nightKills", name: "Caçador noturno", desc: "Elimine zumbis à noite", val: () => S("nightKills"), t: [100, 1000, 5000] },
  { id: "melee", name: "Lâmina fria", desc: "Elimine zumbis corpo a corpo", val: () => S("meleeKills"), t: [50, 500, 3000] },
  { id: "rifle", name: "Atirador de elite", desc: "Elimine zumbis com rifles", val: () => S("rifleKills"), t: [50, 500, 3000] },
  { id: "fire", name: "Incendiário", desc: "Elimine zumbis com armas de fogo e chamas", val: () => S("fireKills"), t: [50, 400, 2000] },
  { id: "crafts", name: "Artesão", desc: "Crie armas especiais", val: () => S("crafts"), t: [1, 3, 6] },
  { id: "upgrades", name: "Engenheiro", desc: "Melhore armas na oficina", val: () => S("upgrades"), t: [5, 40, 150] },
  { id: "hordes", name: "Muralha humana", desc: "Sobreviva a hordas", val: () => S("hordes"), t: [1, 10, 40] },
  { id: "airdrops", name: "Olhos no céu", desc: "Abra caixas de suprimentos", val: () => S("airdrops"), t: [1, 10, 40] },
  { id: "bank", name: "Banqueiro", desc: "Tenha dinheiro guardado no banco", val: () => save.bank, t: [5000, 50000, 500000] },
  { id: "bases", name: "Explorador", desc: "Descubra bases", val: () => basesFound(), t: [2, 4, 5] },
  { id: "food", name: "Estômago forte", desc: "Coma ou beba", val: () => S("foodEaten"), t: [10, 60, 250] },
  { id: "level", name: "Veterano", desc: "Alcance níveis", val: () => player.level, t: [10, 50, 150] },
  { id: "travels", name: "Passageiro", desc: "Use a viagem rápida", val: () => S("travels"), t: [1, 15, 60] },
  { id: "cars", name: "Pirotécnico", desc: "Exploda carros", val: () => S("carsExploded"), t: [3, 30, 150] }
];
const MEDAL = [{ name: "Bronze", color: "#c08a5a", money: 3000, xp: 100 }, { name: "Prata", color: "#c8ccd0", money: 20000, xp: 600 }, { name: "Ouro", color: "#ffd25a", money: 80000, xp: 2500 }];

// ---------- Desafios do dia ----------
const DAILY_POOL = [
  { stat: "kills", n: 60, txt: "Elimine 60 zumbis" }, { stat: "searches", n: 25, txt: "Vasculhe 25 lugares" },
  { stat: "dogs", n: 12, txt: "Elimine 12 cães infectados" }, { stat: "meleeKills", n: 30, txt: "Elimine 30 zumbis corpo a corpo" },
  { stat: "nightKills", n: 40, txt: "Elimine 40 zumbis à noite" }, { stat: "airdrops", n: 1, txt: "Abra uma caixa de suprimentos" },
  { stat: "hordes", n: 1, txt: "Sobreviva a uma horda" }, { stat: "upgrades", n: 2, txt: "Faça 2 melhorias na oficina" },
  { stat: "bosses", n: 1, txt: "Derrote um chefe" }, { stat: "dist", n: 30000, txt: "Ande 3 km" },
  { stat: "itemsTaken", n: 40, txt: "Pegue 40 itens" }, { stat: "rifleKills", n: 25, txt: "Elimine 25 zumbis com rifles" },
  { stat: "fireKills", n: 25, txt: "Elimine 25 zumbis com armas de fogo e chamas" }, { stat: "monsters", n: 3, txt: "Elimine 3 mutantes ou abominações" },
  { stat: "carKills", n: 10, txt: "Elimine 10 zumbis com explosão de carro" }
];
function todayKey() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function ensureDaily() {
  const key = todayKey();
  if (save.daily && save.daily.date === key) return;
  const R = mulberry(parseInt(key.replace(/-/g, ""), 10)), pool = DAILY_POOL.slice(), list = [];
  for (let i = 0; i < 3; i++) list.push(pool.splice(Math.floor(R() * pool.length), 1)[0]);
  save.daily = { date: key, base: Object.assign({}, save.stats), list: list.map((d) => ({ stat: d.stat, n: d.n, txt: d.txt, done: false })) };
  persist();
}
function dailyVal(d) { return S(d.stat) - ((save.daily.base && save.daily.base[d.stat]) || 0); }

// ---------- Recompensas ----------
function collectPendingRewardMaterials() {
  let changed = false;
  for (const [id, qty] of Object.entries(save.pendingRewardMaterials)) {
    if (!addMat(id, qty)) continue;
    delete save.pendingRewardMaterials[id];
    changed = true;
  }
  return changed;
}
function giveReward(rw, title, sub) {
  const parts = [];
  if (rw.money) { save.bank += rw.money; logMoney("Recompensa", title, rw.money); parts.push(`$${rw.money} no banco`); }
  if (rw.xp) { gainXp(rw.xp); parts.push(`${rw.xp} XP`); }
  if (rw.food) { player.food += rw.food; parts.push(`${rw.food} comida`); }
  if (rw.med) { player.med += rw.med; parts.push(`${rw.med} kit médico`); }
  for (const [id, qty] of Object.entries(rw.mats || {})) {
    save.pendingRewardMaterials[id] = (save.pendingRewardMaterials[id] || 0) + qty;
    parts.push(`${qty} ${MATS[id].name.toLowerCase()}`);
  }
  collectPendingRewardMaterials();
  const pending = Object.keys(rw.mats || {}).some((id) => save.pendingRewardMaterials[id] > 0);
  const summary = sub || parts.join(" · ");
  game.banner = { text: title, sub: pending ? `${summary} · Materiais aguardam espaço na mochila` : summary, t: 3600, gold: true };
  sfx.level(); checkpoint("recompensa recebida");
}

// ---------- Checagem periódica ----------
function objectivesTick() {
  if (collectPendingRewardMaterials()) {
    toast("Materiais pendentes recebidos no inventário.");
    checkpoint("materiais pendentes recebidos");
  }
  ensureDaily();
  const h = Math.floor(game.clock / 60) % 24;
  if (game.lastHour != null && game.lastHour < 6 && h >= 6 && game.time > 60000) stat("nights");
  game.lastHour = h;
  const st = STORY[save.story];
  if (st && st.val() >= st.n) { save.story++; giveReward(st.rw, `Capítulo concluído: ${st.name}`); return; }
  for (const a of ACH) {
    const got = save.ach[a.id] || 0;
    if (got < 3 && a.val() >= a.t[got]) {
      save.ach[a.id] = got + 1;
      const m = MEDAL[got];
      giveReward({ money: m.money, xp: m.xp }, `Conquista ${m.name}: ${a.name}`);
      return;
    }
  }
  for (const d of save.daily.list) {
    if (!d.done && dailyVal(d) >= d.n) { d.done = true; giveReward({ money: 8000, xp: 300, mats: { pecas: 2, eletronicos: 1 } }, "Desafio do dia concluído!", d.txt); return; }
  }
  if (game.objDirty) { game.objDirty = false; persist(); }
}

// =====================================================================
//  Eventos: caixa de suprimentos e horda
// =====================================================================
// ---------- Evento de Natal: Caixas de Natal na rua (20% de chance em cada região, 2 caixas) ----------
const NATAL_BOX_CHANCE = 0.2, NATAL_BOX_COUNT = 2;
// música (2min40): solo de guitarra + arranjo de "Jingle Bells" (domínio público) feito para o jogo
const NATAL_MUSIC = new Audio("audio/natal_caixa.m4a?v=20261124-natal2");
NATAL_MUSIC.loop = true; NATAL_MUSIC.volume = 0; NATAL_MUSIC.preload = "auto";
const NATAL_BOX_ART = new Image();
NATAL_BOX_ART.src = "img/caixa_natal.webp?v=20261124-natal2";   // baú de presente (modelo 3D enviado pelo criador)
function spawnNatalBoxes() {
  if (typeof fmNatalActive === "function" && !fmNatalActive()) return;
  if (Math.random() >= NATAL_BOX_CHANCE) return;
  let made = 0;
  for (let t = 0; t < 400 && made < NATAL_BOX_COUNT; t++) {
    const x = rand(80, WORLD_W - 80), y = rand(80, WORLD_H - 80);
    if (!walkable(x, y, 26) || Math.hypot(x - player.x, y - player.y) < 260) continue;
    if (game.airdrops.some((a) => a.natal && Math.hypot(a.x - x, a.y - y) < 400)) continue;
    const o = { x: x - 15, y: y - 14, w: 30, h: 28, kind: "natalbox", table: "natal", name: "Caixa de Natal", opened: false, fall: 0, expire: Infinity, natal: true };
    o.world = world; world.loot.add(o); game.airdrops.push(o); made++;
  }
  if (made) game.banner = { text: "Caixas de Natal na região!", sub: `${made} presente${made > 1 ? "s" : ""} escondido${made > 1 ? "s" : ""} pela rua · podem ter a Pistola Natalina e Gorros de Natal`, t: 3600, gold: true };
}
// música de Natal enquanto houver caixa fechada na rua desta região:
// baixinha de longe e mais alta conforme você chega perto da caixa mais próxima
let natalMusicVol = 0;
function expireNatalBoxes() {
  if (typeof fmNatalActive !== "function" || fmNatalActive()) return;
  for (const a of game.airdrops || []) if (a.natal) {
    a.opened = true;
    (a.world || world)?.loot?.remove(a);
  }
  game.airdrops = (game.airdrops || []).filter(a => !a.natal);
  if (game.foundSpot?.natal || game.foundSpot?.table === "natal") { game.found = null; game.foundSpot = null; game.foundDrop = null; }
  if (game.search?.spot?.natal || game.search?.spot?.table === "natal") game.search = null;
  NATAL_MUSIC.pause(); NATAL_MUSIC.volume = 0; natalMusicVol = 0;
}
function natalMusicTick() {
  let near = Infinity;
  if (!game.inside && !game.over && MUSIC.on)
    for (const a of game.airdrops) if (a.natal && !a.opened) near = Math.min(near, Math.hypot(a.x + a.w / 2 - player.x, a.y + a.h / 2 - player.y));
  const want = near < Infinity;
  const target = want ? 0.06 + 0.64 * Math.pow(1 - Math.min(1, near / 1500), 1.7) : 0;
  natalMusicVol += (target - natalMusicVol) * 0.08;                 // muda o volume aos poucos
  if (want && NATAL_MUSIC.paused) NATAL_MUSIC.play().catch(() => {});
  if (!want && natalMusicVol < 0.01 && !NATAL_MUSIC.paused) NATAL_MUSIC.pause();
  NATAL_MUSIC.volume = Math.max(0, Math.min(1, natalMusicVol));
}
function hordeApproachPoint(radius) {
  const start = Math.random() * Math.PI * 2;
  for (const distance of [520, 380, 260, 140]) {
    for (let i = 0; i < 16; i++) {
      const angle = start + i * Math.PI / 8;
      const x = player.x + Math.cos(angle) * distance;
      const y = player.y + Math.sin(angle) * distance;
      if (x < radius || y < radius || x > WORLD_W - radius || y > WORLD_H - radius) continue;
      if (walkable(x, y, radius) && losClear(x, y, player.x, player.y)) return { x, y };
    }
  }
  return null;
}

function eventsTick(dt) {
  expireNatalBoxes();
  natalMusicTick();
  if (game.inside || game.over) return;
  game.evAir -= dt; game.evHorde -= dt;
  if (game.evAir <= 0) { spawnAirdrop(); game.evAir = rand(300000, 480000); }
  if (game.evHorde <= 0 && game.area >= 1 && !game.horde) { startHorde(); game.evHorde = rand(360000, 600000); }
  for (const a of game.airdrops) {
    if (a.fall > 0) {
      a.fall -= dt;
      if (a.fall <= 0) { makeNoise(a.x + a.w / 2, a.y + a.h / 2, 900, 0.7); game.flashes.push({ x: a.x + a.w / 2, y: a.y + a.h / 2, r: 90, t: 220 }); toast("A caixa de suprimentos caiu! Zumbis ouviram o barulho"); }
    }
    a.expire -= dt;
  }
  for (const a of game.airdrops.filter((o) => o.expire <= 0 || o.opened)) { world.loot.remove(a); }
  game.airdrops = game.airdrops.filter((o) => o.expire > 0 && !o.opened);
  const hd = game.horde;
  if (hd) {
    hd.timer -= dt;
    if (hd.spawned < hd.total && hd.timer <= 0) {
      hd.timer = 350;
      let next = null;
      const perp = hd.dir + Math.PI / 2, off = rand(-320, 320);
      for (let t = 0; t < 8; t++) {
        const x = player.x + Math.cos(hd.dir) * rand(680, 820) + Math.cos(perp) * off, y = player.y + Math.sin(hd.dir) * rand(680, 820) + Math.sin(perp) * off;
        if (x < 20 || y < 20 || x > WORLD_W - 20 || y > WORLD_H - 20 || !walkable(x, y, 16)) continue;
        const r = rowAt(y), z = makeZombie(x, y, pickZType(r), r);
        if (!walkable(x, y, z.r + 2)) continue;
        next = z;
        break;
      }
      if (!next) {
        const r = rowAt(player.y), type = pickZType(r);
        const point = hordeApproachPoint(ZTYPES[type].r + 2);
        if (point) next = makeZombie(point.x, point.y, type, r);
      }
      if (next) {
        next.horde = true;
        alertZombie(next);
        zombies.push(next);
        hd.spawned++;
      }
    }
    const survivors = zombies.filter((z) => z.horde && z.hp > 0);
    const alive = survivors.length;
    if (hd.spawned === hd.total && alive <= 2 && !adm.freeze && !zombieTargetHidden()) {
      for (const z of survivors) {
        const distance = Math.hypot(z.x - player.x, z.y - player.y);
        const inaccessible = distance > 1400 || !losClear(z.x, z.y, player.x, player.y);
        z.hordeBlockedMs = inaccessible ? (z.hordeBlockedMs || 0) + dt : 0;
        if (z.hordeBlockedMs < 12000) continue;
        z.hordeBlockedMs = 0;
        const point = hordeApproachPoint(z.r + 2);
        if (!point) continue;
        z.x = point.x;
        z.y = point.y;
        z.lose = z.stuckT = z.detourT = 0;
        alertZombie(z);
      }
    }
    hd.left = alive + (hd.total - hd.spawned);
    if (hd.spawned >= hd.total && alive === 0) {
      if (hd.killed >= hd.total * 0.6) { stat("hordes"); giveReward({ money: Math.round(3000 * econ().reward + game.area * 400), xp: 200 + game.area * 40, mats: { sucata: 3, pecas: 2 } }, "Horda derrotada!"); }
      else game.banner = { text: "A horda se dispersou", sub: "Você se afastou demais", t: 2600 };
      game.horde = null;
    }
  }
}
function spawnAirdrop() {
  for (let t = 0; t < 40; t++) {
    const a = Math.random() * 6.283, d = rand(700, 1300), x = player.x + Math.cos(a) * d, y = player.y + Math.sin(a) * d;
    if (x < 40 || y < 40 || x > WORLD_W - 40 || y > WORLD_H - 40 || !walkable(x, y, 30)) continue;
    const o = { x: x - 17, y: y - 15, w: 34, h: 30, kind: "airdrop", table: "airdrop", name: "Caixa de suprimentos", opened: false, fall: 5000, expire: 240000 };
    o.world = world; world.loot.add(o); game.airdrops.push(o);
    game.banner = { text: "Suprimentos caindo!", sub: "Siga a seta amarela até a caixa (some em 4 minutos)", t: 3200, gold: true };
    sfx.level();
    return;
  }
}
function startHorde() {
  const reg = diffOf(game.area);
  const total = regionOf(game.area) >= 6 ? 50
    : Math.round((10 + reg * 5 + (game.area % REGION_ROWS) * 2) * (isNight() ? 1.3 : 1));
  const dir = Math.random() * 6.283;
  game.horde = { total, spawned: 0, killed: 0, timer: 0, dir, left: total };
  const names = ["leste", "nordeste", "norte", "noroeste", "oeste", "sudoeste", "sul", "sudeste"];
  const idx = Math.round(((-dir + 6.283) % 6.283) / (Math.PI / 4)) % 8;
  game.banner = { text: "Uma horda se aproxima!", sub: `Vem do ${names[idx]} · ${total} zumbis · derrube a maioria para ganhar a recompensa`, t: 3600, color: "#e05a4a" };
  game.shake = 6;
  siren(); // sirene avisando a horda
}

// =====================================================================
//  Desenho: caixa no mapa, setas, rastreador e menu de objetivos
// =====================================================================
// presente embrulhado, com laço e brilho pulsando
function drawNatalBox(a) {
  const cx = a.x + a.w / 2, cy = a.y + a.h / 2, t = game.time / 1000, p = 0.5 + 0.5 * Math.sin(t * 3);
  if (NATAL_BOX_ART.complete && NATAL_BOX_ART.naturalWidth) {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 40 + 6 * p);
    g.addColorStop(0, `rgba(255,190,90,${0.16 + 0.1 * p})`); g.addColorStop(1, "rgba(255,80,60,0)");
    ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = g; circle(cx, cy, 40 + 6 * p); ctx.globalCompositeOperation = "source-over";
  } else {
    ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = `rgba(255,70,60,${0.12 + 0.12 * p})`; circle(cx, cy, 34 + 6 * p);
    ctx.fillStyle = `rgba(255,220,120,${0.08 + 0.08 * p})`; circle(cx, cy, 20); ctx.globalCompositeOperation = "source-over";
  }
  if (NATAL_BOX_ART.complete && NATAL_BOX_ART.naturalWidth) {
    const w = 46, h = w * NATAL_BOX_ART.naturalHeight / NATAL_BOX_ART.naturalWidth;
    ctx.fillStyle = "rgba(0,0,0,0.38)"; ctx.beginPath(); ctx.ellipse(cx + 3, a.y + a.h - 1, w * 0.48, 7, 0, 0, 6.283); ctx.fill();
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(NATAL_BOX_ART, cx - w / 2, a.y + a.h - h, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    for (let i = 0; i < 4; i++) { const ang = t * 0.8 + i * 1.571; circle(cx + Math.cos(ang) * 28, cy + Math.sin(ang) * 20 - 6, 1.6); }
    return;
  }
  ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.fillRect(a.x + 4, a.y + 5, a.w, a.h);
  ctx.fillStyle = "#b8202a"; ctx.fillRect(a.x, a.y + 5, a.w, a.h - 5);        // caixa
  ctx.fillStyle = "#d83a3a"; ctx.fillRect(a.x - 2, a.y, a.w + 4, 8);          // tampa
  ctx.fillStyle = "#f3d06a"; ctx.fillRect(cx - 3, a.y, 6, a.h); ctx.fillRect(a.x, cy - 1, a.w, 5);   // fita
  ctx.fillStyle = "#ffe08a";                                                   // laço
  ctx.beginPath(); ctx.ellipse(cx - 7, a.y - 3, 7, 4, -0.5, 0, 6.283); ctx.ellipse(cx + 7, a.y - 3, 7, 4, 0.5, 0, 6.283); ctx.fill();
  ctx.fillStyle = "#c99a2e"; circle(cx, a.y - 1, 3);
  ctx.fillStyle = "rgba(255,255,255,0.8)";                                     // flocos de neve em volta
  for (let i = 0; i < 4; i++) { const ang = t * 0.8 + i * 1.571; circle(cx + Math.cos(ang) * 24, cy + Math.sin(ang) * 18 - 4, 1.6); }
}
function drawAirdrops() {
  for (const a of game.airdrops) {
    if (!inView(a.x - 80, a.y - 200, a.w + 160, a.h + 260)) continue;
    if (a.natal) { drawNatalBox(a); continue; }
    const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
    if (a.fall > 0) {
      const k = a.fall / 5000, sy = cy - k * 160, sc = 1 + k * 0.6;
      ctx.fillStyle = `rgba(0,0,0,${0.35 * (1 - k)})`; ellipse(cx + 4, cy + 4, 20 * (1 - k * 0.5), 12 * (1 - k * 0.5));
      ctx.save(); ctx.translate(cx, sy); ctx.scale(sc, sc);
      ctx.fillStyle = "#d8d0b8"; ctx.beginPath(); ctx.arc(0, -34, 26, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = "#8a8070"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-26, -34); ctx.lineTo(-10, -6); ctx.moveTo(26, -34); ctx.lineTo(10, -6); ctx.moveTo(0, -60); ctx.lineTo(0, -6); ctx.stroke();
      ctx.fillStyle = "#4a5a3a"; ctx.fillRect(-14, -8, 28, 22); ctx.restore();
      continue;
    }
    ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.fillRect(a.x + 4, a.y + 4, a.w, a.h);
    ctx.fillStyle = "#4a5a3a"; ctx.fillRect(a.x, a.y, a.w, a.h);
    ctx.strokeStyle = "#2a3220"; ctx.lineWidth = 2; ctx.strokeRect(a.x + 1, a.y + 1, a.w - 2, a.h - 2);
    ctx.fillStyle = "#e8e0c0"; ctx.fillRect(a.x + a.w / 2 - 2, a.y, 4, a.h);
    const p = 0.5 + 0.5 * Math.sin(game.time / 200);
    ctx.fillStyle = `rgba(255,80,60,${0.5 + 0.5 * p})`; circle(a.x + a.w - 4, a.y + 4, 3);
    ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = `rgba(255,120,60,${0.15 * p})`; circle(cx, cy, 40); ctx.globalCompositeOperation = "source-over";
  }
}
function drawEventHud() {
  if (game.inside) return;
  for (const a of game.airdrops) {
    if (a.natal) continue;   // Caixas de Natal: sem seta, é preciso procurar
    const cx = (a.x + a.w / 2 - cam.x) * VIEW_ZOOM, cy = (a.y + a.h / 2 - cam.y) * VIEW_ZOOM;
    if (cx > 20 && cx < W - 20 && cy > 20 && cy < H - 20) continue;
    const ang = Math.atan2(cy - H / 2, cx - W / 2), r = Math.min(W / 2 - 40, H / 2 - 40) / Math.max(Math.abs(Math.cos(ang)) * (H / W) * 1.6, Math.abs(Math.sin(ang))) * 0.62;
    const ax = clamp(W / 2 + Math.cos(ang) * r * 1.6, 40, W - 40), ay = clamp(H / 2 + Math.sin(ang) * r, 40, H - 40);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang); poly([[16, 0], [-8, -10], [-3, 0], [-8, 10]], "#ffd96a"); ctx.restore();
    txt(`${Math.round(Math.hypot(a.x - player.x, a.y - player.y) / 10)} m`, ax, ay + 24, 11, "#ffd96a", "center", true);
  }
  if (game.horde) {
    const hd = game.horde;
    ctx.fillStyle = "rgba(60,10,10,0.75)"; rr(W / 2 - 90, 58, 180, 24, 12); ctx.fill();
    txt(`HORDA · ${hd.left} restantes`, W / 2, 75, 13, "#ff8a6a", "center", true);
  }
}
function drawObjTracker() {
  const st = STORY[save.story];
  if (!st || save.hud === 1) return;
  const x = W - 182, y = 200, v = Math.min(st.val(), st.n);
  ctx.globalAlpha = hudFade("ob", x, y, 172, 40);
  panel(x, y, 172, 40);
  txt(`★ ${st.name}`, x + 8, y + 15, 11, "#ffd96a", "left", true, 156);
  txt(st.goal, x + 8, y + 28, 9, "#c9c4ad", "left", false, 120);
  txt(`${v}/${st.n}`, x + 164, y + 28, 10, "#e5e0c8", "right", true);
  ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(x + 8, y + 33, 156, 3);
  ctx.fillStyle = "#ffd96a"; ctx.fillRect(x + 8, y + 33, 156 * (v / st.n), 3);
  ctx.globalAlpha = 1;
}

const COLLECTION_TIERS = [
  { rarity: "Incomum", name: "Verde", cost: 5000000, kills: 1000, region: 1, damage: 2 },
  { rarity: "Rara", name: "Azul", cost: 7000000, kills: 2000, region: 0, damage: 4 },
  { rarity: "Épica", name: "Roxa", cost: 10000000, kills: 3000, region: 3, damage: -10, speed: -10, xp: -35 },
  { rarity: "Lendária", name: "Dourada", cost: 12000000, kills: 4000, region: 4, damage: 15, speed: 20 },
  { rarity: "Especial", name: "Especial", cost: 15000000, kills: 5000, region: 7, damage: 20, speed: 25 },
  { rarity: "Mítica", name: "Mítica", credits: 1500, kills: 5000, region: 6, damage: 22, speed: 27 },
  { rarity: "Suprema", name: "Suprema", credits: 1800, kills: 6000, region: "serralume" }
];
function collectionZoneLabel(tier) {
  return tier.region === "serralume" ? "Serralume" : "Zona " + REGIONS[tier.region].name;
}
function collectionPrice(tier) {
  return tier.credits ? tier.credits.toLocaleString("pt-BR") + " créditos" : bankMoney(tier.cost);
}
function collectionRegionAvailable(tier) {
  return tier.region !== "serralume" || allCells().some(isSerralumeArea);
}
function collectionTierIndex(weapon) {
  return COLLECTION_TIERS.findIndex(tier => tier.rarity === weaponRarity(weapon).name);
}
const COLLECTION_WEAPONS = COLLECTION_TIERS.map((_, index) =>
  WLIST.filter(weapon => !weapon.fists && collectionTierIndex(weapon) === index));
function collectionTierWeapons(index) { return COLLECTION_WEAPONS[index]; }
function cleanCollection(data) {
  const level = clamp(Math.floor(Number(data?.level) || 0), 0, COLLECTION_TIERS.length);
  const tier = COLLECTION_TIERS[level];
  function items(entries, kind) {
    return Object.fromEntries(Object.entries(entries || {}).filter(([id, item]) =>
      item?.id === id && item.kind === kind && !item.validadeDias && validItem(item)));
  }
  return {
    weapons: items(data?.weapons, "weapon"),
    implants: items(data?.implants, "implant"),
    level,
    partialPaid: !!tier && data?.partialPaid === true,
    implantReward: ["pending", "delivered", "ineligible"].includes(data?.implantReward) ? data.implantReward : null,
    challenge: data?.challenge?.tier === level && tier
      ? { tier: level, kills: clamp(Math.floor(Number(data.challenge.kills) || 0), 0, tier.kills) }
      : null
  };
}
function collectionThreshold(index) {
  const weapons = collectionTierWeapons(index);
  if (!weapons?.length) return 0;
  let count = 0;
  for (const weapon of weapons) if (Object.hasOwn(save.collection.weapons, weapon.id)) count++;
  return count === weapons.length ? 1 : count >= Math.ceil(weapons.length / 2) ? 0.5 : 0;
}
function collectionComplete(index) {
  return collectionThreshold(index) === 1;
}
function collectionPrerequisites(index) {
  for (let i = 0; i <= index; i++) if (!collectionComplete(i)) return false;
  return true;
}
function collectionActiveBonus() {
  const { level, partialPaid } = save.collection;
  if (partialPaid && collectionThreshold(level) >= 0.5) return { index: level, fraction: 0.5 };
  for (let index = level - 1; index >= 0; index--) {
    if (COLLECTION_TIERS[index].damage && collectionComplete(index)) return { index, fraction: 1 };
  }
  return null;
}
function collectionMultiplier(field) {
  const active = collectionActiveBonus();
  return active ? 1 + (COLLECTION_TIERS[active.index][field] || 0) * active.fraction / 100 : 1;
}
function collectionCanChallenge(index) {
  return collectionThreshold(index) >= 0.5 && collectionPrerequisites(index - 1);
}
function collectionCountKill(z) {
  const challenge = save.collection.challenge;
  if (!challenge || z.boss) return;
  const tier = COLLECTION_TIERS[challenge.tier];
  if (tier.region === "serralume" ? !isSerralumeArea(world.cell) : regionOf(z.zone) !== tier.region) return;
  const target = tier.kills;
  if (challenge.kills >= target) return;
  challenge.kills++;
  if (challenge.kills === target) toast("Abates concluídos. Ative o conjunto na base.");
}
function collectionBlocksTeleport() {
  if (!save.collection.challenge) return false;
  toast("Teleporte bloqueado durante o desafio da Coleção.");
  return true;
}
function collectionWeaponUnlocked(id) {
  const tier = collectionTierIndex(WDEF[id]);
  return tier <= save.collection.level && (tier <= 0 || collectionPrerequisites(tier - 1));
}
function collectionItemEligible(entry, kind) {
  return entry?.kind === kind && !entry.validadeDias && !itemSaleLocked(entry);
}
function collectionToggleItem(kind, id) {
  if (game.updateSaving || game.marketBusy || game.over || game.quitting) return;
  const weapon = kind === "weapon";
  const stored = weapon ? save.collection.weapons : save.collection.implants;
  const base = atBase() && !fieldShelterActive();
  const item = stored[id];
  if (item) {
    if (!base) return toast("Vá até uma base para resgatar o item no baú.");
    const slots = fmVaultLayout(), index = slots.indexOf(null);
    if (index < 0) return toast("Baú cheio. Libere um espaço para resgatar.");
    item.fmVaultSlot = index;
    slots[index] = item;
    save.vault = slots.filter(Boolean);
    delete stored[id];
  } else {
    if (weapon && !collectionWeaponUnlocked(id)) return toast("Complete e ative os conjuntos anteriores primeiro.");
    const sources = weapon ? [player.pack, player.slots] : [];
    if (base) sources.push(save.vault);
    const eligible = entry => entry?.id === id && collectionItemEligible(entry, kind);
    const source = sources.find(entries => entries.some(eligible));
    if (!source) return toast(weapon ? "Procure um exemplar permanente e destravado na mochila, inventário ou baú da base." : "Guarde um implante permanente e destravado no baú da base.");
    const index = source.findIndex(eligible), instance = source[index];
    if (source === player.slots) {
      source[index] = null;
      if (index === player.cur) {
        player.reloading = 0;
        player.glockBurstLeft = 0;
        player.passBurst = null;
      }
    } else source.splice(index, 1);
    delete instance.fmVaultSlot;
    stored[id] = instance;
    const collection = save.collection;
    if (weapon && collection.partialPaid && collectionCanChallenge(collection.level) && collectionComplete(collection.level)) {
      collection.partialPaid = false;
      collection.level++;
      game.banner = { text: "Bônus completo da Coleção", sub: "Próxima raridade liberada", t: 2600, gold: true };
    }
  }
  if (!weapon && !item && !save.collection.implantReward && IMP_IDS.every(id => Object.hasOwn(stored, id))) {
    save.collection.implantReward = collectionHasShopToken() ? "ineligible" : "pending";
  }
  checkpoint(item ? "resgate da Coleção" : "depósito na Coleção");
  toast(item ? "Item devolvido ao baú da base." : "Item guardado na Coleção.");
}
function collectionChallengeAction() {
  if (game.updateSaving || game.marketBusy || !atBase() || fieldShelterActive()) return;
  const collection = save.collection, tier = COLLECTION_TIERS[collection.level];
  if (!tier || collection.partialPaid || !collectionCanChallenge(collection.level))
    return toast("Complete os conjuntos anteriores e encaixe pelo menos metade das armas deste conjunto.");
  if (!collectionRegionAvailable(tier)) return toast("Desafio Suprema disponível quando Serralume abrir.");
  if (!collection.challenge) {
    collection.challenge = { tier: collection.level, kills: 0 };
    checkpoint("início do desafio da Coleção");
    return toast(`Desafio iniciado. Elimine zumbis em ${collectionZoneLabel(tier)}.`);
  }
  if (collection.challenge.kills < tier.kills) return;
  if (tier.credits) {
    if (save.credits < tier.credits) return toast(`Você precisa de ${collectionPrice(tier)}.`);
    save.credits -= tier.credits;
  } else {
    if (game.money < tier.cost) return toast(`Leve ${collectionPrice(tier)} na mochila.`);
    game.money -= tier.cost;
    logMoney("Coleção", tier.name, -tier.cost);
  }
  const full = collectionComplete(collection.level);
  if (full) collection.level++;
  else collection.partialPaid = true;
  collection.challenge = null;
  checkpoint("ativação de conjunto da Coleção");
  toast(tier.damage ? `Conjunto ${tier.name} ativado com ${full ? "bônus completo" : "meio bônus"}!` : "Conjunto Suprema ativado!");
}
function collectionHasShopToken() {
  return save.collectionShopTokenFound || save.shopFreeUntil > 0 ||
    [...save.vault, ...player.pack].some(item => item?.kind === "mat" && item.id === "token_loja");
}
function deliverCollectionImplantReward() {
  if (collectionHasShopToken()) {
    save.collection.implantReward = "ineligible";
    return checkpoint("elegibilidade da Coleção de implantes");
  }
  const vaultHasSpace = save.vault.length < fmVaultCapacity();
  if (!vaultHasSpace && !player.slots.includes(null) && packUsed() >= packCapacity()) return;
  const weapon = newInst("minigun_inf");
  if (vaultHasSpace) {
    const slots = fmVaultLayout(), index = slots.indexOf(null);
    weapon.fmVaultSlot = index;
    save.vault.push(weapon);
  } else if (!addWeapon(weapon)) return;
  save.collection.implantReward = "delivered";
  registerWeapon(weapon.id);
  checkpoint("recompensa da Coleção de implantes");
  toast("Coleção de implantes completa! Minigun Infernal (Unlimited) recebida.");
}
function collectionOffer(kind, id) {
  if (kind === "implant") {
    const def = IMP[id];
    return !def.craftOnly && (def.price > 0 || def.kitOnly)
      ? { kind, id, name: def.kitOnly ? "Kit Mimic" : def.name, currency: "credits", price: fmCreditImplantPrice(id) }
      : null;
  }
  const def = WDEF[id];
  if (def.credits > 0) return { kind, id, name: def.name, currency: "credits", price: def.credits };
  return def.shop > 0 ? { kind, id, name: def.name, currency: "money", price: def.shop } : null;
}
function collectionOfferPrice(offer) {
  return offer.currency === "money" ? bankMoney(offer.price) : offer.price.toLocaleString("pt-BR") + " cr";
}
function buyCollectionOffer(offer) {
  if (game.updateSaving || game.marketBusy || game.quitting || game.over) return;
  if (!atBase() || fieldShelterActive() || (offer.kind === "implant" && !inSafe())) return toast("Vá até uma base para comprar.");
  if (offer.kind === "implant") buyCreditImplant(offer.id);
  else if (offer.currency === "credits") buyCreditWeapon(offer.id);
  else buyShopWeapon(offer.id);
}
function confirmCollectionPurchase() {
  const offer = game.collectionPurchase;
  game.collectionPurchase = null;
  if (!offer) return;
  const current = collectionOffer(offer.kind, offer.id);
  if (!current || current.price !== offer.price || current.currency !== offer.currency)
    return toast("O preço mudou. Selecione o item novamente.");
  if (!fmOwnsCreditImplant(offer.id)) buyCollectionOffer(current);
}
function drawCollectionPurchase(offer) {
  game.clicks.length = 0;
  ctx.fillStyle = "rgba(0,0,0,0.65)";
  ctx.fillRect(0, 0, W, H);
  rowBox(270, 195, 420, 162, false, "#b09a60");
  txt("Você deseja comprar?", 480, 227, 18, "#fff5ce", "center", true);
  txt(`${offer.name} · ${collectionOfferPrice(offer)}`, 480, 265, 15, "#e5e0c8", "center", false, 380);
  btn(318, 302, 145, 34, "Cancelar", () => { game.collectionPurchase = null; }, false);
  btn(496, 302, 145, 34, "Comprar", confirmCollectionPurchase, true);
}
const COLLECTION_REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)");
const COLLECTION_IMPLANTS = IMP_IDS.map(id => ({ id, name: IMP[id].name }));
const COLLECTION_WEAPON_SILHOUETTES = new Map();
function drawCollectionWeaponArt(weapon, x, y) {
  if (drawVingadorMenuArt(weapon, x, y, 88)) return;
  if (weapon.id === "brasa_fantasma") {
    const image = weaponIcon(weapon);
    if (image) {
      const width = 89, height = width * image.naturalHeight / image.naturalWidth;
      ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
      return;
    }
  }
  const style = COLLECTION_WEAPON_ICON_STYLE[weapon.id];
  if (!style) return drawWeaponSide(weapon, x, y, 0.47);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(style.angle);
  if (style.flipY) ctx.scale(1, -1);
  drawWeaponSide(weapon, 0, 0, style.scale);
  ctx.restore();
}
const COLLECTION_WEAPON_ICON_STYLE = {
  machado: { angle: Math.PI / 3, scale: 0.33 },
  katana_dragao: { angle: 0, scale: 0.47, flipY: true },
  empaladora_rr10: { angle: Math.PI / 14, scale: 0.65 },
  dominadora_x10: { angle: Math.PI / 17, scale: 0.62 }
};
function drawCollectionWeapon(weapon, x, y, owned) {
  if (owned) return drawCollectionWeaponArt(weapon, x, y);
  const art = weapon.id === "vingador" && FM_VINGADOR_CREDIT_ART.naturalWidth ? FM_VINGADOR_CREDIT_ART
    : weapon.id === natalFlamer.id ? natalFlamerArt.naturalWidth : weaponIcon(weapon);
  let entry = COLLECTION_WEAPON_SILHOUETTES.get(weapon.id);
  if (!entry || entry.art !== art) {
    const canvas = entry?.canvas || document.createElement("canvas");
    canvas.width = 104;
    canvas.height = 44;
    const original = ctx;
    ctx = canvas.getContext("2d");
    try {
      drawCollectionWeaponArt(weapon, 52, 22);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = "#101410";
      ctx.fillRect(0, 0, 104, 44);
    } finally { ctx = original; }
    entry = { art, canvas };
    COLLECTION_WEAPON_SILHOUETTES.set(weapon.id, entry);
  }
  ctx.drawImage(entry.canvas, x - 52, y - 22);
}
function drawCollectionImplant(id, x, y, revealed) {
  const art = id === FM_MIMIC_ID ? FM_MIMIC_ART : IMP_ART[id];
  const size = 42;
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  if (!revealed) ctx.filter = "brightness(0) invert(0.08)";
  if (art?.naturalWidth) {
    ctx.drawImage(art, x - size / 2, y - size / 2, size, size);
  } else if (!art && cmClean.width) {
    const tile = 160, index = IMP_IDS.indexOf(id);
    ctx.drawImage(cmClean, (index % 6) * tile, Math.floor(index / 6) * tile, tile, tile,
      x - size / 2, y - size / 2, size, size);
  }
  ctx.restore();
}
function drawCollectionActivation(index, x, y, base) {
  const collection = save.collection, tier = COLLECTION_TIERS[index];
  const color = index < 0 ? "#f1eee8" : rarColor(COLLECTION_WEAPONS[index][0]);
  const current = index === collection.level;
  const active = collectionActiveBonus();
  const fraction = active?.index === index ? active.fraction : 0;
  const challenge = current ? collection.challenge : null;
  const textColor = tier?.rarity === "Suprema" ? "#bdc8ff" : color;
  rowBox(x, y, 104, 63, false, color);
  txt(tier?.name || "Comum", x + 52, y + 15, 11, textColor, "center", true);
  if (fraction) {
    txt(fraction === 1 ? "Bônus ativo" : "Meio bônus ativo", x + 52, y + 29, 10, "#f1eee8", "center", true);
    const format = value => (value > 0 ? "+" : "") + (value * fraction).toLocaleString("pt-BR") + "%";
    const secondary = [tier.speed && `${format(tier.speed)} mov.`, tier.xp && `${format(tier.xp)} XP`].filter(Boolean);
    txt(`${format(tier.damage)} dano`, x + 52, y + 42, 10, color, "center", true);
    if (secondary.length) txt(secondary.join(" · "), x + 52, y + 56, 9, color, "center", true, 100);
  } else {
    const status = !tier ? "Sem bônus" : index < collection.level ? (collectionComplete(index) ? "Já ativado" : "Bônus suspenso")
      : current && collection.partialPaid ? "Bônus suspenso" : !current ? "Bloqueado"
      : !collectionRegionAvailable(tier) ? "Serralume fechada" : challenge ? `${challenge.kills}/${tier.kills} abates` : collectionPrice(tier);
    txt(status, x + 52, y + 29, 10, textColor, "center", false, 100);
    if (index >= collection.level && !(current && collection.partialPaid)) btn(x + 8, y + 34, 88, 24, "ATIVAR", collectionChallengeAction, true,
      !current || !base || !collectionRegionAvailable(tier) || !collectionCanChallenge(index) || !!(challenge && challenge.kills < tier.kills));
  }
}
function drawCollection(implants = false) {
  const collection = save.collection;
  const tier = COLLECTION_TIERS[collection.level], bonus = collectionActiveBonus();
  const challenge = collection.challenge;
  const weapons = WLIST.filter(weapon => !weapon.fists);
  const list = implants ? COLLECTION_IMPLANTS : weapons;
  const stored = implants ? collection.implants : collection.weapons;
  const base = atBase() && !fieldShelterActive();
  txt(`${Object.keys(stored).length}/${list.length} ${implants ? "implantes" : "armas"} guardados · clique no item para transferir`, 40, 125, 12, "#c9c4ad");
  if (!implants) {
    const active = bonus && COLLECTION_TIERS[bonus.index];
    const bonuses = active && [[active.damage, "dano"], [active.speed, "mov."], [active.xp, "XP"]]
      .filter(([value]) => value).map(([value, label]) =>
        `${value > 0 ? "+" : ""}${(value * bonus.fraction).toLocaleString("pt-BR")}% ${label}`).join(" · ");
    txt(active ? `${active.name} · ${bonuses}` : "Nenhum conjunto ativado", 40, 152, 12, active ? "#8fe487" : "#c9c4ad");
    if (tier) {
      const count = collectionTierWeapons(collection.level);
      const held = count.filter(weapon => Object.hasOwn(stored, weapon.id)).length;
      txt(`${tier.name} · ${held}/${count.length} armas${tier.damage && count.length > 1 ? " · Meio bônus com " + Math.ceil(count.length / 2) : ""} · ${collection.partialPaid ? "Complete para liberar a próxima" : (challenge?.kills || 0) + "/" + tier.kills + " abates · " + collectionZoneLabel(tier) + " · " + collectionPrice(tier)}`, 40, 174, 12, "#ffd96a", "left", false, 750);
      if (challenge) btn(816, 145, 104, 32, "Desistir", () => {
        if (game.updateSaving || game.marketBusy) return;
        collection.challenge = null;
        checkpoint("desistência do desafio da Coleção");
        toast("Desafio encerrado. Teleporte liberado.");
      }, false);
    }
  } else {
    const reward = collection.implantReward;
    txt("Complete todos os implantes para receber a Minigun Infernal (Unlimited).", 40, 153, 12, "#c9c4ad");
    txt(reward === "delivered" ? "Recompensa entregue" : reward === "pending" ? "Libere espaço para a entrega automática"
      : collectionHasShopToken() ? "Recompensa indisponível para quem obteve o Token da Loja"
      : "Implantes são encaixados pelo baú da base.", 40, 174, 11, "#a9a58f");
  }
  const cols = 8, visibleRows = 5;
  const groups = implants ? [list] : [
    ...[weapons.filter(weapon => weaponRarity(weapon).name === "Comum"), ...COLLECTION_WEAPONS]
      .map((group, index) => [...group, { activationTier: index - 1 }])
  ];
  const rows = groups.flatMap(group => Array.from({ length: Math.ceil(group.length / cols) },
    (_, row) => group.slice(row * cols, (row + 1) * cols)));
  const off = clamp(game.oscroll, 0, Math.max(0, rows.length - visibleRows));
  game.oscroll = off;
  const kind = implants ? "implant" : "weapon";
  const vault = base ? save.vault : [];
  const available = new Set((implants ? vault : [...player.pack, ...player.slots, ...vault])
    .filter(entry => collectionItemEligible(entry, kind)).map(entry => entry.id));
  const owned = new Set(implants
    ? [...player.bag, ...save.installed, ...save.vault.filter(item => item.kind === kind)].map(item => item?.id)
    : [...player.pack, ...player.slots, ...save.vault].filter(item => item?.kind === kind).map(item => item.id));
  const pulse = COLLECTION_REDUCED_MOTION.matches ? 0.25 : 0.22 + 0.12 * Math.sin(performance.now() / 220);
  rows.slice(off, off + visibleRows).forEach((entries, row) => entries.forEach((entry, col) => {
    const x = 40 + col * 110, y = 190 + row * 69;
    if (entry.activationTier != null) return drawCollectionActivation(entry.activationTier, x, y, base);
    const held = Object.hasOwn(stored, entry.id), color = implants ? impColor(entry) : rarColor(entry);
    const ready = !held && available.has(entry.id) && (implants || collectionWeaponUnlocked(entry.id));
    const revealed = held || owned.has(entry.id);
    const offer = revealed ? null : collectionOffer(kind, entry.id);
    const outline = !implants && weaponRarity(entry).name === "Comum" ? "#f1eee8" : color;
    const redBackground = !implants && (entry.id === "trovao" || entry.id === "vingador");
    rowBox(x, y, 104, 63, false, outline);
    if (redBackground || held || ready) {
      ctx.save();
      ctx.globalAlpha = ready ? pulse : redBackground ? 0.32 : 0.18;
      ctx.fillStyle = redBackground ? "#e53f39" : outline;
      rr(x + 1, y + 1, 102, 61, 4);
      ctx.fill();
      if (held || ready) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
    if (implants) drawCollectionImplant(entry.id, x + 52, y + 22, revealed);
    else drawCollectionWeapon(entry, x + 52, y + 23, revealed);
    const supreme = !implants && weaponRarity(entry) === SUPREME_RARITY;
    txt(revealed || offer ? entry.short || entry.name : "???", x + 52, y + 46, 10,
      revealed || offer ? (supreme ? "#a8b5ff" : color) : "#817c69", "center", true, 98);
    if (held || ready || offer || supreme) txt(held ? "Guardado" : ready ? "Ative" : offer ? collectionOfferPrice(offer) : "Suprema",
      x + 52, y + 58, 9, held ? "#c9c4ad" : "#fff5ce", "center", true);
    regClick(x, y, 104, 63, () => {
      if (offer?.kind === "implant") game.collectionPurchase = offer;
      else if (offer) buyCollectionOffer(offer);
      else collectionToggleItem(kind, entry.id);
    });
  }));
  if (game.collectionPurchase) drawCollectionPurchase(game.collectionPurchase);
}
const OBJ_TABS = ["História", "Conquistas", "Desafios do dia", "Coleção", "Estatísticas"];
function objKey(k) {
  if (k === "tab" || k === "d" || k === "arrowright") { game.otab = (game.otab + 1) % OBJ_TABS.length; game.oscroll = 0; }
  else if (k === "a" || k === "arrowleft") { game.otab = (game.otab + OBJ_TABS.length - 1) % OBJ_TABS.length; game.oscroll = 0; }
  else if (k === "w" || k === "arrowup") game.oscroll = Math.max(0, game.oscroll - 1);
  else if (k === "s" || k === "arrowdown") game.oscroll++;
}
function progressBar(x, y, w, v, n, color) {
  ctx.fillStyle = "rgba(0,0,0,0.5)"; rr(x, y, w, 8, 3); ctx.fill();
  ctx.fillStyle = color; rr(x, y, Math.max(3, w * clamp(v / n, 0, 1)), 8, 3); ctx.fill();
}
function drawObjectives() {
  game.otab = game.otab || 0; game.oscroll = game.oscroll || 0;
  ensureDaily();
  menuFrame("Objetivos");
  OBJ_TABS.forEach((t, i) => {
    const x = 70 + i * 170, sel = game.otab === i;
    txt(t, x + 70, 82, 14, sel ? "#ffd96a" : "#6d6a58", "center", true);
    if (sel) { ctx.fillStyle = "#ffd96a"; ctx.fillRect(x + 20, 88, 100, 2); }
    regClick(x, 66, 140, 26, () => { game.otab = i; game.oscroll = 0; });
  });
  const tab = game.otab;
  if (tab === 0) {
    const vis = 7, off = clamp(game.oscroll, 0, Math.max(0, STORY.length - vis));
    game.oscroll = off;
    STORY.slice(off, off + vis).forEach((st, j) => {
      const i = off + j, y = 100 + j * 62, done = i < save.story, cur = i === save.story;
      rowBox(40, y, 880, 56, cur, done ? "#6fae4f" : null);
      txt(`Capítulo ${i + 1}`, 54, y + 18, 11, done ? "#6fae4f" : cur ? "#ffd96a" : "#6d6a58", "left", true);
      if (i > save.story) { txt("???", 160, y + 34, 15, "#55534a", "left", true); return; }
      txt(st.name, 160, y + 20, 15, done ? "#8fbf8a" : "#f2eedc", "left", true);
      txt(cur ? st.text : st.goal, 160, y + 40, 12, cur ? "#c9c4ad" : "#7a7868", "left", false, 560);
      if (done) txt("✔ concluído", 906, y + 32, 13, "#6fae4f", "right", true);
      else { const v = Math.min(st.val(), st.n); txt(`${st.goal} · ${v}/${st.n}`, 906, y + 22, 12, "#ffd96a", "right", true, 240); progressBar(726, y + 34, 180, v, st.n, "#ffd96a"); }
    });
    if (save.story >= STORY.length) txt("Você concluiu a história! Continue com conquistas e desafios.", W / 2, 548, 15, "#6fae4f", "center", true);
  } else if (tab === 1) {
    const vis = 9, off = clamp(game.oscroll, 0, Math.max(0, Math.ceil(ACH.length / 2) - vis));
    game.oscroll = off;
    ACH.slice(off * 2, off * 2 + vis * 2).forEach((a, j) => {
      const x = 40 + (j % 2) * 445, y = 100 + Math.floor(j / 2) * 50, got = save.ach[a.id] || 0, v = a.val();
      rowBox(x, y, 435, 44, false, got ? MEDAL[got - 1].color : null);
      for (let m = 0; m < 3; m++) { ctx.fillStyle = m < got ? MEDAL[m].color : "rgba(255,255,255,0.08)"; circle(x + 18 + m * 16, y + 22, 6); }
      txt(a.name, x + 70, y + 18, 13, got ? MEDAL[got - 1].color : "#e5e0c8", "left", true);
      txt(a.desc, x + 70, y + 34, 11, "#a9a58f", "left", false, 190);
      if (got < 3) { txt(`${Math.min(v, a.t[got])}/${a.t[got]} · ${MEDAL[got].name}`, x + 425, y + 18, 11, "#c9c4ad", "right", true); progressBar(x + 265, y + 26, 160, v, a.t[got], MEDAL[got].color); }
      else txt("COMPLETA", x + 425, y + 28, 12, MEDAL[2].color, "right", true);
    });
    const total = ACH.reduce((s, a) => s + (save.ach[a.id] || 0), 0);
    txt(`Medalhas: ${total}/${ACH.length * 3} · recompensas vão para o banco`, W / 2, 560, 12, "#a9a58f", "center");
  } else if (tab === 2) {
    const d = new Date(), left = 24 * 60 - (d.getHours() * 60 + d.getMinutes());
    txt(`Novos desafios em ${Math.floor(left / 60)}h ${left % 60}min · cada um dá $800 + 300 XP + materiais`, W / 2, 116, 13, "#a9a58f", "center");
    save.daily.list.forEach((c, i) => {
      const x = 60 + i * 285, y = 140, v = Math.min(dailyVal(c), c.n);
      rowBox(x, y, 270, 220, false, c.done ? "#6fae4f" : "#d4af37");
      txt(`Desafio ${i + 1}`, x + 135, y + 30, 13, "#d4af37", "center", true);
      txt(c.txt, x + 135, y + 80, 15, "#f2eedc", "center", true, 250);
      const show = c.stat === "dist" ? `${(v / 10000).toFixed(1)}/${c.n / 10000} km` : `${v}/${c.n}`;
      txt(show, x + 135, y + 130, 22, c.done ? "#6fae4f" : "#ffd96a", "center", true);
      progressBar(x + 30, y + 150, 210, v, c.n, c.done ? "#6fae4f" : "#ffd96a");
      txt(c.done ? "✔ concluído" : "em andamento", x + 135, y + 195, 12, c.done ? "#6fae4f" : "#a9a58f", "center", true);
    });
  } else if (tab === 3) {
    drawCollection();
  } else {
    const rows = [["Zumbis eliminados", S("kills")], ["Cães infectados", S("dogs")], ["Mutantes e abominações", S("monsters")], ["Chefes derrotados", S("bosses")],
      ["Eliminações à noite", S("nightKills")], ["Corpo a corpo", S("meleeKills")], ["Com rifles", S("rifleKills")], ["Com fogo e chamas", S("fireKills")],
      ["Lugares vasculhados", S("searches")], ["Itens pegos", S("itemsTaken")], ["Armas lendárias pegas", S("legendaries")], ["Armas criadas", S("crafts")],
      ["Melhorias feitas", S("upgrades")], ["Noites sobrevividas", S("nights")], ["Distância andada", `${(S("dist") / 10000).toFixed(1)} km`], ["Hordas vencidas", S("hordes")],
      ["Caixas de suprimentos", S("airdrops")], ["Viagens rápidas", S("travels")], ["Comida e bebida", S("foodEaten")], ["Mortes", S("deaths")],
      ["Carros explodidos", S("carsExploded")], ["Bases descobertas", `${basesFound()}/${OUTPOSTS.length}`], ["Coleção de armas", `${save.coll.length}/${COLL_TOTAL}`], ["Capítulos da história", `${Math.min(save.story, STORY.length)}/${STORY.length}`], ["Nível", player.level]];
    rows.forEach(([k, v], i) => {
      const x = 60 + (i % 2) * 430, y = 116 + Math.floor(i / 2) * 34;
      rowBox(x, y, 410, 28, false);
      txt(k, x + 12, y + 19, 13, "#c9c4ad"); txt(String(v), x + 398, y + 19, 13, "#ffd96a", "right", true);
    });
  }
  hint("A/D ou Tab trocam de aba · Roda do mouse ou W/S rolam · O, E ou Esc fecha");
}
