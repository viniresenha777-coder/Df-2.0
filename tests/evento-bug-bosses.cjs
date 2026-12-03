const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = name => fs.readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8');
const START = Date.UTC(2026, 11, 1, 12, 7);
const END = START + 48 * 60 * 60 * 1000;
const IDS = ['wendigo_pascoa', 'hollowhop_pascoa', 'happy_halloween', 'coffin_halloween'];
const plain = value => JSON.parse(JSON.stringify(value));

async function client(now = START) {
  const clock = { now }, saved = [], hits = [];
  const row = { ativo: true, inicio: new Date(START).toISOString(), fim: new Date(END).toISOString() };
  class ClockDate extends Date { static now() { return clock.now; } }
  class Image { complete = true; naturalWidth = 1920; naturalHeight = 1920; addEventListener() {} }
  const ctx = vm.createContext({
    Date: ClockDate, Math: Object.create(Math), console, Image, crypto,
    performance: { now: () => 1000 }, document: { hidden: false, createElement: () => ({}) }, window: {},
    fmCloud: { userId: () => 'tester', socialClient: () => ({
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row }) }) }) })
    }) },
    game: { time: 1, inside: null, flashes: [], parts: [], floats: [], clicks: [], shake: 0, kills: 0, score: 0 },
    save: { bossLootClaims: {}, stats: {}, installed: [], mats: {}, vest: -1 },
    player: { x: 550, y: 500, r: 14, level: 1, fx: {}, flags: {}, thirst: 100, hp: 100, maxHp: 100, pack: [] },
    mouse: {}, zombies: [], vip: false,
    vipActive: () => ctx.vip,
    moneyMult: () => (1 + ctx.player.fx.greed / 100) * (ctx.vip ? 2 : 1),
    dropImplantIds: () => [],
    damagePlayer: damage => hits.push(damage), gainXp() {},
    checkpoint: reason => { saved.push(reason); return Promise.resolve(true); },
    sfx: { groan() {}, pickup() {}, empty() {}, kill() {} }, toast() {}, stat() {}, missionProgress() {},
    curW: () => ({ cat: 'pistols' }), isNight: () => false, rollFoodQ: () => 'comum',
    addBlood() {}, bloodSpray() {}, losClear: () => true,
  });
  const run = code => vm.runInContext(code, ctx);
  for (const name of ['config', 'util', 'evento_bug', 'items', 'world', 'combat', 'interact', 'economy']) run(source(name));
  ctx.damagePlayer = damage => hits.push(damage);
  run('player.fx = Object.fromEntries(STAT_KEYS.map(key => [key, 0])); player.fx.blueprintFind = 0; player.fx.cashFind = 0;');
  // Real client-side calendar parsing and transition, with only the DB response mocked.
  await run('fmEventoBug.refresh()');
  run('makeMap(20261113)');
  function random(values, fallback = .99) {
    let index = 0;
    ctx.Math.random = () => index < values.length ? values[index++] : (index++, fallback);
    return () => index;
  }
  function area(id = IDS[0], tier = 0) {
    ctx.bossToVisit = id; ctx.tierToVisit = tier;
    run(`var chosenCell = bossCells().find(c => c.boss === bossToVisit && c.tier === tierToVisit);
      world = { cell: chosenCell, corpses: [], obs: { query: () => [], at: () => [] }, lamps: [], pop: true };
      chosenCell.w = world; zombies = [];`);
  }
  return { ctx, run, clock, row, saved, hits, random, area };
}

test('quatro chefes adicionais por cor, sem substituir Natal ou os 60 chefes normais', async () => {
  const a = await client(START - 1), b = await client(START - 1);
  const schedule = 'JSON.stringify(bossCells().map(c => [c.code, c.boss, c.bossEncounter]))';
  const ordinary = 'JSON.stringify(bossCells().filter(c => !BOSSES[c.boss].bug).map(c => [c.code, c.boss]))';
  const before = a.run(ordinary);
  assert.equal(a.run('bossCells().filter(c => BOSSES[c.boss].bug).length'), 0);
  for (const c of [a, b]) { c.clock.now = START; c.run('syncBossSchedule()'); }
  assert.equal(a.run(ordinary), before, 'ativar no meio do ciclo preserva os encontros existentes');
  assert.equal(a.run(schedule), b.run(schedule));
  assert.equal(a.run('bossCells().filter(c => !BOSSES[c.boss].bug && !BOSSES[c.boss].natal).length'), 60);
  assert.equal(a.run('bossCells().filter(c => BOSSES[c.boss].natal).length'), 18);
  assert.equal(a.run('bossCells().filter(c => BOSSES[c.boss].bug).length'), 36);
  for (let tier = 0; tier < 9; tier++) {
    assert.deepEqual(plain(a.run(`bossCells().filter(c => c.tier === ${tier} && BOSSES[c.boss].bug).map(c => c.boss).sort()`)), IDS.slice().sort());
    assert.equal(a.run(`bossCells().filter(c => c.tier === ${tier} && BOSSES[c.boss].bug).every(c => c.op == null)`), true);
  }
  const current = a.run(schedule);
  for (const c of [a, b]) { c.clock.now += 20 * 60000; c.run('syncBossSchedule()'); }
  assert.equal(a.run(schedule), b.run(schedule));
  assert.notEqual(a.run(schedule), current);
  assert.equal(a.run('bossesOfRegion(0).some(id => BOSSES[id].bug)'), false);
});

test('vida, dano e identificação respeitam a cor; chefe normal mantém seus atributos', async () => {
  const c = await client();
  for (let tier = 0; tier < 9; tier++) for (const id of IDS) {
    c.area(id, tier);
    c.run('var z = spawnBoss(500, 500, chosenCell.zone, chosenCell.boss, chosenCell.bossEncounter)');
    assert.equal(c.run('z.maxHp'), c.run('fmBugBossHp(chosenCell.zone)'));
    assert.equal(c.run('z.dmg'), c.run('fmBugBossDamage(chosenCell.zone)'));
    assert.equal(c.run('z.bossName.endsWith(fmBugTier(chosenCell.zone) === "inicial" ? "Inicial" : "Avançado")'), true);
    assert.equal(c.run('z.pveArmor'), c.run('enemyArmorForZone(chosenCell.zone, true)'));
    if (tier < 4) assert.ok(c.run('z.maxHp <= Math.max(...bossesOfRegion(chosenCell.tier).map(id => regionalBossHp(id, chosenCell.tier)))'));
  }
  c.run('z = spawnBoss(500, 500, 0, "acougueiro");');
  assert.equal(c.run('z.maxHp'), c.run('regionalBossHp("acougueiro", 0)'));
  assert.equal(c.run('z.dmg'), c.run('22 * REGIONS[0].dmg * .6'));
  assert.equal(c.run('isHolidayEnemy(z)'), false);
});

test('chance fixa de 25%, material temático separado por faixa e um equipamento nos outros 75%', async () => {
  const c = await client();
  for (const vip of [false, true]) for (const id of IDS) for (const tier of [0, 1, 2, 3, 4, 8]) {
    c.ctx.vip = vip;
    c.run('player.fx.hunter = 700; player.fx.armorFind = 700; player.fx.miscFind = 700; player.fx.bossRare = 700;');
    c.ctx.testId = id; c.ctx.testTier = tier;
    c.random([.249999]);
    const loot = plain(c.run('bossLoot(testId, testTier * REGION_ROWS)'));
    assert.deepEqual(loot, [{ type: 'mat', id: (id.endsWith('halloween') ? 'horror_cup_' : 'pumpkin_head_') + (tier < 4 ? 'inicial' : 'avancado'), amt: 1 }]);
    c.random([.25, .99]);
    const fallback = plain(c.run('bossLoot(testId, testTier * REGION_ROWS)'));
    assert.equal(fallback.length, 1);
    assert.equal(fallback[0].type, 'vest');
    const maxVest = c.run('Math.min(VESTS.filter(v => v.price).length - 1, 1 + testTier)');
    assert.equal(c.run(`VESTS.map((v,i) => i).filter(i => VESTS[i].price).indexOf(${fallback[0].idx})`) <= maxVest, true);
  }
  c.ctx.vip = false;
  for (const tier of [0, 1, 2, 3]) {
    c.ctx.testTier = tier;
    c.random([.25, .2], .99999);
    const loot = plain(c.run('bossLoot("wendigo_pascoa", testTier * REGION_ROWS)'));
    assert.equal(loot.length, 1);
    assert.equal(loot[0].type, 'weapon');
    c.ctx.weaponId = loot[0].inst.id;
    assert.equal(c.run('WDEF[weaponId].rar < 4 && !WDEF[weaponId].craftOnly && !WDEF[weaponId].eventOnly'), true);
  }
  c.random([.99]);
  assert.equal(c.run('bossLoot("acougueiro", 0).some(e => e.type === "mat" && /horror_cup|pumpkin_head/.test(e.id))'), false);
});

test('sorteio preparado persiste antes de abrir: reconexão e respawn não oferecem outra tentativa', async () => {
  for (const success of [true, false]) {
    const c = await client(); c.area();
    c.run('var corpse = { table: "boss", kind: "corpse", name: "Wendigo", zone: chosenCell.zone, bossId: chosenCell.boss, bossEncounter: chosenCell.bossEncounter };');
    c.random([success ? .1 : .8, .99]);
    const first = plain(c.run('spotLootPrepared(corpse)'));
    assert.equal(first[0].type, success ? 'mat' : 'vest');
    assert.ok(c.saved.includes('drop do Evento Bug reservado'));
    const calls = c.random([], .1);
    c.run('save.bossLootClaims = JSON.parse(JSON.stringify(save.bossLootClaims)); corpse = {...corpse}; delete corpse.preparedLoot; delete corpse.preparedAt;');
    assert.deepEqual(plain(c.run('spotLootPrepared(corpse)')), first);
    c.run('openSpot(corpse)');
    assert.deepEqual(plain(c.ctx.game.found), first);
    assert.equal(calls(), 0, 'resultado sem material também é reservado');
    c.run('save.bossLootClaims[chosenCell.bossEncounter] = []; corpse = {...corpse, opened:false};');
    assert.deepEqual(plain(c.run('spotLootPrepared(corpse)')), []);
    assert.equal(calls(), 0);
  }
});

test('encerramento exato remove chefes/corpos/busca/loot pendente e preserva itens já recebidos', async () => {
  const c = await client(END - 1); c.area('happy_halloween');
  c.run(`var encounter = chosenCell.bossEncounter;
    var dead = { table:'boss', bossId:chosenCell.boss, bossEncounter:encounter, zone:chosenCell.zone };
    world.corpses.push(dead); zombies.push({bossId:chosenCell.boss,bossEncounter:encounter,hp:1}, {type:'walker',hp:1});
    game.found = [{type:'mat',id:'horror_cup_inicial',amt:1}]; game.foundSpot = dead; game.search = {spot:dead};
    save.mats.horror_cup_inicial = 5; var death = { boss:true,bossId:chosenCell.boss,hp:0,dead:false };
    var oldCycle = MAP.bossCycle;`);
  assert.equal(c.run('bossLootEncounterValid(encounter)'), true);
  c.clock.now = END;
  c.run('syncBossSchedule(); killZombie(death)');
  assert.equal(c.run('MAP.bossCycle === oldCycle'), true, 'encerra dentro do ciclo de 20 minutos');
  assert.equal(c.run('bossCells().some(c => BOSSES[c.boss].bug || BOSSES[c.boss].natal)'), false);
  assert.equal(c.run('world.corpses.length'), 0);
  assert.equal(c.run('zombies.length'), 1);
  assert.equal(c.run('zombies[0].type'), 'walker');
  assert.equal(c.ctx.game.search, null);
  assert.equal(c.ctx.game.found, null);
  assert.equal(c.ctx.game.kills, 0, 'morte após o encerramento não paga recompensa');
  assert.equal(c.ctx.save.mats.horror_cup_inicial, 5);
  assert.equal(c.run('bossLootEncounterValid(encounter)'), false);
  assert.deepEqual(plain(c.run('spotLootPrepared(dead)')), []);
  assert.deepEqual(plain(c.run('bossLoot("happy_halloween", 0)')), []);
  assert.deepEqual(plain(c.run('bossLoot("santa_natal", 0)')), []);
  assert.deepEqual(plain(c.run('natalBoxLoot(0)')), []);
});

test('golpes são frontais, anunciados, evitáveis e aplicados uma vez por animação', async () => {
  const c = await client();
  for (const id of IDS) {
    c.area(id); c.ctx.player.x = 550; c.ctx.player.y = 500;
    c.run('var z = spawnBoss(500,500,chosenCell.zone,chosenCell.boss,chosenCell.bossEncounter); z.abil=0; bossAbility(z,50,16,1);');
    assert.equal(c.run('z.abilT'), c.run('BUG_BOSS_ATTACKS[z.bossId].windup'));
    const before = c.hits.length;
    c.run('bossAbility(z,50,z.abilT,1); holidayStrike(z);');
    assert.equal(c.hits.length, before + 1);
    c.run('z.abil=0; bossAbility(z,50,16,1); player.x=750; bossAbility(z,250,z.abilT,1);');
    assert.equal(c.hits.length, before + 1, 'sair do alcance evita o golpe');
    c.run('player.x=550; z.abil=0; bossAbility(z,50,16,1); player.x=450; bossAbility(z,50,z.abilT,1);');
    assert.equal(c.hits.length, before + 1, 'atrás do chefe fica fora do arco');
  }
  c.run('player.x=550; z.abil=0; bossAbility(z,50,16,1)');
  const before = c.hits.length;
  c.clock.now = END;
  c.run('bossAbility(z,50,z.abilT,1); holidayStrike(z)');
  assert.equal(c.hits.length, before);
});

test('cashFind dobra a chance normalizada após sede sem alterar quantia ou sequência sem bônus', async () => {
  const c = await client();
  c.run('player.fx.hunter = -100; player.fx.armorFind = -100;');
  for (const thirst of [100, 30]) {
    c.ctx.player.thirst = thirst;
    const p = c.run(`(() => {
      let total = ['cash','food','water','med','ammo','anti'].reduce((sum,k) => sum + (REGULAR_LOOT[k]?.[0] || 0), REGULAR_LOOT.mat);
      if (player.thirst < 50) { const w=REGULAR_LOOT.water[0], chance=w/total*1.35; total=total-w+(total-w)*chance/(1-chance); }
      return REGULAR_LOOT.cash[0]/total;
    })()`);
    let baseAmount;
    for (const bonus of [0, 100]) {
      c.ctx.player.fx.cashFind = bonus;
      const threshold = p * (1 + bonus / 100);
      c.random([.999, threshold - 1e-9, .5]);
      const found = plain(c.run('rollRegularLoot(0,1)[0]'));
      assert.equal(found.type, 'cash');
      if (bonus === 0) baseAmount = found.amt;
      else assert.equal(found.amt, baseAmount);
      c.random([.999, threshold + 1e-9, .5]);
      assert.notEqual(c.run('rollRegularLoot(0,1)[0].type'), 'cash');
    }
  }
  delete c.ctx.player.fx.cashFind;
  let calls = c.random([.999, 0, .5]);
  const absent = plain(c.run('rollRegularLoot(0,1)')), count = calls();
  c.ctx.player.fx.cashFind = 0;
  calls = c.random([.999, 0, .5]);
  assert.deepEqual(plain(c.run('rollRegularLoot(0,1)')), absent);
  assert.equal(calls(), count);
  c.run('TABLES.test_cash={cash:[.2,20,20]}; MAT_CHANCE.test_cash=0;');
  for (const bonus of [0, 100]) {
    c.ctx.player.fx.cashFind = bonus;
    c.random([.2 * (1 + bonus/100) - 1e-9, .5]);
    assert.deepEqual(plain(c.run('rollLootFull("test_cash",0)')), [{type:'cash',amt:20}]);
    c.random([.2 * (1 + bonus/100)]);
    assert.deepEqual(plain(c.run('rollLootFull("test_cash",0)')), []);
  }
});

test('blueprintFind aumenta apenas blueprints, sem multiplicar materiais genéricos', async () => {
  const c = await client();
  const base = c.run('Object.values(MATS).filter(m => m.blueprint).reduce((sum,m) => sum+m.chance,0)');
  assert.ok(base > 0);
  c.ctx.player.fx.blueprintFind = 0; c.random([base * 1.10]);
  assert.equal(c.run('blueprintDrop("comum",4*REGION_ROWS).length'), 0);
  c.ctx.player.fx.blueprintFind = 15; c.random([base * 1.10]);
  assert.equal(c.run('blueprintDrop("comum",4*REGION_ROWS).length'), 1);
  assert.equal(c.run('miscLootMult()'), 1);
  c.random([.015001]);
  assert.equal(c.run('implantPartsDrop("comum",{weapon:.1},4*REGION_ROWS).length'), 0);
  c.ctx.player.fx.blueprintFind = 0; c.random([.015001]);
  assert.equal(c.run('implantPartsDrop("comum",{weapon:.1},4*REGION_ROWS).length'), 0);
});

test('rede sincroniza os novos IDs, valida encontro/cor e não repete golpes ou reintroduz chefes expirados', async () => {
  const c = await client(); c.area('happy_halloween');
  const callbacks = {}, sent = [];
  c.ctx.mockChannel = {
    on(_type, filter, fn) { callbacks[filter.event] = fn; return this; },
    send(message) { sent.push(message); return Promise.resolve(); }
  };
  c.run(`var peer={uid:'leader',since:1,active:true,at:performance.now(),x:550,y:500,
      location:'street',cx:chosenCell.cx,cy:chosenCell.cy};
    var fmSocial={online:()=>[peer],mySectorSince:()=>2,location:()=>'street',
      sameLocation:p=>p.location==='street' && p.cx===world.cell.cx && p.cy===world.cell.cy};`);
  c.run(source('shared_world'));
  c.run('fmWorld.onChannel(mockChannel); fmWorld.onChannelReady(mockChannel)');
  const zombie = plain(c.run(`({...spawnBoss(500,500,chosenCell.zone,chosenCell.boss,chosenCell.bossEncounter),
    netId:'bug-boss',state:'chase',angle:0,swingId:1,abilT:800,dmg:999999,zone:999})`));
  c.run('zombies=[]');
  const data = { ...plain(c.run('({cx:chosenCell.cx,cy:chosenCell.cy})')), location:'street',host:'leader',stream:'event',seq:1,
    zombies:[zombie], bossCorpses:[] };
  callbacks.zombies({ payload: data });
  assert.equal(c.run('zombies.length'), 1);
  assert.equal(c.run('zombies[0].zone'), c.run('chosenCell.zone'));
  assert.equal(c.run('zombies[0].dmg'), c.run('fmBugBossDamage(chosenCell.zone)'));
  c.run('fmWorld.localZombieThreats(800)');
  assert.equal(c.hits.length, 1);
  callbacks.zombies({ payload: {...data,seq:2} });
  c.run('fmWorld.localZombieThreats(800)');
  assert.equal(c.hits.length, 1);
  const invalid = [ {...zombie,netId:'unknown',bossId:'inventado'}, {...zombie,netId:'wrong',bossId:'coffin_halloween'},
    {...zombie,netId:'strong',maxHp:c.run('fmBugBossHp(8*REGION_ROWS)')}, {...zombie,netId:'no-key',bossEncounter:null} ];
  callbacks.zombies({ payload: {...data,seq:3,zombies:invalid} });
  assert.equal(c.run('zombies.length'), 0);
  const corpse = { id:'dead-bug',bossId:zombie.bossId,encounter:zombie.bossEncounter,x:478,y:478,angle:0,age:10 };
  callbacks.zombies({ payload: {...data,seq:4,zombies:[],bossCorpses:[corpse]} });
  assert.equal(c.run('world.corpses.length'), 1);
  c.clock.now = END;
  c.run('world.corpses=[]');
  callbacks.zombies({ payload: {...data,seq:5,bossCorpses:[corpse]} });
  assert.equal(c.run('zombies.length'), 0);
  assert.equal(c.run('world.corpses.length'), 0);
  assert.equal(c.run('fmWorld.reportHit({netId:"late",bossId:"happy_halloween"},100,0)'), false);
});

test('atlas usa oito direções, repouso/passos/golpe distintos e frame morto no pivô comum', async () => {
  const c = await client(); c.area();
  const draws = [];
  c.ctx.ctx = new Proxy({ globalAlpha:1, drawImage:(...args)=>draws.push(args),
    createRadialGradient:()=>({addColorStop(){}}) }, {get:(obj,key)=>key in obj?obj[key]:()=>{}});
  Object.assign(c.ctx, { ellipse() {}, circle() {}, txt() {}, drawZombieFx() {} });
  c.run(source('render_extra'));
  c.run('var z=spawnBoss(500,500,chosenCell.zone,chosenCell.boss,chosenCell.bossEncounter); z.angle=0; z.abilT=0;');
  assert.equal(c.run('bugBossFacing(0)'), 0);
  assert.equal(c.run('bugBossFacing(-Math.PI/2)'), 2);
  assert.equal(c.run('bugBossFrame(z,z.r*4.8)'), 0);
  c.run('z.x+=6');
  assert.ok(c.run('bugBossFrame(z,z.r*4.8)') >= 1);
  c.run('z.abilT=700'); assert.equal(c.run('bugBossFrame(z,z.r*4.8)'), 5);
  c.run('z.abilT=1'); assert.equal(c.run('bugBossFrame(z,z.r*4.8)'), 6);
  c.run('drawBugBoss(z)');
  const living = draws.at(-1);
  assert.equal(living[1], 6*240);
  c.run('drawBugCorpse({bossId:z.bossId,x:z.x-22,y:z.y-22,w:44,h:44,radius:z.r,ang:z.angle})');
  const dead = draws.at(-1);
  assert.equal(dead[1], 7*240);
  assert.deepEqual(dead.slice(5), living.slice(5), 'o centro no chão não muda ao morrer');
  c.run('BUG_BOSS_SPRITES.wendigo.complete=false; drawBugBoss(z)');
  assert.equal(draws.length, 2, 'fallback funciona antes de a imagem carregar');
});

test('Shotgun Sweet permanece exclusiva da loja de créditos até no sorteio épico de chefes', async () => {
  const c = await client();
  assert.equal(c.run('WDEF.dose.credits'), 750);
  // Sempre escolha a Sweet se algum sorteio oferecer essa arma.
  c.run('pick = list => list.find(item => item.id === "dose") || list[0]');
  for (let min = 0; min <= 3; min++) {
    for (let max = 3; max <= 4; max++) {
      assert.notEqual(c.run('weaponBetween(' + min + ',' + max + ')'), 'dose');
    }
  }
  c.run('rollRarity = () => 3');
  for (let region = 0; region < 9; region++) {
    assert.notEqual(c.run('randomWeaponDrop(' + region + '*REGION_ROWS, 0)'), 'dose');
  }
  assert.notEqual(c.run('replaceRetiredLootWeapons([{type:"weapon",inst:newInst("dose")}])[0].inst.id'), 'dose');
});
