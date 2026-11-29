-- Aplica as mesmas metas do passe/catalogo.json à Temporada 1.
begin;

do $$
declare
  etapas_esperadas constant integer[] := array[1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  metas_anteriores constant integer[] := array[100, 250, 500, 1000, 1500, 2500, 4000, 6000, 8000, 10000];
  metas_novas constant integer[] := array[200, 500, 1000, 2000, 3000, 5000, 8000, 12000, 16000, 20000];
  etapas_atuais integer[];
  metas_atuais integer[];
begin
  select array_agg(etapa::integer order by etapa), array_agg(abates::integer order by etapa)
    into etapas_atuais, metas_atuais
    from (
      select etapa, abates from fm_passe.etapas
      where temporada = 1 order by etapa for update
    ) as atuais;

  if etapas_atuais is distinct from etapas_esperadas then
    raise exception 'As etapas da Temporada 1 diferem das esperadas.';
  end if;
  if metas_atuais = metas_novas then
    return;
  end if;
  if metas_atuais is distinct from metas_anteriores then
    raise exception 'As metas atuais da Temporada 1 diferem das esperadas.';
  end if;

  -- Primeiro move as maiores metas para evitar colisões na chave única.
  for indice in reverse 10..1 loop
    update fm_passe.etapas
      set abates = metas_novas[indice]
      where temporada = 1 and etapa = indice;
  end loop;
end
$$;

commit;
