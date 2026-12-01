begin;

create table if not exists fm_campeonato.categorias_checkpoint_config (
  id boolean primary key default true check (id),
  ativo boolean not null default false,
  jogador_piloto uuid
);
insert into fm_campeonato.categorias_checkpoint_config (id) values (true) on conflict do nothing;

create table if not exists fm_campeonato.categorias_checkpoint_max (
  jogador uuid not null,
  categoria text not null check (categoria in ('loot','missoes','bosses')),
  maximo bigint not null check (maximo >= 0),
  primary key (jogador,categoria)
);

create table if not exists fm_campeonato.categorias_checkpoint_teste (
  periodo smallint not null references fm_campeonato.periodos(id),
  jogador uuid not null,
  categoria text not null check (categoria in ('loot','missoes','bosses')),
  total bigint not null,
  primary key (periodo,jogador,categoria)
);

alter table fm_campeonato.categorias_checkpoint_config enable row level security;
alter table fm_campeonato.categorias_checkpoint_max enable row level security;
alter table fm_campeonato.categorias_checkpoint_teste enable row level security;

create or replace function fm_campeonato.contabilizar_categorias_do_save()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  config fm_campeonato.categorias_checkpoint_config%rowtype;
  agora timestamptz := statement_timestamp();
  anterior jsonb := old.progresso->'stats';
  atual jsonb := new.progresso->'stats';
  campo record;
  valor_anterior bigint;
  valor_atual bigint;
  maximo bigint;
  delta bigint;
  janela smallint;
begin
  if auth.uid() is distinct from new.jogador or new.revisao is not distinct from old.revisao
      or atual is not distinct from anterior then return new; end if;

  select * into config from fm_campeonato.categorias_checkpoint_config where id;
  if config.ativo is distinct from true or
      (config.jogador_piloto is not null and config.jogador_piloto<>new.jogador) then return new; end if;
  if public.fm_esta_banido(new.jogador)
     or exists (select 1 from public.fm_administradores where jogador=new.jogador)
     or not exists (select 1 from public.fm_perfis where jogador=new.jogador and lower(btrim(nome))<>'marcos adm')
     then return new; end if;

  for campo in select * from (values
      ('loot','campeonatoLoot'),('missoes','campeonatoMissoes'),('bosses','campeonatoBosses')
    ) as c(categoria,chave) loop
    if (atual->>campo.chave) is not distinct from (anterior->>campo.chave)
        or coalesce(atual->>campo.chave,'') !~ '^[0-9]{1,12}$'
        or coalesce(anterior->>campo.chave,'0') !~ '^[0-9]{1,12}$' then continue; end if;
    valor_atual := (atual->>campo.chave)::bigint;
    valor_anterior := coalesce(anterior->>campo.chave,'0')::bigint;
    insert into fm_campeonato.categorias_checkpoint_max values (new.jogador,campo.categoria,valor_anterior)
      on conflict do nothing;
    select m.maximo into maximo from fm_campeonato.categorias_checkpoint_max m
      where m.jogador=new.jogador and m.categoria=campo.categoria;
    delta := valor_atual-greatest(maximo,valor_anterior);
    if delta<=0 then continue; end if;
    update fm_campeonato.categorias_checkpoint_max set maximo=valor_atual
      where jogador=new.jogador and categoria=campo.categoria;

    for janela in select id from fm_campeonato.periodos
      where inicio<=agora and fim>agora and fechado_em is null order by id for share loop
      if config.jogador_piloto is not null then
        insert into fm_campeonato.categorias_checkpoint_teste as t values (janela,new.jogador,campo.categoria,delta)
          on conflict (periodo,jogador,categoria) do update set total=t.total+excluded.total;
      else
        insert into fm_campeonato.totais as t (periodo,jogador,categoria,total,marca)
        values (janela,new.jogador,campo.categoria,delta,agora)
        on conflict (periodo,jogador,categoria) do update
          set total=t.total+excluded.total,marca=greatest(t.marca,excluded.marca);
      end if;
    end loop;
  end loop;
  return new;
end $$;

revoke all on fm_campeonato.categorias_checkpoint_config, fm_campeonato.categorias_checkpoint_max,
  fm_campeonato.categorias_checkpoint_teste from public,anon,authenticated,service_role;
revoke all on function fm_campeonato.contabilizar_categorias_do_save() from public,anon,authenticated,service_role;

create or replace trigger fm_campeonato_contabilizar_categorias_do_save
after update of progresso,revisao on public.fm_partidas
for each row execute function fm_campeonato.contabilizar_categorias_do_save();

commit;
