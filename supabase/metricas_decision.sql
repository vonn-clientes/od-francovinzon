-- Datos para las métricas de decisión de /admin (lib/metricasDecision.js), en una sola lectura.
-- Incluye los turnos cancelados, que las demás funciones ocultan. Sin mails. Solo lee: no cambia nada.
-- plpgsql a propósito: valida las tablas al usarla, no al crearla.
create or replace function public.consultorio_metricas_decision(p jsonb)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare d timestamptz := coalesce((p->>'desde')::timestamptz, now() - interval '200 days'); h timestamptz := coalesce((p->>'hasta')::timestamptz, now() + interval '365 days');
begin
  return jsonb_build_object('ok', true,
    'turnos', (select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'evento',t.calendar_event_id,'inicio',t.inicio,'fin',t.fin,'tipo',t.tipo,'motivo',t.motivo,
        'paciente_nombre',t.paciente_nombre,'dni',t.dni,'telefono',t.telefono,'cancelado',t.estado is not distinct from 'cancelado') order by t.inicio),'[]'::jsonb)
      from consultorio.turnos t where t.inicio>=d and t.inicio<h and (t.estado is not distinct from 'cancelado' or t.en_origen is not false)),
    'bloqueos', (select coalesce(jsonb_agg(jsonb_build_object('inicio',b.inicio,'fin',b.fin)),'[]'::jsonb)
      from consultorio.bloqueos b where b.clase='bloqueo' and b.en_origen is not false and b.fin>d and b.inicio<h),
    'eventos', (select coalesce(jsonb_agg(jsonb_build_object('cuando',a.ocurrido_at,'tipo',a.tipo,'detalle',a.detalle,'actor',a.actor) order by a.ocurrido_at),'[]'::jsonb)
      from consultorio.actividad_log a where a.tipo in ('turno_creado','sobreturno_creado','turno_cancelado') and a.ocurrido_at>=d),
    'cuentas', (select coalesce(jsonb_agg(jsonb_build_object('dni',c.dni,'nombre',c.nombre,'apellido',c.apellido,'verificada',c.verificada,
        'visto',(select max(u.dia) from consultorio.cuenta_uso u where u.cuenta_id=c.id),
        'personas',(select coalesce(jsonb_agg(jsonb_build_object('dni',x.dni,'nombre',x.nombre,'apellido',x.apellido)),'[]'::jsonb) from consultorio.cuenta_personas x where x.cuenta_id=c.id))),'[]'::jsonb)
      from consultorio.cuentas c where c.eliminada_en is null));
end $$;
revoke all on function public.consultorio_metricas_decision(jsonb) from public, anon, authenticated;
grant execute on function public.consultorio_metricas_decision(jsonb) to service_role;
