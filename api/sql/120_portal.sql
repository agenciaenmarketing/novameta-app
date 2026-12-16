-- Pacote dez/2026, seções 5 e 6: Avisos, situação do aluno com histórico e Central de Compras.

CREATE TABLE avisos (
  id CHAR(36) NOT NULL PRIMARY KEY,
  titulo VARCHAR(160) NOT NULL,
  texto TEXT NOT NULL,
  categoria VARCHAR(40) NULL,
  prioridade TINYINT NOT NULL DEFAULT 0,
  publico_tipo VARCHAR(10) NOT NULL DEFAULT 'todos',
  publico_valores TEXT NULL,
  publicar_em DATETIME(3) NOT NULL,
  expira_em DATETIME(3) NULL,
  fixado TINYINT(1) NOT NULL DEFAULT 0,
  exige_leitura TINYINT(1) NOT NULL DEFAULT 0,
  links TEXT NULL,
  autor_id CHAR(36) NULL,
  criado_em DATETIME(3) NOT NULL,
  atualizado_em DATETIME(3) NOT NULL,
  removido TINYINT(1) NOT NULL DEFAULT 0,
  KEY avisos_pub_idx (removido, publicar_em)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE aviso_leituras (
  aviso_id CHAR(36) NOT NULL,
  usuario_id CHAR(36) NOT NULL,
  lido_em DATETIME(3) NOT NULL,
  PRIMARY KEY (aviso_id, usuario_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE alunos ADD COLUMN situacao VARCHAR(30) NOT NULL DEFAULT 'ativo', ADD COLUMN ano_entrada INT NULL, ADD COLUMN ano_saida INT NULL, ADD KEY alunos_situacao_idx (situacao);
UPDATE alunos SET situacao = 'ex_aluno' WHERE ativo = 0;

-- Linha do tempo do aluno: nada é apagado.
CREATE TABLE aluno_historico (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  aluno_id CHAR(36) NOT NULL,
  tipo VARCHAR(20) NOT NULL,
  data DATE NOT NULL,
  de VARCHAR(30) NULL,
  para VARCHAR(30) NULL,
  texto VARCHAR(1000) NULL,
  usuario_id CHAR(36) NULL,
  em DATETIME(3) NOT NULL,
  KEY aluno_hist_idx (aluno_id, data)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Situação de compra dos itens da Cozinha e dos materiais da Manutenção (o estoque comum usa est_produtos.pedido_*).
CREATE TABLE compras_status (
  chave VARCHAR(60) NOT NULL PRIMARY KEY,
  status VARCHAR(10) NOT NULL,
  qtd DECIMAL(12,3) NULL,
  obs VARCHAR(200) NULL,
  usuario_id CHAR(36) NULL,
  em DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
