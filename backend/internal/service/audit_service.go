package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type AuditService struct {
	pool *pgxpool.Pool
}

func NewAuditService(pool *pgxpool.Pool) *AuditService {
	return &AuditService{pool: pool}
}

func ComputeAuditHash(userID int, action, modelName, objectID, payloadJSON string, ts time.Time) string {
	raw := fmt.Sprintf("%d|%s|%s|%s|%s|%s", userID, action, modelName, objectID, payloadJSON, ts.UTC().Format(time.RFC3339Nano))
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func (s *AuditService) Log(ctx context.Context, userID *int, username, action, modelName, objectID string, payload any) error {
	if s.pool == nil {
		return nil
	}
	b, err := json.Marshal(payload)
	if err != nil {
		b = []byte("{}")
	}
	uid := 0
	if userID != nil {
		uid = *userID
	}
	now := time.Now().UTC()
	hash := ComputeAuditHash(uid, action, modelName, objectID, string(b), now)

	_, err = s.pool.Exec(ctx,
		`INSERT INTO audit_logs (user_id, username, action, model_name, object_id, payload, hash_integridade, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
		userID, username, action, model_nameOrEmpty(modelName), objectID, string(b), hash, now,
	)
	return err
}

func model_nameOrEmpty(s string) string {
	return s
}
