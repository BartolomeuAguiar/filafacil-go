package service

import (
	"bytes"
	"encoding/base64"
	"errors"
	"fmt"
	"net"
	"os/exec"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
)

type PrintConfig struct {
	AutoImprimir         bool   `json:"auto_imprimir"`
	ModoConexao          string `json:"modo_conexao"` // so_client, ip_rede, usb_raw, servidor
	ImpressoraPadraoNome string `json:"impressora_padrao_nome"`
	IPImpressora         string `json:"ip_impressora"`
	PortaImpressora      int    `json:"porta_impressora"`
	LarguraPapel         string `json:"largura_papel"` // 80mm, 58mm
	LogoCabecalho        string `json:"logo_cabecalho"`
	Cabecalho            string `json:"cabecalho"`
	Rodape               string `json:"rodape"`
	LabelCidadao         string `json:"label_cidadao"`
	ExibirUnidade        bool   `json:"exibir_unidade"`
	ExibirDataHora       bool   `json:"exibir_data_hora"`
	ExibirQRCode         bool   `json:"exibir_qr_code"`
}

func DefaultPrintConfig() PrintConfig {
	return PrintConfig{
		AutoImprimir:    false,
		ModoConexao:     "so_client",
		PortaImpressora: 9100,
		LarguraPapel:    "80mm",
		Cabecalho:       "FilaFácil Atendimento",
		Rodape:          "Aguarde ser chamado no painel",
		LabelCidadao:    "Cidadão",
		ExibirUnidade:   true,
		ExibirDataHora:  true,
		ExibirQRCode:    true,
	}
}

func (c *PrintConfig) Normalize() {
	switch c.ModoConexao {
	case "so_client", "ip_rede", "usb_raw", "servidor":
	default:
		c.ModoConexao = "so_client"
	}
	if c.LarguraPapel != "58mm" {
		c.LarguraPapel = "80mm"
	}
	if c.PortaImpressora <= 0 || c.PortaImpressora > 65535 {
		c.PortaImpressora = 9100
	}
	c.IPImpressora = strings.TrimSpace(c.IPImpressora)
	c.ImpressoraPadraoNome = strings.TrimSpace(c.ImpressoraPadraoNome)
	if c.Cabecalho == "" {
		c.Cabecalho = "FilaFácil Atendimento"
	}
}

type ESCPOSBuilder struct {
	buf bytes.Buffer
}

func NewESCPOSBuilder() *ESCPOSBuilder {
	b := &ESCPOSBuilder{}
	b.buf.Write([]byte{0x1B, 0x40})       // ESC @ (Init)
	b.buf.Write([]byte{0x1B, 0x74, 0x03}) // ESC t 3 (CP850)
	return b
}

func (b *ESCPOSBuilder) AlignCenter() *ESCPOSBuilder {
	b.buf.Write([]byte{0x1B, 0x61, 0x01})
	return b
}

func (b *ESCPOSBuilder) AlignLeft() *ESCPOSBuilder {
	b.buf.Write([]byte{0x1B, 0x61, 0x00})
	return b
}

func (b *ESCPOSBuilder) Bold(on bool) *ESCPOSBuilder {
	if on {
		b.buf.Write([]byte{0x1B, 0x45, 0x01})
	} else {
		b.buf.Write([]byte{0x1B, 0x45, 0x00})
	}
	return b
}

func (b *ESCPOSBuilder) DoubleHeight(on bool) *ESCPOSBuilder {
	if on {
		b.buf.Write([]byte{0x1D, 0x21, 0x01})
	} else {
		b.buf.Write([]byte{0x1D, 0x21, 0x00})
	}
	return b
}

func (b *ESCPOSBuilder) DoubleSize(on bool) *ESCPOSBuilder {
	if on {
		b.buf.Write([]byte{0x1D, 0x21, 0x11})
	} else {
		b.buf.Write([]byte{0x1D, 0x21, 0x00})
	}
	return b
}

func (b *ESCPOSBuilder) Line(text string) *ESCPOSBuilder {
	b.buf.WriteString(text)
	b.buf.WriteByte('\n')
	return b
}

// QRCode gera comandos nativos ESC/POS (GS ( k) para impressão de QR Code.
func (b *ESCPOSBuilder) QRCode(data string) *ESCPOSBuilder {
	if data == "" {
		return b
	}
	raw := []byte(data)
	dataLen := len(raw) + 3
	pL := byte(dataLen % 256)
	pH := byte(dataLen / 256)

	b.buf.Write([]byte{0x1D, '(', 'k', 0x04, 0x00, 0x31, 0x41, 0x32, 0x00}) // Modelo 2
	b.buf.Write([]byte{0x1D, '(', 'k', 0x03, 0x00, 0x31, 0x43, 0x04})       // Módulo 4 dots
	b.buf.Write([]byte{0x1D, '(', 'k', 0x03, 0x00, 0x31, 0x45, 0x31})       // Correção nível M
	b.buf.Write([]byte{0x1D, '(', 'k', pL, pH, 0x31, 0x50, 0x30})           // Armazenar dados
	b.buf.Write(raw)
	b.buf.Write([]byte{0x1D, '(', 'k', 0x03, 0x00, 0x31, 0x51, 0x30}) // Imprimir símbolo
	b.buf.WriteByte('\n')
	return b
}

func (b *ESCPOSBuilder) Cut() *ESCPOSBuilder {
	b.buf.Write([]byte{0x1B, 0x64, 0x04, 0x1D, 0x56, 0x42, 0x00})
	return b
}

func (b *ESCPOSBuilder) Bytes() []byte {
	return b.buf.Bytes()
}

func FormatReceiptText(t *domain.Atendimento, cabecalho, rodape string) string {
	cfg := DefaultPrintConfig()
	cfg.Cabecalho = cabecalho
	cfg.Rodape = rodape
	return FormatReceiptTextWithConfig(t, cfg)
}

func FormatReceiptTextWithConfig(t *domain.Atendimento, cfg PrintConfig) string {
	cfg.Normalize()
	var sb strings.Builder
	sb.WriteString("================================\n")
	sb.WriteString(cfg.Cabecalho + "\n")
	sb.WriteString("================================\n")
	if cfg.ExibirUnidade && t.UnidadeNome != "" {
		sb.WriteString(fmt.Sprintf("Unidade : %s\n", t.UnidadeNome))
	}
	sb.WriteString(fmt.Sprintf("Servico : %s\n", t.ServicoNome))
	sb.WriteString(fmt.Sprintf("Priorid.: %s\n", t.PrioridadeNome))
	sb.WriteString("--------------------------------\n")
	sb.WriteString(fmt.Sprintf("SENHA   : %s\n", t.Senha))
	if t.ClienteNome != "" {
		label := strings.TrimSpace(cfg.LabelCidadao)
		if label != "" {
			sb.WriteString(fmt.Sprintf("%s : %s\n", label, t.ClienteNome))
		} else {
			sb.WriteString(t.ClienteNome + "\n")
		}
	}
	if cfg.ExibirDataHora {
		if t.CodigoVerificador != "" {
			sb.WriteString(fmt.Sprintf("Codigo  : %s\n", t.CodigoVerificador))
		}
		sb.WriteString(fmt.Sprintf("Emissao : %s\n", t.DataChegada.Format("02/01/2006 15:04:05")))
	}
	if cfg.Rodape != "" {
		sb.WriteString("--------------------------------\n")
		sb.WriteString(cfg.Rodape + "\n")
	}
	sb.WriteString("================================\n")
	return sb.String()
}

func BuildTicketESCPOSWithConfig(t *domain.Atendimento, cfg PrintConfig) []byte {
	cfg.Normalize()
	b := NewESCPOSBuilder().AlignCenter()

	if cfg.Cabecalho != "" {
		b.Bold(true).Line(cfg.Cabecalho).Bold(false)
	}
	if cfg.ExibirUnidade && t.UnidadeNome != "" {
		b.Line(t.UnidadeNome).Line("--------------------------------")
	}
	b.Line("SENHA DE ATENDIMENTO").
		DoubleSize(true).Bold(true).Line(t.Senha).Bold(false).DoubleSize(false).
		DoubleHeight(true).Bold(true).Line(strings.ToUpper(t.ServicoNome)).Bold(false).DoubleHeight(false)

	if t.PrioridadeNome != "" && !strings.EqualFold(t.PrioridadeNome, "normal") {
		p := strings.ToUpper(t.PrioridadeNome)
		b.Bold(true).Line("[ " + p + " ]").Bold(false)
	}

	if t.ClienteNome != "" {
		label := strings.TrimSpace(cfg.LabelCidadao)
		if label != "" {
			b.Line(label + ": " + t.ClienteNome)
		} else {
			b.Line(t.ClienteNome)
		}
	}

	if cfg.ExibirDataHora {
		b.Line("--------------------------------").
			Line("Emissao: " + t.DataChegada.Format("02/01/2006 15:04:05"))
		if t.CodigoVerificador != "" {
			b.Bold(true).Line("Cod. Validador: " + t.CodigoVerificador).Bold(false)
		}
	}

	if cfg.ExibirQRCode {
		qrData := t.CodigoVerificador
		if qrData == "" {
			qrData = t.Senha
		}
		b.AlignCenter().QRCode(qrData)
	}

	if cfg.Rodape != "" {
		b.Line("--------------------------------").Line(cfg.Rodape)
	}
	b.Cut()
	return b.Bytes()
}

func BuildTicketESCPOSBase64(t *domain.Atendimento, cabecalho, rodape string) string {
	cfg := DefaultPrintConfig()
	cfg.Cabecalho = cabecalho
	cfg.Rodape = rodape
	return base64.StdEncoding.EncodeToString(BuildTicketESCPOSWithConfig(t, cfg))
}

// ValidatePrinterIP valida endereço IP de impressora térmica de rede bloqueando endereços link-local e multicast.
func ValidatePrinterIP(ipStr string) error {
	ipStr = strings.TrimSpace(ipStr)
	if ipStr == "" {
		return errors.New("IP da impressora de rede não configurado")
	}
	ip := net.ParseIP(ipStr)
	if ip == nil {
		return errors.New("endereço IP de impressora inválido")
	}
	if ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsMulticast() || ip.IsUnspecified() {
		return errors.New("endereço IP de impressora não permitido")
	}
	return nil
}

// PrintNetworkTCP envia payload ESC/POS bruto via socket TCP direto (porta padrão 9100).
func PrintNetworkTCP(ip string, port int, payload []byte) error {
	if err := ValidatePrinterIP(ip); err != nil {
		return err
	}
	if port <= 0 || port > 65535 {
		port = 9100
	}
	addr := net.JoinHostPort(strings.TrimSpace(ip), strconv.Itoa(port))
	conn, err := net.DialTimeout("tcp", addr, 2*time.Second)
	if err != nil {
		return fmt.Errorf("falha ao conectar na impressora de rede (%s): %w", addr, err)
	}
	defer conn.Close()
	_ = conn.SetWriteDeadline(time.Now().Add(3 * time.Second))
	if _, err := conn.Write(payload); err != nil {
		return fmt.Errorf("falha ao enviar dados para a impressora (%s): %w", addr, err)
	}
	return nil
}

// PrintTestNetwork envia um cupom simulado de teste via socket TCP.
func PrintTestNetwork(cfg PrintConfig) (string, error) {
	cfg.Normalize()
	mock := &domain.Atendimento{
		UnidadeNome:       "Unidade Sede",
		ServicoNome:       "TESTE DE IMPRESSÃO",
		PrioridadeNome:    "PRIORITÁRIO",
		ClienteNome:       "NOME DO CLIENTE DA SILVA",
		Senha:             "A001",
		CodigoVerificador: "ABCD-1234",
		DataChegada:       time.Now(),
	}
	payload := BuildTicketESCPOSWithConfig(mock, cfg)
	if err := PrintNetworkTCP(cfg.IPImpressora, cfg.PortaImpressora, payload); err != nil {
		return "", err
	}
	return fmt.Sprintf("Ticket de teste enviado com sucesso para %s:%d", cfg.IPImpressora, cfg.PortaImpressora), nil
}

// ListSystemPrinters detecta impressoras instaladas no SO do servidor (lpstat no Linux/macOS, PowerShell no Windows).
func ListSystemPrinters() ([]string, string) {
	seen := map[string]struct{}{}
	metodo := "lpstat"

	if runtime.GOOS == "windows" {
		metodo = "powershell"
		out, err := exec.Command("powershell", "-NoProfile", "-Command", "Get-Printer | Select-Object -ExpandProperty Name").Output()
		if err == nil {
			for _, line := range strings.Split(string(out), "\n") {
				name := strings.TrimSpace(line)
				if name != "" {
					seen[name] = struct{}{}
				}
			}
		}
	} else {
		out, err := exec.Command("lpstat", "-a").Output()
		if err == nil {
			for _, line := range strings.Split(string(out), "\n") {
				fields := strings.Fields(line)
				if len(fields) > 0 && fields[0] != "" {
					seen[fields[0]] = struct{}{}
				}
			}
		}
	}

	result := make([]string, 0, len(seen))
	for name := range seen {
		result = append(result, name)
	}
	sort.Strings(result)
	return result, metodo
}
