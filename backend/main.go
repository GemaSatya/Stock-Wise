package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/GemaSatya/StockWise/internal/auth"
	"github.com/GemaSatya/StockWise/internal/config"
	"github.com/GemaSatya/StockWise/internal/database"
	"github.com/GemaSatya/StockWise/internal/inventory"
	"github.com/GemaSatya/StockWise/internal/product"
	"github.com/GemaSatya/StockWise/internal/sale"
	"github.com/gin-gonic/gin"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(logger); err != nil {
		logger.Error("server stopped", "error", err)
		os.Exit(1)
	}
}

func run(logger *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("load configuration: %w", err)
	}

	connectCtx, cancelConnect := context.WithTimeout(context.Background(), 5*time.Second)
	db, err := database.Connect(connectCtx, cfg.Database)
	cancelConnect()
	if err != nil {
		return fmt.Errorf("connect to database: %w", err)
	}
	defer func() {
		if err := db.Close(); err != nil {
			logger.Error("close database connection", "error", err)
		}
	}()

	router := newRouter(db, cfg, logger)
	server := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	signalCtx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	serverErrors := make(chan error, 1)
	go func() {
		logger.Info("HTTP server starting", "address", server.Addr, "environment", cfg.AppEnv)
		serverErrors <- server.ListenAndServe()
	}()

	select {
	case err := <-serverErrors:
		if !errors.Is(err, http.ErrServerClosed) {
			return fmt.Errorf("serve HTTP: %w", err)
		}
	case <-signalCtx.Done():
		logger.Info("shutdown signal received")
		shutdownCtx, cancelShutdown := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancelShutdown()

		if err := server.Shutdown(shutdownCtx); err != nil {
			if closeErr := server.Close(); closeErr != nil {
				return fmt.Errorf("gracefully shut down HTTP server: %w (force close: %v)", err, closeErr)
			}
			return fmt.Errorf("gracefully shut down HTTP server: %w", err)
		}
		if err := <-serverErrors; err != nil && !errors.Is(err, http.ErrServerClosed) {
			return fmt.Errorf("serve HTTP: %w", err)
		}
	}

	return nil
}

func newRouter(db *sql.DB, cfg config.Config, logger *slog.Logger) *gin.Engine {
	router := gin.New()
	router.Use(
		requestLogger(logger),
		gin.CustomRecovery(func(c *gin.Context, recovered interface{}) {
			logger.Error("request panic", "path", c.FullPath(), "error", recovered)
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
				"error": gin.H{
					"code":    "INTERNAL_ERROR",
					"message": "Terjadi kesalahan pada server.",
				},
			})
		}),
		corsMiddleware(cfg.FrontendOrigin),
	)

	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})
	router.GET("/ready", func(c *gin.Context) {
		ctx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Second)
		defer cancel()
		if err := db.PingContext(ctx); err != nil {
			logger.Error("readiness database check failed", "error", err)
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "unavailable"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"status": "ready"})
	})

	api := router.Group("/api/v1")
	sameSite := http.SameSiteLaxMode
	if cfg.AppEnv == "production" {
		sameSite = http.SameSiteNoneMode
	}
	authHandler := auth.NewHandler(db, logger, cfg.AppEnv == "production", sameSite)
	authHandler.RegisterRoutes(api)
	product.NewHandler(db, logger).RegisterRoutes(api, authHandler)
	inventory.NewHandler(db, logger).RegisterRoutes(api, authHandler)
	sale.NewHandler(db, logger).RegisterRoutes(api, authHandler)
	return router
}

func requestLogger(logger *slog.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		startedAt := time.Now()
		c.Next()
		logger.Info(
			"HTTP request",
			"method", c.Request.Method,
			"path", c.FullPath(),
			"status", c.Writer.Status(),
			"duration", time.Since(startedAt),
		)
	}
}

func corsMiddleware(frontendOrigin string) gin.HandlerFunc {
	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		if origin != "" && origin != frontendOrigin {
			c.AbortWithStatus(http.StatusForbidden)
			return
		}
		if c.Request.Method == http.MethodOptions {
			if origin != frontendOrigin {
				c.AbortWithStatus(http.StatusForbidden)
				return
			}
			c.Header("Access-Control-Allow-Origin", frontendOrigin)
			c.Header("Access-Control-Allow-Credentials", "true")
			c.Header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
			c.Header("Access-Control-Allow-Headers", "Content-Type")
			c.Header("Access-Control-Max-Age", "600")
			c.Header("Vary", "Origin")
			c.AbortWithStatus(http.StatusNoContent)
			return
		}

		if c.Request.Method != http.MethodGet && c.Request.Method != http.MethodHead && origin != frontendOrigin {
			c.AbortWithStatus(http.StatusForbidden)
			return
		}
		if origin == frontendOrigin {
			c.Header("Access-Control-Allow-Origin", frontendOrigin)
			c.Header("Access-Control-Allow-Credentials", "true")
			c.Header("Vary", "Origin")
		}
		c.Next()
	}
}
