ALTER TABLE orders ADD COLUMN coupon_code TEXT DEFAULT '';
ALTER TABLE orders ADD COLUMN discount_amount INTEGER DEFAULT 0;
ALTER TABLE orders ADD COLUMN courier_name TEXT DEFAULT '';
ALTER TABLE orders ADD COLUMN tracking_code TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  discount_type TEXT DEFAULT 'percent',
  discount_value INTEGER NOT NULL,
  min_order INTEGER DEFAULT 0,
  active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO coupons (code, discount_type, discount_value, min_order, active) VALUES ('QUTUUF10', 'percent', 10, 500, 1);
INSERT OR IGNORE INTO coupons (code, discount_type, discount_value, min_order, active) VALUES ('WINTER50', 'fixed', 50, 400, 1);
INSERT OR IGNORE INTO settings (key, value) VALUES ('meta_pixel_id', '');

INSERT OR IGNORE INTO products (
  id, name, slug, price, regular_price, on_sale, discount_percent,
  categories_json, category_slugs_json, images_json, thumbnail,
  rating, review_count, in_stock, stock_qty, short_description, description
) VALUES
(2001, 'চুয়াডাঙ্গার খাঁটি পাটালি খেজুরের গুড় - ১ কেজি', 'qutuuf-patali-gur-1kg', 380, 420, 1, 10, '["খেজুর"]', '["dates"]', '["assets/images/shwapno_kalmi_dates_500.webp"]', 'assets/images/shwapno_kalmi_dates_500.webp', 4.9, 45, 1, 80, 'চিনি ও হাইড্রোজ মুক্ত চুয়াডাঙ্গার নিজস্ব প্রজেক্ট থেকে সংগৃহীত খাঁটি পাটালি গুড়।', 'সরাসরি চুয়াডাঙ্গার গাছ থেকে রস সংগ্রহ করে স্বাস্থ্যসম্মত উপায়ে তৈরি ১০০% খাঁটি ও চিনি-হাইড্রোজ মুক্ত পাটালি গুড়।'),
(2002, 'সরিষা ফুলের খাঁটি মধু (Qutuuf স্পেশাল) - ৫০০ গ্রাম', 'qutuuf-sorisha-honey-500g', 450, 500, 1, 10, '["মধু"]', '["honey"]', '["assets/images/shwapno_multifloral_honey_500.webp"]', 'assets/images/shwapno_multifloral_honey_500.webp', 4.9, 38, 1, 60, 'সরাসরি মৌমাছির খামার থেকে সংগৃহীত নির্ভেজাল সরিষা ফুলের মধু।', 'কোনো প্রকার চিনি বা কৃত্রিম উপাদান ছাড়াই সরাসরি খামার থেকে সংগৃহীত খাঁটি সরিষা ফুলের মধু।'),
(2003, 'শীতকালীন কম্বো (পাটালি গুড় ১ কেজি + সরিষা ফুলের মধু ৫০০ গ্রাম)', 'qutuuf-winter-combo', 790, 920, 1, 14, '["সুস্থতা"]', '["wellness"]', '["assets/images/Honey.webp"]', 'assets/images/Honey.webp', 5.0, 27, 1, 40, 'Qutuuf-এর সবচেয়ে জনপ্রিয় শীতকালীন কম্বো প্যাক — পাটালি গুড় ও সরিষা ফুলের মধু একসাথে বিশেষ ছাড়ে।', 'একই সাথে চুয়াডাঙ্গার খাঁটি পাটালি গুড় (১ কেজি) ও সরিষা ফুলের মধু (৫০০ গ্রাম) পাচ্ছেন বিশেষ কম্বো ছাড়ে।');
