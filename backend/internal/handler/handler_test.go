package handler

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/middleware"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/service"
)

func TestSanitizeCSVCell(t *testing.T) {
	cases := []struct {
		in, want string
	}{
		{"=CMD()", "'=CMD()"},
		{"+1+1", "'+1+1"},
		{"-2+3", "'-2+3"},
		{"@SUM(A1)", "'@SUM(A1)"},
		{"AG001", "AG001"},
		{"", ""},
	}
	for _, tc := range cases {
		if got := SanitizeCSVCell(tc.in); got != tc.want {
			t.Fatalf("SanitizeCSVCell(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestRBACMiddleware(t *testing.T) {
	okHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	})

	// Sem usuário -> 401
	req := httptest.NewRequest(http.MethodGet, "/test", nil)
	rr := httptest.NewRecorder()
	middleware.RequirePermission("relatorios", "visualizar")(okHandler).ServeHTTP(rr, req)
	if rr.Code != http.StatusUnauthorized {
		t.Fatalf("esperado 401, obtido %d", rr.Code)
	}

	// Usuário sem permissão -> 403
	userNoPerm := &domain.User{
		ID:          2,
		Username:    "triador",
		IsSuperuser: false,
		Permissions: []domain.ModulePermission{{Modulo: "triagem", PodeVisualizar: true}},
	}
	req2 := httptest.NewRequest(http.MethodGet, "/test", nil).WithContext(context.WithValue(context.Background(), middleware.UserCtxKey, userNoPerm))
	rr2 := httptest.NewRecorder()
	middleware.RequirePermission("relatorios", "visualizar")(okHandler).ServeHTTP(rr2, req2)
	if rr2.Code != http.StatusForbidden {
		t.Fatalf("esperado 403, obtido %d", rr2.Code)
	}

	// Superuser -> 200
	admin := &domain.User{ID: 1, Username: "admin", IsSuperuser: true}
	req3 := httptest.NewRequest(http.MethodGet, "/test", nil).WithContext(context.WithValue(context.Background(), middleware.UserCtxKey, admin))
	rr3 := httptest.NewRecorder()
	middleware.RequirePermission("relatorios", "visualizar")(okHandler).ServeHTTP(rr3, req3)
	if rr3.Code != http.StatusOK {
		t.Fatalf("esperado 200, obtido %d", rr3.Code)
	}
}

func TestRateLimitMiddleware(t *testing.T) {
	rl := middleware.RateLimit(2, time.Minute)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	for i := 0; i < 2; i++ {
		req := httptest.NewRequest(http.MethodGet, "/", nil)
		req.RemoteAddr = "127.0.0.1:12345"
		rr := httptest.NewRecorder()
		rl.ServeHTTP(rr, req)
		if rr.Code != http.StatusOK {
			t.Fatalf("req %d esperado 200, obtido %d", i+1, rr.Code)
		}
	}
	req3 := httptest.NewRequest(http.MethodGet, "/", nil)
	req3.RemoteAddr = "127.0.0.1:12345"
	rr3 := httptest.NewRecorder()
	rl.ServeHTTP(rr3, req3)
	if rr3.Code != http.StatusTooManyRequests {
		t.Fatalf("req 3 esperado 429, obtido %d", rr3.Code)
	}
}

func TestAuthRequiredMissingToken(t *testing.T) {
	authSvc := service.NewAuthService(nil, "secret")
	h := middleware.AuthRequired(authSvc)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rr := httptest.NewRecorder()
	h.ServeHTTP(rr, req)
	if rr.Code != http.StatusUnauthorized {
		t.Fatalf("esperado 401, obtido %d", rr.Code)
	}
}

func TestDangerZoneRequiresSuperuser(t *testing.T) {
	h := &APIHandler{}
	regularUser := &domain.User{ID: 5, Username: "operador", IsSuperuser: false}

	req1 := httptest.NewRequest(http.MethodPost, "/api/v1/sistema/zerar-senhas-hoje", nil).
		WithContext(context.WithValue(context.Background(), middleware.UserCtxKey, regularUser))
	rr1 := httptest.NewRecorder()
	h.ZerarSenhasHoje(rr1, req1)
	if rr1.Code != http.StatusForbidden {
		t.Fatalf("esperado 403 em ZerarSenhasHoje para não-superusuário, obtido %d", rr1.Code)
	}

	req2 := httptest.NewRequest(http.MethodPost, "/api/v1/sistema/zerar-senhas-tudo", nil).
		WithContext(context.WithValue(context.Background(), middleware.UserCtxKey, regularUser))
	rr2 := httptest.NewRecorder()
	h.ZerarSenhasTudo(rr2, req2)
	if rr2.Code != http.StatusForbidden {
		t.Fatalf("esperado 403 em ZerarSenhasTudo para não-superusuário, obtido %d", rr2.Code)
	}
}

func TestAnalyticsHelpers(t *testing.T) {
	if got := computePercent(3, 4); got != 75.0 {
		t.Fatalf("computePercent(3,4) = %.1f, want 75.0", got)
	}
	if got := computePercent(1, 0); got != 0 {
		t.Fatalf("computePercent(1,0) = %.1f, want 0", got)
	}
	if got := computeOccupancy(120, 60); got != 100.0 {
		t.Fatalf("computeOccupancy cap = %.1f, want 100.0", got)
	}
	if got := computeOccupancy(30, 60); got != 50.0 {
		t.Fatalf("computeOccupancy(30,60) = %.1f, want 50.0", got)
	}
	if got := formatFloatBR(12.34); got != "12,3" {
		t.Fatalf("formatFloatBR(12.34) = %q, want 12,3", got)
	}

	req := httptest.NewRequest(http.MethodGet, "/api/v1/relatorios/resumo?data_inicio=2026-01-01&data_fim=2026-01-31&unidade_id=2&servico_id=5&page=2&limit=50", nil)
	f := parseReportFilters(req)
	if f.DataInicio != "2026-01-01" || f.DataFim != "2026-01-31" || f.UnidadeID != 2 || f.ServicoID != 5 || f.Page != 2 || f.Limit != 50 {
		t.Fatalf("parseReportFilters inesperado: %+v", f)
	}
}


