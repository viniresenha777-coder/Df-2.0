begin;
create index if not exists doacoes_cla_valor_idx on fm_cla.doacoes (cla) include (valor);

create or replace function fm_cla.stats_doacao()
returns jsonb language sql stable security definer set search_path = '' as $$
  with membro as (
    select cla from fm_cla.participacoes where jogador = auth.uid() and saiu_em is null
  ), marcos(meta, armas, coletes, blueprints) as (
    values (20000000,10,0,0), (40000000,10,10,0),
           (100000000,10,10,5), (400000000,20,20,10)
  ), historico as (
    select coalesce(sum(d.valor),0) as total from fm_cla.doacoes d join membro m on m.cla=d.cla
  )
  select jsonb_build_object('total',total,'marcos',
    (select jsonb_agg(to_jsonb(m) order by meta) from marcos m),
    'ativos',(select to_jsonb(m) from marcos m where meta<=total order by meta desc limit 1))
  from historico where exists(select 1 from membro)
$$;
revoke all on function fm_cla.stats_doacao() from public, anon;
grant execute on function fm_cla.stats_doacao() to authenticated;

create or replace function public.fm_cla_estado_com_stats()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select case when stats is null then null else public.fm_cla_estado_cofre() || jsonb_build_object('statsDoacao',stats) end
  from (select fm_cla.stats_doacao() as stats) s
$$;
revoke all on function public.fm_cla_estado_com_stats() from public, anon;
grant execute on function public.fm_cla_estado_com_stats() to authenticated;
commit;
