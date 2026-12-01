begin;

create or replace function public.fm_inspecionar_jogador(p_jogador uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'nome', perfil.nome,
    'nivel', case when partida.progresso #>> '{char,level}' ~ '^([1-9][0-9]?|1[0-9]{2}|200)$'
      then (partida.progresso #>> '{char,level}')::integer end,
    'abates', case when partida.progresso #>> '{stats,kills}' ~ '^[0-9]{1,15}$'
      then (partida.progresso #>> '{stats,kills}')::bigint end,
    'xp', case when partida.progresso #>> '{char,xp}' ~ '^[0-9]{1,15}(\.[0-9]{1,15})?$'
      then (partida.progresso #>> '{char,xp}')::numeric end,
    'dinheiro', case when partida.progresso #>> '{run,g,money}' ~ '^[0-9]{1,15}$'
      then (partida.progresso #>> '{run,g,money}')::bigint end,
    'profissao', case when partida.progresso->>'prof' in ('atleta','militar','medico','atirador','lutador','catador','mecanico','batedor')
      then partida.progresso->>'prof' end,
    'banco', case when partida.progresso->>'bank' ~ '^[0-9]{1,15}$'
      then (partida.progresso->>'bank')::bigint else 0 end,
    'armas', (select jsonb_agg(case when slot->>'kind' = 'weapon'
                       and slot->>'id' ~ '^[a-z0-9_]{1,48}$' then slot->>'id' end order by i)
              from generate_series(0, 2) as slots(i)
              cross join lateral (values (partida.progresso #> array['run','p','slots',i::text])) as item(slot)),
    'municao', (select jsonb_agg(case when slot->>'kind' = 'weapon'
                        and slot->>'ammo' ~ '^[0-9]{1,5}$' then (slot->>'ammo')::integer end order by i)
                from generate_series(0, 2) as slots(i)
                cross join lateral (values (partida.progresso #> array['run','p','slots',i::text])) as item(slot)),
    'arma_melhorias', (select jsonb_agg(case when slot->>'kind' = 'weapon' then jsonb_build_object(
                      'acc', case when slot #>> '{up,acc}' ~ '^[0-9]{1,2}$' then (slot #>> '{up,acc}')::integer end,
                      'dmg', case when slot #>> '{up,dmg}' ~ '^[0-9]{1,2}$' then (slot #>> '{up,dmg}')::integer end,
                      'rel', case when slot #>> '{up,rel}' ~ '^[0-9]{1,2}$' then (slot #>> '{up,rel}')::integer end,
                      'abates', case when slot->>'passKills' ~ '^[0-9]{1,5}$' then (slot->>'passKills')::integer end)
                     end order by i)
                     from generate_series(0, 2) as slots(i)
                     cross join lateral (values (partida.progresso #> array['run','p','slots',i::text])) as item(slot)),
    'implantes', (select jsonb_agg(case when item->>'id' ~ '^[a-z0-9_]{1,48}$' then jsonb_build_object(
                    'id', item->>'id',
                    'alloc', (select jsonb_object_agg(k, v) from
                      jsonb_each(case when jsonb_typeof(item->'alloc') = 'object' then item->'alloc' else '{}'::jsonb end) as skill(k,v)
                      where k in ('exp','firepower','thick','agility','hunter','armorFind','ammoLoot','greed','searchSpeed',
                                  'miscFind','endurance','crit','reload','vigor','metabolism','regen','silence','saver','scavenger',
                                  'stealthImp','accImp','atkSpeed','miscBlueprintFind','lootSpots','bossRare','luck')
                        and v::text ~ '^[0-9]{1,2}$')
                  ) end order by ordem)
                  from jsonb_array_elements(case when jsonb_typeof(partida.progresso->'installed') = 'array'
                    then partida.progresso->'installed' else '[]'::jsonb end) with ordinality as slots(item,ordem)
                  where ordem <= 14),
    'atributos', coalesce((select jsonb_object_agg(chave, value::integer)
                   from unnest(array['endurance','str','armor','agi','acc','crit','reload','melee','pistols','rifles','shotguns','machinegun']) as attrs(chave)
                   cross join lateral (values (partida.progresso #>> array['char','attrs',chave])) as attr(value)
                   where value ~ '^([0-9]{1,2}|1[01][0-9]|120)$'), '{}'::jsonb),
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
    'colete_melhorias', (select jsonb_object_agg(k, val::integer) from unnest(array['armor','speed']) as stat(k)
      cross join lateral (values (partida.progresso #>> array['vestUpgrades', partida.progresso->>'vest',k])) as stat_value(val)
      where val ~ '^([0-9]|1[0-9]|2[0-4])$'),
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
