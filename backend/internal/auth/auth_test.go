package auth

import (
	"crypto/sha256"
	"database/sql"
	"database/sql/driver"
	"encoding/hex"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	sqlmock "github.com/DATA-DOG/go-sqlmock"
	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
)

func TestLoginCreatesHttpOnlyServerSideSession(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	passwordHash, err := bcrypt.GenerateFromPassword([]byte("correct-password"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}

	mock.ExpectQuery("SELECT id, store_id, name, email, password_hash, role, is_active").
		WithArgs("owner@example.com").
		WillReturnRows(sqlmock.NewRows([]string{
			"id", "store_id", "name", "email", "password_hash", "role", "is_active",
		}).AddRow("user-1", "store-1", "Owner", "owner@example.com", string(passwordHash), "owner", true))

	mock.ExpectExec("INSERT INTO sessions").
		WithArgs(sqlmock.AnyArg(), "user-1", sqlmock.AnyArg()).
		WillReturnResult(sqlmock.NewResult(0, 1))

	router := authRouter(db)
	request := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", strings.NewReader(
		`{"email":" OWNER@example.com ","password":"correct-password"}`,
	))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("expected status %d, got %d: %s", http.StatusOK, response.Code, response.Body.String())
	}
	if strings.Contains(response.Body.String(), "password_hash") || strings.Contains(response.Body.String(), string(passwordHash)) {
		t.Fatal("login response exposed password data")
	}

	cookies := response.Result().Cookies()
	if len(cookies) != 1 {
		t.Fatalf("expected one session cookie, got %d", len(cookies))
	}
	cookie := cookies[0]
	if cookie.Name != sessionCookieName || !cookie.HttpOnly || cookie.SameSite != http.SameSiteLaxMode {
		t.Fatalf("session cookie missing required attributes: %+v", cookie)
	}
	if cookie.Secure {
		t.Fatal("development session cookie should not require HTTPS")
	}
	if cookie.MaxAge != int(sessionLifetime.Seconds()) {
		t.Fatalf("expected session cookie lifetime of %d seconds, got %d", int(sessionLifetime.Seconds()), cookie.MaxAge)
	}

	rawToken, err := hex.DecodeString(cookie.Value)
	if err != nil || len(rawToken) != 32 {
		t.Fatalf("session cookie does not contain a valid token: %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestLoginUsesGenericUnauthorizedResponseForUnknownEmail(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	mock.ExpectQuery("SELECT id, store_id, name, email, password_hash, role, is_active").
		WithArgs("missing@example.com").
		WillReturnError(sql.ErrNoRows)

	router := authRouter(db)
	request := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", strings.NewReader(
		`{"email":"missing@example.com","password":"correct-password"}`,
	))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusUnauthorized {
		t.Fatalf("expected status %d, got %d", http.StatusUnauthorized, response.Code)
	}
	if !strings.Contains(response.Body.String(), "Email atau password tidak valid.") {
		t.Fatalf("unexpected login error response: %s", response.Body.String())
	}
	if len(response.Result().Cookies()) != 0 {
		t.Fatal("failed login unexpectedly set a session cookie")
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestLoginRejectsInactiveUser(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	passwordHash, err := bcrypt.GenerateFromPassword([]byte("correct-password"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	mock.ExpectQuery("SELECT id, store_id, name, email, password_hash, role, is_active").
		WithArgs("owner@example.com").
		WillReturnRows(sqlmock.NewRows([]string{
			"id", "store_id", "name", "email", "password_hash", "role", "is_active",
		}).AddRow("user-1", "store-1", "Owner", "owner@example.com", string(passwordHash), "owner", false))

	router := authRouter(db)
	request := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", strings.NewReader(
		`{"email":"owner@example.com","password":"correct-password"}`,
	))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusUnauthorized {
		t.Fatalf("expected status %d, got %d", http.StatusUnauthorized, response.Code)
	}
	if len(response.Result().Cookies()) != 0 {
		t.Fatal("inactive user unexpectedly received a session cookie")
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestMeReturnsCurrentSessionUser(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	rawToken := []byte("01234567890123456789012345678901")
	tokenHash := sha256.Sum256(rawToken)
	expiresAt := time.Now().UTC().Add(10 * time.Minute)
	mock.ExpectQuery("SELECT u.id, u.store_id, u.name, u.email, u.role").
		WithArgs(tokenHash[:]).
		WillReturnRows(sqlmock.NewRows([]string{
			"id", "store_id", "name", "email", "role", "expires_at", "session_age_microseconds",
		}).AddRow("user-1", "store-1", "Owner", "owner@example.com", "owner", expiresAt, int64(5*time.Minute/time.Microsecond)))

	router := authRouter(db)
	request := httptest.NewRequest(http.MethodGet, "/api/v1/auth/me", nil)
	request.AddCookie(&http.Cookie{
		Name:  sessionCookieName,
		Value: hex.EncodeToString(rawToken),
	})
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("expected status %d, got %d: %s", http.StatusOK, response.Code, response.Body.String())
	}
	if !strings.Contains(response.Body.String(), `"store_id":"store-1"`) ||
		strings.Contains(response.Body.String(), "password_hash") ||
		!strings.Contains(response.Body.String(), `"expires_at"`) {
		t.Fatalf("unexpected current-user response: %s", response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestExpiredSessionIsRejected(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	rawToken := []byte("01234567890123456789012345678901")
	tokenHash := sha256.Sum256(rawToken)
	mock.ExpectQuery("(?s)SELECT.*created_at > DATE_SUB\\(CURRENT_TIMESTAMP\\(6\\), INTERVAL 15 MINUTE\\)").
		WithArgs(tokenHash[:]).
		WillReturnError(sql.ErrNoRows)

	request := httptest.NewRequest(http.MethodGet, "/api/v1/auth/me", nil)
	request.AddCookie(&http.Cookie{Name: sessionCookieName, Value: hex.EncodeToString(rawToken)})
	response := httptest.NewRecorder()
	authRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusUnauthorized {
		t.Fatalf("expected expired session status %d, got %d: %s", http.StatusUnauthorized, response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestLogoutRevokesSessionAndClearsCookie(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	rawToken := []byte("01234567890123456789012345678901")
	tokenHash := sha256.Sum256(rawToken)
	mock.ExpectExec("DELETE FROM sessions WHERE token_hash = ?").
		WithArgs(tokenHash[:]).
		WillReturnResult(sqlmock.NewResult(0, 1))

	router := authRouter(db)
	request := httptest.NewRequest(http.MethodPost, "/api/v1/auth/logout", nil)
	request.AddCookie(&http.Cookie{
		Name:  sessionCookieName,
		Value: hex.EncodeToString(rawToken),
	})
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusNoContent {
		t.Fatalf("expected status %d, got %d", http.StatusNoContent, response.Code)
	}
	cookies := response.Result().Cookies()
	if len(cookies) != 1 || cookies[0].MaxAge >= 0 {
		t.Fatalf("expected expired session cookie, got %+v", cookies)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestSetupStatusRequiresInitialOwnerWhenNoUsersExist(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	mock.ExpectQuery("SELECT EXISTS").
		WillReturnRows(sqlmock.NewRows([]string{"EXISTS"}).AddRow(false))

	router := authRouter(db)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/v1/auth/setup", nil))

	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), `"setup_required":true`) {
		t.Fatalf("unexpected setup status response: %d %s", response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestSetupOwnerCreatesStoreAndFirstOwner(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	mock.ExpectQuery("SELECT GET_LOCK").
		WithArgs(initialOwnerLockName, 5).
		WillReturnRows(sqlmock.NewRows([]string{"GET_LOCK"}).AddRow(1))
	mock.ExpectQuery("SELECT COUNT").
		WillReturnRows(sqlmock.NewRows([]string{"COUNT"}).AddRow(0))
	mock.ExpectBegin()
	mock.ExpectExec("INSERT INTO stores").
		WithArgs(sqlmock.AnyArg(), "Toko Berkah").
		WillReturnResult(sqlmock.NewResult(1, 1))
	mock.ExpectExec("INSERT INTO users").
		WithArgs(sqlmock.AnyArg(), sqlmock.AnyArg(), "Rina Kartika", "rina@example.com", passwordHashMatcher{password: "correct-password"}).
		WillReturnResult(sqlmock.NewResult(1, 1))
	mock.ExpectCommit()
	mock.ExpectQuery("SELECT RELEASE_LOCK").
		WithArgs(initialOwnerLockName).
		WillReturnRows(sqlmock.NewRows([]string{"RELEASE_LOCK"}).AddRow(1))

	request := httptest.NewRequest(http.MethodPost, "/api/v1/auth/setup", strings.NewReader(
		`{"store_name":"Toko Berkah","name":" Rina Kartika ","email":"RINA@example.com","password":"correct-password"}`,
	))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	authRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusCreated {
		t.Fatalf("expected status %d, got %d: %s", http.StatusCreated, response.Code, response.Body.String())
	}
	if !strings.Contains(response.Body.String(), `"role":"owner"`) ||
		!strings.Contains(response.Body.String(), `"email":"rina@example.com"`) ||
		strings.Contains(response.Body.String(), "password_hash") {
		t.Fatalf("unexpected initial owner response: %s", response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestSetupOwnerCannotBeRepeated(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	mock.ExpectQuery("SELECT GET_LOCK").
		WithArgs(initialOwnerLockName, 5).
		WillReturnRows(sqlmock.NewRows([]string{"GET_LOCK"}).AddRow(1))
	mock.ExpectQuery("SELECT COUNT").
		WillReturnRows(sqlmock.NewRows([]string{"COUNT"}).AddRow(1))
	mock.ExpectQuery("SELECT RELEASE_LOCK").
		WithArgs(initialOwnerLockName).
		WillReturnRows(sqlmock.NewRows([]string{"RELEASE_LOCK"}).AddRow(1))

	request := httptest.NewRequest(http.MethodPost, "/api/v1/auth/setup", strings.NewReader(
		`{"store_name":"Toko Baru","name":"Owner Baru","email":"new@example.com","password":"correct-password"}`,
	))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	authRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusConflict {
		t.Fatalf("expected status %d, got %d: %s", http.StatusConflict, response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestCreateStaffRequiresOwnerRole(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	rawToken := []byte("01234567890123456789012345678901")
	tokenHash := sha256.Sum256(rawToken)
	mock.ExpectQuery("SELECT u.id, u.store_id, u.name, u.email, u.role").
		WithArgs(tokenHash[:]).
		WillReturnRows(sqlmock.NewRows([]string{
			"id", "store_id", "name", "email", "role", "expires_at", "session_age_microseconds",
		}).AddRow("staff-1", "store-1", "Staff", "staff@example.com", "staff", time.Now().UTC().Add(10*time.Minute), int64(5*time.Minute/time.Microsecond)))

	request := httptest.NewRequest(http.MethodPost, "/api/v1/auth/users", strings.NewReader(
		`{"name":"Staff Baru","email":"new@example.com","password":"correct-password"}`,
	))
	request.Header.Set("Content-Type", "application/json")
	request.AddCookie(&http.Cookie{Name: sessionCookieName, Value: hex.EncodeToString(rawToken)})
	response := httptest.NewRecorder()
	authRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusForbidden {
		t.Fatalf("expected status %d, got %d: %s", http.StatusForbidden, response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestOwnerCanCreateStaffAccount(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	rawToken := []byte("01234567890123456789012345678901")
	tokenHash := sha256.Sum256(rawToken)
	mock.ExpectQuery("SELECT u.id, u.store_id, u.name, u.email, u.role").
		WithArgs(tokenHash[:]).
		WillReturnRows(sqlmock.NewRows([]string{
			"id", "store_id", "name", "email", "role", "expires_at", "session_age_microseconds",
		}).AddRow("owner-1", "store-1", "Owner", "owner@example.com", "owner", time.Now().UTC().Add(10*time.Minute), int64(5*time.Minute/time.Microsecond)))
	mock.ExpectExec("INSERT INTO users").
		WithArgs(sqlmock.AnyArg(), "store-1", "Staff Baru", "staff@example.com", passwordHashMatcher{password: "correct-password"}).
		WillReturnResult(sqlmock.NewResult(1, 1))

	request := httptest.NewRequest(http.MethodPost, "/api/v1/auth/users", strings.NewReader(
		`{"name":" Staff Baru ","email":"STAFF@example.com","password":"correct-password"}`,
	))
	request.Header.Set("Content-Type", "application/json")
	request.AddCookie(&http.Cookie{Name: sessionCookieName, Value: hex.EncodeToString(rawToken)})
	response := httptest.NewRecorder()
	authRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusCreated ||
		!strings.Contains(response.Body.String(), `"role":"staff"`) ||
		!strings.Contains(response.Body.String(), `"email":"staff@example.com"`) {
		t.Fatalf("unexpected staff creation response: %d %s", response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func authRouter(db *sql.DB) *gin.Engine {
	router := gin.New()
	handler := NewHandler(db, slog.New(slog.NewTextHandler(io.Discard, nil)), false, http.SameSiteLaxMode)
	handler.RegisterRoutes(router.Group("/api/v1"))
	return router
}

type passwordHashMatcher struct {
	password string
}

func (matcher passwordHashMatcher) Match(value driver.Value) bool {
	hash, ok := value.(string)
	return ok && bcrypt.CompareHashAndPassword([]byte(hash), []byte(matcher.password)) == nil
}
