-- Manutenção (zeladoria): quadro de tarefas (kanban) e registros do dia.
CREATE TABLE man_tarefas (
  id CHAR(36) NOT NULL PRIMARY KEY,
  titulo VARCHAR(200) NOT NULL,
  local VARCHAR(120) NULL,
  orientacoes TEXT NULL,
  status ENUM('a_fazer', 'em_andamento', 'falta_material', 'stand_by', 'feito', 'aprovado') NOT NULL DEFAULT 'a_fazer',
  prioridade TINYINT(1) NOT NULL DEFAULT 0,
  responsavel_id CHAR(36) NULL,
  prazo DATE NULL,
  material TEXT NULL,
  criado_por CHAR(36) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  atualizado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  feito_em DATETIME(3) NULL,
  aprovado_em DATETIME(3) NULL,
  aprovado_por CHAR(36) NULL,
  KEY man_tarefas_status_idx (status),
  KEY man_tarefas_resp_idx (responsavel_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Linha do tempo da tarefa: serviço feito, observação, mudança de etapa.
CREATE TABLE man_registros (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tarefa_id CHAR(36) NOT NULL,
  usuario_id CHAR(36) NULL,
  tipo ENUM('servico', 'obs', 'etapa') NOT NULL,
  texto TEXT NOT NULL,
  em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY man_registros_tarefa_idx (tarefa_id),
  KEY man_registros_em_idx (em),
  CONSTRAINT man_registros_tarefa_fk FOREIGN KEY (tarefa_id) REFERENCES man_tarefas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Quem é Direção do Eventos e do Uniforme (a conta dona) vira Direção das novas BUs e administrador do Portal.
INSERT IGNORE INTO usuario_papeis (usuario_id, bu, papel)
  SELECT a.usuario_id, 'manutencao', 'direcao' FROM usuario_papeis a JOIN usuario_papeis b ON b.usuario_id = a.usuario_id AND b.bu = 'uniforme' AND b.papel = 'direcao'
  WHERE a.bu = 'passeios' AND a.papel = 'direcao';
INSERT IGNORE INTO usuario_papeis (usuario_id, bu, papel)
  SELECT a.usuario_id, 'portal', 'admin' FROM usuario_papeis a JOIN usuario_papeis b ON b.usuario_id = a.usuario_id AND b.bu = 'uniforme' AND b.papel = 'direcao'
  WHERE a.bu = 'passeios' AND a.papel = 'direcao';
