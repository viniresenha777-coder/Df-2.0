const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const world = fs.readFileSync(path.join(__dirname, '../js/world.js'), 'utf8');
const loading = world.slice(world.indexOf('async function startLocationLoad('), world.indexOf('function locationName('));
const flush = () => new Promise(resolve => setImmediate(resolve));

function scenario() {
  const events = [];
  const saves = [];
  const game = { inside: null, hub: false };
  const keys = { e: true, w: true };
  const mouse = { down: true };
  const context = vm.createContext({
    game, keys, mouse, console, updateCam() {},
    checkpoint: reason => {
      events.push(reason);
      return new Promise(resolve => { saves.push(resolve); });
    },
    toast: message => events.push(message)
  });
  vm.runInContext(loading, context);
  return { game, keys, mouse, events, saves, start: context.startLocationLoad };
}

test('salva origem e destino e bloqueia duplicatas sem esperar temporizador nem imagens', async () => {
  const s = scenario();
  const transition = s.start(() => { s.events.push('montou destino'); }, 'entrada no prédio');
  await s.start(() => assert.fail('segunda transição executada'));
  assert.equal(s.keys.e, false);
  assert.equal(s.keys.w, false);
  assert.equal(s.mouse.down, false);
  assert.deepEqual(s.events, ['antes da transição']);
  s.saves[0](true);
  await flush();
  assert.deepEqual(s.events, ['antes da transição', 'montou destino', 'entrada no prédio']);
  assert.equal(s.game.trans, true);
  await s.start(() => assert.fail('duplicata enquanto o destino está salvando'));
  s.saves[1](true);
  await transition;
  assert.equal(s.game.trans, null);
});

test('avisa e libera o jogador se a posição de destino não for confirmada', async () => {
  const s = scenario();
  const transition = s.start(() => {});
  s.saves[0](true);
  await flush();
  s.saves[1](false);
  await transition;
  assert.equal(s.game.trans, null);
  assert.match(s.events.at(-1), /nova posição ainda não foi confirmada/);
});

test('mantém o personagem na origem se o checkpoint inicial falhar', async () => {
  const s = scenario();
  const transition = s.start(() => assert.fail('destino montado sem salvar a origem'));
  s.saves[0](false);
  await transition;
  assert.equal(s.game.trans, null);
  assert.match(s.events.at(-1), /continua no local atual/);
});
