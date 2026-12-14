package product

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"math"
	"net/http"
	"strconv"
	"strings"

	"github.com/GemaSatya/StockWise/internal/auth"
	"github.com/GemaSatya/StockWise/internal/id"
	"github.com/gin-gonic/gin"
	mysqlDriver "github.com/go-sql-driver/mysql"
)

const (
	defaultPageSize          = 20
	maxPageSize              = 100
	maxPage                  = 1000000
	maxSafeJSONInteger int64 = 1<<53 - 1
)

type Product struct {
	ID           string `json:"id"`
	StoreID      string `json:"store_id"`
	SKU          string `json:"sku"`
	Name         string `json:"name"`
	Category     string `json:"category"`
	CostPrice    int64  `json:"cost_price"`
	SellingPrice int64  `json:"selling_price"`
	StockQty     int64  `json:"stock_qty"`
	MinStock     int64  `json:"min_stock"`
	IsArchived   bool   `json:"is_archived"`
}

type listResponse struct {
	Products   []Product `json:"products"`
	Categories []string  `json:"categories"`
	Page       int       `json:"page"`
	PageSize   int       `json:"page_size"`
	Total      int       `json:"total"`
}

type createRequest struct {
	SKU          string `json:"sku"`
	Name         string `json:"name"`
	Category     string `json:"category"`
	CostPrice    *int64 `json:"cost_price"`
	SellingPrice *int64 `json:"selling_price"`
	StockQty     *int64 `json:"stock_qty"`
	MinStock     *int64 `json:"min_stock"`
}

type updateRequest struct {
	SKU          *string `json:"sku"`
	Name         *string `json:"name"`
	Category     *string `json:"category"`
	CostPrice    *int64  `json:"cost_price"`
	SellingPrice *int64  `json:"selling_price"`
	MinStock     *int64  `json:"min_stock"`
}

type Handler struct {
	db     *sql.DB
	logger *slog.Logger
}

func NewHandler(db *sql.DB, logger *slog.Logger) *Handler {
	if logger == nil {
		logger = slog.Default()
	}
	return &Handler{db: db, logger: logger}
}

func (h *Handler) RegisterRoutes(api *gin.RouterGroup, authHandler *auth.Handler) {
	products := api.Group("/products")
	products.Use(authHandler.RequireAuth())
	products.GET("", h.List)
	products.GET("/:id", h.Get)
	products.POST("", authHandler.RequireOwner(), h.Create)
	products.PATCH("/:id", authHandler.RequireOwner(), h.Update)
	products.POST("/:id/archive", authHandler.RequireOwner(), h.Archive)
}

func (h *Handler) List(c *gin.Context) {
	user, ok := auth.UserFromContext(c)
	if !ok {
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	page, pageSize, valid := parsePagination(c)
	if !valid {
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Parameter pagination tidak valid.")
		return
	}
	search := strings.TrimSpace(c.Query("q"))
	category := strings.TrimSpace(c.Query("category"))
	stockStatus := strings.TrimSpace(c.Query("stock_status"))
	if len(search) > 100 || len(category) > 100 ||
		(stockStatus != "" && stockStatus != "out_of_stock" && stockStatus != "low_stock" && stockStatus != "healthy") {
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Filter produk tidak valid.")
		return
	}

	conditions := []string{"store_id = ?", "is_archived = 0"}
	args := []any{user.StoreID}
	if search != "" {
		conditions = append(conditions, "(sku LIKE ? OR name LIKE ? OR category LIKE ?)")
		pattern := "%" + search + "%"
		args = append(args, pattern, pattern, pattern)
	}
	if category != "" {
		conditions = append(conditions, "category = ?")
		args = append(args, category)
	}
	switch stockStatus {
	case "out_of_stock":
		conditions = append(conditions, "stock_qty = 0")
	case "low_stock":
		conditions = append(conditions, "stock_qty > 0 AND stock_qty <= min_stock")
	case "healthy":
		conditions = append(conditions, "stock_qty > min_stock")
	}
	where := strings.Join(conditions, " AND ")

	var total int
	if err := h.db.QueryRowContext(
		c.Request.Context(),
		"SELECT COUNT(*) FROM products WHERE "+where,
		args...,
	).Scan(&total); err != nil {
		h.databaseError(c, "count products", err)
		return
	}

	listArgs := append(append([]any{}, args...), pageSize, (page-1)*pageSize)
	rows, err := h.db.QueryContext(
		c.Request.Context(),
		"SELECT id, store_id, sku, name, category, cost_price, selling_price, stock_qty, min_stock, is_archived "+
			"FROM products WHERE "+where+" ORDER BY name ASC, sku ASC LIMIT ? OFFSET ?",
		listArgs...,
	)
	if err != nil {
		h.databaseError(c, "list products", err)
		return
	}
	defer rows.Close()

	products := make([]Product, 0)
	for rows.Next() {
		var item Product
		if err := rows.Scan(
			&item.ID,
			&item.StoreID,
			&item.SKU,
			&item.Name,
			&item.Category,
			&item.CostPrice,
			&item.SellingPrice,
			&item.StockQty,
			&item.MinStock,
			&item.IsArchived,
		); err != nil {
			h.databaseError(c, "scan product list", err)
			return
		}
		products = append(products, item)
	}
	if err := rows.Err(); err != nil {
		h.databaseError(c, "read product list", err)
		return
	}

	categoryRows, err := h.db.QueryContext(
		c.Request.Context(),
		"SELECT DISTINCT category FROM products WHERE store_id = ? AND is_archived = 0 ORDER BY category ASC",
		user.StoreID,
	)
	if err != nil {
		h.databaseError(c, "list product categories", err)
		return
	}
	defer categoryRows.Close()

	categories := make([]string, 0)
	for categoryRows.Next() {
		var value string
		if err := categoryRows.Scan(&value); err != nil {
			h.databaseError(c, "scan product category", err)
			return
		}
		categories = append(categories, value)
	}
	if err := categoryRows.Err(); err != nil {
		h.databaseError(c, "read product categories", err)
		return
	}

	c.JSON(http.StatusOK, listResponse{
		Products:   products,
		Categories: categories,
		Page:       page,
		PageSize:   pageSize,
		Total:      total,
	})
}

func (h *Handler) Get(c *gin.Context) {
	user, ok := auth.UserFromContext(c)
	if !ok {
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	product, err := scanProduct(h.db.QueryRowContext(
		c.Request.Context(),
		"SELECT id, store_id, sku, name, category, cost_price, selling_price, stock_qty, min_stock, is_archived "+
			"FROM products WHERE id = ? AND store_id = ? AND is_archived = 0",
		c.Param("id"),
		user.StoreID,
	))
	if errors.Is(err, sql.ErrNoRows) {
		writeError(c, http.StatusNotFound, "NOT_FOUND", "Produk tidak ditemukan.")
		return
	}
	if err != nil {
		h.databaseError(c, "get product", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"product": product})
}

func (h *Handler) Create(c *gin.Context) {
	user, ok := auth.UserFromContext(c)
	if !ok {
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	var request createRequest
	if !bindJSON(c, &request) {
		return
	}
	if request.CostPrice == nil || request.SellingPrice == nil ||
		request.StockQty == nil || request.MinStock == nil {
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Data produk tidak lengkap.")
		return
	}
	product, valid := validateProduct(Product{
		SKU:          request.SKU,
		Name:         request.Name,
		Category:     request.Category,
		CostPrice:    *request.CostPrice,
		SellingPrice: *request.SellingPrice,
		StockQty:     *request.StockQty,
		MinStock:     *request.MinStock,
	})
	if !valid {
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Data produk tidak valid.")
		return
	}

	productID, err := id.NewUUID()
	if err != nil {
		h.logger.Error("generate product ID", "error", err)
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}
	product.ID = productID
	product.StoreID = user.StoreID

	tx, err := h.db.BeginTx(c.Request.Context(), nil)
	if err != nil {
		h.databaseError(c, "begin product creation", err)
		return
	}
	defer tx.Rollback()

	_, err = tx.ExecContext(
		c.Request.Context(),
		"INSERT INTO products (id, store_id, sku, name, category, cost_price, selling_price, stock_qty, min_stock) "+
			"VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
		product.ID,
		product.StoreID,
		product.SKU,
		product.Name,
		product.Category,
		product.CostPrice,
		product.SellingPrice,
		product.StockQty,
		product.MinStock,
	)
	if err != nil {
		h.writeDatabaseError(c, "create product", err)
		return
	}

	if product.StockQty > 0 {
		movementID, err := id.NewUUID()
		if err != nil {
			h.logger.Error("generate opening stock movement ID", "error", err)
			writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
			return
		}
		_, err = tx.ExecContext(
			c.Request.Context(),
			"INSERT INTO stock_movements (id, store_id, product_id, user_id, movement_type, quantity_change, reason) "+
				"VALUES (?, ?, ?, ?, 'opening', ?, ?)",
			movementID,
			product.StoreID,
			product.ID,
			user.ID,
			product.StockQty,
			"Stok awal saat pembuatan produk",
		)
		if err != nil {
			h.databaseError(c, "record opening stock", err)
			return
		}
	}
	if err := tx.Commit(); err != nil {
		h.databaseError(c, "commit product creation", err)
		return
	}

	c.JSON(http.StatusCreated, gin.H{"product": product})
}

func (h *Handler) Update(c *gin.Context) {
	user, ok := auth.UserFromContext(c)
	if !ok {
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	var request updateRequest
	if !bindJSON(c, &request) {
		return
	}
	if request.SKU == nil && request.Name == nil && request.Category == nil &&
		request.CostPrice == nil && request.SellingPrice == nil && request.MinStock == nil {
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Minimal satu field produk harus diubah.")
		return
	}

	tx, err := h.db.BeginTx(c.Request.Context(), nil)
	if err != nil {
		h.databaseError(c, "begin product update", err)
		return
	}
	defer tx.Rollback()

	product, err := scanProduct(tx.QueryRowContext(
		c.Request.Context(),
		"SELECT id, store_id, sku, name, category, cost_price, selling_price, stock_qty, min_stock, is_archived "+
			"FROM products WHERE id = ? AND store_id = ? AND is_archived = 0 FOR UPDATE",
		c.Param("id"),
		user.StoreID,
	))
	if errors.Is(err, sql.ErrNoRows) {
		writeError(c, http.StatusNotFound, "NOT_FOUND", "Produk tidak ditemukan.")
		return
	}
	if err != nil {
		h.databaseError(c, "load product for update", err)
		return
	}

	if request.SKU != nil {
		product.SKU = *request.SKU
	}
	if request.Name != nil {
		product.Name = *request.Name
	}
	if request.Category != nil {
		product.Category = *request.Category
	}
	if request.CostPrice != nil {
		product.CostPrice = *request.CostPrice
	}
	if request.SellingPrice != nil {
		product.SellingPrice = *request.SellingPrice
	}
	if request.MinStock != nil {
		product.MinStock = *request.MinStock
	}
	product, valid := validateProduct(product)
	if !valid {
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Data produk tidak valid.")
		return
	}

	_, err = tx.ExecContext(
		c.Request.Context(),
		"UPDATE products SET sku = ?, name = ?, category = ?, cost_price = ?, selling_price = ?, min_stock = ? "+
			"WHERE id = ? AND store_id = ? AND is_archived = 0",
		product.SKU,
		product.Name,
		product.Category,
		product.CostPrice,
		product.SellingPrice,
		product.MinStock,
		product.ID,
		user.StoreID,
	)
	if err != nil {
		h.writeDatabaseError(c, "update product", err)
		return
	}
	if err := tx.Commit(); err != nil {
		h.databaseError(c, "commit product update", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"product": product})
}

func (h *Handler) Archive(c *gin.Context) {
	user, ok := auth.UserFromContext(c)
	if !ok {
		writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
		return
	}

	result, err := h.db.ExecContext(
		c.Request.Context(),
		"UPDATE products SET is_archived = 1 WHERE id = ? AND store_id = ? AND is_archived = 0",
		c.Param("id"),
		user.StoreID,
	)
	if err != nil {
		h.databaseError(c, "archive product", err)
		return
	}
	rowsAffected, err := result.RowsAffected()
	if err != nil {
		h.databaseError(c, "check archived product", err)
		return
	}
	if rowsAffected == 0 {
		writeError(c, http.StatusNotFound, "NOT_FOUND", "Produk tidak ditemukan.")
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) writeDatabaseError(c *gin.Context, operation string, err error) {
	var mysqlError *mysqlDriver.MySQLError
	if errors.As(err, &mysqlError) && mysqlError.Number == 1062 {
		writeError(c, http.StatusConflict, "SKU_ALREADY_EXISTS", "SKU sudah digunakan di toko ini.")
		return
	}
	h.databaseError(c, operation, err)
}

func (h *Handler) databaseError(c *gin.Context, operation string, err error) {
	h.logger.Error("product database operation failed", "operation", operation, "error", err)
	writeError(c, http.StatusInternalServerError, "INTERNAL_ERROR", "Terjadi kesalahan pada server.")
}

func parsePagination(c *gin.Context) (int, int, bool) {
	page, pageSize := 1, defaultPageSize
	if value := c.Query("page"); value != "" {
		parsed, err := strconv.Atoi(value)
		if err != nil || parsed < 1 || parsed > maxPage {
			return 0, 0, false
		}
		page = parsed
	}
	if value := c.Query("page_size"); value != "" {
		parsed, err := strconv.Atoi(value)
		if err != nil || parsed < 1 || parsed > maxPageSize {
			return 0, 0, false
		}
		pageSize = parsed
	}
	if page > math.MaxInt/pageSize {
		return 0, 0, false
	}
	return page, pageSize, true
}

func validateProduct(product Product) (Product, bool) {
	product.SKU = strings.ToUpper(strings.TrimSpace(product.SKU))
	product.Name = strings.TrimSpace(product.Name)
	product.Category = strings.TrimSpace(product.Category)
	if product.SKU == "" || len(product.SKU) > 100 ||
		product.Name == "" || len(product.Name) > 200 ||
		product.Category == "" || len(product.Category) > 100 ||
		product.CostPrice < 0 || product.CostPrice > maxSafeJSONInteger ||
		product.SellingPrice < 0 || product.SellingPrice > maxSafeJSONInteger ||
		product.StockQty < 0 || product.StockQty > math.MaxInt32 ||
		product.MinStock < 0 || product.MinStock > math.MaxInt32 {
		return Product{}, false
	}
	return product, true
}

func bindJSON(c *gin.Context, destination any) bool {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20)
	decoder := json.NewDecoder(c.Request.Body)
	decoder.DisallowUnknownFields()
	err := decoder.Decode(destination)
	if err == nil {
		var trailing any
		if trailingErr := decoder.Decode(&trailing); trailingErr != io.EOF {
			err = errors.New("request must contain exactly one JSON value")
		}
	}
	if err != nil {
		var maxBytesError *http.MaxBytesError
		if errors.As(err, &maxBytesError) {
			writeError(c, http.StatusRequestEntityTooLarge, "REQUEST_TOO_LARGE", "Ukuran request terlalu besar.")
			return false
		}
		writeError(c, http.StatusBadRequest, "VALIDATION_ERROR", "Request produk tidak valid.")
		return false
	}
	return true
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanProduct(row rowScanner) (Product, error) {
	var product Product
	err := row.Scan(
		&product.ID,
		&product.StoreID,
		&product.SKU,
		&product.Name,
		&product.Category,
		&product.CostPrice,
		&product.SellingPrice,
		&product.StockQty,
		&product.MinStock,
		&product.IsArchived,
	)
	return product, err
}

func writeError(c *gin.Context, status int, code, message string) {
	c.AbortWithStatusJSON(status, gin.H{
		"error": gin.H{
			"code":    code,
			"message": message,
		},
	})
}
