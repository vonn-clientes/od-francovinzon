-- La ficha de un DNI, solo si hay exactamente una. Suma "eliminado_at is null": una ficha borrada o fusionada
-- que conservó el DNI no puede aparecer en la cuenta del paciente ni impedir que se encuentre la vigente.
-- Reemplaza la función que ya existe, con los mismos parámetros. Aplicar a mano; el código anda igual sin esto.
create or replace function public.consultorio_ficha_por_identidad(p_dni text, p_telefono text)
returns text language sql stable security definer set search_path to 'consultorio', 'public' as $$
  select (
    select case when count(*)=1 then max(ficha_sheet_id) end from consultorio.pacientes
    where regexp_replace(coalesce(dni,''),'\D','','g')=regexp_replace(p_dni,'\D','','g') and ficha_sheet_id is not null and eliminado_at is null
  )
  where length(regexp_replace(coalesce(p_dni,''),'\D','','g'))>=6 and regexp_replace(coalesce(p_dni,''),'\D','','g') !~ '^(\d)\1*$';
$$;
revoke all on function public.consultorio_ficha_por_identidad(text, text) from public, anon, authenticated;
grant execute on function public.consultorio_ficha_por_identidad(text, text) to service_role;
