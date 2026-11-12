-- Cuentas de test del cliente nuevo. Idempotente. Contraseña en claro (Password.java:8-19).
INSERT INTO accounts (account, pass, pseudo, question, reponse, banned, bannedTime, logged, subscribe)
VALUES
  ('dctest1','dctest','Dctest1','DELETE?','DELETE',0,0,0,0),
  ('dctest2','dctest','Dctest2','DELETE?','DELETE',0,0,0,0),
  ('dctest3','dctest','Dctest3','DELETE?','DELETE',0,0,0,0),
  ('dctest4','dctest','Dctest4','DELETE?','DELETE',0,0,0,0),
  ('dctest5','dctest','Dctest5','DELETE?','DELETE',0,0,0,0),
  ('dctest6','dctest','Dctest6','DELETE?','DELETE',0,0,0,0),
  ('dctest7','dctest','Dctest7','DELETE?','DELETE',0,0,0,0),
  ('dctest8','dctest','Dctest8','DELETE?','DELETE',0,0,0,0),
  -- Sprint 54: cuenta de un solo personaje para los e2e que entran sin nombrarlo.
  ('dctest9','dctest','Dctest9','DELETE?','DELETE',0,0,0,0)
ON DUPLICATE KEY UPDATE pass = VALUES(pass), pseudo = VALUES(pseudo),
  banned = 0, bannedTime = 0, logged = 0;
-- Personajes desconectados (por si un test murió a medias).
UPDATE players p JOIN accounts a ON a.guid = p.account SET p.logged = 0
  WHERE a.account LIKE 'dctest%';
-- dctest1 es MJ (Fondateur). Sin efecto en el game hasta reiniciar el contenedor game.
UPDATE players p JOIN accounts a ON a.guid = p.account SET p.groupe = 1
  WHERE a.account = 'dctest1';
SELECT a.account, a.pseudo, a.logged, COUNT(p.id) AS personajes, MAX(p.groupe) AS grupo
  FROM accounts a LEFT JOIN players p ON p.account = a.guid
  WHERE a.account LIKE 'dctest%' GROUP BY a.guid ORDER BY a.account;
