package product

import (
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	sqlmock "github.com/DATA-DOG/go-sqlmock"
	"github.com/GemaSatya/StockWise/internal/auth"
	"github.com/gin-gonic/gin"
	mysqlDriver "github.com/go-sql-driver/mysql"
)

func TestListFiltersAndPaginatesWithinAuthenticatedStore(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	expectAuthenticatedUser(mock, "owner")
	mock.ExpectQuery("SELECT COUNT").
		WithArgs("store-1", "%flanel%", "%flanel%", "%flanel%", "Atasan").
		WillReturnRows(sqlmock.NewRows([]string{"count"}).AddRow(1))
	mock.ExpectQuery("SELECT id, store_id, sku, name, category").
		WithArgs("store-1", "%flanel%", "%flanel%", "%flanel%", "Atasan", 5, 5).
		WillReturnRows(sqlmock.NewRows([]string{
			"id", "store_id", "sku", "name", "category", "cost_price", "selling_price", "stock_qty", "min_stock", "is_archived",
		}).AddRow("product-1", "store-1", "SKU-1", "Kemeja Flanel", "Atasan", 50000, 80000, 4, 8, false))
	mock.ExpectQuery("SELECT DISTINCT category").
		WithArgs("store-1").
		WillReturnRows(sqlmock.NewRows([]string{"category"}).AddRow("Atasan"))

	request := authenticatedRequest(http.MethodGet, "/api/v1/products?q=flanel&category=Atasan&stock_status=low_stock&page=2&page_size=5", "")
	response := httptest.NewRecorder()
	productRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusOK ||
		!strings.Contains(response.Body.String(), `"total":1`) ||
		!strings.Contains(response.Body.String(), `"page":2`) ||
		!strings.Contains(response.Body.String(), `"store_id":"store-1"`) {
		t.Fatalf("unexpected product list response: %d %s", response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestCreateProductRecordsOpeningStockInSameTransaction(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	expectAuthenticatedUser(mock, "owner")
	mock.ExpectBegin()
	mock.ExpectExec("INSERT INTO products").
		WithArgs(sqlmock.AnyArg(), "store-1", "SKU-NEW", "Produk Baru", "Atasan", int64(20000), int64(35000), int64(7), int64(3)).
		WillReturnResult(sqlmock.NewResult(1, 1))
	mock.ExpectExec("INSERT INTO stock_movements").
		WithArgs(sqlmock.AnyArg(), "store-1", sqlmock.AnyArg(), "user-1", int64(7), "Stok awal saat pembuatan produk").
		WillReturnResult(sqlmock.NewResult(1, 1))
	mock.ExpectCommit()

	request := authenticatedRequest(http.MethodPost, "/api/v1/products", `{
		"sku":" sku-new ","name":" Produk Baru ","category":"Atasan",
		"cost_price":20000,"selling_price":35000,"stock_qty":7,"min_stock":3
	}`)
	response := httptest.NewRecorder()
	productRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusCreated ||
		!strings.Contains(response.Body.String(), `"sku":"SKU-NEW"`) ||
		!strings.Contains(response.Body.String(), `"stock_qty":7`) {
		t.Fatalf("unexpected create product response: %d %s", response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestCreateProductRejectsNegativePrice(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	expectAuthenticatedUser(mock, "owner")

	request := authenticatedRequest(http.MethodPost, "/api/v1/products", `{
		"sku":"SKU-1","name":"Produk","category":"Atasan",
		"cost_price":-1,"selling_price":10000,"stock_qty":0,"min_stock":0
	}`)
	response := httptest.NewRecorder()
	productRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusBadRequest {
		t.Fatalf("expected status %d, got %d: %s", http.StatusBadRequest, response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestCreateProductMapsDuplicateSKUToConflict(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	expectAuthenticatedUser(mock, "owner")
	mock.ExpectBegin()
	mock.ExpectExec("INSERT INTO products").
		WillReturnError(&mysqlDriver.MySQLError{Number: 1062, Message: "duplicate key"})
	mock.ExpectRollback()

	request := authenticatedRequest(http.MethodPost, "/api/v1/products", `{
		"sku":"SKU-1","name":"Produk","category":"Atasan",
		"cost_price":0,"selling_price":10000,"stock_qty":0,"min_stock":0
	}`)
	response := httptest.NewRecorder()
	productRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusConflict || !strings.Contains(response.Body.String(), "SKU_ALREADY_EXISTS") {
		t.Fatalf("expected duplicate SKU conflict, got %d: %s", response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestGetProductDoesNotExposeAnotherStoresProduct(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	expectAuthenticatedUser(mock, "staff")
	mock.ExpectQuery("SELECT id, store_id, sku, name, category").
		WithArgs("product-other-store", "store-1").
		WillReturnError(sql.ErrNoRows)

	request := authenticatedRequest(http.MethodGet, "/api/v1/products/product-other-store", "")
	response := httptest.NewRecorder()
	productRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusNotFound {
		t.Fatalf("expected status %d, got %d: %s", http.StatusNotFound, response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestStaffCannotCreateProduct(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	expectAuthenticatedUser(mock, "staff")

	request := authenticatedRequest(http.MethodPost, "/api/v1/products", `{"sku":"SKU-1"}`)
	response := httptest.NewRecorder()
	productRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusForbidden {
		t.Fatalf("expected status %d, got %d: %s", http.StatusForbidden, response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestUpdateProductCannotChangeStockQuantity(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	expectAuthenticatedUser(mock, "owner")
	mock.ExpectBegin()
	mock.ExpectQuery("SELECT id, store_id, sku, name, category").
		WithArgs("product-1", "store-1").
		WillReturnRows(sqlmock.NewRows([]string{
			"id", "store_id", "sku", "name", "category", "cost_price", "selling_price", "stock_qty", "min_stock", "is_archived",
		}).AddRow("product-1", "store-1", "SKU-1", "Produk Lama", "Atasan", 10000, 20000, 9, 2, false))
	mock.ExpectExec("UPDATE products SET").
		WithArgs("SKU-1", "Produk Baru", "Atasan", int64(10000), int64(25000), int64(2), "product-1", "store-1").
		WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()

	request := authenticatedRequest(http.MethodPatch, "/api/v1/products/product-1", `{"name":"Produk Baru","selling_price":25000}`)
	response := httptest.NewRecorder()
	productRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusOK ||
		!strings.Contains(response.Body.String(), `"name":"Produk Baru"`) ||
		!strings.Contains(response.Body.String(), `"stock_qty":9`) {
		t.Fatalf("unexpected product update response: %d %s", response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestUpdateProductRejectsStockQuantityField(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	expectAuthenticatedUser(mock, "owner")

	request := authenticatedRequest(http.MethodPatch, "/api/v1/products/product-1", `{"stock_qty":3}`)
	response := httptest.NewRecorder()
	productRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusBadRequest {
		t.Fatalf("expected status %d, got %d: %s", http.StatusBadRequest, response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestArchiveProductIsStoreScoped(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	expectAuthenticatedUser(mock, "owner")
	mock.ExpectExec("UPDATE products SET is_archived").
		WithArgs("product-1", "store-1").
		WillReturnResult(sqlmock.NewResult(0, 1))

	request := authenticatedRequest(http.MethodPost, "/api/v1/products/product-1/archive", "")
	response := httptest.NewRecorder()
	productRouter(db).ServeHTTP(response, request)

	if response.Code != http.StatusNoContent {
		t.Fatalf("expected status %d, got %d: %s", http.StatusNoContent, response.Code, response.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func newMockDB(t *testing.T) (*sql.DB, sqlmock.Sqlmock) {
	t.Helper()
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		db.Close()
	})
	return db, mock
}

func expectAuthenticatedUser(mock sqlmock.Sqlmock, role string) {
	rawToken := []byte("01234567890123456789012345678901")
	tokenHash := sha256.Sum256(rawToken)
	mock.ExpectQuery("SELECT u.id, u.store_id, u.name, u.email, u.role").
		WithArgs(tokenHash[:]).
		WillReturnRows(sqlmock.NewRows([]string{
			"id", "store_id", "name", "email", "role", "expires_at", "session_age_microseconds",
		}).AddRow("user-1", "store-1", "Test User", "user@example.com", role, time.Now().UTC().Add(10*time.Minute), int64(5*time.Minute/time.Microsecond)))
}

func authenticatedRequest(method, path, body string) *http.Request {
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	if body != "" {
		request.Header.Set("Content-Type", "application/json")
	}
	rawToken := []byte("01234567890123456789012345678901")
	request.AddCookie(&http.Cookie{Name: "stockwise_session", Value: hex.EncodeToString(rawToken)})
	return request
}

func productRouter(db *sql.DB) *gin.Engine {
	router := gin.New()
	api := router.Group("/api/v1")
	authHandler := auth.NewHandler(db, slog.New(slog.NewTextHandler(io.Discard, nil)), false, http.SameSiteLaxMode)
	NewHandler(db, slog.New(slog.NewTextHandler(io.Discard, nil))).RegisterRoutes(api, authHandler)
	return router
}
