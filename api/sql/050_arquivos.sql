-- Fotos e arquivos enviados pelos sistemas (Manutenção, Limpeza...). O arquivo fica fora do public_html; a API entrega só a quem tem acesso à BU.
CREATE TABLE arquivos (
  id CHAR(36) NOT NULL PRIMARY KEY,
  bu VARCHAR(20) NOT NULL,
  ref VARCHAR(80) NULL,
  tipo VARCHAR(20) NOT NULL,
  caminho VARCHAR(200) NOT NULL,
  mime VARCHAR(40) NOT NULL,
  bytes INT NOT NULL,
  largura INT NULL,
  altura INT NULL,
  criado_por CHAR(36) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY arquivos_ref_idx (bu, ref)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Manutenção: prioridade em níveis (0 baixa, 1 normal, 2 alta, 3 urgente). Antes era 0/1 (1 = prioritária).
UPDATE man_tarefas SET prioridade = IF(prioridade = 1, 2, 1);
ALTER TABLE man_tarefas ALTER prioridade SET DEFAULT 1;
