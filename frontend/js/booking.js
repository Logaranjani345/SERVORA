import {appState} from './state.js';
import {
  escapeHtml,
  formatHistoricalAmount,
  formatInr,
  getServiceFallbackImage,
  getServiceImage,
  renderImageWithFallback,
} from './ui.js';

function formatBookingStatus(status) {
  const map = {
    pending: 'Pending Confirmation',
    confirmed: 'Confirmed',
    in_progress: 'In Progress',
    completed: 'Completed',
    rejected: 'Declined',
    cancelled: 'Cancelled',
  };
  return map[status] || status;
}

export function renderCartCheckoutView() {
  const {cart, confirmedBookings, checkoutLocation, checkoutError, checkoutSubmitting, user} = appState;

  if (cart.length === 0 && confirmedBookings.length > 0) {
    const receiptsHtml = confirmedBookings
      .map(
        (b) => `
      <div class="receipt-row">
        <div>
          <div class="meta-line" style="margin-bottom: 4px;">
            <span class="mono" style="font-weight: 700; color: var(--color-primary);">${escapeHtml(b.booking_reference)}</span>
            <span aria-hidden="true">&middot;</span>
            <span class="status-label status-${escapeHtml(b.booking_status)}">${escapeHtml(formatBookingStatus(b.booking_status))}</span>
          </div>
          <h3 class="service-title">${escapeHtml(b.service_title)}</h3>
          <p class="meta-line" style="margin: 4px 0 0;">
            <span>Provider: ${escapeHtml(b.merchant_name)}</span>
            <span aria-hidden="true">&middot;</span>
            <span class="tabular-nums">${escapeHtml(b.appointment_date)} at ${escapeHtml(b.appointment_time)}</span>
            <span aria-hidden="true">&middot;</span>
            <span class="tabular-nums">Qty ${escapeHtml(b.quantity)}</span>
          </p>
          <p class="meta-line" style="margin: 4px 0 0;">
            <span>Location: ${escapeHtml(b.location?.address || '')}</span>
            <span aria-hidden="true">&middot;</span>
            <span>Call Assistance: ${escapeHtml(b.location_assistance_status)}</span>
          </p>
        </div>
        <div style="text-align: right;">
          <strong class="price-text tabular-nums">${escapeHtml(formatHistoricalAmount(b.total_amount, b.currency_review_required))}</strong>
          <div class="meta-line" style="justify-content: flex-end; margin-top: 4px;">
            <span>${b.payment_status === 'paid' ? 'Razorpay Paid' : 'Test Checkout Verified'}</span>
          </div>
        </div>
      </div>
    `,
      )
      .join('');

    return `
      <section class="section">
        <div class="container" style="max-width: 820px;">
          <div class="confirmation-card">
            <div class="alert alert-success" style="margin-bottom: 20px;">
              Your booking request has been submitted and payment verified.
            </div>
            <h1 class="section-title" style="margin-bottom: 6px;">Booking Confirmed</h1>
            <p class="section-subtitle" style="margin-bottom: 20px;">
              Keep your booking reference handy. Your assigned service provider can view your schedule and address details immediately.
            </p>

            <div class="receipt-list">
              ${receiptsHtml}
            </div>

            <div style="display:flex; flex-wrap:wrap; gap: 12px;">
              <button type="button" class="btn btn-primary" id="conf-view-bookings-btn">Track My Bookings</button>
              <button type="button" class="btn btn-secondary" data-nav-btn="services">Browse More Services</button>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  if (cart.length === 0) {
    return `
      <section class="section">
        <div class="container" style="max-width: 720px;">
          <div class="empty-state">
            <h1>Your service cart is empty</h1>
            <p>Browse local services, pick an available date and time slot, and add them to your cart to book.</p>
            <button type="button" class="btn btn-primary" data-nav-btn="services">Browse Services</button>
          </div>
        </div>
      </section>
    `;
  }

  let subtotal = 0;
  cart.forEach((item) => {
    subtotal += Math.round(Number(item.unit_price) * Number(item.quantity) * 100) / 100;
  });
  subtotal = Math.round(subtotal * 100) / 100;
  const platformFee = Math.round(subtotal * 0.05 * 100) / 100;
  const total = Math.round((subtotal + platformFee) * 100) / 100;

  const itemsHtml = cart
    .map((item) => {
      const lineTotal = Number(item.unit_price) * Number(item.quantity);
      return `
        <div class="cart-item-card">
          <div class="cart-item-left">
            <div class="cart-item-thumb">
              ${renderImageWithFallback(
                getServiceImage(item, appState.categories),
                item.service_title,
                item.category_name || 'Service',
                getServiceFallbackImage(item, appState.categories),
              )}
            </div>
            <div>
              <h2 class="service-title">${escapeHtml(item.service_title)}</h2>
              <p class="meta-line" style="margin: 3px 0 0;">
                <span>${escapeHtml(item.merchant_name)}</span>
                <span aria-hidden="true">&middot;</span>
                <span class="tabular-nums">${escapeHtml(item.appointment_date)} at ${escapeHtml(item.appointment_time)}</span>
              </p>
              ${
                item.instructions
                  ? `<p class="meta-line" style="margin: 3px 0 0;">Note: ${escapeHtml(item.instructions)}</p>`
                  : ''
              }
            </div>
          </div>

          <div class="cart-item-right">
            <div class="qty-stepper">
              <button type="button" data-cart-qty-minus="${escapeHtml(item.cartKey)}" aria-label="Decrease quantity" ${item.quantity <= 1 ? 'disabled' : ''}>-</button>
              <span class="tabular-nums">${escapeHtml(item.quantity)}</span>
              <button type="button" data-cart-qty-plus="${escapeHtml(item.cartKey)}" aria-label="Increase quantity" ${item.quantity >= 5 ? 'disabled' : ''}>+</button>
            </div>
            <strong class="price-text tabular-nums" style="min-width: 72px; text-align: right;">${escapeHtml(formatInr(lineTotal))}</strong>
            <button type="button" class="btn btn-secondary btn-sm" style="color: var(--color-error);" data-cart-remove="${escapeHtml(item.cartKey)}">
              Remove
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  const coordsText = checkoutLocation.coordinates
    ? `Coordinates attached: ${Number(checkoutLocation.coordinates.latitude ?? checkoutLocation.coordinates.lat).toFixed(5)}, ${Number(checkoutLocation.coordinates.longitude ?? checkoutLocation.coordinates.lng).toFixed(5)}`
    : '';

  return `
    <section class="section">
      <div class="container">
        <div class="section-header">
          <div>
            <h1 class="section-title">Cart &amp; Checkout</h1>
            <p class="section-subtitle">
              Review your scheduled services, share arrival instructions, and complete booking checkout.
            </p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-nav-btn="services">Add Another Service</button>
        </div>

        <div class="checkout-grid">
          <div>
            <div class="cart-list">
              ${itemsHtml}
            </div>

            <div class="location-assist-box">
              <div class="location-assist-header">
                <div>
                  <h2 class="panel-title" style="font-size: 1.125rem;">Smart Location Assistance</h2>
                  <p class="meta-line" style="margin: 4px 0 0;">
                    Help your assigned professional find your doorstep accurately.
                  </p>
                </div>
                <button type="button" class="btn btn-subtle btn-sm" id="geo-locate-btn">
                  ${checkoutLocation.geoStatus === 'loading' ? 'Locating...' : 'Share Current Location'}
                </button>
              </div>

              <p style="margin: 0 0 14px; font-size: 0.8125rem; color: var(--color-text-secondary);">
                Privacy notice: SERVORA only requests your coordinates when you click <strong>Share Current Location</strong> and never tracks live location.
              </p>

              ${
                checkoutLocation.geoMessage
                  ? `<div class="alert ${checkoutLocation.geoStatus === 'error' ? 'alert-error' : 'alert-info'}" style="margin-bottom: 14px;">${escapeHtml(checkoutLocation.geoMessage)}</div>`
                  : ''
              }
              ${
                coordsText
                  ? `<p class="mono" style="margin: 0 0 14px; font-size: 0.8125rem; color: var(--color-primary);">${escapeHtml(coordsText)}</p>`
                  : ''
              }

              <div class="form-grid">
                <div class="form-field">
                  <label class="form-label" for="loc-address">Service Street Address &amp; Unit / Floor</label>
                  <input
                    id="loc-address"
                    class="form-control"
                    type="text"
                    required
                    minlength="5"
                    placeholder="e.g. 420 Maple Ave, Apt 4B"
                    value="${escapeHtml(checkoutLocation.address)}"
                  />
                </div>

                <div class="form-row-2">
                  <div class="form-field">
                    <label class="form-label" for="loc-landmark">Nearby Landmark (optional)</label>
                    <input
                      id="loc-landmark"
                      class="form-control"
                      type="text"
                      placeholder="Opposite Oak Park Library"
                      value="${escapeHtml(checkoutLocation.landmark)}"
                    />
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="loc-directions">Directions / Gate Notes (optional)</label>
                    <input
                      id="loc-directions"
                      class="form-control"
                      type="text"
                      placeholder="Call at security gate, buzzer #402"
                      value="${escapeHtml(checkoutLocation.directions)}"
                    />
                  </div>
                </div>

                <label class="checkbox-row">
                  <input type="checkbox" id="loc-request-call" ${checkoutLocation.request_call ? 'checked' : ''} />
                  <span>
                    <strong style="display:block; font-size: 0.9375rem;">Request a Call from Merchant</strong>
                    <span style="display:block; font-size: 0.8125rem; color: var(--color-text-secondary);">
                      Ask the merchant to call your registered phone number before arrival to confirm directions.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </div>

          <aside class="booking-module">
            <h2 class="panel-title" style="margin-bottom: 14px;">Payment Summary</h2>
            <div class="summary-row">
              <span>Services Subtotal (${escapeHtml(cart.length)} item${cart.length > 1 ? 's' : ''})</span>
              <span class="tabular-nums">${escapeHtml(formatInr(subtotal))}</span>
            </div>
            <div class="summary-row">
              <span>Platform Service Fee (5%)</span>
              <span class="tabular-nums">${escapeHtml(formatInr(platformFee))}</span>
            </div>
            <div class="summary-row is-total">
              <span>Total Due</span>
              <span class="tabular-nums">${escapeHtml(formatInr(total))}</span>
            </div>

            <div class="payment-mode-note">
              <strong>Test Checkout Mode</strong>
              <p style="margin: 4px 0 0;">
                Orders are verified server-side with Razorpay sandbox or HMAC-signed test checkout tokens. Real card numbers are never entered or stored here.
              </p>
            </div>

            ${checkoutError ? `<div class="alert alert-error">${escapeHtml(checkoutError)}</div>` : ''}

            ${
              !user
                ? `<button type="button" class="btn btn-primary" style="width:100%;" id="checkout-signin-btn">Sign In as Customer to Pay</button>`
                : user.role !== 'customer'
                  ? `<div class="alert alert-info" style="margin-bottom:0;">Switch to a Customer account to complete service checkout.</div>`
                  : `<button type="button" class="btn btn-primary" style="width:100%;" id="confirm-pay-btn" ${checkoutSubmitting ? 'disabled' : ''}>
                      ${
                        checkoutSubmitting
                          ? `<span class="spinner" aria-hidden="true"></span><span>Verifying Order...</span>`
                          : `Confirm &amp; Pay ${escapeHtml(formatInr(total))}`
                      }
                    </button>`
            }
          </aside>
        </div>
      </div>
    </section>
  `;
}

export function renderCustomerBookingsPanel() {
  const {myBookings, myBookingsLoading, myBookingsError} = appState;

  if (myBookingsLoading) {
    return `<div class="panel"><p style="margin:0; color: var(--color-text-secondary);">Loading your bookings...</p></div>`;
  }

  if (myBookingsError) {
    return `<div class="alert alert-error">${escapeHtml(myBookingsError)}</div>`;
  }

  if (!myBookings.length) {
    return `
      <div class="empty-state">
        <h2>No bookings yet</h2>
        <p>Once you schedule and confirm a service, you can track arrival status and request location call assistance here.</p>
        <button type="button" class="btn btn-primary" data-nav-btn="services">Browse Services</button>
      </div>
    `;
  }

  return `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h1 class="panel-title">My Bookings (${escapeHtml(myBookings.length)})</h1>
          <p style="margin: 4px 0 0; color: var(--color-text-secondary); font-size: 0.9375rem;">
            Track confirmation status, appointment times, and merchant location updates.
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="refresh-customer-bookings-btn">Refresh</button>
      </div>

      <div id="customer-bookings-feedback"></div>

      <div class="booking-list">
        ${myBookings
          .map((b) => {
            const canRequestCall =
              ['pending', 'confirmed', 'in_progress'].includes(b.booking_status) &&
              b.location_assistance_status === 'Not Requested';
            return `
              <article class="booking-card">
                <div class="booking-card-top">
                  <div>
                    <div class="meta-line" style="margin-bottom: 4px;">
                      <span class="mono" style="font-weight: 700; color: var(--color-primary);">${escapeHtml(b.booking_reference)}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span>${escapeHtml(b.merchant_name)}</span>
                    </div>
                    <h2 class="service-title">${escapeHtml(b.service_title)}</h2>
                  </div>
                  <div style="text-align: right;">
                    <span class="status-label status-${escapeHtml(b.booking_status)}">${escapeHtml(formatBookingStatus(b.booking_status))}</span>
                    <div class="price-text tabular-nums" style="margin-top: 4px;">${escapeHtml(formatHistoricalAmount(b.total_amount, b.currency_review_required))}</div>
                  </div>
                </div>

                <div class="booking-detail-grid">
                  <div class="booking-subbox">
                    <strong style="display:block; font-size: 0.875rem; margin-bottom: 6px;">Appointment Details</strong>
                    <p class="meta-line tabular-nums" style="margin: 0 0 4px;">
                      <span>Date: ${escapeHtml(b.appointment_date)}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span>Time: ${escapeHtml(b.appointment_time)}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span>Qty: ${escapeHtml(b.quantity)}</span>
                    </p>
                    <p class="meta-line" style="margin: 0;">
                      <span>Payment: ${b.payment_status === 'paid' ? 'Razorpay Paid' : 'Test Checkout Verified'}</span>
                    </p>
                    ${
                      b.instructions
                        ? `<p style="margin: 6px 0 0; font-size: 0.875rem; color: var(--color-text-secondary);">Instructions: ${escapeHtml(b.instructions)}</p>`
                        : ''
                    }
                  </div>

                  <div class="booking-subbox">
                    <strong style="display:block; font-size: 0.875rem; margin-bottom: 6px;">Service Location &amp; Assistance</strong>
                    <p style="margin: 0 0 4px; font-size: 0.875rem;">${escapeHtml(b.location?.address || 'Not provided')}</p>
                    ${
                      b.location?.landmark || b.location?.directions
                        ? `<p class="meta-line" style="margin: 0 0 4px;">
                            ${b.location?.landmark ? `<span>Landmark: ${escapeHtml(b.location.landmark)}</span>` : ''}
                            ${b.location?.landmark && b.location?.directions ? `<span aria-hidden="true">&middot;</span>` : ''}
                            ${b.location?.directions ? `<span>Directions: ${escapeHtml(b.location.directions)}</span>` : ''}
                          </p>`
                        : ''
                    }
                    <p class="meta-line" style="margin: 0;">
                      <span>Assistance Status: <strong>${escapeHtml(b.location_assistance_status)}</strong></span>
                    </p>
                    ${
                      b.clarified_location
                        ? `<p style="margin: 6px 0 0; font-size: 0.875rem; color: var(--color-primary);">Merchant Arrival Note: ${escapeHtml(b.clarified_location)}</p>`
                        : ''
                    }
                  </div>
                </div>

                <div class="booking-actions-row">
                  <span class="meta-line">Booked on ${escapeHtml((b.created_at || '').slice(0, 10))}</span>
                  ${
                    canRequestCall
                      ? `<button type="button" class="btn btn-subtle btn-sm" data-request-call="${escapeHtml(b.id)}">Request Merchant Call</button>`
                      : `<span class="meta-line">Location Assistance: ${escapeHtml(b.location_assistance_status)}</span>`
                  }
                </div>

                ${
                  b.booking_status === 'completed'
                    ? b.review
                      ? `
                        <div class="submitted-review-box">
                          <div class="meta-line" style="margin-bottom: 4px;">
                            <span class="rating-text tabular-nums">Your Rating: ${escapeHtml(b.review.rating)} / 5</span>
                            <span aria-hidden="true">&middot;</span>
                            <span>${escapeHtml((b.review.created_at || '').slice(0, 10))}</span>
                          </div>
                          <p style="margin: 0; font-size: 0.9375rem; color: var(--color-text-secondary);">${escapeHtml(b.review.comment)}</p>
                        </div>
                      `
                      : `
                        <form class="review-submit-box" data-review-form="${escapeHtml(b.id)}">
                          <strong style="font-size: 0.9375rem;">Leave a Rating &amp; Review</strong>
                          <div class="form-row-2">
                            <div class="form-field">
                              <label class="form-label" for="rev-rating-${escapeHtml(b.id)}">Rating</label>
                              <select id="rev-rating-${escapeHtml(b.id)}" name="rating" class="form-control" required>
                                <option value="5">5 / 5 - Excellent</option>
                                <option value="4">4 / 5 - Very Good</option>
                                <option value="3">3 / 5 - Good</option>
                                <option value="2">2 / 5 - Fair</option>
                                <option value="1">1 / 5 - Poor</option>
                              </select>
                            </div>
                            <div class="form-field">
                              <label class="form-label" for="rev-comment-${escapeHtml(b.id)}">Written Review</label>
                              <input
                                id="rev-comment-${escapeHtml(b.id)}"
                                name="comment"
                                class="form-control"
                                type="text"
                                required
                                minlength="5"
                                maxlength="600"
                                placeholder="Share how the appointment went..."
                              />
                            </div>
                          </div>
                          <div>
                            <button type="submit" class="btn btn-primary btn-sm">Submit Review</button>
                          </div>
                        </form>
                      `
                    : ''
                }
              </article>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

export function renderCustomerFavouritesPanel() {
  const {favourites, favouritesLoading} = appState;

  if (favouritesLoading) {
    return `<div class="panel"><p style="margin:0; color: var(--color-text-secondary);">Loading saved services...</p></div>`;
  }

  if (!favourites.length) {
    return `
      <div class="empty-state">
        <h2>No saved services yet</h2>
        <p>Save your preferred local services from any listing page for quick re-booking later.</p>
        <button type="button" class="btn btn-primary" data-nav-btn="services">Browse Services</button>
      </div>
    `;
  }

  return `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h1 class="panel-title">Saved Services (${escapeHtml(favourites.length)})</h1>
          <p style="margin: 4px 0 0; color: var(--color-text-secondary); font-size: 0.9375rem;">
            Quick access to listings you bookmarked across SERVORA.
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-nav-btn="services">Browse More</button>
      </div>
      <div id="favourites-feedback"></div>
      <div class="grid-3">
        ${favourites
          .map((svc) => {
            const img = getServiceImage(svc, appState.categories);
            const fallbackImage = getServiceFallbackImage(svc, appState.categories);
            const ratingText =
              svc.review_count > 0 ? `${svc.rating_avg.toFixed(1)} (${svc.review_count})` : 'New listing';
            return `
              <article class="service-card">
                <div class="service-thumb">
                  ${renderImageWithFallback(img, svc.image_alt || svc.title, svc.category_name || 'Service', fallbackImage)}
                </div>
                <div class="service-body">
                  <div class="meta-line">
                    <span>${escapeHtml(svc.category_name || svc.category_slug)}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span class="tabular-nums">${escapeHtml(ratingText)}</span>
                  </div>
                  <h2 class="service-title">${escapeHtml(svc.title)}</h2>
                  <p class="meta-line" style="margin: 0;">
                    <span>${escapeHtml(svc.merchant?.business_name || 'Verified Merchant')}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span>${escapeHtml(svc.service_area || 'Local')}</span>
                  </p>
                  <div class="service-footer" style="margin-top: auto;">
                    <span class="price-text tabular-nums">${escapeHtml(svc.price_review_required ? 'Currency review required' : svc.pricing_type === 'quote' ? `Packages from ${formatInr(svc.price)}` : formatInr(svc.price))}</span>
                    <div style="display:flex; gap: 6px;">
                      <button type="button" class="btn btn-primary btn-sm" data-view-service="${escapeHtml(svc.id)}">View</button>
                      <button type="button" class="btn btn-secondary btn-sm" style="color: var(--color-error);" data-remove-fav="${escapeHtml(svc.id)}">Remove</button>
                    </div>
                  </div>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

export function renderNotificationsPanel() {
  const {notifications, unreadNotifications, notificationsLoading} = appState;

  if (notificationsLoading) {
    return `<div class="panel"><p style="margin:0; color: var(--color-text-secondary);">Loading notifications...</p></div>`;
  }

  return `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h1 class="panel-title">Notifications (${escapeHtml(unreadNotifications)} unread)</h1>
          <p style="margin: 4px 0 0; color: var(--color-text-secondary); font-size: 0.9375rem;">
            Real-time activity updates for bookings, call requests, and customer reviews.
          </p>
        </div>
        <div style="display:flex; gap: 8px;">
          ${
            unreadNotifications > 0
              ? `<button type="button" class="btn btn-subtle btn-sm" id="mark-all-read-btn">Mark All Read</button>`
              : ''
          }
          <button type="button" class="btn btn-secondary btn-sm" id="refresh-notifications-btn">Refresh</button>
        </div>
      </div>

      <div id="notifications-feedback"></div>

      ${
        notifications.length === 0
          ? `<div class="empty-state">
              <h2>No notifications yet</h2>
              <p>Updates about booking confirmations, location call requests, and new reviews will appear here.</p>
            </div>`
          : `<div class="notification-list">
              ${notifications
                .map(
                  (n) => `
                <article class="notification-item ${n.is_read ? '' : 'is-unread'}">
                  <div style="flex:1; min-width: 240px;">
                    <div class="meta-line" style="margin-bottom: 4px;">
                      <span style="text-transform: capitalize;">${escapeHtml(n.category || 'booking')}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span class="tabular-nums">${escapeHtml((n.created_at || '').slice(0, 16).replace('T', ' '))}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span>${n.is_read ? 'Read' : 'Unread'}</span>
                    </div>
                    <h2 class="service-title">${escapeHtml(n.title)}</h2>
                    <p style="margin: 4px 0 0; font-size: 0.9375rem; color: var(--color-text-secondary);">${escapeHtml(n.message)}</p>
                  </div>
                  ${
                    n.is_read
                      ? ''
                      : `<button type="button" class="btn btn-secondary btn-sm" data-read-notif="${escapeHtml(n.id)}">Mark Read</button>`
                  }
                </article>
              `,
                )
                .join('')}
            </div>`
      }
    </div>
  `;
}
