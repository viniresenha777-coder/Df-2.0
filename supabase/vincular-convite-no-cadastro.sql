begin;
create or replace function fm_beta_private.bind_signup_invite(v_uid uuid, v_email text, p_code text)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_enabled boolean; v_id uuid; v_sender uuid; v_at timestamptz:=now(); v_gifts uuid[]; v_implant uuid; v_weapons uuid[];
begin
 select redemption_enabled into v_enabled from fm_beta_private.settings where singleton=true for share;
 if v_enabled is distinct from true then return jsonb_build_object('ok',false,'status','beta_em_preparacao'); end if;
 if exists(select 1 from fm_beta_private.email_exceptions where email=v_email) then return jsonb_build_object('ok',true,'status','isento'); end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,7301));
 if exists(select 1 from fm_beta_private.invites where redeemed_by=v_uid and redeemed_email=v_email and revoked_at is null) then return jsonb_build_object('ok',true,'status','ja_validado'); end if;
 if p_code is null or char_length(p_code)>100 then return jsonb_build_object('ok',false,'status','codigo_indisponivel'); end if;
 begin
 update fm_beta_private.invites set redeemed_at=v_at, redeemed_by=v_uid, redeemed_email=v_email
 where code_hash=extensions.digest(upper(btrim(p_code)), 'sha256') and redeemed_at is null and revoked_at is null returning id into v_id;
 exception when unique_violation then return jsonb_build_object('ok',false,'status','codigo_indisponivel');
 end;
 if v_id is null then return jsonb_build_object('ok',false,'status','codigo_indisponivel'); end if;
 if not exists(select 1 from fm_beta_private.reward_claims where account_id=v_uid or email=v_email) then
 select jogador into v_sender from public.fm_administradores order by jogador limit 1;
 if v_sender is null then raise exception 'Remetente administrativo indisponivel'; end if;
 with gifts as (
 insert into public.fm_presentes(remetente,destinatario,tipo,quantidade,item_id,transferivel)
 values (v_sender,v_uid,'dinheiro',20000,null,false),(v_sender,v_uid,'creditos',250,null,false),
 (v_sender,v_uid,'implante',1,'implante_28',false),(v_sender,v_uid,'arma',1,'lamina',false),(v_sender,v_uid,'arma',1,'barrett',false)
 returning id,tipo
 )
 select array_agg(id), (array_agg(id) filter(where tipo='implante'))[1], array_agg(id) filter(where tipo='arma') into v_gifts,v_implant,v_weapons from gifts;
 insert into fm_beta_private.reward_claims(account_id,email,invite_id,activated_at,expires_at,gift_ids,implant_gift_id,weapon_gift_ids)
 values(v_uid,v_email,v_id,v_at,v_at+interval '60 days',v_gifts,v_implant,v_weapons);
 end if;
 return jsonb_build_object('ok',true,'status','validado','reward_state','pending');
end;$function$;
revoke all on function fm_beta_private.bind_signup_invite(uuid,text,text) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION fm_beta_private.redeem(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_email text;
begin
 if v_uid is null then return jsonb_build_object('ok',false,'status','login_necessario'); end if;
 select lower(btrim(u.email)) into v_email from auth.users u where u.id=v_uid and u.email_confirmed_at is not null;
 if v_email is null or v_email='' then return jsonb_build_object('ok',false,'status','email_nao_confirmado'); end if;
 return fm_beta_private.bind_signup_invite(v_uid,v_email,p_code);
end;$function$;

create or replace function fm_beta_private.bind_new_account()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  result jsonb;
  code text := new.raw_user_meta_data ->> 'fm_signup_invite';
begin
  if not coalesce((select redemption_enabled from fm_beta_private.settings where singleton), false)
     or exists (select 1 from fm_beta_private.email_exceptions where email=lower(btrim(new.email))) then
    return new;
  end if;
  result := fm_beta_private.bind_signup_invite(new.id, lower(btrim(new.email)), code);
  if result->>'status' <> 'validado' then
    raise exception 'Convite beta indisponível' using errcode='P0001';
  end if;
  update auth.users set raw_user_meta_data=raw_user_meta_data - 'fm_signup_invite' where id=new.id;
  return new;
end;
$$;
revoke all on function fm_beta_private.bind_new_account() from public,anon,authenticated;
drop trigger if exists fm_bind_new_account on auth.users;
create trigger fm_bind_new_account after insert on auth.users
for each row execute function fm_beta_private.bind_new_account();
commit;
