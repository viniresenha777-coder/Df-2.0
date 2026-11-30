-- Ranking da temporada ativa. Não altera partidas, compras ou recompensas.
begin;
create schema if not exists fm_ranking_private;
revoke all on schema fm_ranking_private from public, anon, authenticated;
grant usage on schema fm_ranking_private to authenticated;

create or replace function fm_ranking_private.passe_ativo_detalhes()
returns table(posicao bigint,nome text,abates integer,passes text[],temporada_id integer,temporada_nome text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception using errcode='42501', message='Entre na conta do jogo.';
  end if;
  return query
  with temporada as (
    select t.id,t.nome from fm_passe.temporadas t
    where t.publicada and now() >= t.inicio and now() < t.fim
    order by t.id desc limit 1
  ), compradores as (
    select c.jogador,c.temporada,array_agg(distinct c.passe::text) as tipos from fm_passe.compras c
    join temporada t on t.id=c.temporada
    where not exists(select 1 from public.fm_administradores a where a.jogador=c.jogador)
    group by c.jogador,c.temporada
  ), placar as (
    select p.nome::text as jogador_nome, coalesce(pr.abates,0)::integer as total,c.tipos,t.id::integer as tid,t.nome::text as tnome
    from compradores c join temporada t on t.id=c.temporada join public.fm_perfis p on p.jogador=c.jogador
    left join fm_passe.progresso pr on pr.jogador=c.jogador and pr.temporada=c.temporada
    where lower(trim(p.nome)) <> 'marcos adm'
  )
  select rank() over(order by s.total desc),s.jogador_nome,s.total,s.tipos,s.tid,s.tnome
  from placar s order by s.total desc,s.jogador_nome limit 100;
end;
$$;
revoke all on function fm_ranking_private.passe_ativo_detalhes() from public, anon, authenticated;
grant execute on function fm_ranking_private.passe_ativo_detalhes() to authenticated;

create or replace function public.fm_passe_ranking_detalhes()
returns table(posicao bigint,nome text,abates integer,passes text[],temporada_id integer,temporada_nome text)
language sql stable security invoker set search_path = ''
as $$ select * from fm_ranking_private.passe_ativo_detalhes(); $$;
revoke all on function public.fm_passe_ranking_detalhes() from public, anon, authenticated;
grant execute on function public.fm_passe_ranking_detalhes() to authenticated;
commit;
