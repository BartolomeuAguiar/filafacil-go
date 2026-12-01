package service

import (
	"errors"
	"testing"
	"time"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
)

func TestFormatTicketCode(t *testing.T) {
	got := FormatTicketCode("ag", 7)
	if got != "AG007" {
		t.Fatalf("esperado AG007, obtido %s", got)
	}
}

func TestGenerateVerificationCodeDeterministic(t *testing.T) {
	ts := time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
	c1 := GenerateVerificationCode(1, 2, "AG", 15, ts, "secret-key")
	c2 := GenerateVerificationCode(1, 2, "AG", 15, ts, "secret-key")
	if c1 != c2 {
		t.Fatalf("código verificador deveria ser determinístico: %s != %s", c1, c2)
	}
	if len(c1) != 9 || c1[4] != '-' {
		t.Fatalf("formato esperado XXXX-XXXX, obtido %s", c1)
	}
}

func TestComputeAuditHash(t *testing.T) {
	ts := time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
	h := ComputeAuditHash(1, "CREATE", "Atendimento", "42", `{"senha":"AG001"}`, ts)
	if len(h) != 64 {
		t.Fatalf("esperado SHA-256 hex de 64 caracteres, obtido %d", len(h))
	}
}

func TestAuthServiceJWT(t *testing.T) {
	svc := NewAuthService(nil, "test-jwt-secret")
	user := &domain.User{
		ID:          99,
		Username:    "admin",
		IsSuperuser: true,
	}
	tok, err := svc.GenerateToken(user)
	if err != nil {
		t.Fatalf("GenerateToken falhou: %v", err)
	}
	claims, err := svc.ParseToken(tok)
	if err != nil {
		t.Fatalf("ParseToken falhou: %v", err)
	}
	if claims.UserID != 99 || claims.Username != "admin" || !claims.IsSuperuser {
		t.Fatalf("claims inesperadas: %+v", claims)
	}
}

func TestPrinterESCPOSAndReceipt(t *testing.T) {
	ticket := &domain.Atendimento{
		UnidadeNome:       "Unidade Sede",
		ServicoNome:       "Protocolo",
		PrioridadeNome:    "Normal",
		Senha:             "PR001",
		CodigoVerificador: "ABCD-1234",
		DataChegada:       time.Date(2026, 12, 1, 14, 30, 0, 0, time.UTC),
	}
	txt := FormatReceiptText(ticket, "FilaFácil", "Aguarde")
	if len(txt) == 0 || txt == "" {
		t.Fatal("cupom texto vazio")
	}
	b64 := BuildTicketESCPOSBase64(ticket, "FilaFácil", "Aguarde")
	if len(b64) < 20 {
		t.Fatalf("payload ESC/POS base64 inesperado: %s", b64)
	}
}

func TestTicketStatusActiveAndFinal(t *testing.T) {
	active := []domain.TicketStatus{domain.StatusChamada, domain.StatusEmAtendimento}
	for _, st := range active {
		if !IsActiveStatus(st) {
			t.Fatalf("esperado que %s seja status ativo", st)
		}
		if IsFinalStatus(st) {
			t.Fatalf("esperado que %s NÃO seja status final", st)
		}
	}

	final := []domain.TicketStatus{domain.StatusEncerrada, domain.StatusNaoCompareceu, domain.StatusCancelada}
	for _, st := range final {
		if IsActiveStatus(st) {
			t.Fatalf("esperado que %s NÃO seja status ativo", st)
		}
		if !IsFinalStatus(st) {
			t.Fatalf("esperado que %s seja status final", st)
		}
	}

	if IsActiveStatus(domain.StatusEmitida) || IsFinalStatus(domain.StatusEmitida) {
		t.Fatalf("status emitida não deve ser ativo nem final")
	}
}

func TestValidateStatusTransition(t *testing.T) {
	allowed := []struct {
		from, to domain.TicketStatus
	}{
		{domain.StatusChamada, domain.StatusChamada},
		{domain.StatusChamada, domain.StatusEmAtendimento},
		{domain.StatusChamada, domain.StatusEncerrada},
		{domain.StatusChamada, domain.StatusNaoCompareceu},
		{domain.StatusChamada, domain.StatusCancelada},
		{domain.StatusEmAtendimento, domain.StatusEncerrada},
		{domain.StatusEmAtendimento, domain.StatusCancelada},
		{domain.StatusEmitida, domain.StatusCancelada},
	}
	for _, tc := range allowed {
		if err := ValidateStatusTransition(tc.from, tc.to); err != nil {
			t.Fatalf("esperado permitir transição %s -> %s, mas retornou erro: %v", tc.from, tc.to, err)
		}
	}

	blocked := []struct {
		from, to domain.TicketStatus
	}{
		{domain.StatusEmAtendimento, domain.StatusNaoCompareceu},
		{domain.StatusEmAtendimento, domain.StatusChamada},
		{domain.StatusEmAtendimento, domain.StatusEmAtendimento},
		{domain.StatusEncerrada, domain.StatusChamada},
		{domain.StatusEncerrada, domain.StatusEmAtendimento},
		{domain.StatusEncerrada, domain.StatusNaoCompareceu},
		{domain.StatusNaoCompareceu, domain.StatusEncerrada},
		{domain.StatusCancelada, domain.StatusChamada},
		{domain.StatusEmitida, domain.StatusEncerrada},
	}
	for _, tc := range blocked {
		err := ValidateStatusTransition(tc.from, tc.to)
		if err == nil {
			t.Fatalf("esperado bloquear transição %s -> %s, mas foi permitida", tc.from, tc.to)
		}
		if !errors.Is(err, ErrInvalidStatusTransition) {
			t.Fatalf("esperado ErrInvalidStatusTransition para %s -> %s, obtido: %v", tc.from, tc.to, err)
		}
	}
}

func TestValidatePrinterIP(t *testing.T) {
	if err := ValidatePrinterIP("192.168.1.200"); err != nil {
		t.Fatalf("IP LAN válido rejeitado: %v", err)
	}
	for _, bad := range []string{"", "nao-e-ip", "169.254.10.20", "224.0.0.1", "0.0.0.0"} {
		if err := ValidatePrinterIP(bad); err == nil {
			t.Fatalf("esperado rejeitar IP inválido/bloqueado %q", bad)
		}
	}
}

func TestBuildTicketESCPOSWithConfig(t *testing.T) {
	cfg := DefaultPrintConfig()
	cfg.LabelCidadao = "Paciente"
	cfg.ExibirQRCode = true
	ticket := &domain.Atendimento{
		UnidadeNome:       "Unidade Central",
		ServicoNome:       "Triagem",
		PrioridadeNome:    "Preferencial",
		ClienteNome:       "Maria Silva",
		Senha:             "TR009",
		CodigoVerificador: "1234-ABCD",
		DataChegada:       time.Date(2026, 12, 1, 14, 0, 0, 0, time.UTC),
	}
	raw := BuildTicketESCPOSWithConfig(ticket, cfg)
	if len(raw) < 40 {
		t.Fatalf("payload ESC/POS muito curto: %d bytes", len(raw))
	}
	txt := FormatReceiptTextWithConfig(ticket, cfg)
	if !containsSubstring(txt, "Paciente : Maria Silva") {
		t.Fatalf("esperado rótulo personalizado no cupom texto, obtido:\n%s", txt)
	}
}

func containsSubstring(s, sub string) bool {
	return len(s) >= len(sub) && (s == sub || len(sub) == 0 || indexString(s, sub) >= 0)
}

func indexString(s, sub string) int {
	for i := 0; i <= len(s)-len(sub); i++ {
		if s[i:i+len(sub)] == sub {
			return i
		}
	}
	return -1
}

