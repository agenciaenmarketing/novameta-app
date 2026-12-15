-- Currículos (banco de talentos): formulário público por área/cargo com perguntas editáveis,
-- ficha única por candidato (e-mail) e arquivo do currículo salvo no Google Drive da escola.
CREATE TABLE cur_config (
  chave VARCHAR(40) NOT NULL PRIMARY KEY,
  valor TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO cur_config (chave, valor) VALUES
  ('pasta_raiz_nome', 'Currículos - Colégio Nova Meta'),
  ('retencao_meses', '24'),
  ('aviso_lgpd', 'Autorizo o Colégio Nova Meta a guardar meus dados e meu currículo para processos seletivos por até 24 meses. Posso pedir a exclusão a qualquer momento.'),
  ('envios_por_hora', '5');

CREATE TABLE cur_areas (
  id CHAR(36) NOT NULL PRIMARY KEY,
  nome VARCHAR(80) NOT NULL,
  descricao VARCHAR(240) NULL,
  icone VARCHAR(20) NOT NULL DEFAULT 'ficha',
  ordem INT NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE cur_cargos (
  id CHAR(36) NOT NULL PRIMARY KEY,
  area_id CHAR(36) NOT NULL,
  nome VARCHAR(80) NOT NULL,
  ordem INT NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  KEY cur_cargos_area (area_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- tipo: texto, paragrafo, opcoes (uma), multipla (várias), sim_nao, numero, data. cargo_id NULL = vale para a área toda.
CREATE TABLE cur_perguntas (
  id CHAR(36) NOT NULL PRIMARY KEY,
  area_id CHAR(36) NOT NULL,
  cargo_id CHAR(36) NULL,
  rotulo VARCHAR(200) NOT NULL,
  ajuda VARCHAR(200) NULL,
  tipo VARCHAR(12) NOT NULL,
  opcoes TEXT NULL,
  obrigatoria TINYINT(1) NOT NULL DEFAULT 0,
  ordem INT NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  KEY cur_perg_area (area_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ficha oficial: uma por pessoa (e-mail). Cada envio do formulário vira uma inscrição ligada a ela.
CREATE TABLE cur_candidatos (
  id CHAR(36) NOT NULL PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  telefone VARCHAR(30) NOT NULL,
  cidade VARCHAR(80) NULL,
  bairro VARCHAR(80) NULL,
  nascimento DATE NULL,
  escolaridade VARCHAR(40) NULL,
  linkedin VARCHAR(200) NULL,
  avaliacao TINYINT NOT NULL DEFAULT 0,
  favorito TINYINT(1) NOT NULL DEFAULT 0,
  arquivado TINYINT(1) NOT NULL DEFAULT 0,
  tags VARCHAR(240) NULL,
  lido_em DATETIME(3) NULL,
  consentimento_em DATETIME(3) NOT NULL,
  criado_em DATETIME(3) NOT NULL,
  atualizado_em DATETIME(3) NOT NULL,
  UNIQUE KEY cur_cand_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- drive_status: OK (no Drive), PENDENTE (guardado aqui até o Drive aceitar), SEM (enviou sem arquivo).
CREATE TABLE cur_inscricoes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  candidato_id CHAR(36) NOT NULL,
  area_id CHAR(36) NOT NULL,
  cargo_id CHAR(36) NULL,
  area_nome VARCHAR(80) NOT NULL,
  cargo_nome VARCHAR(80) NULL,
  respostas MEDIUMTEXT NOT NULL,
  como_soube VARCHAR(40) NULL,
  arquivo_nome VARCHAR(160) NULL,
  arquivo_mime VARCHAR(100) NULL,
  arquivo_bytes INT NULL,
  arquivo_local_id CHAR(36) NULL,
  drive_id VARCHAR(80) NULL,
  drive_link VARCHAR(300) NULL,
  drive_status VARCHAR(10) NOT NULL DEFAULT 'SEM',
  drive_erro VARCHAR(300) NULL,
  criado_em DATETIME(3) NOT NULL,
  KEY cur_insc_cand (candidato_id),
  KEY cur_insc_area (area_id, cargo_id),
  KEY cur_insc_drive (drive_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE cur_notas (
  id CHAR(36) NOT NULL PRIMARY KEY,
  candidato_id CHAR(36) NOT NULL,
  texto TEXT NOT NULL,
  usuario_id CHAR(36) NULL,
  criado_em DATETIME(3) NOT NULL,
  KEY cur_notas_cand (candidato_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Pastas criadas no Drive (chave: raiz, a:<area>, c:<cargo>).
CREATE TABLE cur_drive_pastas (
  chave VARCHAR(50) NOT NULL PRIMARY KEY,
  pasta_id VARCHAR(80) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Limite de envios do formulário público por IP (hash, sem guardar o IP).
CREATE TABLE cur_envios (
  ip_hash CHAR(64) NOT NULL,
  em DATETIME(3) NOT NULL,
  KEY cur_envios_ip (ip_hash, em)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
