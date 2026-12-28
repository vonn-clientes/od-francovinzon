-- Cuentas de pacientes (/cuenta). Solo agrega tablas y funciones: no toca turnos, fichas ni bloqueos.
create table if not exists consultorio.cuentas (
  id uuid primary key default gen_random_uuid(),
  email text not null, clave_hash text not null,
  dni text not null, nombre text not null, apellido text not null default '', fecha_nacimiento date, telefono text not null default '',
  sesion_version integer not null default 1, creada_en timestamptz not null default now(), ultimo_ingreso timestamptz, eliminada_en timestamptz
);
create unique index if not exists cuentas_email_uq on consultorio.cuentas (lower(email)) where eliminada_en is null;
create unique index if not exists cuentas_dni_uq on consultorio.cuentas (dni) where eliminada_en is null;
create table if not exists consultorio.cuenta_personas (
  id uuid primary key default gen_random_uuid(), cuenta_id uuid not null references consultorio.cuentas(id) on delete cascade,
  dni text not null, nombre text not null, apellido text not null default '', fecha_nacimiento date, creada_en timestamptz not null default now(),
  unique (cuenta_id, dni)
);
create table if not exists consultorio.cuenta_tokens (
  hash text primary key, cuenta_id uuid not null references consultorio.cuentas(id) on delete cascade,
  vence timestamptz not null, usado_en timestamptz, creado_en timestamptz not null default now()
);
create table if not exists consultorio.cuenta_limites (clave text not null, ocurrido timestamptz not null default now());
create index if not exists cuenta_limites_idx on consultorio.cuenta_limites (clave, ocurrido);
create table if not exists consultorio.ficha_visible (ficha_id text primary key, pendiente boolean not null default false, actualizado timestamptz not null default now());
alter table consultorio.cuentas enable row level security;
alter table consultorio.cuenta_personas enable row level security;
alter table consultorio.cuenta_tokens enable row level security;
alter table consultorio.cuenta_limites enable row level security;
alter table consultorio.ficha_visible enable row level security;

-- Cuenta un intento y dice si todavía está dentro del tope. p_sumar=false solo consulta.
create or replace function public.consultorio_cuenta_limite(p_clave text, p_max integer, p_segundos integer, p_sumar boolean default true)
returns boolean language plpgsql security definer set search_path to '' as $$
declare n integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('cuenta_limite|'||p_clave,0));
  delete from consultorio.cuenta_limites where ocurrido < now() - interval '32 days';
  select count(*) into n from consultorio.cuenta_limites where clave=p_clave and ocurrido > now() - make_interval(secs => p_segundos);
  if n >= p_max then return false; end if;
  if p_sumar then insert into consultorio.cuenta_limites(clave) values (p_clave); end if;
  return true;
end $$;

create or replace function public.consultorio_cuenta_leer(p_id uuid default null, p_email text default null, p_dni text default null)
returns jsonb language sql stable security definer set search_path to '' as $$
  select to_jsonb(c) || jsonb_build_object('personas', coalesce((select jsonb_agg(to_jsonb(p) order by p.creada_en) from consultorio.cuenta_personas p where p.cuenta_id=c.id),'[]'::jsonb))
  from consultorio.cuentas c where c.eliminada_en is null
    and ((p_id is not null and c.id=p_id) or (p_email is not null and lower(c.email)=lower(p_email)) or (p_dni is not null and c.dni=p_dni)) limit 1;
$$;

create or replace function public.consultorio_cuenta_crear(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v uuid;
begin
  insert into consultorio.cuentas(email,clave_hash,dni,nombre,apellido,fecha_nacimiento,telefono,ultimo_ingreso)
  values (lower(trim(p->>'email')),p->>'clave_hash',p->>'dni',p->>'nombre',coalesce(p->>'apellido',''),nullif(p->>'fecha_nacimiento','')::date,coalesce(p->>'telefono',''),now()) returning id into v;
  return jsonb_build_object('ok',true,'id',v);
exception when unique_violation then
  return jsonb_build_object('ok',false,'error',case when exists(select 1 from consultorio.cuentas where dni=p->>'dni' and eliminada_en is null) then 'dni' else 'email' end);
end $$;

create or replace function public.consultorio_cuenta_persona(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  if p->>'accion'='quitar' then
    delete from consultorio.cuenta_personas where id=(p->>'id')::uuid and cuenta_id=(p->>'cuenta_id')::uuid;
    return jsonb_build_object('ok',found);
  end if;
  if (select count(*) from consultorio.cuenta_personas where cuenta_id=(p->>'cuenta_id')::uuid) >= 10 then return jsonb_build_object('ok',false,'error','tope'); end if;
  insert into consultorio.cuenta_personas(cuenta_id,dni,nombre,apellido,fecha_nacimiento)
  values ((p->>'cuenta_id')::uuid,p->>'dni',p->>'nombre',coalesce(p->>'apellido',''),nullif(p->>'fecha_nacimiento','')::date) on conflict (cuenta_id,dni) do nothing;
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.consultorio_cuenta_token(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v uuid;
begin
  if p->>'accion'='crear' then
    update consultorio.cuenta_tokens set usado_en=now() where cuenta_id=(p->>'cuenta_id')::uuid and usado_en is null;
    insert into consultorio.cuenta_tokens(hash,cuenta_id,vence) values (p->>'hash',(p->>'cuenta_id')::uuid,now()+interval '1 hour');
    return jsonb_build_object('ok',true);
  end if;
  update consultorio.cuenta_tokens set usado_en=now() where hash=p->>'hash' and usado_en is null and vence>now() returning cuenta_id into v;
  if v is null then return jsonb_build_object('ok',false); end if;
  -- Clave nueva: se cierran todas las sesiones abiertas.
  update consultorio.cuentas set clave_hash=p->>'clave_hash', sesion_version=sesion_version+1 where id=v and eliminada_en is null;
  return jsonb_build_object('ok',found,'id',v);
end $$;

create or replace function public.consultorio_cuenta_cambiar(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  if p->>'accion'='ingreso' then update consultorio.cuentas set ultimo_ingreso=now() where id=(p->>'id')::uuid;
  elsif p->>'accion'='cerrar-sesiones' then update consultorio.cuentas set sesion_version=sesion_version+1 where id=(p->>'id')::uuid;
  elsif p->>'accion'='clave' then update consultorio.cuentas set clave_hash=p->>'clave_hash', sesion_version=sesion_version+1 where id=(p->>'id')::uuid;
  elsif p->>'accion'='email' then
    begin
      update consultorio.cuentas set email=lower(p->>'email') where id=(p->>'id')::uuid and eliminada_en is null;
    exception when unique_violation then return jsonb_build_object('ok',false,'error','email');
    end;
  elsif p->>'accion'='eliminar' then
    update consultorio.cuentas set eliminada_en=now(), sesion_version=sesion_version+1, clave_hash='-' where id=(p->>'id')::uuid;
    delete from consultorio.cuenta_personas where cuenta_id=(p->>'id')::uuid;
  end if;
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.consultorio_ficha_visible(p_ficha text, p_pendiente boolean default null)
returns boolean language plpgsql security definer set search_path to '' as $$
declare v boolean;
begin
  if p_pendiente is not null then
    insert into consultorio.ficha_visible(ficha_id,pendiente) values (p_ficha,p_pendiente) on conflict (ficha_id) do update set pendiente=excluded.pendiente, actualizado=now();
  end if;
  select pendiente into v from consultorio.ficha_visible where ficha_id=p_ficha;
  return coalesce(v,false);
end $$;

do $$ declare f text; begin
  foreach f in array array['consultorio_cuenta_limite(text,integer,integer,boolean)','consultorio_cuenta_leer(uuid,text,text)','consultorio_cuenta_crear(jsonb)','consultorio_cuenta_persona(jsonb)','consultorio_cuenta_token(jsonb)','consultorio_cuenta_cambiar(jsonb)','consultorio_ficha_visible(text,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
