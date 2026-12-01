const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = name => fs.readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8');
const duration = 48 * 60 * 60 * 1000;
const start = Date.UTC(2026, 11, 1, 15);
const row = (inicio = start, ativo = true) => ({ ativo, inicio: new Date(inicio).toISOString(), fim: new Date(inicio + duration).toISOString() });

function client(initial = null) {
  const state = { now: start, row: initial, error: null, admin: true, rpcCalls: [], recalcs: 0, schedules: 0 };
  const db = {
    from(table) {
      assert.equal(table, 'fm_evento_bug');
      return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.row, error: state.error }) }) }) };
    },
    async rpc(name, args) {
      assert.equal(name, 'fm_evento_bug_editar');
      state.rpcCalls.push(args);
      if (state.error) return { data: null, error: state.error };
      const changes = args.p_alteracoes;
      state.row = changes.inicio ? { ...row(Date.parse(changes.inicio)), ...changes } : { ...state.row, ...changes };
      return { data: state.row, error: null };
    }
  };
  const ctx = vm.createContext({
    Date, Intl, console, game: {}, player: {}, save: {}, MAP: {},
    fmWorld: { nowMs: () => state.now },
    fmCloud: { socialClient: () => db, userId: () => 'test-player', isAdmin: () => state.admin },
    recalcImplants: () => state.recalcs++, syncBossSchedule: () => state.schedules++,
  });
  const run = code => vm.runInContext(code, ctx);
  run(source('config'));
  run(source('evento_bug'));
  return { state, ctx, run, refresh: () => run('fmEventoBug.refresh()'), json: code => JSON.parse(run(`JSON.stringify(${code})`)) };
}

test('antes da primeira agenda válida, falha de rede não religa benefícios de Natal', async () => {
  const c = client({ ativo: false, inicio: null, fim: null, natal_legado_ate: null });
  assert.equal(c.run('fmNatalActive()'), false);
  c.state.error = { message: 'offline' };
  assert.equal(await c.refresh(), false);
  assert.deepEqual(c.json('fmHolidayBonus()'), {});
  assert.equal(c.run('fmEventoBug.phase()'), 'Agenda indisponível');
  c.state.error = null;
  await c.refresh();
  assert.equal(c.run('fmNatalActive()'), true);
  assert.equal(c.run('fmEventoBug.phase()'), 'Não agendado');
});

test('o calendário soma os três temas uma vez e encerra todos no instante final', async () => {
  const c = client(row());
  assert.equal(await c.refresh(), true);
  assert.deepEqual(c.json('fmHolidayBonus()'), { exp: 250, hunter: 250, armorFind: 250, greed: 250, lootSpots: 80, thick: 20 });
  assert.equal(c.run('fmBugActive()'), true);
  assert.equal(c.run('fmBugTimeLeft()'), '48h 00m');
  c.state.now = start + duration - 1;
  assert.equal(c.run('fmBugActive()'), true);
  c.state.now++;
  c.run('fmEventoBug.tick()');
  assert.equal(c.run('fmBugActive()'), false);
  assert.equal(c.run('fmNatalActive()'), false);
  assert.deepEqual(c.json('fmHolidayBonus()'), {});
  assert.equal(c.run('fmEventoBug.phase()'), 'Encerrado');
});

test('o início futuro preserva o Natal atual e ativa os quatro chefes sem aguardar novo ciclo', async () => {
  const c = client(row(start + 60_000));
  await c.refresh();
  assert.equal(c.run('fmEventoBug.phase()'), 'Agendado');
  assert.equal(c.run('fmHolidayBonus().exp'), 100);
  assert.equal(c.run('fmBugActive()'), false);
  const before = c.state.schedules;
  c.state.now += 60_000;
  c.run('fmEventoBug.tick()');
  assert.equal(c.run('fmBugActive()'), true);
  assert.equal(c.state.schedules, before + 1);
  assert.equal(c.state.recalcs, 2);
  assert.equal(c.ctx.game.banner.text, 'EVENTO BUG');
  c.run('fmEventoBug.tick()');
  assert.equal(c.state.schedules, before + 1);
});

test('falha de rede conserva a agenda recebida e não prolonga o evento', async () => {
  const c = client(row());
  await c.refresh();
  c.state.error = { message: 'offline' };
  assert.equal(await c.refresh(), false);
  assert.equal(c.run('fmBugActive()'), true);
  c.state.now = start + duration;
  c.run('fmEventoBug.tick()');
  assert.equal(c.run('fmBugActive()'), false);
  assert.deepEqual(c.json('fmHolidayBonus()'), {});
});

test('janelas inválidas não substituem a última agenda válida', async () => {
  const c = client(row());
  await c.refresh();
  c.state.row = { ...row(), fim: new Date(start + duration + 1).toISOString() };
  assert.equal(await c.refresh(), false);
  assert.equal(c.run('fmEventoBug.state().fim'), start + duration);
  c.state.row = { ativo: true, inicio: null, fim: null };
  assert.equal(await c.refresh(), false);
  assert.equal(c.run('fmEventoBug.state().inicio'), start);
});

test('agendar outra edição depois do término não religa o Natal entre os eventos', async () => {
  const c = client({ ...row(start + duration * 2), natal_legado_ate: new Date(start).toISOString() });
  c.state.now = start + duration;
  await c.refresh();
  assert.equal(c.run('fmEventoBug.phase()'), 'Agendado');
  assert.equal(c.run('fmBugActive()'), false);
  assert.equal(c.run('fmNatalActive()'), false);
  assert.deepEqual(c.json('fmHolidayBonus()'), {});
});

test('configuração exige administrador e mantém estado se o servidor rejeitar', async () => {
  const c = client(row());
  await c.refresh();
  c.state.admin = false;
  await assert.rejects(c.run(`fmEventoBug.configure(${start}, true)`), /administradores/);
  assert.equal(c.state.rpcCalls.length, 0);
  c.state.admin = true;
  await assert.rejects(c.run(`fmEventoBug.configure(${start - 60_001}, true)`), /horário futuro/);
  assert.equal(c.state.rpcCalls.length, 0);
  c.state.error = { message: 'Sem permissão no servidor' };
  await assert.rejects(c.run('fmEventoBug.configure(null, false)'), /Sem permissão/);
  assert.equal(c.run('fmBugActive()'), true);
  c.state.error = null;
  await c.run('fmEventoBug.configure(null, false)');
  assert.equal(c.run('fmBugActive()'), false);
  assert.equal(c.run('fmNatalActive()'), false);
  assert.equal(c.run('fmEventoBug.state().fim'), start + duration);
});

test('datas do painel usam Brasília e rejeitam dias ou horas inexistentes', () => {
  const c = client();
  assert.equal(c.run('fmBugParseDate("01/12/2026 12:00")'), start);
  assert.equal(c.run('Number.isNaN(fmBugParseDate("31/02/2026 12:00"))'), true);
  assert.equal(c.run('Number.isNaN(fmBugParseDate("01/12/2026 24:00"))'), true);
  assert.equal(c.run('Number.isNaN(fmBugParseDate("2026-12-01"))'), true);
  assert.equal(c.run('Number.isFinite(fmBugParseDate("29/02/2028 12:00"))'), true);
});

test('origem e dificuldade dos materiais seguem Halloween/Páscoa e fronteira Vermelha', () => {
  const c = client();
  assert.equal(c.run('fmBugDropId("happy_halloween", 0)'), 'horror_cup_inicial');
  assert.equal(c.run('fmBugDropId("coffin_halloween", REGION_ROWS * 4 - 1)'), 'horror_cup_inicial');
  assert.equal(c.run('fmBugDropId("hollowhop_pascoa", REGION_ROWS * 4)'), 'pumpkin_head_avancado');
  assert.equal(c.run('fmBugDropId("wendigo_pascoa", REGION_ROWS * 8)'), 'pumpkin_head_avancado');
  assert.equal(c.run('fmBugDropId("santa_natal", 0)'), null);
  assert.equal(c.run('fmBugDropId("unknown", 0)'), null);
  assert.equal(c.run('bossesOfRegion(0).some(id => BOSSES[id].bug)'), false);
});
