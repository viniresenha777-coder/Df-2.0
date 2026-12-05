create or replace function public.fm_trocar_nome_personagem(p_nome text, p_revisao uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  jogador_id uuid := auth.uid();
  nome_novo text := pg_catalog.btrim(pg_catalog.regexp_replace(p_nome, '[[:space:]]+', ' ', 'g'));
  nome_atual text;
  progresso_atual jsonb;
  saldo integer;
  nova_revisao uuid := pg_catalog.gen_random_uuid();
  custo constant integer := 500;
begin
  if jogador_id is null then
    raise exception 'Faça login para trocar o nome.';
  end if;
  if nome_novo is null or char_length(nome_novo) not between 3 and 16
      or nome_novo !~ '^[[:alnum:]_. -]+$' then
    raise exception 'Use de 3 a 16 caracteres: letras, números, espaço, ponto, hífen ou sublinhado.';
  end if;

  select partida.progresso into progresso_atual
    from public.fm_partidas as partida
    where partida.jogador = jogador_id and partida.revisao = p_revisao
    for update;
  if not found then
    raise exception 'Sua partida mudou. Reabra o jogo antes de tentar novamente.';
  end if;

  select perfil.nome into nome_atual
    from public.fm_perfis as perfil where perfil.jogador = jogador_id for update;
  if not found then
    raise exception 'O personagem ainda não tem um nome registrado.';
  end if;
  if nome_atual = nome_novo then
    raise exception 'Esse já é o nome do seu personagem.';
  end if;

  saldo := coalesce((progresso_atual->>'credits')::integer, 0);
  if saldo < custo then
    raise exception 'Você precisa de 500 créditos.';
  end if;

  update public.fm_perfis set nome = nome_novo where jogador = jogador_id;
  update public.fm_partidas
    set progresso = progresso_atual || pg_catalog.jsonb_build_object('name', nome_novo, 'credits', saldo - custo),
        revisao = nova_revisao
    where jogador = jogador_id
    returning progresso into progresso_atual;

  return pg_catalog.jsonb_build_object('revisao', nova_revisao, 'progresso', progresso_atual);
exception
  when unique_violation then
    raise exception 'Esse nome já está em uso. Escolha outro nome.';
end;
$$;

revoke all on function public.fm_trocar_nome_personagem(text, uuid) from public, anon, authenticated;
grant execute on function public.fm_trocar_nome_personagem(text, uuid) to authenticated;
