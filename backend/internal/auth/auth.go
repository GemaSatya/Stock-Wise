package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
)

const (
	sessionCookieName = "stockwise_session"
	sessionLifetime   = 15 * time.Minute
	maxLoginBodyBytes = 1 << 20
	maxPasswordBytes  = 72
)

type User struct {
	ID      string `json:"id"`
	StoreID string `json:"store_id"`
	Name    string `json:"name"`
	Email   string `json:"email"`
	Role    string `json:"role"`
}

type Handler struct {
	db           *sql.DB
	logger       *slog.Logger
	secureCookie bool
	sameSite     http.SameSite
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

const userContextKey = "authenticated_user"
const sessionExpiresAtContextKey = "session_expires_at"

func NewHandler(db *sql.DB, logger *slog.Logger, secureCookie bool, sameSite http.SameSite) *Handler {
	if logger == nil {
		logger = slog.Default()
	}
	return &Handler{db: db, logger: logger, secureCookie: secureCookie, sameSite: sameSite}
}

func (h *Handler) RegisterRoutes(router *gin.RouterGroup) {
	authRoutes := router.Group("/auth")
	authRoutes.GET("/setup", h.SetupStatus)
	authRoutes.POST("/setup", h.SetupOwner)
	authRoutes.POST("/login", h.Login)
	authRoutes.POST("/logout", h.Logout)
	authRoutes.GET("/me", h.RequireAuth(), h.Me)
	authRoutes.GET("/users", h.RequireAuth(), h.RequireOwner(), h.ListUsers)
	authRoutes.POST("/users", h.RequireAuth(), h.RequireOwner(), h.CreateStaff)
}

func (h *Handler) Login(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxLoginBodyBytes)

	var request loginRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		var maxBytesError *http.MaxBytesError
		if errors.As(err, &maxBytesError) {
			writeError(c, http.StatusRequestEntityTooLarge, "REQUEST_TOO_LARGE", "Ukuran request terlalu besar.")
			return
		}
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Request login tidak valid.")
		return
	}

	email := strings.ToLower(strings.TrimSpace(request.Email))
	if email == "" || len(email) > 254 || request.Password == "" || len(request.Password) > maxPasswordBytes {
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Email atau password tidak valid.")
		return
	}

	var user User
	var passwordHash string
	var isActive bool
	err := h.db.QueryRowContext(c.Request.Context(), `
		SELECT id, store_id, name, email, password_hash, role, is_active
		FROM users
		WHERE email = ?
		LIMIT 1
	`, email).Scan(
		&user.ID,
		&user.StoreID,
		&user.Name,
		&user.Email,
		&passwordHash,
		&user.Role,
		&isActive,
	)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && (!isActive || bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(request.Password)) != nil)) {
		writeError(c, http.StatusUnauthorized, "UNAUTHENTICATED", "Email atau password tidak valid.")
		return
	}
	if err != nil {
		h.logDatabaseError("login lookup", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	rawToken := make([]byte, 32)
	if _, err := rand.Read(rawToken); err != nil {
		h.logger.Error("generate session token", "error", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	tokenHash := sha256.Sum256(rawToken)
	expiresAt := time.Now().UTC().Add(sessionLifetime)
	_, err = h.db.ExecContext(c.Request.Context(), `
		INSERT INTO sessions (token_hash, user_id, expires_at)
		VALUES (?, ?, ?)
	`, tokenHash[:], user.ID, expiresAt)
	if err != nil {
		h.logDatabaseError("create session", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	http.SetCookie(c.Writer, &http.Cookie{
		Name:     sessionCookieName,
		Value:    hex.EncodeToString(rawToken),
		Path:     "/",
		HttpOnly: true,
		Secure:   h.secureCookie,
		SameSite: h.sameSite,
		Expires:  expiresAt,
		MaxAge:   int(sessionLifetime.Seconds()),
	})
	c.JSON(http.StatusOK, gin.H{"user": user, "expires_at": expiresAt})
}

func (h *Handler) Logout(c *gin.Context) {
	if cookie, err := c.Request.Cookie(sessionCookieName); err == nil {
		if rawToken, decodeErr := hex.DecodeString(cookie.Value); decodeErr == nil && len(rawToken) == 32 {
			tokenHash := sha256.Sum256(rawToken)
			if _, err := h.db.ExecContext(c.Request.Context(), "DELETE FROM sessions WHERE token_hash = ?", tokenHash[:]); err != nil {
				h.logDatabaseError("delete session", err)
				writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
				return
			}
		}
	}

	http.SetCookie(c.Writer, &http.Cookie{
		Name:     sessionCookieName,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   h.secureCookie,
		SameSite: h.sameSite,
		MaxAge:   -1,
		Expires:  time.Unix(1, 0),
	})
	c.Status(http.StatusNoContent)
}

func (h *Handler) RequireAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		cookie, err := c.Request.Cookie(sessionCookieName)
		if err != nil {
			writeError(c, http.StatusUnauthorized, "UNAUTHENTICATED", "Autentikasi diperlukan.")
			c.Abort()
			return
		}

		rawToken, err := hex.DecodeString(cookie.Value)
		if err != nil || len(rawToken) != 32 {
			writeError(c, http.StatusUnauthorized, "UNAUTHENTICATED", "Autentikasi diperlukan.")
			c.Abort()
			return
		}

		tokenHash := sha256.Sum256(rawToken)
		var user User
		var databaseExpiresAt time.Time
		var sessionAgeMicroseconds int64
		err = h.db.QueryRowContext(c.Request.Context(), `
			SELECT u.id, u.store_id, u.name, u.email, u.role, s.expires_at,
			       TIMESTAMPDIFF(MICROSECOND, s.created_at, CURRENT_TIMESTAMP(6))
			FROM sessions s
			JOIN users u ON u.id = s.user_id
			WHERE s.token_hash = ?
			  AND s.expires_at > UTC_TIMESTAMP(6)
			  AND s.created_at > DATE_SUB(CURRENT_TIMESTAMP(6), INTERVAL 15 MINUTE)
			  AND u.is_active = 1
			LIMIT 1
		`, tokenHash[:]).Scan(
			&user.ID,
			&user.StoreID,
			&user.Name,
			&user.Email,
			&user.Role,
			&databaseExpiresAt,
			&sessionAgeMicroseconds,
		)
		if errors.Is(err, sql.ErrNoRows) {
			writeError(c, http.StatusUnauthorized, "UNAUTHENTICATED", "Autentikasi diperlukan.")
			c.Abort()
			return
		}
		if err != nil {
			h.logDatabaseError("validate session", err)
			writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
			c.Abort()
			return
		}

		sessionExpiresAt := time.Now().UTC().Add(
			sessionLifetime - time.Duration(sessionAgeMicroseconds)*time.Microsecond,
		)
		if databaseExpiresAt.Before(sessionExpiresAt) {
			sessionExpiresAt = databaseExpiresAt
		}
		c.Set(userContextKey, user)
		c.Set(sessionExpiresAtContextKey, sessionExpiresAt)
		c.Next()
	}
}

func (h *Handler) Me(c *gin.Context) {
	user, ok := c.Get(userContextKey)
	if !ok {
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}
	expiresAt, ok := c.Get(sessionExpiresAtContextKey)
	if !ok {
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}
	c.JSON(http.StatusOK, gin.H{"user": user, "expires_at": expiresAt})
}

func UserFromContext(c *gin.Context) (User, bool) {
	value, ok := c.Get(userContextKey)
	if !ok {
		return User{}, false
	}
	user, isUser := value.(User)
	return user, isUser
}

func (h *Handler) logDatabaseError(operation string, err error) {
	h.logger.Error("authentication database operation failed", "operation", operation, "error", err)
}

func writeError(c *gin.Context, status int, code, message string) {
	c.AbortWithStatusJSON(status, gin.H{
		"error": gin.H{
			"code":    code,
			"message": message,
		},
	})
}
