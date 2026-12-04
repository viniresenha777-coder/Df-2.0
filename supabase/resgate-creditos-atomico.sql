create or replace function public.fm_compra_resgatar_atomico(compra uuid, versao uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  conta uuid := auth.uid();
  pedido public.fm_compras%rowtype;
  partida public.fm_partidas%rowtype;
  proximo uuid := gen_random_uuid();
  dados jsonb;
  caixa jsonb;
  saldo integer;
  confirmado jsonb;
begin
  if conta is null then raise exception 'Entre na sua conta para resgatar.'; end if;
  select * into pedido from public.fm_compras
    where id = compra and jogador = conta for update;
  if not found or pedido.status <> 'pago' then
    return jsonb_build_object('entregues',0);
  end if;
  if pedido.pago_em is null or pedido.creditos is null or pedido.creditos <= 0 then
    raise exception 'Pagamento sem créditos confirmados.';
  end if;
  select * into partida from public.fm_partidas where jogador=conta for update;
  if not found or versao is null or partida.revisao is distinct from versao then
    raise exception 'O save mudou. Reabra o jogo para sincronizar.';
  end if;
  dados := partida.progresso;
  saldo := coalesce((dados->>'credits')::integer,0);
  caixa := case when jsonb_typeof(dados->'inbox')='array' then dados->'inbox' else '[]'::jsonb end;
  if exists (select 1 from jsonb_array_elements(caixa) m where m->>'id'='compra-'||compra::text) then
    raise exception 'Pedido já consta no save. É necessário reconciliar o status.';
  end if;
  insert into fm_passe.creditos_resgate_autorizado
    (jogador,revisao_anterior,revisao_nova,saldo_anterior,valor,transacao)
  values(conta,versao,proximo,saldo,pedido.creditos,txid_current());
  dados := jsonb_set(dados,'{credits}',to_jsonb(saldo+pedido.creditos));
  dados := jsonb_set(dados,'{inbox}',caixa||jsonb_build_array(jsonb_build_object(
    'id','compra-'||compra::text,
    'text','Compra aprovada: +'||pedido.creditos||' créditos.',
    'createdAt',floor(extract(epoch from clock_timestamp())*1000)::bigint,
    'read',false)));
  update public.fm_partidas set progresso=dados,revisao=proximo,atualizado_em=now()
    where jogador=conta and revisao=versao returning progresso into confirmado;
  if confirmado is distinct from dados then
    raise exception 'O servidor não gravou o saldo. O pedido continua pago.';
  end if;
  delete from fm_passe.creditos_resgate_autorizado
    where jogador=conta and revisao_nova=proximo and transacao=txid_current();
  update public.fm_compras set status='resgatado',resgatado_em=now()
    where id=pedido.id and jogador=conta and status='pago';
  if not found then raise exception 'O pedido mudou durante o resgate.'; end if;
  return jsonb_build_object('entregues',pedido.creditos,'saldo',(confirmado->>'credits')::integer,
    'revisao',proximo,'progresso',confirmado);
end;
$$;
revoke all on function public.fm_compra_resgatar_atomico(uuid,uuid) from public, anon;
grant execute on function public.fm_compra_resgatar_atomico(uuid,uuid) to authenticated;
