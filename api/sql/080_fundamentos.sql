-- Fundamentos (pacote dez/2026): prioridades editáveis pela Direção, configurações gerais e origem na auditoria.
CREATE TABLE prioridades (
  nivel TINYINT NOT NULL PRIMARY KEY,
  nome VARCHAR(30) NOT NULL,
  cor CHAR(7) NOT NULL,
  sla_horas INT NOT NULL,
  ordem INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO prioridades (nivel, nome, cor, sla_horas, ordem) VALUES
  (3, 'Urgente', '#E53935', 4, 1), (2, 'Alta', '#FAA300', 24, 2), (1, 'Média', '#F4D020', 168, 3), (0, 'Baixa', '#999999', 720, 4);

-- Chave/valor da Direção: destinatários de alertas e outras regras gerais.
CREATE TABLE config_geral (
  chave VARCHAR(60) NOT NULL PRIMARY KEY,
  valor TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE auditoria ADD COLUMN origem VARCHAR(20) NOT NULL DEFAULT 'tela' AFTER motivo, ADD KEY auditoria_em_idx (em), ADD KEY auditoria_usuario_idx (usuario_id, em);
