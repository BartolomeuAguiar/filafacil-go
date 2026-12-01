# FilaFácil Go (`filafacil-go`)

Reescrita moderna e API-first do **FilaFácil** (Sistema de Gestão de Filas e Atendimento) utilizando **Go 1.24** no backend e **React + TypeScript + Tailwind CSS** no frontend — preparado também para clientes desktop em **Flutter**.

## Arquitetura

- **`backend/`**: API REST (`/api/v1/...`), WebSocket (`/ws/painel`), autenticação JWT + RBAC granular, geração atômica de senhas (`SELECT ... FOR UPDATE`), trilha de auditoria com hash SHA-256 e Pub/Sub via Redis.
- **`frontend/`**: SPA em React 19 + Vite + TypeScript + Tailwind CSS (Login, Dashboard, Triagem, Atendimento, Painel TV com Web Speech API TTS e Cadastros).
- **`docker-compose.yml`**: Orquestração completa com PostgreSQL 16, Redis 7, Backend Go e Frontend Nginx.

## Execução Rápida com Docker

```bash
docker compose up -d --build
```

- **Frontend Web**: `http://localhost:3000`
- **Backend API**: `http://localhost:8080/api/v1/health`
- **Credenciais padrão (seed inicial)**: `admin` / `admin123`

## Desenvolvimento Local

### Backend (Go)
```bash
cd backend
go test ./...
go run ./cmd/server
```

### Frontend (React + TS)
```bash
cd frontend
npm install
npm run dev
```
