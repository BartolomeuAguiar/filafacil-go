package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/config"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/db"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/handler"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/middleware"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/service"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/ws"
	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
)

func main() {
	cfg := config.Load()
	if err := cfg.Validate(); err != nil {
		log.Fatalf("configuração inválida: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("erro ao conectar no PostgreSQL: %v", err)
	}
	defer pool.Close()

	if err := db.RunMigrations(ctx, pool, "migrations"); err != nil {
		log.Fatalf("erro ao executar migrations: %v", err)
	}
	if cfg.AutoSeed {
		if err := db.SeedIfEmpty(ctx, pool); err != nil {
			log.Fatalf("erro ao executar seed inicial: %v", err)
		}
	}

	workerCtx, workerCancel := context.WithCancel(context.Background())
	defer workerCancel()
	service.StartCleanupWorker(workerCtx, pool, 30*time.Minute)

	authSvc := service.NewAuthService(pool, cfg.JWTSecret)
	queueSvc := service.NewQueueService(pool, cfg.JWTSecret)
	auditSvc := service.NewAuditService(pool)
	hub := ws.NewHub(cfg.RedisURL, cfg.CORSOrigins, cfg.AppEnv)
	h := handler.NewAPIHandler(pool, authSvc, queueSvc, auditSvc, hub)

	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	r.Use(chimw.RealIP)
	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   cfg.CORSOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	// Rotas públicas
	publicLimit := middleware.RateLimit(30, time.Minute)
	r.Get("/api/v1/health", h.Health)
	r.Get("/api/v1/versao", h.GetVersionAndChangelog)
	r.With(publicLimit).Post("/api/v1/auth/login", h.Login)
	r.Get("/api/v1/catalogos", h.ListCatalogos)
	r.Get("/api/v1/painel/snapshot", h.PainelSnapshot)
	r.Get("/ws/painel", h.PainelWS)
	r.With(publicLimit).Get("/api/v1/validacao/{codigo}", h.ValidarSenha)
	r.With(publicLimit).Post("/api/v1/totem/emitir", h.TotemEmitTicket)
	// Agendamentos desativados temporariamente:
	// r.With(publicLimit).Post("/api/v1/agendamentos/publico", h.CriarAgendamentoPublico)
	// r.Post("/api/v1/agendamentos/{id}/csat", h.AvaliarCSAT)

	// Rotas autenticadas (JWT + RBAC)
	r.Group(func(r chi.Router) {
		r.Use(middleware.AuthRequired(authSvc))

		r.Get("/api/v1/auth/me", h.Me)
		r.With(middleware.RequirePermission("dashboard", "visualizar")).Get("/api/v1/dashboard/stats", h.DashboardStats)
		r.With(middleware.RequirePermission("dashboard", "visualizar")).Get("/api/v1/monitor/fila", h.MonitorFila)

		// Triagem & Cupom Térmico
		r.With(middleware.RequirePermission("triagem", "criar")).Post("/api/v1/triagem/emitir", h.EmitTicket)
		r.With(middleware.RequirePermission("triagem", "visualizar")).Get("/api/v1/triagem/{id}/cupom", h.TicketCupom)
		r.With(middleware.RequirePermission("triagem", "criar")).Post("/api/v1/triagem/{id}/imprimir", h.PrintTicketDirect)

		// Impressora (Listagem e Teste)
		r.With(middleware.RequirePermission("triagem", "visualizar")).Get("/api/v1/impressora/listar", h.ListSystemPrinters)
		r.With(middleware.RequirePermission("triagem", "criar")).Post("/api/v1/impressora/testar", h.TestPrinter)

		// Atendimento & Sessão com trava de local
		r.With(middleware.RequirePermission("atendimento", "visualizar")).Get("/api/v1/atendimento/sessao", h.GetSession)
		r.With(middleware.RequirePermission("atendimento", "visualizar")).Get("/api/v1/atendimento/atual", h.GetActiveTicket)
		r.With(middleware.RequirePermission("atendimento", "editar")).Post("/api/v1/atendimento/sessao", h.StartSession)
		r.With(middleware.RequirePermission("atendimento", "editar")).Delete("/api/v1/atendimento/sessao", h.EndSession)
		r.With(middleware.RequirePermission("atendimento", "visualizar")).Get("/api/v1/atendimento/fila", h.ListWaiting)
		r.With(middleware.RequirePermission("atendimento", "visualizar")).Get("/api/v1/atendimento/historico", h.OperatorHistory)
		r.With(middleware.RequirePermission("atendimento", "editar")).Post("/api/v1/atendimento/chamar-proximo", h.CallNext)
		r.With(middleware.RequirePermission("atendimento", "editar")).Post("/api/v1/atendimento/{id}/chamar", h.CallSpecific)
		r.With(middleware.RequirePermission("atendimento", "editar")).Post("/api/v1/atendimento/{id}/transferir", h.TransferTicket)
		r.With(middleware.RequirePermission("atendimento", "editar")).Patch("/api/v1/atendimento/{id}/reclassificar", h.ReclassifyTicket)
		r.With(middleware.RequirePermission("atendimento", "editar")).Post("/api/v1/atendimento/{id}/desfazer", h.UndoTicket)
		r.With(middleware.RequirePermission("atendimento", "editar")).Patch("/api/v1/atendimento/{id}/status", h.UpdateTicketStatus)
		r.With(middleware.RequirePermission("atendimento", "editar")).Patch("/api/v1/atendimento/{id}/observacao", h.SaveTicketObservacao)
		r.With(middleware.RequirePermission("atendimento", "visualizar")).Get("/api/v1/atendimento/minhas-metricas", h.OperatorDailyMetrics)

		// Clientes 360°
		r.With(middleware.RequirePermission("atendimento", "visualizar")).Get("/api/v1/clientes", h.ListClientes)
		r.With(middleware.RequirePermission("atendimento", "criar")).Post("/api/v1/clientes", h.CreateCliente)
		r.With(middleware.RequirePermission("atendimento", "editar")).Put("/api/v1/clientes/{id}", h.UpdateCliente)
		r.With(middleware.RequirePermission("atendimento", "visualizar")).Get("/api/v1/clientes/{id}/historico", h.GetClienteHistorico)
		r.With(middleware.RequirePermission("atendimento", "visualizar")).Get("/api/v1/clientes/{id}/historico.csv", h.ExportClienteHistoricoCSV)

		// Agendamentos (desativados temporariamente)
		// r.With(middleware.RequirePermission("triagem", "visualizar")).Get("/api/v1/agendamentos", h.ListAgendamentos)
		// r.With(middleware.RequirePermission("triagem", "criar")).Post("/api/v1/agendamentos/{id}/checkin", h.CheckinAgendamento)

		// Relatórios Analíticos & Exportação CSV
		r.With(middleware.RequirePermission("relatorios", "visualizar")).Get("/api/v1/relatorios/opcoes", h.RelatorioOpcoes)
		r.With(middleware.RequirePermission("relatorios", "visualizar")).Get("/api/v1/relatorios/resumo", h.RelatorioResumo)
		r.With(middleware.RequirePermission("relatorios", "visualizar")).Get("/api/v1/relatorios/por-unidade", h.RelatorioPorUnidade)
		r.With(middleware.RequirePermission("relatorios", "visualizar")).Get("/api/v1/relatorios/por-atendente", h.RelatorioPorAtendente)
		r.With(middleware.RequirePermission("relatorios", "visualizar")).Get("/api/v1/relatorios/por-servico", h.RelatorioPorServico)
		r.With(middleware.RequirePermission("relatorios", "visualizar")).Get("/api/v1/relatorios/horarios-pico", h.RelatorioHorariosPico)
		r.With(middleware.RequirePermission("relatorios", "visualizar")).Get("/api/v1/relatorios/atendimentos", h.RelatorioAtendimentos)
		r.With(middleware.RequirePermission("relatorios", "visualizar")).Get("/api/v1/relatorios/exportar.csv", h.ExportarRelatorioCSV)

		// Configurações, Auditoria & Zona de Perigo
		r.With(middleware.RequirePermission("configuracoes", "visualizar")).Get("/api/v1/configuracoes", h.GetConfiguracoes)
		r.With(middleware.RequirePermission("configuracoes", "editar")).Put("/api/v1/configuracoes/{chave}", h.UpdateConfiguracao)
		r.With(middleware.RequirePermission("configuracoes", "editar")).Post("/api/v1/configuracoes/active-directory/testar", h.TestLDAPConnection)
		r.With(middleware.RequirePermission("configuracoes", "visualizar")).Get("/api/v1/auditoria", h.ListAuditLogs)
		r.With(middleware.RequirePermission("configuracoes", "visualizar")).Get("/api/v1/auditoria/exportar.csv", h.ExportAuditLogsCSV)
		r.Post("/api/v1/sistema/zerar-senhas-hoje", h.ZerarSenhasHoje)
		r.Post("/api/v1/sistema/zerar-senhas-tudo", h.ZerarSenhasTudo)

		// CRUDs Estrutura & Cadastros
		r.With(middleware.RequirePermission("estrutura", "visualizar")).Get("/api/v1/crud/unidades", h.CrudListUnidades)
		r.With(middleware.RequirePermission("estrutura", "criar")).Post("/api/v1/crud/unidades", h.CrudCreateUnidade)
		r.With(middleware.RequirePermission("estrutura", "excluir")).Delete("/api/v1/crud/unidades/{id}", h.CrudDeleteUnidade)

		r.With(middleware.RequirePermission("estrutura", "visualizar")).Get("/api/v1/crud/setores", h.CrudListSetores)
		r.With(middleware.RequirePermission("estrutura", "criar")).Post("/api/v1/crud/setores", h.CrudCreateSetor)
		r.With(middleware.RequirePermission("estrutura", "excluir")).Delete("/api/v1/crud/setores/{id}", h.CrudDeleteSetor)

		r.With(middleware.RequirePermission("estrutura", "visualizar")).Get("/api/v1/crud/servicos", h.CrudListServicos)
		r.With(middleware.RequirePermission("estrutura", "criar")).Post("/api/v1/crud/servicos", h.CrudCreateServico)
		r.With(middleware.RequirePermission("estrutura", "editar")).Put("/api/v1/crud/servicos/{id}", h.CrudUpdateServico)
		r.With(middleware.RequirePermission("estrutura", "excluir")).Delete("/api/v1/crud/servicos/{id}", h.CrudDeleteServico)

		r.With(middleware.RequirePermission("estrutura", "visualizar")).Get("/api/v1/crud/prioridades", h.CrudListPrioridades)
		r.With(middleware.RequirePermission("estrutura", "criar")).Post("/api/v1/crud/prioridades", h.CrudCreatePrioridade)
		r.With(middleware.RequirePermission("estrutura", "excluir")).Delete("/api/v1/crud/prioridades/{id}", h.CrudDeletePrioridade)

		r.With(middleware.RequirePermission("estrutura", "visualizar")).Get("/api/v1/crud/tipos-local", h.CrudListTiposLocal)
		r.With(middleware.RequirePermission("estrutura", "criar")).Post("/api/v1/crud/tipos-local", h.CrudCreateTipoLocal)
		r.With(middleware.RequirePermission("estrutura", "excluir")).Delete("/api/v1/crud/tipos-local/{id}", h.CrudDeleteTipoLocal)

		// CRUD Usuários & Perfis RBAC
		r.With(middleware.RequirePermission("usuarios", "visualizar")).Get("/api/v1/crud/roles", h.CrudListRoles)
		r.With(middleware.RequirePermission("usuarios", "criar")).Post("/api/v1/crud/roles", h.CrudCreateRole)
		r.With(middleware.RequirePermission("usuarios", "visualizar")).Get("/api/v1/crud/roles/{id}/permissions", h.CrudGetRolePermissions)
		r.With(middleware.RequirePermission("usuarios", "editar")).Put("/api/v1/crud/roles/{id}/permissions", h.CrudSaveRolePermissions)
		r.With(middleware.RequirePermission("usuarios", "visualizar")).Get("/api/v1/crud/usuarios", h.CrudListUsers)
		r.With(middleware.RequirePermission("usuarios", "criar")).Post("/api/v1/crud/usuarios", h.CrudCreateUser)
		r.With(middleware.RequirePermission("usuarios", "editar")).Put("/api/v1/crud/usuarios/{id}", h.CrudUpdateUser)
		r.With(middleware.RequirePermission("usuarios", "editar")).Put("/api/v1/crud/usuarios/{id}/servicos", h.CrudSetUserServicos)
	})

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Printf("FilaFácil Go API ouvindo na porta %s", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("erro no servidor HTTP: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	<-stop

	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()
	_ = srv.Shutdown(shutdownCtx)
}
