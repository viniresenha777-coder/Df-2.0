-- Configuração editável do Evento Bug. Preserva a agenda e todos os valores
-- existentes; aplicar esta migração não inicia nem agenda o evento.

create function public.fm_evento_bug_temas_validos(p_temas jsonb)
returns boolean
language plpgsql
immutable
parallel safe
security invoker
set search_path = ''
as $$
declare
  tema text;
  atributo text;
  configuracao jsonb;
  valor numeric;
  limite numeric;
  texto text;
  atributos constant text[] := array['exp','hunter','armorFind','greed','lootSpots','thick'];
begin
  if pg_catalog.jsonb_typeof(p_temas) is distinct from 'object'
    or not (p_temas ?& array['natal','halloween','pascoa'])
    or p_temas - array['natal','halloween','pascoa'] <> '{}'::jsonb then
    return false;
  end if;
  foreach tema in array array['natal','halloween','pascoa'] loop
    configuracao := p_temas -> tema;
    if pg_catalog.jsonb_typeof(configuracao) is distinct from 'object'
      or not (configuracao ?& array['nome','bonus','rotulos'])
      or configuracao - array['nome','bonus','rotulos'] <> '{}'::jsonb
      or pg_catalog.jsonb_typeof(configuracao -> 'nome') is distinct from 'string' then
      return false;
    end if;
    texto := configuracao ->> 'nome';
    if pg_catalog.char_length(pg_catalog.btrim(texto)) not between 1 and 28
      or pg_catalog.char_length(texto) > 28 or texto ~ '[[:cntrl:]]' then
      return false;
    end if;
    if pg_catalog.jsonb_typeof(configuracao -> 'bonus') is distinct from 'object'
      or pg_catalog.jsonb_typeof(configuracao -> 'rotulos') is distinct from 'object'
      or not ((configuracao -> 'bonus') ?& atributos)
      or not ((configuracao -> 'rotulos') ?& atributos)
      or (configuracao -> 'bonus') - atributos <> '{}'::jsonb
      or (configuracao -> 'rotulos') - atributos <> '{}'::jsonb then
      return false;
    end if;
    foreach atributo in array atributos loop
      if pg_catalog.jsonb_typeof(configuracao -> 'bonus' -> atributo) is distinct from 'number'
        or pg_catalog.jsonb_typeof(configuracao -> 'rotulos' -> atributo) is distinct from 'string' then
        return false;
      end if;
      valor := (configuracao -> 'bonus' ->> atributo)::numeric;
      limite := case atributo when 'lootSpots' then 100 when 'thick' then 95 else 1000 end;
      if valor < 0 or valor > limite or valor <> pg_catalog.round(valor, 2) then
        return false;
      end if;
      texto := configuracao -> 'rotulos' ->> atributo;
      if pg_catalog.char_length(pg_catalog.btrim(texto)) not between 1 and 40
        or pg_catalog.char_length(texto) > 40 or texto ~ '[[:cntrl:]]' then
        return false;
      end if;
    end loop;
  end loop;
  return true;
end;
$$;
revoke all on function public.fm_evento_bug_temas_validos(jsonb) from public, anon;
grant execute on function public.fm_evento_bug_temas_validos(jsonb) to authenticated, service_role;

alter table public.fm_evento_bug
  add column nome_evento text not null default 'Evento Bug',
  add column tem_missao boolean not null default true,
  add column duracao_minutos integer not null default 2880,
  add column temas jsonb not null default '{
    "natal": {
      "nome": "Natal",
      "bonus": {"exp":100,"hunter":100,"armorFind":100,"greed":100,"lootSpots":30,"thick":10},
      "rotulos": {"exp":"experiência","hunter":"chance de achar armas","armorFind":"chance de achar coletes","greed":"dinheiro encontrado","lootSpots":"lugares com saque","thick":"redução de dano"}
    },
    "halloween": {
      "nome": "Halloween",
      "bonus": {"exp":50,"hunter":50,"armorFind":50,"greed":50,"lootSpots":20,"thick":0},
      "rotulos": {"exp":"experiência","hunter":"chance de achar armas","armorFind":"chance de achar coletes","greed":"dinheiro encontrado","lootSpots":"lugares com saque","thick":"redução de dano"}
    },
    "pascoa": {
      "nome": "Páscoa",
      "bonus": {"exp":100,"hunter":100,"armorFind":100,"greed":100,"lootSpots":30,"thick":10},
      "rotulos": {"exp":"experiência","hunter":"chance de achar armas","armorFind":"chance de achar coletes","greed":"dinheiro encontrado","lootSpots":"lugares com saque","thick":"redução de dano"}
    }
  }'::jsonb,
  add constraint fm_evento_bug_nome_valido check (
    char_length(btrim(nome_evento)) between 1 and 40
    and char_length(nome_evento) <= 40 and nome_evento !~ '[[:cntrl:]]'
  ),
  add constraint fm_evento_bug_minutos_validos check (duracao_minutos between 1 and 43200),
  add constraint fm_evento_bug_temas_validos check (public.fm_evento_bug_temas_validos(temas)),
  add constraint fm_evento_bug_legado_finito check (natal_legado_ate is null or isfinite(natal_legado_ate)),
  drop constraint fm_evento_bug_duracao,
  add constraint fm_evento_bug_duracao check (
    (inicio is null and fim is null and not ativo)
    or (inicio is not null and fim is not null and isfinite(inicio) and isfinite(fim)
      and fim = inicio + duracao_minutos * interval '1 minute')
  );

comment on column public.fm_evento_bug.tem_missao is
  'Habilita os quatro chefes Bug, novos drops e as duas receitas. Itens já adquiridos permanecem.';
comment on column public.fm_evento_bug.temas is
  'Nomes exibidos, rótulos e percentuais dos três temas; zero desativa o respectivo bônus.';
comment on column public.fm_evento_bug.duracao_minutos is
  'Duração global configurável de 1 minuto a 30 dias, inicialmente 48 horas.';

-- Também mantém a revisão correta caso um administrador faça UPDATE direto.
-- O primeiro corte já ocorrido nunca é empurrado para o futuro nem apagado.
create function public.fm_evento_bug_revisar()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.natal_legado_ate is not null and old.natal_legado_ate <= pg_catalog.clock_timestamp() then
    new.natal_legado_ate := least(old.natal_legado_ate, new.inicio);
  elsif new.ativo then
    new.natal_legado_ate := new.inicio;
  else
    new.natal_legado_ate := null;
  end if;
  new.atualizado_em := greatest(pg_catalog.clock_timestamp(), old.atualizado_em + interval '1 microsecond');
  new.atualizado_por := auth.uid();
  return new;
end;
$$;
revoke all on function public.fm_evento_bug_revisar() from public, anon, authenticated;
create trigger fm_evento_bug_revisar
  before update on public.fm_evento_bug
  for each row execute function public.fm_evento_bug_revisar();

create function public.fm_evento_bug_editar(p_alteracoes jsonb, p_revisao timestamptz default null)
returns public.fm_evento_bug
language plpgsql
security invoker
set search_path = ''
as $$
declare
  anterior public.fm_evento_bug;
  resultado public.fm_evento_bug;
  nova public.fm_evento_bug;
  instante timestamptz := pg_catalog.clock_timestamp();
  minutos numeric;
  limpar boolean;
  muda_inicio boolean;
  muda_fim boolean;
  muda_duracao boolean;
begin
  if auth.uid() is null or not public.fm_e_admin() then
    raise exception 'Somente administradores podem configurar o Evento Bug.' using errcode = '42501';
  end if;
  if pg_catalog.jsonb_typeof(p_alteracoes) is distinct from 'object' or p_alteracoes = '{}'::jsonb
    or p_alteracoes - array['nome_evento','tem_missao','duracao_minutos','temas','ativo','inicio','fim'] <> '{}'::jsonb then
    raise exception 'Informe apenas os campos editáveis do evento.' using errcode = '22023';
  end if;

  select e.* into anterior from public.fm_evento_bug as e where e.id for update;
  if not found then
    raise exception 'Configuração do evento indisponível.' using errcode = 'P0002';
  end if;
  if p_revisao is not null and p_revisao is distinct from anterior.atualizado_em then
    raise exception 'O evento foi alterado por outro administrador. Atualize e tente novamente.' using errcode = '40001';
  end if;
  nova := anterior;
  if p_alteracoes ? 'nome_evento' then
    if pg_catalog.jsonb_typeof(p_alteracoes -> 'nome_evento') is distinct from 'string' then
      raise exception 'Informe um nome de evento válido.' using errcode = '22023';
    end if;
    nova.nome_evento := pg_catalog.btrim(p_alteracoes ->> 'nome_evento');
    if pg_catalog.char_length(nova.nome_evento) not between 1 and 40 or nova.nome_evento ~ '[[:cntrl:]]' then
      raise exception 'O nome do evento deve ter de 1 a 40 caracteres.' using errcode = '22023';
    end if;
  end if;
  if p_alteracoes ? 'tem_missao' then
    if pg_catalog.jsonb_typeof(p_alteracoes -> 'tem_missao') is distinct from 'boolean' then
      raise exception 'Escolha Sim ou Não para Tem missão.' using errcode = '22023';
    end if;
    nova.tem_missao := (p_alteracoes ->> 'tem_missao')::boolean;
  end if;
  if p_alteracoes ? 'temas' then
    if not public.fm_evento_bug_temas_validos(p_alteracoes -> 'temas') then
      raise exception 'Nomes, rótulos ou percentuais dos bônus inválidos.' using errcode = '22023';
    end if;
    nova.temas := p_alteracoes -> 'temas';
  end if;
  if p_alteracoes ? 'ativo' then
    if pg_catalog.jsonb_typeof(p_alteracoes -> 'ativo') is distinct from 'boolean' then
      raise exception 'Informe se o evento deve ficar ativo.' using errcode = '22023';
    end if;
    nova.ativo := (p_alteracoes ->> 'ativo')::boolean;
  end if;

  muda_inicio := p_alteracoes ? 'inicio';
  muda_fim := p_alteracoes ? 'fim';
  muda_duracao := p_alteracoes ? 'duracao_minutos';
  limpar := muda_inicio and muda_fim
    and p_alteracoes -> 'inicio' = 'null'::jsonb and p_alteracoes -> 'fim' = 'null'::jsonb;
  if muda_fim and muda_duracao then
    raise exception 'Altere o encerramento ou a duração, um de cada vez.' using errcode = '22023';
  end if;
  if muda_duracao then
    if pg_catalog.jsonb_typeof(p_alteracoes -> 'duracao_minutos') is distinct from 'number' then
      raise exception 'Informe a duração em minutos inteiros.' using errcode = '22023';
    end if;
    minutos := (p_alteracoes ->> 'duracao_minutos')::numeric;
    if minutos not between 1 and 43200 or minutos <> pg_catalog.trunc(minutos) then
      raise exception 'A duração deve ser de 1 minuto a 30 dias.' using errcode = '22023';
    end if;
    nova.duracao_minutos := minutos::integer;
  end if;
  if limpar then
    if nova.ativo then
      raise exception 'Encerre o evento antes de limpar a agenda.' using errcode = '22023';
    end if;
    nova.inicio := null;
    nova.fim := null;
  else
    if muda_inicio then
      if pg_catalog.jsonb_typeof(p_alteracoes -> 'inicio') is distinct from 'string' then
        raise exception 'Informe uma data de início válida.' using errcode = '22023';
      end if;
      begin
        nova.inicio := (p_alteracoes ->> 'inicio')::timestamptz;
      exception when invalid_datetime_format or datetime_field_overflow then
        raise exception 'Informe uma data de início válida.' using errcode = '22023';
      end;
      if not pg_catalog.isfinite(nova.inicio) then
        raise exception 'Informe uma data de início válida.' using errcode = '22023';
      end if;
      nova.inicio := pg_catalog.date_trunc('minute', nova.inicio);
      if nova.inicio is distinct from pg_catalog.date_trunc('minute', anterior.inicio)
        and nova.inicio < pg_catalog.date_trunc('minute', instante - interval '1 minute') then
        raise exception 'Escolha agora ou um horário futuro para iniciar o evento.' using errcode = '22023';
      end if;
    end if;
    if muda_fim then
      if nova.inicio is null then
        raise exception 'Defina o início antes do encerramento.' using errcode = '22023';
      end if;
      if pg_catalog.jsonb_typeof(p_alteracoes -> 'fim') is distinct from 'string' then
        raise exception 'Informe uma data de encerramento válida.' using errcode = '22023';
      end if;
      begin
        nova.fim := (p_alteracoes ->> 'fim')::timestamptz;
      exception when invalid_datetime_format or datetime_field_overflow then
        raise exception 'Informe uma data de encerramento válida.' using errcode = '22023';
      end;
      if not pg_catalog.isfinite(nova.fim) then
        raise exception 'Informe uma data de encerramento válida.' using errcode = '22023';
      end if;
      -- A RPC antiga aceitava segundos. Só uma edição explícita da agenda
      -- alinha esse início antigo para que o encerramento digitado seja exato.
      nova.inicio := pg_catalog.date_trunc('minute', nova.inicio);
      nova.fim := pg_catalog.date_trunc('minute', nova.fim);
      minutos := extract(epoch from (nova.fim - nova.inicio)) / 60;
      if minutos not between 1 and 43200 then
        raise exception 'O encerramento deve ficar entre 1 minuto e 30 dias após o início.' using errcode = '22023';
      end if;
      nova.duracao_minutos := minutos::integer;
    elsif muda_inicio or muda_duracao then
      nova.fim := nova.inicio + nova.duracao_minutos * interval '1 minute';
    end if;
  end if;

  if nova.ativo and (nova.inicio is null or nova.fim is null) then
    raise exception 'Defina o início e o encerramento antes de ativar o evento.' using errcode = '22023';
  end if;
  if nova.ativo and (muda_inicio or muda_fim or muda_duracao or (p_alteracoes ? 'ativo'))
    and nova.fim <= instante then
    raise exception 'Escolha um encerramento futuro ou desative o evento.' using errcode = '22023';
  end if;
  update public.fm_evento_bug as e set
    nome_evento = nova.nome_evento,
    tem_missao = nova.tem_missao,
    duracao_minutos = nova.duracao_minutos,
    temas = nova.temas,
    ativo = nova.ativo,
    inicio = nova.inicio,
    fim = nova.fim
  where e.id returning e.* into resultado;
  return resultado;
end;
$$;
revoke all on function public.fm_evento_bug_editar(jsonb, timestamptz) from public, anon;
grant execute on function public.fm_evento_bug_editar(jsonb, timestamptz) to authenticated;

-- Compatibilidade com clientes anteriores: mesma assinatura, usando a duração
-- definida no painel e a mesma verificação de administrador e de calendário.
create or replace function public.fm_evento_bug_configurar(p_inicio timestamptz, p_ativo boolean default true)
returns public.fm_evento_bug
language plpgsql
security invoker
set search_path = ''
as $$
begin
  return public.fm_evento_bug_editar(
    case when p_ativo then pg_catalog.jsonb_build_object('inicio', p_inicio, 'ativo', true)
      else pg_catalog.jsonb_build_object('ativo', p_ativo) end,
    null
  );
end;
$$;
revoke all on function public.fm_evento_bug_configurar(timestamptz, boolean) from public, anon;
grant execute on function public.fm_evento_bug_configurar(timestamptz, boolean) to authenticated;

-- Apenas esta tabela é acrescentada; as publicações existentes permanecem.
do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime' and not puballtables)
    and not exists (
      select 1 from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'fm_evento_bug'
    ) then
    alter publication supabase_realtime add table public.fm_evento_bug;
  end if;
end;
$$;
