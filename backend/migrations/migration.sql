-- ============================================================================
-- Migration: 000001_init.up.sql (migration.sql)
-- Target DBMS: MySQL / MariaDB (XAMPP)
-- Source: 02-DATABASE-DESIGN.md
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `pos_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `pos_db`;

-- 1. Tabel stores
CREATE TABLE IF NOT EXISTS `stores` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel users
CREATE TABLE IF NOT EXISTS `users` (
  `id` CHAR(36) NOT NULL,
  `store_id` CHAR(36) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('owner', 'staff') NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_store_id` (`store_id`),
  CONSTRAINT `fk_users_store`
    FOREIGN KEY (`store_id`) REFERENCES `stores` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel products
CREATE TABLE IF NOT EXISTS `products` (
  `id` CHAR(36) NOT NULL,
  `store_id` CHAR(36) NOT NULL,
  `sku` VARCHAR(100) NOT NULL,
  `name` VARCHAR(200) NOT NULL,
  `category` VARCHAR(100) NOT NULL,
  `cost_price` BIGINT NOT NULL DEFAULT 0,
  `selling_price` BIGINT NOT NULL DEFAULT 0,
  `stock_qty` INT NOT NULL DEFAULT 0,
  `min_stock` INT NOT NULL DEFAULT 0,
  `is_archived` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_products_store_sku` (`store_id`, `sku`),
  KEY `idx_products_store_id` (`store_id`),
  KEY `idx_products_store_name` (`store_id`, `name`),
  CONSTRAINT `fk_products_store`
    FOREIGN KEY (`store_id`) REFERENCES `stores` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `chk_products_cost_price_nonneg` CHECK (`cost_price` >= 0),
  CONSTRAINT `chk_products_selling_price_nonneg` CHECK (`selling_price` >= 0),
  CONSTRAINT `chk_products_stock_qty_nonneg` CHECK (`stock_qty` >= 0),
  CONSTRAINT `chk_products_min_stock_nonneg` CHECK (`min_stock` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabel sales
CREATE TABLE IF NOT EXISTS `sales` (
  `id` CHAR(36) NOT NULL,
  `store_id` CHAR(36) NOT NULL,
  `invoice_number` VARCHAR(100) NOT NULL,
  `user_id` CHAR(36) NOT NULL,
  `total_amount` BIGINT NOT NULL DEFAULT 0,
  `payment_method` ENUM('cash', 'qris') NOT NULL,
  `status` ENUM('completed', 'cancelled') NOT NULL DEFAULT 'completed',
  `cancelled_at` DATETIME(6) NULL DEFAULT NULL,
  `cancelled_by` CHAR(36) NULL DEFAULT NULL,
  `cancellation_reason` TEXT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sales_store_invoice` (`store_id`, `invoice_number`),
  KEY `idx_sales_store_created_at` (`store_id`, `created_at` DESC),
  KEY `idx_sales_user_id` (`user_id`),
  KEY `idx_sales_cancelled_by` (`cancelled_by`),
  CONSTRAINT `fk_sales_store`
    FOREIGN KEY (`store_id`) REFERENCES `stores` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_sales_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_sales_cancelled_by`
    FOREIGN KEY (`cancelled_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `chk_sales_total_amount_nonneg` CHECK (`total_amount` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tabel sale_items
CREATE TABLE IF NOT EXISTS `sale_items` (
  `id` CHAR(36) NOT NULL,
  `sale_id` CHAR(36) NOT NULL,
  `product_id` CHAR(36) NOT NULL,
  `product_name` VARCHAR(200) NOT NULL,
  `quantity` INT NOT NULL,
  `unit_price` BIGINT NOT NULL,
  `unit_cost` BIGINT NOT NULL,
  `line_total` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sale_items_sale_id` (`sale_id`),
  KEY `idx_sale_items_product_id` (`product_id`),
  CONSTRAINT `fk_sale_items_sale`
    FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_sale_items_product`
    FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `chk_sale_items_qty_pos` CHECK (`quantity` > 0),
  CONSTRAINT `chk_sale_items_unit_price_nonneg` CHECK (`unit_price` >= 0),
  CONSTRAINT `chk_sale_items_unit_cost_nonneg` CHECK (`unit_cost` >= 0),
  CONSTRAINT `chk_sale_items_line_total_nonneg` CHECK (`line_total` >= 0),
  CONSTRAINT `chk_sale_items_line_total_calc` CHECK (`line_total` = `quantity` * `unit_price`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Tabel stock_movements
CREATE TABLE IF NOT EXISTS `stock_movements` (
  `id` CHAR(36) NOT NULL,
  `store_id` CHAR(36) NOT NULL,
  `product_id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NOT NULL,
  `movement_type` ENUM('opening', 'purchase', 'sale', 'adjustment', 'sale_cancel') NOT NULL,
  `quantity_change` INT NOT NULL,
  `reference_id` CHAR(36) NULL DEFAULT NULL,
  `reason` VARCHAR(255) NULL DEFAULT NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `idx_stock_movements_store_product_created` (`store_id`, `product_id`, `created_at` DESC),
  KEY `idx_stock_movements_user_id` (`user_id`),
  KEY `idx_stock_movements_reference_id` (`reference_id`),
  CONSTRAINT `fk_stock_movements_store`
    FOREIGN KEY (`store_id`) REFERENCES `stores` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_stock_movements_product`
    FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_stock_movements_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `chk_stock_movements_qty_nonzero` CHECK (`quantity_change` <> 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;