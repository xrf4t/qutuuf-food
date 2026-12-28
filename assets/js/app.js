/**
 * karonbazar.com — Core Application Engine
 * Reverse-engineered & rebuilt with clean modular JS
 */
(function () {
  'use strict';

  const CONFIG = {
    brand: 'Qutuuf',
    brandBn: 'কুতুফ',
    tagline: 'খাঁটি অর্গানিক ও প্রাকৃতিক খাদ্যপণ্য',
    phone: '01783-365121',
    phoneRaw: '01783365121',
    whatsapp: '8801783365121',
    email: 'order@qutuuf.com',
    facebook: 'https://www.facebook.com/Qutuuf.Food',
    freeShippingMin: 1500,
    dhakaShipping: 80,
    outsideShipping: 150,
    cartKey: 'kb_cart_v1',
    ordersKey: 'kb_orders_v1',
    userKey: 'kb_user_v1',
    reviewsKey: 'kb_reviews_v1'
  };

  const CATEGORIES = [
    { slug: 'honey', name: 'মধু', img: 'assets/images/Honey.webp' },
    { slug: 'wellness', name: 'সুস্থতা', img: 'assets/images/Wellness.webp' },
    { slug: 'spices', name: 'মসলা', img: 'assets/images/Spices.webp' },
    { slug: 'herbs', name: 'ভেষজ', img: 'assets/images/Herbs.webp' },
    { slug: 'nuts', name: 'বাদাম', img: 'assets/images/Nuts.webp' },
    { slug: 'oil', name: 'তেল', img: 'assets/images/Oil.webp' },
    { slug: 'ghee', name: 'ঘি', img: 'assets/images/Ghee.webp' },
    { slug: 'dates', name: 'খেজুর', img: 'assets/images/Dates.webp' }
  ];

  const NAV_ITEMS = [
    { label: 'হোম', href: 'index.html', key: 'home' },
    { label: 'শপ', href: 'shop.html', key: 'shop' },
    { label: 'খেজুর', href: 'shop.html?category=dates', key: 'dates' },
    { label: 'ঘি', href: 'shop.html?category=ghee', key: 'ghee' },
    { label: 'তেল', href: 'shop.html?category=oil', key: 'oil' },
    { label: 'বাদাম', href: 'shop.html?category=nuts', key: 'nuts' },
    { label: 'ভেষজ', href: 'shop.html?category=herbs', key: 'herbs' },
    { label: 'মধু', href: 'shop.html?category=honey', key: 'honey' },
    { label: 'মসলা', href: 'shop.html?category=spices', key: 'spices' },
    { label: 'সুস্থতা', href: 'shop.html?category=wellness', key: 'wellness' },
    { label: 'অর্ডার ট্র্যাক', href: 'track-order.html', key: 'track' }
  ];

  function isOutOfStock(p) {
    return !p || !p.in_stock || (typeof p.stock_qty === 'number' && p.stock_qty <= 0);
  }

  let _readyPromise = null;
  function syncFromBackend() {
    if (_readyPromise) return _readyPromise;
    if (window.location.protocol === 'file:') {
      _readyPromise = Promise.resolve();
      return _readyPromise;
    }
    _readyPromise = Promise.all([
      fetch('/api/products')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.products) && d.products.length) {
            window.ORGANIC_PRODUCTS = d.products;
          }
        })
        .catch(() => {}),
      fetch('/api/settings')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && d.settings) {
            if (d.settings.phone) {
              CONFIG.phone = d.settings.phone;
              CONFIG.phoneRaw = d.settings.phone.replace(/[^0-9+]/g, '');
            }
            if (d.settings.whatsapp) CONFIG.whatsapp = d.settings.whatsapp.replace(/[^0-9]/g, '');
            if (d.settings.free_shipping_min !== undefined && d.settings.free_shipping_min !== '') {
              const v = Number(d.settings.free_shipping_min);
              if (Number.isFinite(v) && v >= 0) CONFIG.freeShippingMin = v;
            }
            if (d.settings.dhaka_shipping !== undefined && d.settings.dhaka_shipping !== '') {
              const v = Number(d.settings.dhaka_shipping);
              if (Number.isFinite(v) && v >= 0) CONFIG.dhakaShipping = v;
            }
            if (d.settings.outside_shipping !== undefined && d.settings.outside_shipping !== '') {
              const v = Number(d.settings.outside_shipping);
              if (Number.isFinite(v) && v >= 0) CONFIG.outsideShipping = v;
            }
          }
        })
        .catch(() => {})
    ]).then(() => {
      updateCartUI();
    });
    return _readyPromise;
  }

  function getProducts() {
    return Array.isArray(window.ORGANIC_PRODUCTS) ? window.ORGANIC_PRODUCTS : [];
  }

  function getProductById(id) {
    const numId = Number(id);
    return getProducts().find((p) => p.id === numId) || null;
  }

  function formatTaka(amount) {
    return '৳ ' + Number(amount || 0).toLocaleString('en-US');
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---------- Storage Helpers ----------
  function getCart() {
    try {
      return JSON.parse(localStorage.getItem(CONFIG.cartKey)) || [];
    } catch {
      return [];
    }
  }

  function saveCart(cart) {
    localStorage.setItem(CONFIG.cartKey, JSON.stringify(cart));
    updateCartUI();
  }

  function getOrders() {
    try {
      return JSON.parse(localStorage.getItem(CONFIG.ordersKey)) || [];
    } catch {
      return [];
    }
  }

  function saveOrder(order) {
    const orders = getOrders();
    orders.unshift(order);
    localStorage.setItem(CONFIG.ordersKey, JSON.stringify(orders));
  }

  // ---------- Toast ----------
  function showToast(msg) {
    let toast = document.getElementById('kbToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'kbToast';
      toast.className = 'kb-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('show'), 2600);
  }

  // ---------- Logo ----------
  function logoSvg(light) {
    const border = light ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.08)';
    return `<img src="assets/images/qutuuf-logo.jpg" alt="Qutuuf" style="width:44px;height:44px;border-radius:10px;object-fit:cover;background:#fff;border:1px solid ${border};flex-shrink:0;">`;
  }

  // ---------- Render Header & Footer ----------
  function renderShell() {
    const headerHost = document.getElementById('kbHeaderHost');
    const footerHost = document.getElementById('kbFooterHost');
    const params = new URLSearchParams(window.location.search);
    const activeCat = params.get('category') || '';
    const path = window.location.pathname.split('/').pop() || 'index.html';

    if (headerHost) {
      headerHost.innerHTML = `
        <header class="kb-header">
          <div class="container">
            <div class="kb-header-top">
              <button class="kb-mobile-menu-btn" id="kbMobileMenuOpen" aria-label="মেনু খুলুন">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                  <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
                </svg>
              </button>

              <a href="index.html" class="kb-logo">
                ${logoSvg(false)}
                <span class="kb-logo-text">
                  <span class="kb-logo-title">${CONFIG.brand}</span>
                  <span class="kb-logo-sub">${CONFIG.tagline}</span>
                </span>
              </a>

              <div class="kb-search-wrap">
                <form class="kb-search-form" id="kbSearchForm">
                  <input type="text" class="kb-search-input" id="kbSearchInput" placeholder="পণ্য খুঁজুন (যেমন: ঘি, মধু, খেজুর, তেল)..." autocomplete="off">
                  <button type="submit" class="kb-search-btn" aria-label="খুঁজুন">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                      <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                    </svg>
                  </button>
                </form>
                <div class="kb-search-dropdown" id="kbSearchDropdown"></div>
              </div>

              <div class="kb-header-actions">
                <a href="my-account.html" class="kb-icon-btn kb-account-header-btn" title="আমার অ্যাকাউন্ট" aria-label="আমার অ্যাকাউন্ট">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                  </svg>
                </a>
                <button class="kb-icon-btn" id="kbCartOpenBtn" title="শপিং কার্ট" aria-label="শপিং কার্ট">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                    <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>
                  </svg>
                  <span class="kb-cart-badge" id="kbCartBadge">0</span>
                </button>
                <a href="tel:${CONFIG.phoneRaw}" class="kb-call-pill">
                  <span>CALL: ${CONFIG.phone}</span>
                </a>
              </div>
            </div>
          </div>

          <nav class="kb-nav-bar" aria-label="প্রধান নেভিগেশন">
            <div class="container">
              <ul class="kb-nav-list">
                ${NAV_ITEMS.map((item) => {
                  const isActive =
                    (item.key === 'home' && (path === 'index.html' || path === '')) ||
                    (item.key === 'shop' && path === 'shop.html' && !activeCat) ||
                    (item.key === activeCat);
                  return `<li><a href="${item.href}" class="kb-nav-link ${isActive ? 'active' : ''}">${item.label}</a></li>`;
                }).join('')}
              </ul>
            </div>
          </nav>
        </header>
      `;
    }

    if (footerHost) {
      footerHost.innerHTML = `
        <footer class="kb-footer">
          <div class="container">
            <div class="kb-trust-strip">
              <div class="kb-trust-item">
                <span class="kb-trust-icon">🌿</span>
                <div><h4>১০০% অর্গানিক পণ্য</h4><p>সরাসরি উৎস থেকে সংগৃহীত খাঁটি মান</p></div>
              </div>
              <div class="kb-trust-item">
                <span class="kb-trust-icon">🚚</span>
                <div><h4>দ্রুত ডেলিভারি</h4><p>সারা বাংলাদেশে নিরাপদ হোম ডেলিভারি</p></div>
              </div>
              <div class="kb-trust-item">
                <span class="kb-trust-icon">🛡️</span>
                <div><h4>নিরাপদ পেমেন্ট</h4><p>ক্যাশ অন ডেলিভারি ও ডিজিটাল পেমেন্ট</p></div>
              </div>
              <div class="kb-trust-item">
                <span class="kb-trust-icon">📞</span>
                <div><h4>সহজ সাপোর্ট</h4><p>প্রতিদিন সকাল ৯টা - রাত ১০টা</p></div>
              </div>
            </div>

            <div class="kb-footer-main">
              <div class="kb-footer-about">
                <a href="index.html" class="kb-logo">
                  ${logoSvg(true)}
                  <span class="kb-logo-text">
                    <span class="kb-logo-title" style="color:#fff;">${CONFIG.brand}</span>
                    <span class="kb-logo-sub" style="color:#D4E5DA;">${CONFIG.tagline}</span>
                  </span>
                </a>
                <p>
                  <strong>Qutuuf (কুতুফ)</strong> — খাঁটি ও প্রাকৃতিক খাদ্যপণ্যের বিশ্বস্ত ঠিকানা। তত্ত্বাবধায়ক: Ataur Rahman Bikrompuri। সরাসরি মাঠ ও খামার থেকে সংগৃহীত খেজুরের গুড়, সরিষা ফুলের মধু, খাঁটি ঘি, তেল, বাদাম ও মসলা সারা বাংলাদেশে পৌঁছে দিই।
                </p>
                <div class="kb-social-row">
                  <a href="${CONFIG.facebook}" target="_blank" rel="noopener" class="kb-social-btn" aria-label="Facebook">f</a>
                  <a href="mailto:${CONFIG.email}" class="kb-social-btn" aria-label="Email">@</a>
                  <a href="https://wa.me/${CONFIG.whatsapp}" target="_blank" rel="noopener" class="kb-social-btn" aria-label="WhatsApp">W</a>
                </div>
              </div>

              <div class="kb-footer-col">
                <h3>আমাদের পণ্যসমূহ</h3>
                <ul class="kb-footer-links">
                  ${CATEGORIES.map((c) => `<li><a href="shop.html?category=${c.slug}">${c.name}</a></li>`).join('')}
                </ul>
              </div>

              <div class="kb-footer-col">
                <h3>গ্রাহক সেবা</h3>
                <ul class="kb-footer-links">
                  <li><a href="my-account.html">আমার অ্যাকাউন্ট</a></li>
                  <li><a href="track-order.html">অর্ডার ট্র্যাক করুন</a></li>
                  <li><a href="admin.html">অ্যাডমিন প্যানেল</a></li>
                  <li><a href="cart.html">শপিং কার্ট</a></li>
                  <li><a href="checkout.html">চেকআউট (ক্যাশ অন ডেলিভারি)</a></li>
                  <li><a href="shop.html">সকল পণ্য দেখুন</a></li>
                  <li><a href="tel:${CONFIG.phoneRaw}">হেল্পলাইন: ${CONFIG.phone}</a></li>
                  <li><a href="mailto:${CONFIG.email}">ইমেইল: ${CONFIG.email}</a></li>
                  <li><a href="https://wa.me/${CONFIG.whatsapp}" target="_blank" rel="noopener">হোয়াটসঅ্যাপ অর্ডার</a></li>
                </ul>
              </div>
            </div>

            <div class="kb-footer-bottom">
              <div>Copyright &copy; 2026 <strong>Qutuuf (qutuuf.com)</strong>. সর্বস্বত্ব সংরক্ষিত।</div>
              <div class="kb-payment-pills">
                <span class="kb-pay-pill">Cash on Delivery</span>
                <span class="kb-pay-pill">bKash</span>
                <span class="kb-pay-pill">Nagad</span>
                <span class="kb-pay-pill">Rocket</span>
                <span class="kb-pay-pill">VISA</span>
                <span class="kb-pay-pill">Mastercard</span>
                <span class="kb-pay-pill">SSLCommerz</span>
              </div>
            </div>
          </div>
        </footer>
      `;
    }

    injectGlobalOverlays();
    bindSearch();
    updateCartUI();
  }

  function injectGlobalOverlays() {
    if (document.getElementById('kbBackdrop')) return;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <div class="kb-backdrop" id="kbBackdrop"></div>

      <!-- Mobile Nav Drawer -->
      <aside class="kb-mobile-drawer" id="kbMobileDrawer" aria-label="মোবাইল মেনু">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">
          <strong style="color:var(--kb-green);font-size:18px;">${CONFIG.brand}</strong>
          <button class="kb-close-btn" id="kbMobileMenuClose" style="background:var(--kb-green);">&times;</button>
        </div>
        <ul style="list-style:none;padding:0;margin:0;display:grid;gap:6px;">
          ${NAV_ITEMS.map((item) => `<li><a href="${item.href}" style="display:block;padding:10px 12px;border-radius:8px;background:var(--kb-green-soft);font-weight:700;color:var(--kb-green-deep);">${item.label}</a></li>`).join('')}
          <li><a href="my-account.html" style="display:block;padding:10px 12px;border-radius:8px;background:#f4f7f5;font-weight:700;">আমার অ্যাকাউন্ট</a></li>
          <li><a href="cart.html" style="display:block;padding:10px 12px;border-radius:8px;background:#f4f7f5;font-weight:700;">শপিং কার্ট</a></li>
        </ul>
      </aside>

      <!-- Floating Right Cart Tab & Qutuuf Smart Assistant -->
      <button type="button" class="kb-floating-cart" id="kbFloatingCartBtn" aria-label="শপিং কার্ট">
        <span style="font-size:18px;">🛍️</span>
        <span style="font-size:11.5px;"><span id="kbFloatCount">0</span> Items</span>
        <span class="kb-floating-cart-price" id="kbFloatPrice">৳ 0</span>
      </button>
      <button type="button" class="kb-floating-chat" id="kbAssistantToggle" title="Qutuuf স্মার্ট অ্যাসিস্ট্যান্ট" aria-label="Qutuuf Assistant">💬</button>
      <div class="kb-assistant-box" id="kbAssistantBox" aria-label="Qutuuf অ্যাসিস্ট্যান্ট">
        <div class="kb-assistant-head">
          <span>🌿 Qutuuf সহায়তা কেন্দ্র</span>
          <button type="button" id="kbAssistantClose" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;">&times;</button>
        </div>
        <div class="kb-assistant-msgs" id="kbAssistantMsgs">
          <div style="background:#fff;padding:8px 10px;border-radius:8px;border:1px solid var(--kb-border);">
            আসসালামু আলাইকুম! Qutuuf-এ আপনাকে স্বাগতম। পণ্যের নাম লিখুন অথবা নিচের বাটনে ক্লিক করুন:
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            <button type="button" class="kb-assistant-chip" data-ask="delivery">ডেলিভারি চার্জ?</button>
            <button type="button" class="kb-assistant-chip" data-ask="coupon">কুপন কোড?</button>
            <button type="button" class="kb-assistant-chip" data-ask="track">অর্ডার ট্র্যাক</button>
          </div>
        </div>
        <form id="kbAssistantForm" style="display:flex;border-top:1px solid var(--kb-border);padding:8px;gap:6px;background:#fff;">
          <input type="text" id="kbAssistantInput" class="kb-input" placeholder="পণ্যের নাম বা প্রশ্ন লিখুন..." style="padding:7px 10px;font-size:13px;">
          <button type="submit" class="kb-btn-cart" style="width:auto;padding:7px 12px;font-size:12.5px;">পাঠান</button>
        </form>
        <a href="https://wa.me/${CONFIG.whatsapp}" target="_blank" rel="noopener" style="display:block;text-align:center;background:#25D366;color:#fff;font-weight:800;font-size:12.5px;padding:8px;">WhatsApp-এ সরাসরি কথা বলুন (${CONFIG.phone})</a>
      </div>

      <!-- Mobile Bottom Bar -->
      <nav class="kb-mobile-bottom-nav" aria-label="মোবাইল কুইক বার">
        <a href="index.html"><span>🏠</span><span>হোম</span></a>
        <a href="shop.html"><span>🛍️</span><span>শপ</span></a>
        <a href="my-account.html"><span>👤</span><span>লগইন</span></a>
        <a href="https://wa.me/${CONFIG.whatsapp}" target="_blank" rel="noopener"><span>💬</span><span>চ্যাট</span></a>
        <a href="tel:${CONFIG.phoneRaw}"><span>📞</span><span>ফোন</span></a>
      </nav>

      <!-- Slide-over Cart Drawer -->
      <aside class="kb-drawer" id="kbCartDrawer" aria-label="শপিং কার্ট ড্রয়ার">
        <div class="kb-drawer-header">
          <h3>আপনার শপিং কার্ট</h3>
          <button class="kb-close-btn" id="kbCartCloseBtn" aria-label="বন্ধ করুন">&times;</button>
        </div>
        <div class="kb-free-ship-box" id="kbFreeShipBox"></div>
        <div class="kb-drawer-body" id="kbCartDrawerBody"></div>
        <div class="kb-drawer-footer" id="kbCartDrawerFooter"></div>
      </aside>

      <!-- 1-Click COD Order Modal -->
      <div class="kb-modal" id="kbOrderModal" role="dialog" aria-modal="true" aria-labelledby="kbOrderModalTitle">
        <div class="kb-modal-header">
          <h3 id="kbOrderModalTitle">অর্ডার নিশ্চিত করুন (ক্যাশ অন ডেলিভারি)</h3>
          <button class="kb-close-btn" id="kbOrderModalClose" aria-label="বন্ধ করুন">&times;</button>
        </div>
        <div class="kb-modal-body" id="kbOrderModalBody"></div>
      </div>
    `;
    document.body.appendChild(wrapper);

    const backdrop = document.getElementById('kbBackdrop');
    const cartDrawer = document.getElementById('kbCartDrawer');
    const mobileDrawer = document.getElementById('kbMobileDrawer');
    const orderModal = document.getElementById('kbOrderModal');

    function closeAll() {
      backdrop.classList.remove('open');
      cartDrawer.classList.remove('open');
      mobileDrawer.classList.remove('open');
      orderModal.classList.remove('open');
    }

    backdrop.addEventListener('click', closeAll);
    document.getElementById('kbCartCloseBtn').addEventListener('click', closeAll);
    document.getElementById('kbMobileMenuClose').addEventListener('click', closeAll);
    document.getElementById('kbOrderModalClose').addEventListener('click', closeAll);

    const cartBtn = document.getElementById('kbCartOpenBtn');
    const floatCartBtn = document.getElementById('kbFloatingCartBtn');
    const openCartDrawer = () => {
      closeAll();
      backdrop.classList.add('open');
      cartDrawer.classList.add('open');
    };
    if (cartBtn) cartBtn.addEventListener('click', openCartDrawer);
    if (floatCartBtn) floatCartBtn.addEventListener('click', openCartDrawer);

    const mobileOpen = document.getElementById('kbMobileMenuOpen');
    if (mobileOpen) {
      mobileOpen.addEventListener('click', () => {
        closeAll();
        backdrop.classList.add('open');
        mobileDrawer.classList.add('open');
      });
    }

    const astToggle = document.getElementById('kbAssistantToggle');
    const astBox = document.getElementById('kbAssistantBox');
    const astClose = document.getElementById('kbAssistantClose');
    const astMsgs = document.getElementById('kbAssistantMsgs');
    const astForm = document.getElementById('kbAssistantForm');
    if (astToggle && astBox) {
      astToggle.onclick = () => astBox.classList.toggle('open');
      if (astClose) astClose.onclick = () => astBox.classList.remove('open');
      const appendReply = (html) => {
        const div = document.createElement('div');
        div.style.cssText = 'background:#fff;padding:8px 10px;border-radius:8px;border:1px solid var(--kb-border);';
        div.innerHTML = html;
        astMsgs.appendChild(div);
        astMsgs.scrollTop = astMsgs.scrollHeight;
      };
      astMsgs.querySelectorAll('.kb-assistant-chip').forEach((chip) => {
        chip.onclick = () => {
          const t = chip.dataset.ask;
          if (t === 'delivery') {
            appendReply(`ঢাকার ভিতরে <strong>${formatTaka(CONFIG.dhakaShipping)}</strong>, ঢাকার বাইরে <strong>${formatTaka(CONFIG.outsideShipping)}</strong> এবং <strong>${formatTaka(CONFIG.freeShippingMin)}+</strong> অর্ডারে ফ্রি ডেলিভারি!`);
          } else if (t === 'coupon') {
            appendReply('চেকআউটে <code>QUTUUF10</code> (১০% ছাড়) অথবা <code>WINTER50</code> (৳৫০ ছাড়) কুপন ব্যবহার করতে পারেন।');
          } else if (t === 'track') {
            appendReply('<a href="track-order.html" style="color:var(--kb-green);font-weight:800;">এখানে ক্লিক করে অর্ডার ট্র্যাক করুন &rarr;</a>');
          }
        };
      });
      if (astForm) {
        astForm.onsubmit = (e) => {
          e.preventDefault();
          const q = document.getElementById('kbAssistantInput').value.trim();
          if (!q) return;
          document.getElementById('kbAssistantInput').value = '';
          const matches = getProducts().filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 3);
          if (matches.length) {
            appendReply(
              'পাওয়া গেছে:<br>' +
              matches.map((m) => `<a href="product-detail.html?id=${m.id}" style="color:var(--kb-green);font-weight:700;display:block;margin-top:4px;">• ${escapeHtml(m.name)} — ${formatTaka(m.price)}</a>`).join('')
            );
          } else {
            appendReply(`"${escapeHtml(q)}" খুঁজে পাওয়া যায়নি। WhatsApp-এ (${CONFIG.phone}) মেসেজ করতে পারেন।`);
          }
        };
      }
    }

    window.KB_CLOSE_OVERLAYS = closeAll;
  }

  // ---------- Search ----------
  function bindSearch() {
    const form = document.getElementById('kbSearchForm');
    const input = document.getElementById('kbSearchInput');
    const dropdown = document.getElementById('kbSearchDropdown');
    if (!form || !input || !dropdown) return;

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = input.value.trim();
      window.location.href = q ? `shop.html?search=${encodeURIComponent(q)}` : 'shop.html';
    });

    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      if (!q) {
        dropdown.classList.remove('open');
        dropdown.innerHTML = '';
        return;
      }
      const matches = getProducts()
        .filter((p) =>
          p.name.toLowerCase().includes(q) ||
          (p.categories || []).some((c) => c.toLowerCase().includes(q))
        )
        .slice(0, 7);

      if (!matches.length) {
        dropdown.innerHTML = `<div style="padding:14px;font-size:14px;color:var(--kb-muted);">কোনো পণ্য পাওয়া যায়নি</div>`;
      } else {
        dropdown.innerHTML = matches
          .map(
            (p) => `
            <a href="product-detail.html?id=${p.id}" class="kb-search-item">
              <img src="${p.thumbnail}" alt="${escapeHtml(p.name)}">
              <div class="kb-search-item-info">
                <div class="kb-search-item-title">${escapeHtml(p.name)}</div>
                <div class="kb-search-item-price">${formatTaka(p.price)}</div>
              </div>
            </a>`
          )
          .join('');
      }
      dropdown.classList.add('open');
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.kb-search-wrap')) {
        dropdown.classList.remove('open');
      }
    });
  }

  // ---------- Cart Actions ----------
  function addToCart(productId, qty = 1, openDrawer = true) {
    const product = getProductById(productId);
    if (!product) return;
    if (isOutOfStock(product)) {
      showToast(`"${product.name}" বর্তমানে স্টকে নেই`);
      return;
    }
    const maxStock = typeof product.stock_qty === 'number' ? product.stock_qty : Infinity;
    const cart = getCart();
    const existing = cart.find((item) => item.id === product.id);
    const nextQty = (existing ? existing.qty : 0) + qty;
    if (nextQty > maxStock) {
      showToast(`"${product.name}" সর্বোচ্চ ${maxStock}টি অর্ডার করা যাবে`);
      return;
    }
    if (existing) {
      existing.qty = nextQty;
    } else {
      cart.push({ id: product.id, qty });
    }
    saveCart(cart);
    showToast(`"${product.name}" কার্টে যোগ করা হয়েছে`);
    if (openDrawer) {
      const backdrop = document.getElementById('kbBackdrop');
      const drawer = document.getElementById('kbCartDrawer');
      if (backdrop && drawer) {
        if (window.KB_CLOSE_OVERLAYS) window.KB_CLOSE_OVERLAYS();
        backdrop.classList.add('open');
        drawer.classList.add('open');
      }
    }
  }

  function updateCartQty(productId, delta) {
    let cart = getCart();
    const item = cart.find((i) => i.id === Number(productId));
    if (!item) return;
    const product = getProductById(productId);
    const maxStock = product && typeof product.stock_qty === 'number' ? product.stock_qty : Infinity;
    if (delta > 0 && item.qty + delta > maxStock) {
      showToast(`সর্বোচ্চ ${maxStock}টি স্টকে আছে`);
      return;
    }
    item.qty += delta;
    if (item.qty <= 0) {
      cart = cart.filter((i) => i.id !== Number(productId));
    }
    saveCart(cart);
  }

  function removeFromCart(productId) {
    const cart = getCart().filter((i) => i.id !== Number(productId));
    saveCart(cart);
  }

  function updateCartUI() {
    const cart = getCart();
    const items = cart
      .map((c) => {
        const p = getProductById(c.id);
        return p ? { ...p, qty: c.qty } : null;
      })
      .filter(Boolean);

    const totalCount = items.reduce((sum, i) => sum + i.qty, 0);
    const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);

    const badge = document.getElementById('kbCartBadge');
    if (badge) badge.textContent = totalCount;
    const floatCount = document.getElementById('kbFloatCount');
    if (floatCount) floatCount.textContent = totalCount;
    const floatPrice = document.getElementById('kbFloatPrice');
    if (floatPrice) floatPrice.textContent = formatTaka(subtotal);

    const freeShipBox = document.getElementById('kbFreeShipBox');
    if (freeShipBox) {
      const remaining = Math.max(0, CONFIG.freeShippingMin - subtotal);
      const pct = Math.min(100, Math.round((subtotal / CONFIG.freeShippingMin) * 100));
      freeShipBox.innerHTML =
        remaining === 0
          ? `<span style="color:var(--kb-green);">🎉 অভিনন্দন! আপনি ফ্রি ডেলিভারি পেয়েছেন।</span>
             <div class="kb-progress-track"><div class="kb-progress-fill" style="width:100%"></div></div>`
          : `আরো <strong>${formatTaka(remaining)}</strong> টাকার পণ্য যোগ করলে ফ্রি ডেলিভারি!
             <div class="kb-progress-track"><div class="kb-progress-fill" style="width:${pct}%"></div></div>`;
    }

    const body = document.getElementById('kbCartDrawerBody');
    const footer = document.getElementById('kbCartDrawerFooter');
    if (body && footer) {
      if (!items.length) {
        body.innerHTML = `
          <div style="text-align:center;padding:48px 12px;color:var(--kb-muted);">
            <div style="font-size:44px;margin-bottom:10px;">🛒</div>
            <p style="margin:0 0 14px;font-weight:700;">আপনার শপিং কার্ট খালি</p>
            <a href="shop.html" class="kb-btn-cart" style="display:inline-block;width:auto;padding:10px 20px;">শপ ভিজিট করুন</a>
          </div>`;
        footer.innerHTML = '';
      } else {
        body.innerHTML = items
          .map(
            (item) => `
            <div class="kb-cart-item">
              <img src="${item.thumbnail}" alt="${escapeHtml(item.name)}">
              <div style="flex:1;min-width:0;">
                <a href="product-detail.html?id=${item.id}" style="font-size:14px;font-weight:700;display:block;margin-bottom:4px;">${escapeHtml(item.name)}</a>
                <div style="font-size:13.5px;font-weight:800;color:var(--kb-green);margin-bottom:6px;">${formatTaka(item.price * item.qty)}</div>
                <div class="kb-qty-control">
                  <button type="button" onclick="window.KB.updateCartQty(${item.id}, -1)">−</button>
                  <span>${item.qty}</span>
                  <button type="button" onclick="window.KB.updateCartQty(${item.id}, 1)">+</button>
                </div>
              </div>
              <button type="button" onclick="window.KB.removeFromCart(${item.id})" style="background:none;border:none;font-size:20px;color:#888;cursor:pointer;" title="মুছুন">&times;</button>
            </div>`
          )
          .join('');

        footer.innerHTML = `
          <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:800;margin-bottom:12px;">
            <span>সাবটোটাল:</span>
            <span style="color:var(--kb-green);">${formatTaka(subtotal)}</span>
          </div>
          <div style="display:grid;gap:8px;">
            <a href="checkout.html" class="kb-btn-order" style="text-align:center;">চেকআউট করুন (ক্যাশ অন ডেলিভারি)</a>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <a href="cart.html" class="kb-btn-cart" style="text-align:center;">কার্ট পেজ দেখুন</a>
              <a href="shop.html" class="kb-btn-cart" style="text-align:center;background:var(--kb-green-tint);color:var(--kb-green-deep);">আরও কেনাকাটা</a>
            </div>
          </div>`;
      }
    }

    if (typeof window.KB_ON_CART_UPDATE === 'function') {
      window.KB_ON_CART_UPDATE(items, subtotal);
    }
  }

  // ---------- 1-Click COD Quick Order Modal ----------
  function openQuickOrder(productId, qty = 1) {
    const product = getProductById(productId);
    if (!product) return;
    if (isOutOfStock(product)) {
      showToast(`"${product.name}" বর্তমানে স্টকে নেই`);
      return;
    }

    const backdrop = document.getElementById('kbBackdrop');
    const modal = document.getElementById('kbOrderModal');
    const body = document.getElementById('kbOrderModalBody');
    if (!backdrop || !modal || !body) return;

    if (window.KB_CLOSE_OVERLAYS) window.KB_CLOSE_OVERLAYS();

    let currentQty = Math.max(1, Number(qty));

    function renderModal() {
      const subtotal = product.price * currentQty;
      const zoneEl = document.getElementById('kbQuickZone');
      const zone = zoneEl ? zoneEl.value : 'dhaka';
      const shipping = subtotal >= CONFIG.freeShippingMin ? 0 : zone === 'dhaka' ? CONFIG.dhakaShipping : CONFIG.outsideShipping;
      const total = subtotal + shipping;

      const totalEl = document.getElementById('kbQuickTotalBtn');
      if (totalEl) {
        totalEl.textContent = `অর্ডার সম্পন্ন করুন (${formatTaka(total)})`;
      }
      const shipLabel = document.getElementById('kbQuickShipLabel');
      if (shipLabel) {
        shipLabel.textContent = shipping === 0 ? 'ফ্রি ডেলিভারি!' : formatTaka(shipping);
      }
    }

    body.innerHTML = `
      <div style="display:flex;gap:12px;align-items:center;padding:12px;background:var(--kb-green-soft);border-radius:10px;margin-bottom:16px;">
        <img src="${product.thumbnail}" alt="${escapeHtml(product.name)}" style="width:64px;height:64px;object-fit:contain;background:#fff;border-radius:8px;border:1px solid var(--kb-border);">
        <div style="flex:1;">
          <div style="font-weight:800;font-size:15px;">${escapeHtml(product.name)}</div>
          <div style="color:var(--kb-green);font-weight:800;margin-top:2px;">${formatTaka(product.price)} × <span id="kbQuickQtyDisp">${currentQty}</span></div>
        </div>
        <div class="kb-qty-control">
          <button type="button" id="kbQuickMinus">−</button>
          <span id="kbQuickQtyVal">${currentQty}</span>
          <button type="button" id="kbQuickPlus">+</button>
        </div>
      </div>

      <form id="kbQuickOrderForm">
        <div class="kb-form-group">
          <label for="kbQuickName">আপনার নাম *</label>
          <input type="text" id="kbQuickName" class="kb-input" placeholder="পূর্ণ নাম লিখুন" required>
        </div>
        <div class="kb-form-group">
          <label for="kbQuickPhone">মোবাইল নম্বর (১১ ডিজিট) *</label>
          <input type="tel" id="kbQuickPhone" class="kb-input" placeholder="01XXXXXXXXX" pattern="01[0-9]{9}" required>
        </div>
        <div class="kb-form-group">
          <label for="kbQuickAddress">সম্পূর্ণ ডেলিভারি ঠিকানা *</label>
          <textarea id="kbQuickAddress" class="kb-input" rows="2" placeholder="বাসা নং, রোড নং, এলাকা ও জেলা" required></textarea>
        </div>
        <div class="kb-form-group">
          <label for="kbQuickZone">ডেলিভারি এলাকা</label>
          <select id="kbQuickZone" class="kb-input">
            <option value="dhaka">ঢাকার ভিতরে (৳ ৮০)</option>
            <option value="outside">ঢাকার বাইরে (৳ ১৫০)</option>
          </select>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:14px;padding:8px 10px;background:#f8faf9;border-radius:8px;">
          <span>ডেলিভারি চার্জ:</span>
          <strong id="kbQuickShipLabel">৳ 80</strong>
        </div>
        <button type="submit" id="kbQuickTotalBtn" class="kb-btn-order" style="padding:12px;font-size:15px;">অর্ডার সম্পন্ন করুন</button>
      </form>
    `;

    backdrop.classList.add('open');
    modal.classList.add('open');
    renderModal();

    document.getElementById('kbQuickMinus').onclick = () => {
      if (currentQty > 1) {
        currentQty--;
        document.getElementById('kbQuickQtyVal').textContent = currentQty;
        document.getElementById('kbQuickQtyDisp').textContent = currentQty;
        renderModal();
      }
    };
    document.getElementById('kbQuickPlus').onclick = () => {
      const maxStock = typeof product.stock_qty === 'number' ? product.stock_qty : Infinity;
      if (currentQty >= maxStock) {
        showToast(`সর্বোচ্চ ${maxStock}টি স্টকে আছে`);
        return;
      }
      currentQty++;
      document.getElementById('kbQuickQtyVal').textContent = currentQty;
      document.getElementById('kbQuickQtyDisp').textContent = currentQty;
      renderModal();
    };
    document.getElementById('kbQuickZone').onchange = renderModal;

    document.getElementById('kbQuickOrderForm').onsubmit = async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('kbQuickTotalBtn');
      const name = document.getElementById('kbQuickName').value.trim();
      const phone = document.getElementById('kbQuickPhone').value.trim();
      const address = document.getElementById('kbQuickAddress').value.trim();
      const zone = document.getElementById('kbQuickZone').value;
      const subtotal = product.price * currentQty;
      const shipping = subtotal >= CONFIG.freeShippingMin ? 0 : zone === 'dhaka' ? CONFIG.dhakaShipping : CONFIG.outsideShipping;
      let total = subtotal + shipping;
      let orderId = 'KB-' + Math.floor(100000 + Math.random() * 900000);
      const orderItems = [{ id: product.id, name: product.name, qty: currentQty, price: product.price }];

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'অর্ডার প্রসেস হচ্ছে...';
      }

      if (window.location.protocol !== 'file:') {
        try {
          const res = await fetch('/api/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ customer_name: name, phone, address, zone, items: orderItems })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            showToast(data.error || 'অর্ডার সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।');
            if (submitBtn) {
              submitBtn.disabled = false;
              renderModal();
            }
            return;
          }
          if (data.order_code) orderId = data.order_code;
          if (typeof data.total === 'number') total = data.total;
        } catch {
          showToast('সার্ভারের সাথে সংযোগ পাওয়া যায়নি।');
          if (submitBtn) {
            submitBtn.disabled = false;
            renderModal();
          }
          return;
        }
      }

      saveOrder({
        orderId,
        date: new Date().toLocaleDateString('bn-BD'),
        name,
        phone,
        address,
        items: orderItems,
        total,
        status: 'প্রক্রিয়াধীন (Cash on Delivery)'
      });

      const waMsg = encodeURIComponent(
        `নতুন অর্ডার (${CONFIG.brand})\nঅর্ডার আইডি: ${orderId}\nপণ্য: ${product.name} (${currentQty}টি)\nমোট: ৳${total}\nনাম: ${name}\nমোবাইল: ${phone}\nঠিকানা: ${address}`
      );

      body.innerHTML = `
        <div style="text-align:center;padding:18px 8px;">
          <div style="font-size:48px;margin-bottom:8px;">✅</div>
          <h3 style="margin:0 0 8px;color:var(--kb-green);">ধন্যবাদ, ${escapeHtml(name)}!</h3>
          <p style="margin:0 0 14px;color:var(--kb-muted);">আপনার অর্ডারটি সফলভাবে গ্রহণ করা হয়েছে। অর্ডার আইডি: <strong>${orderId}</strong></p>
          <div style="background:var(--kb-green-soft);padding:12px;border-radius:10px;margin-bottom:16px;font-size:14px;">
            মোট প্রদেয় (ক্যাশ অন ডেলিভারি): <strong style="color:var(--kb-green);font-size:17px;">${formatTaka(total)}</strong>
          </div>
          <div style="display:grid;gap:10px;">
            <a href="https://wa.me/${CONFIG.whatsapp}?text=${waMsg}" target="_blank" rel="noopener" class="kb-btn-cart" style="display:block;text-align:center;">হোয়াটসঅ্যাপে অর্ডার কনফার্ম করুন</a>
            <button type="button" class="kb-btn-order" onclick="window.KB_CLOSE_OVERLAYS()">ঠিক আছে</button>
          </div>
        </div>
      `;
    };
  }

  // ---------- Product Card Renderers ----------
  function renderProductCard(p) {
    const out = isOutOfStock(p);
    const saleBadge = out
      ? `<span class="kb-sale-badge" style="background:var(--kb-danger);">স্টক আউট</span>`
      : p.on_sale && p.discount_percent
      ? `<span class="kb-sale-badge">-${p.discount_percent}%</span>`
      : '';
    const oldPrice = p.on_sale && p.regular_price > p.price ? `<span class="kb-price-old">${formatTaka(p.regular_price)}</span>` : '';
    return `
      <article class="kb-pcard">
        ${saleBadge}
        <a href="product-detail.html?id=${p.id}" class="kb-pcard-img">
          <img src="${p.thumbnail}" alt="${escapeHtml(p.name)}" loading="lazy">
        </a>
        <a href="product-detail.html?id=${p.id}" class="kb-pcard-title">${escapeHtml(p.name)}</a>
        <div class="kb-pcard-price">
          <span class="kb-price-current">${formatTaka(p.price)}</span>
          ${oldPrice}
        </div>
        <div class="kb-pcard-actions">
          <button type="button" class="kb-btn-cart" ${out ? 'disabled' : ''} onclick="window.KB.addToCart(${p.id})">${out ? 'স্টক আউট' : '+ কার্টে রাখুন'}</button>
          <button type="button" class="kb-btn-order" ${out ? 'disabled' : ''} onclick="window.KB.openQuickOrder(${p.id})">অর্ডার করুন</button>
        </div>
      </article>
    `;
  }

  function renderHorizontalCard(p) {
    const out = isOutOfStock(p);
    const oldPrice = p.on_sale && p.regular_price > p.price ? `<span class="kb-price-old">${formatTaka(p.regular_price)}</span>` : '';
    return `
      <article class="kb-hcard">
        <a href="product-detail.html?id=${p.id}" class="kb-hcard-img">
          <img src="${p.thumbnail}" alt="${escapeHtml(p.name)}" loading="lazy">
        </a>
        <div class="kb-hcard-body">
          <a href="product-detail.html?id=${p.id}" class="kb-pcard-title" style="min-height:auto;margin-bottom:4px;">${escapeHtml(p.name)}</a>
          <div class="kb-pcard-price" style="margin-bottom:8px;">
            <span class="kb-price-current">${formatTaka(p.price)}</span>
            ${oldPrice}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button type="button" class="kb-btn-cart" ${out ? 'disabled' : ''} style="padding:7px 6px;font-size:12.5px;" onclick="window.KB.addToCart(${p.id})">${out ? 'স্টক আউট' : '+ কার্টে'}</button>
            <button type="button" class="kb-btn-order" ${out ? 'disabled' : ''} style="padding:7px 6px;font-size:12.5px;" onclick="window.KB.openQuickOrder(${p.id})">অর্ডার করুন</button>
          </div>
        </div>
      </article>
    `;
  }

  window.KB = {
    CONFIG,
    CATEGORIES,
    ready: syncFromBackend(),
    isOutOfStock,
    getProducts,
    getProductById,
    formatTaka,
    escapeHtml,
    getCart,
    saveCart,
    getOrders,
    saveOrder,
    addToCart,
    updateCartQty,
    removeFromCart,
    openQuickOrder,
    renderProductCard,
    renderHorizontalCard,
    showToast
  };

  document.addEventListener('DOMContentLoaded', () => {
    renderShell();
    syncFromBackend().then(() => {
      const callEl = document.querySelector('.kb-call-pill');
      if (callEl) {
        callEl.href = `tel:${CONFIG.phoneRaw}`;
        callEl.innerHTML = `<span>CALL: ${CONFIG.phone}</span>`;
      }
    });
  });
})();
