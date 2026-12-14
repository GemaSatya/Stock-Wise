package auth

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"net/mail"
	"strings"
	"time"

	"github.com/GemaSatya/StockWise/internal/id"
	"github.com/gin-gonic/gin"
	mysqlDriver "github.com/go-sql-driver/mysql"
	"golang.org/x/crypto/bcrypt"
)

const initialOwnerLockName = "stockwise_initial_owner"

type setupOwnerRequest struct {
	StoreName string `json:"store_name"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	Password  string `json:"password"`
}

type createStaffRequest struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

type ManagedUser struct {
	ID       string `json:"id"`
	StoreID  string `json:"store_id"`
	Name     string `json:"name"`
	Email    string `json:"email"`
	Role     string `json:"role"`
	IsActive bool   `json:"is_active"`
}

func (h *Handler) SetupStatus(c *gin.Context) {
	var hasUsers bool
	if err := h.db.QueryRowContext(
		c.Request.Context(),
		"SELECT EXISTS (SELECT 1 FROM users)",
	).Scan(&hasUsers); err != nil {
		h.logDatabaseError("check initial owner setup", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	c.JSON(http.StatusOK, gin.H{"setup_required": !hasUsers})
}

func (h *Handler) SetupOwner(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxLoginBodyBytes)

	var request setupOwnerRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		var maxBytesError *http.MaxBytesError
		if errors.As(err, &maxBytesError) {
			writeError(c, http.StatusRequestEntityTooLarge, "REQUEST_TOO_LARGE", "Ukuran request terlalu besar.")
			return
		}
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Request pembuatan Owner tidak valid.")
		return
	}

	storeName := strings.TrimSpace(request.StoreName)
	name, email, valid := validateAccount(request.Name, request.Email, request.Password)
	if !valid || storeName == "" || len(storeName) > 150 {
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Nama toko, nama, email, atau kata sandi tidak valid.")
		return
	}

	conn, err := h.db.Conn(c.Request.Context())
	if err != nil {
		h.logDatabaseError("open initial owner connection", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}
	defer conn.Close()

	var lockAcquired sql.NullInt64
	if err := conn.QueryRowContext(
		c.Request.Context(),
		"SELECT GET_LOCK(?, ?)",
		initialOwnerLockName,
		5,
	).Scan(&lockAcquired); err != nil {
		h.logDatabaseError("acquire initial owner lock", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}
	if !lockAcquired.Valid || lockAcquired.Int64 != 1 {
		writeError(c, http.StatusConflict, "SETUP_IN_PROGRESS", "Pembuatan akun Owner sedang berlangsung. Coba lagi.")
		return
	}
	defer h.releaseInitialOwnerLock(conn)

	var userCount int
	if err := conn.QueryRowContext(
		c.Request.Context(),
		"SELECT COUNT(*) FROM users",
	).Scan(&userCount); err != nil {
		h.logDatabaseError("check existing users before setup", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}
	if userCount > 0 {
		writeError(c, http.StatusConflict, "SETUP_ALREADY_COMPLETED", "Akun Owner awal sudah dibuat.")
		return
	}

	passwordHash, err := bcrypt.GenerateFromPassword([]byte(request.Password), bcrypt.DefaultCost)
	if err != nil {
		h.logger.Error("hash initial owner password", "error", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}
	storeID, err := id.NewUUID()
	if err != nil {
		h.logger.Error("generate initial store ID", "error", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}
	userID, err := id.NewUUID()
	if err != nil {
		h.logger.Error("generate initial owner ID", "error", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	tx, err := conn.BeginTx(c.Request.Context(), nil)
	if err != nil {
		h.logDatabaseError("begin initial owner setup", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}
	defer tx.Rollback()

	if _, err := tx.ExecContext(
		c.Request.Context(),
		"INSERT INTO stores (id, name) VALUES (?, ?)",
		storeID,
		storeName,
	); err != nil {
		h.logDatabaseError("create initial store", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}
	if _, err := tx.ExecContext(
		c.Request.Context(),
		"INSERT INTO users (id, store_id, name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, 'owner', 1)",
		userID,
		storeID,
		name,
		email,
		string(passwordHash),
	); err != nil {
		h.writeAccountDatabaseError(c, "create initial owner", err)
		return
	}
	if err := tx.Commit(); err != nil {
		h.logDatabaseError("commit initial owner setup", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"user": User{
			ID:      userID,
			StoreID: storeID,
			Name:    name,
			Email:   email,
			Role:    "owner",
		},
	})
}

func (h *Handler) CreateStaff(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxLoginBodyBytes)

	var request createStaffRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		var maxBytesError *http.MaxBytesError
		if errors.As(err, &maxBytesError) {
			writeError(c, http.StatusRequestEntityTooLarge, "REQUEST_TOO_LARGE", "Ukuran request terlalu besar.")
			return
		}
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Request pembuatan staff tidak valid.")
		return
	}

	name, email, valid := validateAccount(request.Name, request.Email, request.Password)
	if !valid {
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Nama, email, atau kata sandi tidak valid.")
		return
	}
	passwordHash, err := bcrypt.GenerateFromPassword([]byte(request.Password), bcrypt.DefaultCost)
	if err != nil {
		h.logger.Error("hash staff password", "error", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	owner, ok := UserFromContext(c)
	if !ok {
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}
	userID, err := id.NewUUID()
	if err != nil {
		h.logger.Error("generate staff ID", "error", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	_, err = h.db.ExecContext(
		c.Request.Context(),
		"INSERT INTO users (id, store_id, name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, 'staff', 1)",
		userID,
		owner.StoreID,
		name,
		email,
		string(passwordHash),
	)
	if err != nil {
		h.writeAccountDatabaseError(c, "create staff", err)
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"user": ManagedUser{
			ID:       userID,
			StoreID:  owner.StoreID,
			Name:     name,
			Email:    email,
			Role:     "staff",
			IsActive: true,
		},
	})
}

func (h *Handler) ListUsers(c *gin.Context) {
	owner, ok := UserFromContext(c)
	if !ok {
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	rows, err := h.db.QueryContext(
		c.Request.Context(),
		"SELECT id, store_id, name, email, role, is_active FROM users WHERE store_id = ? ORDER BY created_at ASC",
		owner.StoreID,
	)
	if err != nil {
		h.logDatabaseError("list store users", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}
	defer rows.Close()

	users := make([]ManagedUser, 0)
	for rows.Next() {
		var user ManagedUser
		if err := rows.Scan(&user.ID, &user.StoreID, &user.Name, &user.Email, &user.Role, &user.IsActive); err != nil {
			h.logDatabaseError("scan store users", err)
			writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
			return
		}
		users = append(users, user)
	}
	if err := rows.Err(); err != nil {
		h.logDatabaseError("read store users", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	c.JSON(http.StatusOK, gin.H{"users": users})
}

func (h *Handler) RequireOwner() gin.HandlerFunc {
	return func(c *gin.Context) {
		user, ok := UserFromContext(c)
		if !ok {
			writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
			c.Abort()
			return
		}
		if user.Role != "owner" {
			writeError(c, http.StatusForbidden, "FORBIDDEN", "Hanya Owner yang dapat mengelola pengguna.")
			c.Abort()
			return
		}
		c.Next()
	}
}

func (h *Handler) releaseInitialOwnerLock(conn *sql.Conn) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()

	var released sql.NullInt64
	if err := conn.QueryRowContext(ctx, "SELECT RELEASE_LOCK(?)", initialOwnerLockName).Scan(&released); err != nil {
		h.logger.Error("release initial owner lock", "error", err)
	}
}

func (h *Handler) writeAccountDatabaseError(c *gin.Context, operation string, err error) {
	var mysqlError *mysqlDriver.MySQLError
	if errors.As(err, &mysqlError) && mysqlError.Number == 1062 {
		writeError(c, http.StatusConflict, "EMAIL_ALREADY_EXISTS", "Email sudah digunakan.")
		return
	}
	h.logDatabaseError(operation, err)
	writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
}

func validateAccount(name, email, password string) (string, string, bool) {
	name = strings.TrimSpace(name)
	email = strings.ToLower(strings.TrimSpace(email))
	parsedEmail, err := mail.ParseAddress(email)
	if name == "" || len(name) > 150 ||
		email == "" || len(email) > 254 || err != nil || parsedEmail.Address != email ||
		len(password) < 8 || len(password) > maxPasswordBytes {
		return "", "", false
	}
	return name, email, true
}
