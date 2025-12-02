-- migracao_be.sql 

-- 1. CRIAÇÃO DA TABELA CRAS_INSTRUMENTAIS (AGORA NO INÍCIO)
CREATE TABLE IF NOT EXISTS cras_instrumentais (
    id SERIAL PRIMARY KEY,
    unit_id INTEGER NOT NULL REFERENCES unidades(id),
    servidor_id INTEGER NOT NULL REFERENCES users(id),
    caso_id INTEGER REFERENCES casos(id) ON DELETE SET NULL,
    tipo_instrumental VARCHAR(100) NOT NULL,
    assunto TEXT,
    conteudo TEXT,
    data_instrumental DATE NOT NULL DEFAULT CURRENT_DATE,
    
    parecer_status VARCHAR(50) NOT NULL DEFAULT 'EM_ANDAMENTO', 
    
    -- Colunas do BE (sem FK ainda)
    valor_concessao NUMERIC(10, 2) DEFAULT 0.00,
    dados_concessao_jsonb JSONB, 
    
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 2. CRIAÇÃO DA TABELA MEMORANDOS (Necessária para a Foreign Key)
CREATE TABLE IF NOT EXISTS memorandos (
    id SERIAL PRIMARY key,
    numero_memorando VARCHAR(100) NOT NULL UNIQUE,
    data_emissao DATE NOT NULL,
    servidor_emissor_id INTEGER NOT NULL REFERENCES users(id),
    unit_id INTEGER NOT NULL REFERENCES unidades(id),
    status VARCHAR(50) NOT NULL DEFAULT 'EMITIDO',
    data_recebimento_setor DATE,
    data_pagamento DATE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 3. ADICIONA A FK memo_id em cras_instrumentais (DEPOIS que memorandos foi criada)
ALTER TABLE cras_instrumentais ADD COLUMN IF NOT EXISTS memo_id INTEGER REFERENCES memorandos(id) ON DELETE SET NULL;

-- 4. CRIAÇÃO DA TABELA BENEFICIOS EVENTUAIS (Para o registro formal da concessão)
CREATE TABLE IF NOT EXISTS beneficios_eventuais (
    id SERIAL PRIMARY KEY,
    parecer_id INTEGER NOT NULL UNIQUE REFERENCES cras_instrumentais(id),
    data_solicitacao DATE NOT NULL,
    tipo_auxilio VARCHAR(100) NOT NULL,
    requerente_nome VARCHAR(255),
    familia_cadastrada BOOLEAN DEFAULT FALSE,
    valor_concessao NUMERIC(10, 2) NOT NULL,
    dados_bancarios JSONB,
    mes_referencia VARCHAR(7),
    status_pagamento VARCHAR(50) NOT NULL DEFAULT 'PENDENTE_PAGAMENTO', 
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);