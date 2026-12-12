-- Base comum do portal novameta.app: usuários, permissões por BU, sessões, alunos e auditoria.
-- Importar no phpMyAdmin do Hostinger (aba Importar) ou: mysql banco < 001_base_comum.sql
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS usuarios (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nome          VARCHAR(120) NOT NULL,
  email         VARCHAR(190) NOT NULL,
  senha_hash    VARCHAR(255) NOT NULL,
  admin         TINYINT(1) NOT NULL DEFAULT 0,  -- Direção geral: todas as BUs e gestão de usuários
  ativo         TINYINT(1) NOT NULL DEFAULT 1,
  trocar_senha  TINYINT(1) NOT NULL DEFAULT 0,  -- senha provisória: troca obrigatória no próximo acesso
  ultimo_acesso DATETIME NULL,
  criado_em     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  criado_por    INT UNSIGNED NULL,
  UNIQUE KEY uq_usuarios_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Perfil de cada usuário em cada BU (uniforme, passeios…). Sem linha = sem acesso à BU.
CREATE TABLE IF NOT EXISTS permissoes (
  usuario_id INT UNSIGNED NOT NULL,
  bu         VARCHAR(40) NOT NULL,
  perfil     VARCHAR(40) NOT NULL,
  PRIMARY KEY (usuario_id, bu),
  CONSTRAINT fk_permissoes_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Só o hash do token fica no banco; o token vai num cookie HttpOnly.
CREATE TABLE IF NOT EXISTS sessoes (
  token_hash  CHAR(64) PRIMARY KEY,
  usuario_id  INT UNSIGNED NOT NULL,
  criado_em   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expira_em   DATETIME NOT NULL,
  ip          VARCHAR(45) NULL,
  KEY ix_sessoes_usuario (usuario_id),
  CONSTRAINT fk_sessoes_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tentativas_login (
  id    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL,
  ip    VARCHAR(45) NULL,
  em    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_tentativas (email, em)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Alunos existem uma vez só para todas as BUs; importados do SophiA, deduplicados por matrícula.
CREATE TABLE IF NOT EXISTS alunos (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  matricula     VARCHAR(40) NOT NULL,
  nome          VARCHAR(160) NOT NULL,
  serie         VARCHAR(60) NULL,
  turma         VARCHAR(60) NULL,
  turno         VARCHAR(30) NULL,
  responsavel   VARCHAR(160) NULL,
  telefone      VARCHAR(40) NULL,
  email         VARCHAR(190) NULL,
  ativo         TINYINT(1) NOT NULL DEFAULT 1,
  atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  atualizado_por INT UNSIGNED NULL,
  UNIQUE KEY uq_alunos_matricula (matricula),
  KEY ix_alunos_nome (nome),
  KEY ix_alunos_turma (serie, turma)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Toda alteração: quem, quando, o quê, motivo e os dados de antes.
CREATE TABLE IF NOT EXISTS auditoria (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  em         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  usuario_id INT UNSIGNED NULL,
  bu         VARCHAR(40) NOT NULL DEFAULT 'portal',
  acao       VARCHAR(60) NOT NULL,
  alvo       VARCHAR(120) NULL,
  motivo     VARCHAR(500) NULL,
  antes      LONGTEXT NULL,
  depois     LONGTEXT NULL,
  ip         VARCHAR(45) NULL,
  KEY ix_auditoria_em (em),
  KEY ix_auditoria_bu (bu, em)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
