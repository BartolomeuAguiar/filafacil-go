-- Fase 3 e Fase 4: Agendamentos/CSAT e Configurações do Sistema

CREATE TABLE IF NOT EXISTS agendamentos (
    id BIGSERIAL PRIMARY KEY,
    unidade_id INTEGER NOT NULL REFERENCES unidades(id) ON DELETE RESTRICT,
    servico_id INTEGER NOT NULL REFERENCES servicos(id) ON DELETE RESTRICT,
    nome_cidadao VARCHAR(150) NOT NULL,
    documento VARCHAR(40) NOT NULL,
    telefone VARCHAR(30) NOT NULL DEFAULT '',
    data_agendamento DATE NOT NULL,
    horario VARCHAR(10) NOT NULL,
    codigo_confirmacao VARCHAR(16) NOT NULL UNIQUE,
    status VARCHAR(30) NOT NULL DEFAULT 'agendado', -- agendado, checkin_realizado, cancelado
    atendimento_id BIGINT REFERENCES atendimentos(id) ON DELETE SET NULL,
    csat_nota INTEGER,
    csat_comentario TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS configuracoes_sistema (
    chave VARCHAR(80) PRIMARY KEY,
    valor JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO configuracoes_sistema (chave, valor) VALUES
    ('painel', '{"titulo":"Painel de Chamadas","tts_ativo":true,"som_alerta":"alerta1","template_vocalizacao":"Senha {senha}, {local}"}'::jsonb),
    ('impressao', '{"cabecalho":"FilaFácil Atendimento","rodape":"Aguarde ser chamado no painel","largura_colunas":42}'::jsonb),
    ('active_directory', '{"habilitado":false,"servidor":"","porta":389,"dominio":"","base_dn":""}'::jsonb)
ON CONFLICT (chave) DO NOTHING;
