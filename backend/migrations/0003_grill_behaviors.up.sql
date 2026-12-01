-- Fase 6: Restrição de Serviços por Atendente, Trava de Local (Sessão) e Modo de Chamada no Painel

CREATE TABLE IF NOT EXISTS user_servicos (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    servico_id INTEGER NOT NULL REFERENCES servicos(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, servico_id)
);

CREATE TABLE IF NOT EXISTS sessoes_atendimento (
    id BIGSERIAL PRIMARY KEY,
    unidade_id INTEGER NOT NULL REFERENCES unidades(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tipo_local_id INTEGER NOT NULL REFERENCES tipos_local(id) ON DELETE RESTRICT,
    numero_local VARCHAR(20) NOT NULL,
    ativa BOOLEAN NOT NULL DEFAULT TRUE,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ
);

-- Impede dois atendentes ativos no mesmo local da mesma unidade simultaneamente
CREATE UNIQUE INDEX IF NOT EXISTS idx_sessao_local_ativa
    ON sessoes_atendimento (unidade_id, tipo_local_id, numero_local)
    WHERE ativa = TRUE;

-- Garante apenas 1 sessão ativa por usuário
CREATE UNIQUE INDEX IF NOT EXISTS idx_sessao_usuario_ativa
    ON sessoes_atendimento (user_id)
    WHERE ativa = TRUE;

UPDATE configuracoes_sistema
SET valor = valor || '{"modo_chamada":"senha_nome"}'::jsonb
WHERE chave = 'painel' AND NOT (valor ? 'modo_chamada');
