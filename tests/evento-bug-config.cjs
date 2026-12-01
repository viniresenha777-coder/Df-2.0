const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = name => fs.readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8');
const START = Date.UTC(2026, 11, 1, 15);
const clone = value => JSON.parse(JSON.stringify(value));
const flush = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

function client(overrides = {}) {
  const server = { now: START, admin: true, error: null, rpcError: null, revision: 1,
    calls: [], reads: 0, handler: null, subscribeStatus: null, deferredRead: null,
    row: { ativo: true, inicio: new Date(START).toISOString(), fim: new Date(START + 48 * 3600000).toISOString(),
      natal_legado_ate: new Date(START).toISOString(), nome_evento: 'Evento Bug', tem_missao: true,
      duracao_minutos: 2880, atualizado_em: new Date(START - 1000).toISOString(), ...overrides }
  };
  const channel = {
    on(kind, filter, fn) { assert.equal(kind, 'postgres_changes'); assert.equal(filter.table, 'fm_evento_bug'); server.handler = fn; return this; },
    subscribe(fn) { server.subscribeStatus = fn; return this; }
  };
  const db = {
    from(table) {
      assert.equal(table, 'fm_evento_bug');
      return { select: columns => {
        assert.ok(columns.includes('temas') && columns.includes('tem_missao') && columns.includes('atualizado_em'));
        return { eq: () => ({ maybeSingle: async () => {
          server.reads++;
          if (server.deferredRead) { const result = server.deferredRead; server.deferredRead = null; return result.promise; }
          return { data: clone(server.row), error: server.error };
        } }) };
      } };
    },
    async rpc(name, args) {
      assert.equal(name, 'fm_evento_bug_editar');
      server.calls.push(clone(args));
      if (server.rpcError) return { data: null, error: server.rpcError };
      if (server.rpcHandler) return server.rpcHandler(args);
      server.row = { ...server.row, ...clone(args.p_alteracoes), atualizado_em: new Date(START + server.revision++).toISOString() };
      return { data: clone(server.row), error: null };
    },
    channel: () => channel,
    removeChannel: async () => 'ok'
  };
  class ClockDate extends Date { static now() { return server.now; } }
  class Image { complete = false; naturalWidth = 0; naturalHeight = 0; addEventListener() {} }
  const ctx = vm.createContext({ Date: ClockDate, Intl, console, Math: Object.create(Math), Image,
    performance: { now: () => 1000 }, document: { createElement: () => ({}) },
    fmWorld: { nowMs: () => server.now },
    fmCloud: { socialClient: () => db, userId: () => 'test-admin', isAdmin: () => server.admin, isActive: () => true },
    messages: [], labels: [], syncBossSchedule() {}, expireNatalBoxes() {},
    toast: text => ctx.messages.push(text), fieldShelterActive: () => false,
    txt: (...args) => ctx.labels.push(args), uiFrame() {},
    confirm: () => true,
  });
  ctx.window = ctx;
  const run = code => vm.runInContext(code, ctx);
  for (const name of ['config', 'util', 'items', 'save', 'character', 'survival', 'menus', 'evento_bug']) run(source(name));
  run(`
    var player = { level: 200, attrs: defaultAttrs(), bag: [], pack: [], slots: [null,null,null],
      hp: 25, maxHp: 25, flags: {}, fx: {}, x: 0, y: 0 };
    var game = { at: ADM_TABS.indexOf('Evento Bug'), ac: 0, menu: 'admin', money: 0, clicks: [], msgT: 0 };
    save.run = { p: { bag: player.bag } }; save.vest = -1;
  `);
  if (!server.row.temas) server.row.temas = clone(run('fmBugDefaultThemes()'));
  return { server, ctx, run, refresh: () => run('fmEventoBug.refresh()'),
    json: code => clone(run(code)), update: patch => { ctx.patch = clone(patch); return run('fmEventoBug.update(patch)'); } };
}

function zeros(themes) {
  for (const theme of Object.values(themes)) for (const key of Object.keys(theme.bonus)) theme.bonus[key] = 0;
  return themes;
}

test('zerar todos os percentuais remove os bônus de verdade sem apagar efeitos do implante', async () => {
  const c = client();
  c.run("save.installed = [newImplant('ovo_pesadelo_avancado')]; save.prof = 'catador';");
  await c.refresh();
  assert.equal(c.run('player.fx.hunter'), 320);
  assert.equal(c.run('xpMult()'), 3.5);
  const owned = c.json('save.installed');
  await c.update({ temas: zeros(c.json('fmEventoBug.state().temas')) });
  assert.deepEqual(c.json('fmHolidayBonus()'), { exp: 0, hunter: 0, armorFind: 0, greed: 0, lootSpots: 0, thick: 0 });
  assert.equal(c.run('player.fx.exp'), 0);
  assert.equal(c.run('player.fx.greed'), 0);
  assert.equal(c.run('player.fx.hunter'), 70);
  assert.equal(c.run('player.fx.armorFind'), 70);
  assert.equal(c.run('player.fx.scavenger'), 15);
  assert.equal(c.run('player.fx.agility'), -25);
  assert.equal(c.run('xpMult()'), 1);
  assert.equal(c.run('moneyMult()'), 1);
  assert.deepEqual(c.json('save.installed'), owned);
  assert.equal(c.run('fmBugActive()'), true);
});

test('zero também substitui os valores fixos do Natal anterior à primeira edição', async () => {
  const c = client({ ativo: false, inicio: null, fim: null, natal_legado_ate: null });
  await c.refresh();
  assert.equal(c.run('player.fx.exp'), 100);
  await c.update({ temas: zeros(c.json('fmEventoBug.state().temas')) });
  assert.equal(c.run('fmNatalActive()'), true);
  assert.equal(c.run('player.fx.exp'), 0);
  assert.equal(c.run('player.fx.hunter'), 0);
  assert.equal(c.run('xpMult()'), 1);
  assert.equal(c.run('fmBugActive()'), false);
});

test('percentuais fracionados e chance de armas/coletes separados entram no recálculo sem acumular', async () => {
  const c = client(); await c.refresh();
  const themes = zeros(c.json('fmEventoBug.state().temas'));
  themes.natal.bonus.exp = 12.5; themes.halloween.bonus.exp = 7.25;
  themes.pascoa.bonus.hunter = 45.75; themes.pascoa.bonus.armorFind = 0;
  themes.halloween.bonus.greed = 62.5;
  await c.update({ temas: themes });
  assert.equal(c.run('player.fx.exp'), 19.75);
  assert.equal(c.run('player.fx.hunter'), 45.75);
  assert.equal(c.run('player.fx.armorFind'), 0);
  assert.equal(c.run('moneyMult()'), 1.625);
  await c.refresh(); c.run('recalcImplants(); fmEventoBug.tick();');
  assert.equal(c.run('player.fx.exp'), 19.75);
  assert.equal(c.run('player.fx.hunter'), 45.75);
});

test('editar nome e descrição altera apresentação sem trocar o atributo interno nem iniciar evento', async () => {
  const c = client({ ativo: false, inicio: null, fim: null, natal_legado_ate: null }); await c.refresh();
  const themes = c.json('fmEventoBug.state().temas');
  themes.natal.nome = 'Inverno'; themes.natal.rotulos.exp = 'progresso extra'; themes.natal.bonus.exp = 25;
  await c.update({ nome_evento: 'Semana dos Sobreviventes', temas: themes });
  assert.equal(c.run('fmEventoBug.state().nome'), 'Semana dos Sobreviventes');
  assert.equal(c.run('fmEventoBug.state().temas.natal.rotulos.exp'), 'progresso extra');
  assert.equal(c.run('player.fx.exp'), 25);
  assert.equal(c.run('player.fx["progresso extra"]'), undefined);
  assert.match(c.run('fmHolidayLabel()'), /INVERNO/);
  assert.equal(c.run('fmBugActive()'), false);
  assert.equal(c.run('fmEventoBug.state().inicio'), 0);
});

test('estado entregue ao editor é cópia e erro do servidor não muda valores aplicados', async () => {
  const c = client(); await c.refresh();
  const themes = c.json('fmEventoBug.state().temas');
  c.run('var editor = fmEventoBug.state(); editor.temas.natal.bonus.exp = 0; editor.temas.natal.nome = "Rascunho";');
  assert.equal(c.run('fmEventoBug.state().temas.natal.bonus.exp'), 100);
  c.server.rpcError = { message: 'Sem permissão no servidor', code: '42501' };
  await assert.rejects(c.update({ temas: zeros(themes) }), /Sem permissão/);
  assert.equal(c.run('player.fx.exp'), 250);
  assert.equal(c.run('fmEventoBug.state().temas.natal.nome'), 'Natal');
  assert.equal(c.run('fmEventoBug.saving()'), false);
});

test('admin envia revisão e jogadores comuns não podem salvar configuração', async () => {
  const c = client(); await c.refresh();
  const revision = c.run('fmEventoBug.state().revisao');
  await c.update({ tem_missao: false });
  assert.equal(c.server.calls[0].p_revisao, revision);
  assert.deepEqual(c.server.calls[0].p_alteracoes, { tem_missao: false });
  assert.equal(c.run('fmBugMissionsEnabled()'), false);
  assert.equal(c.run('fmBugMissionsActive()'), false);
  assert.equal(c.run('fmBugActive()'), true);
  assert.equal(c.run('player.fx.exp'), 250);
  c.server.admin = false;
  await assert.rejects(c.update({ nome_evento: 'Sem autorização' }), /administradores/);
  assert.equal(c.server.calls.length, 1);
});

test('evento sem configuração validada não oferece missões ou bônus', async () => {
  const c = client();
  assert.equal(c.run('fmBugMissionsEnabled()'), false);
  assert.equal(c.run('fmBugMissionsActive()'), false);
  assert.deepEqual(c.json('fmHolidayBonus()'), {});
  c.server.error = { message: 'offline' };
  assert.equal(await c.refresh(), false);
  assert.equal(c.run('fmBugMissionsEnabled()'), false);
  await assert.rejects(c.update({ nome_evento: 'Não carregado' }), /carregar/);
  assert.equal(c.server.calls.length, 0);
});

test('valores inválidos são recusados antes da RPC e linhas inválidas não substituem o estado', async () => {
  const c = client(); await c.refresh();
  for (const value of [-1, 1000.01, 1.001, '10', null]) {
    const themes = c.json('fmEventoBug.state().temas'); themes.natal.bonus.exp = value;
    await assert.rejects(c.update({ temas: themes }), /Use de 0/);
  }
  assert.equal(c.server.calls.length, 0);
  c.server.row.temas.natal.bonus.exp = -1;
  assert.equal(await c.refresh(), false);
  assert.equal(c.run('player.fx.exp'), 250);
});

test('Realtime atualiza bônus do jogador conectado sem recarregar a página', async () => {
  const c = client(); c.run('fmEventoBug.start()'); await flush();
  assert.equal(typeof c.server.handler, 'function');
  assert.equal(c.run('player.fx.exp'), 250);
  c.server.row.temas = zeros(c.server.row.temas);
  c.server.row.temas.natal.bonus.exp = 6.25;
  c.server.row.atualizado_em = new Date(START + 1000).toISOString();
  c.server.handler({ new: clone(c.server.row) }); await flush();
  assert.equal(c.run('player.fx.exp'), 6.25);
  assert.equal(c.run('player.fx.hunter'), 0);
  assert.equal(c.server.calls.length, 0);
});

test('polling aplica atualização mesmo sem aviso do canal Realtime', async () => {
  const c = client(); c.run('fmEventoBug.start()'); await flush();
  const before = c.server.reads;
  c.server.row.temas = zeros(c.server.row.temas);
  c.server.row.atualizado_em = new Date(START + 1000).toISOString();
  c.server.now += 15000; c.run('fmEventoBug.tick()'); await flush();
  assert.equal(c.server.reads, before + 1);
  assert.equal(c.run('player.fx.exp'), 0);
});

test('consulta antiga em voo não desfaz um save mais recente', async () => {
  const c = client(); await c.refresh();
  const before = clone(c.server.row), read = deferred(); c.server.deferredRead = read;
  const pending = c.refresh();
  await c.update({ temas: zeros(c.json('fmEventoBug.state().temas')) });
  read.resolve({ data: before, error: null }); await pending;
  assert.equal(c.run('player.fx.exp'), 0);
  assert.equal(c.run('fmEventoBug.state().temas.natal.bonus.exp'), 0);
});

test('revisão antiga recebida após a nova também é ignorada', async () => {
  const c = client(); await c.refresh();
  const before = clone(c.server.row);
  await c.update({ temas: zeros(c.json('fmEventoBug.state().temas')) });
  c.server.row = before;
  assert.equal(await c.refresh(), false);
  assert.equal(c.run('player.fx.exp'), 0);
});

test('conflito informa administrador e recarrega a edição que venceu', async () => {
  const c = client(); await c.refresh();
  c.server.row.nome_evento = 'Edição de outro administrador';
  c.server.row.atualizado_em = new Date(START + 10).toISOString();
  c.server.rpcError = { code: '40001', message: 'revisão antiga' };
  await assert.rejects(c.update({ nome_evento: 'Rascunho antigo' }), /Outro administrador/);
  assert.equal(c.run('fmEventoBug.state().nome'), 'Edição de outro administrador');
  assert.equal(c.run('fmEventoBug.saving()'), false);
});

function type(c, text) {
  for (const key of text) { c.ctx.game.rawKey = key; c.ctx.key = key.toLowerCase(); c.run('inputKey(key)'); }
}

test('tela mostra nomes e 18 percentuais do servidor; Não esconde o bloco da missão', async () => {
  const c = client({ tem_missao: false }); await c.refresh();
  const themes = zeros(c.json('fmEventoBug.state().temas'));
  themes.natal.nome = 'Inverno'; themes.natal.rotulos.exp = 'progresso extra';
  await c.update({ nome_evento: 'Semana Especial', temas: themes });
  c.run('drawEventoBug()');
  const labels = c.ctx.labels.map(args => args[0]);
  assert.ok(labels.includes('Semana Especial'));
  assert.ok(labels.includes('INVERNO'));
  assert.ok(labels.includes('0% progresso extra'));
  assert.equal(labels.filter(text => text.startsWith('0% ')).length, 18);
  assert.ok(labels.includes('MISSÃO DESATIVADA'));
  assert.ok(!labels.includes('OVO DO PESADELO · ESPECIAL'));
  assert.ok(!labels.includes('CHEFES E MATERIAIS'));
  assert.ok(!labels.includes('Receita de cada versão'));
  await c.update({ tem_missao: true }); c.ctx.labels = [];
  c.run('drawEventoBug()');
  assert.ok(c.ctx.labels.some(args => args[0] === 'OVO DO PESADELO · ESPECIAL'));
  assert.ok(c.ctx.labels.some(args => args[0] === 'CHEFES E MATERIAIS'));
  assert.ok(c.ctx.labels.some(args => args[0] === 'Receita de cada versão'));
});

test('teclado de porcentagem substitui valor preenchido, aceita 12,5 e aceita zero', async () => {
  const c = client(); await c.refresh();
  c.run('game.admBugTheme = "natal"; fmBugAdminRows()[2].act(1,"enter")');
  assert.equal(c.ctx.game.input.text, '100');
  type(c, '12,5'); assert.equal(c.ctx.game.input.text, '12,5');
  c.run('inputKey("enter")'); await flush();
  assert.equal(c.run('fmEventoBug.state().temas.natal.bonus.exp'), 12.5);
  assert.equal(c.run('player.fx.exp'), 162.5);
  c.run('fmBugAdminRows()[2].act(1,"enter")');
  type(c, '0'); c.run('inputKey("enter")'); await flush();
  assert.equal(c.run('fmEventoBug.state().temas.natal.bonus.exp'), 0);
  assert.equal(c.run('player.fx.exp'), 150);
  assert.ok(c.ctx.messages.includes('Salvo. Configuração aplicada no jogo.'));
});

test('campo de data aceita barras, espaços e dois-pontos e envia Brasília corretamente', async () => {
  const c = client(); await c.refresh();
  c.server.rpcHandler = async args => ({ data: { ...c.server.row, ...args.p_alteracoes,
    fim: new Date(Date.parse(args.p_alteracoes.inicio) + 48 * 3600000).toISOString(),
    atualizado_em: new Date(START + 10).toISOString() }, error: null });
  c.run('fmBugAdminRows()[1].act(1,"enter")');
  type(c, '02/12/2026 18:30');
  assert.equal(c.ctx.game.input.text, '02/12/2026 18:30');
  c.run('inputKey("enter")'); await flush();
  assert.deepEqual(c.server.calls[0].p_alteracoes, { inicio: '2026-12-02T21:30:00.000Z' });
  assert.equal(c.run('fmEventoBug.state().inicio'), Date.UTC(2026, 11, 2, 21, 30));
  assert.equal(c.run('fmEventoBug.phase()'), 'Agendado');
});

test('duração de um minuto pode ser confirmada no preenchimento em horas', async () => {
  const c = client({ duracao_minutos: 1, fim: new Date(START + 60000).toISOString() }); await c.refresh();
  c.run('fmBugAdminRows()[3].act(1,"enter")');
  assert.equal(c.ctx.game.input.text, '0,0167');
  c.run('inputKey("enter")'); await flush();
  assert.deepEqual(c.server.calls[0].p_alteracoes, { duracao_minutos: 1 });
  assert.ok(c.ctx.messages.includes('Salvo. Configuração aplicada no jogo.'));
});

test('nome e rótulo aceitam acentos e cancelamento não salva rascunho', async () => {
  const c = client(); await c.refresh();
  c.run('game.admBugTheme = "natal"; fmBugAdminRows()[1].act(1,"enter")');
  type(c, 'Caçada Épica'); c.run('inputKey("enter")'); await flush();
  assert.equal(c.run('fmEventoBug.state().temas.natal.nome'), 'Caçada Épica');
  c.run('fmBugAdminRows()[3].act(1,"enter")');
  type(c, 'Experiência extra'); c.run('inputKey("enter")'); await flush();
  assert.equal(c.run('fmEventoBug.state().temas.natal.rotulos.exp'), 'Experiência extra');
  c.run('fmBugAdminRows()[1].act(1,"enter")'); type(c, 'Rascunho'); c.run('inputKey("escape")');
  assert.equal(c.run('fmEventoBug.state().temas.natal.nome'), 'Caçada Épica');
  assert.equal(c.server.calls.length, 2);
  c.run('adminKey("escape")');
  assert.equal(c.ctx.game.admBugTheme, null);
  assert.equal(c.ctx.game.menu, 'admin');
});

test('botões Zerar este tema e Zerar todos enviam valores zero efetivos', async () => {
  const c = client(); await c.refresh();
  c.run('game.admBugTheme = "natal"; fmBugAdminRows().at(-1).act(1,"enter")'); await flush();
  assert.ok(Object.values(c.json('fmEventoBug.state().temas.natal.bonus')).every(n => n === 0));
  assert.equal(c.run('fmEventoBug.state().temas.pascoa.bonus.exp'), 100);
  assert.equal(c.run('player.fx.exp'), 150);
  c.run('game.admBugTheme = null; fmBugAdminRows().find(r => r.label === "Zerar todos os bônus do evento").act(1,"enter")'); await flush();
  assert.ok(Object.values(c.json('fmHolidayBonus()')).every(n => n === 0));
  assert.equal(c.run('player.fx.exp'), 0);
  assert.equal(c.run('player.fx.hunter'), 0);
  assert.equal(c.run('player.fx.thick'), 0);
});

test('conflito durante uma consulta pendente ainda recarrega a versão que venceu', async () => {
  const c = client(); await c.refresh();
  const before = clone(c.server.row), read = deferred(); c.server.deferredRead = read;
  const pending = c.refresh();
  c.server.row.nome_evento = 'Configuração mais nova';
  c.server.row.atualizado_em = new Date(START + 20).toISOString();
  c.server.rpcError = { code: '40001', message: 'revisão antiga' };
  const saving = c.update({ nome_evento: 'Rascunho antigo' });
  const rejected = assert.rejects(saving, /Outro administrador/);
  await flush(); read.resolve({ data: before, error: null });
  await Promise.all([pending, rejected]); await flush();
  assert.equal(c.run('fmEventoBug.state().nome'), 'Configuração mais nova');
});
