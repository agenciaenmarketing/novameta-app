-- Cozinha: notas fiscais importadas (PDF/XML/planilha) sem duplicidade, vínculo descrição→item memorizado, favoritos,
-- lote nos lotes, check-in diário editável e leituras do Manual da Cozinha.
ALTER TABLE arquivos MODIFY mime VARCHAR(100) NOT NULL;
ALTER TABLE arquivos ADD COLUMN nome VARCHAR(160) NULL;

CREATE TABLE coz_notas (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  chave VARCHAR(200) NOT NULL,
  numero VARCHAR(40) NOT NULL,
  serie VARCHAR(10) NULL,
  data_emissao DATE NULL,
  fornecedor_nome VARCHAR(160) NOT NULL,
  fornecedor_cnpj VARCHAR(14) NULL,
  valor_total DECIMAL(12,2) NULL,
  itens INT NOT NULL DEFAULT 0,
  arquivo_id CHAR(36) NULL,
  origem VARCHAR(12) NOT NULL DEFAULT 'manual',
  usuario_id CHAR(36) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY coz_notas_chave_uk (chave),
  KEY coz_notas_em_idx (criado_em)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE coz_movimentos ADD COLUMN nota_id BIGINT NULL;
ALTER TABLE coz_lotes ADD COLUMN lote VARCHAR(40) NULL;
ALTER TABLE coz_itens ADD COLUMN favorito TINYINT(1) NOT NULL DEFAULT 0;

-- Descrição (ou código) da nota → item do estoque. Na próxima importação o vínculo vem sozinho.
CREATE TABLE coz_mapa (
  chave VARCHAR(200) NOT NULL PRIMARY KEY,
  item_id CHAR(36) NOT NULL,
  atualizado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE coz_checkin_itens (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  momento ENUM('abertura', 'fechamento') NOT NULL,
  texto VARCHAR(200) NOT NULL,
  tipo ENUM('check', 'numero', 'foto') NOT NULL DEFAULT 'check',
  obrigatorio TINYINT(1) NOT NULL DEFAULT 1,
  minimo DECIMAL(8,2) NULL,
  maximo DECIMAL(8,2) NULL,
  unidade VARCHAR(10) NULL,
  ordem INT NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO coz_checkin_itens (momento, texto, tipo, obrigatorio, minimo, maximo, unidade, ordem) VALUES
  ('abertura', 'Temperatura da geladeira', 'numero', 1, NULL, 5, '°C', 1),
  ('abertura', 'Temperatura do freezer', 'numero', 1, NULL, -18, '°C', 2),
  ('abertura', 'Conferi as validades do dia (Vencendo/Vencidos)', 'check', 1, NULL, NULL, NULL, 3),
  ('abertura', 'Higienizei as bancadas', 'check', 1, NULL, NULL, NULL, 4),
  ('abertura', 'Lancei os recebimentos (notas fiscais)', 'check', 0, NULL, NULL, NULL, 5),
  ('fechamento', 'Lancei todo o consumo do dia', 'check', 1, NULL, NULL, NULL, 1),
  ('fechamento', 'Registrei sobras e descartes com motivo', 'check', 1, NULL, NULL, NULL, 2),
  ('fechamento', 'Fiz a limpeza final', 'check', 1, NULL, NULL, NULL, 3),
  ('fechamento', 'Conferi os itens abaixo do mínimo (Precisa comprar)', 'check', 1, NULL, NULL, NULL, 4);

CREATE TABLE coz_checkins (
  id CHAR(36) NOT NULL PRIMARY KEY,
  data DATE NOT NULL,
  momento ENUM('abertura', 'fechamento') NOT NULL,
  respostas JSON NOT NULL,
  fora_faixa TINYINT(1) NOT NULL DEFAULT 0,
  obs VARCHAR(500) NULL,
  usuario_id CHAR(36) NULL,
  em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY coz_checkins_dia_uk (data, momento)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE coz_manual_leituras (
  usuario_id CHAR(36) NOT NULL,
  versao INT NOT NULL,
  lido_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (usuario_id, versao)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
