begin;

create schema if not exists fm_campeonato;
revoke all on schema fm_campeonato from public, anon, authenticated;

create table if not exists fm_campeonato.periodos (
  id smallint primary key, tipo text not null check (tipo in ('mensal','semanal')),
  inicio timestamptz not null, fim timestamptz not null check (fim > inicio),
  fechado_em timestamptz, autorizado_em timestamptz, autorizado_por uuid
);
insert into fm_campeonato.periodos(id,tipo,inicio,fim) values
  (1,'mensal','2026-11-30 00:00-03','2026-12-30 00:00-03'),
  (2,'semanal','2026-11-30 00:00-03','2026-12-07 00:00-03'),
  (3,'semanal','2026-12-07 00:00-03','2026-12-14 00:00-03'),
  (4,'semanal','2026-12-14 00:00-03','2026-12-21 00:00-03'),
  (5,'semanal','2026-12-21 00:00-03','2026-12-28 00:00-03')
on conflict (id) do nothing;

create table if not exists fm_campeonato.eventos (
  id uuid primary key,
  semana smallint references fm_campeonato.periodos(id)
);
create table if not exists fm_campeonato.totais (
  periodo smallint not null references fm_campeonato.periodos(id), jogador uuid not null,
  categoria text not null check (categoria in ('zumbis','loot','missoes','bosses')),
  total bigint not null, marca timestamptz not null,
  primary key (periodo,jogador,categoria)
);
create table if not exists fm_campeonato.resultados (
  periodo smallint not null references fm_campeonato.periodos(id), posicao smallint not null check (posicao between 1 and 5),
  jogador uuid not null, nome text not null, pontos bigint not null,
  creditos integer not null, dinheiro integer not null, nucleos integer not null,
  titulo text, black_card boolean not null,
  presente_nucleos uuid, primary key (periodo,posicao), unique (periodo,jogador)
);
create table if not exists fm_campeonato.direitos_black_card (
  periodo smallint not null, jogador uuid not null, a_partir_de timestamptz not null,
  temporada_passe integer, ativado_em timestamptz, conflito_em timestamptz,
  primary key (periodo,jogador), foreign key (periodo,jogador) references fm_campeonato.resultados(periodo,jogador)
);

create table if not exists fm_campeonato.autorizador (
  id boolean primary key default true check (id),
  jogador uuid not null
);

alter table fm_passe.compras add column if not exists campeonato_periodo smallint references fm_campeonato.periodos(id);
alter table fm_passe.compras drop constraint compras_preco_check;
alter table fm_passe.compras add constraint compras_preco_check check (
  preco>0 or (preco=0 and passe='pobre' and moeda='dinheiro')
  or (preco=0 and passe='black' and moeda='creditos' and campeonato_periodo is not null)
);

create or replace function fm_campeonato.ativar_black_card()
returns void language plpgsql set search_path='' as $$
declare direito fm_campeonato.direitos_black_card%rowtype; destino integer;
begin
  for direito in select * from fm_campeonato.direitos_black_card
    where ativado_em is null and conflito_em is null order by periodo,jogador for update loop
    select t.id into destino from fm_passe.temporadas t join fm_passe.passes p on p.temporada=t.id and p.passe='black'
    where t.publicada and t.inicio>=direito.a_partir_de order by t.inicio,t.id limit 1;
    if destino is null or not exists(select 1 from fm_passe.temporadas t where t.id=destino and t.inicio<=now() and t.fim>now()) then continue; end if;
    if public.fm_esta_banido(direito.jogador) then continue; end if;
    perform pg_advisory_xact_lock(hashtextextended('fm_passe:compra:'||direito.jogador::text,0));
    insert into fm_passe.progresso(jogador,temporada) values (direito.jogador,destino) on conflict do nothing;
    insert into fm_passe.compras(jogador,temporada,passe,moeda,preco,campeonato_periodo)
      values (direito.jogador,destino,'black','creditos',0,direito.periodo)
      on conflict (jogador,temporada,passe) do nothing;
    if found then
      update fm_campeonato.direitos_black_card set temporada_passe=destino,ativado_em=clock_timestamp()
      where periodo=direito.periodo and jogador=direito.jogador;
    else
      update fm_campeonato.direitos_black_card set temporada_passe=destino,conflito_em=clock_timestamp()
      where periodo=direito.periodo and jogador=direito.jogador;
    end if;
  end loop;
end $$;

-- Esta função é chamada pelo servidor que confirmou o evento. Nunca pelo jogo no navegador.
create or replace function public.fm_campeonato_registrar(p_id uuid,p_jogador uuid,p_tipo text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  agora timestamptz := clock_timestamp();
  janelas smallint[];
  janela smallint;
  tipo_contagem text;
begin
  if p_id is null or p_jogador is null or p_tipo is null or p_tipo not in ('zumbis','loot','missoes','bosses') then
    raise exception using errcode='22023', message='Evento inválido.';
  end if;
  if not exists (select 1 from public.fm_perfis where jogador=p_jogador and lower(btrim(nome))<>'marcos adm')
    or exists (select 1 from public.fm_administradores where jogador=p_jogador)
    or public.fm_esta_banido(p_jogador) then return false; end if;
  select array_agg(p.id order by p.id) into janelas from (
    select id from fm_campeonato.periodos
    where inicio<=agora and fim>agora and fechado_em is null order by id for share
  ) p;
  if janelas is null then return false; end if;
  insert into fm_campeonato.eventos values (p_id,janelas[2]) on conflict do nothing;
  if not found then return false; end if;
  foreach janela in array janelas loop
    foreach tipo_contagem in array (case when p_tipo='bosses' then array['zumbis','bosses'] else array[p_tipo] end) loop
      insert into fm_campeonato.totais as t values (janela,p_jogador,tipo_contagem,1,agora)
      on conflict (periodo,jogador,categoria) do update set total=t.total+1, marca=greatest(t.marca,excluded.marca);
    end loop;
  end loop;
  return true;
end $$;

create or replace function fm_campeonato.ranking(p_periodo smallint,p_categoria text)
returns table(jogador uuid,nome text,posicao bigint,pontos bigint,contagem jsonb)
language sql stable set search_path='' as $$
  with ordenado as (
    select t.*,row_number() over(partition by categoria order by total desc,marca,t.jogador) as lugar
    from fm_campeonato.totais t join public.fm_perfis p using(jogador)
    where t.periodo=p_periodo and lower(btrim(p.nome))<>'marcos adm'
      and not exists(select 1 from public.fm_administradores a where a.jogador=t.jogador)
      and not public.fm_esta_banido(t.jogador)
  ), agrupado as (
    select o.jogador, jsonb_object_agg(categoria,total) as contagem,
      sum(coalesce((array[15,12,9,7,5,2,2,2,2,2])[lugar::int],0)) as pontos,
      array[count(*) filter(where lugar=1),count(*) filter(where lugar=2),count(*) filter(where lugar=3),
        count(*) filter(where lugar=4),count(*) filter(where lugar=5),count(*)] as desempate,
      max(marca) as ultima_marca
    from ordenado o group by o.jogador
  ), geral as (
    select a.*,row_number() over(order by a.pontos desc,desempate desc,ultima_marca,a.jogador) as lugar
    from agrupado a
  )
  select g.jogador,p.nome::text,g.lugar,g.pontos,g.contagem from geral g join public.fm_perfis p using(jogador)
  where p_categoria='geral'
  union all
  select o.jogador,p.nome::text,o.lugar,g.pontos,g.contagem from ordenado o join geral g using(jogador)
  join public.fm_perfis p using(jogador) where o.categoria=p_categoria
  order by 3;
$$;

create or replace function fm_campeonato.fechar()
returns void language plpgsql set search_path='' as $$
declare p fm_campeonato.periodos%rowtype;
begin
  for p in select * from fm_campeonato.periodos
    where fim<=clock_timestamp() and fechado_em is null order by id for update loop
    insert into fm_campeonato.resultados(periodo,posicao,jogador,nome,pontos,creditos,dinheiro,nucleos,titulo,black_card)
    select p.id,r.posicao,r.jogador,r.nome,r.pontos,
      case p.tipo when 'mensal' then (array[0,750,500,250,100])[r.posicao::int] else (array[500,250,100,50,25])[r.posicao::int] end,
      case p.tipo when 'mensal' then 0 else (array[2000000,1000000,500000,250000,100000])[r.posicao::int] end,
      case p.tipo when 'mensal' then 0 else (array[5,3,2,1,1])[r.posicao::int] end,
      case p.tipo when 'mensal' then (array['Soberano da Fronteira','Senhor do Apocalipse','Lenda da Resistência','Carrasco da Fronteira','Elite dos Sobreviventes'])[r.posicao::int] end,
      p.tipo='mensal' and r.posicao=1
    from fm_campeonato.ranking(p.id,'geral') r where r.posicao<=5;
    update fm_campeonato.periodos set fechado_em=clock_timestamp() where id=p.id;
  end loop;
end $$;

create or replace function public.fm_campeonato_placar(p_tipo text,p_categoria text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p fm_campeonato.periodos%rowtype;
begin
  if auth.uid() is null or public.fm_esta_banido(auth.uid()) then raise insufficient_privilege; end if;
  if p_tipo is null or p_tipo not in ('semanal','mensal') or p_categoria is null or p_categoria not in ('geral','zumbis','loot','missoes','bosses') then
    raise exception using errcode='22023',message='Ranking inválido.';
  end if;
  select * into p from fm_campeonato.periodos where tipo=p_tipo and now()>=inicio and now()<fim;
  return jsonb_build_object('inicio',extract(epoch from p.inicio)*1000,'fim',extract(epoch from p.fim)*1000,'eu',auth.uid(),
    'linhas',coalesce((select jsonb_agg(jsonb_build_object('id',r.jogador,'nome',r.nome,'posicao',r.posicao,
       'pontos',r.pontos,'contagem','{"zumbis":0,"loot":0,"missoes":0,"bosses":0}'::jsonb || r.contagem) order by r.posicao)
       from (select * from fm_campeonato.ranking(p.id,p_categoria) limit 100) r),'[]'::jsonb));
end $$;

create or replace function public.fm_campeonato_pendencias()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.fm_e_admin() or public.fm_esta_banido(auth.uid()) then raise insufficient_privilege; end if;
  perform fm_campeonato.fechar();
  return coalesce((select jsonb_agg(jsonb_build_object('chave',p.id,'periodo',p.tipo,'inicio',extract(epoch from p.inicio)*1000,
    'fim',extract(epoch from p.fim)*1000,'envio',extract(epoch from p.autorizado_em)*1000,'premios',r.premios) order by p.fim desc)
    from fm_campeonato.periodos p cross join lateral (
      select jsonb_agg(jsonb_build_object('id',jogador,'nome',nome,'categoria','geral','posicao',posicao,
        'creditos',creditos,'dinheiro',dinheiro,'nucleos',nucleos,'titulo',titulo,'blackCard',black_card) order by posicao) premios
      from fm_campeonato.resultados where periodo=p.id
    ) r where p.fechado_em is not null and r.premios is not null),'[]'::jsonb);
end $$;

create or replace function public.fm_campeonato_autorizar(p_periodo smallint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  adm uuid := auth.uid();
  p fm_campeonato.periodos%rowtype;
  r fm_campeonato.resultados%rowtype;
  presente uuid;
begin
  if adm is null or not public.fm_e_admin() or public.fm_esta_banido(adm)
    or not exists(select 1 from fm_campeonato.autorizador a where a.id and a.jogador=adm) then
    raise insufficient_privilege;
  end if;
  perform fm_campeonato.fechar();
  select * into p from fm_campeonato.periodos where id=p_periodo for update;
  if not found or p.fechado_em is null or not exists(select 1 from fm_campeonato.resultados where periodo=p.id) then
    raise exception using errcode='22023',message='O período não tem premiação encerrada.';
  end if;
  if p.autorizado_em is not null then return jsonb_build_object('repetido',true,'em',p.autorizado_em); end if;
  for r in select * from fm_campeonato.resultados where periodo=p.id order by jogador loop
    if public.fm_esta_banido(r.jogador) or exists(select 1 from public.fm_administradores where jogador=r.jogador) then
      raise exception 'Existe um finalista inelegível. Revise o resultado antes de enviar.';
    end if;
    if r.creditos>0 then
      insert into public.fm_presentes(remetente,destinatario,tipo,quantidade,transferivel)
      values(adm,r.jogador,'creditos',r.creditos,true);
    end if;
    if r.dinheiro>0 then
      insert into public.fm_presentes(remetente,destinatario,tipo,quantidade,transferivel)
      values(adm,r.jogador,'dinheiro',r.dinheiro,true);
    end if;
    if r.nucleos>0 then
      insert into public.fm_presentes(remetente,destinatario,tipo,quantidade,item_id,validade_dias,transferivel)
      values (adm,r.jogador,'material',r.nucleos,'nucleo',null,true) returning id into presente;
      update fm_campeonato.resultados set presente_nucleos=presente where periodo=p.id and jogador=r.jogador;
    end if;
    if r.black_card then
      insert into fm_campeonato.direitos_black_card(periodo,jogador,a_partir_de) values (p.id,r.jogador,p.fim);
    end if;
  end loop;
  update fm_campeonato.periodos set autorizado_em=clock_timestamp(),autorizado_por=adm where id=p.id returning * into p;
  perform fm_campeonato.ativar_black_card();
  return jsonb_build_object('repetido',false,'em',p.autorizado_em);
end $$;

create or replace function public.fm_campeonato_perfil(p_jogador uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select case when auth.uid() is not null and not public.fm_esta_banido(auth.uid()) then (
    select oferta.ficha from (
      select 1 as prioridade,jsonb_build_object('posicao',r.posicao,'temporada','TEMP. 01','provisorio',true) ficha
      from fm_campeonato.periodos p cross join lateral fm_campeonato.ranking(p.id,'geral') r
      where p.tipo='mensal' and now()>=p.inicio and now()<p.fim and r.jogador=p_jogador and r.posicao<=5
      union all
      select 2,jsonb_build_object('posicao',r.posicao,'temporada','TEMP. 01','titulo',r.titulo,'provisorio',false)
      from fm_campeonato.resultados r join fm_campeonato.periodos p on p.id=r.periodo
      where r.jogador=p_jogador and r.titulo is not null and p.autorizado_em is not null and not public.fm_esta_banido(r.jogador)
    ) oferta order by prioridade limit 1
  ) end;
$$;

revoke all on all tables in schema fm_campeonato from public, anon, authenticated;
revoke all on all functions in schema fm_campeonato from public, anon, authenticated;
revoke all on function public.fm_campeonato_registrar(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.fm_campeonato_registrar(uuid,uuid,text) to service_role;
revoke all on function public.fm_campeonato_placar(text,text), public.fm_campeonato_pendencias(),
  public.fm_campeonato_autorizar(smallint), public.fm_campeonato_perfil(uuid) from public, anon;
grant execute on function public.fm_campeonato_placar(text,text), public.fm_campeonato_pendencias(),
  public.fm_campeonato_autorizar(smallint), public.fm_campeonato_perfil(uuid) to authenticated;

-- Apenas congela classificações e ativa direitos Black Card já autorizados.
do $$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule('fm-campeonato-fechamento', '*/5 * * * *',
      'select fm_campeonato.fechar(); select fm_campeonato.ativar_black_card();');
  end if;
end $$;

commit;
