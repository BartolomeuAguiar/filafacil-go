package service

import (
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

