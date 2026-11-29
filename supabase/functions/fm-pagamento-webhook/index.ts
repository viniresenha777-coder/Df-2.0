// Fronteira Morta — aviso do Mercado Pago (webhook). Nunca confia no conteúdo do aviso:
// consulta o pagamento na API do Mercado Pago e só marca o pedido como "pago" se estiver aprovado,
// em reais e com o valor exato do pacote. O jogo resgata os créditos com fm_compra_resgatar.
// Segredos: MP_ACCESS_TOKEN e (recomendado) MP_WEBHOOK_SECRET — a "assinatura secreta" dos webhooks no painel do Mercado Pago.
import { createClient } from "npm:@supabase/supabase-js@2";
import { adminKey, pagamentoAprovado } from "../_shared/pagamentos.ts";

async function hmacHex(secret: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
  return [...new Uint8Array(s)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const ok = () => new Response("ok", { status: 200 });

Deno.serve(async (req) => {
  const url = new URL(req.url);
  let body: any = {};
  try { body = await req.json(); } catch { /* aviso sem corpo */ }
  const tipo = body.type || body.topic || url.searchParams.get("type") || url.searchParams.get("topic");
  const id = String(body?.data?.id || url.searchParams.get("data.id") || url.searchParams.get("id") || "");
  if (tipo !== "payment" || !/^\d+$/.test(id)) return ok();

  // assinatura do Mercado Pago (x-signature: ts=...,v1=...)
  const segredo = Deno.env.get("MP_WEBHOOK_SECRET");
  if (segredo) {
    const sig = req.headers.get("x-signature") || "", rid = req.headers.get("x-request-id") || "";
    const parts = Object.fromEntries(sig.split(",").map((p) => p.trim().split("=")));
    const manifest = `id:${id};request-id:${rid};ts:${parts.ts};`;
    if (!parts.v1 || (await hmacHex(segredo, manifest)) !== parts.v1) return new Response("assinatura", { status: 401 });
  }

  const token = Deno.env.get("MP_ACCESS_TOKEN") || "";
  if (!token) return ok();
  const r = await fetch(`https://api.mercadopago.com/v1/payments/${id}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return new Response("consulta", { status: 502 });   // Mercado Pago tenta de novo depois
  const pg = await r.json();
  const ref = String(pg.external_reference || "");
  if (!/^[0-9a-f-]{36}$/.test(ref)) return ok();

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, adminKey(), { auth: { persistSession: false } });
  const { data: c, error } = await admin.from("fm_compras").select("id,status,valor,criado_em").eq("id", ref).maybeSingle();
  if (error) return new Response("consulta pedido", { status: 502 });
  if (!c) return ok();

  if (pagamentoAprovado(c, pg)) {
    // A confirmação do provedor pode chegar depois do prazo de checkout.
    const { error: updateError } = await admin.from("fm_compras").update({ status: "pago", pago_em: new Date().toISOString(), mp_pagamento: id })
      .eq("id", ref).in("status", ["pendente", "expirado"]);
    if (updateError) return new Response("confirmacao", { status: 502 });
  } else if (["refunded", "charged_back"].includes(pg.status)) {
    // estorno/cancelamento: o pedido vira "estornado" (se já tinha sido resgatado, resgatado_em fica preenchido
    // e o administrador vê no painel que os créditos já tinham sido entregues)
    if (c.status !== "estornado") {
      await admin.from("fm_compras").update({ status: "estornado", mp_pagamento: id }).eq("id", ref);
      // créditos já entregues: tira da conta (até zero) e registra para o administrador
      if (c.status === "resgatado") {
        const { data: comp } = await admin.from("fm_compras").select("jogador,creditos").eq("id", ref).maybeSingle();
        const { data: part } = comp ? await admin.from("fm_partidas").select("progresso").eq("jogador", comp.jogador).maybeSingle() : { data: null };
        if (comp && part) {
          const antes = Number(part.progresso?.credits) || 0, depois = Math.max(0, antes - comp.creditos);
          await admin.from("fm_partidas").update({ progresso: { ...part.progresso, credits: depois }, revisao: crypto.randomUUID() }).eq("jogador", comp.jogador);
          await admin.from("fm_suspeitas").insert({ jogador: comp.jogador, motivo: `estorno de pagamento: -${comp.creditos} créditos (${antes} -> ${depois})`, antes: null, depois: null });
        }
      }
    }
  }
  return ok();
});
