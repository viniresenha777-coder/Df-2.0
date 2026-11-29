begin;

alter table public.fm_compras drop constraint fm_compras_status_check;
alter table public.fm_compras add constraint fm_compras_status_check
  check (status in ('pendente', 'pago', 'resgatado', 'cancelado', 'estornado', 'expirado'));

alter table public.fm_compras add column if not exists verificar_em timestamptz;
alter table public.fm_compras alter column verificar_em set default (now() + interval '5 minutes');
update public.fm_compras set verificar_em = criado_em + interval '5 minutes'
  where status = 'pendente' and verificar_em is null;

create index if not exists fm_compras_pendentes_verificar
  on public.fm_compras (verificar_em) where status = 'pendente';

create or replace function public.fm_compras_reconciliar_lote(p_chave text)
returns table (id uuid, valor numeric, criado_em timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  esperado text;
begin
  select s.decrypted_secret into esperado
  from vault.decrypted_secrets s where s.name = 'fm_pagamentos_cron_secret';
  if esperado is null or p_chave is null or
     sha256(convert_to(esperado, 'UTF8')) <> sha256(convert_to(p_chave, 'UTF8')) then
    raise exception 'Reconciliação não autorizada.' using errcode = '42501';
  end if;

  return query
  with vencidos as (
    select c.id
    from public.fm_compras c
    where c.status = 'pendente' and c.verificar_em <= now()
    order by c.verificar_em, c.id
    limit 20
    for update skip locked
  )
  update public.fm_compras c
  set verificar_em = case
    when c.criado_em + interval '20 minutes' > now()
      then least(c.criado_em + interval '20 minutes',
                 greatest(c.verificar_em + interval '5 minutes', now() + interval '1 minute'))
    else now() + interval '5 minutes'
  end
  from vencidos v where c.id = v.id
  returning c.id, c.valor, c.criado_em;
end;
$$;

revoke all on function public.fm_compras_reconciliar_lote(text) from public, anon, authenticated;
grant execute on function public.fm_compras_reconciliar_lote(text) to service_role;

commit;
