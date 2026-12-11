-- Demo profile only. The three fictional accounts share the documented demonstration password.
INSERT INTO app_account(email, password_hash, role, business_id, professional_id)
SELECT v.email, '$2a$12$YPyJH2hIh/Ea58eH9Gbkn..8VBK0HRQnaIKdorcZbeX8idxVB74Tq',
       v.role, CASE WHEN v.role <> 'customer' THEN b.id END,
       CASE WHEN v.role = 'professional' THEN p.id END
FROM business b JOIN professional p ON p.business_id=b.id AND p.name='Alex (demo)'
CROSS JOIN (VALUES ('cliente@agendai.example','customer'),('alex@agendai.example','professional'),
                  ('dono@agendai.example','owner')) v(email,role)
WHERE b.slug='barbearia-demo';
