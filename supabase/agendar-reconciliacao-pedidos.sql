-- Aplicar após publicar a função fm-pagamento-reconciliar com verify_jwt desativado.
-- O segredo fica no Vault e é conferido no banco antes de reservar um lote.
begin;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $check$
begin
  if not exists (select 1 from vault.secrets where name = 'fm_pagamentos_cron_secret') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'fm_pagamentos_cron_secret'
    );
  end if;
end;
$check$;

select cron.schedule('fm-pagamentos-reconciliar', '* * * * *', $job$
  select net.http_post(
    url := 'https://udoxuzyvyuxrqektdrxf.supabase.co/functions/v1/fm-pagamento-reconciliar',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-fm-cron-secret', segredo.decrypted_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  )
  from vault.decrypted_secrets segredo
  where segredo.name = 'fm_pagamentos_cron_secret'
  and exists (
    select 1 from public.fm_compras where status = 'pendente' and verificar_em <= now()
  );
$job$);

commit;
