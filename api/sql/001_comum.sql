-- Base comum do novameta.app: usuários, papéis por BU, sessões, turmas, alunos, auditoria.
-- Executado pela própria API (nucleo/migrar.php), uma vez, em ordem de nome de arquivo.
-- Regra do executor: um comando por bloco terminado em ";" no fim da linha.

CREATE TABLE usuarios (
  id CHAR(36) NOT NULL PRIMARY KEY,
  nome VARCHAR(160) NOT NULL DEFAULT '',
  email VARCHAR(190) NOT NULL,
  senha_hash VARCHAR(255) NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY usuarios_email_uk (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Papel por BU (ex.: bu = 'passeios', papel = 'direcao').
CREATE TABLE usuario_papeis (
  usuario_id CHAR(36) NOT NULL,
  bu VARCHAR(30) NOT NULL,
  papel VARCHAR(30) NOT NULL,
  PRIMARY KEY (usuario_id, bu, papel),
  CONSTRAINT usuario_papeis_usuario_fk FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sessão: só o hash do token fica no banco.
CREATE TABLE sessoes (
  hash CHAR(64) NOT NULL PRIMARY KEY,
  usuario_id CHAR(36) NOT NULL,
  criada_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expira_em DATETIME(3) NOT NULL,
  KEY sessoes_usuario_idx (usuario_id),
  CONSTRAINT sessoes_usuario_fk FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Convite e recuperação de senha (link de uso único).
CREATE TABLE tokens_acesso (
  hash CHAR(64) NOT NULL PRIMARY KEY,
  usuario_id CHAR(36) NOT NULL,
  tipo ENUM('convite', 'recuperacao') NOT NULL,
  expira_em DATETIME(3) NOT NULL,
  usado_em DATETIME(3) NULL,
  CONSTRAINT tokens_usuario_fk FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tentativas_login (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL,
  ip VARCHAR(64) NOT NULL,
  em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY tentativas_email_idx (email, em),
  KEY tentativas_ip_idx (ip, em)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE turmas (
  id CHAR(36) NOT NULL PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  segmento ENUM('infantil', 'fund1', 'fund2', 'medio') NOT NULL,
  ano_letivo INT NOT NULL,
  professor VARCHAR(160) NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY turmas_nome_ano_uk (nome, ano_letivo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE alunos (
  id CHAR(36) NOT NULL PRIMARY KEY,
  matricula VARCHAR(40) NOT NULL,
  nome VARCHAR(160) NOT NULL,
  turma_id CHAR(36) NULL,
  responsavel VARCHAR(160) NULL,
  telefone VARCHAR(60) NULL,
  email VARCHAR(190) NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY alunos_matricula_uk (matricula),
  KEY alunos_turma_idx (turma_id),
  CONSTRAINT alunos_turma_fk FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Professor(a) x turmas (vale para todas as BUs).
CREATE TABLE professor_turmas (
  user_id CHAR(36) NOT NULL,
  turma_id CHAR(36) NOT NULL,
  PRIMARY KEY (user_id, turma_id),
  CONSTRAINT professor_turmas_usuario_fk FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT professor_turmas_turma_fk FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Toda alteração: quem, quando, antes e depois.
CREATE TABLE auditoria (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  bu VARCHAR(30) NOT NULL,
  tabela VARCHAR(60) NOT NULL,
  registro_id VARCHAR(80) NULL,
  acao VARCHAR(20) NOT NULL,
  usuario_id CHAR(36) NULL,
  antes LONGTEXT NULL,
  depois LONGTEXT NULL,
  motivo TEXT NULL,
  em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY auditoria_bu_em_idx (bu, em),
  KEY auditoria_registro_idx (bu, tabela, registro_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
