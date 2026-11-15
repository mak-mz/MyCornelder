-- Replace the two original locations with the sites of the Port of Beira.
-- The old ones are deactivated, not deleted: people still assigned to them
-- keep that value until HR moves them to one of the new sites.
INSERT INTO "Location" ("id", "slug", "name", "city", "country", "isActive", "updatedAt")
VALUES
  ('loc_' || replace(gen_random_uuid()::text, '-', ''), 'edificio-administracao', 'Edifício da Administração', 'Beira', 'MZ', true, now()),
  ('loc_' || replace(gen_random_uuid()::text, '-', ''), 'pousada', 'Pousada', 'Beira', 'MZ', true, now()),
  ('loc_' || replace(gen_random_uuid()::text, '-', ''), 'terminal-contentores', 'Terminal de Contentores', 'Beira', 'MZ', true, now()),
  ('loc_' || replace(gen_random_uuid()::text, '-', ''), 'terminal-carga-geral', 'Terminal de Carga Geral', 'Beira', 'MZ', true, now()),
  ('loc_' || replace(gen_random_uuid()::text, '-', ''), 'manutencao', 'Manutenção', 'Beira', 'MZ', true, now()),
  ('loc_' || replace(gen_random_uuid()::text, '-', ''), 'ttc', 'TTC', 'Beira', 'MZ', true, now()),
  ('loc_' || replace(gen_random_uuid()::text, '-', ''), 'portao-08', 'Portão 08', 'Beira', 'MZ', true, now())
ON CONFLICT ("slug") DO UPDATE
  SET "name" = EXCLUDED."name", "isActive" = true, "updatedAt" = now();

UPDATE "Location"
SET "isActive" = false, "updatedAt" = now()
WHERE "slug" IN ('beira', 'maputo');
