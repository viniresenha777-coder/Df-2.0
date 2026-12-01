const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = name => fs.readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8');
const START = Date.UTC(2026, 11, 1, 12, 7);
const END = START + 48 * 60 * 60 * 1000;
const plain = value => JSON.parse(JSON.stringify(value));

async function client(missions = true, now = START) {
  const clock = { now }, hits = [], messages = [], checkpoints = [];
  const row = { ativo: true, inicio: new Date(START).toISOString(), fim: new Date(END).toISOString(), tem_missao: missions };
  class ClockDate extends Date { static now() { return clock.now; } }
  class Image { complete = true; naturalWidth = 1920; naturalHeight = 1920; addEventListener() {} }
  const ctx = vm.createContext({
    Date: ClockDate, Math: Object.create(Math), console, Image, crypto,
    performance: { now: () => 1000 }, document: { hidden: false, createElement: () => ({}) }, window: {},
    fmCloud: { userId: () => 'tester', socialClient: () => ({
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row }) }) }) })
    }) },
    game: { time: 1, inside: null, flashes: [], parts: [], floats: [], clicks: [], groundDrops: [],
      shake: 0, kills: 0, score: 0, money: 2000000, ctab: 0, ccur: 0 },
    save: { bossLootClaims: {}, stats: {}, installed: [{ id: 'ovo_pesadelo_avancado', alloc: {} }],
      mats: {}, vault: [], vest: -1, vestsOwned: [] },
    player: { x: 550, y: 500, r: 14, level: 200, fx: {}, flags: {}, thirst: 100,
      hp: 100, maxHp: 100, pack: [], bag: [], slots: [null, null, null] },
    mouse: {}, zombies: [], vipActive: () => false,
    moneyMult: () => 1, dropImplantIds: () => [], damagePlayer: damage => hits.push(damage), gainXp() {},
    checkpoint: reason => { checkpoints.push(reason); return Promise.resolve(true); },
    sfx: { groan() {}, pickup() {}, empty() {}, kill() {}, level() {} },
    toast: message => messages.push(message), stat() {}, missionProgress() {}, logMoney() {},
    newImplant: id => ({ id, alloc: {} }), bankMoney: value => '$' + value,
    curW: () => ({ cat: 'pistols' }), isNight: () => false, rollFoodQ: () => 'comum',
    addBlood() {}, bloodSpray() {}, losClear: () => true,
  });
  const run = code => vm.runInContext(code, ctx);
  for (const name of ['config', 'util', 'evento_bug', 'items', 'world', 'combat', 'interact', 'economy', 'inventory']) run(source(name));
  ctx.damagePlayer = damage => hits.push(damage);
  run('player.fx = Object.fromEntries(STAT_KEYS.map(key => [key, 0]));');
  await run('fmEventoBug.refresh()');
  run('makeMap(20261113)');
  const refresh = () => run('fmEventoBug.refresh()');
  function area() {
    run(`var chosenCell = bossCells().find(c => c.boss === 'happy_halloween' && c.tier === 0);
      world = { cell: chosenCell, corpses: [], obs: { query: () => [], at: () => [] }, lamps: [], pop: true };
      chosenCell.w = world; zombies = [];`);
  }
  function supply(tier) {
    ctx.recipeTier = tier;
    run(`game.ccur = RECIPES.findIndex(r => r.bugTier === recipeTier);
      player.pack = Object.entries(RECIPES[game.ccur].mats).map(([id, qty]) => ({ kind:'mat', id, qty }));`);
  }
  return { ctx, run, row, clock, hits, messages, checkpoints, refresh, area, supply,
    json: code => plain(run(code)) };
}

test('Não desativa apenas missões novas e mantém bônus, Natal e chefes normais', async () => {
  const c = await client(false);
  assert.equal(c.run('fmBugActive()'), true);
  assert.equal(c.run('fmBugMissionsActive()'), false);
  assert.equal(c.run('bossCells().filter(c => BOSSES[c.boss].bug).length'), 0);
  assert.equal(c.run('bossCells().filter(c => BOSSES[c.boss].natal).length'), 18);
  assert.equal(c.run('bossCells().filter(c => !BOSSES[c.boss].bug && !BOSSES[c.boss].natal).length'), 60);
  assert.equal(c.run('fmHolidayBonus().exp'), 250);
  assert.equal(c.run('craftRecipeIndexes().filter(i => RECIPES[i].bugTier).length'), 0);
  assert.equal(c.run('craftRecipeAvailable(RECIPES.find(r => r.implant === "implante_natal"))'), true);
});

test('trocar Sim por Não limpa missão no mesmo ciclo e preserva os itens já adquiridos', async () => {
  const c = await client(); c.area();
  c.run(`var encounter = chosenCell.bossEncounter, cycle = MAP.bossCycle;
    var corpse = {table:'boss',bossId:chosenCell.boss,bossEncounter:encounter,zone:chosenCell.zone};
    world.corpses.push(corpse);
    zombies.push({bossId:chosenCell.boss,bossEncounter:encounter,hp:1},{type:'walker',hp:1});
    game.found = [{type:'mat',id:'horror_cup_inicial',amt:1}]; game.foundSpot = corpse; game.search = {spot:corpse};
    save.mats.horror_cup_inicial = 5; player.bag.push({id:'ovo_pesadelo_inicial',alloc:{}});`);
  const owned = c.json('[save.mats, save.installed, player.bag]');
  c.row.tem_missao = false;
  await c.refresh();
  assert.equal(c.run('MAP.bossCycle'), c.run('cycle'));
  assert.equal(c.run('bossCells().filter(c => BOSSES[c.boss].bug).length'), 0);
  assert.equal(c.run('world.corpses.length'), 0);
  assert.equal(c.run('zombies.length'), 1);
  assert.equal(c.run('zombies[0].type'), 'walker');
  assert.equal(c.ctx.game.search, null);
  assert.equal(c.ctx.game.found, null);
  assert.equal(c.run('bossLootEncounterValid(encounter)'), false);
  assert.deepEqual(c.json('[save.mats, save.installed, player.bag]'), owned);
  assert.equal(c.run('fmHolidayBonus().exp'), 250);
  c.row.tem_missao = true;
  await c.refresh();
  assert.equal(c.run('bossCells().filter(c => BOSSES[c.boss].bug).length'), 36);
  assert.equal(c.run('MAP.bossCycle'), c.run('cycle'));
});

test('Não bloqueia morte atrasada, golpe, criação de chefe e saque reservado', async () => {
  const c = await client(); c.area();
  c.run(`var z = spawnBoss(500,500,chosenCell.zone,chosenCell.boss,chosenCell.bossEncounter);
    z.angle=0; z.swingId=1;
    var corpse = {table:'boss',bossId:z.bossId,bossEncounter:z.bossEncounter,zone:chosenCell.zone};
    save.bossLootClaims[z.bossEncounter] = [{type:'mat',id:'horror_cup_inicial',amt:1}];`);
  c.row.tem_missao = false;
  await c.refresh();
  c.run('holidayStrike(z); hurt(z,100,0); killZombie(z);');
  assert.equal(c.hits.length, 0);
  assert.equal(c.ctx.game.kills, 0);
  assert.equal(c.run('spawnBoss(500,500,0,"happy_halloween")'), null);
  assert.deepEqual(c.json('bossLoot("happy_halloween",0)'), []);
  assert.deepEqual(c.json('spotLootPrepared(corpse)'), []);
  c.run('game.found=[{type:"cash",amt:1000}]; game.foundSpot=corpse; acceptFound()');
  assert.equal(c.ctx.game.money, 2000000);
  assert.equal(c.ctx.game.found, null);
});

test('receitas desaparecem e Enter pendente não consome recursos nem fabrica outro item', async () => {
  const c = await client(); c.supply('inicial');
  const before = c.json('[game.money, player.pack, player.bag]');
  const selected = c.ctx.game.ccur;
  c.row.tem_missao = false;
  await c.refresh();
  assert.equal(c.run('craftRecipeIndexes().includes(game.ccur)'), false);
  assert.equal(c.run('craftRecipeIndexes().length'), c.run('RECIPES.length - 2'));
  c.run('craftRecipe()');
  assert.deepEqual(c.json('[game.money, player.pack, player.bag]'), before);
  assert.equal(c.ctx.game.ccur, selected);
  assert.match(c.messages.at(-1), /desativadas/);
  c.run('game.ccur=RECIPES.findIndex(r => r.bugTier)-1; craftKey("arrowdown")');
  assert.equal(c.run('RECIPES[game.ccur].implant'), 'eye_of_zeus');
  c.run('craftKey("arrowup")');
  assert.equal(c.run('RECIPES[game.ccur].implant'), 'implante_natal');
});

test('Sim permite fabricar com materiais guardados após o evento, sem religar chefes', async () => {
  const c = await client(true, END); c.supply('avancado');
  assert.equal(c.run('fmBugMissionsEnabled()'), true);
  assert.equal(c.run('fmBugMissionsActive()'), false);
  c.run('craftRecipe()');
  assert.equal(c.ctx.game.money, 0);
  assert.deepEqual(c.json('player.bag.map(i => i.id)'), ['ovo_pesadelo_avancado']);
  assert.equal(c.run('bossCells().some(c => BOSSES[c.boss].bug)'), false);
  assert.equal(c.checkpoints.at(-1), 'fabricação de implante');
});

test('pacotes de rede antigos não reintroduzem chefes, cadáveres ou dano quando Não', async () => {
  const c = await client(); c.area();
  const callbacks = {};
  c.ctx.mockChannel = {
    on(_type, filter, fn) { callbacks[filter.event] = fn; return this; },
    send() { return Promise.resolve(); }
  };
  c.run(`var peer={uid:'leader',since:1,active:true,at:performance.now(),x:550,y:500,
    location:'street',cx:chosenCell.cx,cy:chosenCell.cy};
    var fmSocial={online:()=>[peer],mySectorSince:()=>2,location:()=>'street',
      sameLocation:p=>p.location==='street' && p.cx===world.cell.cx && p.cy===world.cell.cy};`);
  c.run(source('shared_world'));
  c.run('fmWorld.onChannel(mockChannel); fmWorld.onChannelReady(mockChannel)');
  const zombie = c.json(`({...spawnBoss(500,500,chosenCell.zone,chosenCell.boss,chosenCell.bossEncounter),
    netId:'bug-boss',state:'chase',angle:0,swingId:1,abilT:800})`);
  const corpse = { id:'dead-bug',bossId:zombie.bossId,encounter:zombie.bossEncounter,x:478,y:478,angle:0,age:10 };
  const data = { ...c.json('({cx:chosenCell.cx,cy:chosenCell.cy})'), location:'street',host:'leader',stream:'event',seq:1,
    zombies:[zombie],bossCorpses:[corpse] };
  c.run('zombies=[]');
  callbacks.zombies({payload:data});
  assert.equal(c.run('zombies.length'), 1);
  assert.equal(c.run('world.corpses.length'), 1);
  c.row.tem_missao = false;
  await c.refresh();
  callbacks.zombies({payload:{...data,seq:2}});
  c.run('fmWorld.localZombieThreats(800)');
  assert.equal(c.run('zombies.length'), 0);
  assert.equal(c.run('world.corpses.length'), 0);
  assert.equal(c.hits.length, 0);
  assert.equal(c.run('fmWorld.reportHit({netId:"late",bossId:"happy_halloween"},100,0)'), false);
});
