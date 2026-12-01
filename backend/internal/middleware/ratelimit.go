package middleware

import (
	"net"
	"net/http"
	"sync"
	"time"
)

type bucket struct {
	tokens    int
	resetTime time.Time
}

// RateLimit aplica limite simples por IP em rotas públicas sensíveis.
func RateLimit(maxRequests int, window time.Duration) func(http.Handler) http.Handler {
	var mu sync.Mutex
	clients := make(map[string]*bucket)

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ip, _, err := net.SplitHostPort(r.RemoteAddr)
			if err != nil {
				ip = r.RemoteAddr
			}

			now := time.Now()
			mu.Lock()
			b, ok := clients[ip]
			if !ok || now.After(b.resetTime) {
				b = &bucket{tokens: maxRequests, resetTime: now.Add(window)}
				clients[ip] = b
			}
			if b.tokens <= 0 {
				mu.Unlock()
				http.Error(w, `{"error":"muitas requisições, tente novamente em instantes"}`, http.StatusTooManyRequests)
				return
			}
			b.tokens--
			mu.Unlock()

			next.ServeHTTP(w, r)
		})
	}
}
