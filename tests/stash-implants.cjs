const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function source(name, start, end) {
  const file = readFileSync(resolve(__dirname, '../js', name + '.js'), 'utf8');
  return file.slice(file.indexOf(start), file.indexOf(end));
}

function stash() {
  const player = { level: 80, slots: [], bag: Array.from({ length: 8 }, () => ({ id: 'test' })), pack: [], maxHp: 25 };
  const stored = { kind: 'implant', id: 'test', alloc: { hunter: 3 }, semTroca: true };
  const save = { installed: Array.from({ length: 8 }, () => ({ id: 'test' })), vault: [stored] };
  const notices = [];
  let snapshot;
  const context = vm.createContext({
    player, save, game: {}, IMP: { test: { name: 'Implante teste', alloc: { points: 3, opts: [{ key: 'hunter' }] } } },
    world: { cell: { cx: 0, cy: 0 } }, MAP_VERSION: 1, SLOT_N: 3, PACK_MAX: 40, BAG_MAX: 8, AMMO: {}, AMMO_STACK: 1200,
    FM_MIMIC_ID: 'mimic', validItem: () => true, cellAt: () => null, recalcImplants() {}, rememberReindeerPositions() {}, rememberCapatazPositions() {},
    fmBackpackBase: () => 14, atBase: () => true, fieldShelterActive: () => false, MATS: {},
    packUsed: () => player.pack.length + player.bag.length,
    packCapacity: () => 14,
    invPackEntries: () => [
      ...player.pack.map(item => ({ type: 'mat', item })),
      ...player.bag.map(item => ({ type: 'implant', item })),
    ],
    toast: message => notices.push(message),
    persist: () => { snapshot = JSON.parse(JSON.stringify(save.run)); },
  });
  vm.runInContext([
    source('save', 'function saleLockGroup(', 'function loadSave('),
    source('paperdoll', 'function inventorySaleLocked(', 'function toggleInventorySaleLock('),
    source('inventory', 'function fmStashStoredClothing(', 'function drawItemTooltip('),
    source('checkpoint', 'function runSnapshot(', 'function checkpoint(reason)'),
    source('checkpoint', 'function restoreRun(', 'function checkpointTick('),
    source('character', 'function newImplant(', '// efeitos de um implante'),
  ].join('\n'), context);
  return { context, player, save, stored, notices, lastSaved: () => snapshot };
}

test('retira o oitavo implante, mantém os equipados e recupera a mochila inteira ao carregar', () => {
  const { context, player, save, stored, lastSaved } = stash();
  const installed = save.installed.slice();
  player.bag.pop();
  context.fmStashSelect(1, 0);
  context.fmStashSelect(0, 7);
  assert.equal(save.vault.length, 0);
  assert.deepEqual(save.installed, installed);
  assert.equal(player.bag.length, 8);
  const { kind, ...implant } = stored;
  assert.deepEqual(lastSaved().p.bag.at(-1), implant);

  player.bag = [];
  save.run = lastSaved();
  context.restoreRun();
  assert.equal(player.bag.length, 8);
  assert.deepEqual(JSON.parse(JSON.stringify(player.bag.at(-1))), implant);
});

test('duplo clique guarda na página aberta e mantém a posição no save', () => {
  const { context, player, save, stored } = stash();
  save.vaultRows = 15;
  const oldStack = { kind: 'mat', id: 'sucata', qty: 3 };
  const item = { kind: 'mat', id: 'sucata', qty: 2 };
  save.vault.push(oldStack);
  player.pack.push(item);
  context.game.vpage = 2;
  context.fmStashSelect(0, 0);
  context.fmStashSelect(0, 0);
  assert.equal(context.fmVaultLayout()[0], stored);
  assert.equal(context.fmVaultLayout()[2], null);
  assert.equal(context.fmVaultLayout()[80], item);
  assert.equal(oldStack.qty, 3);
  assert.equal(player.pack.length, 0);
  save.vault = JSON.parse(JSON.stringify(save.vault));
  assert.equal(context.fmVaultLayout()[80].qty, 2);
});

test('duplo clique em página cheia ou bloqueada mantém o item no inventário', () => {
  const { context, player, save, notices } = stash();
  save.vaultRows = 11;
  save.vault.push(...Array.from({ length: 8 }, (_, index) => ({
    kind: 'mat', id: 'pecas', qty: 1, fmVaultSlot: 80 + index,
  })));
  const item = { kind: 'mat', id: 'sucata', qty: 2 };
  player.pack.push(item);
  for (const page of [2, 3]) {
    context.game.vpage = page;
    context.fmStashSelect(0, 0);
    context.fmStashSelect(0, 0);
    assert.equal(player.pack[0], item);
    assert.equal(context.fmVaultLayout()[1], null);
    assert.match(notices.at(-1), /Sem espaço nesta página/);
  }
});

test('guardar munição por duplo clique empilha apenas na página aberta', () => {
  const { context, player, save } = stash();
  save.vaultRows = 11;
  const oldStack = { kind: 'ammo', id: '9mm', qty: 100, fmVaultSlot: 0 };
  const pageStack = { kind: 'ammo', id: '9mm', qty: 1150, fmVaultSlot: 80 };
  save.vault.push(oldStack, pageStack);
  player.reserve = { '9mm': 200 };
  player.tokenAmmo = { '9mm': 80 };
  context.game.vpage = 2;
  context.invPackEntries = () => [{ type: 'ammo', item: { t: '9mm', n: 200 } }];
  context.fmStashSelect(0, 0);
  context.fmStashSelect(0, 0);
  assert.equal(oldStack.qty, 100);
  assert.equal(pageStack.qty, 1200);
  assert.equal(pageStack.tokenQty, 50);
  assert.equal(context.fmVaultLayout()[81].qty, 150);
  assert.equal(context.fmVaultLayout()[81].tokenQty, 30);
  assert.equal(player.reserve['9mm'], 0);
  assert.equal(player.tokenAmmo['9mm'], 0);
});

test('a retirada mantém o implante no baú quando todos os slots estão cheios', () => {
  const { context, player, save, stored, notices, lastSaved } = stash();
  player.bag.pop();
  player.pack = Array.from({ length: 7 }, () => ({ kind: 'mat', id: 'sucata' }));
  context.fmStashWithdraw(0);
  assert.equal(save.vault[0], stored);
  assert.equal(player.bag.length, 7);
  assert.equal(lastSaved(), undefined);
  assert.match(notices[0], /Inventário e mochila cheios/);
});

test('o baú mantém posições livres e troca itens entre páginas sem compactar a grade', () => {
  const { context, player, save, stored, notices } = stash();
  const other = { kind: 'mat', id: 'sucata', qty: 3 };
  save.vault.push(other);
  save.vaultRows = 6;
  context.fmStashSelect(1, 0);
  context.fmStashSelect(1, 42);
  let layout = context.fmVaultLayout();
  assert.equal(layout[0], null);
  assert.equal(layout[1], other);
  assert.equal(layout[42], stored);
  assert.equal(save.vault.length, 2);

  context.fmStashSelect(1, 42);
  context.fmStashSelect(1, 48);
  assert.match(notices.at(-1), /fileira ainda está bloqueada/);
  context.fmStashSelect(1, 1);
  layout = context.fmVaultLayout();
  assert.equal(layout[1], stored);
  assert.equal(layout[42], other);

  save.vault = JSON.parse(JSON.stringify(save.vault));
  assert.equal(context.fmVaultLayout()[42].id, 'sucata');
  player.bag.pop();
  context.fmStashWithdraw(1);
  assert.equal(context.fmVaultLayout()[1], null);
  assert.equal(context.fmVaultLayout()[42].id, 'sucata');
});

test('o inventário conta pilhas de 1.200 munições por calibre', () => {
  const { context, player } = stash();
  context.packCapacity = () => 3;
  player.reserve = { '9mm': 1200, '.50': 1199 };
  vm.runInContext(source('survival', 'const AMMO_STACK =', '// ---------- Durabilidade dos coletes'), context);
  assert.equal(context.ammoSlots(), 2);
  assert.equal(context.ammoRoom('9mm'), 1200);
  assert.equal(context.ammoRoom('.50'), 1201);
  assert.equal(context.addAmmo('.50', 1202), 1201);
  assert.equal(player.reserve['.50'], 2400);
  assert.equal(context.ammoSlots(), 3);
  assert.equal(context.ammoRoom('9mm'), 0);
});

test('roupas, acessórios e suprimentos ocupam os mesmos slots das demais pilhas', () => {
  const { context, player } = stash();
  context.packCapacity = () => 4;
  context.fmOtherInventoryEntries = () => [{ type: 'clothing' }, { type: 'vest' }, { type: 'supply' }];
  player.reserve = { '9mm': 1199 };
  vm.runInContext(source('survival', 'const AMMO_STACK =', '// ---------- Durabilidade dos coletes'), context);
  assert.equal(context.packUsed(), 4);
  assert.equal(context.addAmmo('9mm', 2), 1);
  assert.equal(context.addAmmo('.50', 1), 0);
});

test('arrastar no baú só muda a posição ao soltar em um espaço liberado', () => {
  const { context, save, stored, lastSaved } = stash();
  const other = { kind: 'mat', id: 'sucata', qty: 3 };
  save.vault.push(other);
  context.game.vpage = 0;
  context.game.fmStashCells = [stored, other, null].map((item, index) => ({
    side: 1, page: 0, index, stored: item,
    entry: item ? context.fmStashStoredEntry(item) : null,
    x: index * 100, y: 0, w: 90, h: 50,
  }));
  assert.equal(context.fmStashMouseDown(10, 10), true);
  context.fmStashMouseMove(210, 10);
  assert.equal(context.fmVaultLayout()[0], stored);
  assert.equal(lastSaved(), undefined);
  context.fmStashMouseUp(210, 10);
  assert.equal(context.fmVaultLayout()[0], null);
  assert.equal(context.fmVaultLayout()[2], stored);
  assert.equal(context.game.fmStashDrag, null);

  context.game.fmStashCells[2].stored = stored;
  context.game.fmStashCells[2].entry = context.fmStashStoredEntry(stored);
  assert.equal(context.fmStashMouseDown(210, 10), true);
  context.fmStashMouseUp(1500, 400);
  assert.equal(context.fmVaultLayout()[2], stored);
  assert.equal(context.game.fmStashDrag, null);
});
