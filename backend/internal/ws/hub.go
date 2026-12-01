package ws

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
	"github.com/coder/websocket"
	"github.com/redis/go-redis/v9"
)

const redisChannel = "filafacil:painel:events"

type Hub struct {
	mu             sync.RWMutex
	clients        map[*websocket.Conn]struct{}
	rdb            *redis.Client
	originPatterns []string
	insecure       bool
}

func NewHub(redisURL string, corsOrigins []string, appEnv string) *Hub {
	h := &Hub{
		clients:        make(map[*websocket.Conn]struct{}),
		originPatterns: corsOrigins,
		insecure:       appEnv != "production",
	}
	if opt, err := redis.ParseURL(redisURL); err == nil {
		rdb := redis.NewClient(opt)
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		if err := rdb.Ping(ctx).Err(); err == nil {
			h.rdb = rdb
			go h.listenRedis()
		}
	}
	return h
}

func (h *Hub) listenRedis() {
	sub := h.rdb.Subscribe(context.Background(), redisChannel)
	defer sub.Close()
	ch := sub.Channel()
	for msg := range ch {
		h.broadcastRaw([]byte(msg.Payload))
	}
}

func (h *Hub) Broadcast(ev domain.PainelEvent) {
	b, err := json.Marshal(ev)
	if err != nil {
		return
	}
	if h.rdb != nil {
		if err := h.rdb.Publish(context.Background(), redisChannel, string(b)).Err(); err == nil {
			return
		}
	}
	h.broadcastRaw(b)
}

func (h *Hub) broadcastRaw(payload []byte) {
	h.mu.RLock()
	conns := make([]*websocket.Conn, 0, len(h.clients))
	for c := range h.clients {
		conns = append(conns, c)
	}
	h.mu.RUnlock()

	for _, c := range conns {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		err := c.Write(ctx, websocket.MessageText, payload)
		cancel()
		if err != nil {
			h.removeClient(c)
		}
	}
}

func (h *Hub) addClient(c *websocket.Conn) {
	h.mu.Lock()
	h.clients[c] = struct{}{}
	h.mu.Unlock()
}

func (h *Hub) removeClient(c *websocket.Conn) {
	h.mu.Lock()
	delete(h.clients, c)
	h.mu.Unlock()
	_ = c.Close(websocket.StatusNormalClosure, "")
}

func (h *Hub) ServeWS(w http.ResponseWriter, r *http.Request, initial *domain.PainelEvent) {
	c, err := websocket.Accept(w, r, &websocket.AcceptOptions{
		InsecureSkipVerify: h.insecure,
		OriginPatterns:     h.originPatterns,
	})
	if err != nil {
		log.Printf("ws accept error: %v", err)
		return
	}
	h.addClient(c)
	defer h.removeClient(c)

	if initial != nil {
		if b, err := json.Marshal(initial); err == nil {
			ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
			_ = c.Write(ctx, websocket.MessageText, b)
			cancel()
		}
	}

	for {
		if _, _, err := c.Read(r.Context()); err != nil {
			break
		}
	}
}
