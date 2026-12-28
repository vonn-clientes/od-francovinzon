-- El paciente puede corregir el correo de su cuenta (acción 'email'). Reemplaza la función completa.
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
