package database

import (
	"context"
	"database/sql"
	"fmt"
	"net"
	"time"

	"github.com/GemaSatya/StockWise/internal/config"
	"github.com/go-sql-driver/mysql"
)

func Connect(ctx context.Context, databaseConfig config.DatabaseConfig) (*sql.DB, error) {
	mysqlConfig := mysql.Config{
		User:                 databaseConfig.User,
		Passwd:               databaseConfig.Password,
		Net:                  "tcp",
		Addr:                 net.JoinHostPort(databaseConfig.Host, databaseConfig.Port),
		DBName:               databaseConfig.Name,
		AllowNativePasswords: true,
		ParseTime:            true,
		Loc:                  time.UTC,
		Params:               map[string]string{"charset": "utf8mb4"},
	}

	db, err := sql.Open("mysql", mysqlConfig.FormatDSN())
	if err != nil {
		return nil, fmt.Errorf("open database connection: %w", err)
	}

	db.SetMaxOpenConns(20)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(5 * time.Minute)

	if err := db.PingContext(ctx); err != nil {
		if closeErr := db.Close(); closeErr != nil {
			return nil, fmt.Errorf("ping database: %w (close connection: %v)", err, closeErr)
		}
		return nil, fmt.Errorf("ping database: %w", err)
	}

	return db, nil
}
