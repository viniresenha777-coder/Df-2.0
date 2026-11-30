begin;

do $migration$
declare
  definicao text := pg_get_functiondef('public.fm_passe_resgatar(integer,text,smallint,uuid,text)'::regprocedure);
  anterior constant text := $old$      campo := array['clothesOwned'];
      carga := coalesce(partida.progresso #> campo, '{}'::jsonb);
      if jsonb_typeof(carga) is distinct from 'object' then
        return jsonb_build_object('status', 'pendente', 'motivo', 'inventario_indisponivel');
      end if;
      if carga->codigo = 'true'::jsonb or partida.progresso #>> '{clothing,pack}' = codigo then
        return jsonb_build_object('status', 'pendente', 'motivo', 'mochila_ja_possuida');
      end if;
      recebido := statement_timestamp();
      insert into fm_passe.exemplares(jogador,temporada,item,recebido_em,libera_em)
      values(conta,p_temporada,codigo,recebido,recebido + interval '365 days');
      novo := carga || jsonb_build_object(codigo,true);$old$;
  novo constant text := $new$      if p_calibre is distinct from 'mochila_por_exemplar' then
        raise exception using errcode = '55000', message = 'Atualize o jogo e reabra o Passe para receber a mochila.';
      end if;
      campo := array['passBackpacks'];
      carga := coalesce(partida.progresso #> campo, '{}'::jsonb);
      if jsonb_typeof(carga) is distinct from 'object' then
        return jsonb_build_object('status', 'pendente', 'motivo', 'inventario_indisponivel');
      end if;
      recebido := statement_timestamp();
      insert into fm_passe.exemplares(jogador,temporada,item,recebido_em,libera_em)
      values(conta,p_temporada,codigo,recebido,recebido + interval '365 days')
      returning id into exemplar;
      liberacao_ms := floor(extract(epoch from recebido + interval '365 days') * 1000)::bigint;
      novo := carga || jsonb_build_object(exemplar::text,
        jsonb_build_object('id',codigo,'passRelease',liberacao_ms,'semTroca',true));$new$;
  ocorrencias integer;
begin
  ocorrencias := (length(definicao) - length(replace(definicao, anterior, ''))) / length(anterior);
  if ocorrencias = 1 then
    execute replace(definicao, anterior, novo);
  elsif ocorrencias <> 0 or position(novo in definicao) = 0 then
    raise exception 'A regra atual de resgate de mochilas é diferente da esperada.';
  end if;
end;
$migration$;

commit;
