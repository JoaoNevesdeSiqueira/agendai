-- Fictional business, people and prices. Only loaded with the demo profile.
INSERT INTO business (slug, name, zone_id)
VALUES ('barbearia-demo', 'Barbearia do Bairro (demo)', 'America/Sao_Paulo');
INSERT INTO professional (business_id, name)
SELECT id, 'Alex (demo)' FROM business WHERE slug = 'barbearia-demo';
INSERT INTO service (business_id, name, duration_minutes, price)
SELECT id, 'Corte', 30, 45.00 FROM business WHERE slug = 'barbearia-demo'
UNION ALL
SELECT id, 'Corte e barba', 60, 70.00 FROM business WHERE slug = 'barbearia-demo';
INSERT INTO offering
SELECT b.id, p.id, s.id FROM business b
JOIN professional p ON p.business_id=b.id JOIN service s ON s.business_id=b.id
WHERE b.slug='barbearia-demo';
INSERT INTO working_period
SELECT p.id, day, period.opens, period.closes
FROM professional p JOIN business b ON b.id=p.business_id
CROSS JOIN generate_series(1,6) AS day
CROSS JOIN (VALUES (time '09:00', time '12:00'), (time '13:00', time '18:00')) AS period(opens,closes)
WHERE b.slug='barbearia-demo';
