-- Cuentas y posiciones de test. Idempotente.
-- Smokes (tools/smoke): sl1/sl1 con Mully (id 30) y sl2/sl2 con Ougi (id 36) juntos en el mapa 4.
UPDATE demonis_login.players SET map = 4, cell = 281, logged = 0 WHERE id = 30;
UPDATE demonis_login.players SET map = 4, cell = 282, logged = 0 WHERE id = 36;
UPDATE demonis_login.accounts SET logged = 0 WHERE account LIKE 'sl%';
-- Forge (id 37) es el único personaje sin grupo de staff: lo necesita el smoke de amigos (FA rechaza staff).
UPDATE demonis_login.players SET groupe = -1 WHERE id = 37;
-- Cliente (client/tools/bot/sql/test-accounts.sql): dctest1..8, contraseña dctest.
-- Los personajes Dcuno..Dcocho los crea `pnpm bot setup` por protocolo.
INSERT INTO demonis_login.accounts (account, pass, pseudo, question, reponse, banned, bannedTime, logged, subscribe)
VALUES
  ('dctest1','dctest','Dctest1','DELETE?','DELETE',0,0,0,0),
  ('dctest2','dctest','Dctest2','DELETE?','DELETE',0,0,0,0),
  ('dctest3','dctest','Dctest3','DELETE?','DELETE',0,0,0,0),
  ('dctest4','dctest','Dctest4','DELETE?','DELETE',0,0,0,0),
  ('dctest5','dctest','Dctest5','DELETE?','DELETE',0,0,0,0),
  ('dctest6','dctest','Dctest6','DELETE?','DELETE',0,0,0,0),
  ('dctest7','dctest','Dctest7','DELETE?','DELETE',0,0,0,0),
  ('dctest8','dctest','Dctest8','DELETE?','DELETE',0,0,0,0)
ON DUPLICATE KEY UPDATE pass = VALUES(pass), pseudo = VALUES(pseudo), banned = 0, bannedTime = 0, logged = 0;
-- Smoke de inventario (demonis_items_smoke.py): botas 1624 con guid 379909 en la bolsa de Mully.
-- Existían en la BD de la homelab pero no en los dumps; con un volumen recién importado faltaban.
INSERT IGNORE INTO demonis_login.`world.entity.objects` (id, template, quantity, position, stats)
VALUES (379909, 1624, 1, -1, '7d#2d#0#0#0d0+45');
UPDATE demonis_login.players SET objets = CONCAT(objets, '379909|')
WHERE id = 30 AND CONCAT('|', objets) NOT LIKE '%|379909|%';
