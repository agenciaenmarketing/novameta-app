-- Pacote dez/2026, seção 1: checklist editável com flag de obrigatório, motor de estoque (est_*), tipos de problema
-- editáveis e integração Limpeza → Manutenção.

-- 1.1 Itens do checklist (ids 1–8 iguais aos de antes: os registros antigos continuam valendo).
CREATE TABLE lim_procedimentos (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(80) NOT NULL,
  obrigatorio TINYINT(1) NOT NULL DEFAULT 0,
  produto_id INT NULL,
  qtd DECIMAL(10,2) NOT NULL DEFAULT 0,
  ordem INT NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO lim_procedimentos (id, nome, obrigatorio, ordem) VALUES
  (1, 'Coleta de lixo', 1, 1), (2, 'Limpeza do vaso sanitário', 1, 2), (3, 'Limpeza da pia', 1, 3), (4, 'Limpeza do piso', 1, 4),
  (5, 'Refil de papel higiênico', 0, 5), (6, 'Refil de copo', 0, 6), (7, 'Refil de sabonete', 0, 7), (8, 'Refil de papel para secar as mãos', 0, 8);

-- Quem tinha mudado os obrigatórios padrão nas configurações continua com a mesma escolha.
UPDATE lim_procedimentos p JOIN lim_config c ON c.chave = 'obrigatorios'
  SET p.obrigatorio = IF(FIND_IN_SET(p.id, REPLACE(c.valor, ' ', '')) > 0, 1, 0);

-- 1.2 / 6.1 Motor de estoque comum (bu = módulo dono do produto). A Cozinha mantém lotes e validades no seu próprio modelo.
CREATE TABLE est_produtos (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  bu VARCHAR(20) NOT NULL,
  nome VARCHAR(80) NOT NULL,
  categoria VARCHAR(40) NULL,
  unidade VARCHAR(20) NOT NULL DEFAULT 'unidade',
  estoque DECIMAL(10,2) NOT NULL DEFAULT 0,
  minimo DECIMAL(10,2) NOT NULL DEFAULT 0,
  ideal DECIMAL(10,2) NOT NULL DEFAULT 0,
  local VARCHAR(80) NULL,
  fornecedor VARCHAR(80) NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  pedido_em DATETIME(3) NULL,
  pedido_qtd DECIMAL(10,2) NULL,
  pedido_por CHAR(36) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY est_prod_bu_idx (bu, ativo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE est_movimentos (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  produto_id INT NOT NULL,
  tipo ENUM('ENTRADA','SAIDA','BAIXA_AUTO','AJUSTE','PERDA') NOT NULL,
  qtd DECIMAL(10,2) NOT NULL,
  saldo DECIMAL(10,2) NOT NULL,
  motivo VARCHAR(200) NOT NULL,
  ambiente_id VARCHAR(10) NULL,
  ref VARCHAR(40) NULL,
  usuario_id CHAR(36) NULL,
  colaborador_id CHAR(36) NULL,
  em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY est_mov_prod_idx (produto_id, em),
  KEY est_mov_em_idx (em),
  CONSTRAINT est_mov_prod_fk FOREIGN KEY (produto_id) REFERENCES est_produtos(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO est_produtos (bu, nome, categoria, unidade, minimo, ideal) VALUES
  ('limpeza', 'Papel higiênico', 'Papelaria', 'rolo', 24, 96),
  ('limpeza', 'Papel toalha', 'Papelaria', 'pacote', 10, 40),
  ('limpeza', 'Pano de chão', 'Panos', 'unidade', 5, 15),
  ('limpeza', 'Pano de prato', 'Panos', 'unidade', 5, 15),
  ('limpeza', 'Desinfetante', 'Produtos de limpeza', 'litro', 5, 20),
  ('limpeza', 'Água sanitária', 'Produtos de limpeza', 'litro', 5, 20),
  ('limpeza', 'Detergente', 'Produtos de limpeza', 'frasco', 5, 20),
  ('limpeza', 'Multiuso', 'Produtos de limpeza', 'frasco', 3, 12),
  ('limpeza', 'Sabonete líquido', 'Higiene', 'litro', 5, 20),
  ('limpeza', 'Álcool líquido', 'Higiene', 'litro', 3, 10),
  ('limpeza', 'Álcool em gel', 'Higiene', 'litro', 3, 10),
  ('limpeza', 'Saco de lixo', 'Descartáveis', 'pacote', 5, 20);

-- Vínculos iniciais item ↔ produto ↔ quantidade (a gestão muda na tela).
UPDATE lim_procedimentos SET produto_id = (SELECT id FROM est_produtos WHERE bu = 'limpeza' AND nome = 'Papel higiênico'), qtd = 1 WHERE id = 5;
UPDATE lim_procedimentos SET produto_id = (SELECT id FROM est_produtos WHERE bu = 'limpeza' AND nome = 'Papel toalha'), qtd = 1 WHERE id = 8;

-- 1.3 Tipos de problema editáveis; os do grupo Manutenção geram tarefa no quadro.
CREATE TABLE lim_tipos_problema (
  id VARCHAR(20) NOT NULL PRIMARY KEY,
  nome VARCHAR(60) NOT NULL,
  gera_tarefa_manutencao TINYINT(1) NOT NULL DEFAULT 0,
  ordem INT NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO lim_tipos_problema (id, nome, gera_tarefa_manutencao, ordem) VALUES
  ('VAZAMENTO', 'Vazamento', 1, 1), ('DANO', 'Algo quebrado', 1, 2), ('ENTUPIMENTO', 'Entupimento', 1, 3),
  ('ELETRICA', 'Elétrica', 1, 4), ('HIDRAULICA', 'Hidráulica', 1, 5), ('PORTA', 'Porta / fechadura', 1, 6),
  ('FALTA_PRODUTO', 'Falta produto', 0, 7), ('OUTRO', 'Outro', 0, 8);

ALTER TABLE lim_ocorrencias
  MODIFY tipo VARCHAR(20) NOT NULL,
  ADD COLUMN prioridade TINYINT NOT NULL DEFAULT 1 AFTER gravidade,
  ADD COLUMN man_tarefa_id CHAR(36) NULL AFTER status,
  ADD KEY lim_oco_tarefa_idx (man_tarefa_id);
UPDATE lim_ocorrencias SET prioridade = CASE gravidade WHEN 'BAIXA' THEN 0 WHEN 'ALTA' THEN 2 ELSE 1 END;

-- Tarefa da Manutenção guarda de onde veio (selo "Origem: Limpeza" com link).
ALTER TABLE man_tarefas
  ADD COLUMN origem VARCHAR(20) NULL AFTER aprovado_por,
  ADD COLUMN origem_id VARCHAR(40) NULL AFTER origem;
