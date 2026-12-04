// In-memory application state (Bearer token is kept strictly in memory)
export const appState = {
  route: 'home', // 'home' | 'services' | 'service-detail' | 'providers' | 'provider-detail' | 'cart' | 'auth' | 'dashboard'
  token: null,
  user: null,
  authMode: 'login',
  authRole: 'customer',
  adminStatus: {
    admin_env_configured: false,
    admin_claimed: false,
  },
  dbHealth: null,
  dashboardTab: 'overview',
  mobileMenuOpen: false,

  // Phase 2 Marketplace Data
  categories: [],
  services: [],
  servicesPage: 1,
  homeServices: null,
  servicesLoading: false,
  servicesError: '',
  selectedServiceId: null,
  selectedService: null,
  serviceDetailLoading: false,

  merchants: [],
  merchantsLoading: false,
  selectedMerchantId: null,
  selectedMerchantData: null,

  myServices: [],
  myServicesLoading: false,
  editingServiceId: null,

  filters: {
    query: '',
    category: 'all',
    city: '',
    minPrice: '',
    maxPrice: '',
    minRating: '',
    availability: 'all',
    sort: 'recommended',
  },

  // Phase 3 Cart, Scheduling, Checkout & Bookings
  cart: [],
  selectedSlotState: {
    serviceId: null,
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
  },
  checkoutLocation: {
    address: '',
    landmark: '',
    directions: '',
    coordinates: null,
    request_call: false,
    geoMessage: '',
    geoStatus: 'idle', // 'idle' | 'loading' | 'success' | 'error'
  },
  checkoutOrder: null,
  checkoutSubmitting: false,
  checkoutError: '',
  confirmedBookings: [],

  myBookings: [],
  myBookingsLoading: false,
  myBookingsError: '',

  merchantBookings: [],
  merchantBookingStats: null,
  merchantBookingsLoading: false,
  merchantBookingsError: '',

  // Phase 4 Reviews, Favourites, Notifications, Reports, Admin & Service Finder Assistant
  selectedServiceReviews: [],
  eventInquiry: {
    event_date: '',
    event_location: '',
    guest_count: '',
    requirements: '',
    submitting: false,
    message: '',
    error: '',
  },
  reportOpen: false,

  favourites: [],
  favouriteIds: [],
  favouritesLoading: false,

  notifications: [],
  unreadNotifications: 0,
  notificationsLoading: false,

  merchantReviews: [],
  merchantRatingAvg: 0,
  merchantReviewCount: 0,
  merchantReviewsLoading: false,

  adminData: null,
  adminLoading: false,
  adminError: '',

  assistantOpen: false,
  assistantPrompt: '',
  assistantLoading: false,
  assistantResult: null,
  assistantError: '',
};

export function setAuthSession(token, user) {
  appState.token = token;
  appState.user = user;
  if (user?.city && !appState.checkoutLocation.address) {
    appState.checkoutLocation.address = '';
  }
}

export function clearCart() {
  appState.cart = [];
  appState.checkoutOrder = null;
  appState.checkoutError = '';
}

export function clearAuthSession() {
  appState.token = null;
  appState.user = null;
  appState.myServices = [];
  appState.editingServiceId = null;
  appState.cart = [];
  appState.checkoutOrder = null;
  appState.confirmedBookings = [];
  appState.myBookings = [];
  appState.merchantBookings = [];
  appState.merchantBookingStats = null;
  appState.favourites = [];
  appState.favouriteIds = [];
  appState.notifications = [];
  appState.unreadNotifications = 0;
  appState.merchantReviews = [];
  appState.merchantRatingAvg = 0;
  appState.merchantReviewCount = 0;
  appState.adminData = null;
  appState.adminError = '';
  appState.reportOpen = false;
}
