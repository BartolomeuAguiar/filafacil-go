package middleware

import (
	"context"
	"net/http"
	"strings"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/service"
)

type ctxKey string

const UserCtxKey ctxKey = "auth_user"

func AuthRequired(auth *service.AuthService) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			header := r.Header.Get("Authorization")
			if !strings.HasPrefix(header, "Bearer ") {
				http.Error(w, `{"error":"token ausente"}`, http.StatusUnauthorized)
				return
			}
			tokenStr := strings.TrimPrefix(header, "Bearer ")
			claims, err := auth.ParseToken(tokenStr)
			if err != nil {
				http.Error(w, `{"error":"token inválido"}`, http.StatusUnauthorized)
				return
			}
			user, err := auth.GetUserByID(r.Context(), claims.UserID)
			if err != nil {
				http.Error(w, `{"error":"usuário não encontrado"}`, http.StatusUnauthorized)
				return
			}
			ctx := context.WithValue(r.Context(), UserCtxKey, user)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func RequirePermission(modulo, acao string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			u, ok := r.Context().Value(UserCtxKey).(*domain.User)
			if !ok || u == nil {
				http.Error(w, `{"error":"não autenticado"}`, http.StatusUnauthorized)
				return
			}
			if u.IsSuperuser {
				next.ServeHTTP(w, r)
				return
			}
			for _, p := range u.Permissions {
				if p.Modulo == modulo {
					allowed := false
					switch acao {
					case "visualizar":
						allowed = p.PodeVisualizar
					case "criar":
						allowed = p.PodeCriar
					case "editar":
						allowed = p.PodeEditar
					case "excluir":
						allowed = p.PodeExcluir
					}
					if allowed {
						next.ServeHTTP(w, r)
						return
					}
				}
			}
			http.Error(w, `{"error":"permissão negada"}`, http.StatusForbidden)
		})
	}
}

func CurrentUser(r *http.Request) *domain.User {
	u, _ := r.Context().Value(UserCtxKey).(*domain.User)
	return u
}
