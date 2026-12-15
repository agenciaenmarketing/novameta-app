-- Currículos: pergunta eliminatória e tipo upload, funil de seleção, ficha estruturada (extraída do currículo), candidatos de teste.
ALTER TABLE cur_perguntas ADD COLUMN eliminatoria TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE cur_perguntas ADD COLUMN elimina_se VARCHAR(200) NULL;
ALTER TABLE cur_inscricoes ADD COLUMN eliminada TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE cur_inscricoes ADD COLUMN eliminacao VARCHAR(400) NULL;
ALTER TABLE cur_candidatos ADD COLUMN status VARCHAR(12) NOT NULL DEFAULT 'novo';
ALTER TABLE cur_candidatos ADD COLUMN nota_entrevista DECIMAL(3,1) NULL;
ALTER TABLE cur_candidatos ADD COLUMN perfil MEDIUMTEXT NULL;
ALTER TABLE cur_candidatos ADD COLUMN perfil_auto TEXT NULL;
ALTER TABLE cur_candidatos ADD COLUMN perfil_em DATETIME(3) NULL;
ALTER TABLE cur_candidatos ADD COLUMN perfil_erro VARCHAR(300) NULL;
ALTER TABLE cur_candidatos ADD COLUMN exp_meses INT NULL;
ALTER TABLE cur_candidatos ADD COLUMN exp_area_meses INT NULL;
ALTER TABLE cur_candidatos ADD COLUMN teste TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE cur_candidatos ADD KEY cur_cand_status (status);
UPDATE cur_candidatos SET status = 'triado' WHERE lido_em IS NOT NULL;
