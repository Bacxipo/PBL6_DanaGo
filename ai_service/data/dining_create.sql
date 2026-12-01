-- Bảng quán ăn / nhà hàng / quán cà phê (dining), tách độc lập khỏi bảng destination
CREATE TABLE IF NOT EXISTS dining (
    id            BIGSERIAL PRIMARY KEY,
    name          TEXT        NOT NULL,
    type          TEXT        NOT NULL CHECK (type IN ('quan_an', 'nha_hang', 'ca_phe')),
    address       TEXT        NOT NULL,
    district      TEXT        NOT NULL,
    latitude      NUMERIC(9,6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude     NUMERIC(9,6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    dishes        TEXT,                              -- món nổi bật
    price_min     INTEGER     CHECK (price_min >= 0),  -- VND mỗi người
    price_max     INTEGER     CHECK (price_max >= price_min),
    price_unit    TEXT        NOT NULL DEFAULT 'per_person',
    description   TEXT,
    address_url   TEXT,                              -- link Google Maps
    open_time     TIME        NOT NULL DEFAULT '06:00',
    close_time    TIME        NOT NULL DEFAULT '22:00',
    avg_rating    NUMERIC(2,1) CHECK (avg_rating BETWEEN 0 AND 5),
    status        public.content_status NOT NULL DEFAULT 'APPROVED',
    created_by    INTEGER REFERENCES "user"(id) ON DELETE SET NULL,
    created_at    TIMESTAMP   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dining_district ON dining (district);
CREATE INDEX IF NOT EXISTS idx_dining_type ON dining (type);

-- Bảng lưu trữ hình ảnh của quán ăn / nhà hàng / cà phê (dining_image)
CREATE TABLE IF NOT EXISTS dining_image (
    id            SERIAL PRIMARY KEY,
    dining_id     BIGINT NOT NULL REFERENCES dining(id) ON DELETE CASCADE,
    image_url     VARCHAR(255) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_dining_image_dining_id ON dining_image (dining_id);

-- Sau khi import dining.csv (ID 1 -> 190), đồng bộ bộ đếm id:
-- SELECT setval(pg_get_serial_sequence('dining','id'), COALESCE((SELECT MAX(id) FROM dining), 1), true);
