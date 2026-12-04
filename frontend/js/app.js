import {renderAdminTabPanel} from './admin_panel.js';
import {api} from './api.js';
import {
  renderCartCheckoutView,
  renderCustomerBookingsPanel,
  renderCustomerFavouritesPanel,
  renderNotificationsPanel,
} from './booking.js';
import {FEATURED_SHOWCASES, HOW_IT_WORKS_STEPS, SERVICE_CATEGORIES, TESTIMONIALS} from './data.js';
import {
  renderProviderDetailView,
  renderProvidersView,
  renderServiceDetailView,
  renderServicesView,
} from './marketplace.js';
import {
  renderMerchantBookingsPanel,
  renderMerchantReviewsPanel,
  renderMerchantServicesPanel,
} from './merchant_panel.js';
import {appState, clearAuthSession, clearCart, setAuthSession} from './state.js';
import {escapeHtml, getCategoryIconSvg, renderImageWithFallback} from './ui.js';

const appRoot = () => document.getElementById('app-root');

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

async function fetchServicesList() {
  appState.servicesLoading = true;
  appState.servicesError = '';
  renderApp();
  try {
    const {query, category, city, minPrice, maxPrice, minRating, availability, sort} = appState.filters;
    const res = await api.getServices({
      q: query,
      category,
      location: city,
      min_price: minPrice,
      max_price: maxPrice,
      min_rating: minRating,
      availability,
      sort,
    });
    appState.services = res.services || [];
  } catch (err) {
    appState.servicesError = err.message || 'Unable to load services.';
  } finally {
    appState.servicesLoading = false;
    renderApp();
  }
}

function formatLocalDateIso(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getNextAvailableDateForService(svc) {
  const daysMap = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const avail = svc?.availability_days || [];
  const base = new Date();
  for (let i = 0; i < 14; i++) {
    const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    const iso = formatLocalDateIso(candidate);
    const wd = daysMap[new Date(`${iso}T00:00:00Z`).getUTCDay()];
    if (!avail.length || avail.includes(wd)) {
      return iso;
    }
  }
  return formatLocalDateIso(base);
}

async function fetchSlotsForSelectedService(serviceId, dateStr) {
  appState.selectedSlotState = {
    ...appState.selectedSlotState,
    serviceId,
    date: dateStr,
    loading: true,
    error: '',
    selectedTime: '',
  };
  renderApp();
  try {
    const res = await api.getAvailableSlots(serviceId, dateStr);
    appState.selectedSlotState = {
      ...appState.selectedSlotState,
      serviceId,
      date: res.date || dateStr,
      weekday: res.weekday || '',
      isDayAvailable: Boolean(res.is_day_available),
      allSlots: res.all_slots || [],
      bookedSlots: res.booked_slots || [],
      availableSlots: res.available_slots || [],
      selectedTime: (res.available_slots && res.available_slots[0]) || '',
      loading: false,
      error: '',
    };
  } catch (err) {
    appState.selectedSlotState = {
      ...appState.selectedSlotState,
      loading: false,
      error: err.message || 'Unable to load appointment slots.',
    };
  } finally {
    renderApp();
  }
}

async function fetchServiceDetail(serviceId) {
  appState.selectedServiceId = serviceId;
  appState.selectedService = null;
  appState.selectedServiceReviews = [];
  appState.reportOpen = false;
  appState.serviceDetailLoading = true;
  appState.selectedSlotState = {
    serviceId,
    date: '',
    weekday: '',
    isDayAvailable: true,
    allSlots: [],
    bookedSlots: [],
    availableSlots: [],
    loading: false,
    error: '',
    selectedTime: '',
    quantity: 1,
    instructions: '',
  };
  appState.route = 'service-detail';
  renderApp();
  window.scrollTo({top: 0, behavior: 'auto'});
  try {
    const res = await api.getServiceDetail(serviceId);
    appState.selectedService = res.service || null;
    appState.selectedServiceReviews = res.reviews || [];
    appState.serviceDetailLoading = false;
    if (appState.selectedService) {
      const initialDate = getNextAvailableDateForService(appState.selectedService);
      await fetchSlotsForSelectedService(serviceId, initialDate);
      return;
    }
  } catch {
    appState.selectedService = null;
    appState.selectedServiceReviews = [];
  } finally {
    appState.serviceDetailLoading = false;
    renderApp();
  }
}

async function fetchMerchantsList() {
  appState.merchantsLoading = true;
  renderApp();
  try {
    const res = await api.getMerchants();
    appState.merchants = res.merchants || [];
  } catch {
    appState.merchants = [];
  } finally {
    appState.merchantsLoading = false;
    renderApp();
  }
}

async function fetchMerchantDetail(merchantId) {
  appState.selectedMerchantId = merchantId;
  appState.selectedMerchantData = null;
  appState.route = 'provider-detail';
  renderApp();
  window.scrollTo({top: 0, behavior: 'auto'});
  try {
    const res = await api.getMerchantDetail(merchantId);
    appState.selectedMerchantData = res;
  } catch {
    appState.selectedMerchantData = null;
  } finally {
    renderApp();
  }
}

async function fetchMyServices() {
  if (!appState.user || appState.user.role !== 'merchant') return;
  appState.myServicesLoading = true;
  renderApp();
  try {
    const res = await api.getMyServices();
    appState.myServices = res.services || [];
  } catch {
    appState.myServices = [];
  } finally {
    appState.myServicesLoading = false;
    renderApp();
  }
}

async function fetchMyBookings() {
  if (!appState.user || appState.user.role !== 'customer') return;
  appState.myBookingsLoading = true;
  appState.myBookingsError = '';
  renderApp();
  try {
    const res = await api.getMyBookings();
    appState.myBookings = res.bookings || [];
  } catch (err) {
    appState.myBookingsError = err.message || 'Unable to load your bookings.';
  } finally {
    appState.myBookingsLoading = false;
    renderApp();
  }
}

async function fetchMerchantBookings() {
  if (!appState.user || appState.user.role !== 'merchant') return;
  appState.merchantBookingsLoading = true;
  appState.merchantBookingsError = '';
  renderApp();
  try {
    const res = await api.getMerchantBookings();
    appState.merchantBookings = res.bookings || [];
    appState.merchantBookingStats = res.stats || null;
  } catch (err) {
    appState.merchantBookingsError = err.message || 'Unable to load merchant bookings.';
  } finally {
    appState.merchantBookingsLoading = false;
    renderApp();
  }
}

async function fetchFavourites() {
  if (!appState.user || appState.user.role !== 'customer') return;
  appState.favouritesLoading = true;
  renderApp();
  try {
    const res = await api.getFavourites();
    appState.favourites = res.favourites || [];
    appState.favouriteIds = res.service_ids || [];
  } catch {
    appState.favourites = [];
    appState.favouriteIds = [];
  } finally {
    appState.favouritesLoading = false;
    renderApp();
  }
}

async function fetchNotifications() {
  if (!appState.user || appState.user.role === 'admin') return;
  appState.notificationsLoading = true;
  renderApp();
  try {
    const res = await api.getNotifications();
    appState.notifications = res.notifications || [];
    appState.unreadNotifications = res.unread_count || 0;
  } catch {
    appState.notifications = [];
    appState.unreadNotifications = 0;
  } finally {
    appState.notificationsLoading = false;
    renderApp();
  }
}

async function fetchMerchantReviews() {
  if (!appState.user || appState.user.role !== 'merchant') return;
  appState.merchantReviewsLoading = true;
  renderApp();
  try {
    const res = await api.getMerchantReviews();
    appState.merchantReviews = res.reviews || [];
    appState.merchantRatingAvg = res.rating_avg || 0;
    appState.merchantReviewCount = res.review_count || 0;
  } catch {
    appState.merchantReviews = [];
  } finally {
    appState.merchantReviewsLoading = false;
    renderApp();
  }
}

function navigateTo(route, extra = {}) {
  appState.route = route;
  appState.mobileMenuOpen = false;
  if (extra.authMode) appState.authMode = extra.authMode;
  if (extra.authRole) appState.authRole = extra.authRole;
  if (extra.dashboardTab) appState.dashboardTab = extra.dashboardTab;
  if (extra.category !== undefined) appState.filters.category = extra.category;
  if (extra.query !== undefined) appState.filters.query = extra.query;
  if (extra.city !== undefined) appState.filters.city = extra.city;

  if (route === 'services') {
    fetchServicesList();
    window.scrollTo({top: 0, behavior: 'auto'});
    return;
  }
  if (route === 'providers') {
    fetchMerchantsList();
    window.scrollTo({top: 0, behavior: 'auto'});
    return;
  }
  if (route === 'dashboard' && appState.user?.role === 'admin') {
    loadAdminOverview();
    window.scrollTo({top: 0, behavior: 'auto'});
    return;
  }
  if (route === 'dashboard' && appState.user?.role === 'merchant') {
    fetchMyServices();
    fetchMerchantBookings();
    fetchMerchantReviews();
    fetchNotifications();
    window.scrollTo({top: 0, behavior: 'auto'});
    return;
  }
  if (route === 'dashboard' && appState.user?.role === 'customer') {
    fetchMyBookings();
    fetchFavourites();
    fetchNotifications();
    window.scrollTo({top: 0, behavior: 'auto'});
    return;
  }

  renderApp();
  window.scrollTo({top: 0, behavior: 'auto'});
}

function renderHeader() {
  const navItems = [
    {id: 'home', label: 'Home'},
    {id: 'services', label: 'Services'},
    {id: 'providers', label: 'Providers'},
    {id: 'how-it-works', label: 'How It Works'},
  ];

  if (appState.cart.length > 0 || appState.user?.role === 'customer') {
    navItems.push({id: 'cart', label: `Cart (${appState.cart.length})`});
  }

  if (appState.user) {
    navItems.push({id: 'dashboard', label: 'Dashboard'});
  }

  const navLinksHtml = navItems
    .map(
      (item) => `
      <a href="#${item.id}" class="nav-link ${appState.route === item.id ? 'is-active' : ''}" data-nav="${item.id}">
        ${escapeHtml(item.label)}
      </a>`,
    )
    .join('');

  const primaryActionHtml = appState.user
    ? `<button type="button" class="btn btn-secondary btn-sm" id="header-logout-btn">Sign Out</button>`
    : `<button type="button" class="btn btn-primary btn-sm" id="header-signin-btn">Sign In</button>`;

  return `
    <header class="site-header">
      <div class="container header-inner">
        <a href="#home" class="brand-wordmark" data-nav="home">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="2" y="2" width="20" height="20" rx="6" fill="#2563EB"/>
            <path d="M8 12.5L10.8 15.3L16.5 9.2" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span>SERVORA</span>
        </a>

        <nav class="primary-nav" aria-label="Primary navigation">
          ${navLinksHtml}
        </nav>

        <div class="header-actions">
          <div class="header-desktop-actions">
            ${primaryActionHtml}
          </div>
          <button
            type="button"
            class="mobile-menu-btn"
            id="mobile-menu-toggle"
            aria-label="Toggle navigation menu"
            aria-expanded="${appState.mobileMenuOpen ? 'true' : 'false'}"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <line x1="3" y1="6" x2="21" y2="6"/>
              <line x1="3" y1="12" x2="21" y2="12"/>
              <line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </button>
        </div>
      </div>

      <div class="mobile-nav-drawer ${appState.mobileMenuOpen ? 'is-open' : ''}">
        <div class="mobile-nav-list">
          ${navItems
            .map(
              (item) => `
              <a href="#${item.id}" class="nav-link ${appState.route === item.id ? 'is-active' : ''}" data-nav="${item.id}">
                ${escapeHtml(item.label)}
              </a>`,
            )
            .join('')}
          <div style="padding-top: 8px;">
            ${
              appState.user
                ? `<button type="button" class="btn btn-secondary" style="width: 100%;" id="mobile-logout-btn">Sign Out</button>`
                : `<button type="button" class="btn btn-primary" style="width: 100%;" id="mobile-signin-btn">Sign In</button>`
            }
          </div>
        </div>
      </div>
    </header>
  `;
}

function renderHomeView() {
  const catSource = appState.categories.length ? appState.categories : SERVICE_CATEGORIES;
  const categoriesHtml = catSource
    .map(
      (cat) => `
    <button type="button" class="category-card" data-category-slug="${escapeHtml(cat.slug)}">
      <span class="category-icon">${getCategoryIconSvg(cat.icon)}</span>
      <span>
        <strong class="category-name" style="display:block;">${escapeHtml(cat.name)}</strong>
        <span class="category-desc" style="display:block;">${escapeHtml(cat.description)}</span>
      </span>
    </button>
  `,
    )
    .join('');

  const homeServices = appState.services.length ? appState.services.slice(0, 3) : null;
  const featuredHtml = homeServices
    ? homeServices
        .map((svc) => {
          const img = (svc.images && svc.images[0]) || '/src/assets/images/service_home_cleaning_1796378301143.jpg';
          return `
            <article class="service-card">
              <div class="service-thumb">
                ${renderImageWithFallback(img, svc.title, svc.category_name)}
              </div>
              <div class="service-body">
                <div class="meta-line">
                  <span>${escapeHtml(svc.category_name)}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>${escapeHtml(svc.service_area)}</span>
                </div>
                <h3 class="service-title">${escapeHtml(svc.title)}</h3>
                <p class="service-copy">${escapeHtml(svc.short_description || svc.description)}</p>
                <div class="service-footer">
                  <span class="price-text tabular-nums">$${escapeHtml(Number(svc.price).toFixed(2))}</span>
                  <button type="button" class="btn btn-subtle btn-sm" data-view-service="${escapeHtml(svc.id)}">
                    View Details
                  </button>
                </div>
              </div>
            </article>
          `;
        })
        .join('')
    : FEATURED_SHOWCASES.map(
        (item) => `
      <article class="service-card">
        <div class="service-thumb">
          ${renderImageWithFallback(item.image, item.alt, item.category)}
        </div>
        <div class="service-body">
          <div class="meta-line">
            <span>${escapeHtml(item.category)}</span>
            <span aria-hidden="true">&middot;</span>
            <span>${escapeHtml(item.city)}</span>
          </div>
          <h3 class="service-title">${escapeHtml(item.title)}</h3>
          <p class="service-copy">${escapeHtml(item.summary)}</p>
          <div class="service-footer">
            <span class="price-text tabular-nums">${escapeHtml(item.startingPrice)}</span>
            <button type="button" class="btn btn-subtle btn-sm" data-browse-category="${escapeHtml(item.category)}">
              Browse Category
            </button>
          </div>
        </div>
      </article>
    `,
      ).join('');

  const stepsHtml = HOW_IT_WORKS_STEPS.map(
    (step) => `
    <article class="step-card">
      <span class="step-index">${escapeHtml(step.number)}.</span>
      <h3 class="step-title">${escapeHtml(step.title)}</h3>
      <p class="step-copy">${escapeHtml(step.description)}</p>
    </article>
  `,
  ).join('');

  const testimonialsHtml = TESTIMONIALS.map(
    (t) => `
    <article class="testimonial-card">
      <p class="testimonial-quote">&ldquo;${escapeHtml(t.quote)}&rdquo;</p>
      <div class="testimonial-author">
        <strong>${escapeHtml(t.name)}</strong>
        <span>${escapeHtml(t.context)}</span>
      </div>
    </article>
  `,
  ).join('');

  return `
    <section class="hero-section">
      <div class="container hero-grid">
        <div class="hero-content">
          <p class="hero-tagline">Services, closer to you.</p>
          <h1 class="hero-title">Find the right service. Meet the right expert.</h1>
          <p class="hero-subtitle">
            Discover trusted professionals and book services near you.
          </p>

          <form class="hero-search-form" id="hero-search-form">
            <label class="hero-input-group">
              <span class="sr-only">Search services</span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
              <input
                type="search"
                class="hero-input"
                id="hero-query-input"
                placeholder="What service do you need?"
                value="${escapeHtml(appState.filters.query)}"
              />
            </label>

            <label class="hero-input-group">
              <span class="sr-only">Neighborhood or city</span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
              </svg>
              <input
                type="text"
                class="hero-input"
                id="hero-city-input"
                placeholder="City or neighborhood"
                value="${escapeHtml(appState.filters.city)}"
              />
            </label>

            <button type="submit" class="btn btn-primary">Browse Services</button>
          </form>

          <div class="hero-meta-line">
            <span>Verified independent merchants</span>
            <span aria-hidden="true">&middot;</span>
            <span>Transparent pricing</span>
            <span aria-hidden="true">&middot;</span>
            <span>Smart location assistance</span>
          </div>
        </div>

        <div class="hero-media">
          ${renderImageWithFallback(
            '/src/assets/images/hero_home_service_1796378301322.jpg',
            'Home service professional reviewing an appointment checklist with a homeowner',
            'Trusted Local Services',
          )}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-header">
          <div>
            <h2 class="section-title">Popular service categories</h2>
            <p class="section-subtitle">Select a category to explore local specialists and service listings.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-nav-btn="services">Browse All Services</button>
        </div>
        <div class="grid-3">
          ${categoriesHtml}
        </div>
      </div>
    </section>

    <section class="section section-subtle">
      <div class="container">
        <div class="section-header">
          <div>
            <h2 class="section-title">Featured services near you</h2>
            <p class="section-subtitle">Live services published by verified local merchants.</p>
          </div>
          <button type="button" class="btn btn-subtle btn-sm" data-nav-btn="providers">View All Providers</button>
        </div>
        <div class="grid-3">
          ${featuredHtml}
        </div>
      </div>
    </section>

    <section class="section" id="how-it-works-section">
      <div class="container">
        <div class="section-header">
          <div>
            <h2 class="section-title">How SERVORA works</h2>
            <p class="section-subtitle">A structured workflow from discovery to confirmed doorstep arrival.</p>
          </div>
        </div>
        <div class="steps-grid">
          ${stepsHtml}
        </div>
      </div>
    </section>

    <section class="section section-subtle">
      <div class="container">
        <div class="section-header">
          <div>
            <h2 class="section-title">Community feedback</h2>
            <p class="section-subtitle">Built for clear communication between customers and local professionals.</p>
          </div>
        </div>
        <div class="grid-3">
          ${testimonialsHtml}
        </div>
      </div>
    </section>
  `;
}

function renderAuthView() {
  const {authMode, authRole, adminStatus} = appState;
  const isAdmin = authRole === 'admin';
  const showAdminClaim =
    isAdmin && !adminStatus.admin_env_configured && !adminStatus.admin_claimed;

  const catList = appState.categories.length ? appState.categories : SERVICE_CATEGORIES;
  const categoryOptions = catList
    .map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`)
    .join('');

  let formTitle = 'Sign in to SERVORA';
  let formSubtitle = 'Access your customer bookings or merchant workspace.';
  if (isAdmin) {
    formTitle = showAdminClaim ? 'Initialize Administrator Account' : 'Administrator Sign In';
    formSubtitle = showAdminClaim
      ? 'Set up the first platform administrator account for this workspace.'
      : 'Restricted portal for platform administration.';
  } else if (authMode === 'register') {
    formTitle = authRole === 'merchant' ? 'Create a Merchant Account' : 'Create a Customer Account';
    formSubtitle =
      authRole === 'merchant'
        ? 'Register your service business and start listing services.'
        : 'Create your account to book local professionals.';
  }

  let fieldsHtml = '';
  if (isAdmin) {
    if (showAdminClaim) {
      fieldsHtml = `
        <div class="form-field">
          <label class="form-label" for="admin-claim-name">Administrator Name</label>
          <input id="admin-claim-name" name="full_name" class="form-control" type="text" required minlength="2" placeholder="Platform Administrator" />
        </div>
        <div class="form-field">
          <label class="form-label" for="admin-claim-email">Administrator Email</label>
          <input id="admin-claim-email" name="email" class="form-control" type="email" required placeholder="admin@servora.local" />
        </div>
        <div class="form-field">
          <label class="form-label" for="admin-claim-password">Create Password (min. 8 characters)</label>
          <input id="admin-claim-password" name="password" class="form-control" type="password" required minlength="8" autocomplete="new-password" />
        </div>
        <button type="submit" class="btn btn-primary" id="auth-submit-btn">Claim Admin Access</button>
      `;
    } else if (adminStatus.admin_env_configured) {
      fieldsHtml = `
        <div class="form-field">
          <label class="form-label" for="admin-email">Administrator Email (optional)</label>
          <input id="admin-email" name="email" class="form-control" type="email" placeholder="admin@servora.local" />
        </div>
        <div class="form-field">
          <label class="form-label" for="admin-passcode">Administrator Passcode</label>
          <input id="admin-passcode" name="passcode" class="form-control" type="password" required autocomplete="current-password" />
        </div>
        <button type="submit" class="btn btn-primary" id="auth-submit-btn">Sign In as Admin</button>
      `;
    } else {
      fieldsHtml = `
        <div class="form-field">
          <label class="form-label" for="admin-email">Administrator Email</label>
          <input id="admin-email" name="email" class="form-control" type="email" required placeholder="admin@servora.local" />
        </div>
        <div class="form-field">
          <label class="form-label" for="admin-password">Password</label>
          <input id="admin-password" name="password" class="form-control" type="password" required autocomplete="current-password" />
        </div>
        <button type="submit" class="btn btn-primary" id="auth-submit-btn">Sign In as Admin</button>
      `;
    }
  } else if (authMode === 'login') {
    fieldsHtml = `
      <div class="form-field">
        <label class="form-label" for="login-email">Email Address</label>
        <input id="login-email" name="email" class="form-control" type="email" required autocomplete="email" placeholder="you@example.com" />
      </div>
      <div class="form-field">
        <label class="form-label" for="login-password">Password</label>
        <input id="login-password" name="password" class="form-control" type="password" required autocomplete="current-password" placeholder="Enter your password" />
      </div>
      <button type="submit" class="btn btn-primary" id="auth-submit-btn">Sign In</button>
    `;
  } else {
    fieldsHtml = `
      <div class="form-row-2">
        <div class="form-field">
          <label class="form-label" for="reg-name">Full Name</label>
          <input id="reg-name" name="full_name" class="form-control" type="text" required minlength="2" placeholder="Alex Rivera" />
        </div>
        <div class="form-field">
          <label class="form-label" for="reg-phone">Phone Number</label>
          <input id="reg-phone" name="phone" class="form-control" type="tel" required placeholder="+1 555 234 5678" />
        </div>
      </div>
      <div class="form-row-2">
        <div class="form-field">
          <label class="form-label" for="reg-email">Email Address</label>
          <input id="reg-email" name="email" class="form-control" type="email" required autocomplete="email" placeholder="you@example.com" />
        </div>
        <div class="form-field">
          <label class="form-label" for="reg-city">City / Area</label>
          <input id="reg-city" name="city" class="form-control" type="text" placeholder="Austin" />
        </div>
      </div>
      ${
        authRole === 'merchant'
          ? `
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="reg-business">Business Name</label>
              <input id="reg-business" name="business_name" class="form-control" type="text" required minlength="2" placeholder="Rivera Home Services" />
            </div>
            <div class="form-field">
              <label class="form-label" for="reg-category">Primary Category</label>
              <select id="reg-category" name="primary_category" class="form-control" required>
                ${categoryOptions}
              </select>
            </div>
          </div>
          <div class="form-field">
            <label class="form-label" for="reg-area">Service Coverage Area</label>
            <input id="reg-area" name="service_area" class="form-control" type="text" placeholder="Metro North & Central" />
          </div>
          `
          : ''
      }
      <div class="form-field">
        <label class="form-label" for="reg-password">Password (min. 8 characters)</label>
        <input id="reg-password" name="password" class="form-control" type="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters" />
      </div>
      <button type="submit" class="btn btn-primary" id="auth-submit-btn">Create Account</button>
    `;
  }

  return `
    <section class="auth-shell">
      <div class="container">
        <div class="auth-card">
          <div class="segmented-control" role="tablist" aria-label="Account role">
            <button type="button" class="segmented-btn ${authRole === 'customer' ? 'is-active' : ''}" data-auth-role="customer">Customer</button>
            <button type="button" class="segmented-btn ${authRole === 'merchant' ? 'is-active' : ''}" data-auth-role="merchant">Merchant</button>
            <button type="button" class="segmented-btn ${authRole === 'admin' ? 'is-active' : ''}" data-auth-role="admin">Admin</button>
          </div>

          <h1 class="panel-title" style="margin-bottom: 6px;">${escapeHtml(formTitle)}</h1>
          <p style="margin: 0 0 20px; color: var(--color-text-secondary); font-size: 0.9375rem;">${escapeHtml(formSubtitle)}</p>

          <div id="auth-feedback"></div>

          <form id="auth-form" class="form-grid" novalidate>
            ${fieldsHtml}
          </form>

          ${
            !isAdmin
              ? `
              <div style="margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--color-border); text-align: center; font-size: 0.9375rem; color: var(--color-text-secondary);">
                ${
                  authMode === 'login'
                    ? `New to SERVORA? <button type="button" id="switch-auth-mode-btn" style="background:none;border:none;color:var(--color-primary);font-weight:600;cursor:pointer;">Create an account</button>`
                    : `Already registered? <button type="button" id="switch-auth-mode-btn" style="background:none;border:none;color:var(--color-primary);font-weight:600;cursor:pointer;">Sign in</button>`
                }
              </div>
              `
              : ''
          }
        </div>
      </div>
    </section>
  `;
}

function renderDashboardView() {
  const user = appState.user;
  if (!user) {
    return renderAuthView();
  }

  const role = user.role;
  const tab = appState.dashboardTab;
  const tabs =
    role === 'admin'
      ? [
          {id: 'overview', label: 'Platform Overview'},
          {id: 'users', label: 'Users'},
          {id: 'categories', label: 'Categories'},
          {id: 'services', label: 'Services & Reports'},
        ]
      : role === 'merchant'
        ? [
            {id: 'overview', label: 'Business Overview'},
            {id: 'bookings', label: `Bookings (${appState.merchantBookings.length})`},
            {id: 'services', label: 'Manage Services'},
            {id: 'reviews', label: `Reviews (${appState.merchantReviewCount})`},
            {id: 'notifications', label: `Notifications (${appState.unreadNotifications})`},
            {id: 'profile', label: 'Business Profile'},
          ]
        : [
            {id: 'overview', label: 'Account Overview'},
            {id: 'bookings', label: `My Bookings (${appState.myBookings.length})`},
            {id: 'favourites', label: `Saved Services (${appState.favourites.length})`},
            {id: 'notifications', label: `Notifications (${appState.unreadNotifications})`},
            {id: 'profile', label: 'Profile Settings'},
          ];

  const catList = appState.categories.length ? appState.categories : SERVICE_CATEGORIES;
  const categoryOptions = catList
    .map(
      (c) =>
        `<option value="${escapeHtml(c.name)}" ${user.merchant_profile?.primary_category === c.name ? 'selected' : ''}>${escapeHtml(c.name)}</option>`,
    )
    .join('');

  let mainContent = '';

  if (role === 'admin') {
    mainContent = renderAdminTabPanel(tab, appState.adminData, appState.adminLoading, appState.adminError);
  } else if (role === 'merchant' && tab === 'services') {
    mainContent = renderMerchantServicesPanel();
  } else if (role === 'merchant' && tab === 'bookings') {
    mainContent = renderMerchantBookingsPanel();
  } else if (role === 'merchant' && tab === 'reviews') {
    mainContent = renderMerchantReviewsPanel();
  } else if (role === 'customer' && tab === 'bookings') {
    mainContent = renderCustomerBookingsPanel();
  } else if (role === 'customer' && tab === 'favourites') {
    mainContent = renderCustomerFavouritesPanel();
  } else if ((role === 'customer' || role === 'merchant') && tab === 'notifications') {
    mainContent = renderNotificationsPanel();
  } else if (tab === 'profile') {
    mainContent = `
      <div class="panel">
        <div class="panel-header">
          <h1 class="panel-title">${role === 'merchant' ? 'Merchant Business Profile' : 'Customer Profile'}</h1>
        </div>
        <div id="profile-feedback"></div>
        ${
          role === 'merchant'
            ? `
            <div style="display:flex; align-items:center; gap: 16px; margin-bottom: 20px; padding-bottom: 20px; border-bottom: 1px solid var(--color-border);">
              <div class="provider-avatar" style="width: 68px; height: 68px;">
                ${renderImageWithFallback(
                  user.merchant_profile?.profile_image || '/src/assets/images/service_home_cleaning_1796378301143.jpg',
                  user.merchant_profile?.business_name || 'Merchant logo',
                  user.merchant_profile?.business_name || 'Merchant',
                )}
              </div>
              <div>
                <label class="form-label" for="merchant-avatar-file" style="display:block; margin-bottom: 6px;">Business Profile Photo</label>
                <input id="merchant-avatar-file" type="file" accept="image/png,image/jpeg,image/webp" class="form-control" />
              </div>
            </div>
            `
            : ''
        }
        <form id="profile-form" class="form-grid">
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="prof-name">Full Name</label>
              <input id="prof-name" name="full_name" class="form-control" type="text" required minlength="2" value="${escapeHtml(user.full_name)}" />
            </div>
            <div class="form-field">
              <label class="form-label" for="prof-phone">Phone Number</label>
              <input id="prof-phone" name="phone" class="form-control" type="tel" value="${escapeHtml(user.phone)}" />
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="prof-email">Email Address</label>
              <input id="prof-email" class="form-control" type="email" value="${escapeHtml(user.email)}" disabled />
            </div>
            <div class="form-field">
              <label class="form-label" for="prof-city">City / Area</label>
              <input id="prof-city" name="city" class="form-control" type="text" value="${escapeHtml(user.city)}" />
            </div>
          </div>
          ${
            role === 'merchant'
              ? `
              <div class="form-row-2">
                <div class="form-field">
                  <label class="form-label" for="prof-business">Business Name</label>
                  <input id="prof-business" name="business_name" class="form-control" type="text" required value="${escapeHtml(user.merchant_profile?.business_name || '')}" />
                </div>
                <div class="form-field">
                  <label class="form-label" for="prof-category">Primary Category</label>
                  <select id="prof-category" name="primary_category" class="form-control">
                    ${categoryOptions}
                  </select>
                </div>
              </div>
              <div class="form-field">
                <label class="form-label" for="prof-area">Service Area</label>
                <input id="prof-area" name="service_area" class="form-control" type="text" value="${escapeHtml(user.merchant_profile?.service_area || '')}" />
              </div>
              <div class="form-field">
                <label class="form-label" for="prof-bio">Business Summary</label>
                <textarea id="prof-bio" name="bio" class="form-control" placeholder="Describe your experience, equipment, and service guarantees.">${escapeHtml(user.merchant_profile?.bio || '')}</textarea>
              </div>
              `
              : ''
          }
          <div>
            <button type="submit" class="btn btn-primary" id="profile-save-btn">Save Changes</button>
          </div>
        </form>
      </div>
    `;
  } else {
    const mStats = appState.merchantBookingStats || {
      total_bookings: appState.merchantBookings.length,
      pending_bookings: 0,
      completed_bookings: 0,
      call_requests: 0,
      revenue: 0,
    };
    const activeCustomerBookings = appState.myBookings.filter((b) =>
      ['pending', 'confirmed', 'in_progress'].includes(b.booking_status),
    ).length;

    mainContent = `
      <div class="metrics-grid">
        <div class="metric-tile">
          <span class="metric-label">${role === 'merchant' ? 'Total Bookings' : 'Account Role'}</span>
          <span class="metric-value" ${role === 'merchant' ? '' : 'style="font-size: 1.25rem; text-transform: capitalize;"'}>
            ${role === 'merchant' ? escapeHtml(mStats.total_bookings) : escapeHtml(role)}
          </span>
        </div>
        <div class="metric-tile">
          <span class="metric-label">${role === 'merchant' ? 'Pending Requests' : 'Active Bookings'}</span>
          <span class="metric-value">${role === 'merchant' ? escapeHtml(mStats.pending_bookings) : escapeHtml(activeCustomerBookings)}</span>
        </div>
        <div class="metric-tile">
          <span class="metric-label">${role === 'merchant' ? 'Completed Jobs' : 'Total Bookings'}</span>
          <span class="metric-value">${role === 'merchant' ? escapeHtml(mStats.completed_bookings) : escapeHtml(appState.myBookings.length)}</span>
        </div>
        <div class="metric-tile">
          <span class="metric-label">${role === 'merchant' ? 'Earned Revenue' : 'Database Mode'}</span>
          <span class="metric-value" ${role === 'merchant' ? '' : 'style="font-size: 1rem;"'}>
            ${role === 'merchant' ? `$${escapeHtml(Number(mStats.revenue || 0).toFixed(2))}` : escapeHtml(appState.dbHealth?.database?.mode || 'connected')}
          </span>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h1 class="panel-title">Welcome, ${escapeHtml(user.full_name)}</h1>
          <div style="display:flex; flex-wrap:wrap; gap: 10px;">
            ${
              role === 'merchant'
                ? `<button type="button" class="btn btn-primary btn-sm" data-dash-tab="bookings">Manage Bookings</button>
                   <button type="button" class="btn btn-secondary btn-sm" data-dash-tab="services">Manage Services</button>
                   <button type="button" class="btn btn-secondary btn-sm" data-dash-tab="reviews">Reviews</button>`
                : `<button type="button" class="btn btn-primary btn-sm" data-dash-tab="bookings">My Bookings</button>
                   <button type="button" class="btn btn-secondary btn-sm" data-dash-tab="favourites">Saved Services</button>
                   <button type="button" class="btn btn-secondary btn-sm" data-nav-btn="services">Browse Services</button>`
            }
            <button type="button" class="btn btn-secondary btn-sm" data-dash-tab="notifications">Notifications (${escapeHtml(appState.unreadNotifications)})</button>
            <button type="button" class="btn btn-secondary btn-sm" data-dash-tab="profile">Edit Profile</button>
          </div>
        </div>
        <p style="margin: 0 0 16px; color: var(--color-text-secondary);">
          ${
            role === 'merchant'
              ? `Your merchant profile for <strong>${escapeHtml(user.merchant_profile?.business_name || 'your business')}</strong> (${escapeHtml(user.merchant_profile?.primary_category || 'General')}) lists <strong>${escapeHtml(appState.myServices.length)}</strong> service(s), holds <strong>${escapeHtml(appState.merchantReviewCount)}</strong> customer review(s), and has <strong>${escapeHtml(mStats.call_requests)}</strong> open location call request(s).`
              : `Your customer account is active. Schedule appointments, save favourite services, submit ratings after completed bookings, and track updates in real time.`
          }
        </p>
        <div class="meta-line">
          <span>Email: ${escapeHtml(user.email)}</span>
          <span aria-hidden="true">&middot;</span>
          <span>Phone: ${escapeHtml(user.phone || 'Not set')}</span>
          <span aria-hidden="true">&middot;</span>
          <span>Area: ${escapeHtml(user.city || 'Not set')}</span>
        </div>
      </div>
    `;
  }

  return `
    <section class="dashboard-shell">
      <div class="container dashboard-layout">
        <aside class="dashboard-sidebar" aria-label="Dashboard navigation">
          <div class="sidebar-user">
            <p class="sidebar-user-name">${escapeHtml(user.full_name)}</p>
            <p class="sidebar-user-meta">${escapeHtml(user.role.toUpperCase())} &middot; ${escapeHtml(user.email)}</p>
          </div>
          <nav class="sidebar-nav">
            ${tabs
              .map(
                (t) => `
              <button type="button" class="sidebar-link ${tab === t.id ? 'is-active' : ''}" data-dash-tab="${escapeHtml(t.id)}">
                <span>${escapeHtml(t.label)}</span>
              </button>
            `,
              )
              .join('')}
            <button type="button" class="sidebar-link" id="sidebar-logout-btn" style="color: var(--color-error);">
              <span>Sign Out</span>
            </button>
          </nav>
        </aside>

        <div class="dashboard-main">
          ${mainContent}
        </div>
      </div>
    </section>
  `;
}

function renderFooter() {
  const dbMode = appState.dbHealth?.database?.mode || 'checking';
  return `
    <footer class="site-footer">
      <div class="container">
        <div class="footer-grid">
          <div>
            <div class="brand-wordmark" style="margin-bottom: 10px;">
              <span>SERVORA</span>
            </div>
            <p style="margin: 0; color: var(--color-text-secondary); font-size: 0.9375rem; max-width: 34ch;">
              Services, closer to you. Connecting customers with trusted independent service providers.
            </p>
          </div>

          <div>
            <h3 class="footer-heading">Marketplace</h3>
            <ul class="footer-links">
              <li><button type="button" data-nav-btn="home">Home</button></li>
              <li><button type="button" data-nav-btn="services">Browse Services</button></li>
              <li><button type="button" data-nav-btn="providers">Service Providers</button></li>
              <li><button type="button" data-nav-btn="how-it-works">How It Works</button></li>
            </ul>
          </div>

          <div>
            <h3 class="footer-heading">Portals</h3>
            <ul class="footer-links">
              <li><button type="button" data-auth-cta="customer">Customer Sign Up</button></li>
              <li><button type="button" data-auth-cta="merchant">Become a Merchant</button></li>
              <li><button type="button" data-auth-cta="admin">Admin Portal</button></li>
            </ul>
          </div>

          <div>
            <h3 class="footer-heading">Platform</h3>
            <ul class="footer-links">
              <li>SERVORA Marketplace v1.0</li>
              <li>Backend Mode: <span class="mono">${escapeHtml(dbMode)}</span></li>
            </ul>
          </div>
        </div>

        <div class="footer-bottom">
          <span>&copy; 2026 SERVORA. All rights reserved.</span>
          <span>Services, closer to you.</span>
        </div>
      </div>
    </footer>
  `;
}

async function loadAdminOverview() {
  if (!appState.user || appState.user.role !== 'admin') return;
  appState.adminLoading = true;
  appState.adminError = '';
  renderApp();
  try {
    const data = await api.getAdminOverview();
    appState.adminData = data;
  } catch (err) {
    appState.adminError = err.message || 'Unable to load platform administration data.';
  } finally {
    appState.adminLoading = false;
    renderApp();
  }
}

async function handleLogout() {
  try {
    if (appState.token) {
      await api.logout();
    }
  } catch {
    // Clear client session regardless of network failure
  } finally {
    clearAuthSession();
    navigateTo('home');
  }
}

function attachEventListeners() {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const target = el.getAttribute('data-nav');
      if (target === 'how-it-works') {
        if (appState.route !== 'home') {
          appState.route = 'home';
          renderApp();
        }
        document.getElementById('how-it-works-section')?.scrollIntoView({behavior: 'smooth'});
        appState.mobileMenuOpen = false;
        return;
      }
      navigateTo(target);
    });
  });

  document.querySelectorAll('[data-nav-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-nav-btn');
      if (target === 'how-it-works') {
        if (appState.route !== 'home') {
          appState.route = 'home';
          renderApp();
        }
        document.getElementById('how-it-works-section')?.scrollIntoView({behavior: 'smooth'});
        return;
      }
      navigateTo(target);
    });
  });

  document.querySelectorAll('[data-auth-cta]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const role = btn.getAttribute('data-auth-cta') || 'customer';
      navigateTo('auth', {
        authRole: role,
        authMode: role === 'admin' ? 'login' : 'register',
      });
    });
  });

  document.getElementById('header-signin-btn')?.addEventListener('click', () => {
    navigateTo('auth', {authMode: 'login', authRole: 'customer'});
  });
  document.getElementById('mobile-signin-btn')?.addEventListener('click', () => {
    navigateTo('auth', {authMode: 'login', authRole: 'customer'});
  });
  document.getElementById('header-logout-btn')?.addEventListener('click', handleLogout);
  document.getElementById('mobile-logout-btn')?.addEventListener('click', handleLogout);
  document.getElementById('sidebar-logout-btn')?.addEventListener('click', handleLogout);

  document.getElementById('mobile-menu-toggle')?.addEventListener('click', () => {
    appState.mobileMenuOpen = !appState.mobileMenuOpen;
    renderApp();
  });

  document.getElementById('hero-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = document.getElementById('hero-query-input')?.value || '';
    const city = document.getElementById('hero-city-input')?.value || '';
    navigateTo('services', {query, city, category: 'all'});
  });

  document.querySelectorAll('[data-category-slug]').forEach((card) => {
    card.addEventListener('click', () => {
      const slug = card.getAttribute('data-category-slug') || 'all';
      navigateTo('services', {category: slug, query: ''});
    });
  });

  document.querySelectorAll('[data-browse-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const catName = btn.getAttribute('data-browse-category') || 'all';
      const catSource = appState.categories.length ? appState.categories : SERVICE_CATEGORIES;
      const match = catSource.find((c) => c.name === catName);
      navigateTo('services', {category: match ? match.slug : 'all', query: ''});
    });
  });

  document.querySelectorAll('[data-view-service]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const serviceId = btn.getAttribute('data-view-service');
      if (serviceId) fetchServiceDetail(serviceId);
    });
  });

  document.querySelectorAll('[data-view-merchant]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const merchantId = btn.getAttribute('data-view-merchant');
      if (merchantId) fetchMerchantDetail(merchantId);
    });
  });

  // Services Filter Bar
  document.getElementById('services-filter-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    appState.filters.query = document.getElementById('filter-query')?.value || '';
    appState.filters.category = document.getElementById('filter-category')?.value || 'all';
    appState.filters.city = document.getElementById('filter-location')?.value || '';
    appState.filters.availability = document.getElementById('filter-availability')?.value || 'all';
    appState.filters.minPrice = document.getElementById('filter-min-price')?.value || '';
    appState.filters.maxPrice = document.getElementById('filter-max-price')?.value || '';
    appState.filters.minRating = document.getElementById('filter-rating')?.value || '';
    appState.filters.sort = document.getElementById('filter-sort')?.value || 'recommended';
    fetchServicesList();
  });

  ['filter-category', 'filter-availability', 'filter-rating', 'filter-sort'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      document.getElementById('services-filter-form')?.dispatchEvent(new Event('submit', {cancelable: true}));
    });
  });

  const resetFilters = () => {
    appState.filters = {
      query: '',
      category: 'all',
      city: '',
      minPrice: '',
      maxPrice: '',
      minRating: '',
      availability: 'all',
      sort: 'recommended',
    };
    fetchServicesList();
  };
  document.getElementById('reset-filters-btn')?.addEventListener('click', resetFilters);
  document.getElementById('empty-reset-btn')?.addEventListener('click', resetFilters);

  // Service Finder Assistant
  document.getElementById('toggle-assistant-btn')?.addEventListener('click', () => {
    appState.assistantOpen = !appState.assistantOpen;
    renderApp();
  });

  document.getElementById('assistant-prompt-input')?.addEventListener('input', (e) => {
    appState.assistantPrompt = e.target.value || '';
  });

  document.getElementById('assistant-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const prompt = (document.getElementById('assistant-prompt-input')?.value || '').trim();
    appState.assistantPrompt = prompt;
    if (prompt.length < 3) {
      appState.assistantError = 'Please enter at least 3 characters describing what you need.';
      renderApp();
      return;
    }
    appState.assistantLoading = true;
    appState.assistantError = '';
    renderApp();
    try {
      appState.assistantResult = await api.recommendServices(prompt);
    } catch (err) {
      appState.assistantError = err.message || 'Unable to retrieve service recommendations.';
    } finally {
      appState.assistantLoading = false;
      renderApp();
    }
  });

  // Service Detail interactive controls (Date picker, live slot selection, quantity, cart)
  document.getElementById('detail-date-input')?.addEventListener('change', (e) => {
    const svc = appState.selectedService;
    if (svc && e.target.value) {
      fetchSlotsForSelectedService(svc.id, e.target.value);
    }
  });

  document.querySelectorAll('[data-slot-select]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      appState.selectedSlotState.selectedTime = btn.getAttribute('data-slot-select') || '';
      renderApp();
    });
  });

  document.getElementById('detail-qty-minus')?.addEventListener('click', () => {
    if (appState.selectedSlotState.quantity > 1) {
      appState.selectedSlotState.quantity -= 1;
      renderApp();
    }
  });

  document.getElementById('detail-qty-plus')?.addEventListener('click', () => {
    if (appState.selectedSlotState.quantity < 5) {
      appState.selectedSlotState.quantity += 1;
      renderApp();
    }
  });

  document.getElementById('detail-instructions-input')?.addEventListener('input', (e) => {
    appState.selectedSlotState.instructions = e.target.value || '';
  });

  const addSelectedServiceToCart = (goToCart) => {
    const feedback = document.getElementById('detail-action-feedback');
    const svc = appState.selectedService;
    const slotState = appState.selectedSlotState;
    if (!svc) return;

    if (!slotState.isDayAvailable || !slotState.selectedTime) {
      if (feedback) {
        feedback.innerHTML = `<div class="alert alert-error">Please select an available date and time slot first.</div>`;
      }
      return;
    }

    if (appState.user && appState.user.role !== 'customer') {
      if (feedback) {
        feedback.innerHTML = `<div class="alert alert-error">Sign in with a Customer account to add services to cart and book.</div>`;
      }
      return;
    }

    const cartKey = `${svc.id}:${slotState.date}:${slotState.selectedTime}`;
    const existingIdx = appState.cart.findIndex((c) => c.cartKey === cartKey);
    const conflictMerchantSlot = appState.cart.find(
      (c) =>
        c.cartKey !== cartKey &&
        c.merchant_id === svc.merchant_id &&
        c.appointment_date === slotState.date &&
        c.appointment_time === slotState.selectedTime,
    );
    if (conflictMerchantSlot) {
      if (feedback) {
        feedback.innerHTML = `<div class="alert alert-error">You already have a service in your cart with this merchant at ${escapeHtml(slotState.date)} ${escapeHtml(slotState.selectedTime)}.</div>`;
      }
      return;
    }

    const itemPayload = {
      cartKey,
      service_id: svc.id,
      service_title: svc.title,
      merchant_id: svc.merchant_id,
      merchant_name: svc.merchant?.business_name || 'Verified Merchant',
      image: (svc.images && svc.images[0]) || '/src/assets/images/service_home_cleaning_1796378301143.jpg',
      unit_price: Number(svc.price),
      duration_minutes: svc.duration_minutes,
      appointment_date: slotState.date,
      appointment_time: slotState.selectedTime,
      quantity: Number(slotState.quantity) || 1,
      instructions: (slotState.instructions || '').trim(),
    };

    if (existingIdx >= 0) {
      appState.cart[existingIdx] = itemPayload;
    } else {
      appState.cart.push(itemPayload);
    }
    appState.confirmedBookings = [];
    appState.checkoutError = '';

    if (goToCart) {
      navigateTo('cart');
      return;
    }

    renderApp();
    const updatedFeedback = document.getElementById('detail-action-feedback');
    if (updatedFeedback) {
      updatedFeedback.innerHTML = `
        <div class="alert alert-success">
          Added <strong>${escapeHtml(svc.title)}</strong> (${escapeHtml(slotState.date)} at ${escapeHtml(slotState.selectedTime)}) to cart.
          <button type="button" class="btn btn-subtle btn-sm" style="margin-left: 8px;" data-nav-btn="cart">View Cart (${escapeHtml(appState.cart.length)})</button>
        </div>`;
      updatedFeedback.querySelector('[data-nav-btn="cart"]')?.addEventListener('click', () => navigateTo('cart'));
    }
  };

  document.getElementById('detail-book-btn')?.addEventListener('click', () => addSelectedServiceToCart(true));
  document.getElementById('detail-add-cart-btn')?.addEventListener('click', () => addSelectedServiceToCart(false));

  document.getElementById('detail-fav-btn')?.addEventListener('click', async () => {
    const feedback = document.getElementById('detail-action-feedback');
    const svc = appState.selectedService;
    if (!svc) return;
    if (!appState.user) {
      navigateTo('auth', {authMode: 'login', authRole: 'customer'});
      return;
    }
    if (appState.user.role !== 'customer') {
      if (feedback) {
        feedback.innerHTML = `<div class="alert alert-info">Only Customer accounts can bookmark saved services.</div>`;
      }
      return;
    }
    const isFav = appState.favouriteIds.includes(svc.id);
    try {
      const res = isFav ? await api.removeFavourite(svc.id) : await api.addFavourite(svc.id);
      appState.favouriteIds = res.service_ids || [];
      fetchFavourites();
      const fb = document.getElementById('detail-action-feedback');
      if (fb) {
        fb.innerHTML = `<div class="alert alert-success">${escapeHtml(res.message || 'Favourites updated.')}</div>`;
      }
    } catch (err) {
      if (feedback) {
        feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    }
  });

  document.getElementById('toggle-report-btn')?.addEventListener('click', () => {
    appState.reportOpen = !appState.reportOpen;
    renderApp();
  });

  document.getElementById('report-listing-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const svc = appState.selectedService;
    if (!svc) return;
    const reason = (e.target.querySelector('textarea[name="reason"]')?.value || '').trim();
    const feedback = document.getElementById('report-feedback');
    try {
      const res = await api.submitReport({service_id: svc.id, reason});
      appState.reportOpen = false;
      renderApp();
      const fb = document.getElementById('report-feedback');
      if (fb) {
        fb.innerHTML = `<div class="alert alert-success" style="margin-bottom:0;">${escapeHtml(res.message)}</div>`;
      }
    } catch (err) {
      if (feedback) {
        feedback.innerHTML = `<div class="alert alert-error" style="margin-bottom:0;">${escapeHtml(err.message)}</div>`;
      }
    }
  });

  // Auth role tabs & mode switcher
  document.querySelectorAll('[data-auth-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.authRole = btn.getAttribute('data-auth-role') || 'customer';
      renderApp();
    });
  });

  document.getElementById('switch-auth-mode-btn')?.addEventListener('click', () => {
    appState.authMode = appState.authMode === 'login' ? 'register' : 'login';
    renderApp();
  });

  document.getElementById('auth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const feedback = document.getElementById('auth-feedback');
    const submitBtn = document.getElementById('auth-submit-btn');
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>Processing...</span>`;
    }
    if (feedback) feedback.innerHTML = '';

    try {
      let res;
      if (appState.authRole === 'admin') {
        const showClaim =
          !appState.adminStatus.admin_env_configured && !appState.adminStatus.admin_claimed;
        res = showClaim ? await api.adminClaim(payload) : await api.adminLogin(payload);
        appState.adminStatus.admin_claimed = true;
      } else if (appState.authMode === 'register') {
        res = await api.register({...payload, role: appState.authRole});
      } else {
        res = await api.login(payload);
      }

      setAuthSession(res.token, res.user);
      if (res.user?.role === 'customer') {
        fetchFavourites();
        fetchNotifications();
      } else if (res.user?.role === 'merchant') {
        fetchNotifications();
        fetchMerchantReviews();
      }
      if (appState.cart.length > 0 && res.user?.role === 'customer') {
        navigateTo('cart');
      } else {
        navigateTo('dashboard', {dashboardTab: 'overview'});
      }
    } catch (err) {
      if (feedback) {
        feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Try Again';
      }
    }
  });

  // Dashboard navigation and profile form
  document.querySelectorAll('[data-dash-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = btn.getAttribute('data-dash-tab') || 'overview';
      appState.dashboardTab = nextTab;
      if (nextTab === 'bookings' && appState.user?.role === 'customer') {
        fetchMyBookings();
        return;
      }
      if (nextTab === 'favourites' && appState.user?.role === 'customer') {
        fetchFavourites();
        return;
      }
      if (nextTab === 'bookings' && appState.user?.role === 'merchant') {
        fetchMerchantBookings();
        return;
      }
      if (nextTab === 'reviews' && appState.user?.role === 'merchant') {
        fetchMerchantReviews();
        return;
      }
      if (nextTab === 'notifications') {
        fetchNotifications();
        return;
      }
      if (appState.user?.role === 'admin' && !appState.adminData) {
        loadAdminOverview();
        return;
      }
      renderApp();
    });
  });

  document.getElementById('refresh-admin-btn')?.addEventListener('click', () => {
    loadAdminOverview();
  });

  document.getElementById('merchant-avatar-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    const feedback = document.getElementById('profile-feedback');
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const uploaded = await api.uploadImage(dataUrl);
      await api.updateMerchantProfileImage(uploaded.url);
      if (appState.user?.merchant_profile) {
        appState.user.merchant_profile.profile_image = uploaded.url;
      }
      renderApp();
      const fb = document.getElementById('profile-feedback');
      if (fb) fb.innerHTML = `<div class="alert alert-success">Business profile photo updated.</div>`;
    } catch (err) {
      if (feedback) feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    }
  });

  document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('profile-feedback');
    const btn = document.getElementById('profile-save-btn');
    const payload = Object.fromEntries(new FormData(e.target).entries());

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>Saving...</span>`;
    }

    try {
      const res = await api.updateProfile(payload);
      appState.user = res.user;
      if (feedback) {
        feedback.innerHTML = `<div class="alert alert-success">${escapeHtml(res.message)}</div>`;
      }
    } catch (err) {
      if (feedback) {
        feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Save Changes';
      }
    }
  });

  // Merchant Service Upload & CRUD
  document.getElementById('svc-image-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    const feedback = document.getElementById('service-form-feedback');
    const hiddenInput = document.getElementById('svc-images-json');
    const preview = document.getElementById('svc-image-preview');
    if (!file || !hiddenInput || !preview) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const uploaded = await api.uploadImage(dataUrl);
      const current = JSON.parse(hiddenInput.value || '[]');
      const next = [uploaded.url, ...current].slice(0, 5);
      hiddenInput.value = JSON.stringify(next);
      preview.innerHTML = next
        .map((url) => `<div class="upload-thumb">${renderImageWithFallback(url, 'Uploaded preview', 'Uploaded')}</div>`)
        .join('');
      if (feedback) feedback.innerHTML = `<div class="alert alert-success">Image uploaded and attached to form.</div>`;
    } catch (err) {
      if (feedback) feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    }
  });

  document.getElementById('cancel-edit-service-btn')?.addEventListener('click', () => {
    appState.editingServiceId = null;
    renderApp();
  });

  document.getElementById('merchant-service-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const feedback = document.getElementById('service-form-feedback');
    const btn = document.getElementById('save-service-btn');

    const days = Array.from(form.querySelectorAll('input[name="availability_days"]:checked')).map((el) => el.value);
    const rawSlots = form.querySelector('#svc-slots')?.value || '';
    const time_slots = rawSlots
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    let images = [];
    try {
      images = JSON.parse(document.getElementById('svc-images-json')?.value || '[]');
    } catch {
      images = [];
    }

    const payload = {
      title: form.querySelector('#svc-title')?.value || '',
      category_slug: form.querySelector('#svc-category')?.value || '',
      price: Number(form.querySelector('#svc-price')?.value || 0),
      duration_minutes: Number(form.querySelector('#svc-duration')?.value || 60),
      service_area: form.querySelector('#svc-area')?.value || '',
      short_description: form.querySelector('#svc-short-desc')?.value || '',
      description: form.querySelector('#svc-description')?.value || '',
      availability_days: days,
      time_slots,
      images,
    };

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>Saving...</span>`;
    }

    try {
      if (appState.editingServiceId) {
        await api.updateService(appState.editingServiceId, payload);
        appState.editingServiceId = null;
      } else {
        await api.createService(payload);
      }
      await fetchMyServices();
      const [catsRes, svcsRes] = await Promise.all([api.getCategories(), api.getServices()]);
      appState.categories = catsRes.categories || [];
      appState.services = svcsRes.services || [];
      renderApp();
      const fb = document.getElementById('service-form-feedback');
      if (fb) fb.innerHTML = `<div class="alert alert-success">Service saved to marketplace catalog.</div>`;
    } catch (err) {
      if (feedback) feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      if (btn) {
        btn.disabled = false;
        btn.textContent = appState.editingServiceId ? 'Update Service' : 'Publish Service';
      }
    }
  });

  document.querySelectorAll('[data-edit-service]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.editingServiceId = btn.getAttribute('data-edit-service');
      renderApp();
      window.scrollTo({top: 0, behavior: 'smooth'});
    });
  });

  document.querySelectorAll('[data-toggle-service]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-toggle-service');
      const nextActive = btn.getAttribute('data-next-active') === 'true';
      if (!id) return;
      try {
        await api.updateService(id, {is_active: nextActive});
        await fetchMyServices();
      } catch {
        renderApp();
      }
    });
  });

  document.querySelectorAll('[data-delete-service]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-delete-service');
      if (!id) return;
      if (btn.dataset.confirmed !== 'true') {
        btn.dataset.confirmed = 'true';
        btn.textContent = 'Confirm Delete';
        return;
      }
      try {
        await api.deleteService(id);
        await fetchMyServices();
      } catch {
        renderApp();
      }
    });
  });

  // Phase 3 Cart, Checkout & Location Assistance Listeners
  document.querySelectorAll('[data-cart-qty-minus]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-cart-qty-minus');
      const item = appState.cart.find((c) => c.cartKey === key);
      if (item && item.quantity > 1) {
        item.quantity -= 1;
        renderApp();
      }
    });
  });

  document.querySelectorAll('[data-cart-qty-plus]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-cart-qty-plus');
      const item = appState.cart.find((c) => c.cartKey === key);
      if (item && item.quantity < 5) {
        item.quantity += 1;
        renderApp();
      }
    });
  });

  document.querySelectorAll('[data-cart-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-cart-remove');
      appState.cart = appState.cart.filter((c) => c.cartKey !== key);
      renderApp();
    });
  });

  document.getElementById('loc-address')?.addEventListener('input', (e) => {
    appState.checkoutLocation.address = e.target.value || '';
  });
  document.getElementById('loc-landmark')?.addEventListener('input', (e) => {
    appState.checkoutLocation.landmark = e.target.value || '';
  });
  document.getElementById('loc-directions')?.addEventListener('input', (e) => {
    appState.checkoutLocation.directions = e.target.value || '';
  });
  document.getElementById('loc-request-call')?.addEventListener('change', (e) => {
    appState.checkoutLocation.request_call = Boolean(e.target.checked);
  });

  document.getElementById('geo-locate-btn')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      appState.checkoutLocation.geoStatus = 'error';
      appState.checkoutLocation.geoMessage =
        'Browser geolocation is unavailable on this device. Please enter your street address and landmark manually below.';
      renderApp();
      return;
    }
    appState.checkoutLocation.geoStatus = 'loading';
    appState.checkoutLocation.geoMessage = 'Requesting one-time location permission from your browser...';
    renderApp();
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        appState.checkoutLocation.coordinates = {
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        };
        appState.checkoutLocation.geoStatus = 'success';
        appState.checkoutLocation.geoMessage =
          'Current coordinates attached to this booking request. Please confirm your street address and unit number below.';
        renderApp();
      },
      () => {
        appState.checkoutLocation.geoStatus = 'error';
        appState.checkoutLocation.geoMessage =
          'Location permission was declined or timed out. You can enter your street address and landmark manually below.';
        renderApp();
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 0},
    );
  });

  document.getElementById('checkout-signin-btn')?.addEventListener('click', () => {
    navigateTo('auth', {authMode: 'login', authRole: 'customer'});
  });

  document.getElementById('confirm-pay-btn')?.addEventListener('click', async () => {
    if (!appState.user || appState.user.role !== 'customer') return;
    const address = (appState.checkoutLocation.address || '').trim();
    if (address.length < 5) {
      appState.checkoutError = 'Please enter a complete street address (at least 5 characters) before confirming.';
      renderApp();
      return;
    }

    appState.checkoutSubmitting = true;
    appState.checkoutError = '';
    renderApp();

    try {
      const itemsPayload = appState.cart.map((c) => ({
        service_id: c.service_id,
        appointment_date: c.appointment_date,
        appointment_time: c.appointment_time,
        quantity: c.quantity,
        instructions: c.instructions || '',
      }));

      const orderRes = await api.createPaymentOrder(itemsPayload);

      const coords = appState.checkoutLocation.coordinates;
      const locationPayload = {
        address,
        landmark: (appState.checkoutLocation.landmark || '').trim(),
        directions: (appState.checkoutLocation.directions || '').trim(),
        ...(coords
          ? {
              latitude: coords.latitude ?? coords.lat,
              longitude: coords.longitude ?? coords.lng,
            }
          : {}),
        request_call: Boolean(appState.checkoutLocation.request_call),
      };

      const checkoutRes = await api.checkoutBookings({
        items: itemsPayload,
        location: locationPayload,
        order_id: orderRes.order_id,
        order_signature: orderRes.order_signature || '',
      });

      appState.confirmedBookings = checkoutRes.bookings || [];
      clearCart();
      appState.checkoutSubmitting = false;
      fetchMyBookings();
      renderApp();
    } catch (err) {
      appState.checkoutSubmitting = false;
      appState.checkoutError = err.message || 'Unable to complete booking checkout. Please verify your slots and try again.';
      renderApp();
    }
  });

  document.getElementById('conf-view-bookings-btn')?.addEventListener('click', () => {
    navigateTo('dashboard', {dashboardTab: 'bookings'});
  });

  // Customer & Merchant Booking Management Listeners
  document.getElementById('refresh-customer-bookings-btn')?.addEventListener('click', fetchMyBookings);
  document.getElementById('refresh-merchant-bookings-btn')?.addEventListener('click', fetchMerchantBookings);

  document.querySelectorAll('[data-request-call]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const bookingId = btn.getAttribute('data-request-call');
      const feedback = document.getElementById('customer-bookings-feedback');
      if (!bookingId) return;
      btn.disabled = true;
      btn.textContent = 'Sending Request...';
      try {
        await api.requestBookingCall(bookingId);
        await fetchMyBookings();
        const fb = document.getElementById('customer-bookings-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-success">Call request sent to your assigned merchant.</div>`;
      } catch (err) {
        if (feedback) feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
        btn.disabled = false;
        btn.textContent = 'Request Merchant Call';
      }
    });
  });

  document.querySelectorAll('[data-booking-status]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const raw = btn.getAttribute('data-booking-status') || '';
      const [bookingId, nextStatus] = raw.split(':');
      const feedback = document.getElementById('merchant-bookings-feedback');
      if (!bookingId || !nextStatus) return;
      btn.disabled = true;
      try {
        await api.updateBookingStatus(bookingId, nextStatus);
        await fetchMerchantBookings();
        const fb = document.getElementById('merchant-bookings-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-success">Booking status updated to ${escapeHtml(nextStatus)}.</div>`;
      } catch (err) {
        if (feedback) feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
        btn.disabled = false;
      }
    });
  });

  document.querySelectorAll('[data-loc-assist-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const bookingId = form.getAttribute('data-loc-assist-form');
      const feedback = document.getElementById('merchant-bookings-feedback');
      if (!bookingId) return;
      const fd = new FormData(form);
      const payload = {
        location_assistance_status: fd.get('location_assistance_status'),
        clarified_location: fd.get('clarified_location'),
      };
      try {
        await api.updateLocationAssistance(bookingId, payload);
        await fetchMerchantBookings();
        const fb = document.getElementById('merchant-bookings-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-success">Location assistance updated for booking.</div>`;
      } catch (err) {
        if (feedback) feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    });
  });

  // Phase 4 Customer Reviews, Saved Services, Notifications, Merchant Reviews & Admin Moderation Listeners
  document.querySelectorAll('[data-review-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const bookingId = form.getAttribute('data-review-form');
      const feedback = document.getElementById('customer-bookings-feedback');
      if (!bookingId) return;
      const fd = new FormData(form);
      const rating = Number(fd.get('rating') || 0);
      const comment = String(fd.get('comment') || '').trim();
      try {
        const res = await api.createReview({booking_id: bookingId, rating, comment});
        await fetchMyBookings();
        const svcRes = await api.getServices().catch(() => null);
        if (svcRes?.services) appState.services = svcRes.services;
        const fb = document.getElementById('customer-bookings-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-success">${escapeHtml(res.message || 'Review submitted.')}</div>`;
      } catch (err) {
        if (feedback) feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    });
  });

  document.querySelectorAll('[data-remove-fav]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const svcId = btn.getAttribute('data-remove-fav');
      if (!svcId) return;
      try {
        await api.removeFavourite(svcId);
        await fetchFavourites();
      } catch (err) {
        const fb = document.getElementById('favourites-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    });
  });

  document.getElementById('refresh-notifications-btn')?.addEventListener('click', fetchNotifications);
  document.getElementById('refresh-merchant-reviews-btn')?.addEventListener('click', fetchMerchantReviews);

  document.getElementById('mark-all-read-btn')?.addEventListener('click', async () => {
    try {
      await api.markAllNotificationsRead();
      await fetchNotifications();
    } catch (err) {
      const fb = document.getElementById('notifications-feedback');
      if (fb) fb.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    }
  });

  document.querySelectorAll('[data-read-notif]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const notifId = btn.getAttribute('data-read-notif');
      if (!notifId) return;
      try {
        await api.markNotificationRead(notifId);
        await fetchNotifications();
      } catch (err) {
        const fb = document.getElementById('notifications-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    });
  });

  document.querySelectorAll('[data-admin-user-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const userId = btn.getAttribute('data-admin-user-toggle');
      const nextActive = btn.getAttribute('data-next-active') === 'true';
      if (!userId) return;
      try {
        const res = await api.toggleAdminUserStatus(userId, nextActive);
        await loadAdminOverview();
        const fb = document.getElementById('admin-panel-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-success">${escapeHtml(res.message)}</div>`;
      } catch (err) {
        const fb = document.getElementById('admin-panel-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    });
  });

  document.getElementById('admin-create-category-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      name: String(fd.get('name') || '').trim(),
      description: String(fd.get('description') || '').trim(),
      icon: String(fd.get('icon') || 'sparkles'),
    };
    try {
      const res = await api.createAdminCategory(payload);
      const catsRes = await api.getCategories().catch(() => null);
      if (catsRes?.categories) appState.categories = catsRes.categories;
      await loadAdminOverview();
      const fb = document.getElementById('admin-panel-feedback');
      if (fb) fb.innerHTML = `<div class="alert alert-success">${escapeHtml(res.message)}</div>`;
    } catch (err) {
      const fb = document.getElementById('admin-panel-feedback');
      if (fb) fb.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    }
  });

  document.querySelectorAll('[data-admin-cat-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const catId = btn.getAttribute('data-admin-cat-toggle');
      const nextActive = btn.getAttribute('data-next-active') === 'true';
      if (!catId) return;
      try {
        const res = await api.updateAdminCategory(catId, {is_active: nextActive});
        const catsRes = await api.getCategories().catch(() => null);
        if (catsRes?.categories) appState.categories = catsRes.categories;
        await loadAdminOverview();
        const fb = document.getElementById('admin-panel-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-success">${escapeHtml(res.message)}</div>`;
      } catch (err) {
        const fb = document.getElementById('admin-panel-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    });
  });

  document.querySelectorAll('[data-admin-svc-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const svcId = btn.getAttribute('data-admin-svc-toggle');
      const nextActive = btn.getAttribute('data-next-active') === 'true';
      if (!svcId) return;
      try {
        const res = await api.toggleAdminServiceStatus(svcId, nextActive);
        const svcRes = await api.getServices().catch(() => null);
        if (svcRes?.services) appState.services = svcRes.services;
        await loadAdminOverview();
        const fb = document.getElementById('admin-panel-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-success">${escapeHtml(res.message)}</div>`;
      } catch (err) {
        const fb = document.getElementById('admin-panel-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    });
  });

  document.querySelectorAll('[data-admin-report-action]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const raw = btn.getAttribute('data-admin-report-action') || '';
      const [reportId, status, deactivateFlag] = raw.split(':');
      if (!reportId || !status) return;
      const deactivate_service = deactivateFlag === 'true';
      try {
        const res = await api.resolveAdminReport(reportId, {
          status,
          deactivate_service,
          admin_note: deactivate_service ? 'Resolved and listing deactivated by admin.' : 'Dismissed by admin.',
        });
        const svcRes = await api.getServices().catch(() => null);
        if (svcRes?.services) appState.services = svcRes.services;
        await loadAdminOverview();
        const fb = document.getElementById('admin-panel-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-success">${escapeHtml(res.message)}</div>`;
      } catch (err) {
        const fb = document.getElementById('admin-panel-feedback');
        if (fb) fb.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    });
  });
}

export function renderApp() {
  const root = appRoot();
  if (!root) return;

  let bodyHtml = '';
  if (appState.route === 'services') {
    bodyHtml = renderServicesView();
  } else if (appState.route === 'service-detail') {
    bodyHtml = renderServiceDetailView();
  } else if (appState.route === 'providers') {
    bodyHtml = renderProvidersView();
  } else if (appState.route === 'provider-detail') {
    bodyHtml = renderProviderDetailView();
  } else if (appState.route === 'cart') {
    bodyHtml = renderCartCheckoutView();
  } else if (appState.route === 'auth') {
    bodyHtml = renderAuthView();
  } else if (appState.route === 'dashboard') {
    bodyHtml = renderDashboardView();
  } else {
    bodyHtml = renderHomeView();
  }

  root.innerHTML = `
    ${renderHeader()}
    <main id="main-content">${bodyHtml}</main>
    ${renderFooter()}
  `;

  attachEventListeners();
}

async function bootstrap() {
  renderApp();
  try {
    const [health, authStatus, catRes, svcRes] = await Promise.all([
      api.getHealth().catch(() => null),
      api.getAuthStatus().catch(() => null),
      api.getCategories().catch(() => null),
      api.getServices().catch(() => null),
    ]);
    if (health) appState.dbHealth = health;
    if (authStatus) appState.adminStatus = authStatus;
    if (catRes?.categories) appState.categories = catRes.categories;
    if (svcRes?.services) appState.services = svcRes.services;
    renderApp();
  } catch {
    // Non-blocking initial load
  }
}

bootstrap();
