/**
 * karonbazar.com — Cloudflare Worker (Static Assets + D1 REST API)
 */

async function hashPassword(pw) {
  const data = new TextEncoder().encode("kb_salt_2026_" + pw);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    }
  });
}

function rowToProduct(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    price: row.price,
    regular_price: row.regular_price,
    on_sale: Boolean(row.on_sale),
    discount_percent: row.discount_percent,
    categories: JSON.parse(row.categories_json || "[]"),
    category_slugs: JSON.parse(row.category_slugs_json || "[]"),
    images: JSON.parse(row.images_json || "[]"),
    thumbnail: row.thumbnail,
    rating: row.rating,
    review_count: row.review_count,
    in_stock: Boolean(row.in_stock),
    stock_qty: row.stock_qty,
    short_description: row.short_description,
    description: row.description,
    created_at: row.created_at
  };
}

function rowToOrder(row) {
  return {
    id: row.id,
    order_code: row.order_code,
    customer_name: row.customer_name,
    phone: row.phone,
    address: row.address,
    zone: row.zone,
    shipping_fee: row.shipping_fee,
    subtotal: row.subtotal,
    total: row.total,
    payment_method: row.payment_method,
    payment_status: row.payment_status,
    status: row.status,
    items: JSON.parse(row.items_json || "[]"),
    note: row.note,
    created_at: row.created_at
  };
}

async function requireAdmin(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;
  const user = await env.DB.prepare(
    `SELECT u.id, u.username, u.full_name, u.role
     FROM admin_sessions s
     JOIN admin_users u ON u.id = s.user_id
     WHERE s.token = ?`
  )
    .bind(token)
    .first();
  return user || null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (method === "OPTIONS") {
      return json({}, 204);
    }

    if (!path.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    try {
      // ---- Public APIs ----
      if (path === "/api/products" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM products ORDER BY id DESC").all();
        let products = results.map(rowToProduct);
        const cat = (url.searchParams.get("category") || "").trim();
        const search = (url.searchParams.get("search") || "").trim().toLowerCase();
        if (cat && cat !== "all") {
          products = products.filter((p) => p.category_slugs.includes(cat));
        }
        if (search) {
          products = products.filter(
            (p) =>
              p.name.toLowerCase().includes(search) ||
              p.categories.some((c) => c.toLowerCase().includes(search))
          );
        }
        return json({ products });
      }

      if (/^\/api\/products\/\d+$/.test(path) && method === "GET") {
        const pid = Number(path.split("/").pop());
        const row = await env.DB.prepare("SELECT * FROM products WHERE id = ?").bind(pid).first();
        if (!row) return json({ error: "Product not found" }, 404);
        return json({ product: rowToProduct(row) });
      }

      if (path === "/api/settings" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
        const settings = {};
        for (const r of results) settings[r.key] = r.value;
        return json({ settings });
      }

      if (path === "/api/orders/track" && method === "GET") {
        const phone = (url.searchParams.get("phone") || "").trim();
        const { results } = await env.DB.prepare("SELECT * FROM orders WHERE phone = ? ORDER BY id DESC")
          .bind(phone)
          .all();
        return json({ orders: results.map(rowToOrder) });
      }

      if (path === "/api/orders" && method === "POST") {
        const data = await request.json().catch(() => ({}));
        const name = String(data.customer_name || "").trim();
        const phone = String(data.phone || "").trim();
        const address = String(data.address || "").trim();
        const items = Array.isArray(data.items) ? data.items : [];
        if (!name || !phone || !address || !items.length) {
          return json({ error: "Name, phone, address, and items are required." }, 400);
        }
        const zone = data.zone || "dhaka";
        const subtotal = items.reduce((s, i) => s + Number(i.price || 0) * Number(i.qty || 1), 0);
        const shipping_fee = subtotal >= 1500 ? 0 : zone === "dhaka" ? 80 : 150;
        const total = subtotal + shipping_fee;
        const order_code = "#KB-" + Math.floor(100000 + Math.random() * 900000);

        await env.DB.prepare(
          `INSERT INTO orders (
            order_code, customer_name, phone, address, zone, shipping_fee,
            subtotal, total, payment_method, payment_status, status, items_json, note
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Unpaid', 'Pending', ?, ?)`
        )
          .bind(
            order_code,
            name,
            phone,
            address,
            zone,
            shipping_fee,
            subtotal,
            total,
            data.payment_method || "Cash on Delivery",
            JSON.stringify(items),
            String(data.note || "")
          )
          .run();

        await env.DB.prepare(
          `INSERT INTO customers (name, phone, address, total_orders, total_spent)
           VALUES (?, ?, ?, 1, ?)
           ON CONFLICT(phone) DO UPDATE SET
             name = excluded.name,
             address = excluded.address,
             total_orders = total_orders + 1,
             total_spent = total_spent + excluded.total_spent`
        )
          .bind(name, phone, address, total)
          .run();

        return json({ order_code, total, shipping_fee }, 201);
      }

      // ---- Admin Auth ----
      if (path === "/api/admin/login" && method === "POST") {
        const data = await request.json().catch(() => ({}));
        const username = String(data.username || "").trim();
        const password = String(data.password || "").trim();
        const hash = await hashPassword(password);
        const user = await env.DB.prepare(
          "SELECT id, username, full_name, role FROM admin_users WHERE username = ? AND password_hash = ?"
        )
          .bind(username, hash)
          .first();
        if (!user) return json({ error: "Invalid username or password" }, 401);

        const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
        await env.DB.prepare("INSERT INTO admin_sessions (token, user_id) VALUES (?, ?)").bind(token, user.id).run();
        return json({ token, user });
      }

      if (path === "/api/admin/logout" && method === "POST") {
        const auth = request.headers.get("Authorization") || "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
        if (token) {
          await env.DB.prepare("DELETE FROM admin_sessions WHERE token = ?").bind(token).run();
        }
        return json({ ok: true });
      }

      // ---- Protected Admin APIs ----
      const admin = await requireAdmin(request, env);
      if (!admin) return json({ error: "Unauthorized. Please log in." }, 401);

      if (path === "/api/admin/me" && method === "GET") {
        return json({ user: admin });
      }

      if (path === "/api/admin/dashboard" && method === "GET") {
        const ordersRes = await env.DB.prepare("SELECT * FROM orders ORDER BY id DESC").all();
        const prodsRes = await env.DB.prepare("SELECT * FROM products").all();
        const custCountRow = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM customers").first();

        const orders = ordersRes.results.map(rowToOrder);
        const products = prodsRes.results.map(rowToProduct);

        const total_revenue = orders.filter((o) => o.status !== "Cancelled").reduce((s, o) => s + o.total, 0);
        const status_breakdown = { Pending: 0, Packaging: 0, Shipped: 0, Delivered: 0, Cancelled: 0 };
        for (const o of orders) {
          if (o.status in status_breakdown) status_breakdown[o.status]++;
        }
        const unpaid_orders = orders.filter((o) => o.payment_status === "Unpaid" && o.status !== "Cancelled").length;
        const out_of_stock = products.filter((p) => !p.in_stock || p.stock_qty <= 0).length;

        const prodSales = {};
        for (const o of orders) {
          if (o.status === "Cancelled") continue;
          for (const item of o.items) {
            const pid = item.id;
            if (!prodSales[pid]) prodSales[pid] = { name: item.name || "", qty: 0, revenue: 0 };
            prodSales[pid].qty += Number(item.qty || 1);
            prodSales[pid].revenue += Number(item.qty || 1) * Number(item.price || 0);
          }
        }
        const top_products = Object.values(prodSales)
          .sort((a, b) => b.revenue - a.revenue)
          .slice(0, 5);

        const category_counts = {};
        for (const p of products) {
          for (const c of p.categories) category_counts[c] = (category_counts[c] || 0) + 1;
        }

        return json({
          kpis: {
            total_revenue,
            total_orders: orders.length,
            total_products: products.length,
            total_customers: custCountRow ? custCountRow.cnt : 0,
            unpaid_orders,
            out_of_stock
          },
          status_breakdown,
          top_products,
          category_counts,
          recent_orders: orders.slice(0, 6)
        });
      }

      if (path === "/api/admin/orders" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM orders ORDER BY id DESC").all();
        let orders = results.map(rowToOrder);
        const st = url.searchParams.get("status") || "all";
        const q = (url.searchParams.get("search") || "").trim().toLowerCase();
        if (st !== "all") orders = orders.filter((o) => o.status.toLowerCase() === st.toLowerCase());
        if (q) {
          orders = orders.filter(
            (o) =>
              o.order_code.toLowerCase().includes(q) ||
              o.customer_name.toLowerCase().includes(q) ||
              o.phone.toLowerCase().includes(q)
          );
        }
        return json({ orders });
      }

      if (/^\/api\/admin\/orders\/\d+$/.test(path)) {
        const oid = Number(path.split("/").pop());
        if (method === "PATCH") {
          const data = await request.json().catch(() => ({}));
          const existing = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(oid).first();
          if (!existing) return json({ error: "Order not found" }, 404);
          const status = String(data.status || existing.status);
          const payment_status = String(data.payment_status || existing.payment_status);
          await env.DB.prepare("UPDATE orders SET status = ?, payment_status = ? WHERE id = ?")
            .bind(status, payment_status, oid)
            .run();
          const updated = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(oid).first();
          return json({ order: rowToOrder(updated) });
        }
        if (method === "DELETE") {
          await env.DB.prepare("DELETE FROM orders WHERE id = ?").bind(oid).run();
          return json({ ok: true });
        }
      }

      if (path === "/api/admin/products") {
        if (method === "GET") {
          const { results } = await env.DB.prepare("SELECT * FROM products ORDER BY id DESC").all();
          return json({ products: results.map(rowToProduct) });
        }
        if (method === "POST") {
          const data = await request.json().catch(() => ({}));
          const name = String(data.name || "").trim();
          const price = Number(data.price || 0);
          const regular_price = Number(data.regular_price || price);
          if (!name || price <= 0) return json({ error: "Valid product name and price are required" }, 400);
          const on_sale = price < regular_price ? 1 : 0;
          const disc = on_sale && regular_price > 0 ? Math.round(((regular_price - price) * 100) / regular_price) : 0;
          const cat_slug = String(data.category_slug || "wellness").trim();
          const cat_name = String(data.category_name || "সুস্থতা").trim();
          const thumb = String(data.thumbnail || "assets/images/Honey.webp").trim();
          const stock_qty = Number(data.stock_qty ?? 50);
          const in_stock = stock_qty > 0 ? 1 : 0;

          const res = await env.DB.prepare(
            `INSERT INTO products (
              name, slug, price, regular_price, on_sale, discount_percent,
              categories_json, category_slugs_json, images_json, thumbnail,
              in_stock, stock_qty, short_description, description
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(
              name,
              name.toLowerCase().replace(/\s+/g, "-"),
              price,
              regular_price,
              on_sale,
              disc,
              JSON.stringify([cat_name]),
              JSON.stringify([cat_slug]),
              JSON.stringify([thumb]),
              thumb,
              in_stock,
              stock_qty,
              String(data.short_description || ""),
              String(data.description || "")
            )
            .run();

          const created = await env.DB.prepare("SELECT * FROM products WHERE id = ?")
            .bind(res.meta.last_row_id)
            .first();
          return json({ product: rowToProduct(created) }, 201);
        }
      }

      if (/^\/api\/admin\/products\/\d+$/.test(path)) {
        const pid = Number(path.split("/").pop());
        if (method === "PUT") {
          const data = await request.json().catch(() => ({}));
          const existing = await env.DB.prepare("SELECT * FROM products WHERE id = ?").bind(pid).first();
          if (!existing) return json({ error: "Product not found" }, 404);

          const name = String(data.name ?? existing.name).trim();
          const price = Number(data.price ?? existing.price);
          const regular_price = Number(data.regular_price ?? existing.regular_price);
          const on_sale = price < regular_price ? 1 : 0;
          const disc = on_sale && regular_price > 0 ? Math.round(((regular_price - price) * 100) / regular_price) : 0;
          const stock_qty = Number(data.stock_qty ?? existing.stock_qty);
          const in_stock = stock_qty > 0 ? 1 : 0;
          const thumb = String(data.thumbnail ?? existing.thumbnail).trim();
          const cats_json = data.category_name ? JSON.stringify([data.category_name]) : existing.categories_json;
          const slugs_json = data.category_slug ? JSON.stringify([data.category_slug]) : existing.category_slugs_json;

          await env.DB.prepare(
            `UPDATE products SET
              name = ?, price = ?, regular_price = ?, on_sale = ?, discount_percent = ?,
              stock_qty = ?, in_stock = ?, thumbnail = ?, images_json = ?,
              categories_json = ?, category_slugs_json = ?
             WHERE id = ?`
          )
            .bind(name, price, regular_price, on_sale, disc, stock_qty, in_stock, thumb, JSON.stringify([thumb]), cats_json, slugs_json, pid)
            .run();

          const updated = await env.DB.prepare("SELECT * FROM products WHERE id = ?").bind(pid).first();
          return json({ product: rowToProduct(updated) });
        }
        if (method === "DELETE") {
          await env.DB.prepare("DELETE FROM products WHERE id = ?").bind(pid).run();
          return json({ ok: true });
        }
      }

      if (path === "/api/admin/customers" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM customers ORDER BY total_spent DESC").all();
        return json({ customers: results });
      }

      if (path === "/api/admin/settings" && method === "PUT") {
        const data = await request.json().catch(() => ({}));
        for (const [k, v] of Object.entries(data)) {
          await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)")
            .bind(String(k), String(v))
            .run();
        }
        return json({ ok: true });
      }

      return json({ error: "Endpoint not found" }, 404);
    } catch (err) {
      console.error(JSON.stringify({ error: err.message, path }));
      return json({ error: err.message || "Internal Server Error" }, 500);
    }
  }
};
