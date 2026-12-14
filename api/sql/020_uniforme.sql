-- BU Uniforme: documentos das coleções do front (vendas, produtos, pedidos às confecções…).
-- Alunos NÃO ficam aqui: vêm da base comum (alunos + turmas).
-- seq: ordem global das gravações, para cada tela buscar só o que mudou desde a última leitura.

CREATE TABLE uni_docs (
  colecao VARCHAR(30) NOT NULL,
  id VARCHAR(80) NOT NULL,
  dados LONGTEXT NOT NULL,
  removido TINYINT(1) NOT NULL DEFAULT 0,
  seq BIGINT NOT NULL,
  atualizado_em DATETIME(3) NOT NULL,
  atualizado_por CHAR(36) NULL,
  PRIMARY KEY (colecao, id),
  KEY uni_docs_seq_idx (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Numeração de vendas e pedidos, e o contador seq.
CREATE TABLE uni_contadores (
  nome VARCHAR(30) NOT NULL PRIMARY KEY,
  valor BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO uni_contadores (nome, valor) VALUES ('seq', 0), ('venda', 0), ('pedido', 0);

-- Quem já é Direção nos Passeios entra como Direção no Uniforme (os demais, por convite).
INSERT IGNORE INTO usuario_papeis (usuario_id, bu, papel)
  SELECT usuario_id, 'uniforme', 'direcao' FROM usuario_papeis WHERE bu = 'passeios' AND papel = 'direcao';
