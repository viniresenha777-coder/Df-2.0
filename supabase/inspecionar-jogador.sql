begin;

create or replace function public.fm_inspecionar_jogador(p_jogador uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'nome', perfil.nome,
    'banco', case when partida.progresso->>'bank' ~ '^[0-9]{1,15}$'
      then (partida.progresso->>'bank')::bigint else 0 end,
    'armas', (select jsonb_agg(case when slot->>'kind' = 'weapon'
                       and slot->>'id' ~ '^[a-z0-9_]{1,48}$' then slot->>'id' end order by i)
              from generate_series(0, 2) as slots(i)
              cross join lateral (values (partida.progresso #> array['run','p','slots',i::text])) as item(slot)),
    'roupas', coalesce((select jsonb_object_agg(peca, partida.progresso #>> array['clothing', peca])
               from unnest(array['hat','mask','jacket','pants','boots','pack','cape']) as equipamentos(peca)
               where (partida.progresso #>> array['clothing', peca]) ~ '^[a-z0-9_]{1,48}$'), '{}'::jsonb),
    'colete', case when partida.progresso->>'vest' ~ '^[0-9]{1,8}$'
      then case when (partida.progresso->>'vest')::integer < 11 then (partida.progresso->>'vest')::integer
           when (partida.progresso #>> array['giftVests', partida.progresso->>'vest', 'id']) ~ '^([0-9]|10|11)$'
           then (partida.progresso #>> array['giftVests', partida.progresso->>'vest', 'id'])::integer end end,
    'colete_durabilidade', case
      when jsonb_typeof(partida.progresso #> array['vestDur', partida.progresso->>'vest']) = 'number'
      then greatest(0, least(100, (partida.progresso #>> array['vestDur', partida.progresso->>'vest'])::numeric))
      when partida.progresso->>'vest' ~ '^[0-9]{1,8}$' then 100 end,
    'mostrar_colete', partida.progresso->'vestShow' is distinct from 'false'::jsonb
  )
  from public.fm_perfis as perfil
  join public.fm_partidas as partida on partida.jogador = perfil.jogador
  where perfil.jogador = p_jogador
    and (select auth.uid()) is not null
    and not public.fm_esta_banido((select auth.uid()))
    and not public.fm_esta_banido(p_jogador);
$$;

revoke all on function public.fm_inspecionar_jogador(uuid) from public, anon, authenticated;
grant execute on function public.fm_inspecionar_jogador(uuid) to authenticated;

create or replace function public.fm_inspecionar_vendedor(p_anuncio uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select public.fm_inspecionar_jogador(anuncio.seller)
  from fm_market.listings as anuncio
  where anuncio.id = p_anuncio
    and (select auth.uid()) is not null
    and (anuncio.state = 'open' or (anuncio.state = 'sold' and anuncio.seller = (select auth.uid())));
$$;

revoke all on function public.fm_inspecionar_vendedor(uuid) from public, anon, authenticated;
grant execute on function public.fm_inspecionar_vendedor(uuid) to authenticated;

commit;
