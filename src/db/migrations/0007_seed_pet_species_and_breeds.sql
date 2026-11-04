INSERT INTO "species" ("code", "name") VALUES
  ('rabbit', 'Conejo'),
  ('hamster', 'Hámster'),
  ('guinea-pig', 'Cuy / cobaya'),
  ('bird', 'Ave'),
  ('turtle', 'Tortuga'),
  ('reptile', 'Reptil'),
  ('fish', 'Pez')
ON CONFLICT ("code") DO NOTHING;
--> statement-breakpoint
UPDATE "pets" SET "breed_code" = NULL
WHERE "breed_code" IN (
  SELECT "code" FROM "pet_breeds" WHERE "species_code" = 'other' AND "code" <> 'other-other'
);
--> statement-breakpoint
DELETE FROM "pet_breeds" WHERE "species_code" = 'other' AND "code" <> 'other-other';
--> statement-breakpoint
INSERT INTO "pet_breeds" ("code", "species_code", "name") VALUES
  ('rabbit-mixed', 'rabbit', 'Mestizo / sin raza definida'),
  ('rabbit-lop', 'rabbit', 'Mini lop'),
  ('rabbit-lionhead', 'rabbit', 'Lionhead'),
  ('rabbit-angora', 'rabbit', 'Angora'),
  ('rabbit-rex', 'rabbit', 'Rex'),
  ('rabbit-other', 'rabbit', 'Otra raza no listada'),
  ('hamster-syrian', 'hamster', 'Hámster sirio'),
  ('hamster-dwarf', 'hamster', 'Hámster enano'),
  ('hamster-roborovski', 'hamster', 'Roborovski'),
  ('hamster-other', 'hamster', 'Otra raza no listada'),
  ('guinea-pig-mixed', 'guinea-pig', 'Mestizo / sin raza definida'),
  ('guinea-pig-peruvian', 'guinea-pig', 'Cuy peruano'),
  ('guinea-pig-american', 'guinea-pig', 'Cuy americano'),
  ('guinea-pig-other', 'guinea-pig', 'Otra raza no listada'),
  ('bird-budgie', 'bird', 'Periquito'),
  ('bird-canary', 'bird', 'Canario'),
  ('bird-parrot', 'bird', 'Loro / cotorra'),
  ('bird-lovebird', 'bird', 'Agapornis'),
  ('bird-chicken', 'bird', 'Gallina'),
  ('bird-other', 'bird', 'Otra ave'),
  ('turtle-land', 'turtle', 'Tortuga de tierra'),
  ('turtle-water', 'turtle', 'Tortuga de agua'),
  ('turtle-other', 'turtle', 'Otra tortuga'),
  ('reptile-iguana', 'reptile', 'Iguana'),
  ('reptile-gecko', 'reptile', 'Gecko'),
  ('reptile-snake', 'reptile', 'Serpiente'),
  ('reptile-other', 'reptile', 'Otro reptil'),
  ('fish-goldfish', 'fish', 'Pez dorado'),
  ('fish-betta', 'fish', 'Betta'),
  ('fish-guppy', 'fish', 'Guppy'),
  ('fish-other', 'fish', 'Otro pez')
ON CONFLICT ("code") DO NOTHING;
