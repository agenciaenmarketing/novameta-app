-- Estoque da cozinha: itens, lotes (validade e custo) e movimentos (nunca editados; correção = novo movimento).
CREATE TABLE coz_itens (
  id CHAR(36) NOT NULL PRIMARY KEY,
  nome VARCHAR(160) NOT NULL,
  categoria VARCHAR(80) NULL,
  unidade VARCHAR(20) NOT NULL DEFAULT 'un',
  minimo DECIMAL(12,3) NOT NULL DEFAULT 0,
  ideal DECIMAL(12,3) NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY coz_itens_nome_uk (nome)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE coz_lotes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  item_id CHAR(36) NOT NULL,
  validade DATE NULL,
  custo_unit DECIMAL(12,4) NULL,
  qtd_inicial DECIMAL(12,3) NOT NULL,
  saldo DECIMAL(12,3) NOT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY coz_lotes_item_idx (item_id, saldo),
  CONSTRAINT coz_lotes_item_fk FOREIGN KEY (item_id) REFERENCES coz_itens(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- qtd com sinal: entrada +, saída/perda −, contagem ± (diferença).
CREATE TABLE coz_movimentos (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  item_id CHAR(36) NOT NULL,
  tipo ENUM('entrada', 'saida', 'perda', 'contagem', 'estorno') NOT NULL,
  qtd DECIMAL(12,3) NOT NULL,
  custo_total DECIMAL(12,2) NULL,
  validade DATE NULL,
  fornecedor VARCHAR(120) NULL,
  obs VARCHAR(300) NULL,
  lotes JSON NULL,
  usuario_id CHAR(36) NULL,
  em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  estornado_por BIGINT NULL,
  KEY coz_mov_item_idx (item_id, em),
  KEY coz_mov_em_idx (em),
  CONSTRAINT coz_mov_item_fk FOREIGN KEY (item_id) REFERENCES coz_itens(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO usuario_papeis (usuario_id, bu, papel)
  SELECT a.usuario_id, 'cozinha', 'direcao' FROM usuario_papeis a JOIN usuario_papeis b ON b.usuario_id = a.usuario_id AND b.bu = 'uniforme' AND b.papel = 'direcao'
  WHERE a.bu = 'passeios' AND a.papel = 'direcao';
