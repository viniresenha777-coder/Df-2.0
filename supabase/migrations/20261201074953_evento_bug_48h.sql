-- Evento Bug: calendário global administrável, sempre com duração de 48 horas.
-- A linha nasce inativa. Esta migração NÃO inicia nem agenda o evento.
create table public.fm_evento_bug (
  id boolean primary key default true check (id),
  ativo boolean not null default false,
  inicio timestamptz,
  fim timestamptz,
  natal_legado_ate timestamptz,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null,
  constraint fm_evento_bug_duracao check (
    (inicio is null and fim is null and not ativo)
    or (inicio is not null and fim is not null and fim = inicio + interval '48 hours')
  ),
  constraint fm_evento_bug_transicao_natal check (
    not ativo or (natal_legado_ate is not null and natal_legado_ate <= inicio)
  )
);

comment on table public.fm_evento_bug is
  'Janela global de Natal + Halloween + Páscoa, controlada pelo administrador. O fim é exclusivo.';
comment on column public.fm_evento_bug.natal_legado_ate is
  'Primeiro início efetivo/programado do Bug. Após passar, impede reativar o Natal legado entre edições.';

insert into public.fm_evento_bug (id, ativo) values (true, false);
alter table public.fm_evento_bug enable row level security;
revoke all on public.fm_evento_bug from public, anon, authenticated;
grant select, update on public.fm_evento_bug to authenticated;

create policy fm_evento_bug_ler on public.fm_evento_bug
  for select to authenticated using (true);
create policy fm_evento_bug_admin on public.fm_evento_bug
  for update to authenticated
  using ((select public.fm_e_admin()))
  with check ((select public.fm_e_admin()));

create function public.fm_evento_bug_configurar(p_inicio timestamptz, p_ativo boolean default true)
returns public.fm_evento_bug
language plpgsql
security invoker
set search_path = ''
as $$
declare
  resultado public.fm_evento_bug;
begin
  if auth.uid() is null or not public.fm_e_admin() then
    raise exception 'Somente administradores podem configurar o Evento Bug.' using errcode = '42501';
  end if;
  if p_ativo is null then
    raise exception 'Informe se o evento deve ficar ativo.' using errcode = '22023';
  end if;
  if p_ativo and (p_inicio is null or p_inicio < clock_timestamp() - interval '1 minute' or not isfinite(p_inicio)) then
    raise exception 'Escolha agora ou um horário futuro para iniciar o evento.' using errcode = '22023';
  end if;

  update public.fm_evento_bug as e set
    ativo = p_ativo,
    inicio = case when p_ativo then p_inicio else e.inicio end,
    fim = case when p_ativo then p_inicio + interval '48 hours' else e.fim end,
    natal_legado_ate = case
      when e.natal_legado_ate is not null and e.natal_legado_ate <= clock_timestamp() then e.natal_legado_ate
      when p_ativo then p_inicio
      else null
    end,
    atualizado_em = clock_timestamp(),
    atualizado_por = auth.uid()
  where e.id
  returning e.* into resultado;
  if not found then
    raise exception 'Agenda do evento indisponível.' using errcode = 'P0002';
  end if;
  return resultado;
end;
$$;
revoke all on function public.fm_evento_bug_configurar(timestamptz, boolean) from public, anon;
grant execute on function public.fm_evento_bug_configurar(timestamptz, boolean) to authenticated;

-- Duas variantes e cópias da mesma variante pertencem à mesma família.
-- A validação usa somente os slots instalados; itens guardados continuam válidos.
create function public.fm_evento_bug_implantes_compativeis(p_progresso jsonb)
returns boolean
language sql
immutable
parallel safe
security invoker
set search_path = ''
as $$
  select count(*) <= 1
  from pg_catalog.jsonb_array_elements(
    case when pg_catalog.jsonb_typeof(p_progresso -> 'installed') = 'array'
      then p_progresso -> 'installed' else '[]'::jsonb end
  ) as item
  where item ->> 'id' in ('ovo_pesadelo_inicial', 'ovo_pesadelo_avancado');
$$;
revoke all on function public.fm_evento_bug_implantes_compativeis(jsonb) from public, anon;
grant execute on function public.fm_evento_bug_implantes_compativeis(jsonb) to authenticated, service_role;

create function public.fm_evento_bug_validar_implantes()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.fm_evento_bug_implantes_compativeis(new.progresso) then
    raise exception 'Só é permitido equipar um Ovo do Pesadelo por vez.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.fm_evento_bug_validar_implantes() from public, anon, authenticated;

create trigger fm_evento_bug_implantes_compativeis
  before insert or update of progresso on public.fm_partidas
  for each row execute function public.fm_evento_bug_validar_implantes();
