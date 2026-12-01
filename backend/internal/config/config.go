package config

import (
	"errors"
	"os"
	"strings"
)

const DefaultDevJWTSecret = "dev-super-secret-jwt-key-change-in-prod"

type Config struct {
	AppEnv      string
	Port        string
	DatabaseURL string
	RedisURL    string
	JWTSecret   string
	CORSOrigins []string
	AutoSeed    bool
}

func Load() Config {
	originsRaw := getEnv("CORS_ORIGINS", "http://localhost:8092,http://localhost:3000,http://localhost:5173")
	var origins []string
	for _, o := range strings.Split(originsRaw, ",") {
		if trimmed := strings.TrimSpace(o); trimmed != "" {
			origins = append(origins, trimmed)
		}
	}

	return Config{
		AppEnv:      getEnv("APP_ENV", "development"),
		Port:        getEnv("PORT", "8080"),
		DatabaseURL: getEnv("DATABASE_URL", "postgres://filafacil:filafacil_secret@localhost:5432/filafacil?sslmode=disable"),
		RedisURL:    getEnv("REDIS_URL", "redis://localhost:6379/0"),
		JWTSecret:   getEnv("JWT_SECRET", DefaultDevJWTSecret),
		CORSOrigins: origins,
		AutoSeed:    strings.EqualFold(getEnv("AUTO_SEED", "true"), "true"),
	}
}

func (c Config) Validate() error {
	if strings.EqualFold(c.AppEnv, "production") && (c.JWTSecret == "" || c.JWTSecret == DefaultDevJWTSecret) {
		return errors.New("JWT_SECRET forte é obrigatório quando APP_ENV=production")
	}
	return nil
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
