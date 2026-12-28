-- Borrar una ficha desde /pacientes: no se destruye nada, va a la papelera y se puede recuperar
-- (la historia clínica se conserva 10 años, ley 26.529). Libera el DNI y los turnos vinculados.
create or replace function public.consultorio_papelera(p jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $f$
declare v_id text := p->>'ficha'; f consultorio.pacientes%rowtype; v_dni text; v_pap jsonb;
begin
  if p->>'accion' = 'listar' then
    return jsonb_build_object('ok', true, 'fichas', (select coalesce(jsonb_agg(jsonb_build_object('id', x.ficha_sheet_id, 'nombre', x.nombre, 'apellido', x.apellido,
        'dni', x.ficha_json #>> '{campos,dni}', 'eliminado', x.eliminado_at) order by x.eliminado_at desc), '[]'::jsonb)
      from consultorio.pacientes x where x.eliminado_at is not null and x.ficha_json ? 'papelera'));
  end if;
  select * into f from consultorio.pacientes where ficha_sheet_id = v_id for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'sin_ficha'); end if;
  if p->>'accion' = 'eliminar' then
    if f.eliminado_at is not null then return jsonb_build_object('ok', true); end if;
    v_pap := jsonb_build_object('dni', f.dni,
      'consolidados', (select coalesce(jsonb_agg(c.id), '[]'::jsonb) from consultorio.consolidados c where c.ficha_id = v_id),
      'claves', (select coalesce(jsonb_agg(v.clave), '[]'::jsonb) from consultorio.vinculos_ficha v where v.ficha_id = v_id));
    update consultorio.consolidados set ficha_id = '' where ficha_id = v_id;
    delete from consultorio.vinculos_ficha where ficha_id = v_id;
    update consultorio.pacientes set eliminado_at = now(), dni = null, ficha_version = ficha_version + 1,
      ficha_json = coalesce(ficha_json, '{}'::jsonb) || jsonb_build_object('papelera', v_pap) where ficha_sheet_id = v_id;
    return jsonb_build_object('ok', true);
  elsif p->>'accion' = 'restaurar' then
    if f.eliminado_at is null then return jsonb_build_object('ok', true); end if;
    if not (coalesce(f.ficha_json, '{}'::jsonb) ? 'papelera') then return jsonb_build_object('ok', false, 'motivo', 'fusionada'); end if;
    v_pap := f.ficha_json->'papelera';
    v_dni := regexp_replace(coalesce(v_pap->>'dni', ''), '\D', '', 'g');
    if v_dni <> '' and exists (select 1 from consultorio.pacientes o where o.eliminado_at is null and o.ficha_sheet_id <> v_id and regexp_replace(coalesce(o.dni, ''), '\D', '', 'g') = v_dni) then
      return jsonb_build_object('ok', false, 'motivo', 'dni_duplicado');
    end if;
    update consultorio.pacientes set eliminado_at = null, dni = nullif(v_pap->>'dni', ''), ficha_version = ficha_version + 1, ficha_json = ficha_json - 'papelera' where ficha_sheet_id = v_id;
    update consultorio.consolidados c set ficha_id = v_id where c.ficha_id = '' and c.id::text in (select jsonb_array_elements_text(v_pap->'consolidados'));
    insert into consultorio.vinculos_ficha(clave, ficha_id) select k, v_id from jsonb_array_elements_text(v_pap->'claves') k on conflict (clave) do nothing;
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('ok', false, 'motivo', 'accion');
end $f$;
revoke all on function public.consultorio_papelera(jsonb) from public, anon, authenticated;
grant execute on function public.consultorio_papelera(jsonb) to service_role;
