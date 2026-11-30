begin;

create or replace function public.fm_passe_situacao_recompensas(p_temporada integer)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'ativa', t.publicada and statement_timestamp() >= t.inicio and statement_timestamp() < t.fim,
    'giros', coalesce(p.giros, 0),
    'roleta', to_regprocedure('public.fm_passe_girar(integer,uuid)') is not null
      and to_regprocedure('public.fm_passe_receber_blueprint(uuid,uuid)') is not null,
    'resgates', coalesce((
      select jsonb_object_agg(r.passe || ':' || r.etapa, jsonb_build_object(
        'entregue', r.entregue_em is not null, 'calibre', r.item->>'calibre'))
      from fm_passe.resgates r
      where r.jogador = auth.uid() and r.temporada = t.id
    ), '{}'::jsonb),
    'sorteio_pendente', (
      select jsonb_build_object('operacao', s.operacao, 'blueprint', s.blueprint)
      from fm_passe.sorteios s
      where s.jogador = auth.uid() and s.temporada = t.id and s.entregue_em is null
      order by s.giro limit 1
    )
  )
  from fm_passe.temporadas t
  left join fm_passe.progresso p on p.temporada = t.id and p.jogador = auth.uid()
  where t.id = p_temporada and auth.uid() is not null and not public.fm_esta_banido(auth.uid());
$$;

revoke all on function public.fm_passe_situacao_recompensas(integer) from public, anon, authenticated;
grant execute on function public.fm_passe_situacao_recompensas(integer) to authenticated;

commit;
