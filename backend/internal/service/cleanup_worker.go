package service

import (
	"context"
	"log"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// ExpireZombieTickets cancela senhas de dias anteriores que ficaram presas em 'emitida' ou 'chamada'.
func ExpireZombieTickets(ctx context.Context, pool *pgxpool.Pool) (int64, error) {
	ct, err := pool.Exec(ctx,
		`UPDATE atendimentos
		 SET status = 'cancelada', data_fim = NOW(), observacao = COALESCE(NULLIF(observacao, '') || ' | ', '') || 'Expirada automaticamente'
		 WHERE status IN ('emitida', 'chamada') AND data_chegada::date < CURRENT_DATE`,
	)
	if err != nil {
		return 0, err
	}
	return ct.RowsAffected(), nil
}

// StartCleanupWorker executa a limpeza periódica de senhas zumbis em background.
func StartCleanupWorker(ctx context.Context, pool *pgxpool.Pool, interval time.Duration) {
	run := func() {
		qCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
		defer cancel()
		if n, err := ExpireZombieTickets(qCtx, pool); err != nil {
			log.Printf("[cleanup] erro ao expirar senhas zumbis: %v", err)
		} else if n > 0 {
			log.Printf("[cleanup] %d senha(s) zumbi(s) expirada(s)", n)
		}
	}

	run()
	ticker := time.NewTicker(interval)
	go func() {
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				run()
			}
		}
	}()
}
