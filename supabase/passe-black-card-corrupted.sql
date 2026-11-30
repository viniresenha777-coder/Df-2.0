begin;

do $migration$
declare
  definicao text := pg_get_functiondef('public.fm_passe_resgatar(integer,text,smallint,uuid,text)'::regprocedure);
  anterior constant text := $old$elsif tipo = 'colete' and codigo in ('5','6') and quantidade = 1 then$old$;
  novo constant text := $new$elsif tipo = 'colete' and codigo in ('5','6','11') and quantidade = 1 then
      if codigo = '11' and p_calibre is distinct from 'colete_corrupted' then
        raise exception using errcode = '55000', message = 'Atualize o jogo e reabra o Passe para receber o Colete Corrupted.';
      end if;$new$;
  premio constant jsonb := '{"id":"11","nome":"Colete Corrupted","arte":"vests/vest-corrupted.png","raridade":"mitica"}';
begin
  if position(novo in definicao) = 0 then
    if length(definicao) - length(replace(definicao, anterior, '')) <> length(anterior) then
      raise exception 'A entrega de coletes difere da versão esperada.';
    end if;
    execute replace(definicao, anterior, novo);
  end if;

  update fm_passe.recompensas
  set item = item || premio
  where temporada = 1 and passe = 'black' and etapa = 5
    and item->>'tipo' = 'colete' and item->>'id' = '5';

  if not exists (
    select 1 from fm_passe.recompensas where temporada = 1 and passe = 'black' and etapa = 5
      and item->>'tipo' = 'colete' and item @> premio
  ) then
    raise exception 'A recompensa do Black Card diverge do catálogo esperado.';
  end if;

  update fm_passe.resgates
  set item = item || premio
  where temporada = 1 and passe = 'black' and etapa = 5 and entregue_em is null
    and item->>'tipo' = 'colete' and item->>'id' = '5';

  if not exists (
    select 1 from pg_constraint where conrelid = 'fm_market.listings'::regclass
      and conname = 'market_bloqueia_colete_corrupted'
  ) then
    alter table fm_market.listings add constraint market_bloqueia_colete_corrupted
      check (not (item->>'kind' = 'vest' and item->>'id' = '11')) not valid;
  end if;
end;
$migration$;

commit;
