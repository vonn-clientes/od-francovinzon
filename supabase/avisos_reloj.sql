-- Cada 10 minutos, de 7 a 1 (Argentina), pide que se manden los recordatorios que toquen. Los de turnos cortan solos a las 21; de noche solo sale el de los alineadores (supabase/alineadores.sql). Usa pg_cron y pg_net, ya instalados.
insert into consultorio.avisos_config(clave,valor) values ('reloj', replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','')) on conflict (clave) do nothing;
select cron.schedule('avisos-turnos', '*/10 10-23,0-3 * * *', $$
  select net.http_post(url := 'https://odfrancovinzon.vonn.com.ar/api/cuenta?avisos=1',
    headers := jsonb_build_object('Content-Type','application/json','x-avisos',(select valor from consultorio.avisos_config where clave='reloj')), body := '{}'::jsonb, timeout_milliseconds := 30000)
$$);
