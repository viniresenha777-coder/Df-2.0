export const PRAZO_PEDIDO_MS = 20 * 60 * 1000;

export type Pedido = { id: string; valor: number | string; criado_em: string };

export function prazoDoPedido(criadoEm: string) {
  return new Date(Date.parse(criadoEm) + PRAZO_PEDIDO_MS).toISOString();
}

export function pagamentoAprovado(pedido: Pedido, dados: unknown) {
  if (!dados || typeof dados !== "object") return false;
  const pagamento = dados as { external_reference?: string; status?: string; id?: string | number; currency_id?: string; transaction_amount?: string | number };
  return pagamento?.external_reference === pedido.id && pagamento.status === "approved" &&
    /^\d+$/.test(String(pagamento.id)) && pagamento.currency_id === "BRL" &&
    Math.round(Number(pagamento.transaction_amount) * 100) === Math.round(Number(pedido.valor) * 100);
}

export async function conferirPedido(pedido: Pedido, token: string, request = fetch, agora = Date.now) {
  const consultaEm = agora();
  const query = new URLSearchParams({ external_reference: pedido.id, sort: "date_created", criteria: "desc", limit: "50" });
  const resposta = await request(`https://api.mercadopago.com/v1/payments/search?${query}`, {
    headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000),
  });
  if (!resposta.ok) throw new Error(`Mercado Pago: consulta HTTP ${resposta.status}`);
  const dados = await resposta.json();
  if (!Array.isArray(dados.results)) throw new Error("Mercado Pago: consulta sem resultados válidos");
  const aprovado = dados.results.find((p: unknown) => pagamentoAprovado(pedido, p));
  if (aprovado) return { status: "pago" as const, pago_em: new Date(agora()).toISOString(), mp_pagamento: String(aprovado.id) };
  if (Number(dados.paging?.total) > dados.results.length) throw new Error("Mercado Pago: consulta incompleta");
  return consultaEm >= Date.parse(pedido.criado_em) + PRAZO_PEDIDO_MS ? { status: "expirado" as const } : null;
}

export function adminKey() {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || ""; }
  catch { return ""; }
}
