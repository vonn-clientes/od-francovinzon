-- "Me los saqué para comer": a los 45 minutos, un solo aviso para que vuelva a ponérselos. Se guarda a qué hora avisar y se borra al avisar o al ponérselos.
create table if not exists consultorio.alineador_afuera (cuenta_id uuid not null references consultorio.cuentas(id) on delete cascade, persona text not null, avisar timestamptz not null, primary key (cuenta_id, persona));
alter table consultorio.alineador_afuera enable row level security;
create or replace function public.consultorio_alineador(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb;
begin
  if p->>'accion'='poner' then
    insert into consultorio.alineador_afuera(cuenta_id,persona,avisar) values ((p->>'cuenta')::uuid, left(p->>'persona',60), now()+make_interval(mins=>least(180,greatest(10,(p->>'minutos')::int))))
      on conflict (cuenta_id,persona) do update set avisar=excluded.avisar;
    return jsonb_build_object('ok',true);
  elsif p->>'accion'='sacar' then
    delete from consultorio.alineador_afuera where cuenta_id=(p->>'cuenta')::uuid and persona=p->>'persona'; return jsonb_build_object('ok',true);
  elsif p->>'accion'='tomar' then
    -- Se borra y se devuelve en un solo paso: nunca sale dos veces. Lo que quedó viejo se borra sin avisar.
    with fuera as (delete from consultorio.alineador_afuera where avisar<=now() returning cuenta_id, persona, avisar)
    select coalesce(jsonb_agg(jsonb_build_object('titular',f.persona='yo','nombre',x.nombre,'celulares',(select jsonb_agg(jsonb_build_object('endpoint',a.endpoint,'keys',jsonb_build_object('p256dh',a.p256dh,'auth',a.auth))) from consultorio.avisos_celular a where a.cuenta_id=c.id))),'[]'::jsonb) into r
    from fuera f join consultorio.cuentas c on c.id=f.cuenta_id and c.eliminada_en is null left join consultorio.cuenta_personas x on x.cuenta_id=c.id and x.id::text=f.persona
    where f.avisar>now()-interval '40 minutes' and (f.persona='yo' or x.id is not null);
    return r;
  end if;
  return jsonb_build_object('ok',false);
end $$;
revoke all on function public.consultorio_alineador(jsonb) from public, anon, authenticated;
grant execute on function public.consultorio_alineador(jsonb) to service_role;
