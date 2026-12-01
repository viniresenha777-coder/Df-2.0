-- Verificação somente de leitura após a migração evento_bug_configuravel.
-- Não inicia o evento, não muda a configuração e não consulta dados de jogadores.
with base as (
  select temas from public.fm_evento_bug where id
), zero_bonus as (
  select jsonb_object_agg(tema, config || jsonb_build_object('bonus',
    '{"exp":0,"hunter":0,"armorFind":0,"greed":0,"lootSpots":0,"thick":0}'::jsonb
  )) as temas
  from base, lateral jsonb_each(base.temas) as t(tema, config)
), casos (nome, valor, esperado) as (
  select 'configuração salva válida', temas, true from base
  union all select 'todos os bônus em zero', temas, true from zero_bonus
  union all select 'decimal com duas casas', jsonb_set(temas, '{natal,bonus,exp}', '12.75'), true from base
  union all select 'percentual negativo', jsonb_set(temas, '{natal,bonus,exp}', '-1'), false from base
  union all select 'percentual como texto', jsonb_set(temas, '{natal,bonus,exp}', '"0"'), false from base
  union all select 'percentual nulo', jsonb_set(temas, '{natal,bonus,exp}', 'null'), false from base
  union all select 'percentual com precisão excessiva', jsonb_set(temas, '{natal,bonus,exp}', '0.001'), false from base
  union all select 'percentual geral acima do limite', jsonb_set(temas, '{natal,bonus,exp}', '1001'), false from base
  union all select 'lugares com saque acima do limite', jsonb_set(temas, '{natal,bonus,lootSpots}', '101'), false from base
  union all select 'redução de dano acima do limite', jsonb_set(temas, '{natal,bonus,thick}', '96'), false from base
  union all select 'nome vazio', jsonb_set(temas, '{natal,nome}', '" "'), false from base
  union all select 'rótulo vazio', jsonb_set(temas, '{natal,rotulos,exp}', '""'), false from base
  union all select 'atributo ausente', temas #- '{natal,bonus,thick}', false from base
  union all select 'atributo não permitido', jsonb_set(temas, '{natal,bonus,admin}', '1'), false from base
  union all select 'tema não permitido', temas || '{"extra":{}}'::jsonb, false from base
  union all select 'estrutura nula', 'null'::jsonb, false
  union all select 'estrutura como lista', '[]'::jsonb, false
), verificacoes (nome, passou) as (
  select nome, public.fm_evento_bug_temas_validos(valor) is not distinct from esperado from casos
  union all select 'RLS habilitada', relrowsecurity from pg_class where oid = 'public.fm_evento_bug'::regclass
  union all select 'anônimo sem execução de edição', not has_function_privilege('anon', 'public.fm_evento_bug_editar(jsonb,timestamptz)', 'EXECUTE')
  union all select 'autenticado pode chamar RPC com verificação interna', has_function_privilege('authenticated', 'public.fm_evento_bug_editar(jsonb,timestamptz)', 'EXECUTE')
  union all select 'anônimo sem leitura da configuração', not has_table_privilege('anon', 'public.fm_evento_bug', 'SELECT')
  union all select 'configuração publicada no Realtime', exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'fm_evento_bug'
  )
  union all select 'constraint valida temas também no UPDATE direto', exists (
    select 1 from pg_constraint where conrelid = 'public.fm_evento_bug'::regclass
      and conname = 'fm_evento_bug_temas_validos' and contype = 'c' and convalidated
  )
)
select nome, passou from verificacoes order by nome;
