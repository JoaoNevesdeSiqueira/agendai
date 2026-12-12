-- Past visits only, for the demo dashboard. Preserve any existing reservations.
INSERT INTO appointment(business_id, professional_id, service_id, customer_ref, starts_at, ends_at, booked_price, status)
SELECT b.id, p.id, s.id, c.id, t.start_time, t.end_time, s.price,
       CASE WHEN n % 3 = 0 AND v.h = 14 THEN 'no_show' ELSE 'completed' END
FROM business b
JOIN professional p ON b.id=p.business_id AND p.name='Alex (demo)'
JOIN service s ON b.id=s.business_id
JOIN app_account c ON c.email='cliente@agendai.example'
CROSS JOIN generate_series(0,13) n
CROSS JOIN (VALUES (9,'Corte'),(11,'Corte e barba'),(14,'Corte'),(16,'Corte e barba')) v(h,service_name)
CROSS JOIN LATERAL (SELECT ((now() AT TIME ZONE b.zone_id)::date - n + make_time(v.h,0,0)) AT TIME ZONE b.zone_id AS at_hour) d
CROSS JOIN LATERAL (SELECT d.at_hour AS start_time, d.at_hour + make_interval(mins=>s.duration_minutes) AS end_time) t
WHERE b.slug='barbearia-demo' AND s.name=v.service_name AND (v.h<>16 OR n%2=0)
  AND extract(isodow FROM t.start_time AT TIME ZONE b.zone_id)<>7 AND t.end_time<=now()
ON CONFLICT DO NOTHING;
