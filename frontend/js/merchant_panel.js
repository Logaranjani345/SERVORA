import {SERVICE_CATEGORIES} from './data.js';
import {appState} from './state.js';
import {
  escapeHtml,
  formatHistoricalAmount,
  formatInr,
  getServiceFallbackImage,
  getServiceImage,
  renderImageWithFallback,
} from './ui.js';

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function renderMerchantServicesPanel() {
  const {myServices, myServicesLoading, editingServiceId, categories, user} = appState;
  const catList = categories.length ? categories : SERVICE_CATEGORIES;
  const editingSvc = editingServiceId ? myServices.find((s) => s.id === editingServiceId) : null;
  const isEventCategory = editingSvc?.category_slug === 'events-and-celebrations';

  const selectedDays = editingSvc ? editingSvc.availability_days : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const slotsValue = editingSvc ? (editingSvc.time_slots || []).join(', ') : '09:00, 11:30, 14:00, 16:30';
  const currentImages = editingSvc
    ? editingSvc.images?.length
      ? editingSvc.images
      : editingSvc.image_url
        ? [editingSvc.image_url]
        : []
    : [];
  const currentPreview = currentImages[0] || editingSvc?.animation_url || '';

  const categoryOptions = catList
    .map(
      (c) =>
        `<option value="${escapeHtml(c.slug)}" ${
          editingSvc?.category_slug === c.slug ? 'selected' : ''
        }>${escapeHtml(c.name)}</option>`,
    )
    .join('');

  const daysHtml = ALL_DAYS.map(
    (day) => `
    <label class="day-toggle">
      <input type="checkbox" name="availability_days" value="${day}" ${selectedDays.includes(day) ? 'checked' : ''} />
      <span>${day}</span>
    </label>
  `,
  ).join('');

  return `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h1 class="panel-title">${editingSvc ? 'Edit Service' : 'Add a New Service'}</h1>
          <p style="margin: 4px 0 0; color: var(--color-text-secondary); font-size: 0.9375rem;">
            Publish services with transparent pricing, appointment slots, and uploaded photos.
          </p>
        </div>
        ${
          editingSvc
            ? `<button type="button" class="btn btn-secondary btn-sm" id="cancel-edit-service-btn">Cancel Edit</button>`
            : ''
        }
      </div>

      <div id="service-form-feedback"></div>
      ${
        editingSvc?.price_review_required
          ? `<div class="alert alert-info">Your previous price has no confirmed currency. Enter the correct amount in INR before publishing this service again.</div>`
          : ''
      }

      <form id="merchant-service-form" class="form-grid">
        <div class="form-row-2">
          <div class="form-field">
            <label class="form-label" for="svc-title">Service Title</label>
            <input
              id="svc-title"
              name="title"
              class="form-control"
              type="text"
              required
              minlength="3"
              placeholder="e.g. Full Apartment Deep Clean"
              value="${escapeHtml(editingSvc?.title || '')}"
            />
          </div>
          <div class="form-field">
            <label class="form-label" for="svc-category">Category</label>
            <select id="svc-category" name="category_slug" class="form-control" required>
              ${categoryOptions}
            </select>
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-field">
            <label class="form-label" for="svc-price">Starting price (₹)</label>
            <input
              id="svc-price"
              name="price"
              class="form-control tabular-nums"
              type="number"
              min="1"
              max="1000000"
              step="0.01"
              required
              placeholder="e.g. 1,499"
              value="${editingSvc && !editingSvc.price_review_required ? escapeHtml(editingSvc.price) : ''}"
            />
          </div>
          <div class="form-field">
            <label class="form-label" for="svc-pricing-type">Pricing Type</label>
            <select id="svc-pricing-type" name="pricing_type" class="form-control">
              <option value="fixed" ${editingSvc?.pricing_type !== 'quote' ? 'selected' : ''}>Fixed INR price</option>
              <option value="quote" ${editingSvc?.pricing_type === 'quote' ? 'selected' : ''} ${isEventCategory ? '' : 'disabled'}>Event package - request a quote</option>
            </select>
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-field">
            <label class="form-label" for="svc-duration">Duration (minutes)</label>
            <input
              id="svc-duration"
              name="duration_minutes"
              class="form-control tabular-nums"
              type="number"
              min="15"
              max="720"
              required
              value="${editingSvc ? escapeHtml(editingSvc.duration_minutes) : '60'}"
            />
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-field">
            <label class="form-label" for="svc-area">Service Area / City</label>
            <input
              id="svc-area"
              name="service_area"
              class="form-control"
              type="text"
              required
              placeholder="Bengaluru"
              value="${escapeHtml(editingSvc?.service_area || user?.merchant_profile?.service_area || user?.city || '')}"
            />
          </div>
          <div class="form-field">
            <label class="form-label" for="svc-slots">Appointment Time Slots (comma-separated)</label>
            <input
              id="svc-slots"
              name="time_slots"
              class="form-control mono"
              type="text"
              required
              value="${escapeHtml(slotsValue)}"
            />
          </div>
        </div>

        <div class="form-field">
          <label class="form-label" for="svc-short-desc">Short Summary (for listing card)</label>
          <input
            id="svc-short-desc"
            name="short_description"
            class="form-control"
            type="text"
            maxlength="200"
            placeholder="Brief 1-line overview of what is included"
            value="${escapeHtml(editingSvc?.short_description || '')}"
          />
        </div>

        <div class="form-field">
          <label class="form-label" for="svc-description">Full Service Description</label>
          <textarea
            id="svc-description"
            name="description"
            class="form-control"
            required
            minlength="15"
            placeholder="Explain tools, scope of work, and preparation needed..."
          >${escapeHtml(editingSvc?.description || '')}</textarea>
        </div>

        <div class="form-field">
          <span class="form-label">Available Days</span>
          <div class="checkbox-group">
            ${daysHtml}
          </div>
        </div>

        <div class="form-field">
          <label class="form-label" for="svc-image-file">Upload Service Photo (PNG, JPEG, or WebP, max 2 MB)</label>
          <input id="svc-image-file" type="file" accept="image/png,image/jpeg,image/webp" class="form-control" ${currentImages.length ? '' : 'required'} />
          <input type="hidden" id="svc-images-json" value="${escapeHtml(JSON.stringify(currentImages))}" />
          <input type="hidden" id="svc-animation-url" value="${escapeHtml(editingSvc?.animation_url || '')}" />
          <div class="upload-preview-row" id="svc-image-preview">
          ${currentPreview
            ? `
              <div class="upload-thumb">
              ${renderImageWithFallback(currentPreview, 'Service photo preview', 'Service photo', getServiceFallbackImage(editingSvc, catList))}
              </div>
          `
            : ''}
          </div>
        </div>

        <div>
          <button type="submit" class="btn btn-primary" id="save-service-btn">
            ${editingSvc ? 'Update Service' : 'Publish Service'}
          </button>
        </div>
      </form>
    </div>

    <div class="panel">
      <div class="panel-header">
        <h2 class="panel-title">Your Listed Services (${escapeHtml(myServices.length)})</h2>
      </div>
      ${
        myServicesLoading
          ? `<p style="margin:0; color: var(--color-text-secondary);">Loading your services...</p>`
          : myServices.length === 0
            ? `<div class="empty-state">
                <h3>No services published yet</h3>
                <p>Use the form above to add your first service offering so customers can discover it.</p>
              </div>`
            : `<div class="service-manage-list">
                ${myServices
                  .map((svc) => {
                    const thumb = getServiceImage(svc, catList);
                    const fallbackImage = getServiceFallbackImage(svc, catList);
                    return `
                      <div class="service-manage-row">
                        <div class="service-manage-info">
                          <div class="service-manage-thumb">
                            ${renderImageWithFallback(thumb, svc.image_alt || svc.title, svc.category_name, fallbackImage)}
                          </div>
                          <div>
                            <h3 class="service-title">${escapeHtml(svc.title)}</h3>
                            <p class="meta-line" style="margin: 4px 0 0;">
                              <span>${escapeHtml(svc.category_name)}</span>
                              <span aria-hidden="true">&middot;</span>
                              <span class="tabular-nums">${escapeHtml(svc.price_review_required ? 'Currency review required' : svc.pricing_type === 'quote' ? `Packages from ${formatInr(svc.price)}` : formatInr(svc.price))}</span>
                              <span aria-hidden="true">&middot;</span>
                              <span>${svc.is_active ? 'Active' : 'Inactive'}</span>
                            </p>
                          </div>
                        </div>
                        <div class="service-manage-actions">
                          <button type="button" class="btn btn-secondary btn-sm" data-view-service="${escapeHtml(svc.id)}">View</button>
                          <button type="button" class="btn btn-secondary btn-sm" data-edit-service="${escapeHtml(svc.id)}">Edit</button>
                          <button type="button" class="btn btn-subtle btn-sm" data-toggle-service="${escapeHtml(svc.id)}" data-next-active="${svc.is_active ? 'false' : 'true'}">
                            ${svc.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button type="button" class="btn btn-secondary btn-sm" style="color: var(--color-error);" data-delete-service="${escapeHtml(svc.id)}">Delete</button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
      }
    </div>
  `;
}

function formatMerchantBookingStatus(status) {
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

export function renderMerchantBookingsPanel() {
  const {merchantBookings, merchantBookingsLoading, merchantBookingsError} = appState;

  if (merchantBookingsLoading) {
    return `<div class="panel"><p style="margin:0; color: var(--color-text-secondary);">Loading incoming bookings...</p></div>`;
  }

  if (merchantBookingsError) {
    return `<div class="alert alert-error">${escapeHtml(merchantBookingsError)}</div>`;
  }

  if (!merchantBookings.length) {
    return `
      <div class="empty-state">
        <h2>No customer bookings yet</h2>
        <p>When customers schedule your services, booking requests, appointment slots, and location assistance details will appear here.</p>
      </div>
    `;
  }

  const assistanceOptions = ['Not Requested', 'Call Requested', 'Contacted', 'Location Confirmed'];

  return `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h1 class="panel-title">Incoming Bookings (${escapeHtml(merchantBookings.length)})</h1>
          <p style="margin: 4px 0 0; color: var(--color-text-secondary); font-size: 0.9375rem;">
            Confirm appointments, review customer service addresses, and respond to location call requests.
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="refresh-merchant-bookings-btn">Refresh</button>
      </div>

      <div id="merchant-bookings-feedback"></div>

      <div class="booking-list">
        ${merchantBookings
          .map((b) => {
            const isCallRequested = b.location_assistance_status === 'Call Requested';
            const customerName = b.customer?.full_name || 'Customer';
            const phone = b.customer?.phone || '';
            const coords = b.location?.coordinates;

            let actionButtonsHtml = '';
            if (b.booking_status === 'pending') {
              actionButtonsHtml = `
                <button type="button" class="btn btn-primary btn-sm" data-booking-status="${escapeHtml(b.id)}:confirmed">Accept Booking</button>
                <button type="button" class="btn btn-secondary btn-sm" style="color: var(--color-error);" data-booking-status="${escapeHtml(b.id)}:rejected">Decline</button>
              `;
            } else if (b.booking_status === 'confirmed') {
              actionButtonsHtml = `
                <button type="button" class="btn btn-primary btn-sm" data-booking-status="${escapeHtml(b.id)}:in_progress">Start Service</button>
              `;
            } else if (b.booking_status === 'in_progress') {
              actionButtonsHtml = `
                <button type="button" class="btn btn-primary btn-sm" data-booking-status="${escapeHtml(b.id)}:completed">Mark Completed</button>
              `;
            }

            return `
              <article class="booking-card">
                <div class="booking-card-top">
                  <div>
                    <div class="meta-line" style="margin-bottom: 4px;">
                      <span class="mono" style="font-weight: 700; color: var(--color-primary);">${escapeHtml(b.booking_reference)}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span class="tabular-nums">${escapeHtml(b.appointment_date)} at ${escapeHtml(b.appointment_time)}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span class="tabular-nums">Qty ${escapeHtml(b.quantity)}</span>
                    </div>
                    <h2 class="service-title">${escapeHtml(b.service_title)}</h2>
                  </div>
                  <div style="text-align: right;">
                    <span class="status-label status-${escapeHtml(b.booking_status)}">${escapeHtml(formatMerchantBookingStatus(b.booking_status))}</span>
                    <div class="price-text tabular-nums" style="margin-top: 4px;">${escapeHtml(formatHistoricalAmount(b.total_amount, b.currency_review_required))}</div>
                  </div>
                </div>

                ${
                  isCallRequested
                    ? `
                    <div class="call-request-banner">
                      <span><strong>Location Assistance Requested:</strong> ${escapeHtml(customerName)} requested a call before arrival.</span>
                      ${
                        phone
                          ? `<a href="tel:${escapeHtml(phone)}" class="btn btn-primary btn-sm">Call Customer (${escapeHtml(phone)})</a>`
                          : ''
                      }
                    </div>
                    `
                    : ''
                }

                <div class="booking-detail-grid">
                  <div class="booking-subbox">
                    <strong style="display:block; font-size: 0.875rem; margin-bottom: 6px;">Assigned Customer Contact</strong>
                    <p style="margin: 0 0 4px; font-weight: 600;">${escapeHtml(customerName)}</p>
                    <p class="meta-line" style="margin: 0 0 6px;">
                      <span>Phone: ${phone ? `<a href="tel:${escapeHtml(phone)}" style="color: var(--color-primary); font-weight: 600;">${escapeHtml(phone)}</a>` : 'Not provided'}</span>
                    </p>
                    ${
                      b.instructions
                        ? `<p style="margin: 6px 0 0; font-size: 0.875rem; color: var(--color-text-secondary);">Customer Note: ${escapeHtml(b.instructions)}</p>`
                        : ''
                    }
                  </div>

                  <div class="booking-subbox">
                    <strong style="display:block; font-size: 0.875rem; margin-bottom: 6px;">Service Address &amp; Coordinates</strong>
                    <p style="margin: 0 0 4px; font-size: 0.875rem;">${escapeHtml(b.location?.address || 'Not provided')}</p>
                    ${
                      b.location?.landmark
                        ? `<p class="meta-line" style="margin: 0 0 2px;">Landmark: ${escapeHtml(b.location.landmark)}</p>`
                        : ''
                    }
                    ${
                      b.location?.directions
                        ? `<p class="meta-line" style="margin: 0 0 2px;">Directions: ${escapeHtml(b.location.directions)}</p>`
                        : ''
                    }
                    ${
                      coords
                        ? `<p class="mono" style="margin: 4px 0 0; font-size: 0.8125rem; color: var(--color-primary);">GPS: ${escapeHtml(Number(coords.latitude ?? coords.lat).toFixed(5))}, ${escapeHtml(Number(coords.longitude ?? coords.lng).toFixed(5))}</p>`
                        : ''
                    }
                  </div>
                </div>

                <form class="loc-assist-form" data-loc-assist-form="${escapeHtml(b.id)}">
                  <div class="form-field" style="min-width: 190px; flex: 0 0 auto;">
                    <label class="form-label" for="assist-status-${escapeHtml(b.id)}">Location Assistance Status</label>
                    <select id="assist-status-${escapeHtml(b.id)}" name="location_assistance_status" class="form-control">
                      ${assistanceOptions
                        .map(
                          (opt) =>
                            `<option value="${escapeHtml(opt)}" ${b.location_assistance_status === opt ? 'selected' : ''}>${escapeHtml(opt)}</option>`,
                        )
                        .join('')}
                    </select>
                  </div>
                  <div class="form-field" style="flex: 1 1 240px;">
                    <label class="form-label" for="assist-note-${escapeHtml(b.id)}">Clarified Landmark / Arrival Note</label>
                    <input
                      id="assist-note-${escapeHtml(b.id)}"
                      name="clarified_location"
                      class="form-control"
                      type="text"
                      maxlength="260"
                      placeholder="e.g. Confirmed north gate entrance with customer"
                      value="${escapeHtml(b.clarified_location || '')}"
                    />
                  </div>
                  <button type="submit" class="btn btn-secondary btn-sm">Save Assistance</button>
                </form>

                <div class="booking-actions-row">
                  <span class="meta-line">Payment: ${b.payment_status === 'paid' ? 'Razorpay Paid' : 'Test Checkout Verified'}</span>
                  <div style="display:flex; flex-wrap:wrap; gap: 8px;">
                    ${actionButtonsHtml}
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

export function renderMerchantReviewsPanel() {
  const {merchantReviews, merchantRatingAvg, merchantReviewCount, merchantReviewsLoading} = appState;

  if (merchantReviewsLoading) {
    return `<div class="panel"><p style="margin:0; color: var(--color-text-secondary);">Loading customer reviews...</p></div>`;
  }

  return `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h1 class="panel-title">Customer Reviews (${escapeHtml(merchantReviewCount)})</h1>
          <p class="meta-line" style="margin: 4px 0 0;">
            <span class="rating-text tabular-nums">${merchantReviewCount > 0 ? `${Number(merchantRatingAvg).toFixed(1)} / 5 average` : 'No ratings yet'}</span>
            <span aria-hidden="true">&middot;</span>
            <span>Ratings submitted by customers after completed bookings</span>
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="refresh-merchant-reviews-btn">Refresh</button>
      </div>

      ${
        merchantReviews.length === 0
          ? `<div class="empty-state">
              <h2>No customer reviews yet</h2>
              <p>Once customers complete appointments with your business and leave feedback, their ratings and comments will appear here.</p>
            </div>`
          : `<div class="review-list">
              ${merchantReviews
                .map(
                  (r) => `
                <article class="review-item">
                  <div class="review-item-head">
                    <div>
                      <strong>${escapeHtml(r.service_title || 'Service')}</strong>
                      <span class="meta-line" style="margin-top: 2px;">By ${escapeHtml(r.customer_name || 'Customer')}</span>
                    </div>
                    <span class="meta-line tabular-nums">
                      <span class="rating-text">${escapeHtml(r.rating)} / 5</span>
                      <span aria-hidden="true">&middot;</span>
                      <span>${escapeHtml((r.created_at || '').slice(0, 10))}</span>
                    </span>
                  </div>
                  <p style="margin: 0; font-size: 0.9375rem; color: var(--color-text-secondary);">${escapeHtml(r.comment)}</p>
                </article>
              `,
                )
                .join('')}
            </div>`
      }
    </div>
  `;
}
