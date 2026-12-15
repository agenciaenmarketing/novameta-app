-- Limpeza (higienização dos banheiros), fase 1: ambientes com QR, equipe com PIN, registro com checklist e foto, validação.
CREATE TABLE lim_config (
  chave VARCHAR(40) NOT NULL PRIMARY KEY,
  valor VARCHAR(200) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO lim_config (chave, valor) VALUES
  ('horario_limite', '10:00'), ('tolerancia_min', '15'), ('fechamento', '18:00'),
  ('dias_operacao', '1,2,3,4,5'), ('obrigatorios', '1,2,3,4'), ('fotos_min', '1'), ('fotos_max', '3'),
  ('pin_tentativas', '5'), ('pin_bloqueio_min', '15'), ('sessao_horas', '12');

CREATE TABLE lim_ambientes (
  id VARCHAR(10) NOT NULL PRIMARY KEY,
  nome VARCHAR(80) NOT NULL,
  local VARCHAR(120) NULL,
  horario_limite CHAR(5) NULL,
  obrigatorios VARCHAR(40) NULL,
  qr_chave VARCHAR(24) NULL,
  ordem INT NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO lim_ambientes (id, nome, local, ordem) VALUES
  ('BAN01', 'Banheiro 01', 'A definir', 1), ('BAN02', 'Banheiro 02', 'A definir', 2), ('BAN03', 'Banheiro 03', 'A definir', 3),
  ('BAN04', 'Banheiro 04', 'A definir', 4), ('BAN05', 'Banheiro 05', 'A definir', 5), ('BAN06', 'Banheiro 06', 'A definir', 6);

-- Equipe que usa o celular da escola: escolhe o nome e digita o PIN (hash com sal, bloqueio por tentativas).
CREATE TABLE lim_colaboradores (
  id CHAR(36) NOT NULL PRIMARY KEY,
  nome VARCHAR(80) NOT NULL,
  pin_hash VARCHAR(255) NULL,
  tentativas INT NOT NULL DEFAULT 0,
  bloqueado_ate DATETIME(3) NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE lim_execucoes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  data_ref DATE NOT NULL,
  ambiente_id VARCHAR(10) NOT NULL,
  colaborador_id CHAR(36) NULL,
  usuario_id CHAR(36) NOT NULL,
  procedimentos VARCHAR(40) NOT NULL,
  cumpriu TINYINT(1) NOT NULL,
  obs VARCHAR(500) NULL,
  status ENUM('NO_PRAZO','ATRASADA','EXTRA','RETROATIVA') NOT NULL,
  origem ENUM('QR','MANUAL') NOT NULL DEFAULT 'QR',
  validacao ENUM('PENDENTE','VALIDADA','REPROVADA') NOT NULL DEFAULT 'PENDENTE',
  validado_por CHAR(36) NULL,
  validado_em DATETIME(3) NULL,
  motivo VARCHAR(300) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY lim_exec_dia_idx (data_ref, ambiente_id),
  KEY lim_exec_val_idx (validacao),
  CONSTRAINT lim_exec_amb_fk FOREIGN KEY (ambiente_id) REFERENCES lim_ambientes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE lim_dispensas (
  data_ref DATE NOT NULL,
  ambiente_id VARCHAR(10) NOT NULL,
  motivo VARCHAR(200) NOT NULL,
  por CHAR(36) NOT NULL,
  em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (data_ref, ambiente_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE lim_ocorrencias (
  id CHAR(36) NOT NULL PRIMARY KEY,
  ambiente_id VARCHAR(10) NOT NULL,
  colaborador_id CHAR(36) NULL,
  usuario_id CHAR(36) NOT NULL,
  tipo ENUM('VAZAMENTO','DANO','FALTA_PRODUTO','ENTUPIMENTO','OUTRO') NOT NULL,
  gravidade ENUM('BAIXA','MEDIA','ALTA') NOT NULL DEFAULT 'MEDIA',
  descricao VARCHAR(500) NOT NULL,
  status ENUM('ABERTA','RESOLVIDA') NOT NULL DEFAULT 'ABERTA',
  resolvido_por CHAR(36) NULL,
  resolvido_em DATETIME(3) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY lim_oco_status_idx (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
