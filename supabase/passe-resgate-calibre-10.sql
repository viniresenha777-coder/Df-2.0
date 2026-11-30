begin;

do $migration$
declare
  definicao text := pg_get_functiondef('public.fm_passe_resgatar_municao(integer,text,smallint,text,uuid)'::regprocedure);
  padrao constant text := $regex$p_calibre\s+not\s+in\s*\(([^)]*)\)$regex$;
  lista text[];
begin
  select array_agg(m[1]) into lista from regexp_matches(definicao, padrao, 'gi') as m;
  if coalesce(cardinality(lista), 0) <> 1 or position('''12.7mm Rifle''' in lista[1]) = 0 then
    raise exception 'A lista de calibres da função de resgate difere da versão esperada.';
  end if;

  if position('''10 Gauge''' in lista[1]) = 0 then
    execute regexp_replace(definicao, padrao,
      $new$p_calibre not in (\1, '10 Gauge')$new$, 'i');
  end if;
end;
$migration$;

commit;
