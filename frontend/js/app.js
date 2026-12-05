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
import {
  escapeHtml,
  formatInr,
  getCategoryIconSvg,
  getServiceFallbackImage,
  getServiceImage,
  renderImageWithFallback,
} from './ui.js';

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
  appState.servicesPage = 1;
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
  appState.eventInquiry = {
    event_date: '',
    event_location: '',
    guest_count: '',
    requirements: '',
    submitting: false,
    message: '',
    error: '',
  };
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

function renderIcon(name, size = 19) {
  const paths = {
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    categories: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    providers: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M20 8v6m3-3h-6"/>',
    bookings: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
    heart: '<path d="M20.8 8.6c0 5.2-8.8 11-8.8 11s-8.8-5.8-8.8-11A4.6 4.6 0 0 1 12 6.1a4.6 4.6 0 0 1 8.8 2.5Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a7.8 7.8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a7.8 7.8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7.6 7.6 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a7.8 7.8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a7.8 7.8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7.6 7.6 0 0 1 0 2Z"/>',
    dashboard: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="5" rx="1"/><rect x="13" y="10" width="8" height="11" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/>',
    cart: '<path d="M3 3h2l2.4 12.2a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 8H6"/><circle cx="10" cy="21" r="1"/><circle cx="18" cy="21" r="1"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
    moon: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>',
    arrow: '<path d="M5 12h14m-7-7 7 7-7 7"/>',
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.categories}</svg>`;
}

function renderSidebar() {
  const customerOrGuest = !appState.user || appState.user.role === 'customer';
  const active = (route) => appState.route === route;
  const actionLink = (action, label, icon, isActive = false) => `
    <button type="button" class="app-nav-link ${isActive ? 'is-active' : ''}" data-sidebar-action="${action}" ${isActive ? 'aria-current="page"' : ''}>
      ${renderIcon(icon)}<span>${escapeHtml(label)}</span>
    </button>`;
  const routeLink = (route, label, icon, isActive = false) => `
    <button type="button" class="app-nav-link ${isActive ? 'is-active' : ''}" data-nav="${route}" ${isActive ? 'aria-current="page"' : ''}>
      ${renderIcon(icon)}<span>${escapeHtml(label)}</span>
    </button>`;

  return `
    <aside class="app-sidebar ${appState.mobileMenuOpen ? 'is-open' : ''}" id="app-sidebar" aria-label="Main sidebar">
      <a href="#home" class="app-brand" data-nav="home" aria-label="SERVORA home">
        <span class="app-brand-mark"><svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M25.8 5.6C14.3 5.3 7.2 9.7 7.2 18.1c0 4.5 3.1 7.8 7.5 7.8 8.8 0 11.8-9.9 11.1-20.3Z" fill="currentColor"/><path d="M5.2 27.1c3.4-7.6 8.5-12.4 15.4-15.5" stroke="#F7F6F0" stroke-width="1.7" stroke-linecap="round"/></svg></span>
        <span><strong>SERVORA</strong><small>Services, closer to you.</small></span>
      </a>

      <p class="sidebar-section-label">DISCOVER</p>
      <nav class="app-sidebar-nav" aria-label="Marketplace">
        ${routeLink('home', 'Home', 'home', active('home'))}
        ${routeLink('services', 'Explore Services', 'search', active('services') || active('service-detail'))}
        ${actionLink('categories', 'Categories', 'categories')}
        ${routeLink('providers', 'Providers', 'providers', active('providers') || active('provider-detail'))}
        ${actionLink('how-it-works', 'How It Works', 'dashboard')}
      </nav>

      <p class="sidebar-section-label">YOUR ACCOUNT</p>
      <nav class="app-sidebar-nav" aria-label="Your account">
        ${actionLink('bookings', 'My Bookings', 'bookings', active('dashboard') && appState.dashboardTab === 'bookings')}
        ${customerOrGuest ? actionLink('favourites', 'Favorites', 'heart', active('dashboard') && appState.dashboardTab === 'favourites') : ''}
        ${actionLink('profile', 'Profile / Settings', 'settings', active('dashboard') && appState.dashboardTab === 'profile')}
        ${appState.user ? routeLink('dashboard', 'Workspace', 'dashboard', active('dashboard') && !['bookings', 'favourites', 'profile'].includes(appState.dashboardTab)) : ''}
        ${appState.cart.length ? routeLink('cart', `Your Cart (${appState.cart.length})`, 'cart', active('cart')) : ''}
      </nav>

      <div class="sidebar-promo">
        <img src="/src/assets/images/hero_home_service_1796378301322.jpg" alt="" />
        <div class="sidebar-promo-content">
          <span>THE SERVORA DIFFERENCE</span>
          <h2>Better Services, Easier Living</h2>
          <p>Find trusted local experts for the things that matter at home.</p>
          <button type="button" data-nav-btn="services">Explore services ${renderIcon('arrow', 16)}</button>
        </div>
      </div>
      ${appState.user ? `<button type="button" class="sidebar-signout" id="sidebar-logout-btn">${renderIcon('close', 17)} Sign out</button>` : ''}
    </aside>
    <button class="sidebar-backdrop ${appState.mobileMenuOpen ? 'is-visible' : ''}" id="sidebar-backdrop" aria-label="Close navigation" tabindex="-1"></button>
  `;
}

function renderHeader() {
  const today = new Date();
  const weekday = today.toLocaleDateString(undefined, {weekday: 'long'});
  const date = today.toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
  const isDark = document.documentElement.dataset.theme === 'dark';
  const initials = (appState.user?.full_name || 'SERVORA')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase();

  const accountControl = appState.user
    ? `
      <div class="profile-menu-wrap">
        <button type="button" class="profile-menu-toggle" id="profile-menu-toggle" aria-expanded="false" aria-haspopup="true">
          <span class="profile-avatar">${escapeHtml(initials)}</span>
          <span class="profile-menu-label"><strong>${escapeHtml(appState.user.full_name.split(' ')[0])}</strong><small>${escapeHtml(appState.user.role)}</small></span>
          ${renderIcon('arrow', 15)}
        </button>
        <div class="profile-dropdown" id="profile-dropdown" hidden>
          <button type="button" data-sidebar-action="profile">${renderIcon('settings', 17)} Profile &amp; Settings</button>
          <button type="button" id="header-logout-btn">${renderIcon('close', 17)} Sign Out</button>
        </div>
      </div>`
    : `<button type="button" class="btn btn-primary btn-sm" id="header-signin-btn">Sign In</button>`;

  return `
    <header class="dashboard-topbar">
      <div class="topbar-leading">
        <button type="button" class="mobile-menu-btn" id="mobile-menu-toggle" aria-label="Open navigation" aria-expanded="${appState.mobileMenuOpen ? 'true' : 'false'}">
          ${renderIcon(appState.mobileMenuOpen ? 'close' : 'menu', 21)}
        </button>
        <div class="topbar-date"><span>${escapeHtml(weekday)}</span><strong>${escapeHtml(date)}</strong></div>
      </div>
      <form class="topbar-search" id="global-search-form" role="search">
        ${renderIcon('search', 20)}
        <label class="sr-only" for="global-search-input">Search services and professionals</label>
        <input id="global-search-input" type="search" placeholder="Search for services, professionals and more..." value="${escapeHtml(appState.filters.query)}" />
        <kbd>${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>
      </form>
      <div class="topbar-actions">
        <button type="button" class="topbar-icon-btn" id="notifications-button" aria-label="Notifications${appState.unreadNotifications ? `, ${appState.unreadNotifications} unread` : ''}">
          ${renderIcon('bell', 19)}${appState.unreadNotifications ? `<span class="notification-dot">${escapeHtml(appState.unreadNotifications > 9 ? '9+' : appState.unreadNotifications)}</span>` : ''}
        </button>
        <button type="button" class="topbar-icon-btn theme-toggle" id="theme-toggle" aria-label="${isDark ? 'Switch to light theme' : 'Switch to dark theme'}" title="${isDark ? 'Light theme' : 'Dark theme'}">${renderIcon(isDark ? 'sun' : 'moon', 19)}</button>
        <div class="topbar-account">${accountControl}</div>
      </div>
    </header>
  `;
}

function homeCategoryFilters(categories) {
  const filters = [
    {label: 'All', pattern: null},
    {label: 'Home Services', pattern: /home|clean|plumb/i},
    {label: 'Beauty & Wellness', pattern: /beauty|wellness/i},
    {label: 'Education', pattern: /education|tutor|consult/i},
    {label: 'Healthcare', pattern: /health|medical|care service/i},
    {label: 'Repair & Maintenance', pattern: /repair|plumb|electric|appliance|computer|paint/i},
    {label: 'Events', pattern: /event|party|catering/i},
  ];

  return filters
    .map((filter) => ({
      ...filter,
      category: filter.pattern ? categories.find((category) => filter.pattern.test(`${category.name} ${category.slug}`)) : null,
    }))
    .map((filter) => {
      if (filter.pattern && !filter.category) {
        return `<span class="category-chip is-unavailable" aria-disabled="true" title="No matching service category is available yet">${escapeHtml(filter.label)}</span>`;
      }
      const slug = filter.category?.slug || 'all';
      return `<button type="button" class="category-chip ${appState.filters.category === slug ? 'is-active' : ''}" data-category-slug="${escapeHtml(slug)}" aria-pressed="${appState.filters.category === slug}">${escapeHtml(filter.label)}</button>`;
    })
    .join('');
}

function renderHomeServiceCard(service, fallback = false) {
  const serviceId = service.id || service._id || '';
  const serviceCategories = appState.categories.length ? appState.categories : SERVICE_CATEGORIES;
  const image = getServiceImage(service, serviceCategories);
  const fallbackImage = getServiceFallbackImage(service, serviceCategories);
  const category = service.category_name || service.category || 'Local service';
  const location = service.service_area || service.city || 'Available near you';
  const description = service.short_description || service.description || service.summary || '';
  const rating = Number(service.rating_avg || 0);
  const reviewCount = Number(service.review_count || 0);
  const isFavourite = serviceId && appState.favouriteIds.includes(serviceId);
  const price = service.price_review_required
    ? 'Currency review required'
    : service.pricing_type === 'quote'
    ? `Packages from ${formatInr(service.price)} · quote required`
    : fallback
      ? formatInr(service.price)
      : `From ${formatInr(service.price)}`;

  return `
    <article class="market-service-card ${fallback ? 'is-showcase' : ''}">
      <div class="market-service-image">
        ${renderImageWithFallback(image, service.image_alt || service.alt || service.title, category, fallbackImage)}
        <span class="market-service-category">${escapeHtml(category)}</span>
        ${
          serviceId
            ? `<button type="button" class="service-favorite ${isFavourite ? 'is-saved' : ''}" data-home-favorite="${escapeHtml(serviceId)}" aria-label="${isFavourite ? 'Remove from' : 'Add to'} favorites" aria-pressed="${Boolean(isFavourite)}">${renderIcon('heart', 18)}</button>`
            : ''
        }
      </div>
      <div class="market-service-content">
        <div class="market-service-meta">
          <span>${renderIcon('search', 14)} ${escapeHtml(location)}</span>
          ${
            reviewCount > 0
              ? `<span class="market-rating"><span aria-hidden="true">★</span> ${escapeHtml(rating.toFixed(1))} <small>(${escapeHtml(reviewCount)})</small></span>`
              : `<span class="market-rating is-new">New listing</span>`
          }
        </div>
        <h3>${escapeHtml(service.title)}</h3>
        <p>${escapeHtml(description)}</p>
        <div class="market-service-footer">
          <strong>${escapeHtml(price)}</strong>
          ${
            serviceId
              ? `<button type="button" class="text-action" data-view-service="${escapeHtml(serviceId)}">View details ${renderIcon('arrow', 15)}</button>`
              : `<button type="button" class="text-action" data-browse-category="${escapeHtml(category)}">Explore ${renderIcon('arrow', 15)}</button>`
          }
        </div>
      </div>
    </article>
  `;
}

function renderHomeProviderCard(provider) {
  const providerId = provider.id || provider._id || '';
  const rating = Number(provider.rating_avg || 0);
  const image = provider.profile_image || '/src/assets/images/service_electrical_repair_1796378301249.jpg';
  return `
    <article class="professional-card">
      <div class="professional-avatar">${renderImageWithFallback(image, provider.business_name, provider.business_name)}</div>
      <div class="professional-info">
        <h3>${escapeHtml(provider.business_name || 'Local professional')}</h3>
        <p>${escapeHtml(provider.primary_category || 'Independent professional')}</p>
        <span class="professional-rating"><span aria-hidden="true">★</span> ${rating > 0 ? escapeHtml(rating.toFixed(1)) : 'New'} <small>&middot; ${escapeHtml(provider.service_area || 'Local service area')}</small></span>
      </div>
      ${providerId ? `<button type="button" class="icon-action" data-view-merchant="${escapeHtml(providerId)}" aria-label="View ${escapeHtml(provider.business_name || 'professional')} profile">${renderIcon('arrow', 17)}</button>` : ''}
    </article>
  `;
}

function renderHomeView() {
  const categoryList = appState.categories.length ? appState.categories : SERVICE_CATEGORIES;
  const categoriesHtml = categoryList
    .map(
      (category) => `
        <button type="button" class="browse-category-card" data-category-slug="${escapeHtml(category.slug)}">
          <span class="browse-category-icon">${getCategoryIconSvg(category.icon)}</span>
          <span><strong>${escapeHtml(category.name)}</strong><small>${escapeHtml(category.description)}</small></span>
          ${renderIcon('arrow', 16)}
        </button>
      `,
    )
    .join('');

  const services = appState.homeServices || appState.services || [];
  const popular = [...services]
    .sort((a, b) => Number(b.review_count || 0) - Number(a.review_count || 0) || Number(b.rating_avg || 0) - Number(a.rating_avg || 0))
    .slice(0, 2);
  const featuredServices = popular.length
    ? popular.map((service) => renderHomeServiceCard(service)).join('')
    : FEATURED_SHOWCASES.map((service) => renderHomeServiceCard(service, true)).join('');
  const popularIds = new Set(popular.map((service) => service.id || service._id));
  const recommended = [...services]
    .filter((service) => !popularIds.has(service.id || service._id))
    .sort((a, b) => Number(b.rating_avg || 0) - Number(a.rating_avg || 0))
    .slice(0, 3);
  const providerMap = new Map();
  appState.merchants.forEach((provider) => providerMap.set(provider.id || provider._id, provider));
  services.forEach((service) => {
    if (service.merchant && (service.merchant.id || service.merchant._id)) {
      const provider = service.merchant;
      providerMap.set(provider.id || provider._id, {
        ...provider,
        primary_category: provider.primary_category || service.category_name,
        service_area: provider.service_area || service.service_area,
        rating_avg: provider.rating_avg || service.rating_avg,
      });
    }
  });
  const topProviders = [...providerMap.values()]
    .sort((a, b) => Number(b.rating_avg || 0) - Number(a.rating_avg || 0))
    .slice(0, 3);
  const recommendationsHtml = recommended.length
    ? recommended.map((service) => renderHomeServiceCard(service)).join('')
    : `<div class="dashboard-empty-card"><p>${services.length ? 'Explore more services to discover something that fits your needs.' : 'Live service recommendations will appear here as listings become available.'}</p><button type="button" class="text-action" data-nav-btn="services">Browse all services ${renderIcon('arrow', 15)}</button></div>`;
  const providersHtml = topProviders.length
    ? topProviders.map(renderHomeProviderCard).join('')
    : `<div class="dashboard-empty-card"><p>Browse verified independent providers and their active service listings.</p><button type="button" class="text-action" data-nav-btn="providers">Meet local providers ${renderIcon('arrow', 15)}</button></div>`;
  const stepsHtml = HOW_IT_WORKS_STEPS.map(
    (step) => `<article class="step-card"><span class="step-index">${escapeHtml(step.number)}.</span><h3 class="step-title">${escapeHtml(step.title)}</h3><p class="step-copy">${escapeHtml(step.description)}</p></article>`,
  ).join('');

  return `
    <div class="home-dashboard">
      <div class="home-welcome">
        <div><p class="eyebrow">YOUR LOCAL MARKETPLACE</p><h1>Explore</h1><p>Find thoughtful, reliable help for the things that make a house feel like home.</p></div>
        <button type="button" class="welcome-location" data-sidebar-action="categories">${renderIcon('providers', 18)} <span>${escapeHtml(appState.filters.city || appState.user?.city || 'Explore your area')}</span></button>
      </div>
      <div id="home-feedback" aria-live="polite"></div>

      <div class="category-filter-row" role="group" aria-label="Filter by service category">
        ${homeCategoryFilters(categoryList)}
      </div>

      <section class="dashboard-feature-banner">
        <div class="feature-banner-copy">
          <span class="eyebrow">LOCAL EXPERTS. EVERYDAY EASE.</span>
          <h2>Find the Right Expert for Every Need</h2>
          <p>Trusted professionals, quality services, all in one place.</p>
          <button type="button" class="btn btn-primary" data-nav-btn="services">Explore Services ${renderIcon('arrow', 17)}</button>
        </div>
        <div class="feature-banner-image">
          <img src="/src/assets/images/hero_home_service_1796378301322.jpg" alt="A home service professional helping a customer" />
          <span class="banner-image-caption">Good help, close to home</span>
        </div>
      </section>

      <section class="dashboard-section">
        <div class="dashboard-section-heading"><div><p class="eyebrow">A GOOD PLACE TO START</p><h2>Popular Services</h2><p>Trusted local services people are exploring right now.</p></div><button type="button" class="text-action" data-nav-btn="services">View all services ${renderIcon('arrow', 15)}</button></div>
        <div class="popular-content-grid">
          <div class="market-service-grid">${featuredServices}</div>
          <aside class="home-promo-card">
            <img src="/src/assets/images/service_home_cleaning_1796378301143.jpg" alt="" />
            <div class="home-promo-content"><span>MAKE ROOM FOR WHAT MATTERS</span><h3>Better Services, Easier Living</h3><p>Let trusted local professionals take care of your everyday to-do list.</p><button type="button" data-nav-btn="services">Find your service ${renderIcon('arrow', 15)}</button></div>
          </aside>
        </div>
      </section>

      <section class="dashboard-section">
        <div class="dashboard-section-heading"><div><p class="eyebrow">GOOD PEOPLE, GREAT WORK</p><h2>Top-Rated Professionals</h2><p>Meet independent providers with active services on SERVORA.</p></div><button type="button" class="text-action" data-nav-btn="providers">Browse providers ${renderIcon('arrow', 15)}</button></div>
        <div class="professional-grid">${providersHtml}</div>
      </section>

      <section class="dashboard-section browse-categories-section" id="browse-categories">
        <div class="dashboard-section-heading"><div><p class="eyebrow">FIND YOUR FIT</p><h2>Browse by Category</h2><p>Explore the services available from local specialists.</p></div><button type="button" class="text-action" data-nav-btn="services">All categories ${renderIcon('arrow', 15)}</button></div>
        <div class="browse-category-grid">${categoriesHtml}</div>
      </section>

      <section class="dashboard-section">
        <div class="dashboard-section-heading"><div><p class="eyebrow">HANDPICKED FOR YOU</p><h2>Recommended Services</h2><p>More ways to get the right help for your home and day-to-day.</p></div></div>
        <div class="market-service-grid">${recommendationsHtml}</div>
      </section>

      <section class="dashboard-promo-strip">
        <div><p class="eyebrow">A LITTLE HELP GOES A LONG WAY</p><h2>Make more time for the things you love.</h2><p>Discover local service professionals, compare what they offer, and choose the help that works for you.</p></div>
        <button type="button" class="btn btn-light" data-nav-btn="services">Explore local services ${renderIcon('arrow', 17)}</button>
      </section>

      <section class="dashboard-section how-it-works-section" id="how-it-works-section">
        <div class="dashboard-section-heading"><div><p class="eyebrow">SIMPLE FROM START TO FINISH</p><h2>How SERVORA Works</h2><p>From finding a specialist to feeling good about the result.</p></div></div>
        <div class="steps-grid">${stepsHtml}</div>
      </section>
    </div>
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
            ${role === 'merchant' ? escapeHtml(formatInr(mStats.revenue || 0)) : escapeHtml(appState.dbHealth?.database?.mode || 'connected')}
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

  document.querySelectorAll('[data-sidebar-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.getAttribute('data-sidebar-action');
      appState.mobileMenuOpen = false;
      if (action === 'categories' || action === 'how-it-works') {
        if (appState.route !== 'home') navigateTo('home');
        requestAnimationFrame(() => {
          const targetId = action === 'categories' ? 'browse-categories' : 'how-it-works-section';
          document.getElementById(targetId)?.scrollIntoView({behavior: 'smooth'});
        });
        return;
      }
      if (action === 'bookings') {
        if (!appState.user) {
          navigateTo('auth', {authMode: 'login', authRole: 'customer'});
          return;
        }
        navigateTo('dashboard', {dashboardTab: appState.user.role === 'admin' ? 'overview' : 'bookings'});
        return;
      }
      if (action === 'favourites') {
        if (appState.user?.role === 'customer') {
          navigateTo('dashboard', {dashboardTab: 'favourites'});
        } else {
          navigateTo('auth', {authMode: 'login', authRole: 'customer'});
        }
        return;
      }
      if (action === 'profile') {
        if (appState.user) navigateTo('dashboard', {dashboardTab: 'profile'});
        else navigateTo('auth', {authMode: 'login', authRole: 'customer'});
      }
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

  document.getElementById('global-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = document.getElementById('global-search-input')?.value || '';
    navigateTo('services', {query, city: appState.filters.city, category: 'all'});
  });

  document.getElementById('notifications-button')?.addEventListener('click', () => {
    if (!appState.user) {
      navigateTo('auth', {authMode: 'login', authRole: 'customer'});
      return;
    }
    navigateTo('dashboard', {dashboardTab: appState.user.role === 'admin' ? 'overview' : 'notifications'});
  });

  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('servora-theme', theme);
    renderApp();
  });

  document.getElementById('profile-menu-toggle')?.addEventListener('click', (e) => {
    const button = e.currentTarget;
    const menu = document.getElementById('profile-dropdown');
    const isOpen = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', String(!isOpen));
    menu.hidden = isOpen;
  });

  document.getElementById('mobile-menu-toggle')?.addEventListener('click', () => {
    appState.mobileMenuOpen = !appState.mobileMenuOpen;
    renderApp();
  });
  document.getElementById('sidebar-backdrop')?.addEventListener('click', () => {
    appState.mobileMenuOpen = false;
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

  document.querySelectorAll('[data-home-favorite]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const serviceId = btn.getAttribute('data-home-favorite');
      if (!serviceId) return;
      if (!appState.user) {
        navigateTo('auth', {authMode: 'login', authRole: 'customer'});
        return;
      }
      if (appState.user.role !== 'customer') {
        const feedback = document.getElementById('home-feedback');
        if (feedback) feedback.innerHTML = '<div class="alert alert-info">Only Customer accounts can save services.</div>';
        return;
      }
      btn.disabled = true;
      try {
        const isSaved = appState.favouriteIds.includes(serviceId);
        const result = isSaved ? await api.removeFavourite(serviceId) : await api.addFavourite(serviceId);
        appState.favouriteIds = result.service_ids || [];
        await fetchFavourites();
      } catch (err) {
        const feedback = document.getElementById('home-feedback');
        if (feedback) feedback.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message || 'Unable to update favorites.')}</div>`;
        btn.disabled = false;
      }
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
  document.getElementById('load-more-services')?.addEventListener('click', () => {
    appState.servicesPage += 1;
    renderApp();
  });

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

  document.getElementById('event-quote-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const service = appState.selectedService;
    if (!service) return;
    const formData = new FormData(e.target);
    const inquiry = {
      event_date: String(formData.get('event_date') || ''),
      event_location: String(formData.get('event_location') || '').trim(),
      guest_count: Number(formData.get('guest_count')),
      requirements: String(formData.get('requirements') || '').trim(),
    };
    appState.eventInquiry = {...inquiry, submitting: false, message: '', error: ''};
    if (!appState.user) {
      appState.eventInquiry.error = 'Sign in with a Customer account to submit an enquiry.';
      renderApp();
      navigateTo('auth', {authMode: 'login', authRole: 'customer'});
      return;
    }
    if (appState.user.role !== 'customer') {
      appState.eventInquiry.error = 'Only Customer accounts can submit event enquiries.';
      renderApp();
      return;
    }

    appState.eventInquiry.submitting = true;
    renderApp();
    try {
      const response = await api.createEventEnquiry({service_id: service.id, ...inquiry});
      appState.eventInquiry.message = response.message || 'Your enquiry was sent to the service provider.';
    } catch (err) {
      appState.eventInquiry.error = err.message || 'Unable to send your enquiry.';
    } finally {
      appState.eventInquiry.submitting = false;
      renderApp();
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
      category_slug: svc.category_slug,
      category_name: svc.category_name,
      merchant_id: svc.merchant_id,
      merchant_name: svc.merchant?.business_name || 'Verified Merchant',
      image: getServiceImage(svc, appState.categories.length ? appState.categories : SERVICE_CATEGORIES),
      animation_url: svc.animation_url || '',
      image_url: svc.image_url || svc.images?.[0] || '',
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
      const next = [uploaded.url, ...current.filter((url) => url !== uploaded.url)].slice(0, 5);
      const categories = appState.categories.length ? appState.categories : SERVICE_CATEGORIES;
      const fallbackImage = getServiceFallbackImage(
        {category_slug: document.getElementById('svc-category')?.value},
        categories,
      );
      hiddenInput.value = JSON.stringify(next);
      preview.innerHTML = `<div class="upload-thumb">${renderImageWithFallback(uploaded.url, 'Uploaded service photo preview', 'Service photo', fallbackImage)}</div>`;
      if (feedback) feedback.innerHTML = `<div class="alert alert-success">Photo uploaded and attached to this service.</div>`;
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
      pricing_type: form.querySelector('#svc-pricing-type')?.value || 'fixed',
      duration_minutes: Number(form.querySelector('#svc-duration')?.value || 60),
      service_area: form.querySelector('#svc-area')?.value || '',
      short_description: form.querySelector('#svc-short-desc')?.value || '',
      description: form.querySelector('#svc-description')?.value || '',
      availability_days: days,
      time_slots,
      images,
      animation_url: document.getElementById('svc-animation-url')?.value || '',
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
      appState.homeServices = svcsRes.services || [];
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

  document.getElementById('svc-category')?.addEventListener('change', (e) => {
    const pricingSelect = document.getElementById('svc-pricing-type');
    const quoteOption = pricingSelect?.querySelector('option[value="quote"]');
    const isEventsCategory = e.target.value === 'events-and-celebrations';
    if (quoteOption) quoteOption.disabled = !isEventsCategory;
    if (pricingSelect && !isEventsCategory && pricingSelect.value === 'quote') {
      pricingSelect.value = 'fixed';
    }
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
        if (svcRes?.services) {
          appState.services = svcRes.services;
          appState.homeServices = svcRes.services;
        }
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
        if (svcRes?.services) {
          appState.services = svcRes.services;
          appState.homeServices = svcRes.services;
        }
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
        if (svcRes?.services) {
          appState.services = svcRes.services;
          appState.homeServices = svcRes.services;
        }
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
    <div class="servora-shell">
      ${renderSidebar()}
      <div class="servora-main">
        ${renderHeader()}
        <main id="main-content">${bodyHtml}</main>
        ${renderFooter()}
      </div>
    </div>
  `;

  attachEventListeners();
}

async function bootstrap() {
  document.documentElement.dataset.theme = localStorage.getItem('servora-theme') === 'dark' ? 'dark' : 'light';
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      document.getElementById('global-search-input')?.focus();
    }
  });
  renderApp();
  try {
    const [health, authStatus, catRes, svcRes, merchantRes] = await Promise.all([
      api.getHealth().catch(() => null),
      api.getAuthStatus().catch(() => null),
      api.getCategories().catch(() => null),
      api.getServices().catch(() => null),
      api.getMerchants().catch(() => null),
    ]);
    if (health) appState.dbHealth = health;
    if (authStatus) appState.adminStatus = authStatus;
    if (catRes?.categories) appState.categories = catRes.categories;
    if (svcRes?.services) {
      appState.services = svcRes.services;
      appState.homeServices = svcRes.services;
    }
    if (merchantRes?.merchants) appState.merchants = merchantRes.merchants;
    renderApp();
  } catch {
    // Non-blocking initial load
  }
}

bootstrap();
