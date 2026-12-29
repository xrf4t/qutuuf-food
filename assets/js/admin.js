/**
 * Qutuuf — Admin Panel Frontend Controller
 */
(function () {
  'use strict';

  const TOKEN_KEY = 'kb_admin_token';
  let currentTab = 'dashboard';
  let currentOrderStatus = 'all';
  let currentOrderSearch = '';
  let currentProdSearch = '';
  const productsById = new Map();
  const ordersById = new Map();

  const CATEGORIES = [
    { slug: 'honey', name: 'মধু' },
    { slug: 'wellness', name: 'সুস্থতা' },
    { slug: 'spices', name: 'মসলা' },
    { slug: 'herbs', name: 'ভেষজ' },
    { slug: 'nuts', name: 'বাদাম' },
    { slug: 'oil', name: 'তেল' },
    { slug: 'ghee', name: 'ঘি' },
    { slug: 'dates', name: 'খেজুর' }
  ];

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
  }
  function setToken(t) {
    try { localStorage.setItem(TOKEN_KEY, t); } catch {}
  }
  function clearToken() {
    try { localStorage.removeItem(TOKEN_KEY); } catch {}
  }

  function fmt(n) { return '৳ ' + Number(n || 0).toLocaleString('en-US'); }
  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  async function api(url, opts = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    const token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(url, { ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      clearToken();
      showLogin();
      throw new Error('Unauthorized');
    }
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  function showLogin() {
    document.getElementById('admLoginView').style.display = 'flex';
    document.getElementById('admShell').style.display = 'none';
  }

  function showShell(user) {
    document.getElementById('admLoginView').style.display = 'none';
    document.getElementById('admShell').style.display = 'flex';
    if (user) document.getElementById('admAdminName').textContent = user.full_name || user.username;
    loadTab(currentTab);
  }

  function openModal(html) {
    document.getElementById('admModalBox').innerHTML = html;
    document.getElementById('admModalBackdrop').classList.add('open');
  }

  function closeModal() {
    document.getElementById('admModalBackdrop').classList.remove('open');
  }

  document.getElementById('admModalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'admModalBackdrop') closeModal();
  });

  // ---------- Tab Router ----------
  async function loadTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.adm-nav-btn[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    const titles = {
      dashboard: 'ড্যাশবোর্ড ওভারভিউ',
      orders: 'অর্ডার ম্যানেজমেন্ট',
      products: 'পণ্য ও ইনভেন্টরি ম্যানেজমেন্ট',
      coupons: 'কুপন ও ডিসকাউন্ট কোড',
      customers: 'কাস্টমার তালিকা',
      settings: 'স্টোর সেটিংস'
    };
    document.getElementById('admPageTitle').textContent = titles[tab] || 'অ্যাডমিন';
    const mainEl = document.getElementById('admMainContent');
    if (mainEl) {
      mainEl.innerHTML = `<div class="adm-panel" style="text-align:center;padding:36px;color:var(--adm-muted);">ডাটা লোড হচ্ছে...</div>`;
    }

    try {
      if (tab === 'dashboard') await renderDashboard();
      else if (tab === 'orders') await renderOrders();
      else if (tab === 'products') await renderProducts();
      else if (tab === 'coupons') await renderCoupons();
      else if (tab === 'customers') await renderCustomers();
      else if (tab === 'settings') await renderSettings();
    } catch (err) {
      if (err.message !== 'Unauthorized' && mainEl) {
        mainEl.innerHTML = `
          <div class="adm-panel" style="text-align:center;padding:36px;">
            <p style="color:var(--adm-danger);font-weight:700;margin:0 0 12px;">তথ্য লোড করতে সমস্যা হয়েছে: ${esc(err.message)}</p>
            <button type="button" class="adm-btn adm-btn--primary" onclick="window.KB_ADMIN.loadTab('${esc(tab)}')">আবার চেষ্টা করুন</button>
          </div>`;
      }
    }
  }

  // ---------- 1. Dashboard ----------
  async function renderDashboard() {
    const data = await api('/api/admin/dashboard');
    const k = data.kpis;
    const sb = data.status_breakdown;
    document.getElementById('navPendingBadge').textContent = sb.Pending || 0;

    const maxCat = Math.max(1, ...Object.values(data.category_counts));
    const catBars = Object.entries(data.category_counts)
      .map(([name, cnt]) => {
        const pct = Math.round((cnt / maxCat) * 100);
        return `
          <div style="margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:4px;">
              <span>${esc(name)}</span><span>${cnt}টি পণ্য</span>
            </div>
            <div style="height:8px;background:#F1F5F9;border-radius:999px;overflow:hidden;">
              <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#15582D,#2E8B57);"></div>
            </div>
          </div>`;
      })
      .join('');

    document.getElementById('admMainContent').innerHTML = `
      <div class="adm-kpi-grid">
        <div class="adm-kpi-card">
          <div class="adm-kpi-top"><span class="adm-kpi-icon">💰</span><span class="adm-badge adm-badge--Delivered">+১২.৫%</span></div>
          <div class="adm-kpi-val">${fmt(k.total_revenue)}</div>
          <div class="adm-kpi-label">মোট বিক্রি (Revenue)</div>
        </div>
        <div class="adm-kpi-card">
          <div class="adm-kpi-top"><span class="adm-kpi-icon">📦</span><span class="adm-badge adm-badge--Shipped">${sb.Pending} নতুন</span></div>
          <div class="adm-kpi-val">${k.total_orders}</div>
          <div class="adm-kpi-label">মোট অর্ডার</div>
        </div>
        <div class="adm-kpi-card">
          <div class="adm-kpi-top"><span class="adm-kpi-icon">🛒</span><span class="adm-badge adm-badge--Pending">${k.out_of_stock} স্টক আউট</span></div>
          <div class="adm-kpi-val">${k.total_products}</div>
          <div class="adm-kpi-label">মোট পণ্য</div>
        </div>
        <div class="adm-kpi-card">
          <div class="adm-kpi-top"><span class="adm-kpi-icon">👥</span><span class="adm-badge adm-badge--Delivered">Active</span></div>
          <div class="adm-kpi-val">${k.total_customers}</div>
          <div class="adm-kpi-label">মোট কাস্টমার</div>
        </div>
      </div>

      <!-- 6amMart Style Order Lifecycle Strip -->
      <div class="adm-status-strip">
        <div class="adm-status-tile"><span>Pending</span><strong style="color:var(--adm-warn);">${sb.Pending}</strong></div>
        <div class="adm-status-tile"><span>Packaging</span><strong style="color:#3730A3;">${sb.Packaging}</strong></div>
        <div class="adm-status-tile"><span>Shipped</span><strong style="color:var(--adm-info);">${sb.Shipped}</strong></div>
        <div class="adm-status-tile"><span>Delivered</span><strong style="color:var(--adm-success);">${sb.Delivered}</strong></div>
        <div class="adm-status-tile"><span>Cancelled</span><strong style="color:var(--adm-danger);">${sb.Cancelled}</strong></div>
        <div class="adm-status-tile"><span>Unpaid COD</span><strong style="color:var(--adm-primary);">${k.unpaid_orders}</strong></div>
      </div>

      <div class="adm-panel" style="margin-bottom:18px;">
        <div class="adm-panel-head">
          <h2>📅 সাপ্তাহিক ও মাসিক হিসাব (Weekly &amp; Monthly Accounts)</h2>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-bottom:16px;">
          <div style="background:#F8FAFC;border:1px solid var(--adm-border);border-radius:12px;padding:14px;">
            <div style="font-size:12.5px;color:var(--adm-muted);font-weight:700;">আজকের হিসাব (Today)</div>
            <div style="font-size:22px;font-weight:800;color:var(--adm-primary);margin:4px 0;">${fmt((data.periods && data.periods.today ? data.periods.today.revenue : 0))}</div>
            <div style="font-size:12.5px;color:var(--adm-muted);">অর্ডার: <strong>${data.periods && data.periods.today ? data.periods.today.orders : 0}</strong>টি • ছাড়: ${fmt(data.periods && data.periods.today ? data.periods.today.discount : 0)}</div>
          </div>
          <div style="background:#EFF7F2;border:1px solid #C6E3D0;border-radius:12px;padding:14px;">
            <div style="font-size:12.5px;color:var(--adm-primary);font-weight:700;">সাপ্তাহিক হিসাব (গত ৭ দিন)</div>
            <div style="font-size:22px;font-weight:800;color:var(--adm-primary-dark);margin:4px 0;">${fmt((data.periods && data.periods.weekly ? data.periods.weekly.revenue : 0))}</div>
            <div style="font-size:12.5px;color:var(--adm-muted);">অর্ডার: <strong>${data.periods && data.periods.weekly ? data.periods.weekly.orders : 0}</strong>টি • ডেলিভারি: ${fmt(data.periods && data.periods.weekly ? data.periods.weekly.shipping : 0)}</div>
          </div>
          <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:12px;padding:14px;">
            <div style="font-size:12.5px;color:#B45309;font-weight:700;">মাসিক হিসাব (গত ৩০ দিন)</div>
            <div style="font-size:22px;font-weight:800;color:#92400E;margin:4px 0;">${fmt((data.periods && data.periods.monthly ? data.periods.monthly.revenue : 0))}</div>
            <div style="font-size:12.5px;color:var(--adm-muted);">অর্ডার: <strong>${data.periods && data.periods.monthly ? data.periods.monthly.orders : 0}</strong>টি • ছাড়: ${fmt(data.periods && data.periods.monthly ? data.periods.monthly.discount : 0)}</div>
          </div>
        </div>
        ${data.daily_7 && data.daily_7.length ? `
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:8px;align-items:end;height:90px;padding-top:10px;border-top:1px solid var(--adm-border);">
            ${(() => {
              const mx = Math.max(1, ...data.daily_7.map((d) => d.revenue));
              return data.daily_7.map((d) => {
                const h = Math.max(6, Math.round((d.revenue / mx) * 56));
                return `<div style="text-align:center;" title="${d.label}: ${fmt(d.revenue)} (${d.orders}টি)">
                  <div style="height:${h}px;background:linear-gradient(180deg,#15582D,#4ADE80);border-radius:6px 6px 0 0;margin:0 auto;max-width:34px;"></div>
                  <div style="font-size:11px;color:var(--adm-muted);margin-top:4px;">${esc(d.label)}</div>
                </div>`;
              }).join('');
            })()}
          </div>
        ` : ''}
      </div>

      <div class="adm-grid-2">
        <div class="adm-panel" style="margin-bottom:0;">
          <div class="adm-panel-head"><h2>ক্যাটাগরি অনুযায়ী পণ্য</h2></div>
          ${catBars}
        </div>
        <div class="adm-panel" style="margin-bottom:0;">
          <div class="adm-panel-head"><h2>সর্বাধিক বিক্রিত পণ্য</h2></div>
          ${data.top_products.length ? data.top_products.map((tp) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #F1F5F9;">
              <div>
                <div style="font-weight:700;font-size:13.5px;">${esc(tp.name)}</div>
                <div style="font-size:12px;color:var(--adm-muted);">${tp.qty}টি বিক্রি</div>
              </div>
              <strong style="color:var(--adm-primary);">${fmt(tp.revenue)}</strong>
            </div>`).join('') : '<p style="color:var(--adm-muted);">তথ্য নেই</p>'}
        </div>
      </div>

      <div class="adm-panel" style="margin-top:20px;">
        <div class="adm-panel-head">
          <h2>সাম্প্রতিক অর্ডারসমূহ</h2>
          <button type="button" class="adm-btn adm-btn--primary" onclick="window.KB_ADMIN.loadTab('orders')">সকল অর্ডার দেখুন</button>
        </div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead>
              <tr><th>অর্ডার আইডি</th><th>কাস্টমার</th><th>ফোন</th><th>মোট</th><th>পেমেন্ট</th><th>স্ট্যাটাস</th></tr>
            </thead>
            <tbody>
              ${data.recent_orders.length ? data.recent_orders.map((o) => `
                <tr>
                  <td><strong>${esc(o.order_code)}</strong></td>
                  <td>${esc(o.customer_name)}</td>
                  <td>${esc(o.phone)}</td>
                  <td><strong>${fmt(o.total)}</strong></td>
                  <td><span class="adm-badge adm-badge--${o.payment_status}">${o.payment_status}</span></td>
                  <td><span class="adm-badge adm-badge--${o.status}">${o.status}</span></td>
                </tr>`).join('') : '<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--adm-muted);">কোনো অর্ডার নেই</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ---------- 2. Orders ----------
  async function renderOrders(statusFilter = currentOrderStatus, search = currentOrderSearch) {
    currentOrderStatus = statusFilter;
    currentOrderSearch = search;
    const data = await api(`/api/admin/orders?status=${encodeURIComponent(statusFilter)}&search=${encodeURIComponent(search)}`);
    const orders = data.orders;
    ordersById.clear();
    for (const o of orders) ordersById.set(o.id, o);
    if (statusFilter === 'all' && !search) {
      const pendingCnt = orders.filter((o) => o.status === 'Pending').length;
      const badge = document.getElementById('navPendingBadge');
      if (badge) badge.textContent = pendingCnt;
    }

    document.getElementById('admMainContent').innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${['all', 'Pending', 'Packaging', 'Shipped', 'Delivered', 'Cancelled'].map((st) => `
              <button type="button" class="adm-btn ${statusFilter === st ? 'adm-btn--primary' : 'adm-btn--ghost'}" onclick="window.KB_ADMIN.filterOrders('${st}')">
                ${st === 'all' ? 'সকল' : st}
              </button>`).join('')}
          </div>
          <input type="text" id="admOrderSearch" class="adm-input" style="max-width:260px;" placeholder="আইডি, নাম বা ফোন দিয়ে খুঁজুন..." value="${esc(search)}">
        </div>

        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead>
              <tr><th>অর্ডার আইডি</th><th>কাস্টমার ও ঠিকানা</th><th>পণ্যসমূহ</th><th>মোট</th><th>পেমেন্ট</th><th>স্ট্যাটাস পরিবর্তন</th><th>অ্যাকশন</th></tr>
            </thead>
            <tbody>
              ${orders.length ? orders.map((o) => `
                <tr>
                  <td><strong>${esc(o.order_code)}</strong><div style="font-size:11.5px;color:var(--adm-muted);">${esc(o.created_at)}</div></td>
                  <td><strong>${esc(o.customer_name)}</strong> (${esc(o.phone)})<div style="font-size:12px;color:var(--adm-muted);max-width:220px;">${esc(o.address)}</div></td>
                  <td>${o.items.map((i) => `<div style="font-size:12.5px;">• ${esc(i.name)} × ${i.qty}</div>`).join('')}</td>
                  <td><strong>${fmt(o.total)}</strong>${o.coupon_code ? `<div style="font-size:11px;color:var(--adm-success);">🎟️ ${esc(o.coupon_code)} (-${fmt(o.discount_amount)})</div>` : ''}</td>
                  <td>
                    <select class="adm-input" style="padding:4px 8px;font-size:12px;width:auto;" onchange="window.KB_ADMIN.updateOrder(${o.id}, null, this.value)">
                      <option value="Unpaid" ${o.payment_status === 'Unpaid' ? 'selected' : ''}>Unpaid</option>
                      <option value="Paid" ${o.payment_status === 'Paid' ? 'selected' : ''}>Paid</option>
                    </select>
                  </td>
                  <td>
                    <select class="adm-input" style="padding:4px 8px;font-size:12px;width:auto;margin-bottom:4px;" onchange="window.KB_ADMIN.updateOrder(${o.id}, this.value, null)">
                      ${['Pending', 'Packaging', 'Shipped', 'Delivered', 'Cancelled'].map((s) => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                    </select>
                    <div style="display:flex;gap:4px;">
                      <select id="cour-${o.id}" class="adm-input" style="padding:3px 6px;font-size:11.5px;width:auto;">
                        ${['', 'Steadfast', 'Pathao', 'RedX', 'Own'].map((c) => `<option value="${c}" ${o.courier_name === c ? 'selected' : ''}>${c || 'কুরিয়ার'}</option>`).join('')}
                      </select>
                      <input type="text" id="trk-${o.id}" class="adm-input" placeholder="ট্র্যাকিং" value="${esc(o.tracking_code || '')}" style="padding:3px 6px;font-size:11.5px;width:85px;">
                      <button type="button" class="adm-btn adm-btn--ghost" style="padding:3px 7px;font-size:11px;" onclick="window.KB_ADMIN.saveCourier(${o.id})">সেভ</button>
                    </div>
                  </td>
                  <td>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <button type="button" class="adm-btn adm-btn--ghost" style="padding:5px 10px;font-size:12px;" onclick="window.KB_ADMIN.printInvoice(${o.id})">🖨️ ইনভয়েস</button>
                      <button type="button" class="adm-btn adm-btn--danger" style="padding:5px 10px;font-size:12px;" onclick="window.KB_ADMIN.deleteOrder(${o.id})">মুছুন</button>
                    </div>
                  </td>
                </tr>`).join('') : '<tr><td colspan="7" style="text-align:center;padding:28px;color:var(--adm-muted);">কোনো অর্ডার পাওয়া যায়নি</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    let searchTimer = null;
    const orderSearchEl = document.getElementById('admOrderSearch');
    orderSearchEl.addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        const val = e.target.value;
        renderOrders(statusFilter, val).then(() => {
          const el = document.getElementById('admOrderSearch');
          if (el) {
            el.focus();
            el.setSelectionRange(val.length, val.length);
          }
        });
      }, 250);
    });
  }

  // ---------- 3. Products ----------
  async function renderProducts(search = currentProdSearch) {
    currentProdSearch = search;
    const data = await api('/api/admin/products');
    productsById.clear();
    for (const p of data.products) productsById.set(p.id, p);
    let products = data.products;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      products = products.filter((p) => p.name.toLowerCase().includes(q));
    }

    document.getElementById('admMainContent').innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head">
          <input type="text" id="admProdSearch" class="adm-input" style="max-width:300px;" placeholder="পণ্যের নাম দিয়ে খুঁজুন..." value="${esc(search)}">
          <button type="button" class="adm-btn adm-btn--primary" onclick="window.KB_ADMIN.openProductModal()">+ নতুন পণ্য যোগ করুন</button>
        </div>

        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead>
              <tr><th>পণ্য</th><th>ক্যাটাগরি</th><th>দাম</th><th>রেগুলার দাম</th><th>স্টক</th><th>অ্যাকশন</th></tr>
            </thead>
            <tbody>
              ${products.map((p) => `
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;gap:10px;">
                      <img src="${esc(p.thumbnail)}" alt="" style="width:42px;height:42px;object-fit:contain;border:1px solid var(--adm-border);border-radius:8px;background:#fff;">
                      <strong style="max-width:260px;">${esc(p.name)}</strong>
                    </div>
                  </td>
                  <td>${esc((p.categories || [])[0] || '')}</td>
                  <td><strong style="color:var(--adm-primary);">${fmt(p.price)}</strong></td>
                  <td>${fmt(p.regular_price)}</td>
                  <td><span class="adm-badge ${p.stock_qty > 0 ? 'adm-badge--InStock' : 'adm-badge--OutOfStock'}">${p.stock_qty > 0 ? p.stock_qty + ' টি' : 'Out of Stock'}</span></td>
                  <td>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="adm-btn adm-btn--ghost" style="padding:5px 10px;font-size:12px;" onclick="window.KB_ADMIN.openProductModal(${p.id})">এডিট</button>
                      <button type="button" class="adm-btn adm-btn--danger" style="padding:5px 10px;font-size:12px;" onclick="window.KB_ADMIN.deleteProduct(${p.id})">মুছুন</button>
                    </div>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    let prodTimer = null;
    document.getElementById('admProdSearch').addEventListener('input', (e) => {
      clearTimeout(prodTimer);
      prodTimer = setTimeout(() => {
        const val = e.target.value;
        renderProducts(val).then(() => {
          const el = document.getElementById('admProdSearch');
          if (el) {
            el.focus();
            el.setSelectionRange(val.length, val.length);
          }
        });
      }, 200);
    });
  }

  function openProductModal(productOrId = null) {
    const p = typeof productOrId === 'number' ? productsById.get(productOrId) : productOrId;
    const isEdit = Boolean(p);
    const curSlug = isEdit && p.category_slugs ? p.category_slugs[0] : 'ghee';
    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <h3 style="margin:0;">${isEdit ? 'পণ্য আপডেট করুন' : 'নতুন পণ্য যোগ করুন'}</h3>
        <button type="button" class="adm-btn adm-btn--ghost" onclick="window.KB_ADMIN.closeModal()">&times;</button>
      </div>
      <form id="admProdForm" style="display:grid;gap:12px;">
        <div>
          <label style="font-size:13px;font-weight:700;">পণ্যের নাম *</label>
          <input type="text" id="pmName" class="adm-input" value="${esc(isEdit ? p.name : '')}" required>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div>
            <label style="font-size:13px;font-weight:700;">বিক্রয় মূল্য (৳) *</label>
            <input type="number" id="pmPrice" min="1" class="adm-input" value="${isEdit ? p.price : 350}" required>
          </div>
          <div>
            <label style="font-size:13px;font-weight:700;">রেগুলার মূল্য (৳)</label>
            <input type="number" id="pmRegPrice" min="0" class="adm-input" value="${isEdit ? p.regular_price : 400}">
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div>
            <label style="font-size:13px;font-weight:700;">ক্যাটাগরি</label>
            <select id="pmCat" class="adm-input">
              ${CATEGORIES.map((c) => `<option value="${c.slug}" ${c.slug === curSlug ? 'selected' : ''}>${c.name}</option>`).join('')}
            </select>
          </div>
          <div>
            <label style="font-size:13px;font-weight:700;">স্টক পরিমাণ</label>
            <input type="number" id="pmStock" min="0" class="adm-input" value="${isEdit ? p.stock_qty : 50}">
          </div>
        </div>
        <div>
          <label style="font-size:13px;font-weight:700;">ছবির পাথ / URL</label>
          <input type="text" id="pmThumb" class="adm-input" value="${esc(isEdit ? p.thumbnail : 'assets/images/Honey.webp')}">
        </div>
        <div>
          <label style="font-size:13px;font-weight:700;">সংক্ষিপ্ত বিবরণ</label>
          <textarea id="pmShortDesc" class="adm-input" rows="2">${esc(isEdit ? p.short_description : '')}</textarea>
        </div>
        <div>
          <label style="font-size:13px;font-weight:700;">বিস্তারিত বিবরণ</label>
          <textarea id="pmDesc" class="adm-input" rows="3">${esc(isEdit ? p.description : '')}</textarea>
        </div>
        <div id="pmErr" style="color:var(--adm-danger);font-size:13px;display:none;"></div>
        <button type="submit" class="adm-btn adm-btn--primary" style="justify-content:center;padding:11px;">${isEdit ? 'আপডেট সেভ করুন' : 'পণ্য যোগ করুন'}</button>
      </form>
    `);

    document.getElementById('admProdForm').onsubmit = async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('pmErr');
      errEl.style.display = 'none';
      const catSlug = document.getElementById('pmCat').value;
      const catObj = CATEGORIES.find((c) => c.slug === catSlug);
      const payload = {
        name: document.getElementById('pmName').value.trim(),
        price: Number(document.getElementById('pmPrice').value),
        regular_price: Number(document.getElementById('pmRegPrice').value),
        category_slug: catSlug,
        category_name: catObj ? catObj.name : catSlug,
        stock_qty: Number(document.getElementById('pmStock').value),
        thumbnail: document.getElementById('pmThumb').value.trim(),
        short_description: document.getElementById('pmShortDesc').value.trim(),
        description: document.getElementById('pmDesc').value.trim()
      };
      try {
        if (isEdit) {
          await api(`/api/admin/products/${p.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        } else {
          await api('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) });
        }
        closeModal();
        renderProducts();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      }
    };
  }

  // ---------- 3.5 Coupons ----------
  async function renderCoupons() {
    const data = await api('/api/admin/coupons');
    const coupons = data.coupons || [];
    document.getElementById('admMainContent').innerHTML = `
      <div class="adm-panel" style="margin-bottom:18px;">
        <div class="adm-panel-head">
          <h2>📅 সাপ্তাহিক ও মাসিক হিসাব (Weekly &amp; Monthly Accounts)</h2>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-bottom:16px;">
          <div style="background:#F8FAFC;border:1px solid var(--adm-border);border-radius:12px;padding:14px;">
            <div style="font-size:12.5px;color:var(--adm-muted);font-weight:700;">আজকের হিসাব (Today)</div>
            <div style="font-size:22px;font-weight:800;color:var(--adm-primary);margin:4px 0;">${fmt((data.periods && data.periods.today ? data.periods.today.revenue : 0))}</div>
            <div style="font-size:12.5px;color:var(--adm-muted);">অর্ডার: <strong>${data.periods && data.periods.today ? data.periods.today.orders : 0}</strong>টি • ছাড়: ${fmt(data.periods && data.periods.today ? data.periods.today.discount : 0)}</div>
          </div>
          <div style="background:#EFF7F2;border:1px solid #C6E3D0;border-radius:12px;padding:14px;">
            <div style="font-size:12.5px;color:var(--adm-primary);font-weight:700;">সাপ্তাহিক হিসাব (গত ৭ দিন)</div>
            <div style="font-size:22px;font-weight:800;color:var(--adm-primary-dark);margin:4px 0;">${fmt((data.periods && data.periods.weekly ? data.periods.weekly.revenue : 0))}</div>
            <div style="font-size:12.5px;color:var(--adm-muted);">অর্ডার: <strong>${data.periods && data.periods.weekly ? data.periods.weekly.orders : 0}</strong>টি • ডেলিভারি: ${fmt(data.periods && data.periods.weekly ? data.periods.weekly.shipping : 0)}</div>
          </div>
          <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:12px;padding:14px;">
            <div style="font-size:12.5px;color:#B45309;font-weight:700;">মাসিক হিসাব (গত ৩০ দিন)</div>
            <div style="font-size:22px;font-weight:800;color:#92400E;margin:4px 0;">${fmt((data.periods && data.periods.monthly ? data.periods.monthly.revenue : 0))}</div>
            <div style="font-size:12.5px;color:var(--adm-muted);">অর্ডার: <strong>${data.periods && data.periods.monthly ? data.periods.monthly.orders : 0}</strong>টি • ছাড়: ${fmt(data.periods && data.periods.monthly ? data.periods.monthly.discount : 0)}</div>
          </div>
        </div>
        ${data.daily_7 && data.daily_7.length ? `
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:8px;align-items:end;height:90px;padding-top:10px;border-top:1px solid var(--adm-border);">
            ${(() => {
              const mx = Math.max(1, ...data.daily_7.map((d) => d.revenue));
              return data.daily_7.map((d) => {
                const h = Math.max(6, Math.round((d.revenue / mx) * 56));
                return `<div style="text-align:center;" title="${d.label}: ${fmt(d.revenue)} (${d.orders}টি)">
                  <div style="height:${h}px;background:linear-gradient(180deg,#15582D,#4ADE80);border-radius:6px 6px 0 0;margin:0 auto;max-width:34px;"></div>
                  <div style="font-size:11px;color:var(--adm-muted);margin-top:4px;">${esc(d.label)}</div>
                </div>`;
              }).join('');
            })()}
          </div>
        ` : ''}
      </div>

      <div class="adm-grid-2">
        <div class="adm-panel" style="margin-bottom:0;">
          <div class="adm-panel-head"><h2>সক্রিয় কুপনসমূহ (${coupons.length})</h2></div>
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead><tr><th>কোড</th><th>ছাড়</th><th>ন্যূনতম অর্ডার</th><th>অ্যাকশন</th></tr></thead>
              <tbody>
                ${coupons.length ? coupons.map((c) => `
                  <tr>
                    <td><strong>${esc(c.code)}</strong></td>
                    <td>${c.discount_type === 'percent' ? c.discount_value + '%' : fmt(c.discount_value)}</td>
                    <td>${fmt(c.min_order)}</td>
                    <td><button type="button" class="adm-btn adm-btn--danger" style="padding:4px 10px;font-size:12px;" onclick="window.KB_ADMIN.deleteCoupon(${c.id})">মুছুন</button></td>
                  </tr>`).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--adm-muted);">কোনো কুপন নেই</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
        <div class="adm-panel" style="margin-bottom:0;">
          <div class="adm-panel-head"><h2>নতুন কুপন তৈরি করুন</h2></div>
          <form id="admCouponForm" style="display:grid;gap:12px;">
            <div>
              <label style="font-size:13px;font-weight:700;">কুপন কোড *</label>
              <input type="text" id="cpCode" class="adm-input" placeholder="যেমন: EID20" style="text-transform:uppercase;" required>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div>
                <label style="font-size:13px;font-weight:700;">ধরন</label>
                <select id="cpType" class="adm-input">
                  <option value="percent">শতাংশ (%)</option>
                  <option value="fixed">নির্দিষ্ট টাকা (৳)</option>
                </select>
              </div>
              <div>
                <label style="font-size:13px;font-weight:700;">ছাড়ের পরিমাণ *</label>
                <input type="number" id="cpVal" min="1" class="adm-input" value="10" required>
              </div>
            </div>
            <div>
              <label style="font-size:13px;font-weight:700;">ন্যূনতম অর্ডার (৳)</label>
              <input type="number" id="cpMin" min="0" class="adm-input" value="500">
            </div>
            <button type="submit" class="adm-btn adm-btn--primary" style="justify-content:center;">কুপন সেভ করুন</button>
          </form>
        </div>
      </div>
    `;

    document.getElementById('admCouponForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api('/api/admin/coupons', {
          method: 'POST',
          body: JSON.stringify({
            code: document.getElementById('cpCode').value.trim().toUpperCase(),
            discount_type: document.getElementById('cpType').value,
            discount_value: Number(document.getElementById('cpVal').value),
            min_order: Number(document.getElementById('cpMin').value)
          })
        });
        renderCoupons();
      } catch (err) {
        alert(err.message);
      }
    };
  }

  // ---------- 4. Customers ----------
  async function renderCustomers() {
    const data = await api('/api/admin/customers');
    document.getElementById('admMainContent').innerHTML = `
      <div class="adm-panel">
        <div class="adm-panel-head"><h2>নিবন্ধিত ও অর্ডারকৃত কাস্টমার (${data.customers.length})</h2></div>
        <div class="adm-table-wrap">
          <table class="adm-table">
            <thead><tr><th>নাম</th><th>মোবাইল</th><th>ঠিকানা</th><th>মোট অর্ডার</th><th>মোট খরচ</th></tr></thead>
            <tbody>
              ${data.customers.length ? data.customers.map((c) => `
                <tr>
                  <td><strong>${esc(c.name)}</strong></td>
                  <td>${esc(c.phone)}</td>
                  <td>${esc(c.address)}</td>
                  <td>${c.total_orders}</td>
                  <td><strong style="color:var(--adm-primary);">${fmt(c.total_spent)}</strong></td>
                </tr>`).join('') : '<tr><td colspan="5" style="text-align:center;padding:28px;color:var(--adm-muted);">কোনো কাস্টমার পাওয়া যায়নি</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ---------- 5. Settings ----------
  async function renderSettings() {
    const res = await fetch('/api/settings');
    const data = await res.json();
    const s = data.settings || {};

    document.getElementById('admMainContent').innerHTML = `
      <div class="adm-panel" style="max-width:560px;">
        <div class="adm-panel-head"><h2>স্টোর ও ডেলিভারি সেটিংস</h2></div>
        <form id="admSettingsForm" style="display:grid;gap:14px;">
          <div>
            <label style="font-size:13px;font-weight:700;">হেল্পলাইন নম্বর</label>
            <input type="text" id="stPhone" class="adm-input" value="${esc(s.phone || '01783-365121')}">
          </div>
          <div>
            <label style="font-size:13px;font-weight:700;">ফ্রি ডেলিভারি মিনিমাম অর্ডার (৳)</label>
            <input type="number" id="stFreeMin" class="adm-input" value="${esc(s.free_shipping_min || 1500)}">
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <div>
              <label style="font-size:13px;font-weight:700;">ঢাকার ভিতরে চার্জ (৳)</label>
              <input type="number" id="stDhaka" class="adm-input" value="${esc(s.dhaka_shipping || 80)}">
            </div>
            <div>
              <label style="font-size:13px;font-weight:700;">ঢাকার বাইরে চার্জ (৳)</label>
              <input type="number" id="stOutside" class="adm-input" value="${esc(s.outside_shipping || 150)}">
            </div>
          </div>
          <div>
            <label style="font-size:13px;font-weight:700;">Meta Pixel ID (ঐচ্ছিক)</label>
            <input type="text" id="stPixel" class="adm-input" placeholder="যেমন: 123456789012345" value="${esc(s.meta_pixel_id || '')}">
          </div>
          <button type="submit" class="adm-btn adm-btn--primary" style="width:fit-content;">সেটিংস সেভ করুন</button>
          <div id="stSavedMsg" style="color:var(--adm-success);font-weight:700;display:none;">সেটিংস সফলভাবে আপডেট হয়েছে!</div>
        </form>
      </div>
    `;

    document.getElementById('admSettingsForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api('/api/admin/settings', {
          method: 'PUT',
          body: JSON.stringify({
            phone: document.getElementById('stPhone').value.trim(),
            free_shipping_min: document.getElementById('stFreeMin').value.trim(),
            dhaka_shipping: document.getElementById('stDhaka').value.trim(),
            outside_shipping: document.getElementById('stOutside').value.trim(),
            meta_pixel_id: document.getElementById('stPixel').value.trim()
          })
        });
        document.getElementById('stSavedMsg').style.display = 'block';
      } catch (err) {
        alert(err.message);
      }
    };
  }

  // ---------- Global Handlers ----------
  window.KB_ADMIN = {
    loadTab,
    closeModal,
    openProductModal,
    filterOrders: (st) => renderOrders(st, currentOrderSearch),
    updateOrder: async (id, status, payment_status) => {
      try {
        const body = {};
        if (status) body.status = status;
        if (payment_status) body.payment_status = payment_status;
        await api(`/api/admin/orders/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
        if (status) {
          const allOrd = await api('/api/admin/orders?status=Pending').catch(() => null);
          const badge = document.getElementById('navPendingBadge');
          if (allOrd && badge) badge.textContent = allOrd.orders.length;
        }
        if (currentTab === 'orders') renderOrders(currentOrderStatus, currentOrderSearch);
      } catch (err) {
        alert(err.message);
        if (currentTab === 'orders') renderOrders(currentOrderStatus, currentOrderSearch);
      }
    },
    deleteOrder: async (id) => {
      if (!confirm('অর্ডারটি মুছে ফেলতে চান?')) return;
      try {
        await api(`/api/admin/orders/${id}`, { method: 'DELETE' });
        renderOrders(currentOrderStatus, currentOrderSearch);
      } catch (err) {
        alert(err.message);
      }
    },
    deleteProduct: async (id) => {
      if (!confirm('পণ্যটি মুছে ফেলতে চান?')) return;
      try {
        await api(`/api/admin/products/${id}`, { method: 'DELETE' });
        renderProducts();
      } catch (err) {
        alert(err.message);
      }
    },
    deleteCoupon: async (id) => {
      if (!confirm('কুপনটি মুছে ফেলতে চান?')) return;
      try {
        await api(`/api/admin/coupons/${id}`, { method: 'DELETE' });
        renderCoupons();
      } catch (err) {
        alert(err.message);
      }
    },
    saveCourier: async (id) => {
      try {
        const courier_name = document.getElementById(`cour-${id}`).value;
        const tracking_code = document.getElementById(`trk-${id}`).value.trim();
        await api(`/api/admin/orders/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ courier_name, tracking_code })
        });
        alert('কুরিয়ার তথ্য সেভ হয়েছে!');
      } catch (err) {
        alert(err.message);
      }
    },
    printInvoice: (id) => {
      const o = ordersById.get(id);
      if (!o) return;
      const w = window.open('', '_blank', 'width=760,height=840');
      if (!w) return alert('পপআপ ব্লক করা হয়েছে। অনুগ্রহ করে পপআপ এলাউ করুন।');
      w.document.write(`
        <!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><title>Invoice ${esc(o.order_code)}</title>
        <style>body{font-family:sans-serif;padding:28px;color:#111}table{width:100%;border-collapse:collapse;margin:18px 0}th,td{border:1px solid #ddd;padding:9px;text-align:left}.head{display:flex;justify-content:space-between;border-bottom:2px solid #15582D;padding-bottom:12px}</style>
        </head><body>
        <div class="head"><div><h2 style="margin:0;color:#15582D;">Qutuuf (কুতুফ)</h2><div>খাঁটি অর্গানিক ও প্রাকৃতিক খাদ্যপণ্য • 01783-365121</div></div><div style="text-align:right;"><strong>Invoice: ${esc(o.order_code)}</strong><br>তারিখ: ${esc(o.created_at)}</div></div>
        <p><strong>কাস্টমার:</strong> ${esc(o.customer_name)}<br><strong>ফোন:</strong> ${esc(o.phone)}<br><strong>ঠিকানা:</strong> ${esc(o.address)}</p>
        <table><thead><tr><th>পণ্য</th><th>পরিমাণ</th><th>দাম</th><th>মোট</th></tr></thead><tbody>
        ${o.items.map((i) => `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td>${fmt(i.price)}</td><td>${fmt(i.price * i.qty)}</td></tr>`).join('')}
        </tbody></table>
        <div style="text-align:right;font-size:15px;">
          সাবটোটাল: ${fmt(o.subtotal)}<br>
          ${o.discount_amount ? `কুপন ছাড় (${esc(o.coupon_code)}): - ${fmt(o.discount_amount)}<br>` : ''}
          ডেলিভারি চার্জ: ${fmt(o.shipping_fee)}<br>
          <strong style="font-size:18px;color:#15582D;">সর্বমোট: ${fmt(o.total)}</strong> (${esc(o.payment_method)} - ${esc(o.payment_status)})
        </div>
        <script>window.onload=function(){window.print();}</script></body></html>
      `);
      w.document.close();
    }
  };

  document.querySelectorAll('.adm-nav-btn[data-tab]').forEach((btn) => {
    btn.onclick = () => {
      document.querySelector('.adm-sidebar').classList.remove('open');
      loadTab(btn.dataset.tab);
    };
  });

  const mobileMenuBtn = document.getElementById('admMobileMenuBtn');
  if (mobileMenuBtn) {
    mobileMenuBtn.onclick = () => {
      document.querySelector('.adm-sidebar').classList.toggle('open');
    };
  }

  const togglePassBtn = document.getElementById('admTogglePass');
  if (togglePassBtn) {
    togglePassBtn.onclick = () => {
      const passEl = document.getElementById('admPass');
      const isHidden = passEl.type === 'password';
      passEl.type = isHidden ? 'text' : 'password';
      togglePassBtn.textContent = isHidden ? '🙈' : '👁️';
    };
  }

  document.getElementById('admLoginForm').onsubmit = async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('admLoginErr');
    const submitBtn = document.getElementById('admLoginSubmitBtn');
    errEl.style.display = 'none';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'লগইন হচ্ছে...';
    }
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: document.getElementById('admUser').value.trim(),
          password: document.getElementById('admPass').value.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error('ইউজারনেম বা পাসওয়ার্ড সঠিক নয়। ডিফল্ট: admin / admin123');
      setToken(data.token);
      showShell(data.user);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.style.display = 'block';
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'লগইন করুন';
      }
    }
  };

  document.getElementById('admLogoutBtn').onclick = async () => {
    await api('/api/admin/logout', { method: 'POST' }).catch(() => {});
    clearToken();
    showLogin();
  };

  // Boot
  (async () => {
    if (!getToken()) return showLogin();
    try {
      const data = await api('/api/admin/me');
      showShell(data.user);
    } catch {
      showLogin();
    }
  })();
})();
