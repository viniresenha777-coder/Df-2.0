"use strict";
// Fronteira Morta 2.2 - relógio/clima global e zumbis compartilhados por setor.
// Enquanto há jogadores no setor, o navegador eleito simula os zumbis e envia
// snapshots aos demais. Isso NÃO é um servidor autoritativo antitrapaça.
function zombieTargetHidden() {
  return !!(game.found || game.menu === "pack" || game.paused);
}

function canCoordinateZombies() {
  return !(document.hidden || game.over || game.hub || game.trans || game.updateSaving || game.quitting);
}

const fmWorld = (() => {
  const BASE_EPOCH = Date.UTC(2026, 10, 16, 0, 0, 0);
  const WEATHER_PERIOD_MS = 240000; // O clima muda globalmente a cada 4 minutos reais.
  const SNAPSHOT_MS = 360, HORDE_SNAPSHOT_MS = 900;
  const SNAPSHOT_PACKET_SIZE = 100, NORMAL_SNAPSHOT_LIMIT = 140;
  let epoch = BASE_EPOCH, offsetMs = 0, timeReady = false, loading = false;
  let lastClockFetch = 0, channel = null, channelReady = false;
  let lastSnapshot = 0, lastReceived = 0, lastLeader = "", seq = 0;
  let channelLocation = "", stream = "", lastStream = "";
  let started = false, snapshotBusy = false, weekendSnapshot;
  // coordenador mudo: se quem deveria mover os zumbis não manda nada por 4 s, é ignorado
  const heard = new Map(), waiting = new Map(), MUTE_MS = 4000;
  const pendingBossHits = new Map(), bodyContactAt = new Map();
  let lastBodyContact = -Infinity;
  const id = () => typeof fmCloud !== "undefined" && fmCloud.userId ? fmCloud.userId() : null;
  const db = () => typeof fmCloud !== "undefined" && fmCloud.socialClient ? fmCloud.socialClient() : null;
  const nowMs = () => Date.now() + offsetMs;

  async function syncClock() {
    if (loading || !db() || !id()) return;
    loading = true;
    const t0 = Date.now();
    try {
      const { data, error } = await db().rpc("fm_hora_global");
      const t1 = Date.now();
      if (error || !Array.isArray(data) || !data[0]) throw error || new Error("Relógio indisponível");
      const start = Number(data[0].inicio_ms), server = Number(data[0].agora_ms);
      if (!Number.isFinite(start) || !Number.isFinite(server)) throw new Error("Resposta inválida do relógio");
      epoch = start;
      offsetMs = server - (t0 + t1) / 2;
      timeReady = true;
    } catch (err) {
      console.warn("Sem relógio do servidor; usando horário UTC aproximado.", err);
    } finally {
      loading = false;
      lastClockFetch = Date.now();
    }
  }
  function start() {
    if (started) return;
    started = true;
    syncClock();
  }
  function timeOfWorld() {
    return timeReady ? Math.max(0, nowMs() - epoch) : 0; // aguarda a hora oficial do servidor
  }
  // Mantém o número do dia e o horário já alcançados, sem voltar o relógio
  // na atualização. Antes: um dia a cada 8 min; a partir desta versão:
  // 1440 min virtuais a cada 600000 ms reais, exatamente 10 min por dia.
  // O marco UTC é comum a todos, preservando a sincronização multiplayer.
  const DAY_CYCLE_CHANGE_UTC = Date.UTC(2026, 10, 16, 23, 45, 0);
  const MINUTES_PER_REAL_MS = 1440 / (10 * 60 * 1000);
  function clock() {
    const elapsed = timeOfWorld();
    const oldElapsed = Math.min(elapsed, Math.max(0, DAY_CYCLE_CHANGE_UTC - epoch));
    return 480 + oldElapsed * 0.003 + (elapsed - oldElapsed) * MINUTES_PER_REAL_MS;
  }
  function weatherKind() {
    const phase = Math.floor(timeOfWorld() / WEATHER_PERIOD_MS) >>> 0;
    // Hash determinístico, igual para todos, independentemente do aparelho.
    let h = Math.imul(phase ^ 0x5f3759df, 0x85ebca6b);
    h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    const r = (h >>> 0) / 4294967296;
    return r < 0.5 ? 0 : r < 0.7 ? 1 : r < 0.92 ? 0 : 3;
  }
  function worldClockTick() {
    if (typeof game !== "undefined" && game) game.clock = clock();
    if (started && Date.now() - lastClockFetch > 180000) syncClock();
  }

  function sectorKey() {
    return world && world.cell ? world.cell.cx + ":" + world.cell.cy + ":" + fmSocial.location() : "";
  }
  function leader() {
    const mine = id();
    if (!mine || !world || !game || game.hub) return null;
    const mineActive = canCoordinateZombies();
    const players = mineActive ? [{ uid: mine, hidden: zombieTargetHidden(), since: typeof fmSocial !== "undefined" ? fmSocial.mySectorSince() : 0 }] : [];
    // O jogador que entrou primeiro na rua coordena o setor. Quem está com o jogo parado
    // (aba minimizada, troca de setor) ou sem dar sinal há mais de 7 s não coordena: senão os
    // zumbis ficam congelados para todos na área.
    const now = performance.now();
    if (typeof fmSocial !== "undefined") for (const p of fmSocial.online()) {
      if (fmSocial.sameLocation(p) && p.active !== false && p.uid && now - (p.at || 0) < 7000)
        players.push({ uid: p.uid, hidden: p.zombieHidden === true, since: p.since || 0 });
    }
    players.sort((a, b) => Number(a.hidden) - Number(b.hidden) || (a.since || Infinity) - (b.since || Infinity) || a.uid.localeCompare(b.uid));
    for (const p of players) {
      if (p.uid === mine) return mine;
      let w = waiting.get(p.uid);
      if (!w || now - w.seen > 1500) waiting.set(p.uid, w = { since: now, seen: now });   // começa a contar agora
      w.seen = now;
      // eleito, mas sem mandar zumbis há mais de 4 s (aba travada, mesma conta aberta em dois lugares...)
      if (now - w.since > MUTE_MS && now - (heard.get(p.uid) || 0) > MUTE_MS) continue;
      return p.uid;
    }
    return mine;
  }
  function isAuthority() {
    if (!channelReady || !channel || channelLocation !== sectorKey() || !world || game.hub) return true;
    return leader() === id();
  }
  function isFollower() {
    return !!(channelReady && channel && channelLocation === sectorKey() && game && !game.hub && leader() && leader() !== id());
  }

  function onChannel(next) {
    channel = next;
    channelLocation = sectorKey();
    bodyContactAt.clear();
    lastBodyContact = -Infinity;
    stream = crypto.randomUUID();
    lastStream = "";
    channelReady = false;
    lastReceived = 0;
    lastLeader = "";
    seq = 0;
    next.on("broadcast", { event: "zombies" }, event => { if (channel === next) receiveZombies(event); });
    next.on("broadcast", { event: "zombie-contact" }, event => { if (channel === next) receiveBodyContact(event); });
    next.on("broadcast", { event: "zombie-hit" }, event => { if (channel === next) receiveHit(event); });
    next.on("broadcast", { event: "boss-hit-confirmed" }, event => { if (channel === next) confirmBossHit(event); });
    next.on("broadcast", { event: "zombie-sync" }, event => { if (channel === next) receiveRequest(event); });
    next.on("broadcast", { event: "rescue-horde" }, event => { if (channel === next) receiveRescueHorde(event); });
    next.on("broadcast", { event: "abomination-blast" }, event => { if (channel === next) receiveAbominationBlast(event); });
  }
  function onChannelReady(next) {
    if (channel !== next) return;
    channelReady = true;
    lastSnapshot = 0;
    requestSync(true);
  }
  function requestSync(reentry = false) {
    if (!channel || !channelReady || !isFollower()) return;
    channel.send({ type: "broadcast", event: "zombie-sync",
      payload: { cx: world.cell.cx, cy: world.cell.cy, location: fmSocial.location(), from: id(),
        reentry: reentry && !game.inside && !!world.cell.bossEncounter &&
          scheduledBossAttempts(world.cell.bossEncounter) < BOSS_ATTEMPT_LIMIT ? world.cell.bossEncounter : null } }).catch(() => {});
  }
  function receiveRequest(event) {
    const p = event && event.payload;
    if (!p || !channelReady || !isAuthority() || !world ||
        !fmSocial.sameLocation(p)) return;
    if (!game.inside && p.reentry && p.reentry === world.cell.bossEncounter && world.cell.bossRespawnAt > 0 &&
        fmSocial.online().some(peer => peer.uid === p.from && fmSocial.sameLocation(peer)))
      spawnScheduledBoss(nowMs(), "peer-reentry");
    sendSnapshot(true);
  }
  function requestRescueHorde(house) {
    if (!isFollower() || game.inside) return;
    channel.send({ type: "broadcast", event: "rescue-horde", payload: {
      uid: id(), cx: world.cell.cx, cy: world.cell.cy, location: "street", x: house.x, y: house.y
    } }).catch(() => {});
  }
  function receiveRescueHorde(event) {
    const p = event?.payload;
    if (!p || game.inside || !isAuthority() || !fmSocial.sameLocation(p)) return;
    const peer = fmSocial.online().find(o => o.uid === p.uid && fmSocial.sameLocation(o));
    const house = world.buildings.find(b => b.x === p.x && b.y === p.y && b.enter && b.door && !b.safe && !b.landmark && !b.noDoor && b.type !== "guarita");
    if (!peer || !house) return;
    const front = doorFront(house);
    if (Math.hypot(peer.x - front.x, peer.y - front.y) >= 210) return;
    if (spawnRescueHorde(house)) sendSnapshot(true);
  }
  function publishAbominationBlast(z) {
    if (!channelReady || !channel || channelLocation !== sectorKey() || !isAuthority()) return;
    channel.send({ type: "broadcast", event: "abomination-blast", payload: {
      host: id(), cx: world.cell.cx, cy: world.cell.cy, location: fmSocial.location(),
      netId: z.netId, x: z.x, y: z.y
    } }).catch(() => {});
  }
  function receiveAbominationBlast(event) {
    const p = event?.payload;
    if (!p || !isFollower() || p.host !== leader() || !fmSocial.sameLocation(p) ||
        !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    const z = Zs().find(it => it.netId === p.netId && it.type === "abomination" && !it.boss && it.hp > 0 && !it.dead);
    if (!z || Math.hypot(z.x - p.x, z.y - p.y) > 100) return;
    abominationBlast({ x: p.x, y: p.y, dmg: z.dmg });
    z.dead = true; z.hp = 0;
  }
  function packedZombie(z) {
    if (!z.netId) z.netId = crypto.randomUUID();
    return {
      netId: z.netId, type: z.type, zone: z.zone, x: Math.round(z.x * 10) / 10,
      y: Math.round(z.y * 10) / 10, hp: Math.round(z.hp), maxHp: z.maxHp,
      r: z.r, angle: z.angle, state: z.state, anim: z.anim,
      noiseX: z.noiseX, noiseY: z.noiseY, noiseRemaining: Math.max(0, (z.noiseUntil || 0) - performance.now()),
      boss: !!z.boss, bossId: z.bossId || null, bossName: z.bossName || null, bossEncounter: z.bossEncounter || null,
      ...(z.bossFighters?.length ? { bossFighters: z.bossFighters } : {}),
      ...(BOSSES[z.bossId]?.model && {bossTravelAngle:z.bossTravelAngle,bossTravelPhase:z.bossTravelPhase}),
      capatazSlot: z.capatazSlot || null,
      xpEncounter: z.xpEncounter || null, xpTarget: z.xpTarget || null, roadSpawned: z.roadSpawned === true,
      speed: z.speed, dmg: z.dmg, hitDelay: z.hitDelay,
      skin: z.skin, cloth: z.cloth, stains: z.stains, flash: z.flash,
      burn: z.burn, burnDps: z.burnDps, bleed: z.bleed, bleedDps: z.bleedDps,
      stun: z.stun, alertT: z.alertT, chargeT: z.chargeT, windT: z.windT,
      meleeInterruptSeq: z.meleeInterruptSeq || 0, swingId: z.swingId || 0, phase: z.phase, abil: z.abil, abilT: z.abilT,
      ...(z.type === "abomination" ? { blastT: z.blastT || 0 } : {}),
      ...(z.boss ? { atkT: z.atkT || 0, artCueAge: game.time - (z.artCueAt ?? -Infinity) } : {}),
      ...(z.bossId === "necromante" ? { castT: z.castT || 0, castId: z.castId || 0, castAngle: z.castAngle } : {}),
      screamCount: z.screamCount || 0, screamCd: z.screamCd || 0,
      half: z.half, horde: z.horde, wave1: z.wave1,
      ...(z.weekendHordeSlot == null ? {} : {
        weekendHordeSlot: z.weekendHordeSlot, weekendGroup: z.weekendGroup
      })
    };
  }
  function sendSnapshot(force) {
    if (!channelReady || !channel || channelLocation !== sectorKey() || !isAuthority() || !world || game.trans || snapshotBusy) return;
    // Sem outro jogador nesta rua, não consuma a cota gratuita de Realtime.
    if (!force && typeof fmSocial !== "undefined" && !fmSocial.online().some(p =>
      fmSocial.sameLocation(p))) return;
    const now = performance.now();
    const hordeSlot = !game.inside ? world.weekendHordeSlot : null;
    if (!force && now - lastSnapshot < (hordeSlot == null ? SNAPSHOT_MS : HORDE_SNAPSHOT_MS)) return;
    lastSnapshot = now;
    rememberReindeerPositions();
    rememberCapatazPositions();
    const living = Zs().filter(z => z.hp > 0 && holidayEnemyActive(z));
    const normal = living.filter(z => z.weekendHordeSlot == null).slice(0, world.cell.serralumeBossArena ? NORMAL_SNAPSHOT_LIMIT : 100);
    const horde = hordeSlot == null ? [] : living.filter(z => z.weekendHordeSlot === hordeSlot).slice(0, WEEKEND_HORDE_SIZE);
    const packed = normal.concat(horde).map(packedZombie);
    const data = {
      cx: world.cell.cx, cy: world.cell.cy, location: fmSocial.location(), host: id(), stream, seq: ++seq,
      ts: Date.now(), weekendHordeSlot: hordeSlot ?? null,
      weekendHordeSpawnLimit: hordeSlot == null ? null : world.weekendHordeSpawnLimit,
      bossCorpses: curCorpses().filter(c => c.table === "boss" && c.netId && holidayEnemyActive(c)).slice(-8).map(c => ({
        id: c.netId, bossId: c.bossId, encounter: c.bossEncounter || null,
        x: c.x, y: c.y, angle: c.ang, age: Math.max(0, game.time - c.deathTime), fighters: c.bossFighters
      })),
      bossEncounter: world.cell.bossEncounter, bossRespawnAt: world.cell.bossRespawnAt,
      capatazes: game.inside ? null : world.cell.capatazes,
      reindeer: game.inside ? null : world.cell.reindeer
    };
    snapshotBusy = true;
    const packets = Math.max(1, Math.ceil(packed.length / SNAPSHOT_PACKET_SIZE));
    Promise.all(Array.from({ length: packets }, (_, part) => channel.send({
      type: "broadcast", event: "zombies",
      payload: { ...data, part, packets, zombies: packed.slice(part * SNAPSHOT_PACKET_SIZE, (part + 1) * SNAPSHOT_PACKET_SIZE) }
    })))
      .catch(err => console.warn("Falha ao compartilhar zumbis:", err))
      .finally(() => { snapshotBusy = false; });
  }
  function receiveZombies(event) {
    let data = event && event.payload;
    if (data && typeof data.host === "string" && world && fmSocial.sameLocation(data)) heard.set(data.host, performance.now());
    if (!data || !isFollower() || !world || !Array.isArray(data.zombies) ||
        !fmSocial.sameLocation(data) || data.host !== leader()) return;
    if (data.zombies.length > SNAPSHOT_PACKET_SIZE) return;
    if (data.host === lastLeader && data.stream === lastStream && data.seq <= lastReceived) return;
    let expectedHordeGroup;
    if (!game.inside && data.weekendHordeSlot != null) {
      const clock = bossNow(), active = weekendHordeSchedule(clock);
      if (!active?.sectors.has(world.cell) || active.slot !== data.weekendHordeSlot || clock < active.spawnAt) return;
      const packetLimit = Math.ceil((NORMAL_SNAPSHOT_LIMIT + WEEKEND_HORDE_SIZE) / SNAPSHOT_PACKET_SIZE);
      if (!Number.isInteger(data.packets) || data.packets < 1 || data.packets > packetLimit ||
          !Number.isInteger(data.part) || data.part < 0 || data.part >= data.packets) return;
      expectedHordeGroup = active.sectors.get(world.cell).group;
      const key = [data.host, data.stream, data.seq, world.cell.code].join(":");
      if (weekendSnapshot?.key !== key) {
        if (weekendSnapshot?.host === data.host && weekendSnapshot.stream === data.stream && weekendSnapshot.seq > data.seq) return;
        weekendSnapshot = { key, host: data.host, stream: data.stream, seq: data.seq, parts: new Map() };
      }
      weekendSnapshot.parts.set(data.part, data.zombies);
      if (weekendSnapshot.parts.size !== data.packets) return;
      data = { ...data, zombies: Array.from({ length: data.packets }, (_, i) => weekendSnapshot.parts.get(i)).flat() };
      weekendSnapshot = null;
    }
    if (data.host !== lastLeader) { lastReceived = 0; lastLeader = data.host; }
    lastReceived = data.seq;
    lastStream = data.stream;
    const cell = world.cell;
    if (!game.inside && cell.boss === "renas_natal" && holidayEnemyActive({ type: "alce_natal" }) && data.bossEncounter === cell.bossEncounter) {
      const incoming = cleanReindeerStates(data.reindeer, cell.zone);
      if (incoming) {
        cell.reindeer = incoming.map((state, index) => cell.reindeer?.[index]?.hp === 0
          ? cell.reindeer[index] : state ?? cell.reindeer?.[index] ?? null);
        restoreReindeerCorpses(cell);
      }
    }
    if (!game.inside && cell.boss === "capataz" && data.bossEncounter === cell.bossEncounter) {
      const incoming = cleanCapatazStates(data.capatazes, cell.zone);
      if (incoming) cell.capatazes = incoming.map((state, index) => cell.capatazes?.[index]?.hp === 0
        ? cell.capatazes[index] : state ?? cell.capatazes?.[index] ?? null);
    }
    const previous = new Map(Zs().filter(z => z.netId).map(z => [z.netId, z]));
    const now = performance.now(), next = [];
    for (const d of data.zombies) {
      if (!d || typeof d.netId !== "string" || !ZTYPES[d.type] ||
          !Number.isFinite(d.x) || !Number.isFinite(d.y) ||
          d.x < 0 || d.y < 0 || d.x > IW() || d.y > IH() ||
          !Number.isFinite(d.hp) || d.hp <= 0 || !Number.isFinite(d.maxHp)) continue;
      if (d.boss && (!d.bossId || !Object.hasOwn(BOSSES, d.bossId))) continue;
      if (d.bossId && !Object.hasOwn(BOSSES, d.bossId)) continue;
      if (!holidayEnemyActive(d)) continue;
      const serralumeBoss = BOSSES[d.bossId]?.model;
      if (serralumeBoss && (!d.boss || d.type !== "brute" || game.inside || !cell.serralumeBossIds?.includes(d.bossId) ||
          d.maxHp !== 375000 || d.hp > d.maxHp || next.some(enemy => enemy.bossId === d.bossId))) continue;
      const bugBoss = BOSSES[d.bossId]?.bug;
      if (bugBoss && (!d.boss || d.type !== "brute" || game.inside ||
          cell.boss !== d.bossId || !cell.bossEncounter || d.bossEncounter !== cell.bossEncounter ||
          !bossLootEncounterValid(d.bossEncounter) || d.maxHp !== fmBugBossHp(cell.zone) || d.hp > d.maxHp)) continue;
      if (d.type === "alce_natal") {
        const slot = REINDEER_KEYS.indexOf(d.xpTarget);
        if (game.inside || cell.boss !== "renas_natal" || d.xpEncounter !== cell.bossEncounter || slot < 0 ||
            d.netId !== cell.bossEncounter + ":" + d.xpTarget || cell.reindeer?.[slot]?.hp === 0) continue;
      }
      if (d.bossId === "capataz" && (d.bossEncounter || d.capatazSlot)) {
        const slot = CAPATAZ_KEYS.indexOf(d.capatazSlot);
        if (!d.boss || game.inside || cell.boss !== "capataz" || d.bossEncounter !== cell.bossEncounter ||
            slot < 0 || d.netId !== capatazLootKey(cell.bossEncounter, d.capatazSlot) ||
            d.maxHp !== capatazMaxHp(cell.zone) || d.hp > d.maxHp || cell.capatazes?.[slot]?.hp === 0 ||
            next.some(z => z.netId === d.netId)) continue;
      } else if (d.capatazSlot) continue;
      let z = previous.get(d.netId);
      if (d.type === "abomination" && z?.dead) continue;
      const wasNew = !z;
      if (wasNew && isSerralumeArea(cell) && Math.hypot(d.x - player.x, d.y - player.y) < Math.max(90, player.r + (d.r || 17) + 24)) continue;
      if (!z) z = makeZombie(d.x, d.y, d.type, world.cell.zone);
      const fromX = z.x, fromY = z.y;
      const previousScreams = z.screamCount || 0;
      const sameSwing = z.swingId && z.swingId === d.swingId;
      const previousTimer = z.abilT;
      const previousCast = z.castId || 0;
      if (d.weekendHordeSlot != null && (d.weekendHordeSlot !== data.weekendHordeSlot || game.inside ||
          d.weekendGroup !== expectedHordeGroup)) continue;
      if (d.meleeInterruptSeq > (z.meleeInterruptSeq || 0)) z.netMeleePending = 0;
      Object.assign(z, d);
      if (isLimitedScheduledBoss(z)) {
        z.bossFighters = Array.isArray(d.bossFighters)
          ? [...new Set(d.bossFighters.filter(uid => typeof uid === "string" && uid.length <= 64))].slice(0, 64) : [];
      }
      z.artCueAt = Number.isFinite(d.artCueAge) && d.artCueAge >= 0 && d.artCueAge < 440 ? game.time - d.artCueAge : -Infinity;
      if (!wasNew && z.bossId === "necromante" && Number.isInteger(z.castId) &&
          z.castId > previousCast && Number.isFinite(z.castAngle)) {
        spit(z, z.castAngle);
        z.castDrawUntil = game.time + 250;
      }
      if (bugBoss) {
        // A cor local determina a dificuldade; nunca confiar em atributos de
        // uma versão avançada recebida enquanto o jogador está no começo.
        z.zone = cell.zone; z.r = BOSSES[z.bossId].r; z.dmg = fmBugBossDamage(cell.zone);
        z.bossName = `${BOSSES[z.bossId].name} · ${fmBugTier(cell.zone) === "inicial" ? "Inicial" : "Avançado"}`;
        z.abilT = clamp(Number(z.abilT) || 0, 0, BUG_BOSS_ATTACKS[z.bossId].windup);
      }
      if (typeof enemyArmorForZone === "function") z.pveArmor = enemyArmorForZone(world.cell.zone, z.boss);
      if (serralumeBoss) {
        z.zone = cell.zone;
        z.reach = REAPER_REACH * 1.3;
        if (!wasNew && Math.hypot(d.x - fromX, d.y - fromY) > .12 && !z.abilT) {
          z.bossMovedAt = game.time;
        }
      }
      if ((z.bossId === "ceifador" || serralumeBoss) && z.swingId) {
        const previous = sameSwing ? previousTimer : REAPER_SWING_MS;
        z.abilT = Math.min(previous, Math.max(0, Number(z.abilT) || 0));
        if (z.abilT < previous) reaperStrike(z, previous, z.abilT);
      }
      if (isHolidayEnemy(z) && z.swingId) {
        if (d.abilT <= 0 && !sameSwing) z.holidayStrikeId = z.swingId;
        else if (sameSwing) {
          z.abilT = Math.min(previousTimer, Math.max(0, Number(d.abilT) || 0));
          if (previousTimer > 0 && z.abilT <= 0) holidayStrike(z);
        }
      }
      z.noiseUntil = now + Math.max(0, Math.min(18000, Number(d.noiseRemaining) || 0));
      if (!wasNew && ZTYPES[z.type].screams && z.screamCount > previousScreams) playCreeperScream(z);
      const skipLerp = wasNew || Math.hypot(fromX - d.x, fromY - d.y) > 140;
      z.netFromX = skipLerp ? d.x : fromX;
      z.netFromY = skipLerp ? d.y : fromY;
      z.netToX = d.x;
      z.netToY = d.y;
      z.netAt = now;
      z.netBodyX = z.netBodyY = 0;
      next.push(z);
    }
    let registeredFight = false;
    if (!game.inside && Array.isArray(data.bossCorpses)) {
      for (const c of data.bossCorpses.slice(-8)) {
        const boss = c && Object.hasOwn(BOSSES, c.bossId) && BOSSES[c.bossId];
        if (!boss || typeof c.id !== "string" || !Number.isFinite(c.x) || !Number.isFinite(c.y) ||
            !Number.isFinite(c.angle) || !Number.isFinite(c.age)) continue;
        if (boss.model && !cell.serralumeBossIds?.includes(c.bossId)) continue;
        if (!holidayEnemyActive({ bossId: c.bossId }) || ((boss.bug || boss.natal) && !c.encounter)) continue;
        const groupCorpse = c.bossId === "capataz" && CAPATAZ_KEYS.some(slot =>
          c.encounter === capatazLootKey(cell.bossEncounter, slot) && c.id === c.encounter);
        if (c.encounter != null && (typeof c.encounter !== "string" ||
            (!groupCorpse && !c.encounter.endsWith(`:${world.cell.code}:${c.bossId}`)) || !bossLootEncounterValid(c.encounter))) continue;
        const fighters = Array.isArray(c.fighters)
          ? [...new Set(c.fighters.filter(uid => typeof uid === "string" && uid.length <= 64))].slice(0, 64) : [];
        if (isLimitedScheduledBoss({ bossId: c.bossId, bossEncounter: c.encounter }) &&
            recordScheduledBossFight(c.encounter, c.id, fighters)) registeredFight = true;
        if (curCorpses().some(o => o.netId === c.id)) continue;
        curCorpses().push({ netId: c.id, x: c.x, y: c.y, ang: c.angle, w: 44, h: 44, kind: "corpse",
          table: "boss", bossId: c.bossId, bossEncounter: c.encounter, name: boss.name, zone: world.cell.zone,
          radius: boss.r, deathTime: game.time - Math.max(0, c.age), opened: false, life: Infinity, bossFighters: fighters });
      }
    }
    if (!game.inside && cell.boss === "capataz") restoreCapatazCorpses(cell);
    if (game.inside) game.inside.zombies = next;
    else {
      const hordeSlot=data.weekendHordeSlot??null;
      if(hordeSlot!=null){
        if (hordeCanReinforce(world.cell)) {
          const live = new Set(next.filter(z => z.weekendHordeSlot === hordeSlot)
            .map(z => dailyHordeEnemyIndex(z, hordeSlot, world.cell)));
          const limit = data.weekendHordeSpawnLimit;
          if (Number.isInteger(limit) && limit >= WEEKEND_HORDE_SIZE && limit <= SERRALUME_HORDE_ID_LIMIT &&
              limit % SERRALUME_HORDE_REINFORCEMENTS === 0 && limit - live.size <= dailyHordeKills(hordeSlot, world.cell).size + WEEKEND_HORDE_SIZE) {
            world.weekendHordeSpawnLimit = limit;
            mergeDailyHordeSnapshot(hordeSlot, world.cell, live, limit);
          }
        } else if(next.some(z=>z.weekendHordeSlot===hordeSlot)){
          const killed=dailyHordeKills(hordeSlot,world.cell), cleared=dailyHordeCleared(hordeSlot);
          for(let i=next.length-1;i>=0;i--)if(next[i].weekendHordeSlot===hordeSlot&&
            (cleared||killed.has(dailyHordeEnemyIndex(next[i],hordeSlot,world.cell))))next.splice(i,1);
        }else registerClearedDailyHorde(hordeSlot);
      }
      zombies = next;
      world.weekendHordeSlot = hordeSlot;
      world.weekendHordeEnemies = null;
    }
    if (!game.inside) world.pop = true; // evita recriar zumbis locais diferentes após entrar na área
    if (!game.inside && world.cell.bossEncounter && data.bossEncounter === world.cell.bossEncounter &&
        Number.isFinite(data.bossRespawnAt) && data.bossRespawnAt <= nowMs() + BOSS_RESPAWN_MS + 5000) {
      const cell = world.cell;
      const live = next.find(z => z.bossEncounter === cell.bossEncounter);
      cell.bossRespawnAt = Math.max(cell.bossRespawnAt, data.bossRespawnAt);
      if (live && isLimitedScheduledBoss(live)) cell.bossLifeId = live.netId;
      else if (cell.boss !== "capataz") cell.bossLifeId = null;
      if (cell.boss !== "capataz") cell.bossHp = live?.hp || null;
    }
    if (registeredFight) checkpoint("participação em abate de chefe registrada");
  }
  // A interpolação é apenas visual. Nunca simula IA separadamente em seguidores.
  function smoothZombies() {
    if (!isFollower()) return;
    const now = performance.now();
    for (const z of Zs()) {
      if (!Number.isFinite(z.netAt)) continue;
      const interval = !game.inside && world.weekendHordeSlot != null ? HORDE_SNAPSHOT_MS : SNAPSHOT_MS;
      const t = Math.min(1, (now - z.netAt) / interval);
      z.x = z.netFromX + (z.netToX - z.netFromX) * t + (z.netBodyX || 0);
      z.y = z.netFromY + (z.netToY - z.netFromY) * t + (z.netBodyY || 0);
    }
  }
  const BODY_CONTACT_MS = 120;
  function reportBodyContact(z) {
    const now = performance.now(), uid = id();
    if (!uid || !z.netId || isBossXpTarget(z) || !isFollower() || now - lastBodyContact < BODY_CONTACT_MS) return;
    lastBodyContact = now;
    channel.send({ type: "broadcast", event: "zombie-contact", payload: {
      uid, netId: z.netId, cx: world.cell.cx, cy: world.cell.cy, location: fmSocial.location(),
      x: player.x, y: player.y
    } }).catch(() => {});
  }
  function receiveBodyContact(event) {
    const p = event?.payload, now = performance.now();
    if (!p || !isAuthority() || !fmSocial.sameLocation(p) ||
        !Number.isFinite(p.x) || !Number.isFinite(p.y) ||
        now - (bodyContactAt.get(p.uid) ?? -Infinity) < BODY_CONTACT_MS) return;
    const peer = fmSocial.online().find(o => o.uid === p.uid && o.active !== false &&
      now - o.at < 1500 && fmSocial.sameLocation(o));
    if (!peer || Math.hypot(peer.x - p.x, peer.y - p.y) > 28) return;
    const enemies = Zs(), z = enemies.find(enemy => enemy.netId === p.netId);
    if (!z || isBossXpTarget(z) || !enemyBlocksPlayer(z) ||
        Math.hypot(z.x - p.x, z.y - p.y) > z.r + player.r + 4 ||
        !losClear(p.x, p.y, z.x, z.y)) return;
    bodyContactAt.set(p.uid, now);
    pushZombieByContact(z, p.x, p.y, clamp(9 - z.r * .18, 4, 7), enemies);
  }
  function reportHit(zombie, damage, angle, stunMs = 0, knockback = null, ranged = false) {
    if (!isFollower() || !channelReady || !channel || !zombie.netId || !holidayEnemyActive(zombie)) return false;
    const uid = id();
    if (!uid) return false;
    const payload = {
      cx: world.cell.cx, cy: world.cell.cy, location: fmSocial.location(), uid, netId: zombie.netId,
      damage: Math.max(0, Math.min(2000, Math.round(damage))),
      angle: Number.isFinite(angle) ? angle : 0,
      stunMs: Math.max(0, Math.min(1500, Number(stunMs) || 0)),
      at: Date.now()
    };
    if (ranged) payload.ranged = true;
    if (knockback) payload.knockback = knockback;
    if (isBossXpTarget(zombie) && payload.damage > 0) {
      payload.xpRequest = crypto.randomUUID();
      if (pendingBossHits.size >= 256) pendingBossHits.delete(pendingBossHits.keys().next().value);
      pendingBossHits.set(payload.xpRequest, {
        zombie, damage: payload.damage, channel, leader: leader(), deadline: performance.now() + 4000,
      });
    }
    channel.send({ type: "broadcast", event: "zombie-hit", payload }).catch(() => {});
    zombie.flash = 120;
    return true;
  }
  function receiveHit(event) {
    const p = event && event.payload;
    if (!p || !isAuthority() || !world || !Number.isFinite(p.damage) ||
        p.damage <= 0 || p.damage > 2000 || !fmSocial.sameLocation(p) || typeof p.netId !== "string") return;
    // Somente um jogador presente no setor pode atingir inimigos nesse setor.
    const shooter = fmSocial.online().find(o => o.uid === p.uid && fmSocial.sameLocation(o));
    if (!shooter) return;
    const z = Zs().find(x => x.netId === p.netId && x.hp > 0);
    if (!z || !holidayEnemyActive(z) || Math.hypot(shooter.x - z.x, shooter.y - z.y) > 1000) return;
    noteScheduledBossHit(z, p.uid);
    if (isBossXpTarget(z) && typeof p.xpRequest === "string" && p.xpRequest.length === 36) {
      channel.send({ type: "broadcast", event: "boss-hit-confirmed", payload: {
        request: p.xpRequest, uid: p.uid, leader: id(), netId: p.netId,
        cx: p.cx, cy: p.cy, location: p.location, hp: z.hp, damage: Math.min(p.damage, z.hp),
      } }).catch(() => {});
    }
    const rawKnock = p.knockback;
    const displacement = rawKnock && Number.isFinite(rawKnock.x) && Number.isFinite(rawKnock.y)
      ? attackKnockback(z, { x: clamp(rawKnock.x, -48, 48), y: clamp(rawKnock.y, -48, 48) }) : null;
    if (p.ranged === true && !isBossXpTarget(z) && z.atkT > 0 && !z.atkHit &&
        Math.hypot(shooter.x - z.x, shooter.y - z.y) <= player.r + z.r + 14) {
      z.atkT = 0; z.meleeInterruptSeq = (z.meleeInterruptSeq || 0) + 1;
    }
    z.hp -= p.damage;
    moveAfterAttack(z, displacement);
    if (z.type === "alce_natal") rememberReindeer(z);
    if (z.capatazSlot) rememberCapataz(z);
    z.flash = 110;
    if (p.stunMs > 0) z.stun = Math.max(z.stun || 0, Math.min(z.boss ? 300 : 1500, Number(p.stunMs) || 0));
    if (z.hp <= 0 && !z.dead) killZombie(z);
    else alertZombie(z);
    sendSnapshot(true);
  }
  function confirmBossHit(event) {
    const p = event?.payload;
    if (!p || !world || p.uid !== id() || !fmSocial.sameLocation(p)) return;
    const hit = pendingBossHits.get(p.request);
    if (!hit || hit.channel !== channel || hit.leader !== p.leader || hit.zombie.netId !== p.netId ||
        performance.now() > hit.deadline || !Number.isFinite(p.hp) || p.hp <= 0 || p.hp > hit.zombie.maxHp ||
        !Number.isFinite(p.damage) || p.damage <= 0 || p.damage > Math.min(hit.damage, p.hp)) return;
    pendingBossHits.delete(p.request);
    bossDamageXp(hit.zombie, p.damage, p.hp);
  }

  // O jogador que não é líder ainda pode sofrer dano ao encostar nos
  // zumbis compartilhados. A IA e as posições não são recalculadas localmente.
  function localZombieThreats(dt) {
    if (!isFollower() || game.trans || game.over || zombieTargetHidden()) return;
    for (const z of Zs()) {
      if (z.hp <= 0 || !holidayEnemyActive(z) || z.type === "abomination" || ZTYPES[z.type].screams) continue;
      if (isHolidayEnemy(z)) {
        if (z.abilT > 0) {
          z.abilT = Math.max(0, z.abilT - dt);
          if (z.abilT === 0) holidayStrike(z);
        }
        continue;
      }
      if (z.bossId === "ceifador") {
        if (z.abilT > 0) {
          const previous = z.abilT;
          z.abilT = Math.max(0, previous - dt);
          reaperStrike(z, previous, z.abilT);
        }
        continue;
      }
      z.netHitCd = Math.max(0, (z.netHitCd || 0) - dt * ZOMBIE_ATTACK_RATE);
      const touching = Math.hypot(player.x - z.x, player.y - z.y) < z.r + player.r + 3;
      if (!isBossXpTarget(z)) {
        if (z.netMeleePending > 0) {
          z.netMeleePending = Math.max(0, z.netMeleePending - dt * ZOMBIE_ATTACK_RATE);
          if (!z.netMeleePending && touching && !z.stun && losClear(z.x, z.y, player.x, player.y)) {
            damagePlayer(z.dmg); addInfection(z);
          }
        } else if (!z.netHitCd && touching && !z.stun && losClear(z.x, z.y, player.x, player.y)) {
          z.netMeleePending = ZATK_MS * ZATK_HIT;
          z.netHitCd = Math.max(z.hitDelay || 900, ZATK_MS + 150);
        }
        continue;
      }
      if (z.netHitCd > 0 || !touching) continue;
      damagePlayer(z.dmg);
      addInfection(z);
      z.netHitCd = Math.max(700, z.hitDelay || 900);
    }
  }

  function tick() {
    if (typeof fmSocial !== "undefined") fmSocial.refreshLocation();
    worldClockTick();
    if (!started || !game || !world || !channelReady) return;
    const host = leader();
    if (host !== lastLeader && isFollower()) {
      lastLeader = host;
      lastReceived = 0;
      requestSync();
    }
    if (isAuthority() && !game.hub && !game.trans) sendSnapshot(false);
    else if (isFollower()) smoothZombies();
  }
  return {
    start, tick, nowMs, clock, weatherKind, isAuthority, isFollower,
    onChannel, onChannelReady, reportHit, reportBodyContact, requestSync, localZombieThreats,
    requestRescueHorde, publishAbominationBlast,
    publishZombiesNow: () => sendSnapshot(true)
  };
})();
