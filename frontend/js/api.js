import {appState} from './state.js';

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (appState.token) {
    headers.Authorization = `Bearer ${appState.token}`;
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message = (data && data.error) || `Request failed with status ${response.status}.`;
    const err = new Error(message);
    err.status = response.status;
    err.payload = data;
    throw err;
  }

  return data;
}

function buildQueryString(params) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== '' && String(val) !== 'all') {
      sp.set(key, String(val).trim());
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  getHealth: () => request('/api/health', {method: 'GET'}),
  getAuthStatus: () => request('/api/auth/status', {method: 'GET'}),
  register: (payload) => request('/api/auth/register', {method: 'POST', body: JSON.stringify(payload)}),
  login: (payload) => request('/api/auth/login', {method: 'POST', body: JSON.stringify(payload)}),
  adminClaim: (payload) => request('/api/auth/admin-claim', {method: 'POST', body: JSON.stringify(payload)}),
  adminLogin: (payload) => request('/api/auth/admin-login', {method: 'POST', body: JSON.stringify(payload)}),
  getMe: () => request('/api/auth/me', {method: 'GET'}),
  logout: () => request('/api/auth/logout', {method: 'POST'}),
  updateProfile: (payload) => request('/api/users/profile', {method: 'PUT', body: JSON.stringify(payload)}),
  getAdminOverview: () => request('/api/admin/overview', {method: 'GET'}),

  // Phase 2 Marketplace Endpoints
  getCategories: () => request('/api/categories', {method: 'GET'}),
  getMerchants: (filters = {}) => request(`/api/merchants${buildQueryString(filters)}`, {method: 'GET'}),
  getMerchantDetail: (merchantId) => request(`/api/merchants/${encodeURIComponent(merchantId)}`, {method: 'GET'}),
  updateMerchantProfileImage: (profile_image) =>
    request('/api/merchants/profile-image', {method: 'PUT', body: JSON.stringify({profile_image})}),

  getServices: (filters = {}) => request(`/api/services${buildQueryString(filters)}`, {method: 'GET'}),
  getServiceDetail: (serviceId) => request(`/api/services/${encodeURIComponent(serviceId)}`, {method: 'GET'}),
  getMyServices: () => request('/api/services/mine', {method: 'GET'}),
  createService: (payload) => request('/api/services', {method: 'POST', body: JSON.stringify(payload)}),
  createEventEnquiry: (payload) =>
    request('/api/event-enquiries', {method: 'POST', body: JSON.stringify(payload)}),
  updateService: (serviceId, payload) =>
    request(`/api/services/${encodeURIComponent(serviceId)}`, {method: 'PUT', body: JSON.stringify(payload)}),
  deleteService: (serviceId) =>
    request(`/api/services/${encodeURIComponent(serviceId)}`, {method: 'DELETE'}),
  uploadImage: (image_data) => request('/api/uploads/image', {method: 'POST', body: JSON.stringify({image_data})}),

  // Phase 3 Booking, Appointments, Payment & Location Assistance Endpoints
  getAvailableSlots: (service_id, date) =>
    request(`/api/appointments/slots${buildQueryString({service_id, date})}`, {method: 'GET'}),
  createPaymentOrder: (items) =>
    request('/api/payments/create-order', {method: 'POST', body: JSON.stringify({items})}),
  checkoutBookings: (payload) =>
    request('/api/bookings/checkout', {method: 'POST', body: JSON.stringify(payload)}),
  getMyBookings: () => request('/api/bookings/mine', {method: 'GET'}),
  getMerchantBookings: () => request('/api/bookings/merchant', {method: 'GET'}),
  updateBookingStatus: (bookingId, status) =>
    request(`/api/bookings/${encodeURIComponent(bookingId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({status}),
    }),
  updateLocationAssistance: (bookingId, payload) =>
    request(`/api/bookings/${encodeURIComponent(bookingId)}/location-assistance`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  requestBookingCall: (bookingId) =>
    request(`/api/bookings/${encodeURIComponent(bookingId)}/request-call`, {method: 'POST'}),

  // Phase 4 Favourites, Reviews, Notifications, Reports, Service Finder & Admin Moderation
  getFavourites: () => request('/api/favourites', {method: 'GET'}),
  addFavourite: (service_id) =>
    request('/api/favourites', {method: 'POST', body: JSON.stringify({service_id})}),
  removeFavourite: (serviceId) =>
    request(`/api/favourites/${encodeURIComponent(serviceId)}`, {method: 'DELETE'}),

  getServiceReviews: (service_id) =>
    request(`/api/reviews${buildQueryString({service_id})}`, {method: 'GET'}),
  getMerchantReviews: () => request('/api/reviews/merchant', {method: 'GET'}),
  createReview: (payload) =>
    request('/api/reviews', {method: 'POST', body: JSON.stringify(payload)}),

  getNotifications: () => request('/api/notifications', {method: 'GET'}),
  markNotificationRead: (id) =>
    request(`/api/notifications/${encodeURIComponent(id)}/read`, {method: 'PATCH'}),
  markAllNotificationsRead: () =>
    request('/api/notifications/read-all', {method: 'POST'}),

  submitReport: (payload) =>
    request('/api/reports', {method: 'POST', body: JSON.stringify(payload)}),

  recommendServices: (prompt) =>
    request('/api/assistant/recommend', {method: 'POST', body: JSON.stringify({prompt})}),

  toggleAdminUserStatus: (userId, is_active) =>
    request(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({is_active}),
    }),
  reviewAdminHealthcareCredentials: (merchantId, payload) =>
    request(`/api/admin/merchants/${encodeURIComponent(merchantId)}/healthcare-credentials`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  createAdminCategory: (payload) =>
    request('/api/admin/categories', {method: 'POST', body: JSON.stringify(payload)}),
  updateAdminCategory: (catId, payload) =>
    request(`/api/admin/categories/${encodeURIComponent(catId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  toggleAdminServiceStatus: (serviceId, is_active) =>
    request(`/api/admin/services/${encodeURIComponent(serviceId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({is_active}),
    }),
  resolveAdminReport: (reportId, payload) =>
    request(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
