-- Fase 7: SLA por Serviço e Índices para Relatórios Analíticos e Histórico 360°

ALTER TABLE servicos
    ADD COLUMN IF NOT EXISTS sla_espera_min INTEGER NOT NULL DEFAULT 15,
    ADD COLUMN IF NOT EXISTS sla_atendimento_min INTEGER NOT NULL DEFAULT 20;

CREATE INDEX IF NOT EXISTS idx_atendimentos_relatorios
    ON atendimentos (data_chegada, unidade_id, servico_id, atendente_id, status);

CREATE INDEX IF NOT EXISTS idx_atendimentos_cliente
    ON atendimentos (cliente_id, data_chegada DESC)
    WHERE cliente_id IS NOT NULL;
