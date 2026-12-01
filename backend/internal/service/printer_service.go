package service

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"strings"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
)

type ESCPOSBuilder struct {
	buf bytes.Buffer
}

func NewESCPOSBuilder() *ESCPOSBuilder {
	b := &ESCPOSBuilder{}
	b.buf.Write([]byte{0x1B, 0x40}) // ESC @ (Init)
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

func (b *ESCPOSBuilder) Cut() *ESCPOSBuilder {
	b.buf.Write([]byte{0x0A, 0x0A, 0x0A, 0x1D, 0x56, 0x00})
	return b
}

func (b *ESCPOSBuilder) Bytes() []byte {
	return b.buf.Bytes()
}

func FormatReceiptText(t *domain.Atendimento, cabecalho, rodape string) string {
	var sb strings.Builder
	sb.WriteString("================================\n")
	sb.WriteString(cabecalho + "\n")
	sb.WriteString("================================\n")
	sb.WriteString(fmt.Sprintf("Unidade : %s\n", t.UnidadeNome))
	sb.WriteString(fmt.Sprintf("Servico : %s\n", t.ServicoNome))
	sb.WriteString(fmt.Sprintf("Priorid.: %s\n", t.PrioridadeNome))
	sb.WriteString("--------------------------------\n")
	sb.WriteString(fmt.Sprintf("SENHA   : %s\n", t.Senha))
	if t.ClienteNome != "" {
		sb.WriteString(fmt.Sprintf("Cidadao : %s\n", t.ClienteNome))
	}
	sb.WriteString(fmt.Sprintf("Codigo  : %s\n", t.CodigoVerificador))
	sb.WriteString(fmt.Sprintf("Emissao : %s\n", t.DataChegada.Format("02/01/2006 15:04")))
	sb.WriteString("--------------------------------\n")
	sb.WriteString(rodape + "\n")
	sb.WriteString("================================\n")
	return sb.String()
}

func BuildTicketESCPOSBase64(t *domain.Atendimento, cabecalho, rodape string) string {
	b := NewESCPOSBuilder().
		AlignCenter().
		Bold(true).Line(cabecalho).Bold(false).
		Line(t.UnidadeNome).
		Line("--------------------------------").
		DoubleSize(true).Bold(true).Line(t.Senha).Bold(false).DoubleSize(false).
		Line(t.ServicoNome).
		Line(t.PrioridadeNome)
	if t.ClienteNome != "" {
		b.Line("Cidadao: " + t.ClienteNome)
	}
	b.Line("--------------------------------").
		AlignLeft().
		Line("Verificador: " + t.CodigoVerificador).
		Line("Emissao: " + t.DataChegada.Format("02/01/2006 15:04")).
		AlignCenter().
		Line(rodape).
		Cut()
	return base64.StdEncoding.EncodeToString(b.Bytes())
}
