const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = name => readFileSync(resolve(__dirname, '../js', name + '.js'), 'utf8');
const initial = 'ovo_pesadelo_inicial';
const advanced = 'ovo_pesadelo_avancado';

function gameContext() {
  class ImageStub {
    complete = false;
    naturalWidth = 0;
    naturalHeight = 0;
    addEventListener() {}
  }
  const context = vm.createContext({
    console, Math: Object.create(Math), Image: ImageStub,
    performance: { now: () => 1000 }, window: {},
    document: { createElement: () => ({ width: 0, height: 0 }) },
  });
  const run = code => vm.runInContext(code, context);
  for (const name of ['config', 'util', 'items', 'save', 'character', 'inventory']) run(source(name));
  run(source('render_extra').match(/function sgn\(v\) \{[^\n]+\}/)[0]);
  run(`
    var player = { level: 200, attrs: defaultAttrs(), bag: [], pack: [], slots: [null, null, null],
      hp: 25, maxHp: 25, flags: {}, fx: { craftDisc: 0 }, x: 100, y: 100 };
    var game = { money: 2000000, ccur: 0, clicks: [], inside: { safe: true }, groundDrops: [] };
    var world = { cell: { cx: 3, cy: 15 } };
    var messages = [], checkpoints = [], labels = [], saved = null, snapshots = [], eventActive = true;
    var holidayBonus = {}, fmGifts = { ready: () => true }, mouse = { x: -1, y: -1 };
    var sfx = { empty() {}, pickup() {}, level() {} }, NATIVE = false;
    var CLOTHING_BY_ID = {}, CREDIT_CLOTHING = {}, CLOTHING_KINDS = [];
    var MISSION_ACTIVE_LIMIT = 5, MISSION_DAILY_LIMIT = 15, BOSS_CLAIM_KEY = /^.*$/;
    function storeGet() { return saved; }
    function storeWrite(value) { snapshots.push(JSON.parse(value)); return Promise.resolve(); }
    function checkpoint(reason) { save.run = { v: 1, p: { bag: player.bag }, g: { money: game.money } }; checkpoints.push(reason); persist(); }
    function toast(message) { messages.push(message); }
    function stat() {}
    function logMoney() {}
    function bankMoney(value) { return '$' + value.toLocaleString('pt-BR'); }
    function prof() { return null; }
    function fmHolidayBonus() { return holidayBonus; }
    function fmBugActive() { return eventActive; }
    function fmNatalActive() { return eventActive; }
    function bossLootEncounterValid(key) { return eventActive && key === 'bug-encounter'; }
    function packUsed() { return player.pack.length; }
    function fmBackpackBase() { return 30; }
    function fmBackpackEquipped() { return null; }
    function clothingClean() { return {}; }
    function clothingOwned() { return true; }
    function txt(value, x, y, size, color) { labels.push({ value, color }); }
    function itemSpot() {}
    function drawEntryIcon() {}
    function setRecipe(tier) { game.ccur = RECIPES.findIndex(r => r.bugTier === tier); }
    function supplyRecipe(tier) { setRecipe(tier); player.pack = Object.entries(RECIPES[game.ccur].mats).map(([id,qty]) => ({kind:'mat',id,qty})); }
    save.run = { v: 1, p: { bag: player.bag } };
    BOSSES.test_bug = { bug: true };
  `);
  return { run, json: expression => JSON.parse(run('JSON.stringify(' + expression + ')')), context };
}

test('Ovo do Pesadelo tem metade exata dos atributos no Inicial e raridade própria', () => {
  const { run, json } = gameContext();
  const fx = { agility: -25, firepower: -20, hunter: 70, armorFind: 70, blueprintFind: 15, cashFind: 100 };
  assert.deepEqual(json(`IMP.${advanced}.fx`), fx);
  assert.deepEqual(json(`IMP.${initial}.fx`), Object.fromEntries(Object.entries(fx).map(([k, v]) => [k, v / 2])));
  for (const id of [initial, advanced]) {
    assert.equal(run(`IMP.${id}.family`), 'ovo_pesadelo');
    assert.equal(run(`IMP.${id}.event && IMP.${id}.craftOnly`), true);
    assert.equal(run(`Boolean(IMP.${id}.noTrade)`), false);
    assert.deepEqual(json(`implantRarity(newImplant('${id}'))`), { name: 'Especial', color: '#ff4141' });
    assert.equal(run(`dropImplantIds().includes('${id}') || makeStock().some(i => i.id === '${id}')`), false);
    assert.equal(run(`IMP_IDS.filter(id => IMP[id].kind === 2 && !IMP[id].mimic && !IMP[id].event && !IMP[id].tier).includes('${id}')`), false);
  }
  assert.equal(run('SPECIAL_RARITY.color'), '#ff574a');
  assert.equal(run('STAT_KEYS.includes("blueprintFind") && STAT_KEYS.includes("cashFind")'), true);
  assert.match(run(`implantDesc(newImplant('${initial}'))`), /-12\.5%.*\+7\.5% chance de achar blueprints/);
});

test('materiais distinguem a origem e o tier, e receitas mantêm o custo integral', () => {
  const { run, json } = gameContext();
  for (const tier of ['inicial', 'avancado']) {
    run(`setRecipe('${tier}')`);
    assert.equal(run('RECIPES[game.ccur].money'), 2000000);
    assert.deepEqual(json('RECIPES[game.ccur].mats'), {
      interface_implante: 6, bateria_implante: 1, placa_circuito: 5,
      ['horror_cup_' + tier]: 5, ['pumpkin_head_' + tier]: 5,
    });
    assert.equal(run(`MATS.horror_cup_${tier}.eventTheme`), 'halloween');
    assert.equal(run(`MATS.pumpkin_head_${tier}.eventTheme`), 'pascoa');
    assert.equal(run(`MATS.pumpkin_head_${tier}.art`), 'img/mats/pumpkin_head.png');
  }
});

test('craft avançado recusa materiais iniciais sem cobrar e aceita os materiais corretos', () => {
  const { run, json } = gameContext();
  run("supplyRecipe('inicial'); setRecipe('avancado')");
  const before = json('[game.money, player.pack, player.bag]');
  run('craftRecipe()');
  assert.deepEqual(json('[game.money, player.pack, player.bag]'), before);
  assert.equal(run('messages.at(-1)'), 'Faltam materiais');
  run("supplyRecipe('avancado'); craftRecipe()");
  assert.equal(run('game.money'), 0);
  assert.deepEqual(json('player.pack'), []);
  assert.deepEqual(json('player.bag.map(i => i.id)'), [advanced]);
  assert.equal(run('snapshots.at(-1).run.p.bag[0].id'), advanced);
});

test('craft inicial custa dois milhões, permanece disponível após o evento e respeita desconto padrão', () => {
  const { run, json } = gameContext();
  run("eventActive = false; supplyRecipe('inicial'); craftRecipe()");
  assert.equal(run('game.money'), 0);
  assert.deepEqual(json('player.bag.map(i => i.id)'), [initial]);
  run("game.money = 2000000; player.fx.craftDisc = 25; supplyRecipe('avancado'); craftRecipe()");
  assert.equal(run('game.money'), 500000);
  assert.equal(run('player.bag.length'), 2);
});

test('instalação e presets recusam variantes e cópias da mesma família sem alterar a posse', () => {
  const { run, json } = gameContext();
  run(`save.installed = [newImplant('${initial}')]; player.bag = [newImplant('${advanced}'), newImplant('${initial}')];`);
  assert.match(run(`installBlock(newImplant('${advanced}'))`), /apenas um Ovo/);
  assert.match(run(`installBlock(newImplant('${initial}'))`), /apenas um Ovo/);
  assert.equal(run('installBlock(newImplant("x_hyper"))'), null);
  run(`save.implantPresets = [{ name:'inválido', slots:[newImplant('${initial}'), newImplant('${advanced}')] }];`);
  const before = json('[save.installed, player.bag]');
  assert.equal(run("implantPresetApply('inválido')"), false);
  assert.deepEqual(json('[save.installed, player.bag]'), before);
  run(`save.implantPresets = [{ name:'avançado', slots:[newImplant('${advanced}')] }];`);
  assert.equal(run("implantPresetApply('avançado')"), true);
  assert.deepEqual(json('save.installed.map(i => i.id)'), [advanced]);
  assert.deepEqual(json('player.bag.map(i => i.id)'), [initial, initial]);
  assert.equal(run('player.fx.cashFind'), 100);
  assert.equal(run('player.fx.greed'), 0);
  assert.equal(run('player.fx.miscBlueprintFind'), 0);
});

test('recálculo corrige combinação incompatível, preserva os exemplares e não acumula efeitos', () => {
  const { run, json } = gameContext();
  run(`var first = newImplant('${initial}'), second = {...newImplant('${advanced}'), marker:'original'};
    save.installed = [first, second, {...newImplant('${initial}'), tokenBound:true}]; recalcImplants();`);
  assert.deepEqual(json('save.installed.map(i => i.id)'), [initial]);
  assert.equal(run('player.bag[0] === second'), true);
  assert.equal(run('player.bag[1].tokenBound'), true);
  assert.equal(run('player.fx.agility'), -12.5);
  assert.equal(run('player.fx.blueprintFind'), 7.5);
  assert.equal(run('player.fx.cashFind'), 50);
  assert.equal(run('player.fx.greed'), 0);
  run('recalcImplants(); persist()');
  assert.equal(run('player.bag.length'), 2);
  assert.equal(run('player.fx.hunter'), 35);
});

test('normalização mantém o implante em recuperação enquanto a bolsa está cheia', () => {
  const { run } = gameContext();
  run(`player.bag = Array.from({length:BAG_MAX}, () => newImplant('x_hyper'));
    save.installed = [newImplant('${initial}'), newImplant('${advanced}')]; recalcImplants();`);
  assert.equal(run('player.bag.length'), 8);
  assert.equal(run('save.vault.length'), 0);
  assert.equal(run('save.implantRecovery[0].id'), advanced);
  run('fmNormalizeInstalledImplants(); fmNormalizeInstalledImplants(null)');
  assert.equal(run('save.implantRecovery.length'), 1);
  run('player.bag.pop(); fmNormalizeInstalledImplants(); fmNormalizeInstalledImplants()');
  assert.equal(run('save.implantRecovery.length'), 0);
  assert.equal(run('player.bag.length'), 8);
  assert.equal(run('player.bag[7].id'), advanced);
  assert.equal(run('save.vault.length'), 0);
});

test('carregar e salvar preserva variantes conflitantes na mochila salva, sem duplicar no próximo carregamento', () => {
  const { run, json } = gameContext();
  run(`saved = JSON.stringify({name:'Carregado', installed:[newImplant('${initial}'), newImplant('${advanced}')],
    run:{v:1,p:{bag:[newImplant('x_hyper')]}},
    implantPresets:[{name:'ruim',slots:[newImplant('${initial}'),newImplant('${advanced}')]}]}); loadSave();`);
  assert.equal(run('save.name'), 'Carregado');
  assert.deepEqual(json('save.installed.map(i => i.id)'), [initial]);
  assert.deepEqual(json('save.run.p.bag.map(i => i.id)'), ['x_hyper', advanced]);
  assert.deepEqual(json('save.implantPresets'), []);
  run('saved = JSON.stringify(save); loadSave()');
  assert.deepEqual(json('save.run.p.bag.map(i => i.id)'), ['x_hyper', advanced]);
  assert.equal(run('save.vault.length + save.implantRecovery.length'), 0);
});

test('persistência recupera a bolsa com snapshot defasado e mantém a fila antes do primeiro checkpoint', () => {
  const { run, json } = gameContext();
  run(`save.run.p.bag = []; player.bag = [newImplant('x_hyper')];
    save.installed = [newImplant('${initial}'), newImplant('${advanced}')]; persist();`);
  assert.deepEqual(json('snapshots.at(-1).run.p.bag.map(i => i.id)'), ['x_hyper', advanced]);
  assert.deepEqual(json('snapshots.at(-1).installed.map(i => i.id)'), [initial]);
  run(`save.run = null; save.installed.push(newImplant('${advanced}')); persist();`);
  assert.equal(run('snapshots.at(-1).vault.length'), 0);
  assert.equal(run('snapshots.at(-1).implantRecovery[0].id'), advanced);
  assert.equal(run('player.bag.length'), 2);
  run('checkpoint("primeiro checkpoint")');
  assert.equal(run('snapshots.at(-1).implantRecovery.length'), 0);
  assert.equal(run('snapshots.at(-1).run.p.bag.at(-1).id'), advanced);
});

test('bônus sazonal usa o calendário novo, mantendo fallback para loader legado', () => {
  const { run } = gameContext();
  run(`save.installed = [newImplant('${advanced}')]; holidayBonus = {hunter:250,greed:250,thick:20}; recalcImplants();`);
  assert.equal(run('player.fx.hunter'), 320);
  assert.equal(run('player.fx.cashFind'), 100);
  assert.equal(run('player.fx.greed'), 250);
  run('holidayBonus = {}; recalcImplants()');
  assert.equal(run('player.fx.greed'), 0);
  run('fmHolidayBonus = undefined; recalcImplants()');
  assert.equal(run('player.fx.greed'), run('EVENTO_NATAL.ativo ? EVENTO_NATAL.bonus.greed : 0'));
});

test('receita mostra todos os custos, frações e origens sem arredondar atributos', () => {
  const { run, json } = gameContext();
  run("setRecipe('inicial'); drawBugImplantRecipe(RECIPES[game.ccur], 600, 320)");
  const values = json('labels.map(label => label.value)');
  assert.ok(values.some(value => value.startsWith('-12.5% velocidade')));
  assert.ok(values.includes('+7.5% chance de achar blueprints'));
  assert.ok(values.some(value => /6× Interface/.test(value)));
  assert.ok(values.some(value => /Horror Cup: Halloween · Pumpkin Head: Páscoa/.test(value)));
  assert.ok(values.some(value => /Azul, Verde, Amarela e Laranja/.test(value)));
  assert.equal(run('labels.find(label => label.value.startsWith("Especial ·")).color'), '#ff4141');
});

test('saque aberto expira imediatamente sem creditar materiais, mas a posse já obtida permanece', () => {
  const { run } = gameContext();
  run(`player.pack = [{kind:'mat',id:'horror_cup_inicial',qty:2}];
    game.found = [{type:'mat',id:'horror_cup_inicial',amt:1}];
    game.foundSpot = {bossId:'test_bug',bossEncounter:'bug-encounter'};
    eventActive = false;`);
  assert.equal(run('acceptFound()'), false);
  assert.equal(run('matCount("horror_cup_inicial")'), 2);
  assert.equal(run('game.found'), null);
  run(`game.found = [{type:'cash',amt:100}]; game.foundSpot = {kind:'trash'}; acceptFound();`);
  assert.equal(run('game.money'), 2000100);
});

test('saque recusado conserva origem, não consome a próxima recompensa e desaparece no fim do evento', () => {
  const { run } = gameContext();
  run(`save.bossLootClaims['bug-encounter'] = [{type:'mat',id:'horror_cup_inicial',amt:1},{type:'cash',amt:55}];
    game.found = save.bossLootClaims['bug-encounter'].map(e => ({...e}));
    game.foundSpot = {x:10,y:10,w:20,h:20,bossId:'test_bug',bossEncounter:'bug-encounter'};
    declineFound();`);
  assert.equal(run('game.groundDrops[0].bossEncounter'), 'bug-encounter');
  assert.equal(run('game.groundDrops[0].bossId'), 'test_bug');
  assert.equal(run('save.bossLootClaims["bug-encounter"].length'), 1);
  run('game.foundDrop = game.groundDrops[0]; game.found = [game.foundDrop.entry]; acceptFound()');
  assert.equal(run('matCount("horror_cup_inicial")'), 1);
  assert.equal(run('save.bossLootClaims["bug-encounter"][0].amt'), 55);
  run(`game.found = [{type:'mat',id:'pumpkin_head_inicial',amt:1}];
    game.foundSpot = {x:10,y:10,w:20,h:20,bossId:'test_bug',bossEncounter:'bug-encounter'};
    declineFound(); eventActive = false; groundDropsTick();`);
  assert.equal(run('game.groundDrops.length'), 0);
  assert.equal(run('matCount("horror_cup_inicial")'), 1);
});
