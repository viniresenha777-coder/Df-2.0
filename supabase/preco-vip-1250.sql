-- Atualiza a validação existente sem reinstalar uma versão antiga da função.
do $vip$
declare
  definition text := pg_get_functiondef('public.fm_conferir_save()'::regprocedure);
  old_price constant text := 'floor(greatest(cred0 - cred1, 0) / 200)';
  new_price constant text := 'floor(greatest(cred0 - cred1, 0) / 1250)';
begin
  if strpos(definition, new_price) > 0 and strpos(definition, old_price) = 0 then
    return;
  end if;
  if strpos(definition, new_price) > 0
     or length(definition) - length(replace(definition, old_price, '')) <> length(old_price) then
    raise exception 'A fórmula atual de VIP diverge da versão esperada.';
  end if;
  execute replace(replace(definition, old_price, new_price),
    '200 créditos por mês', '1.250 créditos por mês');
end;
$vip$;

select strpos(pg_get_functiondef('public.fm_conferir_save()'::regprocedure),
  'floor(greatest(cred0 - cred1, 0) / 1250)') > 0 as valida_vip_1250;
