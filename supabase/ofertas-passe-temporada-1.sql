begin;

alter table fm_passe.compras drop constraint compras_preco_check;
alter table fm_passe.compras add constraint compras_preco_check
  check (preco > 0 or (preco = 0 and passe = 'pobre' and moeda = 'dinheiro'));

update fm_passe.passes p
set preco = v.preco, moeda = v.moeda
from (values ('black',6500,'creditos'), ('emergente',4000,'creditos'), ('pobre',5000000,'dinheiro')) v(passe,preco,moeda)
where p.temporada = 1 and p.passe = v.passe;

create or replace function fm_passe.desconto_oferta(p_passe text, p_posse text[])
returns integer language sql immutable set search_path to '' as $$
  select greatest(
    case when 'black' = any(p_posse) then case p_passe when 'emergente' then 35 when 'pobre' then 100 else 0 end else 0 end,
    case when 'emergente' = any(p_posse) then case p_passe when 'black' then 20 when 'pobre' then 50 else 0 end else 0 end,
    case when 'pobre' = any(p_posse) then case p_passe when 'black' then 20 when 'emergente' then 10 else 0 end else 0 end
  )
$$;

create or replace function public.fm_passe_compras_abertas()
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from fm_passe.temporadas t join fm_passe.checkout c on c.temporada = t.id
    where t.id = 1 and t.publicada and c.ativo and statement_timestamp() >= t.inicio and statement_timestamp() < t.fim
  )
$$;

create or replace function public.fm_passe_situacao_compra()
returns jsonb language sql stable security definer set search_path to '' as $$
  with conta as (select auth.uid() as id),
  temporada as (
    select t.id, t.fim, c.ativo
    from fm_passe.temporadas t join fm_passe.checkout c on c.temporada = t.id
    where t.id = 1 and t.publicada and statement_timestamp() >= t.inicio and statement_timestamp() < t.fim
  ), posse as (
    select array(select a.passe from fm_passe.compras a, conta, temporada t
      where a.jogador = conta.id and a.temporada = t.id) as passes
  )
  select jsonb_build_object(
    'temporada', t.id, 'fim', t.fim, 'personagem', p.progresso->>'name',
    'saldo_creditos', case when p.progresso->>'credits' ~ '^[0-9]{1,12}$' then (p.progresso->>'credits')::bigint end,
    'saldo_dinheiro', case when p.progresso #>> '{run,g,money}' ~ '^[0-9]{1,12}$' then (p.progresso #>> '{run,g,money}')::bigint end,
    'passes', coalesce((
      select jsonb_object_agg(d.passe, jsonb_build_object(
        'preco', d.preco::bigint * (100 - oferta.desconto) / 100,
        'preco_base', d.preco, 'moeda', d.moeda, 'desconto', oferta.desconto,
        'aberta', t.ativo and p.jogador is not null, 'adquirido', d.passe = any(posse.passes)))
      from fm_passe.passes d
      cross join lateral (select fm_passe.desconto_oferta(d.passe, posse.passes) as desconto) oferta
      where d.temporada = t.id
    ), '{}'::jsonb)
  )
  from conta cross join posse left join temporada t on true
  left join public.fm_partidas p on p.jogador = conta.id
  where conta.id is not null and not public.fm_esta_banido(conta.id)
$$;

create or replace function public.fm_passe_comprar_oferta(p_passe text, p_preco bigint, p_moeda text, p_revisao uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  conta uuid := auth.uid();
  oferta fm_passe.passes%rowtype;
  partida public.fm_partidas%rowtype;
  recibo fm_passe.compras%rowtype;
  valor bigint;
  caminho text[];
  saldo text;
  restante bigint;
  nova_revisao uuid;
  salvo jsonb;
  revisao_salva uuid;
begin
  if conta is null or public.fm_esta_banido(conta) then
    raise exception using errcode = '42501', message = 'Acesso ao passe indisponível.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('fm_passe:compra:' || conta::text, 0));
  select p.* into oferta
  from fm_passe.temporadas t join fm_passe.checkout c on c.temporada = t.id
  join fm_passe.passes p on p.temporada = t.id and p.passe = p_passe
  where t.id = 1 and t.publicada and c.ativo and clock_timestamp() >= t.inicio and clock_timestamp() < t.fim
  for share of t, c, p;
  if not found then raise exception 'As compras do passe estão fechadas.'; end if;

  select a.* into recibo from fm_passe.compras a
  where a.jogador = conta and a.temporada = oferta.temporada and a.passe = p_passe;
  if found then
    return jsonb_build_object('passe', p_passe, 'ja_adquirido', true);
  end if;

  valor := oferta.preco::bigint * (100 - fm_passe.desconto_oferta(p_passe, array(
    select a.passe from fm_passe.compras a where a.jogador = conta and a.temporada = oferta.temporada
  ))) / 100;
  if p_preco is distinct from valor or p_moeda is distinct from oferta.moeda then
    raise exception using errcode = '22023', message = 'A oferta mudou. Consulte o novo preço antes de confirmar.';
  end if;

  select p.* into partida from public.fm_partidas p where p.jogador = conta for update;
  if not found or partida.revisao is distinct from p_revisao or p_revisao is null then
    raise exception 'O save mudou. Salve a partida e tente novamente.';
  end if;
  caminho := case oferta.moeda when 'dinheiro' then array['run','g','money'] else array['credits'] end;
  saldo := partida.progresso #>> caminho;
  if coalesce(saldo, '') !~ '^[0-9]{1,12}$' or saldo::bigint < valor then
    raise exception using errcode = '22023', message = 'Saldo insuficiente ou indisponível.';
  end if;
  restante := saldo::bigint - valor;
  nova_revisao := gen_random_uuid();
  update public.fm_partidas p
  set progresso = jsonb_set(partida.progresso, caminho, to_jsonb(restante)), revisao = nova_revisao
  where p.jogador = conta and p.revisao = p_revisao
  returning p.progresso, p.revisao into salvo, revisao_salva;
  if revisao_salva is distinct from nova_revisao or (salvo #>> caminho) is distinct from restante::text then
    raise exception 'O desconto no saldo não foi confirmado pelo save.';
  end if;

  insert into fm_passe.progresso (jogador,temporada) values (conta,oferta.temporada)
  on conflict (jogador,temporada) do nothing;
  insert into fm_passe.compras (jogador,temporada,passe,moeda,preco)
  values (conta,oferta.temporada,p_passe,oferta.moeda,valor);
  if p_passe = 'black' then
    insert into fm_passe.compras (jogador,temporada,passe,moeda,preco)
    values (conta,oferta.temporada,'pobre','dinheiro',0)
    on conflict (jogador,temporada,passe) do nothing;
  end if;
  return jsonb_build_object('passe',p_passe,'preco',valor,'moeda',oferta.moeda,'revisao',nova_revisao,
    'saldo_creditos', (salvo->>'credits')::bigint, 'saldo_dinheiro', (salvo #>> '{run,g,money}')::bigint);
end
$$;

revoke all on function public.fm_passe_comprar_oferta(text,bigint,text,uuid) from public, anon;
grant execute on function public.fm_passe_comprar_oferta(text,bigint,text,uuid) to authenticated;

-- A gratuidade também vale para quem já tem o Black Card nesta temporada.
insert into fm_passe.compras (jogador,temporada,passe,moeda,preco)
select jogador,temporada,'pobre','dinheiro',0 from fm_passe.compras where temporada = 1 and passe = 'black'
on conflict (jogador,temporada,passe) do nothing;

commit;
