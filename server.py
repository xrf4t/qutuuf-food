#!/usr/bin/env python3
"""
karonbazar.com — Full-Stack Server (Static Storefront + Admin Panel + SQLite REST API)
"""
import json
import mimetypes
import os
import random
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from backend.db import (
    BASE_DIR,
    create_session,
    get_conn,
    get_session_user,
    hash_password,
    init_db,
    row_to_order,
    row_to_product,
)

PORT = 8765


class KaronBazarHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):
        # Clean concise logging
        pass

    def _send_json(self, status: int, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
        except ValueError:
            return {}
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8", "ignore")
        try:
            return json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            return {}

    def _require_admin(self):
        auth = self.headers.get("Authorization", "")
        token = auth.replace("Bearer ", "").strip() if auth.startswith("Bearer ") else ""
        user = get_session_user(token)
        if not user:
            self._send_json(401, {"error": "Unauthorized. Please log in."})
            return None
        return user

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        # ---- Public APIs ----
        if path == "/api/products":
            conn = get_conn()
            rows = conn.execute("SELECT * FROM products ORDER BY id DESC").fetchall()
            conn.close()
            products = [row_to_product(r) for r in rows]
            cat = qs.get("category", [""])[0].strip()
            search = qs.get("search", [""])[0].strip().lower()
            if cat and cat != "all":
                products = [p for p in products if cat in p["category_slugs"]]
            if search:
                products = [
                    p for p in products
                    if search in p["name"].lower() or any(search in c.lower() for c in p["categories"])
                ]
            return self._send_json(200, {"products": products})

        if re.match(r"^/api/products/\d+$", path):
            pid = int(path.split("/")[-1])
            conn = get_conn()
            row = conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone()
            conn.close()
            if not row:
                return self._send_json(404, {"error": "Product not found"})
            return self._send_json(200, {"product": row_to_product(row)})

        if path == "/api/settings":
            conn = get_conn()
            rows = conn.execute("SELECT key, value FROM settings").fetchall()
            conn.close()
            return self._send_json(200, {"settings": {r["key"]: r["value"] for r in rows}})

        if path == "/api/orders/track":
            phone = qs.get("phone", [""])[0].strip()
            if not phone:
                return self._send_json(400, {"error": "Phone number is required"})
            conn = get_conn()
            rows = conn.execute(
                "SELECT order_code, status, payment_status, total, created_at FROM orders WHERE phone = ? ORDER BY id DESC LIMIT 10",
                (phone,),
            ).fetchall()
            conn.close()
            return self._send_json(200, {"orders": [dict(r) for r in rows]})

        # ---- Admin APIs ----
        if path == "/api/admin/me":
            user = self._require_admin()
            if not user:
                return
            return self._send_json(200, {"user": user})

        if path == "/api/admin/dashboard":
            if not self._require_admin():
                return
            conn = get_conn()
            orders = [row_to_order(r) for r in conn.execute("SELECT * FROM orders ORDER BY id DESC").fetchall()]
            products = [row_to_product(r) for r in conn.execute("SELECT * FROM products").fetchall()]
            customer_count = conn.execute("SELECT COUNT(*) FROM customers").fetchone()[0]
            conn.close()

            total_revenue = sum(o["total"] for o in orders if o["status"] != "Cancelled")
            status_counts = {s: 0 for s in ["Pending", "Packaging", "Shipped", "Delivered", "Cancelled"]}
            for o in orders:
                if o["status"] in status_counts:
                    status_counts[o["status"]] += 1

            unpaid_count = sum(1 for o in orders if o["payment_status"] == "Unpaid" and o["status"] != "Cancelled")
            out_of_stock = sum(1 for p in products if not p["in_stock"] or p["stock_qty"] <= 0)

            # Top selling products aggregated from orders
            prod_sales = {}
            for o in orders:
                if o["status"] == "Cancelled":
                    continue
                for item in o["items"]:
                    pid = item.get("id")
                    if pid not in prod_sales:
                        prod_sales[pid] = {"name": item.get("name", ""), "qty": 0, "revenue": 0}
                    prod_sales[pid]["qty"] += int(item.get("qty", 1))
                    prod_sales[pid]["revenue"] += int(item.get("qty", 1)) * int(item.get("price", 0))

            top_products = sorted(prod_sales.values(), key=lambda x: x["revenue"], reverse=True)[:5]

            # Category breakdown
            cat_counts = {}
            for p in products:
                for c in p["categories"]:
                    cat_counts[c] = cat_counts.get(c, 0) + 1

            return self._send_json(
                200,
                {
                    "kpis": {
                        "total_revenue": total_revenue,
                        "total_orders": len(orders),
                        "total_products": len(products),
                        "total_customers": customer_count,
                        "unpaid_orders": unpaid_count,
                        "out_of_stock": out_of_stock,
                    },
                    "status_breakdown": status_counts,
                    "top_products": top_products,
                    "category_counts": cat_counts,
                    "recent_orders": orders[:6],
                },
            )

        if path == "/api/admin/orders":
            if not self._require_admin():
                return
            conn = get_conn()
            rows = conn.execute("SELECT * FROM orders ORDER BY id DESC").fetchall()
            conn.close()
            orders = [row_to_order(r) for r in rows]
            status_f = qs.get("status", ["all"])[0]
            q = qs.get("search", [""])[0].strip().lower()
            if status_f != "all":
                orders = [o for o in orders if o["status"].lower() == status_f.lower()]
            if q:
                orders = [
                    o for o in orders
                    if q in o["order_code"].lower() or q in o["customer_name"].lower() or q in o["phone"].lower()
                ]
            return self._send_json(200, {"orders": orders})

        if path == "/api/admin/products":
            if not self._require_admin():
                return
            conn = get_conn()
            rows = conn.execute("SELECT * FROM products ORDER BY id DESC").fetchall()
            conn.close()
            return self._send_json(200, {"products": [row_to_product(r) for r in rows]})

        if path == "/api/admin/customers":
            if not self._require_admin():
                return
            conn = get_conn()
            rows = conn.execute("SELECT * FROM customers ORDER BY total_spent DESC").fetchall()
            conn.close()
            return self._send_json(200, {"customers": [dict(r) for r in rows]})

        # ---- Static File Serving ----
        self._serve_static(path)

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        data = self._read_json()

        if path == "/api/orders":
            name = str(data.get("customer_name", "")).strip()
            phone = str(data.get("phone", "")).strip()
            address = str(data.get("address", "")).strip()
            raw_items = data.get("items", [])
            if not name or not phone or not address or not isinstance(raw_items, list) or not raw_items:
                return self._send_json(400, {"error": "Name, phone, address, and items are required."})

            zone = "outside" if data.get("zone") == "outside" else "dhaka"
            conn = get_conn()
            verified_items = []
            subtotal = 0

            for item in raw_items:
                try:
                    pid = int(item.get("id", 0))
                    qty = int(item.get("qty", 0))
                except (TypeError, ValueError):
                    conn.close()
                    return self._send_json(400, {"error": "Invalid product ID or quantity."})
                if pid <= 0 or qty <= 0:
                    conn.close()
                    return self._send_json(400, {"error": "Invalid product ID or quantity."})

                prod = conn.execute(
                    "SELECT id, name, price, in_stock, stock_qty FROM products WHERE id = ?", (pid,)
                ).fetchone()
                if not prod:
                    conn.close()
                    return self._send_json(404, {"error": f"Product #{pid} not found."})
                if not prod["in_stock"] or prod["stock_qty"] < qty:
                    conn.close()
                    return self._send_json(400, {"error": f'"{prod["name"]}" পর্যাপ্ত স্টকে নেই।'})

                subtotal += int(prod["price"]) * qty
                verified_items.append({"id": prod["id"], "name": prod["name"], "qty": qty, "price": int(prod["price"])})

            s_rows = conn.execute("SELECT key, value FROM settings").fetchall()
            s_map = {r["key"]: r["value"] for r in s_rows}
            free_min = int(s_map.get("free_shipping_min", 1500))
            dhaka_fee = int(s_map.get("dhaka_shipping", 80))
            outside_fee = int(s_map.get("outside_shipping", 150))

            shipping_fee = 0 if subtotal >= free_min else (dhaka_fee if zone == "dhaka" else outside_fee)
            total = subtotal + shipping_fee
            order_code = f"#KB-{random.randint(100000, 999999)}"

            conn.execute(
                """
                INSERT INTO orders (
                    order_code, customer_name, phone, address, zone, shipping_fee,
                    subtotal, total, payment_method, payment_status, status, items_json, note
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Unpaid', 'Pending', ?, ?)
                """,
                (
                    order_code, name, phone, address, zone, shipping_fee,
                    subtotal, total, data.get("payment_method", "Cash on Delivery"),
                    json.dumps(verified_items, ensure_ascii=False), str(data.get("note", "")),
                ),
            )
            for vi in verified_items:
                conn.execute(
                    "UPDATE products SET stock_qty = MAX(0, stock_qty - ?), in_stock = CASE WHEN stock_qty - ? <= 0 THEN 0 ELSE 1 END WHERE id = ?",
                    (vi["qty"], vi["qty"], vi["id"]),
                )
            conn.execute(
                """
                INSERT INTO customers (name, phone, address, total_orders, total_spent)
                VALUES (?, ?, ?, 1, ?)
                ON CONFLICT(phone) DO UPDATE SET
                    name = excluded.name,
                    address = excluded.address,
                    total_orders = total_orders + 1,
                    total_spent = total_spent + excluded.total_spent
                """,
                (name, phone, address, total),
            )
            conn.commit()
            conn.close()
            return self._send_json(201, {"order_code": order_code, "total": total, "shipping_fee": shipping_fee, "subtotal": subtotal})

        if path == "/api/admin/login":
            username = str(data.get("username", "")).strip()
            password = str(data.get("password", "")).strip()
            conn = get_conn()
            user = conn.execute(
                "SELECT * FROM admin_users WHERE username = ? AND password_hash = ?",
                (username, hash_password(password)),
            ).fetchone()
            conn.close()
            if not user:
                return self._send_json(401, {"error": "Invalid username or password"})
            token = create_session(user["id"])
            return self._send_json(
                200,
                {
                    "token": token,
                    "user": {"id": user["id"], "username": user["username"], "full_name": user["full_name"], "role": user["role"]},
                },
            )

        if path == "/api/admin/logout":
            auth = self.headers.get("Authorization", "")
            token = auth.replace("Bearer ", "").strip()
            if token:
                conn = get_conn()
                conn.execute("DELETE FROM admin_sessions WHERE token = ?", (token,))
                conn.commit()
                conn.close()
            return self._send_json(200, {"ok": True})

        if path == "/api/admin/products":
            if not self._require_admin():
                return
            name = str(data.get("name", "")).strip()
            price = int(data.get("price", 0))
            regular_price = int(data.get("regular_price", price))
            if not name or price <= 0:
                return self._send_json(400, {"error": "Valid product name and price are required"})

            on_sale = 1 if price < regular_price else 0
            disc = round((regular_price - price) * 100 / regular_price) if on_sale and regular_price > 0 else 0
            cat_slug = str(data.get("category_slug", "wellness")).strip()
            cat_name = str(data.get("category_name", "সুস্থতা")).strip()
            thumb = str(data.get("thumbnail", "assets/images/Honey.webp")).strip()
            stock_qty = int(data.get("stock_qty", 50))
            in_stock = 1 if stock_qty > 0 else 0

            conn = get_conn()
            cur = conn.execute(
                """
                INSERT INTO products (
                    name, slug, price, regular_price, on_sale, discount_percent,
                    categories_json, category_slugs_json, images_json, thumbnail,
                    in_stock, stock_qty, short_description, description
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    name, name.lower().replace(" ", "-"), price, regular_price, on_sale, disc,
                    json.dumps([cat_name], ensure_ascii=False),
                    json.dumps([cat_slug], ensure_ascii=False),
                    json.dumps([thumb], ensure_ascii=False),
                    thumb, in_stock, stock_qty,
                    str(data.get("short_description", "")),
                    str(data.get("description", "")),
                ),
            )
            new_id = cur.lastrowid
            row = conn.execute("SELECT * FROM products WHERE id = ?", (new_id,)).fetchone()
            conn.commit()
            conn.close()
            return self._send_json(201, {"product": row_to_product(row)})

        return self._send_json(404, {"error": "Endpoint not found"})

    def do_PUT(self):
        parsed = urlparse(self.path)
        path = parsed.path
        data = self._read_json()

        if re.match(r"^/api/admin/products/\d+$", path):
            if not self._require_admin():
                return
            pid = int(path.split("/")[-1])
            conn = get_conn()
            existing = conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone()
            if not existing:
                conn.close()
                return self._send_json(404, {"error": "Product not found"})

            name = str(data.get("name", existing["name"])).strip()
            try:
                price = int(data.get("price", existing["price"]))
                regular_price = int(data.get("regular_price", existing["regular_price"]))
                stock_qty = int(data.get("stock_qty", existing["stock_qty"]))
            except (TypeError, ValueError):
                conn.close()
                return self._send_json(400, {"error": "Invalid numeric values."})
            if not name or price <= 0 or regular_price < 0 or stock_qty < 0:
                conn.close()
                return self._send_json(400, {"error": "Invalid product name, price, or stock quantity."})
            on_sale = 1 if price < regular_price else 0
            disc = round((regular_price - price) * 100 / regular_price) if on_sale and regular_price > 0 else 0
            in_stock = 1 if data.get("in_stock", stock_qty > 0) and stock_qty > 0 else 0
            thumb = str(data.get("thumbnail", existing["thumbnail"])).strip()
            existing_imgs = json.loads(existing["images_json"] or "[]")
            next_imgs = existing_imgs if (thumb == existing["thumbnail"] and existing_imgs) else [thumb] + [u for u in existing_imgs if u not in (existing["thumbnail"], thumb)]

            cats_json = existing["categories_json"]
            slugs_json = existing["category_slugs_json"]
            if "category_name" in data and "category_slug" in data:
                cats_json = json.dumps([data["category_name"]], ensure_ascii=False)
                slugs_json = json.dumps([data["category_slug"]], ensure_ascii=False)

            conn.execute(
                """
                UPDATE products SET
                    name = ?, price = ?, regular_price = ?, on_sale = ?, discount_percent = ?,
                    stock_qty = ?, in_stock = ?, thumbnail = ?, images_json = ?,
                    categories_json = ?, category_slugs_json = ?,
                    short_description = ?, description = ?
                WHERE id = ?
                """,
                (
                    name, price, regular_price, on_sale, disc,
                    stock_qty, in_stock, thumb, json.dumps(next_imgs, ensure_ascii=False),
                    cats_json, slugs_json,
                    str(data.get("short_description", existing["short_description"])),
                    str(data.get("description", existing["description"])),
                    pid,
                ),
            )
            row = conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone()
            conn.commit()
            conn.close()
            return self._send_json(200, {"product": row_to_product(row)})

        if path == "/api/admin/settings":
            if not self._require_admin():
                return
            conn = get_conn()
            for k, v in data.items():
                conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (str(k), str(v)))
            conn.commit()
            conn.close()
            return self._send_json(200, {"ok": True})

        return self._send_json(404, {"error": "Endpoint not found"})

    def do_PATCH(self):
        parsed = urlparse(self.path)
        path = parsed.path
        data = self._read_json()

        if re.match(r"^/api/admin/orders/\d+$", path):
            if not self._require_admin():
                return
            oid = int(path.split("/")[-1])
            conn = get_conn()
            existing = conn.execute("SELECT * FROM orders WHERE id = ?", (oid,)).fetchone()
            if not existing:
                conn.close()
                return self._send_json(404, {"error": "Order not found"})

            status = str(data.get("status", existing["status"]))
            payment_status = str(data.get("payment_status", existing["payment_status"]))
            conn.execute(
                "UPDATE orders SET status = ?, payment_status = ? WHERE id = ?",
                (status, payment_status, oid),
            )
            row = conn.execute("SELECT * FROM orders WHERE id = ?", (oid,)).fetchone()
            conn.commit()
            conn.close()
            return self._send_json(200, {"order": row_to_order(row)})

        return self._send_json(404, {"error": "Endpoint not found"})

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if re.match(r"^/api/admin/orders/\d+$", path):
            if not self._require_admin():
                return
            oid = int(path.split("/")[-1])
            conn = get_conn()
            conn.execute("DELETE FROM orders WHERE id = ?", (oid,))
            conn.commit()
            conn.close()
            return self._send_json(200, {"ok": True})

        if re.match(r"^/api/admin/products/\d+$", path):
            if not self._require_admin():
                return
            pid = int(path.split("/")[-1])
            conn = get_conn()
            conn.execute("DELETE FROM products WHERE id = ?", (pid,))
            conn.commit()
            conn.close()
            return self._send_json(200, {"ok": True})

        return self._send_json(404, {"error": "Endpoint not found"})

    def _serve_static(self, req_path: str):
        if req_path == "/" or req_path == "":
            req_path = "/index.html"
        rel = req_path.lstrip("/")
        full_path = os.path.normpath(os.path.join(BASE_DIR, rel))
        if os.path.commonpath([BASE_DIR, full_path]) != BASE_DIR or not os.path.isfile(full_path):
            self.send_response(404)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"404 Not Found")
            return

        ctype, _ = mimetypes.guess_type(full_path)
        if not ctype:
            ctype = "application/octet-stream"
        with open(full_path, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    init_db()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), KaronBazarHandler)
    print(f"karonbazar.com server running on http://localhost:{PORT}")
    server.serve_forever()
