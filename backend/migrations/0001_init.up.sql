-- FilaFácil Go - Schema Limpo PostgreSQL 16
-- Fase 1: Auth/RBAC, Estrutura, Serviços/Prioridades, Fila Atômica, Auditoria

CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(80) NOT NULL UNIQUE,
    descricao TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS module_permissions (
    id SERIAL PRIMARY KEY,
    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    modulo VARCHAR(50) NOT NULL,
    pode_visualizar BOOLEAN NOT NULL DEFAULT FALSE,
    pode_criar BOOLEAN NOT NULL DEFAULT FALSE,
    pode_editar BOOLEAN NOT NULL DEFAULT FALSE,
    pode_excluir BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE(role_id, modulo)
);

CREATE TABLE IF NOT EXISTS unidades (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(120) NOT NULL,
    codigo VARCHAR(20) NOT NULL UNIQUE,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS departamentos (
    id SERIAL PRIMARY KEY,
    unidade_id INTEGER NOT NULL REFERENCES unidades(id) ON DELETE RESTRICT,
    nome VARCHAR(120) NOT NULL,
    ativo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS setores (
    id SERIAL PRIMARY KEY,
    unidade_id INTEGER NOT NULL REFERENCES unidades(id) ON DELETE RESTRICT,
    nome VARCHAR(120) NOT NULL,
    ativo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS tipos_local (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(60) NOT NULL UNIQUE -- Ex: Guichê, Mesa, Consultório, Sala
);

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(100) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    nome_completo VARCHAR(150) NOT NULL DEFAULT '',
    nome_atendimento VARCHAR(80) NOT NULL DEFAULT '',
    email VARCHAR(150) NOT NULL DEFAULT '',
    role_id INTEGER REFERENCES roles(id) ON DELETE SET NULL,
    unidade_id INTEGER REFERENCES unidades(id) ON DELETE SET NULL,
    is_superuser BOOLEAN NOT NULL DEFAULT FALSE,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    ultimo_tipo_local_id INTEGER REFERENCES tipos_local(id) ON DELETE SET NULL,
    ultimo_numero_local VARCHAR(20) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS servicos (
    id SERIAL PRIMARY KEY,
    setor_id INTEGER REFERENCES setores(id) ON DELETE SET NULL,
    nome VARCHAR(120) NOT NULL,
    sigla VARCHAR(10) NOT NULL,
    descricao TEXT NOT NULL DEFAULT '',
    ativo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS prioridades (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(80) NOT NULL UNIQUE,
    peso INTEGER NOT NULL DEFAULT 0, -- 0 = Normal, > 0 = Prioritário
    fator_envelhecimento INTEGER NOT NULL DEFAULT 0, -- minutos por ponto extra
    cor_hex VARCHAR(16) NOT NULL DEFAULT '#2563EB',
    ativo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS clientes (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(150) NOT NULL,
    tipo_documento VARCHAR(20) NOT NULL DEFAULT 'CPF',
    documento VARCHAR(40) NOT NULL,
    telefone VARCHAR(30) NOT NULL DEFAULT '',
    email VARCHAR(150) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(tipo_documento, documento)
);

CREATE TABLE IF NOT EXISTS sequenciais_diarios (
    id SERIAL PRIMARY KEY,
    unidade_id INTEGER NOT NULL REFERENCES unidades(id) ON DELETE CASCADE,
    servico_id INTEGER NOT NULL REFERENCES servicos(id) ON DELETE CASCADE,
    data_referencia DATE NOT NULL,
    ultimo_numero INTEGER NOT NULL DEFAULT 0,
    UNIQUE(unidade_id, servico_id, data_referencia)
);

CREATE TABLE IF NOT EXISTS atendimentos (
    id BIGSERIAL PRIMARY KEY,
    unidade_id INTEGER NOT NULL REFERENCES unidades(id) ON DELETE RESTRICT,
    servico_id INTEGER NOT NULL REFERENCES servicos(id) ON DELETE RESTRICT,
    prioridade_id INTEGER NOT NULL REFERENCES prioridades(id) ON DELETE RESTRICT,
    cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
    atendente_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    tipo_local_id INTEGER REFERENCES tipos_local(id) ON DELETE SET NULL,
    numero_local VARCHAR(20) NOT NULL DEFAULT '',
    sigla VARCHAR(10) NOT NULL,
    numero INTEGER NOT NULL,
    senha VARCHAR(30) NOT NULL,
    codigo_verificador VARCHAR(16) NOT NULL DEFAULT '',
    status VARCHAR(30) NOT NULL DEFAULT 'emitida', -- emitida, chamada, em_atendimento, encerrada, nao_compareceu, cancelada
    data_chegada TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    data_chamada TIMESTAMPTZ,
    data_inicio TIMESTAMPTZ,
    data_fim TIMESTAMPTZ,
    observacao TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_atendimentos_fila
    ON atendimentos (unidade_id, status, data_chegada);

CREATE TABLE IF NOT EXISTS historico_atendimentos (
    id BIGSERIAL PRIMARY KEY,
    atendimento_id BIGINT NOT NULL REFERENCES atendimentos(id) ON DELETE CASCADE,
    usuario_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    acao VARCHAR(40) NOT NULL,
    detalhes JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    username VARCHAR(100) NOT NULL DEFAULT '',
    action VARCHAR(30) NOT NULL,
    model_name VARCHAR(80) NOT NULL,
    object_id VARCHAR(80) NOT NULL DEFAULT '',
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    hash_integridade VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
