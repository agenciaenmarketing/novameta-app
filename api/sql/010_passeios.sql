-- BU Passeios (Nova Meta Eventos). Espelha passeios/supabase/migrations até 20261212000001.
-- As regras (RLS e triggers do Supabase) ficam na API: api/passeios/regras.php.

CREATE TABLE pas_configuracoes (
  chave VARCHAR(60) NOT NULL PRIMARY KEY,
  valor LONGTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO pas_configuracoes (chave, valor) VALUES
  ('escola', '{"nome": "Colégio Nova Meta", "cor_primaria": "#fff200", "cor_secundaria": "#242021"}'),
  ('semaforo', '{"faixa_amarela": 15}'),
  ('taxas_pagamento', '{"boleto": {"fixo": 3.5, "pct": 0}, "pix": {"fixo": 0, "pct": 0}, "cartao_vista": {"fixo": 0, "pct": 3.2}, "cartao_parcelado": {"fixo": 0, "pct": 4.5}, "dinheiro": {"fixo": 0, "pct": 0}}');

CREATE TABLE pas_passeios (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tipo ENUM('passeio', 'festa', 'evento_pedagogico', 'formatura', 'curso') NOT NULL DEFAULT 'passeio',
  chamada TEXT NULL,
  nao_permitido TEXT NULL,
  avisos TEXT NULL,
  nome VARCHAR(200) NOT NULL,
  destino VARCHAR(200) NOT NULL,
  objetivo TEXT NULL,
  data DATE NOT NULL,
  hora_saida TIME NULL,
  hora_retorno TIME NULL,
  programacao TEXT NULL,
  valor_inclui TEXT NULL,
  politica_cancelamento TEXT NULL,
  local_embarque TEXT NULL,
  prazo_confirmacao DATE NULL,
  vencimento_pagamento DATE NULL,
  formas_pagamento LONGTEXT NOT NULL,
  parcelas_max INT NOT NULL DEFAULT 1,
  o_que_levar TEXT NULL,
  uniforme TEXT NULL,
  lanche_incluso TINYINT(1) NOT NULL DEFAULT 0,
  lanche_obs TEXT NULL,
  contato_responsavel TEXT NULL,
  meta_adesao DECIMAL(5,2) NOT NULL DEFAULT 80,
  minimo_alunos INT NOT NULL DEFAULT 0,
  valor_final DECIMAL(10,2) NULL,
  status ENUM('rascunho', 'precificacao', 'aberto', 'em_cobranca', 'confirmado', 'realizado', 'fechado', 'cancelado') NOT NULL DEFAULT 'rascunho',
  aprendizados TEXT NULL,
  fechado_em DATETIME(3) NULL,
  tags LONGTEXT NOT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY pas_passeios_data_idx (data)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pas_passeio_turmas (
  passeio_id CHAR(36) NOT NULL,
  turma_id CHAR(36) NOT NULL,
  PRIMARY KEY (passeio_id, turma_id),
  CONSTRAINT pas_pt_passeio_fk FOREIGN KEY (passeio_id) REFERENCES pas_passeios(id) ON DELETE CASCADE,
  CONSTRAINT pas_pt_turma_fk FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pas_planos (
  id CHAR(36) NOT NULL PRIMARY KEY,
  passeio_id CHAR(36) NOT NULL,
  nome VARCHAR(120) NOT NULL,
  descricao TEXT NULL,
  dias INT NOT NULL DEFAULT 1,
  valor DECIMAL(10,2) NULL,
  mix_pct DECIMAL(5,2) NOT NULL DEFAULT 0,
  ordem INT NOT NULL DEFAULT 0,
  KEY pas_planos_passeio_idx (passeio_id, ordem),
  CONSTRAINT pas_planos_passeio_fk FOREIGN KEY (passeio_id) REFERENCES pas_passeios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pas_participacoes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  passeio_id CHAR(36) NOT NULL,
  aluno_id CHAR(36) NOT NULL,
  turma_id CHAR(36) NULL,
  resposta ENUM('pendente', 'sim', 'nao') NOT NULL DEFAULT 'pendente',
  motivo_nao ENUM('valor', 'data', 'compromisso', 'saude', 'seguranca', 'transporte', 'alimentacao', 'interesse', 'outro') NULL,
  motivo_obs TEXT NULL,
  respondido_em DATETIME(3) NULL,
  autorizacao TINYINT(1) NOT NULL DEFAULT 0,
  observacoes TEXT NULL,
  presenca_ida TINYINT(1) NOT NULL DEFAULT 0,
  presenca_volta TINYINT(1) NOT NULL DEFAULT 0,
  checkin_em DATETIME(3) NULL,
  avulso TINYINT(1) NOT NULL DEFAULT 0,
  canal_resposta ENUM('comunicado', 'layers_atendimento', 'telefone', 'whatsapp', 'pessoalmente') NULL,
  respondido_por VARCHAR(200) NULL,
  registrado_por CHAR(36) NULL,
  origem_resposta VARCHAR(20) NULL,
  plano_id CHAR(36) NULL,
  UNIQUE KEY pas_participacoes_aluno_uk (passeio_id, aluno_id),
  KEY pas_participacoes_turma_idx (turma_id),
  CONSTRAINT pas_part_passeio_fk FOREIGN KEY (passeio_id) REFERENCES pas_passeios(id) ON DELETE CASCADE,
  CONSTRAINT pas_part_aluno_fk FOREIGN KEY (aluno_id) REFERENCES alunos(id) ON DELETE CASCADE,
  CONSTRAINT pas_part_turma_fk FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE SET NULL,
  CONSTRAINT pas_part_plano_fk FOREIGN KEY (plano_id) REFERENCES pas_planos(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pas_cobrancas (
  id CHAR(36) NOT NULL PRIMARY KEY,
  participacao_id CHAR(36) NOT NULL,
  passeio_id CHAR(36) NOT NULL,
  forma ENUM('boleto', 'pix', 'cartao_vista', 'cartao_parcelado', 'dinheiro') NULL,
  valor DECIMAL(10,2) NULL,
  parcelas INT NOT NULL DEFAULT 1,
  emitido_em DATE NULL,
  vencimento DATE NULL,
  status ENUM('nao_emitido', 'emitido', 'pago', 'isento', 'cancelado', 'reembolsado') NOT NULL DEFAULT 'nao_emitido',
  pago_em DATE NULL,
  valor_pago DECIMAL(10,2) NULL,
  taxa_real DECIMAL(10,2) NULL,
  observacoes TEXT NULL,
  canal_informacao VARCHAR(30) NULL,
  registrado_por CHAR(36) NULL,
  origem VARCHAR(20) NULL,
  UNIQUE KEY pas_cobrancas_part_uk (participacao_id),
  KEY pas_cobrancas_passeio_idx (passeio_id),
  CONSTRAINT pas_cob_part_fk FOREIGN KEY (participacao_id) REFERENCES pas_participacoes(id) ON DELETE CASCADE,
  CONSTRAINT pas_cob_passeio_fk FOREIGN KEY (passeio_id) REFERENCES pas_passeios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pas_custos_passeio (
  id CHAR(36) NOT NULL PRIMARY KEY,
  passeio_id CHAR(36) NOT NULL,
  categoria VARCHAR(120) NOT NULL,
  descricao TEXT NULL,
  tipo ENUM('fixo', 'por_aluno', 'por_aluno_dia', 'por_veiculo', 'por_acompanhante') NOT NULL,
  valor_previsto DECIMAL(10,2) NOT NULL DEFAULT 0,
  capacidade INT NULL,
  quantidade_realizada DECIMAL(10,2) NULL,
  valor_realizado DECIMAL(10,2) NULL,
  comprovante_url TEXT NULL,
  KEY pas_custos_passeio_idx (passeio_id),
  CONSTRAINT pas_custos_passeio_fk FOREIGN KEY (passeio_id) REFERENCES pas_passeios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pas_parametros_precificacao (
  passeio_id CHAR(36) NOT NULL PRIMARY KEY,
  adesao_estimada DECIMAL(5,2) NOT NULL DEFAULT 80,
  gratuidades INT NOT NULL DEFAULT 0,
  alunos_por_acompanhante INT NOT NULL DEFAULT 10,
  min_acompanhantes INT NOT NULL DEFAULT 2,
  mix_pagamento LONGTEXT NOT NULL,
  impostos_pct DECIMAL(5,2) NOT NULL DEFAULT 0,
  inadimplencia_pct DECIMAL(5,2) NOT NULL DEFAULT 0,
  margem_minima_pct DECIMAL(5,2) NOT NULL DEFAULT 5,
  margem_alvo_pct DECIMAL(5,2) NOT NULL DEFAULT 15,
  margem_premium_pct DECIMAL(5,2) NOT NULL DEFAULT 25,
  arredondamento DECIMAL(10,2) NOT NULL DEFAULT 1,
  impostos_modo ENUM('pct', 'valor') NOT NULL DEFAULT 'pct',
  impostos_valor DECIMAL(10,2) NOT NULL DEFAULT 0,
  preco_escolhido DECIMAL(10,2) NULL,
  justificativa TEXT NULL,
  CONSTRAINT pas_param_passeio_fk FOREIGN KEY (passeio_id) REFERENCES pas_passeios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pas_comunicados (
  id CHAR(36) NOT NULL PRIMARY KEY,
  passeio_id CHAR(36) NOT NULL,
  chave VARCHAR(60) NOT NULL,
  titulo VARCHAR(200) NOT NULL,
  publico ENUM('todos', 'pendentes', 'sim', 'sem_autorizacao', 'emitidos_nao_pagos', 'vencidos', 'pagos', 'presentes') NOT NULL DEFAULT 'todos',
  data_prevista DATE NULL,
  texto LONGTEXT NOT NULL,
  status ENUM('rascunho', 'aprovado', 'enviado', 'dispensado') NOT NULL DEFAULT 'rascunho',
  ordem INT NOT NULL DEFAULT 0,
  aprovado_por CHAR(36) NULL,
  aprovado_em DATETIME(3) NULL,
  enviado_por CHAR(36) NULL,
  enviado_em DATETIME(3) NULL,
  UNIQUE KEY pas_comunicados_chave_uk (passeio_id, chave),
  CONSTRAINT pas_com_passeio_fk FOREIGN KEY (passeio_id) REFERENCES pas_passeios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pas_historico (
  id CHAR(36) NOT NULL PRIMARY KEY,
  passeio_id CHAR(36) NOT NULL,
  participacao_id CHAR(36) NULL,
  tipo ENUM('resposta', 'pagamento') NOT NULL,
  de VARCHAR(30) NULL,
  para VARCHAR(30) NULL,
  canal VARCHAR(30) NULL,
  origem VARCHAR(20) NULL,
  detalhe TEXT NULL,
  usuario_id CHAR(36) NULL,
  em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY pas_historico_part_idx (participacao_id, em),
  CONSTRAINT pas_hist_passeio_fk FOREIGN KEY (passeio_id) REFERENCES pas_passeios(id) ON DELETE CASCADE,
  CONSTRAINT pas_hist_part_fk FOREIGN KEY (participacao_id) REFERENCES pas_participacoes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
