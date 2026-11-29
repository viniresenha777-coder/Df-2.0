import { createClient } from "npm:@supabase/supabase-js@2";
import { adminKey, conferirPedido, type Pedido } from "../_shared/pagamentos.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const chave = req.headers.get("x-fm-cron-secret") || "";
  if (!/^[0-9a-f]{64}$/.test(chave)) return new Response(null, { status: 401 });

  const token = Deno.env.get("MP_ACCESS_TOKEN");
  const url = Deno.env.get("SUPABASE_URL");
  const key = adminKey();
  if (!token || !url || !key) return Response.json({ erro: "nao_configurado" }, { status: 503 });
  const admin = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await admin.rpc("fm_compras_reconciliar_lote", { p_chave: chave });
  if (error?.code === "42501") return new Response(null, { status: 401 });
  if (error) return Response.json({ erro: "lote" }, { status: 502 });

  const pedidos: Pedido[] = data ?? [];
  let falhas = 0;
  for (let i = 0; i < pedidos.length; i += 5) {
    const resultados = await Promise.allSettled(pedidos.slice(i, i + 5).map(async pedido => {
      const alteracao = await conferirPedido(pedido, token);
      if (!alteracao) return;
      const anteriores = alteracao.status === "pago" ? ["pendente", "expirado"] : ["pendente"];
      const { error: updateError } = await admin.from("fm_compras").update(alteracao)
        .eq("id", pedido.id).in("status", anteriores);
      if (updateError) throw new Error("Falha ao gravar estado do pedido");
    }));
    falhas += resultados.filter(r => r.status === "rejected").length;
  }
  return Response.json({ consultados: pedidos.length, falhas }, { status: falhas ? 502 : 200 });
});
