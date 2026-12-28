-- Cualquiera puede crear su cuenta con la foto del DNI.
--  verificada=false: ya es paciente pero no pudo confirmar el celular; no ve su historia hasta que el consultorio lo apruebe.
--  datos: lo que completó quien todavía no tiene ficha ({"yo": {...}, "<persona>": {...}}). Pasa a la ficha cuando se crea.
alter table consultorio.cuentas add column if not exists verificada boolean not null default true;
alter table consultorio.cuentas add column if not exists datos jsonb not null default '{}'::jsonb;

create or replace function public.consultorio_cuenta_crear(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v uuid;
begin
  insert into consultorio.cuentas(email,clave_hash,dni,nombre,apellido,fecha_nacimiento,telefono,ultimo_ingreso,verificada)
  values (lower(trim(p->>'email')),p->>'clave_hash',p->>'dni',p->>'nombre',coalesce(p->>'apellido',''),nullif(p->>'fecha_nacimiento','')::date,coalesce(p->>'telefono',''),now(),coalesce((p->>'verificada')::boolean,true)) returning id into v;
  return jsonb_build_object('ok',true,'id',v);
exception when unique_violation then
  return jsonb_build_object('ok',false,'error',case when exists(select 1 from consultorio.cuentas where dni=p->>'dni' and eliminada_en is null) then 'dni' else 'email' end);
end $$;

-- p: {accion: 'listar' | 'verificar' | 'rechazar' | 'datos', id, persona, datos}
create or replace function public.consultorio_cuenta_extra(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare n integer;
begin
  if p->>'accion'='listar' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'apellido',apellido,'dni',dni,'telefono',telefono,'creada',creada_en) order by creada_en)
      from consultorio.cuentas where not verificada and eliminada_en is null),'[]'::jsonb);
  elsif p->>'accion'='verificar' then
    update consultorio.cuentas set verificada=true where id=(p->>'id')::uuid and eliminada_en is null; get diagnostics n = row_count;
  elsif p->>'accion'='rechazar' then
    update consultorio.cuentas set eliminada_en=now(), sesion_version=sesion_version+1, clave_hash='-' where id=(p->>'id')::uuid and not verificada and eliminada_en is null; get diagnostics n = row_count;
  elsif p->>'accion'='datos' then
    update consultorio.cuentas set datos=jsonb_set(datos, array[p->>'persona'], coalesce(datos->(p->>'persona'),'{}'::jsonb) || (p->'datos'), true)
      where id=(p->>'id')::uuid and eliminada_en is null; get diagnostics n = row_count;
  end if;
  return jsonb_build_object('ok',coalesce(n,0)>0);
end $$;
revoke all on function public.consultorio_cuenta_extra(jsonb) from public, anon, authenticated;
grant execute on function public.consultorio_cuenta_extra(jsonb) to service_role;
