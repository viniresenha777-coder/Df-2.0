begin;
create schema if not exists fm_movimentos;
revoke all on schema fm_movimentos from public, anon, authenticated;
create table if not exists fm_movimentos.banco_bau (
  id bigint generated always as identity primary key,
  jogador uuid not null,
  revisao uuid not null,
  registrado_em timestamptz not null default statement_timestamp(),
  banco_delta numeric not null,
  bau_delta jsonb not null
);
create index if not exists fm_banco_bau_jogador_idx on fm_movimentos.banco_bau (jogador, registrado_em desc);
alter table fm_movimentos.banco_bau enable row level security;
revoke all on fm_movimentos.banco_bau from public, anon, authenticated;

create or replace function fm_movimentos.registrar_banco_bau()
returns trigger language plpgsql security definer set search_path = pg_catalog as $audit$
declare
  banco_antes text := old.progresso->>'bank';
  banco_depois text := new.progresso->>'bank';
  bau_antes jsonb := old.progresso->'vault';
  bau_depois jsonb := new.progresso->'vault';
  dinheiro numeric;
  itens jsonb := '[]'::jsonb;
begin
  dinheiro := (case when banco_depois ~ '^[0-9]{1,18}$' then banco_depois::numeric else 0 end)
            - (case when banco_antes ~ '^[0-9]{1,18}$' then banco_antes::numeric else 0 end);
  if bau_antes is distinct from bau_depois then
    with registros as (
      select registro, lado
      from (values (bau_antes,-1),(bau_depois,1)) b(conteudo,lado)
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(conteudo) = 'array' then conteudo else '[]'::jsonb end) registro
    ), diferencas as (
      select registro->>'kind' as tipo, registro->>'id' as item,
        sum(lado * case when registro->>'qty' ~ '^[0-9]{1,12}$' then (registro->>'qty')::numeric else 1 end) as quantidade
      from registros
      where jsonb_typeof(registro) = 'object' and registro->>'kind' is not null
      group by 1,2
    )
    select coalesce(jsonb_agg(jsonb_build_object('tipo',tipo,'item',item,'quantidade',quantidade)
      order by tipo,item), '[]'::jsonb)
    into itens from diferencas where quantidade <> 0;
  end if;
  if dinheiro <> 0 or itens <> '[]'::jsonb then
    insert into fm_movimentos.banco_bau (jogador,revisao,banco_delta,bau_delta)
    values (new.jogador,new.revisao,dinheiro,itens);
  end if;
  return new;
end;
$audit$;
revoke all on function fm_movimentos.registrar_banco_bau() from public, anon, authenticated;
create or replace trigger fm_registrar_banco_bau
after update on public.fm_partidas
for each row
when (old.progresso->'bank' is distinct from new.progresso->'bank'
   or old.progresso->'vault' is distinct from new.progresso->'vault')
execute function fm_movimentos.registrar_banco_bau();
commit;

