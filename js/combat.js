"use strict";
// =====================================================================
//  Combate: armas, balas, zumbis (tipos, audição, visão, perseguição),
//  chefes, cuspe ácido e efeitos (sangue, faíscas, cápsulas).
// =====================================================================
function Zs() { return game.inside ? game.inside.zombies : zombies; }
function curCorpses() { return game.inside ? game.inside.corpses : world.corpses; }
function nearObs(x, y, r) { return game.inside ? game.inside.interior : world.obs.query(x - r, y - r, x + r, y + r); }
// Física restrita ao centro da base do poste; nunca ao desenho projetado.
function lampRadius(l) { return l.big ? 3.5 : 2.5; }
function pushOut(e, r) {
  for (const o of nearObs(e.x, e.y, r + 2)) {
    const cx = Math.max(o.x, Math.min(e.x, o.x + o.w)), cy = Math.max(o.y, Math.min(e.y, o.y + o.h));
    const dx = e.x - cx, dy = e.y - cy, d = Math.hypot(dx, dy);
    if (d < r) {
      if (d > 0) {
        // Contato circular nas bordas do retângulo, com deslizamento.
        e.x += dx / d * (r - d); e.y += dy / d * (r - d);
      } else {
        // Centro do personagem DENTRO de um carro/parede: o código
        // antigo movia só r pixels, deixando o jogador preso ou
        // aparentemente atravessando a carroceria durante vários frames.
        // Agora sai diretamente pela borda mais próxima.
        const sides = [
          [e.x - o.x, 0],
          [o.x + o.w - e.x, 1],
          [e.y - o.y, 2],
          [o.y + o.h - e.y, 3]
        ];
        sides.sort((a, b) => a[0] - b[0]);
        const side = sides[0][1];
        if (side === 0) e.x = o.x - r - 0.01;
        else if (side === 1) e.x = o.x + o.w + r + 0.01;
        else if (side === 2) e.y = o.y - r - 0.01;
        else e.y = o.y + o.h + r + 0.01;
      }
    }
  }
  if (!game.inside && world && world.lamps) for (const l of world.lamps) {
    const dx = e.x - l.x, dy = e.y - l.y, dist = Math.hypot(dx, dy);
    const minD = r + lampRadius(l);
    if (dist < minD) {
      if (dist > 0) { e.x += dx / dist * (minD - dist); e.y += dy / dist * (minD - dist); }
      else e.y += minD;
    }
  }
}
function enemyBlocksPlayer(z) { return z.hp > 0 && holidayEnemyActive(z); }
function stopAtBody(x, y, dx, dy, body, min) {
  const ox = x - body.x, oy = y - body.y;
  const a = dx * dx + dy * dy;
  const b = ox * dx + oy * dy;
  if (a === 0 || b >= 0) return 1;
  const c = ox * ox + oy * oy - min * min;
  const discriminant = b * b - a * c;
  if (discriminant <= 0) return 1;
  return clamp((-b - Math.sqrt(discriminant)) / a, 0, 1);
}
// Um empurrão pode se transmitir pela fileira. Valide todo o grupo antes de movê-lo.
function pushZombieByContact(z, x, y, distance, enemies, predict = false, direction = null) {
  if (!enemyBlocksPlayer(z) || isBossXpTarget(z) || distance <= 0) return false;
  const away = z.x === x && z.y === y ? (direction ?? z.angle) : Math.atan2(z.y - y, z.x - x);
  for (const turn of [0, .55, -.55, 1.05, -1.05, 1.39, -1.39]) {
    const angle = away + turn, dx = Math.cos(angle) * distance, dy = Math.sin(angle) * distance;
    const group = new Set([z]);
    let clear = true;
    for (const enemy of group) {
      const min = game.inside ? 56 : enemy.r;
      const point = { x: enemy.x + dx, y: enemy.y + dy };
      if (point.x < min || point.y < min || point.x > IW() - min || point.y > IH() - min ||
          (predict && Math.hypot((enemy.netBodyX || 0) + dx, (enemy.netBodyY || 0) + dy) > 10)) {
        clear = false; break;
      }
      if (stopAtBody(enemy.x, enemy.y, dx, dy, player, player.r + enemy.r) < 1) {
        clear = false; break;
      }
      pushOut(point, enemy.r);
      if (Math.hypot(point.x - enemy.x - dx, point.y - enemy.y - dy) > .01) {
        clear = false; break;
      }
      for (const other of enemies) {
        if (group.has(other) || !enemyBlocksPlayer(other)) continue;
        const gap = enemy.r + other.r;
        if (Math.abs(point.x - other.x) >= gap || Math.abs(point.y - other.y) >= gap ||
            stopAtBody(enemy.x, enemy.y, dx, dy, other, gap) === 1) continue;
        if (isBossXpTarget(other)) { clear = false; break; }
        group.add(other);
      }
      if (!clear) break;
    }
    if (!clear) continue;
    for (const enemy of group) {
      enemy.x += dx; enemy.y += dy;
      if (predict) {
        enemy.netBodyX = (enemy.netBodyX || 0) + dx;
        enemy.netBodyY = (enemy.netBodyY || 0) + dy;
      }
    }
    return true;
  }
  return false;
}
function playerBodyContact(x, y, dx, dy, enemies, ignored = null) {
  let fraction = 1, target = null;
  for (const z of enemies) {
    const min = player.r + z.r;
    if (ignored?.has(z) || Math.abs(x - z.x) > min + Math.abs(dx) ||
        Math.abs(y - z.y) > min + Math.abs(dy) || !enemyBlocksPlayer(z)) continue;
    const stop = stopAtBody(x, y, dx, dy, z, min);
    if (stop < fraction && losClear(x, y, z.x, z.y)) { fraction = stop; target = z; }
  }
  return { fraction, target };
}
function stepPlayerAroundEnemies(dx, dy, enemies) {
  const fromX = player.x, fromY = player.y;
  player.x += dx; player.y += dy;
  pushOut(player, player.r);
  const stepX = player.x - fromX, stepY = player.y - fromY;
  player.x = fromX; player.y = fromY;
  const length = Math.hypot(stepX, stepY);
  if (!length) return;
  let contact = playerBodyContact(fromX, fromY, stepX, stepY, enemies);
  if (contact.target && !isBossXpTarget(contact.target)) {
    const tried = new Set();
    const follower = fmWorld.isFollower();
    while (contact.target && !isBossXpTarget(contact.target)) {
      const { target, fraction } = contact;
      tried.add(target);
      const pushShare = clamp(.82 - target.r * .014, .4, .68);
      const push = Math.min(4, length * (1 - fraction) * pushShare);
      if (pushZombieByContact(target, fromX, fromY, push, enemies, follower) && follower)
        fmWorld.reportBodyContact(target);
      contact = playerBodyContact(fromX, fromY, stepX, stepY, enemies, tried);
    }
    contact = playerBodyContact(fromX, fromY, stepX, stepY, enemies);
  }
  player.x += stepX * contact.fraction; player.y += stepY * contact.fraction;
}
function clearPlayerEnemyOverlap() {
  if (zombieTargetHidden()) return;
  const enemies = Zs();
  const overlaps = (x, y, z) => enemyBlocksPlayer(z) &&
    Math.hypot(x - z.x, y - z.y) < player.r + z.r - .01 && losClear(x, y, z.x, z.y);
  const contact = enemies.find(z => overlaps(player.x, player.y, z));
  if (!contact) return;
  // Recupera posições sobrepostas ao entrar na área ou receber um novo estado remoto.
  const fromX = player.x, fromY = player.y;
  const away = Math.atan2(fromY - contact.y, fromX - contact.x);
  const maxX = game.inside ? IW() - 56 : WORLD_W - player.r;
  const maxY = game.inside ? IH() - 56 : WORLD_H - player.r;
  const min = game.inside ? 56 : player.r;
  for (let radius = 4; radius <= 128; radius += 4) {
    for (let i = 0; i < 12; i++) {
      const angle = away + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 6;
      const point = { x: clamp(fromX + Math.cos(angle) * radius, min, maxX),
        y: clamp(fromY + Math.sin(angle) * radius, min, maxY) };
      pushOut(point, player.r);
      if (point.x < min || point.x > maxX || point.y < min || point.y > maxY ||
          !losClear(fromX, fromY, point.x, point.y) || enemies.some(z => overlaps(point.x, point.y, z))) continue;
      player.x = point.x; player.y = point.y;
      return;
    }
  }
}
function blocked(x, y) { return !!hitObstacle(x, y); }
// Tiros e cuspe passam por cima do que é mais baixo que o personagem (caçamba, caixote, barril, corpo,
// chafariz, cerca e postes decorativos). Param em casa, carro, árvore e objetos altos (contêiner, ruína, torre...).
const LOW_SOLIDS = new Set(["dumpster", "crate", "fountain", "body"]);
function stopsShots(o) { return !o.thin && !o.low && !LOW_SOLIDS.has(o.kind); }
// devolve o obstáculo atingido (ou true para paredes/borda), ou null
const LOW_BEDS = new Set(["Cama", "Maca", "Cama de cela"]);
function hitObstacle(x, y) {
  if (game.inside) return x < 40 || x > IW() - 40 || y < 40 || y > IH() - 40 || game.inside.interior.some((o) => !LOW_BEDS.has(o.name) && inRect(x, y, o)) || null;
  if (x < 0 || y < 0 || x > WORLD_W || y > WORLD_H) return true;
  const o = world.obs.at(x, y).find((o) => stopsShots(o) && inRect(x, y, o));
  if (o) return o;
  // Somente o miolo da base do poste bloqueia tiros.
  // Projeção e sombra não têm colisão.
  for (const l of world.lamps) if (Math.hypot(x - l.x, y - l.y) <= lampRadius(l)) return l;
  return null;
}

// ---------- Carros explosivos ----------
function carHit(c, dmg) {
  if (!c.explosive || c.burnt || game.inside) return;
  c.chp -= dmg;
  if (c.chp <= 0 && !(c.fuse > 0)) { c.fuse = 2000; game.fuses.push(c); toast("Esse carro vai explodir! Afaste-se"); }
}
function updateFuses(dt) {
  for (const c of game.fuses) {
    c.fuse -= dt;
    const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    if (Math.random() < dt / 50) game.parts.push({ x: cx + rand(-14, 14), y: cy + rand(-14, 14), vx: rand(-0.3, 0.3), vy: rand(-1.4, -0.4), life: 500, max: 500, color: pick(["#ffb040", "#ff7020", "#555"]), size: rand(2, 5), fr: 0.96 });
    if (c.fuse <= 0) carExplode(c);
  }
  game.fuses = game.fuses.filter((c) => c.fuse > 0 && !c.burnt);
}
function carExplode(c) {
  if (c.burnt) return;
  c.burnt = true; c.fuse = 0; c.wreck = true; c.searchable = false; c.opened = true;
  c.c1 = shade(c.color, -0.7); c.c2 = shade(c.color, -0.6);
  const cx = c.x + c.w / 2, cy = c.y + c.h / 2, r = 150, reg = diffOf(rowAt(cy));
  game.killSrc = "car";
  for (const z of Zs()) {
    const d = Math.hypot(z.x - cx, z.y - cy);
    if (z.hp <= 0 || d > r + z.r) continue;
    const a = Math.atan2(z.y - cy, z.x - cx);
    hurt(z, (260 + reg * 180) * (1 - d / (r * 1.4)), a, true, { burn: 25 + reg * 15 },
      { x: Math.cos(a) * 30, y: Math.sin(a) * 30 });
  }
  game.killSrc = null;
  const pd = Math.hypot(player.x - cx, player.y - cy);
  if (pd < r) damagePlayer(20 + 70 * (1 - pd / r), false, Infinity, false);
  for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, s = rand(1, 8); game.parts.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(300, 800), max: 800, color: pick(["#ffd96a", "#ff8a3a", "#e05a2a", "#3a3a3a"]), size: rand(2, 6), fr: 0.88 }); }
  game.flashes.push({ x: cx, y: cy, r: 300, t: 260 });
  game.hazards.push({ x: cx, y: cy, r: 55, t: 7000, max: 7000, dps: 12, kind: "fire", inside: null });
  game.smoke.push({ x: cx, y: cy, t: 14000 });
  embers(cx, cy, 30); scorch(cx, cy, 70);
  game.shake = 16; makeNoise(cx, cy, NOISE_R * 1.6, 1);
  sfx.shot({ cat: "shotguns" }); setTimeout(() => sfx.shot({ cat: "rifles" }), 80);
  stat("carsExploded");
  // reação em cadeia
  for (const o of world.obs.query(cx - 170, cy - 170, cx + 170, cy + 170)) if (o !== c && o.kind === "car") carHit(o, 999);
}

// ---------- Poças e nuvens (veneno, ácido, gás, fogo) ----------
function addHazard(x, y, r, t, dps, kind) { game.hazards.push({ x, y, r, t, max: t, dps, kind, inside: game.inside || null }); if (game.hazards.length > 60) game.hazards.shift(); }
function updateHazards(dt) {
  const sec = dt / 1000;
  let gasDamage = false;
  for (const h of game.hazards) {
    h.t -= dt;
    if (h.inside !== (game.inside || null)) continue;
    if (!zombieTargetHidden() && Math.hypot(player.x - h.x, player.y - h.y) < h.r) {
      const damage = adm.god ? 0 : damageAfterVest(h.dps * sec, h.kind !== "fire", true);
      player.hp -= damage;
      if (h.kind === "gas") gasDamage ||= damage > 0;
      else game.hurtT = Math.max(game.hurtT, 120);
    }
    if (h.kind === "fire") for (const z of Zs()) if (z.hp > 0 && Math.hypot(z.x - h.x, z.y - h.y) < h.r + z.r) { z.burn = 1500; z.burnDps = Math.max(z.burnDps || 0, 25); }
  }
  game.gasDamageT = gasDamage ? game.gasDamageT + dt : 0;
  game.hazards = game.hazards.filter((h) => h.t > 0);
  game.smoke = game.smoke.filter((s) => (s.t -= dt) > 0);
}
function losClear(x0, y0, x1, y1) {
  if (game.inside) return interiorSegmentClear(game.inside.interior, x0, y0, x1, y1, 0, true);
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 20);
  for (let i = 1; i < n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    for (const o of world.obs.at(x, y)) if (o.tall && inRect(x, y, o)) return false;
  }
  return true;
}

// ---------- Armas ----------
function selectWeapon(i) {
  if (player.cur === i) return;
  player.cur = i; player.reloading = 0; player.glockBurstLeft = 0; player.passBurst = null;
  const it = player.slots[i];
  if (!it) toast(`Slot ${i + 1} vazio · abra a mochila (B) para equipar`);
  else if (!canUse(WDEF[it.id])) toast(`Requisitos: ${reqText(WDEF[it.id])}`);
}
function cycleWeapon(dir) {
  for (let s = 1; s <= SLOT_N; s++) {
    const i = (player.cur + dir * s + SLOT_N * 2) % SLOT_N;
    if (player.slots[i]) { player.cur = i; player.reloading = 0; player.glockBurstLeft = 0; player.passBurst = null; return; }
  }
}
// Rifles recebem +15% no wStat(). Rifle de Caça usa o tempo total
// dividido pelos 5 cartuchos, para uma recarga progressiva e interruptível.
function startReload() {
  const w = curW(), it = curInst();
  if (game.over || w.melee || !it || player.reloading > 0 || it.ammo >= w.mag) return;
  if (w.id === "glock") player.glockBurstLeft = 0;
  player.passBurst = null;
  if (!infiniteReserve(w, it) && !(player.reserve[w.ammo] > 0)) { toast("Sem munição de reserva"); sfx.empty(); return; }
  const reloadTime = w.passOnly ? passWeaponReload(w, wStat(it)) : (w.thunder || w.vindicator) ? thunderReloadTime(wStat(it)) : wStat(it).reload *
    (1 - Math.max(-0.5, Math.min(0.6, player.fx.reload / 100))) /
    (1 + (A("reload") - 10) * 0.012);
  player.reloadRound = w.id === "caca";
  player.reloadWeapon = it;
  player.reloadMax = player.reloading = player.reloadRound ? reloadTime / w.mag : reloadTime;
  if (player.reloadRound) sfx.reloadRound();
  else sfx.reload();
}
function finishReload() {
  const w = curW(), it = curInst();
  // Trocou de arma durante a recarga: não transfere cartuchos para outra arma.
  if (!it || it !== player.reloadWeapon || w.melee) {
    player.reloading = 0;
    player.reloadRound = false;
    player.reloadWeapon = null;
    return;
  }
  if (player.reloadRound) {
    if (it.ammo < w.mag && player.reserve[w.ammo] > 0) {
      it.ammo += 1;
      spendAmmo(w.ammo, 1);
    }
    if (it.ammo < w.mag && player.reserve[w.ammo] > 0) {
      player.reloading = player.reloadMax;
      sfx.reloadRound();
    } else {
      player.reloading = 0;
      player.reloadRound = false;
      player.reloadWeapon = null;
    }
    return;
  }
  player.reloading = 0;
  player.reloadWeapon = null;
  if (infiniteReserve(w, it)) { it.ammo = w.mag; return; }
  const take = Math.min(w.mag - it.ammo, player.reserve[w.ammo]);
  it.ammo += take; spendAmmo(w.ammo, take);
}
function explosionEffect(x, y, r, grenadeMark = false) {
  for (let i = 0; i < 22; i++) { const a = Math.random() * 6.283, s = rand(1, 6); game.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(250, 550), max: 550, color: pick(["#ffd96a", "#ff8a3a", "#e05a2a", "#8fb3ff"]), size: rand(2, 4.5), fr: 0.85 }); }
  game.flashes.push({ x, y, r: r * 2.2, t: 220 });
  embers(x, y, 14); scorch(x, y, r * 0.55, grenadeMark);
  game.shake = Math.min(14, game.shake + 6);
  // Explosão espacial do pacote Military_Free; fallback ao som original.
  if (!fmPlaySample("explosion", {x,y,volume:.90})) sfx.shot({cat:"shotguns"});
}
function explode(x, y, r, dmg, showDamage = false, vulcaoWeapon = null) {
  for (const z of Zs()) if (z.hp > 0 && Math.hypot(z.x - x, z.y - y) < r + z.r) {
    const angle = Math.atan2(z.y - y, z.x - x);
    const wasAlive = !z.dead;
    hurt(z, dmg, angle, !showDamage, vulcaoWeapon?.id === "minigun_inf_dupla" ? { id: vulcaoWeapon.id } : null, isBossXpTarget(z) ? { x: Math.cos(angle) * 30, y: Math.sin(angle) * 30 } : null);
    if (wasAlive && z.dead && !z.friendly && holidayEnemyActive(z)) recordVulcaoGrenadeKill(vulcaoWeapon);
  }
  if (!game.inside) for (const o of world.obs.query(x - r, y - r, x + r, y + r)) if (o.kind === "car") carHit(o, dmg * 2);
  explosionEffect(x, y, r, true);
  makeNoise(x, y, NOISE_R, 1);
}
const ABOMINATION_BLAST_RADIUS = 115, ABOMINATION_WINDUP_MS = 500;
function abominationBlast(z) {
  explosionEffect(z.x, z.y, 59);
  if (Math.hypot(player.x - z.x, player.y - z.y) < ABOMINATION_BLAST_RADIUS &&
      losClear(z.x, z.y, player.x, player.y)) damagePlayer(z.dmg * 1.2, false, isSerralumeArea(world.cell) ? 0.10 : Infinity);
}
function abominationAttack(z, dt, distance) {
  if (z.blastT > 0) {
    z.blastT = Math.max(0, z.blastT - dt);
    if (z.blastT === 0) {
      abominationBlast(z);
      if (typeof fmWorld !== "undefined") fmWorld.publishAbominationBlast(z);
      // Autodestruição não conta como um abate do jogador.
      z.dead = true; z.hp = 0;
      makeNoise(z.x, z.y, NOISE_R, 1);
    }
    return true;
  }
  const nearPlayer = distance < 95 && losClear(z.x, z.y, player.x, player.y);
  const nearPeer = !nearPlayer && typeof fmSocial !== "undefined" && fmSocial.inSector().some(p =>
    p.active !== false && Math.hypot(p.x - z.x, p.y - z.y) < 95 && losClear(z.x, z.y, p.x, p.y));
  if (!nearPlayer && !nearPeer) return false;
  z.blastT = ABOMINATION_WINDUP_MS;
  return true;
}
function isHolidayEnemy(z) { return z.bossId === "santa_natal" || z.type === "alce_natal" || !!BOSSES[z.bossId]?.bug; }
function holidayEnemyActive(z) {
  if (BOSSES[z.bossId]?.bug) return typeof fmBugMissionsActive === "function" ? fmBugMissionsActive()
    : typeof fmBugActive === "function" && fmBugActive();
  if (z.bossId === "santa_natal" || z.type === "alce_natal")
    return typeof fmNatalActive === "function" ? fmNatalActive() : EVENTO_NATAL.ativo;
  return true;
}
function attackKnockback(z, vector) {
  if (!vector || z.hp <= 0 || (isBossXpTarget(z) && z.hp >= z.maxHp * .30)) return null;
  return vector;
}
function moveAfterAttack(z, knockback) {
  if (!knockback || z.hp <= 0) return;
  z.x += knockback.x;
  z.y += knockback.y;
}
function zombieHitArmor(z) {
  const armor = z.pveArmor ?? (Number.isFinite(z.zone) ? enemyArmorForZone(z.zone, z.boss) : 0);
  return z.weekendHordeSlot != null && REGIONS[regionOf(z.zone)]?.serralume ? armor * 1.25 : armor;
}
function hurt(z, dmg, ang, quiet, fx, knockback = null, deferredKnockbacks = null) {
  if (typeof holidayEnemyActive === "function" && !holidayEnemyActive(z)) return 0;
  if (isLimitedScheduledBoss(z) && scheduledBossAttempts(z.bossEncounter) >= BOSS_ATTEMPT_LIMIT) return 0;
  const { damage: d, critical: crit, thunderCrit, blocked } = combatDamage(dmg * (1 + (game.serralumeTraining?.damage || 0)/10000), {
    boss: isBossXpTarget(z), bossId: z.bossId, angle: z.angle,
    pveArmor: zombieHitArmor(z),
    energyResistance: fx?.damageType === "energy"
      ? z.energyResistance ?? (z.boss ? BOSSES[z.bossId]?.energyResistance : ZTYPES[z.type]?.energyResistance) ?? 0
      : 0,
  }, ang, fx, {
    firepower: player.fx.firepower, adminDamage: adm.dmg * (1 + clanBonus("campo_tiro", 6)), trindade: trindadeActive(),
    rage: player.fx.rage, hp: player.hp, maxHp: player.maxHp,
    critAttribute: !fx?.alwaysCrit && fx?.shotCrit == null && !fx?.noCrit ? A("crit") : 0,
    critBonus: player.fx.crit, critDamage: player.fx.critDmg,
  });
  if (blocked && !quiet && !fx?.armorPenetration && Math.random() < 0.3)
    game.floats.push({ x: z.x, y: z.y - z.r - 10, text: "BLOQUEADO", t: 600 });
  const capeStunChance = clothingGet("cape")?.zombieStunChance || 0;
  const capeStun = d > 0 && !isBossXpTarget(z) && capeStunChance > 0 && Math.random() < capeStunChance ? 900 : 0;
  const interrupt = d > 0 && fx?.cat && !fx.melee && !isBossXpTarget(z) && z.atkT > 0 && !z.atkHit &&
    Math.hypot(z.x - player.x, z.y - player.y) <= player.r + z.r + 14;
  if (interrupt) { z.atkT = 0; z.meleeInterruptSeq = (z.meleeInterruptSeq || 0) + 1; }
  if (d > 0 && fx?.cat && !fx.melee && !isBossXpTarget(z) && z.netMeleePending > 0 &&
      Math.hypot(z.x - player.x, z.y - player.y) <= player.r + z.r + 14) z.netMeleePending = 0;
  // Em um setor compartilhado, só o líder altera a vida dos zumbis.
  // Os tiros de outros jogadores são encaminhados ao líder via Broadcast.
  if (typeof fmWorld !== "undefined" && fmWorld.isFollower()) {
    if (!isBossXpTarget(z)) xpForDamage(z, d);
    fmWorld.reportHit(z, d, ang, Math.max(capeStun, fx?.vindicator && Math.random() < fx.stun ? (z.boss ? 300 : 1500) : 0), knockback, !!fx?.cat && !fx.melee);
    z.flash = 90;
    if (!quiet) {
      game.floats.push({ x: z.x, y: z.y - z.r, text: fx?.thunder ? `${Math.round(d)}!` : Math.round(d).toString(), t: 700, crit: !!fx?.thunder && crit, thunderCrit });
      sfx.hit();
    }
    return d;
  }
  const displacement = attackKnockback(z, knockback);
  if (d > 0) noteScheduledBossHit(z);
  xpForDamage(z, d);
  z.hp -= d; z.flash = 90;
  if (displacement && deferredKnockbacks) deferredKnockbacks.push({ z, displacement });
  else moveAfterAttack(z, displacement);
  if (z.type === "alce_natal") rememberReindeer(z);
  if (z.capatazSlot) rememberCapataz(z);
  if (player.fx.leech) player.hp = Math.min(player.maxHp, player.hp + Math.min(player.maxHp * 0.05, d * player.fx.leech / 100));
  if (capeStun && z.hp > 0) z.stun = Math.max(z.stun || 0, capeStun);
  if (fx && z.hp > 0) {
    if (fx.burn) { z.burn = 3000; z.burnDps = fx.burn * (1 + player.fx.firepower / 100); }
    if (fx.bleed && Math.random() < fx.bleed) { z.bleed = 4000; z.bleedDps = Math.max(z.bleedDps || 0, d * 0.15); }
    if (fx.stun && Math.random() < fx.stun) z.stun = Math.max(z.stun || 0, z.boss ? 300 : (fx.stunMs || 900));
    // Cryo (armas de Natal): fica mais lento para andar e atacar por um tempo
    if (fx.cryo) { z.chillMul = Math.min(z.chill > 0 ? z.chillMul || 1 : 1, 1 - fx.cryo); z.chill = fx.cryoMs || 1000; }
  }
  if (!quiet) {
    bloodSpray(z.x, z.y, ang == null ? Math.random() * 6.283 : ang, crit ? 10 : 5);
    game.floats.push({ x: z.x + rand(-6, 6), y: z.y - z.r, text: crit ? `${Math.round(d)}!` : `${Math.round(d)}`, t: 700, crit, thunderCrit });
    sfx.hit();
  }
  if (z.hp <= 0) { if (!z.dead) killZombie(z, fx?.passWeapon); } else alertZombie(z);
  return d;
}
// só arma de cartucho com ferrolho/slide ejeta cápsula: besta (virote) e revólver (cápsulas ficam no tambor) não
function ejectsCasing(w) { return !w.fire && !w.melee && w.look !== "crossbow" && w.look !== "revolver"; }
// Rifle Trovão: faixa de 255 unidades a partir do cano, com dano por ordem de encontro.
const THUNDER_RANGE = 255, THUNDER_HALF_WIDTH = 34, THUNDER_TRAVEL_MS = 33, THUNDER_FLASH_MS = 46, THUNDER_FADE_MS = 92;
function traceThunder(x, y, dx, dy, range) {
  let last = 0;
  for (let sample = Math.min(4, range); ; sample = Math.min(sample + 4, range)) {
    const obstacle = hitObstacle(x + dx * sample, y + dy * sample);
    if (obstacle) return { range: last, obstacle };
    if (sample === range) return { range };
    last = sample;
  }
}
function fireThunder(x, y, angle, damage, weapon, close = false) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const trace = traceThunder(x, y, dx, dy, THUNDER_RANGE);
  const hits = [];
  if (trace.range > 0 || close) for (const zombie of Zs()) {
    if (zombie.hp <= 0) continue;
    const center = close && zProjectileHits(zombie, x, y, 0)
      ? { x, y } : zBeamContact(zombie, x, y, dx, dy, trace.range, THUNDER_HALF_WIDTH);
    if (!center) continue;
    const offsetX = center.x - x, offsetY = center.y - y;
    const forward = offsetX * dx + offsetY * dy;
    const lateral = -offsetX * dy + offsetY * dx;
    if (forward < 0 || forward > trace.range + 1e-6 || Math.abs(lateral) > THUNDER_HALF_WIDTH) continue;
    const distance = Math.hypot(offsetX, offsetY);
    if (Math.abs(lateral) > 1 && traceThunder(x, y, offsetX / distance, offsetY / distance, distance).obstacle) continue;
    hits.push({ zombie, forward, lateral });
  }
  hits.sort((a, b) => a.forward - b.forward);
  if (weapon) {
    const shotCrit = !!weapon.alwaysCrit || (!weapon.noCrit && Math.random() * 100 < standardCritChance(A("crit"), player.fx.crit, weapon.crit || 0));
    const effect = { ...weapon, shotCrit };
    hits.forEach(({ zombie }, i) => hurt(zombie, damage * (i === 0 ? 1 : i === 1 ? 0.4 : 0.2), angle, false, effect));
    if (trace.obstacle?.kind === "car") carHit(trace.obstacle, damage);
  }
  if (trace.range > 0) {
    (game.thunderBeams ||= []).push({ x, y, angle, range: trace.range, hits, began: performance.now(),
      area: game.inside || world.cell, seed: Math.floor(Math.random() * 0x100000000) });
  }
}
function muzzlePathClear(x, y, endX, endY) {
  const steps = Math.max(1, Math.ceil(Math.hypot(endX - x, endY - y) / 2));
  if (!losClear(x, y, endX, endY)) return false;
  for (let i = 0; i <= steps; i++) {
    if (hitObstacle(x + (endX - x) * i / steps, y + (endY - y) * i / steps)) return false;
  }
  return true;
}
function wallShotOrigin(chest, muzzle, angle) {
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
  // Recolhe o cano quando a animação o projeta para dentro de uma parede.
  if (muzzlePathClear(feet.x, feet.y, feet.x + dx * 10, feet.y + dy * 10)) return feet;
  return {...muzzle, blocked:true};
}
function blockedMuzzleImpact(barrel) {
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
function shotOrigin(muzzle, angle) {
  const chest = chestPoint();
  const dx = Math.cos(angle), dy = Math.sin(angle);
  let closest = Infinity, contact = null;
  for (const z of Zs()) {
    const distance = Math.hypot(z.x - player.x, z.y - player.y);
    if (distance > player.r + z.r + 14 || distance >= closest || !enemyBlocksPlayer(z)) continue;
    const point = zCenter(z);
    // O cachorro é baixo: use o mesmo pivô que aponta para o mouse.
    const x = point.x - (z.type === "dog" ? player.x : chest.x);
    const y = point.y - (z.type === "dog" ? player.y - 14 : chest.y);
    const forward = x * dx + y * dy, lateral = Math.abs(y * dx - x * dy);
    if (forward <= 0 || lateral > forward * .66 + 4) continue;
    if (!muzzlePathClear(chest.x, chest.y, point.x, point.y) && !muzzlePathClear(player.x, player.y, point.x, point.y)) continue;
    closest = distance; contact = { ...point, closeTarget: z };
  }
  if (contact) return { ...contact, close: true };
  return wallShotOrigin(chest, muzzle, angle);
}
function shotDirection(origin, aim) {
  return origin.close ? aim : aimFromPoint(origin.x, origin.y, aim, 12);
}
let brasaRecoil = null;
function resetBrasaBurst() {
  if (brasaRecoil) brasaRecoil.released = true;
}
function brasaRecoilOffset(duration) {
  if (!brasaRecoil || brasaRecoil.instance !== curInst()) return 0;
  return 1 - clamp((game.time - brasaRecoil.shotAt) / duration, 0, 1);
}
function brasaAimRecoil() {
  if (!brasaRecoil) return 0;
  const { rounds, side } = brasaRecoil;
  const rise = .45 + Math.min(2.1, Math.max(0, rounds - 1) * .4);
  const sway = rounds > 1 ? (rounds % 2 === 0 ? .24 : -.24) : 0;
  return (side * rise + sway) * Math.PI / 180 * brasaRecoilOffset(150);
}
function brasaKickRecoil() {
  if (!brasaRecoil) return 0;
  return (2.5 + Math.min(1.2, brasaRecoil.rounds * .18)) * brasaRecoilOffset(85);
}
function advanceBrasaBurst(instance) {
  const gap = game.time - (brasaRecoil?.shotAt ?? -Infinity);
  const rounds = brasaRecoil?.instance === instance && !brasaRecoil.released && gap >= 0 && gap <= 115 ? brasaRecoil.rounds : 0;
  brasaRecoil = {
    instance, shotAt: game.time, rounds: rounds + 1,
    side: rounds ? brasaRecoil.side : Math.cos(player.angle) >= 0 ? -1 : 1,
  };
}
function attack(mt30Focused = false) {
  const w = curW(), it = curInst(), st = wStat(it);
  if (w.passOnly) return firePassWeapon(w, it, st, player.passBurst?.single && !!w.burst);
  const previousCooldown = player.cooldown;
  player.cooldown = st.delay * ((w.infinite || w.spinup) ? 1 + 2 * (1 - player.spin) : 1) / Math.max(0.3, 1 + player.fx.atkSpeed / 100);
  if (w.melee) {
    game.slash = player.angle; game.slashT = 200; game.slashR = st.range; game.slashA = w.arc;
    sfx.shot(w);
    weaponNoise(w, player.x, player.y, player.fx.silence);
    if (w.aggroChance && typeof fmSocial !== "undefined" && fmSocial.sendShot) fmSocial.sendShot(player.x, player.y, player.angle, w.id, 1, player.fx.silence);
    for (const z of Zs()) {
      if (z.hp <= 0) continue;
      if (Math.hypot(z.x - player.x, z.y - player.y) > st.range + z.r) continue;
      const zc = zCenter(z); // mira no meio do corpo desenhado
      if (Math.abs(angDiff(Math.atan2(zc.y - player.y, zc.x - player.x), player.angle)) > w.arc && Math.abs(angDiff(Math.atan2(z.y - player.y, z.x - player.x), player.angle)) > w.arc) continue;
      const push = w.knock ? 34 : 8, x = Math.cos(player.angle) * push, y = Math.sin(player.angle) * push;
      const d = hurt(z, st.dmg * dmgMult(w), player.angle, false, w, { x, y });
      if (w.lifesteal) player.hp = Math.min(player.maxHp, player.hp + d * w.lifesteal);
    }
    return;
  }
  const brasa = w.id === "brasa_fantasma";
  const aim = w.id === 'lancachamas_natalino' ? natalTorsoFireAngle() : brasa && useSpriteChar() ? brasaPoseAngle(weaponSpritePose(w)) : player.angle;
  if (brasa) {
    advanceBrasaBurst(it);
    if (brasaRecoil.rounds > 1 && previousCooldown < 0 && previousCooldown > -50) {
      player.cooldown = Math.max(1, player.cooldown + previousCooldown);
    }
    updateWeaponAim();
  }
  if (w.dual) player.dualSide = !player.dualSide;
  const sides = w.dualVolley && it.ammo >= 2 ? [false, true] : [player.dualSide];
  player.dualVolleySides = w.dualVolley ? sides : null;
  let clearBarrel = false;
  const volley = w.dualVolley ? [] : null;
  for (const side of sides) {
    const barrel = muzzlePoint(2, false, side);
    const mt30 = w.id === "escopeta_mt30";
    const barrelAngle = mt30 ? mt30BarrelTilt(player.gunAngle ?? aim) : aim;
    let origin = shotOrigin(barrel, aim);
    if (mt30) {
      const chest = chestPoint();
      const barrelClear = muzzlePathClear(chest.x, chest.y, barrel.x, barrel.y);
      if (!origin.close && barrelClear) origin = barrel;
    }
    const { x: mx, y: my } = origin;
    const straightShot = w.dualVolley || w.id === 'lancachamas_natalino';
    const bulletAim = mt30 ? barrelAngle : straightShot ? aim : brasa ? player.gunAngle : shotDirection(origin, aim);
    player.shotAng = bulletAim;
    const n = mt30Focused ? 1 : w.pellets || 1;
    const shotTargets = w.enhancedKnockback ? new Set() : null;
    clearBarrel ||= !origin.blocked;
    if (origin.blocked) {
      blockedMuzzleImpact(origin);
    } else if (w.thunder) {
      // Cone total de 9,6 graus; a proficiência é requisito, não multiplica novamente o dano base.
      const shotAngle = bulletAim + (Math.random() * 2 - 1) * thunderSpread(st);
      fireThunder(mx, my, shotAngle, st.dmg, w, origin.close);
      player.shotAng = shotAngle;
    }
    else if (w.vindicator) {
      const a = bulletAim + (Math.random() * 2 - 1) * thunderSpread(st);
      bullets.push({ x: mx, y: my, px: mx, py: my, barrel, close: origin.close, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed, life: w.life, max: w.life, dmg: st.dmg, hit: [], big: true, fx: { ...w, shotCrit: Math.random() * 100 < vindicatorCritChance() }, color: RARITY[w.rar].color });
      player.shotAng = a;
    }
    else for (let i = 0; i < n; i++) {
      const a = straightShot || mt30Focused ? bulletAim : w.randomPelletSpread ? bulletAim + rand(-w.randomPelletSpread, w.randomPelletSpread) : w.pelletSpread ? pelletFanAngle(bulletAim, w.pelletSpread, i, n) : bulletAim + (Math.random() - 0.5) * 2 * st.spread * Math.max(0.15, 10 / A("acc")) * (1 - Math.min(0.6, player.fx.accImp / 100));
      const speed = w.id === "minigun_inf_dupla" ? 19 : (w.speed || 12);
      const sp = speed * (w.fire ? rand(0.8, 1.2) : 1);
      bullets.push({ x: mx, y: my, px: mx, py: my, barrel, close: origin.close, closeTarget: origin.closeTarget, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: w.life || 900, max: w.life || 900,
        dmg: st.dmg * (mt30Focused ? 70 : 1) * dmgMult(w), pierce: !!w.pierce, hit: [], big: w.cat === "rifles" || w.rar >= 3, fire: !!w.fire, explode: w.explode || 0, bolt: w.look === "crossbow",
        grenade: !!w.grenade, fx: mt30Focused ? { ...w, shotCrit: Math.random() < .7 } : w, shotTargets, knock: !!w.knock, color: w.cryo && w.id === "escopeta_mt30" ? "#a7e9ff" : w.rar >= 3 ? RARITY[w.rar].color : null });
    }
    if (!origin.blocked && w.id === 'lancachamas_natalino') noteNatalJetShot();
    if (!origin.blocked && volley) volley.push([mx, my]);
    if (!origin.blocked && !volley && typeof fmSocial !== "undefined" && fmSocial.sendShot) fmSocial.sendShot(mx, my, player.shotAng, w.id, n, player.fx.silence, !!w.vindicator);   // alt=true mantém alvo único nos clientes antigos
  }
  if (volley?.length) fmSocial.sendShot(...volley[0], aim, w.id, 1, player.fx.silence, false, volley[1]);
  if (!w.fire) {
    player.flashT = 60;
    player.thunderFlash = !!w.thunder || !clearBarrel;
    if (ejectsCasing(w)) casing(player.x + Math.cos(player.angle) * 10, player.y + Math.sin(player.angle) * 10, player.angle);
  }
  game.shake = Math.min(10, game.shake + (w.cat === "shotguns" ? 5 : w.cat === "rifles" ? 4 : w.fire ? 0.4 : 1.2));
  if (!w.fire || Math.random() < 0.3) sfx.shot(w);
  weaponNoise(w, player.x, player.y, player.fx.silence);
  // munição infinita: o pente de 600 só precisa ser recarregado
  if (w.infinite) { if (!adm.infAmmo) it.ammo--; }
  else if (!adm.infAmmo && Math.random() * 100 >= player.fx.saver) it.ammo -= sides.length;
  if (it.ammo <= 0) { it.ammo = 0; startReload(); }
}

function firePassWeapon(w, it, st, single) {
  const aim = player.angle, n = w.pellets || 1, shotTargets = new Set();
  const barrel = muzzlePoint(2);
  const muzzle = shotOrigin(barrel, aim);
  const halfCone = passWeaponSpread(st);
  const center = shotDirection(muzzle, aim) + (Math.random() * 2 - 1) * halfCone;
  const range = w.effectiveMeters ? w.effectiveMeters * MODEL_K : null;
  const fx = { ...w, shotCrit: !w.noCrit && Math.random() * 100 < passWeaponCrit(w), passWeapon: it };
  if (muzzle.blocked) blockedMuzzleImpact(muzzle);
  for (let i = 0; !muzzle.blocked && i < n; i++) {
    const angle = pelletFanAngle(center, w.pelletSpread || 0, i, n);
    const life = range ? 1500 : w.life;
    bullets.push({ x:muzzle.x, y:muzzle.y, px:muzzle.x, py:muzzle.y, barrel, close:muzzle.close, vx:Math.cos(angle)*w.speed, vy:Math.sin(angle)*w.speed,
      life, max:life, dmg:st.dmg * dmgMult(w) * (single ? w.burst : 1), hit:[], fx, range, travel:0, shotTargets,
      bolt:!!w.burst, infernal:true, big:true, color:w.color });
  }
  player.cooldown = st.delay * (single ? w.burst : 1) / Math.max(.3, 1 + (player.fx.atkSpeed || 0) / 100);
  player.shotAng = center;
  player.flashT = 60;
  player.thunderFlash = !!muzzle.blocked;
  sfx.shot(w);
  weaponNoise(w, player.x, player.y, player.fx.silence);
  if (!muzzle.blocked && typeof fmSocial !== "undefined" && fmSocial.sendShot) fmSocial.sendShot(muzzle.x, muzzle.y, center, w.id, n, player.fx.silence);
  if (!adm.infAmmo) it.ammo = Math.max(0, it.ammo - 1);
  if (!it.ammo) startReload();
}

// ---------- Som, audição e comportamento dos zumbis ----------
function alertZombie(z) {
  if (z.state !== "chase") { z.state = "chase"; z.alertT = 700; }
  z.lose = 0;
}
// Ruído de arma é sorteado uma vez por ataque, não por zumbi nem por pellet.
function weaponNoise(w, x, y, silence = 0) {
  if (!w.aggroChance || !game || game.hub || game.trans || game.over || inSafe()) return false;
  if (typeof fmWorld !== "undefined" && fmWorld.isFollower()) return false;
  if (Math.random() >= w.aggroChance) return false;
  const radius = w.aggroRadius * (1 - Math.max(0, Math.min(0.9, (Number(silence) || 0) / 100)));
  const house = game.inside;
  if (house?.landmark && radius >= 260) house.levels[house.level].lastLoudShot = game.time;
  const now = performance.now();
  for (const z of Zs()) {
    if (z.hp <= 0 || Math.hypot(z.x - x, z.y - y) > radius) continue;
    if (z.state === "chase") { z.lose = 0; continue; }
    if (z.state === "alert" && z.noiseUntil > now) { alertZombie(z); continue; }
    z.state = "alert"; z.noiseX = x; z.noiseY = y; z.noiseUntil = now + 6000; z.alertT = 700;
  }
  if (w.aggroHorde) weaponHordeNoise(x, y, radius, now);
  return true;
}
// Reforços normais de grinding: sem bônus repetível do evento de horda.
function weaponHordeNoise(x, y, radius, now) {
  if (game.inside || !world?.cell || nearSafe(x, y, 360) || adm.freeze) return;
  const zone = world.cell.zone, tier = regionOf(zone);
  let a = game.weaponAggro;
  if (!a || a.cell !== world.cell) a = game.weaponAggro = { cell: world.cell, pressure: 0, last: now, next: 0 };
  a.pressure = Math.max(0, a.pressure - (now - a.last) / 1800);
  a.last = now;
  if (radius < 100) return;
  a.pressure = Math.min(14, a.pressure + radius / 450);
  if (a.pressure < 8 || now < a.next || zombies.length >= 55) return;
  a.pressure = 0; a.next = now + 20000;
  const count = Math.min(55 - zombies.length, 2 + Math.floor(tier / 2));
  for (let j = 0; j < count; j++) {
    for (let t = 0; t < 12; t++) {
      const angle = Math.random() * Math.PI * 2, dist = rand(560, 820);
      const sx = x + Math.cos(angle) * dist, sy = y + Math.sin(angle) * dist;
      if (sx < 20 || sy < 20 || sx > WORLD_W - 20 || sy > WORLD_H - 20 || nearSafe(sx, sy, 360) || !walkable(sx, sy, 16)) continue;
      if (!serralumeStreetSpawnClear(sx, sy, SERRALUME_SPAWN_DISTANCE)) continue;
      const z = makeZombie(sx, sy, pickZType(zone), zone);
      z.state = "alert"; z.noiseX = x; z.noiseY = y; z.noiseUntil = now + 18000; z.alertT = 700;
      zombies.push(z); break;
    }
  }
}
function makeNoise(x, y, radius, chance) {
  game.pings.push({ x, y, r: radius, t: 350 });
  for (const z of Zs()) {
    if (z.hp <= 0 || z.state === "chase") continue;
    if (Math.hypot(z.x - x, z.y - y) <= radius && Math.random() < chance) alertZombie(z);
  }
}
function idleProps(x, y) {
  return { state: "idle", tx: x, ty: y, wt: 0, rest: 0, wspeed: 0.3 + Math.random() * 0.15, lose: 0, alertT: 0, seen: false, blind: 0 };
}
function moveZ(z, ang, step) {
  const dx = Math.cos(ang) * step, dy = Math.sin(ang) * step;
  if (serralumeSafePoint(z.x + dx, z.y + dy, z.r)) return;
  const min = player.r + z.r;
  let fraction = 1;
  if (Math.abs(player.x - z.x) <= min + Math.abs(dx) && Math.abs(player.y - z.y) <= min + Math.abs(dy)) {
    const stop = stopAtBody(z.x, z.y, dx, dy, player, min);
    if (stop < 1 && losClear(z.x, z.y, player.x, player.y)) fraction = stop;
  }
  z.x += dx * fraction; z.y += dy * fraction;
}

// O caminho é compartilhado pelos zumbis do mesmo andar e tamanho.
const INTERIOR_NAV_STEP = 20;
const interiorNavigation = new WeakMap();
function interiorSegmentClear(obstacles, x, y, tx, ty, radius, wallsOnly = false) {
  const dx = tx - x, dy = ty - y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));
  const left = Math.min(x, tx) - radius, right = Math.max(x, tx) + radius;
  const top = Math.min(y, ty) - radius, bottom = Math.max(y, ty) + radius;
  for (const o of obstacles) {
    if ((wallsOnly && o.kind !== "wall") || right < o.x || left > o.x + o.w || bottom < o.y || top > o.y + o.h) continue;
    for (let i = 0; i <= steps; i++) {
      const px = x + dx * i / steps, py = y + dy * i / steps;
      const ox = px - clamp(px, o.x, o.x + o.w), oy = py - clamp(py, o.y, o.y + o.h);
      if (ox * ox + oy * oy <= radius * radius) return false;
    }
  }
  return true;
}
function interiorNavGrid(house, radius) {
  const obstacles = house.interior;
  let cached = interiorNavigation.get(obstacles);
  if (!cached || cached.length !== obstacles.length) {
    cached = { length: obstacles.length, sizes: new Map() };
    interiorNavigation.set(obstacles, cached);
  }
  if (cached.sizes.has(radius)) return cached.sizes.get(radius);
  const cols = Math.floor((house.iw - 112) / INTERIOR_NAV_STEP) + 1;
  const rows = Math.floor((house.ih - 112) / INTERIOR_NAV_STEP) + 1;
  const nodes = Array.from({ length: cols * rows }, (_, i) => {
    const x = 56 + (i % cols) * INTERIOR_NAV_STEP, y = 56 + Math.floor(i / cols) * INTERIOR_NAV_STEP;
    return interiorSegmentClear(obstacles, x, y, x, y, radius) ? { x, y, neighbors: [] } : null;
  });
  nodes.forEach((node, i) => {
    if (!node) return;
    for (const neighbor of [i % cols + 1 < cols ? i + 1 : -1, i + cols]) {
      const other = nodes[neighbor];
      if (!other || !interiorSegmentClear(obstacles, node.x, node.y, other.x, other.y, radius)) continue;
      node.neighbors.push(neighbor);
      other.neighbors.push(i);
    }
  });
  const grid = { nodes, cols, rows, obstacles, flows: {} };
  cached.sizes.set(radius, grid);
  return grid;
}
function nearbyInteriorNode(grid, x, y, radius, flow) {
  const col = Math.round((x - 56) / INTERIOR_NAV_STEP), row = Math.round((y - 56) / INTERIOR_NAV_STEP);
  let best = -1, distance = Infinity;
  for (let iy = Math.max(0, row - 2); iy <= Math.min(grid.rows - 1, row + 2); iy++) {
    for (let ix = Math.max(0, col - 2); ix <= Math.min(grid.cols - 1, col + 2); ix++) {
      const index = iy * grid.cols + ix, node = grid.nodes[index];
      if (!node || (flow && flow[index] < 0)) continue;
      const d = (node.x - x) ** 2 + (node.y - y) ** 2;
      if (d >= distance || !interiorSegmentClear(grid.obstacles, x, y, node.x, node.y, radius)) continue;
      best = index;
      distance = d;
    }
  }
  return best;
}
function interiorFlow(grid, state, goal) {
  const cached = grid.flows[state];
  if (cached?.goal === goal) return cached.next;
  const next = new Int32Array(grid.nodes.length).fill(-1);
  const queue = [goal];
  next[goal] = goal;
  for (let i = 0; i < queue.length; i++) {
    for (const neighbor of grid.nodes[queue[i]].neighbors) {
      if (next[neighbor] >= 0) continue;
      next[neighbor] = queue[i];
      queue.push(neighbor);
    }
  }
  grid.flows[state] = { goal, next };
  return next;
}
function interiorZombieTarget(z, x, y) {
  const house = game.inside, radius = Math.max(0, z.r - 0.15);
  if (interiorSegmentClear(house.interior, z.x, z.y, x, y, radius)) return { x, y };
  const grid = interiorNavGrid(house, Math.ceil(z.r));
  const goal = nearbyInteriorNode(grid, x, y, 0);
  if (goal < 0) return null;
  const flow = interiorFlow(grid, z.state, goal);
  let index = nearbyInteriorNode(grid, z.x, z.y, radius, flow);
  if (index < 0) return null;
  // Encurta a marcha por pontos que o corpo alcança em linha reta.
  for (let hop = 0; hop < 4 && flow[index] !== index; hop++) {
    const next = grid.nodes[flow[index]];
    if (!interiorSegmentClear(grid.obstacles, z.x, z.y, next.x, next.y, radius)) break;
    index = flow[index];
  }
  return grid.nodes[index];
}
function wander(z, k, dt) {
  z.wt -= dt;
  if (z.wt <= 0 || Math.hypot(z.tx - z.x, z.ty - z.y) < 8) {
    if (game.inside) {
      z.tx = rand(80, IW() - 80); z.ty = rand(80, IH() - 160);
    } else {
      z.tx = clamp(z.x + rand(-260, 260), 30, WORLD_W - 30);
      z.ty = clamp(z.y + rand(-200, 200), 30, WORLD_H - 30);
    }
    z.wt = 3000 + Math.random() * 5000;
    z.rest = Math.random() < 0.45 ? 1200 + Math.random() * 2500 : 0;
  }
  if (z.rest > 0) { z.rest -= dt; return 0; }
  z.angle = Math.atan2(z.ty - z.y, z.tx - z.x);
  moveZ(z, z.angle, z.wspeed * k);
  return z.wspeed * k;
}

// ---------- Criação de zumbis e chefes ----------
function pickZType(zone) {
  const list = Object.keys(ZTYPES).filter((k) => ZTYPES[k].from <= zone);
  const wt = (k) => ZTYPES[k].weight * (k === "walker" ? 1 : 1 + zone * 0.08);
  let r = Math.random() * list.reduce((s, k) => s + wt(k), 0);
  for (const k of list) { r -= wt(k); if (r <= 0) return k; }
  return "walker";
}
function makeZombie(x, y, type, zone) {
  const t = ZTYPES[type], R = REGIONS[regionOf(zone)], reg = diffOf(zone), sub = zone % REGION_ROWS;
  const hp = Math.round((120 + sub * 12) * t.hp * R.hp * 1.15);
  const LOOK = {
    hazmat:   { skin: "#8aa06a", cloth: "#c9a820" },
    infected: { skin: pick(["#c9a07a", "#b08a6a", "#d8b08a"]), cloth: pick(ZCLOTHES) },
    toxic:    { skin: "#7ad04a", cloth: "#3a5a2a" }
  }[type];
  const z = Object.assign({
    netId: crypto.randomUUID(), x, y, r: t.r, type, zone, row: zone, pveArmor: enemyArmorForZone(zone, false), hp, maxHp: hp, dmg: (8 + sub) * t.dmg * R.dmg, hitDelay: t.hitDelay || 750,
    speed: Math.min(2.9, (0.7 + Math.random() * 0.35 +
      (R.serralume ? R.serralumeBaseRegion * 0.55 : reg) * 0.1 + sub * 0.02) * t.spd) *
      (type === "dog" ? 0.8 : 1) * (R.serralume ? 1.3 : 1), hitCd: 0, angle: Math.random() * 6.283,
    burn: 0, bleed: 0, stun: 0, chargeCd: 2000 + Math.random() * 2000, chargeT: 0, windT: 0,
    skin: pick(ZSKIN), cloth: pick(ZCLOTHES), anim: Math.random() * 10, flash: 0, spitCd: 1500 + Math.random() * 1500,
    stuckT: 0, detourT: 0, detourDir: 1, stains: [Math.random(), Math.random(), Math.random()], lunge: 0
  }, idleProps(x, y));
  if (LOOK) Object.assign(z, LOOK);
  return z;
}
function spawnZombie(x, y, type, zone, list) { (list || zombies).push(makeZombie(x, y, type, zone)); }
// cães vêm em matilha
function spawnGroup(x, y, type, zone, list, remaining = Infinity) {
  const t = ZTYPES[type], n = t.pack ? t.pack[0] + Math.floor(Math.random() * (t.pack[1] - t.pack[0] + 1)) : 1;
  for (let i = 0; i < Math.min(n, remaining); i++) {
    const sx = x + (i ? rand(-30, 30) : 0), sy = y + (i ? rand(-30, 30) : 0);
    if (REGIONS[regionOf(zone)].serralume && (!serralumeStreetSpawnClear(sx, sy, SERRALUME_SPAWN_DISTANCE) || !walkable(sx, sy, t.r))) continue;
    spawnZombie(sx, sy, type, zone, list);
  }
}
const SANTA_RUN_SPEED = 1.45 * 1.20;
const SANTA_WINDUP_RANGE = 120 * 1.30 * 1.20, SANTA_HIT_RANGE = 124 * 1.30 * 1.20;
const SANTA_ATTACK_INTERVAL_MS = 1500;
// Ataques frontais: o aviso precede o golpe e permite sair do alcance.
// Todos usam o dano da região, inclusive os quatro chefes das áreas iniciais.
const BUG_BOSS_ATTACKS = Object.freeze({
  wendigo_pascoa: { windup: 700, interval: 2000, reach: 95, hit: 100 },
  hollowhop_pascoa: { windup: 560, interval: 1800, reach: 105, hit: 112 },
  happy_halloween: { windup: 800, interval: 2400, reach: 135, hit: 142 },
  coffin_halloween: { windup: 950, interval: 2800, reach: 110, hit: 118 }
});
function santaRunSpeed(zone, level) {
  const tier = regionOf(zone);
  const levelProgress = (clamp(level, 1, 100) - 1) / 99;
  const difficulty = 0.50 + tier * 0.04 + levelProgress * 0.18;
  return (0.95 + Math.min(0.5, diffOf(zone) * 0.1)) * BOSSES.santa_natal.spd * BOSS_SPEED * SANTA_RUN_SPEED * difficulty;
}
function santaSectorLevel(zone) {
  const ownLevel = player.level;
  if (typeof fmSocial === "undefined") return ownLevel;
  let lowest = ownLevel, total = ownLevel, count = 1;
  const now = performance.now();
  for (const peer of fmSocial.online()) {
    if (peer.active !== false && now - peer.at < 7000 && fmSocial.sameLocation(peer) &&
        Number.isInteger(peer.level) && peer.level >= 1 && peer.level <= MAX_LEVEL) {
      lowest = Math.min(lowest, peer.level);
      total += peer.level;
      count++;
    }
  }
  return regionOf(zone) <= 1 ? lowest : total / count;
}
function spawnBoss(x, y, zone, forceId, encounter = null) {
  const R = REGIONS[regionOf(zone)], reg = diffOf(zone), cell = world.cell;
  const id = forceId || cell.boss || pick(bossesOfRegion(regionOf(zone))), B = BOSSES[id];
  if (!B || !holidayEnemyActive({ bossId: id })) return null;
  if (B.model && !R.serralume) return null;
  const referenceZone = R.serralumeBaseRegion * REGION_ROWS + REGION_ROWS - 1;
  const reference = REGIONS[R.serralumeBaseRegion];
  const maxHp = B.model ? Math.round(regionalBossHp("ceifador", R.serralumeBaseRegion) * 1.25) : B.bug ? fmBugBossHp(zone) : id === "santa_natal" ? natalBossHp(zone) : regionalBossHp(id, regionOf(zone));
  const z = makeZombie(x, y, "brute", zone);
  const saved = encounter && cell.bossEncounter === encounter && cell.bossHp > 0 ? Math.min(maxHp, cell.bossHp) : maxHp;
  Object.assign(z, { r: B.r, boss: true, bossId: id, bossEncounter: encounter,
    bossName: B.bug ? `${B.name} · ${fmBugTier(zone) === "inicial" ? "Inicial" : "Avançado"}` : B.name,
    pveArmor: enemyArmorForZone(zone, true), hp: saved, maxHp,
    dmg: B.model ? (22 + referenceZone) * reference.dmg * 0.6 * 1.35 : B.bug ? fmBugBossDamage(zone) : id === "santa_natal" ? natalBossDamage(zone) : (22 + zone) * R.dmg * 0.6, hitDelay: 900,
    reach: B.model ? REAPER_REACH * 1.30 : 0,
    speed: B.model ? (0.95 + Math.min(0.5, diffOf(referenceZone) * 0.1)) * BOSSES.ceifador.spd * BOSS_SPEED * 1.30 * 1.50 : id === "santa_natal" ? santaRunSpeed(zone, santaSectorLevel(zone)) : (0.95 + Math.min(0.5, reg * 0.1)) * B.spd * BOSS_SPEED,
    skin: B.skin, cloth: B.cloth,
    abil: 2500 + Math.random() * 1500, abilT: 0, phase: 0, minions: 0, announced: false });
  zombies.push(z);
  return z;
}

function cleanReindeerStates(states, zone) {
  return cleanBossPackStates(states, Math.round(natalBossHp(zone) * 0.28));
}
function cleanBossPackStates(states, maxHp) {
  if (!Array.isArray(states)) return null;
  return Array.from({ length: 4 }, (_, index) => {
    const state = states[index];
    if (!state || ![state.hp, state.x, state.y, state.angle].every(Number.isFinite) ||
        state.hp < 0 || state.hp > maxHp || state.x < 0 || state.x > WORLD_W || state.y < 0 || state.y > WORLD_H) return null;
    return { hp: state.hp, x: state.x, y: state.y, angle: state.angle, roadSpawned: state.roadSpawned === true };
  });
}
function rememberReindeer(z) {
  const cell = world.cell;
  if (game.inside || !z.xpEncounter || z.xpEncounter !== cell.bossEncounter || cell.boss !== "renas_natal") return;
  const index = REINDEER_KEYS.indexOf(z.xpTarget);
  if (index < 0 || cell.reindeer?.[index]?.hp === 0) return;
  (cell.reindeer ??= [null, null, null, null])[index] = {
    hp: Math.max(0, z.hp), x: clamp(z.x, 0, WORLD_W), y: clamp(z.y, 0, WORLD_H),
    angle: z.angle, roadSpawned: z.roadSpawned === true,
  };
}
function rememberReindeerPositions() {
  if (world?.cell.boss === "renas_natal" && !game.inside)
    for (const z of zombies) if (z.type === "alce_natal") rememberReindeer(z);
}
function restoreReindeerCorpses(cell) {
  if (!cell.reindeer || world.cell !== cell || game.inside || !holidayEnemyActive({ type: "alce_natal" })) return;
  const corpses = curCorpses(), size = 48;
  for (const [index, state] of cell.reindeer.entries()) {
    if (state?.hp !== 0) continue;
    const claim = cell.bossEncounter + ":" + REINDEER_KEYS[index];
    if (corpses.some(corpse => corpse.netId === claim)) continue;
    corpses.push({
      x: state.x - size / 2, y: state.y - size / 2, w: size, h: size,
      kind: "corpse", table: "alce_natal", name: "Rena Zumbi", netId: claim,
      bossEncounter: claim, zone: cell.zone, opened: false, life: Infinity,
      ang: state.angle, deathTime: game.time, radius: 24, skin: "#61724e", cloth: "#514c35"
    });
  }
}
const REINDEER_KEYS = ["alce0", "alce1", "alce2", "alce3"];
const REINDEER_RUN_SPEED = 1.25 * 1.25 * 1.30;
const REINDEER_WINDUP_RANGE = 105 * 1.15, REINDEER_HIT_RANGE = 100 * 1.15;
const REINDEER_WINDUP_MS = 510;
function reindeerRoadSpawns() {
  const margin = 30, spacing = 64, candidates = [];
  const lane = (value, bands) => bands.some(([start, end]) => value >= start + margin && value <= end - margin);
  for (let y = margin; y <= WORLD_H - margin; y += spacing) {
    for (let x = margin; x <= WORLD_W - margin; x += spacing) {
      if (!lane(y, H_STREETS) && !lane(x, V_STREETS)) continue;
      const distance = Math.hypot(x - player.x, y - player.y);
      if (distance < 145) continue;
      candidates.push({ x, y, distance });
    }
  }
  candidates.sort((a, b) => a.distance - b.distance);
  const open = candidates.filter(p => p.distance <= 400 && walkable(p.x, p.y, margin) &&
    losClear(player.x, player.y, p.x, p.y));
  if (open.length >= REINDEER_KEYS.length) {
    const anchor = open.find(p => open.filter(other => Math.hypot(other.x - p.x, other.y - p.y) <= 155).length >= 4);
    if (anchor) return open.filter(p => Math.hypot(p.x - anchor.x, p.y - anchor.y) <= 155).slice(0, 4);
    return open.slice(0, REINDEER_KEYS.length);
  }
  const nearby = candidates.filter(p => !open.includes(p) && walkable(p.x, p.y, margin));
  return open.concat(nearby).slice(0, REINDEER_KEYS.length);
}
function spawnReindeerPack(cell) {
  if (!holidayEnemyActive({ type: "alce_natal" })) return 0;
  const zone = cell.zone, maxHp = Math.round(natalBossHp(zone) * 0.28);
  const santaSpeed = (0.95 + Math.min(0.5, diffOf(zone) * 0.1)) * BOSSES.santa_natal.spd * BOSS_SPEED;
  const spawns = reindeerRoadSpawns();
  let spawned = 0;
  for (const [index, key] of REINDEER_KEYS.entries()) {
    const state = cell.reindeer?.[index];
    if (state?.hp === 0) continue;
    const pos = state?.roadSpawned ? state : spawns[index];
    if (!pos) continue;
    const z = makeZombie(pos.x, pos.y, "alce_natal", zone);
    Object.assign(z, { hp: state?.hp ?? maxHp, maxHp, angle: state?.angle ?? z.angle,
      dmg: natalBossDamage(zone) * 0.45, speed: santaSpeed * REINDEER_RUN_SPEED,
      hitDelay: 1800, abil: 2000 + index * 200, abilT: 0, r: 24,
      christmasPack: true, roadSpawned: true, xpEncounter: cell.bossEncounter, xpTarget: key, netId: cell.bossEncounter + ":" + key });
    zombies.push(z);
    alertZombie(z);
    rememberReindeer(z);
    spawned++;
  }
  restoreReindeerCorpses(cell);
  return spawned;
}
const CAPATAZ_KEYS = ["grupo0", "grupo1", "grupo2", "grupo3"];
function capatazMaxHp(zone) { return regionalBossHp("capataz", regionOf(zone)) / CAPATAZ_KEYS.length; }
function cleanCapatazStates(states, zone) {
  return cleanBossPackStates(states, capatazMaxHp(zone));
}
function rememberCapataz(z) {
  const cell = world.cell, index = CAPATAZ_KEYS.indexOf(z.capatazSlot);
  if (game.inside || index < 0 || z.bossEncounter !== cell.bossEncounter || cell.boss !== "capataz" ||
      cell.capatazes?.[index]?.hp === 0 || fmWorld.isFollower()) return;
  (cell.capatazes ??= [null, null, null, null])[index] = {
    x: clamp(z.x, 0, WORLD_W), y: clamp(z.y, 0, WORLD_H), angle: z.angle, hp: Math.max(0, z.hp)
  };
}
function rememberCapatazPositions() {
  if (world?.cell.boss === "capataz" && !game.inside)
    for (const z of zombies) if (z.capatazSlot) rememberCapataz(z);
}
function capatazLootKey(encounter, slot) { return encounter + ":" + slot; }
function restoreCapatazCorpses(cell) {
  if (!cell.capatazes || game.inside || world.cell !== cell) return;
  const corpses = curCorpses(), B = BOSSES.capataz;
  for (const [index, state] of cell.capatazes.entries()) {
    if (state?.hp !== 0) continue;
    const id = capatazLootKey(cell.bossEncounter, CAPATAZ_KEYS[index]);
    if (corpses.some(c => c.netId === id)) continue;
    corpses.push({ x: state.x - 22, y: state.y - 22, w: 44, h: 44, kind: "corpse",
      table: "boss", bossId: "capataz", bossEncounter: id, netId: id, name: B.name, opened: false,
      life: Infinity, ang: state.angle, deathTime: game.time - 600, radius: B.r, zone: cell.zone,
      skin: B.skin, cloth: B.cloth });
  }
}
function spawnCapatazPack(cell) {
  restoreCapatazCorpses(cell);
  if (cell.capatazes?.every(state => state?.hp === 0)) return 0;
  const maxHp = capatazMaxHp(cell.zone);
  const spawns = reindeerRoadSpawns();
  if (spawns.length < CAPATAZ_KEYS.length && !cell.capatazes?.every(Boolean)) return 0;
  let count = 0;
  for (const [index, slot] of CAPATAZ_KEYS.entries()) {
    const state = cell.capatazes?.[index];
    if (state?.hp === 0) continue;
    const { x, y } = state || spawns[index];
    const z = spawnBoss(x, y, cell.zone, "capataz", cell.bossEncounter);
    if (!z) continue;
    const oldHp = Number.isFinite(cell.bossHp) ? cell.bossHp / CAPATAZ_KEYS.length : maxHp;
    Object.assign(z, { capatazSlot: slot, netId: capatazLootKey(cell.bossEncounter, slot),
      hp: state?.hp ?? Math.min(maxHp, oldHp), maxHp, angle: state?.angle ?? z.angle });
    alertZombie(z);
    rememberCapataz(z);
    count++;
  }
  return count;
}
const BOSS_XP_BY_REGION = [1000, 2500, 4000, 6000, 9000, 12000, 16000, 20000, 25000];
function isBossXpTarget(z) { return z.boss || z.type === "alce_natal"; }
const BOSS_ATTEMPT_LIMIT = 3;
function isLimitedScheduledBoss(z) {
  return !!z.bossEncounter && z.bossId !== "capataz" && z.bossId !== "renas_natal";
}
function bossFightPlayerId() {
  return typeof fmCloud !== "undefined" ? fmCloud.userId?.() || "local" : "local";
}
function cleanBossFightAttempts(lives) {
  return [...new Set(lives.filter(id => typeof id === "string" && id.length === 36))]
    .slice(0, BOSS_ATTEMPT_LIMIT);
}
function scheduledBossAttempts(encounter) {
  return save.bossFightAttempts?.[encounter]?.length ?? 0;
}
function noteScheduledBossHit(z, uid = bossFightPlayerId()) {
  if (!isLimitedScheduledBoss(z)) return;
  const fighters = z.bossFighters ??= [];
  if (!fighters.includes(uid) && fighters.length < 64) fighters.push(uid);
}
function recordScheduledBossFight(encounter, lifeId, fighters) {
  if (!bossLootEncounterValid(encounter) || typeof lifeId !== "string" || lifeId.length !== 36 ||
      !Array.isArray(fighters) || !fighters.includes(bossFightPlayerId())) return false;
  if (scheduledBossAttempts(encounter) >= BOSS_ATTEMPT_LIMIT) return false;
  const attempts = save.bossFightAttempts ??= {};
  for (const key of Object.keys(attempts)) if (!bossLootEncounterValid(key)) delete attempts[key];
  const lives = attempts[encounter] ??= [];
  if (lives.includes(lifeId)) return false;
  lives.push(lifeId);
  return true;
}
function zombieXpTotal(z) {
  if (isBossXpTarget(z)) return BOSS_XP_BY_REGION[BOSSES[z.bossId]?.model ? REGIONS[regionOf(z.zone)].serralumeBaseRegion : regionOf(z.zone)] / (z.type === "alce_natal" ? 3 : z.capatazSlot ? CAPATAZ_KEYS.length : 1);
  const region = REGIONS[regionOf(z.zone)];
  const hordeXp = z.weekendHordeSlot == null ? 1 : region.serralume ? 0.65 : 0.70;
  return (8 + 1.5 * z.zone) * (ZTYPES[z.type]?.xp || 1) * hordeXp;
}
const BOSS_XP_KEYS = ["boss", ...REINDEER_KEYS, ...CAPATAZ_KEYS];
function cleanBossXp(progress) {
  const clean = {};
  for (const key of BOSS_XP_KEYS) {
    const value = progress?.[key];
    if (Number.isFinite(value) && value >= 0 && value <= 1) clean[key] = value;
  }
  return clean;
}
function bossDamageXp(z, damage, hpBefore = z.hp) {
  if (!holidayEnemyActive(z)) return;
  const encounter = z.bossEncounter || z.xpEncounter;
  const cell = world.cell;
  if (encounter && cell.bossEncounter !== encounter) return;
  const key = z.capatazSlot || (z.boss ? "boss" : z.xpTarget);
  if (encounter && !BOSS_XP_KEYS.includes(key)) return;
  const progress = encounter ? (cell.bossXp ??= {}) : (z.bossXp ??= {});
  const before = Math.min(1, hpBefore / z.maxHp);
  const after = Math.max(0, (hpBefore - damage) / z.maxHp);
  // Dano só paga XP ao reduzir a vida abaixo do menor valor já alcançado neste encontro.
  const eligible = Math.min(before, progress[key] ?? (z.capatazSlot ? progress.boss ?? 1 : 1)) - after;
  if (eligible <= 0) return;
  progress[key] = after;
  gainXp(zombieXpTotal(z) * eligible);
}
function xpForDamage(z, d) {
  if (!z || z.dead || !(d > 0) || !(z.maxHp > 0) || !(z.hp > 0)) return;
  if (isBossXpTarget(z)) { bossDamageXp(z, d); return; }
  const eff = Math.min(d, z.hp);
  gainXp(zombieXpTotal(z) * eff / z.maxHp);
}
function killZombie(z, passWeapon) {
  stopCreeperScream(z);
  if (z.dead) return;
  z.dead = true; z.hp = Math.min(z.hp, 0);
  if (world.cell.serralumeBossArena && BOSSES[z.bossId]?.model && !z.previewHarmless) {
    world.cell.serralumeBossDefeated ??= new Set();
    world.cell.serralumeBossDefeated.add(z.bossId);
    world.cell.serralumeBossHealth?.delete(z.bossId);
  }
  // Um pacote atrasado não cria corpo, experiência ou recompensa após o fim.
  if (!holidayEnemyActive(z)) return;
  const hordeSlot=z.weekendHordeSlot;
  if(hordeSlot!=null&&world.weekendHordeSlot===hordeSlot&&hordeSlot===Math.floor(bossNow()/WEEKEND_HORDE_MS)){
    recordDailyHordeKill(z,hordeSlot,world.cell);
    if (!hordeCanReinforce(world.cell) && weekendHordeRemaining(hordeSlot) === 0) registerClearedDailyHorde(hordeSlot);
  }
  const canCredit = !isLimitedScheduledBoss(z) ||
    (scheduledBossAttempts(z.bossEncounter) < BOSS_ATTEMPT_LIMIT && z.bossFighters?.includes(bossFightPlayerId()));
  if (canCredit && passWeapon?.passInstance && WDEF[passWeapon.id]?.passOnly) {
    const definition = WDEF[passWeapon.id];
    const previous = passWeapon.passKills || 0;
    passWeapon.passKills = Math.min(definition.mastery, previous + 1);
    if (previous < definition.mastery && passWeapon.passKills === definition.mastery) {
      passWeapon.up = passWeaponUp(definition, passWeapon.passKills);
      game.banner = { text: "Maestria concluída", sub: instName(passWeapon), t: 3600, gold: true };
      checkpoint("maestria de arma concluída");
    }
  }
  if (canCredit) {
    game.kills++;
    collectionCountKill(z);
    killBounty(z); // dinheiro por abate, conforme a região
    const kw = curW();
    stat("kills");
    if (z.type === "dog") stat("dogs");
    if (z.type === "abomination") stat("monsters");
    if (kw.melee) stat("meleeKills");
    if (kw.cat === "rifles") stat("rifleKills");
    if (kw.burn || kw.fire || z.burn > 0) stat("fireKills");
    if (isNight()) stat("nightKills");
    if (z.horde && game.horde) game.horde.killed++;
    if (z.boss) { stat("bosses"); if (regionOf(z.zone) >= 6) stat("bossR5"); }
    if (z.boss || (z.type === "alce_natal" && z.christmasPack)) stat("campeonatoBosses");
    if (game.killSrc === "car") stat("carKills");
    if (player.fx.killHeal) player.hp = Math.min(player.maxHp, player.hp + player.fx.killHeal);
    missionProgress("kill", 1); missionProgress("killcat", 1, kw.cat); missionProgress("killtype", 1, z.type);
  }
  const zt0 = ZTYPES[z.type];
  if (zt0.gas && !z.boss) { addHazard(z.x, z.y, 70, 4500, 6 + diffOf(z.zone) * 3, "gas"); }
  if (zt0.acidDeath && !z.boss) {
    addHazard(z.x, z.y, 60, 3000, toxicAcidDps(z.zone), "acid");
    acidSplash(z.x, z.y);
    if (Math.hypot(player.x - z.x, player.y - z.y) < 70) damagePlayer(z.dmg * 0.8 * 0.65, true);
  }
  if (z.bossId === "matriarca" || z.bossId === "pestilento") addHazard(z.x, z.y, 120, 8000, 15 + diffOf(z.zone) * 5, "acid");
  sfx.kill(z); // morte com distância, panorâmica e abafamento
  bloodSpray(z.x, z.y, Math.random() * 6.283, 14);
  addBlood(z.x, z.y, z.r * 1.4);
  const corpses = curCorpses(), zx = ZTYPES[z.type].xp;
  if (z.boss) {
    if (canCredit) missionProgress("boss", 1);
    if (!game.inside && !z.capatazSlot && z.bossEncounter && world.cell.bossEncounter === z.bossEncounter) {
      world.cell.bossHp = null;
      world.cell.bossLifeId = null;
      world.cell.bossRespawnAt = bossNow() + BOSS_RESPAWN_MS;
    }
    if (canCredit) game.score += 150;   // XP do chefe já veio pelo dano (xpForDamage)
    corpses.push({ x: z.x - 22, y: z.y - 22, w: 44, h: 44, kind: "corpse", table: "boss", bossId: z.bossId, bossEncounter: z.capatazSlot ? z.netId : z.bossEncounter, name: z.bossName || "Chefe", opened: false, life: Infinity,
      netId: z.netId, ang: z.angle, deathTime: game.time, radius: z.r, zone: z.zone, skin: z.skin, cloth: z.cloth,
      bossFighters: z.bossFighters });
    if (isLimitedScheduledBoss(z) && recordScheduledBossFight(z.bossEncounter, z.netId, z.bossFighters))
      checkpoint("abate de chefe registrado");
    if (z.capatazSlot) {
      rememberCapataz(z);
      checkpoint("Capataz derrotado");
      fmWorld.publishZombiesNow();
    }
    game.banner = { text: `${z.bossName || "Chefe"} derrotado!`,
      sub: BOSSES[z.bossId]?.bug ? "Vasculhe (E): 25% material do evento · demais: arma ou colete" : "Vasculhe o corpo (E): arma ou colete", t: 3000, gold: true };
    return;
  }
  game.score += Math.round(10 * zx);   // XP já veio pelo dano (xpForDamage)
  // Cada um dos quatro alces de Natal deixa UM drop garantido, separado
  // do loot do Papai Noel. O corpo é vasculhável (E) como os demais saques.
  if (z.type === "alce_natal") {
    rememberReindeer(z);
    restoreReindeerCorpses(world.cell);
    if (z.xpEncounter === world.cell.bossEncounter) {
      checkpoint("rena derrotada");
      if (typeof fmWorld !== "undefined") fmWorld.publishZombiesNow();
    }
    return;
  }
  // Zumbis comuns mortos não deixam saque; ficam um pouco e somem
  // zumbi com sprite 3D: sempre cai no chão (animação de queda) e o corpo fica deitado um tempo
  const dz = typeof zombieDeathInfo === "function" ? zombieDeathInfo(z) : null;
  if (dz || Math.random() < 0.5) {
    const s = z.r * 2;
    corpses.push(Object.assign({ x: z.x - s / 2, y: z.y - s / 2, w: s, h: s, kind: "corpse", table: "corpse", name: "Corpo", opened: true,
      life: dz ? 20000 : 15000, ang: Math.random() * 3, skin: z.skin, cloth: z.cloth }, dz || {}));
    if (corpses.length > 30) { const i = corpses.findIndex((c) => c.table !== "boss"); if (i >= 0) corpses.splice(i, 1); }
  }
}
const SCREAM_RADIUS = 600;
const creeperScreams = new Map();

function stopCreeperScream(z) {
  const source = creeperScreams.get(z);
  if (!source) return;
  creeperScreams.delete(z);
  source.stop();
}

function tickCreeperScreams() {
  if (!creeperScreams.size) return;
  const nearby = Zs();
  for (const z of creeperScreams.keys())
    if (game.over || z.hp <= 0 || !nearby.includes(z)) stopCreeperScream(z);
}

function playCreeperScream(z) {
  if (z.hp <= 0 || creeperScreams.has(z)) return;
  const distance = Math.hypot(player.x - z.x, player.y - z.y);
  if (distance >= SCREAM_RADIUS) return;
  fmPlayExtra("grito_rastejante", {
    volume: 1 - distance / SCREAM_RADIUS,
    onSource(source) {
      creeperScreams.set(z, source);
      source.onended = () => {
        if (creeperScreams.get(z) === source) creeperScreams.delete(z);
      };
    }
  });
}
function creeperAlarm(z, list, dt, distance) {
  z.screamCd = Math.max(0, (z.screamCd || 0) - dt);
  if (z.screamCd || z.state !== "chase" || distance > 210 || !losClear(z.x, z.y, player.x, player.y)) return;
  z.screamCd = 20000;
  z.screamCount = (z.screamCount || 0) + 1;
  playCreeperScream(z);
  for (const other of list) {
    if (other.hp > 0 && !ZTYPES[other.type].screams && Math.hypot(other.x - z.x, other.y - z.y) <= SCREAM_RADIUS) alertZombie(other);
  }
}
function damageAfterVest(raw, acid = false, hazard = false, maxWearFraction = Infinity, healthDamage = raw) {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  const scale = hazard ? .5 : 1;
  const unarmored = 1 - armorRed(false) * scale;
  if (!vestEff()) return healthDamage * unarmored;
  const vest = vestDefinition(save.vest);
  const acidFactor = acid ? 1 - (vest.acid || 0) / 100 : 1;
  const ownProtection = 1 - (1 - vestArmorProtection(vest) * scale) * acidFactor;
  const armored = Math.max(player.flags.jugger ? .2 : 0, (1 - armorRed(true) * scale) * acidFactor);
  const covered = wearVest(Math.min(raw * ownProtection, vestMaxDur(save.vest) * maxWearFraction));
  return healthDamage * (covered * armored + (1 - covered) * unarmored);
}
function damagePlayer(dmg, acid = false, maxWearFraction = Infinity, fromZombie = true) {
  if (serralumeSafePoint(player.x, player.y)) return;
  if (zombieTargetHidden() || adm.god || performance.now() < (player.defyUntil || 0)) return;
  // Teto por ataque evita morte instantânea mesmo na Zona Morta.
  const limit = Math.max(6, player.maxHp * 0.28);
  // A explosão limitada de Serralume aplica a proteção ao dano já limitado.
  const healthDamage = Number.isFinite(maxWearFraction) ? Math.min(dmg, limit) : dmg;
  const mitigated = Math.min(damageAfterVest(dmg, acid, false, maxWearFraction, healthDamage), limit);
  const d = fromZombie && save.installed.some(im => im.id === "implante_02") ? mitigated * 1.35 : mitigated;
  player.hp -= d;
  game.hurtT = 350; game.shake = Math.min(12, game.shake + 3 + d * 0.15);
  sfx.hurt();
  bloodSpray(player.x, player.y, Math.random() * 6.283, 4);
}

// ---------- Atualização: balas, cuspe e zumbis ----------
function toxicAcidDps(zone) { return (8 + diffOf(zone) * 4) * 0.65; }
function updateBullets(dt, k) {
  const list = Zs();
  const knockbacks = [];
  for (const b of bullets) {
    b.px = b.x; b.py = b.y;
    if (b.arcLanding) {
      const arc = b.arcLanding;
      b.life = Math.max(0, b.life - dt);
      const progress = 1 - b.life / b.max;
      b.x = arc.fromX + (arc.toX - arc.fromX) * progress;
      b.y = arc.fromY + (arc.toY - arc.fromY) * progress;
      if (b.life === 0) explode(arc.toX, arc.toY, b.explode, b.dmg, true, b.vulcaoWeapon);
      continue;
    }
    if (b.ghost) { ghostBullet(b, list, dt, k); continue; }     // tiro de outro jogador: só o visual
    for (let s = 0; s < 2 && b.life > 0; s++) {
      const fromX = b.x, fromY = b.y;
      // Testa o contato à queima-roupa antes de avançar até uma parede atrás do alvo.
      const close = b.close;
      b.close = false;
      if (!close) advanceBullet(b, k);
      const ob = hitObstacle(b.x, b.y);
      if (ob) {
        b.life = 0;
        if (ob.kind === "car") carHit(ob, b.dmg);
        if (!b.fire && Math.random() < 0.32)
          fmPlaySample(ob.kind === "car" || ob.kind === "fence" ? "hit_metal" : "hit_concrete",
            { x:b.x, y:b.y, volume:.26 });
        if (b.explode) explode(b.x, b.y, b.explode, b.dmg * (b.grenade ? 1 : 0.5)); else if (!b.fire) sparks(b.x, b.y);
        break;
      }
      for (const z of list) {
        const directContact = close && b.closeTarget === z && z.hp > 0 && !b.hit.includes(z);
        if (!directContact && !(b.fx?.id === 'lancachamas_natalino' ? natalFlameTouches(b, z, fromX, fromY) : bulletTouchesZombie(b, z, zProjectileHits, fromX, fromY))) continue;
        if (b.grenade) { b.life = 0; explode(b.x, b.y, b.explode, b.dmg); break; }
        const enhanced = b.fx?.enhancedKnockback;
        const first = !enhanced || !b.shotTargets.has(z);
        if (enhanced && first) b.shotTargets.add(z);
        const infernalMinigun = ["minigun_inf", "minigun_inf_oficina", "minigun_inf_dupla"].includes(b.fx?.id);
        const weaponPush = b.fx?.knockMultiplier == null ? 1.2 : 14.4 * b.fx.knockMultiplier / Math.hypot(b.vx, b.vy);
        const kb = enhanced ? (first ? (b.fx.knockMultiplier == null ? .9 : weaponPush) : 0) : infernalMinigun ? .45 : b.knock ? weaponPush : .3;
        if (b.fire) { b.hit.push(z); hurt(z, b.dmg, null, Math.random() < 0.7, b.fx); continue; }
        const effects = b.fx?.cryoChance != null && (!first || Math.random() >= b.fx.cryoChance) ? { ...b.fx, cryo: 0 } : b.fx;
        const impact = b.range ? b.dmg * (1 - b.fx.falloff * Math.min(1, b.travel / b.range)) : b.dmg;
        hurt(z, impact, Math.atan2(b.vy, b.vx), false, first ? effects : { ...effects, stun: 0 },
          kb ? { x: b.vx * kb, y: b.vy * kb } : null, enhanced && !isBossXpTarget(z) ? knockbacks : null);
        if (b.explode) { b.life = 0; explode(b.x, b.y, b.explode, b.dmg * 0.5); break; }
        if (b.pierce) { b.hit.push(z); b.dmg *= 0.8; } else { b.life = 0; break; }
      }
      b.closeTarget = null;
      if (b.range && b.travel >= b.range - 1e-6) b.life = 0;
    }
    b.life -= dt;
  }
  for (const { z, displacement } of knockbacks) moveAfterAttack(z, displacement);
  bullets = bullets.filter((b) => b.life > 0);
}
// Bala de outro jogador (multiplayer): mesmo desenho e efeitos das suas, mas sem dano e sem empurrar nada
// (o dano nos zumbis já chega pelo canal dos zumbis).
function ghostBullet(b, list, dt, k) {
  for (let s = 0; s < 2 && b.life > 0; s++) {
    const fromX = b.x, fromY = b.y;
    advanceBullet(b, k);
    let stop = !!hitObstacle(b.x, b.y);
    if (!stop && !b.fire && !b.pierce) stop = list.some(z => z.hp > 0 && zProjectileHits(z, b.x, b.y, 3, fromX, fromY));
    if (stop || (b.range && b.travel >= b.range - 1e-6)) {
      b.life = 0;
      if (b.explode) {
        for (let i = 0; i < 18; i++) { const a = Math.random() * 6.283, sp = rand(1, 6); game.parts.push({ x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(250, 550), max: 550, color: pick(["#ffd96a", "#ff8a3a", "#e05a2a"]), size: rand(2, 4.5), fr: 0.85 }); }
        game.flashes.push({ x: b.x, y: b.y, r: b.explode * 2.2, t: 220 });
        if (Math.hypot(b.x - player.x, b.y - player.y) < 700) sfx.shot({ cat: "shotguns" });
      } else if (!b.fire) sparks(b.x, b.y);
      break;
    }
  }
  b.life -= dt;
}
function spit(z, a = Math.atan2(player.y - z.y, player.x - z.x)) {
  game.spits.push({ x: z.x + Math.cos(a) * 14, y: z.y + Math.sin(a) * 14, vx: Math.cos(a) * 5.5, vy: Math.sin(a) * 5.5, life: 1400, dmg: z.dmg * 1.1, orb: z.bossId === "necromante" });
  sfx.spit();
}
const NECROMANCER_CAST_MS = 500;
function necromancerCast(z, distance, dt) {
  if (z.castT > 0) {
    z.castT = Math.max(0, z.castT - dt);
    z.angle = z.castAngle;
    if (z.castT === 0) {
      spit(z, z.castAngle);
      z.castId = (z.castId || 0) + 1;
      z.castDrawUntil = game.time + 250;
    }
    return true;
  }
  z.spitCd -= dt * ZOMBIE_ATTACK_RATE;
  if (z.atkT > 0 || distance <= zReach(z) + 16 || distance >= 330 || z.spitCd > 0 ||
      !losClear(z.x, z.y, player.x, player.y)) return false;
  z.castAngle = Math.atan2(player.y - z.y, player.x - z.x);
  z.angle = z.castAngle;
  z.castT = NECROMANCER_CAST_MS;
  z.spitCd = 900;
  return true;
}
function updateSpits(dt, k) {
  for (const s of game.spits) {
    s.x += s.vx * k; s.y += s.vy * k; s.life -= dt;
    if (blocked(s.x, s.y)) { s.life = 0; acidSplash(s.x, s.y); continue; }
    if (!zombieTargetHidden() && Math.hypot(s.x - player.x, s.y - player.y) < player.r + 5) { s.life = 0; damagePlayer(s.dmg, true); addInfection(null, 0.6); acidSplash(s.x, s.y); }
  }
  game.spits = game.spits.filter((s) => s.life > 0);
}
// ---------- Ataques especiais dos chefes ----------
// A lâmina percorre o arco entre 32% e 73% da animação. Cada sobrevivente
// só recebe um golpe por movimento, mesmo se vários quadros o alcançarem.
function reaperStrike(z, previous, remaining) {
  if (z.reaperHit === z.swingId || !z.swingId) return;
  const start = 1 - previous / REAPER_SWING_MS, end = 1 - remaining / REAPER_SWING_MS;
  if (end < 0.32 || start > 0.73) return;
  const dx = player.x - z.x, dy = player.y - z.y;
  if (Math.hypot(dx, dy) > (z.reach || REAPER_REACH) || !losClear(z.x, z.y, player.x, player.y)) return;
  const angle = angDiff(Math.atan2(dy, dx), z.angle);
  const blade = t => -1.8 + 2.55 * clamp((t - 0.32) / 0.41, 0, 1);
  if (angle < blade(start) - 0.22 || angle > blade(end) + 0.22) return;
  z.reaperHit = z.swingId;
  if (!z.previewHarmless) damagePlayer(z.dmg * 1.6);
  game.shake = 10;
}
function reaperAttack(z, dt) {
  if (z.bossId === "serralume_slasher" && z.abilT > 0 && z.sawSwing !== z.swingId) {
    loadWeaponRecording("saw");
    const volume = .24 * Math.max(0, 1 - Math.hypot(z.x - player.x, z.y - player.y) / 720);
    if (playGameWeaponCue("saw", {start:3.58, duration:.86, volume, rate:1.06, cutoff:4200})) {
      playGameWeaponCue("saw", {start:3.65, duration:.86, volume, rate:.94, delay:.035, cutoff:4200});
      z.sawSwing = z.swingId;
    }
  }
  if (z.abilT > 0) {
    const previous = z.abilT;
    z.abilT = Math.max(0, previous - dt);
    reaperStrike(z, previous, z.abilT);
    return true;
  }
  if (z.abil > 0) return false;
  const targets = [player];
  if (typeof fmSocial !== "undefined") targets.push(...fmSocial.online().filter(fmSocial.sameLocation));
  let nearest = null, distance = z.reach || REAPER_REACH;
  for (const target of targets) {
    const d = Math.hypot(target.x - z.x, target.y - z.y);
    if (d <= distance && losClear(z.x, z.y, target.x, target.y)) {
      nearest = target; distance = d;
    }
  }
  if (!nearest) return false;
  z.angle = Math.atan2(nearest.y - z.y, nearest.x - z.x);
  z.swingId = (z.swingId || 0) + 1;
  z.abilT = REAPER_SWING_MS;
  z.abil = 5000;
  return true;
}
// devolve true quando o chefe está ocupado com o ataque (não anda normal neste quadro)
function bossAbility(z, d, dt, k) {
  const id = z.bossId || (z.type === "alce_natal" ? "alce_natal" : null), reg = diffOf(z.zone);
  if (!holidayEnemyActive(z)) { z.abilT = 0; return true; }
  const bugAttack = BUG_BOSS_ATTACKS[id];
  z.abil -= id === "santa_natal" || bugAttack ? dt : dt * ZOMBIE_ATTACK_RATE;
  if (id === "ceifador" || BOSSES[id]?.model) return reaperAttack(z, dt);
  const minions = () => zombies.filter((m) => m.mother === z && m.hp > 0).length;
  const summon = (type, n) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283; const m = makeZombie(z.x + Math.cos(a) * (z.r + 20), z.y + Math.sin(a) * (z.r + 20), type, z.zone); m.mother = z; alertZombie(m); zombies.push(m); } };
  if (z.abilT > 0) {
    z.abilT -= dt;
    if (id === "carrasco") { // giro com a serra
      z.angle += 0.5 * k; moveZ(z, Math.atan2(player.y - z.y, player.x - z.x), z.speed * 1.2 * k); pushOut(z, z.r);
      z.spinTick = (z.spinTick || 0) - dt * ZOMBIE_ATTACK_RATE;
      if (z.spinTick <= 0) { z.spinTick = 250; if (d < 100) damagePlayer(z.dmg * 0.45); }
      return true;
    }
    if (z.abilT <= 0) {
      // O golpe só causa dano no fim da animação, à frente do animal ou do pirulito.
      if (isHolidayEnemy(z)) holidayStrike(z);
      if (id === "acougueiro" && d < 105 && Math.abs(angDiff(z.angle, Math.atan2(player.y - z.y, player.x - z.x))) < 1.1) { damagePlayer(z.dmg * 1.5); game.shake = 10; }
      if (id === "capataz") { game.flashes.push({ x: z.x, y: z.y, r: 120, t: 200 }); if (d < 110) damagePlayer(z.dmg); game.shake = 8; }

    }
    return true;
  }
  if (z.abil > 0) return false;
  if (bugAttack) {
    if (d < bugAttack.reach && losClear(z.x, z.y, player.x, player.y)) {
      z.swingId = (z.swingId || 0) + 1;
      z.abilT = bugAttack.windup; z.abil = bugAttack.interval;
      z.angle = Math.atan2(player.y - z.y, player.x - z.x);
      return true;
    }
    return false;
  }
  switch (id) {
    case "santa_natal": if (d < SANTA_WINDUP_RANGE && losClear(z.x, z.y, player.x, player.y)) {
      z.swingId = (z.swingId || 0) + 1;
      z.abilT = 670; z.abil = SANTA_ATTACK_INTERVAL_MS; z.angle = Math.atan2(player.y - z.y, player.x - z.x); return true;
    } break;
    case "alce_natal": if (d < REINDEER_WINDUP_RANGE && losClear(z.x, z.y, player.x, player.y)) {
      z.swingId = (z.swingId || 0) + 1;
      z.abilT = REINDEER_WINDUP_MS; z.abil = 2100; z.angle = Math.atan2(player.y - z.y, player.x - z.x); return true;
    } break;
    case "acougueiro": if (d < 90) { z.abilT = 450; z.abil = 2400; z.angle = Math.atan2(player.y - z.y, player.x - z.x); return true; } break;
    case "matriarca": if (minions() < 8) { summon("walker", 2); z.abil = 6000; z.artCueAt = game.time; } break;
    case "capataz": if (d < 100) { z.abilT = 600; z.abil = 4500; return true; } break;
    case "pestilento": addHazard(z.x, z.y, 34, 6000, 8 + reg * 4, "poison"); z.abil = 900; z.artCueAt = game.time; break;
    case "carrasco": if (d < 150) { z.abilT = 1400; z.abil = 5500; return true; } break;
    case "necromante": if (minions() < 9) { summon(reg >= 3.3 ? "infected" : "walker", 3); game.flashes.push({ x: z.x, y: z.y, r: 90, t: 200 }); z.abil = 7000; } break;
    case "alfa": if (minions() < 6) { summon("dog", 3); z.abil = 10000; toast("O Alfa uivou: cães a caminho!"); } break;

  }
  return false;
}
function holidayStrike(z) {
  if (!holidayEnemyActive(z) || !z.swingId || z.holidayStrikeId === z.swingId) return;
  z.holidayStrikeId = z.swingId;
  if (BOSSES[z.bossId]?.bug) z.bugStrikeUntil = game.time + 160;
  const santa = z.bossId === "santa_natal";
  const range = BUG_BOSS_ATTACKS[z.bossId]?.hit || (santa ? SANTA_HIT_RANGE : REINDEER_HIT_RANGE);
  const dx = player.x - z.x, dy = player.y - z.y;
  if (Math.hypot(dx, dy) >= range || Math.abs(angDiff(z.angle, Math.atan2(dy, dx))) >= 1.1 ||
      !losClear(z.x, z.y, player.x, player.y)) return;
  damagePlayer(z.dmg);
  game.shake = Math.min(14, game.shake + (santa ? 7 : 5));
  game.flashes.push({ x: player.x, y: player.y, r: 40, t: 180 });
}
// Ataque corpo a corpo dos zumbis: param a uma distância (não entram no personagem), fazem o golpe
// (folha img/z_*_attack.png, 8 quadros) e o dano sai no meio dele, se você ainda estiver ao alcance.
const ZATK_MS = 560, ZATK_HIT = 0.45;
function zReach(z) { if (z.reach) return z.reach; if (z.bossId === "ceifador") return REAPER_REACH; return z.r + player.r + (z.type === "dog" ? 12 : 18) * Math.max(1, z.r / 13); }

const hordeStreetNavigation=new WeakMap();
function hordeStreetTarget(z) {
  const size=42,radius=Math.ceil(z.r),width=Math.ceil(WORLD_W/size),height=Math.ceil(WORLD_H/size);
  let grids=hordeStreetNavigation.get(world);
  if(!grids){grids=new Map();hordeStreetNavigation.set(world,grids);}
  let grid=grids.get(radius);
  const clear=(x,y,tx,ty)=>{
    const steps=Math.max(1,Math.ceil(Math.hypot(tx-x,ty-y)/12));
    for(let i=0;i<=steps;i++){
      const px=x+(tx-x)*i/steps,py=y+(ty-y)*i/steps;
      if(!walkable(px,py,radius)||serralumeSafePoint(px,py,radius))return false;
    }
    return true;
  };
  if(!grid){
    const nodes=Array.from({length:width*height},(_,i)=>{
      const x=(i%width+.5)*size,y=(Math.floor(i/width)+.5)*size;
      return x<WORLD_W-radius&&y<WORLD_H-radius&&walkable(x,y,radius)&&!serralumeSafePoint(x,y,radius)?{x,y,neighbors:[]}:null;
    });
    nodes.forEach((node,i)=>{
      if(!node)return;
      for(const next of [i%width<width-1?i+1:-1,i+width]){
        const neighbor=nodes[next];
        if(neighbor&&clear(node.x,node.y,neighbor.x,neighbor.y)){node.neighbors.push(next);neighbor.neighbors.push(i);}
      }
    });
    grid={nodes,flows:{}};grids.set(radius,grid);
  }
  const nearest=(x,y,flow)=>{
    const col=Math.floor(x/size),row=Math.floor(y/size);
    let nearest=-1,best=Infinity;
    for(let iy=Math.max(0,row-2);iy<=Math.min(height-1,row+2);iy++)
      for(let ix=Math.max(0,col-2);ix<=Math.min(width-1,col+2);ix++){
        const index=iy*width+ix,node=grid.nodes[index];
        if(!node||flow&&flow[index]<0)continue;
        const distance=(x-node.x)**2+(y-node.y)**2;
        if(distance>=best||!clear(x,y,node.x,node.y))continue;
        best=distance;nearest=index;
      }
    return nearest;
  };
  const goal=nearest(player.x,player.y);
  if(goal<0)return null;
  const flow=interiorFlow(grid,"horde",goal),initial=nearest(z.x,z.y,flow);
  if(initial<0)return null;
  const following=grid.nodes[flow[initial]];
  return following&&clear(z.x,z.y,following.x,following.y)?following:grid.nodes[initial];
}
function updateZombies(dt, k) {
  const list = Zs();
  for (const z of list) {
    if (z.hp <= 0 || !holidayEnemyActive(z)) continue;
    if (z.flash > 0) z.flash -= dt;
    if (z.lunge > 0) z.lunge -= dt;
    // fogo e sangramento
    if (z.burn > 0) {
      z.burn -= dt; xpForDamage(z, z.burnDps * dt / 1000); z.hp -= z.burnDps * dt / 1000;
      if (Math.random() < dt / 60) game.parts.push({ x: z.x + rand(-z.r, z.r), y: z.y + rand(-z.r, z.r), vx: rand(-0.3, 0.3), vy: rand(-1.2, -0.4), life: 350, max: 350, color: pick(["#ffb040", "#ff7020", "#ffd060"]), size: rand(2, 4), fr: 0.95 });
    }
    if (z.bleed > 0) {
      z.bleed -= dt; xpForDamage(z, z.bleedDps * dt / 1000); z.hp -= z.bleedDps * dt / 1000;
      if (Math.random() < dt / 300) addBlood(z.x + rand(-6, 6), z.y + rand(-6, 6), rand(2, 4));
    }
    if (z.hp <= 0) { if (!z.dead) killZombie(z); continue; }
    if (z.stun > 0) { z.stun -= dt; z.atkT = 0; continue; }
    // gelo (Cryo): o tempo do zumbi passa mais devagar
    const chill = z.chill > 0 ? z.chillMul || 1 : 1;
    if (z.chill > 0) {
      z.chill -= dt;
      if (z.chill <= 0) z.chillMul = 1;
      if (Math.random() < dt / 90) game.parts.push({ x: z.x + rand(-z.r, z.r), y: z.y + rand(-z.r, z.r), vx: rand(-0.3, 0.3), vy: rand(-0.6, -0.1), life: 420, max: 420, color: pick(["#bfe8ff", "#e8f7ff", "#7fc8ff"]), size: rand(1.5, 3), fr: 0.96 });
    }
    const dx = player.x - z.x, dy = player.y - z.y, d = Math.hypot(dx, dy) || 1;
    if (adm.freeze) continue;
    if (zombieTargetHidden()) {
      if (z.state !== "idle") z.wt = 0;
      z.state = "idle";
      z.seen = false;
      z.atkT = z.windT = z.chargeT = z.castT = z.abilT = 0;
      const step = wander(z, k * chill, dt);
      pushOut(z, z.r);
      z.x = game.inside ? clamp(z.x, 56, IW() - 56) : clamp(z.x, z.r, WORLD_W - z.r);
      z.y = game.inside ? clamp(z.y, 56, IH() - 56) : clamp(z.y, z.r, WORLD_H - z.r);
      z.anim += Math.abs(step) * 0.12;
      continue;
    }
    const pursuingHorde = z.weekendHordeSlot != null;
    if(pursuingHorde)alertZombie(z);
    const zt = ZTYPES[z.type];
    const closeLineClear = !game.inside || d >= Math.max(115, zReach(z)) || losClear(z.x, z.y, player.x, player.y);
    if (z.type === "abomination" && abominationAttack(z, dt, d)) continue;
    if (z.bossId === "necromante" && (z.castT > 0 || z.state === "chase") && necromancerCast(z, d, dt)) continue;
    // chefe anuncia quando te vê
    if (z.boss && z.state === "chase" && !z.announced) {
      z.announced = true;
      game.banner = { text: z.bossName || "Chefe", sub: `apareceu! · deixa: ${BOSSES[z.bossId] ? BOSSES[z.bossId].drop : "saque raro"}`, t: 3200, color: "#e05a4a" };
    }
    if (z.bossId === "santa_natal" && game.time >= (z.nextSpeedUpdate || 0)) {
      z.speed = santaRunSpeed(z.zone, santaSectorLevel(z.zone));
      z.nextSpeedUpdate = game.time + 1000;
    }
    if ((z.boss || z.type === "alce_natal") && z.state === "chase" && bossAbility(z, d, dt, k)) continue;
    // Investidas de chefes e salto do Alfa.
    const chg = !z.boss
      ? (zt.charge ? { w: 380, t: 650, m: 3.4, cd: 3800, min: 70, max: 300 } : zt.leap ? { w: 220, t: 330, m: 4.4, cd: 2600, min: 90, max: 240 } : null)
      : z.bossId === "alfa" ? { w: 250, t: 380, m: 4.2, cd: 2400, min: 80, max: 300 }
      : (z.bossId === "acougueiro" || z.bossId === "carrasco") ? { w: 500, t: 600, m: 3, cd: 5000, min: 110, max: 320 } : null;
    if (chg && z.state === "chase") {
      z.chargeCd -= dt * ZOMBIE_ATTACK_RATE;
      if (z.windT > 0) { z.windT -= dt; if (z.windT <= 0) z.chargeT = chg.t; continue; }
      if (z.chargeT > 0) {
        z.chargeT -= dt;
        moveZ(z, z.chargeAng, z.speed * chg.m * k); pushOut(z, z.r);
        if (d < z.r + player.r + 4 && closeLineClear && z.hitCd <= 0) { damagePlayer(z.dmg * 1.3); addInfection(z, 1.3); z.hitCd = z.hitDelay; z.chargeT = 0; game.shake = Math.min(14, game.shake + 5); }
        z.hitCd -= dt * ZOMBIE_ATTACK_RATE;
        continue;
      }
      if (d < chg.max && d > chg.min && z.chargeCd <= 0 && losClear(z.x, z.y, player.x, player.y)) {
        z.windT = chg.w; z.chargeAng = Math.atan2(dy, dx); z.angle = z.chargeAng; z.chargeCd = chg.cd + Math.random() * 1500;
        continue;
      }
    }
    // tóxico deixa rastro de veneno
    if (zt.puddle && z.state === "chase") {
      z.puddleCd = (z.puddleCd || 0) - dt * ZOMBIE_ATTACK_RATE;
      if (z.puddleCd <= 0) { addHazard(z.x, z.y, 24, 4000, 4 + diffOf(z.zone) * 2, "poison"); z.puddleCd = 1400; }
    }
    if (!game.inside && d > 1400 && !pursuingHorde) continue; // longe demais: parado
    if (z.horde || pursuingHorde) alertZombie(z);
    if (z.alertT > 0) z.alertT -= dt;
    const ox = z.x, oy = z.y;
    if (z.state === "alert" && performance.now() >= (z.noiseUntil || 0)) { z.state = "idle"; z.wt = 0; }
    if (z.state === "idle" || z.state === "alert") {
      let sight = (z.boss ? 130 : SIGHT_R) * (player.sprinting ? 2 : 1) * (1 - Math.min(0.9, player.fx.silence / 100)) / (1 + (A("silence") - 10) * 0.015);
      if (game.inside) sight *= 2.2;
      if (d < sight && losClear(z.x, z.y, player.x, player.y)) {
        if (!z.seen) { z.seen = true; z.blind = Math.random() * 100 < Math.min(75, A("stealth") + player.fx.stealthImp + ((vestEff() && vestDefinition(save.vest).stealth) || 0)) ? 4000 : 0; }
        if (z.blind > 0) z.blind -= dt; else alertZombie(z);
      } else z.seen = false;
    }
    let step = 0;
    if (z.state === "chase") {
      let ang = Math.atan2(dy, dx);
      if (!game.inside && z.detourT > 0) { z.detourT -= dt; ang += z.detourDir * 1.2; }
      step = z.speed * k * chill;
      const retreating = z.recoilT > 0;
      const dodging = z.dodgeT > 0;
      // cão recua depois de morder
      if (z.recoilT > 0) { z.recoilT -= dt; ang += Math.PI; step = z.speed * 0.6 * k; }
      // infectado desvia quando você mira nele
      if (zt.dodge) {
        z.dodgeCd = (z.dodgeCd || 0) - dt;
        if (z.dodgeT > 0) { z.dodgeT -= dt; ang += z.dodgeDir * 1.5; step *= 1.8; }
        else if (mouse.down && d < 420 && z.dodgeCd <= 0 && Math.abs(angDiff(player.angle, Math.atan2(z.y - player.y, z.x - player.x))) < 0.15) {
          z.dodgeT = 260; z.dodgeDir = Math.random() < 0.5 ? -1 : 1; z.dodgeCd = 1800 + Math.random() * 800;
        }
      }
      if (zt.ranged && !z.boss) {
        z.spitCd -= dt * ZOMBIE_ATTACK_RATE;
        if (d < 330 && losClear(z.x, z.y, player.x, player.y)) {
          if (!pursuingHorde) { if (d < 170) step = -z.speed * 0.6 * k; else if (d < 290) step = 0; }
          if (z.spitCd <= 0) { spit(z); z.spitCd = z.boss ? 900 : 2200 + Math.random() * 1200; }
        }
      }
      // já ao alcance ou no meio do golpe: fica parado na distância do ataque, sem entrar no personagem
      if (step > 0 && (z.atkT > 0 || (closeLineClear && d < zReach(z) - 6))) step = 0;
      let target = null;
      if (game.inside && step > 0 && !retreating && !dodging) {
        target = interiorZombieTarget(z, player.x, player.y);
        if (target) {
          ang = Math.atan2(target.y - z.y, target.x - z.x);
          step = Math.min(step, Math.hypot(target.x - z.x, target.y - z.y));
        } else step = 0;
      }
      if(pursuingHorde&&!game.inside&&step>0&&!retreating&&!dodging){
        if(game.time>=(z.hordePathAt||0)){
          z.hordePathAt=game.time+300+Math.random()*160;
          z.hordeTarget=z.stuckT>100||!losClear(z.x,z.y,player.x,player.y)?hordeStreetTarget(z):null;
        }
        target=z.hordeTarget;
        if(target&&Math.hypot(target.x-z.x,target.y-z.y)>3){
          ang=Math.atan2(target.y-z.y,target.x-z.x);
          step=Math.min(step,Math.hypot(target.x-z.x,target.y-z.y));
        }
      }
      if (step !== 0) moveZ(z, ang, step);
      z.angle = target && step > 0 ? ang : Math.atan2(dy, dx);
      z.lose = !z.horde && !pursuingHorde && d > 560 && !target ? z.lose + dt : 0;
      if (z.lose > 6000) { z.state = "idle"; z.wt = 0; }
      if (Math.random() < dt / 5000) sfx.groan(clamp(1 - d / 700, 0, 1), z);
    } else if (z.state === "alert") {
      const target = game.inside ? interiorZombieTarget(z, z.noiseX, z.noiseY) : { x: z.noiseX, y: z.noiseY };
      const nd = target ? Math.hypot(target.x - z.x, target.y - z.y) : 0;
      if (nd > (game.inside ? 0.1 : 12)) {
        let ang = Math.atan2(target.y - z.y, target.x - z.x);
        if (!game.inside && z.detourT > 0) { z.detourT -= dt; ang += z.detourDir * 1.2; }
        step = Math.min(nd, z.speed * 0.6 * k * chill); z.angle = ang; moveZ(z, ang, step);
      }
    } else step = wander(z, k, dt);
    pushOut(z, z.r);
    if (game.inside) { z.x = clamp(z.x, 56, IW() - 56); z.y = clamp(z.y, 56, IH() - 56); }
    else { z.x = clamp(z.x, z.r, WORLD_W - z.r); z.y = clamp(z.y, z.r, WORLD_H - z.r); }
    // preso atrás de uma parede? tenta contornar
    if (!game.inside && (z.state === "chase" || z.state === "alert") && step > 0) {
      if (Math.hypot(z.x - ox, z.y - oy) < step * 0.35) {
        z.stuckT += dt;
        if (z.stuckT > 250 && z.detourT <= 0) { z.detourT = 700 + Math.random() * 500; z.detourDir = Math.random() < 0.5 ? -1 : 1; z.stuckT = 0; }
      } else z.stuckT = 0;
    }
    z.anim += Math.abs(step) * 0.12;
    if (BOSSES[z.bossId]?.model && step !== 0) {
      const moveX = z.x - ox, moveY = z.y - oy;
      const distance = Math.hypot(moveX, moveY);
      if (distance > .12) {
        z.bossTravelAngle = Math.atan2(moveY, moveX);
        z.bossTravelPhase = (z.bossTravelPhase || 0) + distance * .12;
        z.bossMovedAt = game.time;
      }
    }
    z.hitCd -= dt * ZOMBIE_ATTACK_RATE * chill;
    // Colosso: você empurra os infectados comuns; correndo, derruba (e corta o cuspe)
    if (player.flags.jugger && !isBossXpTarget(z) && d < z.r + player.r + 4 && closeLineClear) {
      pushZombieByContact(z, player.x, player.y, 3, list);
      if (player.sprinting) { z.stun = 700; z.spitCd = Math.max(z.spitCd || 0, 1500); z.hitCd = Math.max(z.hitCd, 400); continue; }
    }
    const reach = zReach(z);
    // Ataques de Natal são processados em bossAbility: não duplicar dano com a mordida padrão.
    if (zt.screams) {
      creeperAlarm(z, list, dt, d);
      continue;
    }
    if (isHolidayEnemy(z) || z.bossId === "ceifador" || z.previewHarmless) continue;
    if (z.atkT > 0) {                    // golpe em andamento: o dano sai no meio dele
      z.atkT -= dt * ZOMBIE_ATTACK_RATE * chill;
      z.angle = Math.atan2(dy, dx);
      if (!z.atkHit && z.atkT <= ZATK_MS * (1 - ZATK_HIT)) {
        z.atkHit = true;
        if (Math.hypot(player.x - z.x, player.y - z.y) < reach + 10 &&
            (!game.inside || losClear(z.x, z.y, player.x, player.y))) {
          damagePlayer(z.dmg); addInfection(z); z.lunge = 160;
          if (z.type === "dog") z.recoilT = 400;
        }
      }
    } else if (d < reach && z.hitCd <= 0 && z.state === "chase" && losClear(z.x, z.y, player.x, player.y)) {
      alertZombie(z); z.atkT = ZATK_MS; z.atkHit = false; z.hitCd = Math.max(z.hitDelay, ZATK_MS + 150);
    }
  }
  separateZombieCrowd(list);
}
function separateZombieCrowd(list) {
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], min = a.r + b.r;
    const dx = a.x - b.x, dy = a.y - b.y;
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared >= min * min || !enemyBlocksPlayer(a) || !enemyBlocksPlayer(b)) continue;
    const d = Math.sqrt(distanceSquared);
    const bossA = isBossXpTarget(a), bossB = isBossXpTarget(b);
    if (bossA && bossB) continue;
    if (bossA || bossB) {
      const boss = bossA ? a : b, zombie = bossA ? b : a;
      if (losClear(boss.x, boss.y, zombie.x, zombie.y))
        pushZombieByContact(zombie, boss.x, boss.y, Math.min(5, min - d), list, false, boss.angle);
      continue;
    }
    const angle = d ? Math.atan2(a.y - b.y, a.x - b.x) : a.angle;
    const push = (min - d) / 2;
    moveZ(a, angle, push); pushOut(a, a.r);
    moveZ(b, angle + Math.PI, push); pushOut(b, b.r);
  }
}

// ---------- Efeitos ----------
function bloodSpray(x, y, ang, n) {
  for (let i = 0; i < n; i++) {
    const a = ang + rand(-0.7, 0.7), s = rand(1, 4.5);
    game.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(250, 500), max: 500, color: pick(["#7a0f0f", "#9b1b1b", "#5e0a0a"]), size: rand(1.5, 3.5), fr: 0.86 });
  }
  if (Math.random() < 0.6) addBlood(x + Math.cos(ang) * rand(6, 20), y + Math.sin(ang) * rand(6, 20), rand(3, 8));
}
function addBlood(x, y, r) {
  const list = game.inside ? game.inside.decals : world.blood, pts = [];
  const n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) pts.push([rand(-r, r) * 0.8, rand(-r, r) * 0.8, r * rand(0.4, 0.9)]);
  list.push({ x, y, r, a: rand(0.45, 0.8), pts });
  if (list.length > 280) list.shift();
}
// marca de queimado no chão
function scorch(x, y, r, grenadeMark = false) {
  const list = game.inside ? game.inside.decals : world.blood, pts = [];
  for (let i = 0; i < 6; i++) pts.push([rand(-r, r) * 0.5, rand(-r, r) * 0.5, r * rand(0.35, 0.7)]);
  if (grenadeMark) {
    const marks = list.filter(mark => mark.grenadeMark);
    if (marks.length >= 4) list.splice(list.indexOf(marks[0]), 1);
  }
  list.push({ x, y, r, a: 0.45, pts, c: "18,16,14", grenadeMark });
  if (list.length > 280) list.shift();
}
function sparks(x, y) {
  for (let i = 0; i < 4; i++) { const a = Math.random() * 6.283, s = rand(1, 3); game.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 160, max: 160, color: "#ffd96a", size: 1.6, fr: 0.8 }); }
}
function acidSplash(x, y) {
  for (let i = 0; i < 8; i++) { const a = Math.random() * 6.283, s = rand(0.5, 2.5); game.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 420, max: 420, color: "#8fd14f", size: rand(2, 4), fr: 0.85 }); }
}
function casing(x, y, ang) {
  const a = ang + Math.PI / 2 + rand(-0.4, 0.4), s = rand(1.5, 3);
  game.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1400, max: 1400, color: "#c9a23a", size: 2, fr: 0.88, shell: true, rot: Math.random() * 6, rotv: rand(-0.4, 0.4) });
  // fumaça saindo do cano
  const mx = x + Math.cos(ang) * 22, my = y + Math.sin(ang) * 22;
  for (let i = 0; i < 2; i++) game.parts.push({ x: mx, y: my, vx: Math.cos(ang) * rand(0.3, 0.9) + rand(-0.2, 0.2), vy: Math.sin(ang) * rand(0.3, 0.9) + rand(-0.2, 0.2), life: 600, max: 600, color: "rgba(200,200,195,0.22)", size: rand(2, 4), grow: 0.12, fr: 0.93 });
}
// poeira dos passos ao correr
function dust(x, y) { game.parts.push({ x: x + rand(-6, 6), y: y + rand(-6, 6), vx: rand(-0.2, 0.2), vy: rand(-0.2, 0.2), life: 500, max: 500, color: "rgba(150,140,120,0.25)", size: rand(2, 3.5), grow: 0.08, fr: 0.9 }); }
// faíscas e brasas de explosão (brilham com o WebGL)
function embers(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, s = rand(2, 7);
    game.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(400, 900), max: 900, color: pick(["#ffd060", "#ffb040", "#ff7020", "#fff0b0"]), size: rand(1.2, 2.6), fr: 0.9 });
  }
}
function updateParts(dt, k) {
  for (const p of game.parts) {
    p.x += p.vx * k; p.y += p.vy * k; p.vx *= p.fr; p.vy *= p.fr; p.life -= dt;
    if (p.rotv) { p.rot += p.rotv * k; p.rotv *= 0.9; }
    if (p.grow) p.size += p.grow * k;
    // cápsulas ficam no chão por um tempo
    if (p.shell && p.life <= 0 && !game.inside) {
      world.shells = world.shells || [];
      world.shells.push({ x: p.x, y: p.y, rot: p.rot, t: 40000 });
      if (world.shells.length > 160) world.shells.shift();
    }
  }
  if (world.shells) world.shells = world.shells.filter((s) => (s.t -= dt) > 0);
  game.parts = game.parts.filter((p) => p.life > 0);
  if (game.parts.length > 400) game.parts.splice(0, game.parts.length - 400);
}
