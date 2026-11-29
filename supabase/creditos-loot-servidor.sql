-- Prototipo de sorteio de credito no servidor. NAO aplicar em producao sem
-- validar a integracao e revisar o modelo de confianca: buscas sao informadas pelo cliente.
begin;
create schema if not exists fm_credit_loot;
revoke all on schema fm_credit_loot from public, anon, authenticated;
create table if not exists fm_credit_loot.ganhos (
  jogador uuid not null references auth.users(id) on delete cascade,
  busca bigint not null,
  quando timestamptz not null default clock_timestamp(),
  revisao uuid not null,
  area_x integer,
  area_y integer,
  quantidade smallint not null check (quantidade = 1),
  saldo_antes numeric not null,
  saldo_depois numeric not null,
  primary key (jogador, busca)
);
alter table fm_credit_loot.ganhos enable row level security;
revoke all on fm_credit_loot.ganhos from public, anon, authenticated;
create or replace function fm_credit_loot.inteiro(v jsonb)
returns bigint language sql immutable set search_path = '' as $$
  select case when v::text ~ '^[0-9]{1,9}$' then v::text::bigint else 0 end
$$;
create or replace function fm_credit_loot.sortear_save()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := new.progresso;
  anterior jsonb;
  contador bigint := 0;
  pedido bigint := 0;
  total bigint := 0;
  buscas bigint := 0;
  tentativas integer := 0;
  saldo numeric := 0;
  agora bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  ultima bigint := agora;
  fichas numeric := 8;
  i integer;
  inseridos integer;
  x integer;
  y integer;
begin
  -- O antitrapaca original roda antes deste trigger (ordem alfabetica).
  -- Todos os metadados monetarios abaixo pertencem ao servidor.
  if tg_op = 'UPDATE' then
    anterior := old.progresso;
    contador := fm_credit_loot.inteiro(anterior->'creditLootSearch');
    total := fm_credit_loot.inteiro(anterior->'creditLootTotal');
    if (anterior->>'creditLootAt') ~ '^[0-9]{1,13}$' then
      ultima := (anterior->>'creditLootAt')::bigint;
    end if;
    if (anterior->>'creditLootBudget') ~ '^[0-9]{1,2}(\.[0-9]{1,6})?$' then
      fichas := least(8, greatest(0, (anterior->>'creditLootBudget')::numeric));
    end if;
    if auth.uid() = new.jogador and new.revisao is distinct from old.revisao
       and p ? 'creditLootSearch' then
      pedido := fm_credit_loot.inteiro(p->'creditLootSearch');
      buscas := greatest(0, fm_credit_loot.inteiro(p#>'{stats,searches}')
                            - fm_credit_loot.inteiro(anterior#>'{stats,searches}'));
      -- Limita o ritmo; nao permite que reenviar a mesma busca gere outro sorteio.
      if pedido > contador then
        fichas := least(8, fichas + greatest(0, agora - ultima)::numeric / 1000);
        ultima := agora;
        tentativas := least(pedido-contador, buscas, floor(fichas), 8)::integer;
        fichas := fichas - tentativas;
        saldo := greatest(0, public.fm_num(p,'credits'));
        if (p#>>'{run,cx}') ~ '^-?[0-9]{1,5}$' then x := (p#>>'{run,cx}')::integer; end if;
        if (p#>>'{run,cy}') ~ '^-?[0-9]{1,5}$' then y := (p#>>'{run,cy}')::integer; end if;
        if tentativas > 0 then
          for i in 1..tentativas loop
            if pg_catalog.random() < 0.02 then
              insert into fm_credit_loot.ganhos(jogador,busca,revisao,area_x,area_y,quantidade,saldo_antes,saldo_depois)
              values(new.jogador,contador+i,new.revisao,x,y,1,saldo,saldo+1)
              on conflict do nothing;
              get diagnostics inseridos = row_count;
              if inseridos = 1 then saldo := saldo+1; total := total+1; end if;
            end if;
          end loop;
        end if;
        contador := pedido;
        p := jsonb_set(p,'{credits}',to_jsonb(saldo),true);
      end if;
    end if;
  end if;
  p := jsonb_set(p,'{creditLootSearch}',to_jsonb(contador),true);
  p := jsonb_set(p,'{creditLootTotal}',to_jsonb(total),true);
  p := jsonb_set(p,'{creditLootAt}',to_jsonb(ultima),true);
  p := jsonb_set(p,'{creditLootBudget}',to_jsonb(round(fichas,6)),true);
  new.progresso := p;
  return new;
end $$;
revoke all on function fm_credit_loot.inteiro(jsonb) from public, anon, authenticated;
revoke all on function fm_credit_loot.sortear_save() from public, anon, authenticated;
drop trigger if exists fm_z_credit_loot on public.fm_partidas;
create trigger fm_z_credit_loot before insert or update on public.fm_partidas
for each row execute function fm_credit_loot.sortear_save();
commit;
