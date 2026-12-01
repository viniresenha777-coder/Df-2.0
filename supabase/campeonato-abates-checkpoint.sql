begin;

create table if not exists fm_campeonato.abates_checkpoint_config (
  id boolean primary key default true check (id),
  ativo boolean not null default false,
  jogador_piloto uuid
);
insert into fm_campeonato.abates_checkpoint_config (id) values (true) on conflict do nothing;

create table if not exists fm_campeonato.abates_checkpoint_max (
  jogador uuid primary key,
  maximo bigint not null check (maximo >= 0)
);

create table if not exists fm_campeonato.abates_checkpoint_teste (
  periodo smallint not null references fm_campeonato.periodos(id),
  jogador uuid not null,
  total bigint not null,
  primary key (periodo,jogador)
);

create or replace function fm_campeonato.contabilizar_abates_do_save()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  config fm_campeonato.abates_checkpoint_config%rowtype;
  agora timestamptz := statement_timestamp();
  atual bigint;
  anterior bigint;
  maximo bigint;
  delta bigint;
  janela smallint;
begin
  if auth.uid() is distinct from new.jogador or new.revisao is not distinct from old.revisao then
    return new;
  end if;
  select * into config from fm_campeonato.abates_checkpoint_config where id;
  if config.ativo is distinct from true or
     (config.jogador_piloto is not null and config.jogador_piloto<>new.jogador) then
    return new;
  end if;
  atual:=fm_passe.abates_do_save(new.progresso::jsonb);
  anterior:=fm_passe.abates_do_save(old.progresso::jsonb);
  if atual is null or atual<0 or anterior is null or anterior<0 or atual=anterior then
    return new;
  end if;
  if public.fm_esta_banido(new.jogador)
     or exists (select 1 from public.fm_administradores where jogador=new.jogador)
     or not exists (select 1 from public.fm_perfis where jogador=new.jogador and lower(btrim(nome))<>'marcos adm') then
    return new;
  end if;

  -- O UPDATE do save já serializa os checkpoints do mesmo jogador.
  insert into fm_campeonato.abates_checkpoint_max values (new.jogador,anterior)
  on conflict do nothing;
  select a.maximo into maximo from fm_campeonato.abates_checkpoint_max a where jogador=new.jogador;
  delta:=atual-greatest(anterior,maximo);
  if delta<=0 then return new; end if;
  update fm_campeonato.abates_checkpoint_max set maximo=atual where jogador=new.jogador;

  for janela in select id from fm_campeonato.periodos
    where inicio<=agora and fim>agora and fechado_em is null order by id for share
  loop
    if config.jogador_piloto is not null then
      insert into fm_campeonato.abates_checkpoint_teste as t values (janela,new.jogador,delta)
      on conflict (periodo,jogador) do update set total=t.total+excluded.total;
    else
      insert into fm_campeonato.totais as t (periodo,jogador,categoria,total,marca)
      values (janela,new.jogador,'zumbis',delta,agora)
      on conflict (periodo,jogador,categoria) do update
        set total=t.total+excluded.total,marca=greatest(t.marca,excluded.marca);
    end if;
  end loop;
  return new;
end $$;

revoke all on fm_campeonato.abates_checkpoint_max, fm_campeonato.abates_checkpoint_config,
  fm_campeonato.abates_checkpoint_teste from public,anon,authenticated,service_role;
revoke all on function fm_campeonato.contabilizar_abates_do_save() from public,anon,authenticated,service_role;

create or replace trigger fm_campeonato_contabilizar_abates_do_save
after update of progresso,revisao on public.fm_partidas
for each row execute function fm_campeonato.contabilizar_abates_do_save();

commit;
