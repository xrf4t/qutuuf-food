"""
karonbazar.com — SQLite Database & Schema Initialization
"""
import hashlib
import json
import os
import secrets
import sqlite3
from datetime import datetime, timedelta

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "karonbazar.db")
PRODUCTS_JS_PATH = os.path.join(BASE_DIR, "assets", "js", "products-data.js")


def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def hash_password(pw: str) -> str:
    return hashlib.sha256(("kb_salt_2026_" + pw).encode("utf-8")).hexdigest()


def init_db():
    conn = get_conn()
    cur = conn.cursor()

    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            slug TEXT,
            price INTEGER NOT NULL,
            regular_price INTEGER NOT NULL,
            on_sale INTEGER DEFAULT 0,
            discount_percent INTEGER DEFAULT 0,
            categories_json TEXT DEFAULT '[]',
            category_slugs_json TEXT DEFAULT '[]',
            images_json TEXT DEFAULT '[]',
            thumbnail TEXT DEFAULT '',
            rating REAL DEFAULT 4.8,
            review_count INTEGER DEFAULT 0,
            in_stock INTEGER DEFAULT 1,
            stock_qty INTEGER DEFAULT 50,
            short_description TEXT DEFAULT '',
            description TEXT DEFAULT '',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_code TEXT UNIQUE NOT NULL,
            customer_name TEXT NOT NULL,
            phone TEXT NOT NULL,
            address TEXT NOT NULL,
            zone TEXT DEFAULT 'dhaka',
            shipping_fee INTEGER DEFAULT 80,
            subtotal INTEGER NOT NULL,
            total INTEGER NOT NULL,
            payment_method TEXT DEFAULT 'Cash on Delivery',
            payment_status TEXT DEFAULT 'Unpaid',
            status TEXT DEFAULT 'Pending',
            items_json TEXT NOT NULL,
            note TEXT DEFAULT '',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS customers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            phone TEXT UNIQUE NOT NULL,
            email TEXT DEFAULT '',
            address TEXT DEFAULT '',
            total_orders INTEGER DEFAULT 0,
            total_spent INTEGER DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS admin_users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            full_name TEXT DEFAULT 'Admin',
            role TEXT DEFAULT 'Super Admin'
        );

        CREATE TABLE IF NOT EXISTS admin_sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        """
    )

    # Default admin user (admin / admin123)
    if cur.execute("SELECT COUNT(*) FROM admin_users").fetchone()[0] == 0:
        cur.execute(
            "INSERT INTO admin_users (username, password_hash, full_name, role) VALUES (?, ?, ?, ?)",
            ("admin", hash_password("admin123"), "Karwan Bazar Admin", "Super Admin"),
        )

    # Default settings
    defaults = {
        "brand": "karonbazar.com",
        "phone": "01911125266",
        "whatsapp": "8801911125266",
        "free_shipping_min": "1500",
        "dhaka_shipping": "80",
        "outside_shipping": "150",
    }
    for k, v in defaults.items():
        cur.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, v))

    # Seed products from products-data.js if empty
    if cur.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0 and os.path.exists(PRODUCTS_JS_PATH):
        txt = open(PRODUCTS_JS_PATH, encoding="utf-8").read()
        arr = json.loads(txt[txt.index("[") : txt.rindex("]") + 1])
        for p in arr:
            cur.execute(
                """
                INSERT INTO products (
                    id, name, slug, price, regular_price, on_sale, discount_percent,
                    categories_json, category_slugs_json, images_json, thumbnail,
                    rating, review_count, in_stock, stock_qty, short_description, description
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    p["id"],
                    p["name"],
                    p.get("slug", ""),
                    int(p["price"]),
                    int(p.get("regular_price", p["price"])),
                    1 if p.get("on_sale") else 0,
                    int(p.get("discount_percent", 0)),
                    json.dumps(p.get("categories", []), ensure_ascii=False),
                    json.dumps(p.get("category_slugs", []), ensure_ascii=False),
                    json.dumps(p.get("images", []), ensure_ascii=False),
                    p.get("thumbnail", ""),
                    float(p.get("rating", 4.8) or 4.8),
                    int(p.get("review_count", 12)),
                    1 if p.get("in_stock", True) else 0,
                    35 + (p["id"] % 45),
                    p.get("short_description", ""),
                    p.get("description", ""),
                ),
            )

    # Seed realistic sample orders if empty
    if cur.execute("SELECT COUNT(*) FROM orders").fetchone()[0] == 0:
        now = datetime.now()
        sample_orders = [
            (
                "#KB-104821", "আরিফুল ইসলাম", "01711223344", "বাড়ি ১২, রোড ৫, ধানমন্ডি, ঢাকা",
                "dhaka", 0, 1505, 1505, "Cash on Delivery", "Paid", "Delivered",
                json.dumps([
                    {"id": 101, "name": "ফ্রেশ ফোর্টিফাইড সয়াবিন তেল - ৫ লিটার", "qty": 1, "price": 1015},
                    {"id": 31, "name": "ডাবর বিশুদ্ধ প্রাকৃতিক মধু - ৫০০ গ্রাম", "qty": 1, "price": 489},
                ], ensure_ascii=False),
                "বিকাল ৫টার পর কল দেবেন", (now - timedelta(days=5)).strftime("%Y-%m-%d %H:%M:%S")
            ),
            (
                "#KB-104822", "নুসরাত জাহান", "01819334455", "সেক্টর ৭, উত্তরা, ঢাকা",
                "dhaka", 80, 1155, 1235, "Cash on Delivery", "Unpaid", "Shipped",
                json.dumps([
                    {"id": 86, "name": "আড়ং ডেইরি বিশুদ্ধ ঘি - ২০০ গ্রাম", "qty": 1, "price": 390},
                    {"id": 62, "name": "প্রিমিয়াম কালমি সাফাওয়ি খেজুর - ৫০০ গ্রাম", "qty": 1, "price": 765},
                ], ensure_ascii=False),
                "", (now - timedelta(days=2)).strftime("%Y-%m-%d %H:%M:%S")
            ),
            (
                "#KB-104823", "তানভীর আহমেদ", "01912556677", "জিন্দাবাজার, সিলেট",
                "outside", 150, 1240, 1390, "Cash on Delivery", "Unpaid", "Packaging",
                json.dumps([
                    {"id": 45, "name": "প্রিমিয়াম মরিয়ম খেজুর - ৫০০ গ্রাম", "qty": 1, "price": 860},
                    {"id": 106, "name": "রাঁধুনি বিশুদ্ধ সরিষার তেল - ১ লিটার", "qty": 1, "price": 380},
                ], ensure_ascii=False),
                "", (now - timedelta(days=1)).strftime("%Y-%m-%d %H:%M:%S")
            ),
            (
                "#KB-104824", "ফারহানা আক্তার", "01611889900", "মিরপুর ১০, ঢাকা",
                "dhaka", 0, 1735, 1735, "Cash on Delivery", "Unpaid", "Pending",
                json.dumps([
                    {"id": 1058, "name": "এসিআই পিওর প্রিমিয়াম ঘি - ৫০০ গ্রাম", "qty": 1, "price": 910},
                    {"id": 66, "name": "আড়ং ডেইরি বিশুদ্ধ ঘি - ৪০০ গ্রাম", "qty": 1, "price": 825},
                ], ensure_ascii=False),
                "দ্রুত ডেলিভারি চাই", now.strftime("%Y-%m-%d %H:%M:%S")
            ),
        ]
        for o in sample_orders:
            cur.execute(
                """
                INSERT INTO orders (
                    order_code, customer_name, phone, address, zone, shipping_fee,
                    subtotal, total, payment_method, payment_status, status, items_json, note, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                o,
            )
            cur.execute(
                """
                INSERT INTO customers (name, phone, address, total_orders, total_spent, created_at)
                VALUES (?, ?, ?, 1, ?, ?)
                ON CONFLICT(phone) DO UPDATE SET
                    total_orders = total_orders + 1,
                    total_spent = total_spent + excluded.total_spent
                """,
                (o[1], o[2], o[3], o[7], o[13]),
            )

    conn.commit()
    conn.close()


def row_to_product(row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "slug": row["slug"],
        "price": row["price"],
        "regular_price": row["regular_price"],
        "on_sale": bool(row["on_sale"]),
        "discount_percent": row["discount_percent"],
        "categories": json.loads(row["categories_json"] or "[]"),
        "category_slugs": json.loads(row["category_slugs_json"] or "[]"),
        "images": json.loads(row["images_json"] or "[]"),
        "thumbnail": row["thumbnail"],
        "rating": row["rating"],
        "review_count": row["review_count"],
        "in_stock": bool(row["in_stock"]),
        "stock_qty": row["stock_qty"],
        "short_description": row["short_description"],
        "description": row["description"],
        "created_at": row["created_at"],
    }


def row_to_order(row) -> dict:
    return {
        "id": row["id"],
        "order_code": row["order_code"],
        "customer_name": row["customer_name"],
        "phone": row["phone"],
        "address": row["address"],
        "zone": row["zone"],
        "shipping_fee": row["shipping_fee"],
        "subtotal": row["subtotal"],
        "total": row["total"],
        "payment_method": row["payment_method"],
        "payment_status": row["payment_status"],
        "status": row["status"],
        "items": json.loads(row["items_json"] or "[]"),
        "note": row["note"],
        "created_at": row["created_at"],
    }


def create_session(user_id: int) -> str:
    token = secrets.token_hex(24)
    conn = get_conn()
    conn.execute("INSERT INTO admin_sessions (token, user_id) VALUES (?, ?)", (token, user_id))
    conn.commit()
    conn.close()
    return token


def get_session_user(token: str):
    if not token:
        return None
    conn = get_conn()
    row = conn.execute(
        """
        SELECT u.id, u.username, u.full_name, u.role
        FROM admin_sessions s
        JOIN admin_users u ON u.id = s.user_id
        WHERE s.token = ?
        """,
        (token,),
    ).fetchone()
    conn.close()
    return dict(row) if row else None
