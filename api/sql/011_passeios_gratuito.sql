-- Evento gratuito para os alunos e, opcionalmente, sem custo para o colégio.
ALTER TABLE pas_passeios ADD COLUMN gratuito TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE pas_passeios ADD COLUMN sem_custo TINYINT(1) NOT NULL DEFAULT 0;
