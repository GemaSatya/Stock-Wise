package config

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

type DatabaseConfig struct {
	Host     string
	Port     string
	Name     string
	User     string
	Password string
}

type Config struct {
	AppEnv         string
	Port           string
	FrontendOrigin string
	Database       DatabaseConfig
}

func Load() (Config, error) {
	if err := godotenv.Load(); err != nil && !errors.Is(err, os.ErrNotExist) {
		return Config{}, fmt.Errorf("load environment file: %w", err)
	}

	cfg := Config{
		AppEnv: strings.ToLower(strings.TrimSpace(os.Getenv("APP_ENV"))),
		Port:   strings.TrimSpace(os.Getenv("PORT")),
		FrontendOrigin: strings.TrimRight(
			strings.TrimSpace(os.Getenv("FRONTEND_ORIGIN")),
			"/",
		),
		Database: DatabaseConfig{
			Host:     strings.TrimSpace(os.Getenv("DB_HOST")),
			Port:     strings.TrimSpace(os.Getenv("DB_PORT")),
			Name:     strings.TrimSpace(os.Getenv("DB_NAME")),
			User:     strings.TrimSpace(os.Getenv("DB_USER")),
			Password: os.Getenv("DB_PASSWORD"),
		},
	}

	if cfg.AppEnv == "" {
		cfg.AppEnv = "development"
	}
	if cfg.AppEnv != "development" && cfg.AppEnv != "test" && cfg.AppEnv != "production" {
		return Config{}, fmt.Errorf("APP_ENV must be development, test, or production")
	}
	if cfg.Port == "" {
		cfg.Port = "8080"
	}
	if cfg.FrontendOrigin == "" {
		cfg.FrontendOrigin = "http://localhost:5173"
	}

	if port, err := strconv.Atoi(cfg.Port); err != nil || port < 1 || port > 65535 {
		return Config{}, fmt.Errorf("PORT must be a valid TCP port")
	}

	databasePort, err := strconv.Atoi(cfg.Database.Port)
	if err != nil || databasePort < 1 || databasePort > 65535 {
		return Config{}, fmt.Errorf("DB_PORT must be a valid TCP port")
	}
	for _, field := range []struct {
		key   string
		value string
	}{
		{key: "DB_HOST", value: cfg.Database.Host},
		{key: "DB_NAME", value: cfg.Database.Name},
		{key: "DB_USER", value: cfg.Database.User},
	} {
		if field.value == "" {
			return Config{}, fmt.Errorf("required environment variable %s is not set", field.key)
		}
	}

	origin, err := url.Parse(cfg.FrontendOrigin)
	if err != nil ||
		origin.Scheme == "" ||
		origin.Host == "" ||
		origin.Path != "" ||
		origin.Opaque != "" ||
		origin.User != nil ||
		origin.RawQuery != "" ||
		origin.ForceQuery ||
		origin.Fragment != "" {
		return Config{}, fmt.Errorf("FRONTEND_ORIGIN must be an origin such as http://localhost:5173")
	}
	if origin.Scheme != "http" && origin.Scheme != "https" {
		return Config{}, fmt.Errorf("FRONTEND_ORIGIN must use HTTP or HTTPS")
	}
	if cfg.AppEnv == "production" && origin.Scheme != "https" {
		return Config{}, fmt.Errorf("FRONTEND_ORIGIN must use HTTPS in production")
	}

	return cfg, nil
}
