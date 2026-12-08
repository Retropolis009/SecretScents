CREATE TABLE IF NOT EXISTS products (
 id VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin PRIMARY KEY,
 name VARCHAR(200) NOT NULL, family VARCHAR(150) NOT NULL, notes TEXT NOT NULL,
 description TEXT NOT NULL, price INT NOT NULL CHECK (price >= 0), tag VARCHAR(100) NOT NULL DEFAULT '',
 tags JSON NOT NULL, type VARCHAR(100) NOT NULL, shade VARCHAR(100) NOT NULL DEFAULT 'one',
 image MEDIUMTEXT NOT NULL, images JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS orders (
 id VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin PRIMARY KEY,
 date DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), customer TEXT NOT NULL, email TEXT NOT NULL,
 address TEXT NOT NULL, items JSON NOT NULL, total INT NOT NULL, status VARCHAR(32) NOT NULL DEFAULT 'New',
 phone TEXT NOT NULL, city TEXT NOT NULL, postal_code TEXT NOT NULL, delivery_fee INT NOT NULL DEFAULT 0,
 payment_method TEXT NOT NULL, order_note TEXT NOT NULL, subtotal INT NOT NULL DEFAULT 0,
 discount INT NOT NULL DEFAULT 0, promo_code VARCHAR(100) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS delivery_cities (
 id VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin PRIMARY KEY,
 name VARCHAR(100) NOT NULL UNIQUE, fee INT NOT NULL CHECK (fee >= 0), active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS promotions (
 code VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 percent INT NULL CHECK (percent BETWEEN 1 AND 100), active BOOLEAN NOT NULL DEFAULT TRUE,
 discount_type VARCHAR(16) NOT NULL DEFAULT 'percent', discount_value INT NOT NULL,
 starts_at DATETIME(6) NULL, ends_at DATETIME(6) NULL, min_subtotal INT NOT NULL DEFAULT 0,
 max_discount INT NULL, usage_limit INT NULL, used_count INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS store_profile (
 id INT PRIMARY KEY, tiktok TEXT NOT NULL, instagram TEXT NOT NULL, facebook TEXT NOT NULL, whatsapp TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO store_profile(id,tiktok,instagram,facebook,whatsapp) VALUES(1,'','','','') ON DUPLICATE KEY UPDATE id=id;
CREATE TABLE IF NOT EXISTS reviews (
 id VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin PRIMARY KEY,
 product_id VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
 name VARCHAR(80) NOT NULL, rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5), body TEXT NOT NULL,
 date DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 CONSTRAINT reviews_product_fk FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
 INDEX reviews_product_date (product_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS admins (
 id INT PRIMARY KEY, email VARCHAR(254) NOT NULL UNIQUE, password_hash VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS sessions (
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, expires_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS rate_limits (
 bucket CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, attempts INT NOT NULL, expires_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS checkout_settings (
 id INT PRIMARY KEY, checkout_message TEXT NOT NULL, success_message TEXT NOT NULL,
 transfer_enabled BOOLEAN NOT NULL DEFAULT FALSE, transfer_instructions TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO checkout_settings(id,checkout_message,success_message,transfer_enabled,transfer_instructions)
VALUES(1,'','',FALSE,'') ON DUPLICATE KEY UPDATE id=id;
