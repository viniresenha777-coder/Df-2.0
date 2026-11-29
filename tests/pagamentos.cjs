const assert = require('node:assert/strict');
const test = require('node:test');
const { conferirPedido, prazoDoPedido, pagamentoAprovado } = require('../supabase/functions/_shared/pagamentos.ts');

const pedido = { id: 'pedido-teste', valor: 59.90, criado_em: '2026-11-28T22:00:00Z' };
const vence = Date.parse(prazoDoPedido(pedido.criado_em));
const aprovado = { id: 12345, external_reference: pedido.id, status: 'approved', currency_id: 'BRL', transaction_amount: 59.9 };
const resposta = (results, total = results.length) => async () => Response.json({ results, paging: { total } });

test('pedido só expira após uma consulta bem-sucedida no prazo de 20 minutos', async () => {
  assert.equal(new Date(vence).toISOString(), '2026-11-28T22:20:00.000Z');
  assert.equal(await conferirPedido(pedido, 'teste', resposta([]), () => vence - 1), null);
  assert.deepEqual(await conferirPedido(pedido, 'teste', resposta([]), () => vence), { status: 'expirado' });
  const indisponivel = async () => new Response(null, { status: 504 });
  await assert.rejects(conferirPedido(pedido, 'teste', indisponivel, () => vence), /HTTP 504/);
  await assert.rejects(conferirPedido(pedido, 'teste', resposta([], 1), () => vence), /consulta incompleta/);
});

test('aprovação válida tem prioridade no prazo final', async () => {
  const request = async (url, requestOptions) => {
    assert.equal(new URL(url).searchParams.get('external_reference'), pedido.id);
    assert.equal(requestOptions.headers.Authorization, 'Bearer teste');
    return Response.json({ results: [aprovado] });
  };
  assert.deepEqual(await conferirPedido(pedido, 'teste', request, () => vence), {
    status: 'pago', pago_em: '2026-11-28T22:20:00.000Z', mp_pagamento: '12345',
  });
  assert.equal(pagamentoAprovado(pedido, { ...aprovado, transaction_amount: 59.89 }), false);
  assert.equal(pagamentoAprovado(pedido, { ...aprovado, currency_id: 'USD' }), false);
  assert.equal(pagamentoAprovado(pedido, { ...aprovado, external_reference: 'outro' }), false);
  assert.equal(pagamentoAprovado(pedido, { ...aprovado, status: 'pending' }), false);
});
