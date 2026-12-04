import {SERVICE_CATEGORIES} from './data.js';
import {appState} from './state.js';
import {escapeHtml, formatInr, getServiceFallbackImage, getServiceImage, renderImageWithFallback} from './ui.js';

export function renderServicesView() {
  const {filters, categories, services, servicesLoading, servicesError} = appState;
  const pageSize = 12;
  const visibleServices = services.slice(0, appState.servicesPage * pageSize);
  const catList = categories.length ? categories : SERVICE_CATEGORIES;
  const optionsHtml = catList
    .map(
      (c) =>
        `<option value="${escapeHtml(c.slug)}" ${filters.category === c.slug ? 'selected' : ''}>${escapeHtml(c.name)}</option>`,
    )
    .join('');

  let resultsHtml = '';
  if (servicesLoading) {
    resultsHtml = `<div class="panel"><p style="margin:0; color: var(--color-text-secondary);">Loading available services...</p></div>`;
  } else if (servicesError) {
    resultsHtml = `<div class="alert alert-error">${escapeHtml(servicesError)}</div>`;
  } else if (services.length === 0) {
    resultsHtml = `
      <div class="empty-state">
        <h3>No matching services found</h3>
        <p>Try widening your price range, clearing the location filter, or switching to All Categories.</p>
        <button type="button" class="btn btn-secondary" id="empty-reset-btn">Reset Filters</button>
      </div>
    `;
  } else {
    resultsHtml = `
      <div class="grid-3">
        ${visibleServices
          .map((svc) => {
            const img = getServiceImage(svc, catList);
            const fallbackImage = getServiceFallbackImage(svc, catList);
            const ratingText =
              svc.review_count > 0 ? `${svc.rating_avg.toFixed(1)} (${svc.review_count})` : 'New listing';
            const availText =
              svc.availability_days && svc.availability_days.length
                ? svc.availability_days.join(', ')
                : 'By appointment';
            const healthcareNotice =
              svc.category_slug === 'healthcare-services' && svc.merchant?.healthcare_credentials_verified !== true
                ? '<p class="meta-line" style="margin:0;color:var(--color-error);">Provider credentials pending review; appointments unavailable.</p>'
                : '';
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
                  <p class="service-copy">${escapeHtml(svc.short_description || svc.description)}</p>
                  <p class="meta-line" style="margin: 0;">Available: ${escapeHtml(availText)}</p>
                  ${healthcareNotice}
                  <div class="service-footer">
                    <span class="price-text tabular-nums">${escapeHtml(svc.price_review_required ? 'Currency review required' : svc.pricing_type === 'quote' ? `Packages from ${formatInr(svc.price)}` : formatInr(svc.price))}</span>
                    <button type="button" class="btn btn-primary btn-sm" data-view-service="${escapeHtml(svc.id)}">
                      View Details
                    </button>
                  </div>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
      ${
        visibleServices.length < services.length
          ? `<div style="display:flex; justify-content:center; margin-top:24px;"><button type="button" class="btn btn-secondary" id="load-more-services">Load More Services</button></div>`
          : ''
      }
    `;
  }

  const {
    assistantOpen,
    assistantPrompt,
    assistantLoading,
    assistantResult,
    assistantError,
  } = appState;

  let assistantResultsHtml = '';
  if (assistantLoading) {
    assistantResultsHtml = `<div class="assistant-results"><p class="meta-line" style="margin:0;"><span class="spinner" aria-hidden="true"></span> Finding matching services...</p></div>`;
  } else if (assistantError) {
    assistantResultsHtml = `<div class="assistant-results"><div class="alert alert-error" style="margin-bottom:0;">${escapeHtml(assistantError)}</div></div>`;
  } else if (assistantResult) {
    const modeLabel =
      assistantResult.mode === 'gemini' ? 'Gemini AI Assistant' : 'Catalog Keyword Match';
    const recs = assistantResult.recommended_services || [];
    assistantResultsHtml = `
      <div class="assistant-results">
        <div class="meta-line" style="margin-bottom: 6px;">
          <strong>${escapeHtml(modeLabel)}</strong>
          <span aria-hidden="true">&middot;</span>
          <span class="tabular-nums">${escapeHtml(recs.length)} recommendation(s)</span>
        </div>
        ${assistantResult.notice ? `<p class="assistant-notice">${escapeHtml(assistantResult.notice)}</p>` : ''}
        <p style="margin: 0 0 14px; font-size: 0.9375rem;">${escapeHtml(assistantResult.reply || '')}</p>
        ${
          recs.length
            ? `<div class="grid-3">
                ${recs
                  .map((svc) => {
                    const img = getServiceImage(svc, catList);
                    const fallbackImage = getServiceFallbackImage(svc, catList);
                    return `
                      <article class="service-card">
                        <div class="service-thumb">
                          ${renderImageWithFallback(img, svc.image_alt || svc.title, svc.category_name || 'Service', fallbackImage)}
                        </div>
                        <div class="service-body">
                          <div class="meta-line">
                            <span>${escapeHtml(svc.category_name || svc.category_slug)}</span>
                            <span aria-hidden="true">&middot;</span>
                            <span>${escapeHtml(svc.service_area || 'Local')}</span>
                          </div>
                          <h3 class="service-title">${escapeHtml(svc.title)}</h3>
                          <p class="service-copy">${escapeHtml(svc.short_description || svc.description)}</p>
                          <div class="service-footer">
                            <span class="price-text tabular-nums">${escapeHtml(svc.price_review_required ? 'Currency review required' : svc.pricing_type === 'quote' ? `Packages from ${formatInr(svc.price)}` : formatInr(svc.price))}</span>
                            <button type="button" class="btn btn-primary btn-sm" data-view-service="${escapeHtml(svc.id)}">
                              View Details
                            </button>
                          </div>
                        </div>
                      </article>
                    `;
                  })
                  .join('')}
              </div>`
            : ''
        }
      </div>
    `;
  }

  return `
    <section class="section">
      <div class="container">
        <div class="section-header">
          <div>
            <h1 class="section-title">Browse services</h1>
            <p class="section-subtitle">
              Search verified local professionals by category, price range, rating, location, and availability.
            </p>
          </div>
          <div style="display:flex; flex-wrap:wrap; gap: 10px;">
            <button type="button" class="btn btn-subtle btn-sm" id="toggle-assistant-btn">
              ${assistantOpen ? 'Hide Service Finder' : 'Service Finder Assistant'}
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-auth-cta="merchant">List Your Services</button>
          </div>
        </div>

        ${
          assistantOpen
            ? `
            <div class="assistant-panel">
              <div class="assistant-header">
                <div>
                  <h2 class="panel-title" style="font-size: 1.0625rem;">Service Finder Assistant</h2>
                  <p class="meta-line" style="margin: 2px 0 0;">
                    Describe what you need in plain language to match active SERVORA listings.
                  </p>
                </div>
              </div>
              <form id="assistant-form" class="assistant-form">
                <label class="sr-only" for="assistant-prompt-input">Describe the service you need</label>
                <input
                  id="assistant-prompt-input"
                  class="form-control"
                  type="text"
                  minlength="3"
                  maxlength="400"
                  required
                  placeholder="e.g. Need deep kitchen cleaning or plumbing leak repair this weekend"
                  value="${escapeHtml(assistantPrompt)}"
                />
                <button type="submit" class="btn btn-primary btn-sm" ${assistantLoading ? 'disabled' : ''}>
                  ${assistantLoading ? 'Matching...' : 'Find Matches'}
                </button>
              </form>
              ${assistantResultsHtml}
            </div>
            `
            : ''
        }

        <form class="filter-bar-extended" id="services-filter-form">
          <div class="form-field">
            <label class="form-label" for="filter-query">Keyword</label>
            <input
              id="filter-query"
              class="form-control"
              type="search"
              placeholder="Service or provider..."
              value="${escapeHtml(filters.query)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="filter-category">Category</label>
            <select id="filter-category" class="form-control">
              <option value="all">All Categories</option>
              ${optionsHtml}
            </select>
          </div>

          <div class="form-field">
            <label class="form-label" for="filter-location">Location / Area</label>
            <input
              id="filter-location"
              class="form-control"
              type="text"
              placeholder="City or district"
              value="${escapeHtml(filters.city)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="filter-availability">Availability</label>
            <select id="filter-availability" class="form-control">
              <option value="all" ${filters.availability === 'all' ? 'selected' : ''}>Any Day</option>
              <option value="weekdays" ${filters.availability === 'weekdays' ? 'selected' : ''}>Weekdays (Mon–Fri)</option>
              <option value="weekends" ${filters.availability === 'weekends' ? 'selected' : ''}>Weekends (Sat–Sun)</option>
            </select>
          </div>

          <div class="form-field">
            <label class="form-label" for="filter-min-price">Minimum Price (₹)</label>
            <input
              id="filter-min-price"
              class="form-control tabular-nums"
              type="number"
              min="0"
              placeholder="0"
              value="${escapeHtml(filters.minPrice)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="filter-max-price">Maximum Price (₹)</label>
            <input
              id="filter-max-price"
              class="form-control tabular-nums"
              type="number"
              min="0"
              placeholder="500"
              value="${escapeHtml(filters.maxPrice)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="filter-rating">Minimum Rating</label>
            <select id="filter-rating" class="form-control">
              <option value="" ${!filters.minRating ? 'selected' : ''}>Any Rating</option>
              <option value="4" ${filters.minRating === '4' ? 'selected' : ''}>4.0+ stars</option>
              <option value="4.5" ${filters.minRating === '4.5' ? 'selected' : ''}>4.5+ stars</option>
            </select>
          </div>

          <div class="form-field">
            <label class="form-label" for="filter-sort">Sort By</label>
            <select id="filter-sort" class="form-control">
              <option value="recommended" ${filters.sort === 'recommended' ? 'selected' : ''}>Newest</option>
              <option value="price_asc" ${filters.sort === 'price_asc' ? 'selected' : ''}>Price: Low to High</option>
              <option value="price_desc" ${filters.sort === 'price_desc' ? 'selected' : ''}>Price: High to Low</option>
              <option value="rating_desc" ${filters.sort === 'rating_desc' ? 'selected' : ''}>Highest Rated</option>
            </select>
          </div>

          <div class="filter-actions-row">
            <span class="meta-line tabular-nums">Showing ${escapeHtml(visibleServices.length)} of ${escapeHtml(services.length)} service(s)</span>
            <div style="display:flex; gap:10px;">
              <button type="button" class="btn btn-secondary btn-sm" id="reset-filters-btn">Reset Filters</button>
              <button type="submit" class="btn btn-primary btn-sm">Apply Filters</button>
            </div>
          </div>
        </form>

        ${resultsHtml}
      </div>
    </section>
  `;
}

export function renderServiceDetailView() {
  const {selectedService: svc, serviceDetailLoading} = appState;

  if (serviceDetailLoading) {
    return `
      <section class="section">
        <div class="container">
          <div class="panel"><p style="margin:0;">Loading service details...</p></div>
        </div>
      </section>
    `;
  }

  if (!svc) {
    return `
      <section class="section">
        <div class="container">
          <div class="empty-state">
            <h3>Service not found</h3>
            <p>This listing may have been removed or deactivated by the merchant.</p>
            <button type="button" class="btn btn-primary" data-nav-btn="services">Back to Services</button>
          </div>
        </div>
      </section>
    `;
  }

  const serviceCategories = appState.categories.length ? appState.categories : SERVICE_CATEGORIES;
  const heroImage = getServiceImage(svc, serviceCategories);
  const serviceFallbackImage = getServiceFallbackImage(svc, serviceCategories);
  const ratingText = svc.review_count > 0 ? `${svc.rating_avg.toFixed(1)} (${svc.review_count} reviews)` : 'No reviews yet';
  const slotState = appState.selectedSlotState;
  const todayStr = new Date().toISOString().slice(0, 10);
  const selectedDate = slotState.date || todayStr;

  let slotSectionHtml = '';
  if (slotState.loading) {
    slotSectionHtml = `<p class="meta-line" style="margin:0;">Checking live availability...</p>`;
  } else if (slotState.error) {
    slotSectionHtml = `<div class="alert alert-error" style="margin-bottom:0;">${escapeHtml(slotState.error)}</div>`;
  } else if (!slotState.isDayAvailable) {
    slotSectionHtml = `<div class="alert alert-info" style="margin-bottom:0;">Provider is unavailable on ${escapeHtml(slotState.weekday || 'this day')}. Choose another date.</div>`;
  } else {
    const allSlots = slotState.allSlots.length ? slotState.allSlots : svc.time_slots || [];
    const bookedSet = new Set(slotState.bookedSlots || []);
    slotSectionHtml = allSlots.length
      ? `<div class="slot-grid">
          ${allSlots
            .map((slot) => {
              const isBooked = bookedSet.has(slot);
              const isSelected = !isBooked && slotState.selectedTime === slot;
              return `
                <button
                  type="button"
                  class="slot-btn tabular-nums ${isBooked ? 'is-booked' : ''} ${isSelected ? 'is-selected' : ''}"
                  data-slot-select="${escapeHtml(slot)}"
                  ${isBooked ? 'disabled aria-disabled="true"' : ''}
                >
                  ${escapeHtml(slot)}${isBooked ? ' · Booked' : ''}
                </button>
              `;
            })
            .join('')}
        </div>`
      : '<span class="meta-line">No appointment slots listed for this service.</span>';
  }

  const unitPrice = Number(svc.price) || 0;
  const qty = Number(slotState.quantity) || 1;
  const estTotal = unitPrice * qty;
  const reviews = appState.selectedServiceReviews || [];
  const isFavourite = appState.favouriteIds.includes(svc.id);
  const canReport = appState.user && ['customer', 'merchant'].includes(appState.user.role);
  const isHealthcare = svc.category_slug === 'healthcare-services';
  const isHealthcareVerified = isHealthcare && svc.merchant?.healthcare_credentials_verified === true;
  const requiresHealthcareReview = isHealthcare && !isHealthcareVerified;
  const isQuote = svc.pricing_type === 'quote';
  const inquiry = appState.eventInquiry;
  const healthcareCredentialsHtml =
    isHealthcareVerified && Array.isArray(svc.merchant?.professional_credentials)
      ? `<div class="alert alert-info" style="margin-top:12px;"><strong>Verified professional credentials</strong><ul style="margin:8px 0 0;padding-left:20px;">${svc.merchant.professional_credentials
          .map(
            (credential) =>
              `<li>${escapeHtml(credential.name)}${credential.issuing_body ? ` · ${escapeHtml(credential.issuing_body)}` : ''}</li>`,
          )
          .join('')}</ul></div>`
      : '';
  const reportHtml = canReport
    ? `
      <div class="report-box">
        <button type="button" class="btn btn-secondary btn-sm" style="width:100%;" id="toggle-report-btn">
          ${appState.reportOpen ? 'Cancel Report' : 'Report Listing'}
        </button>
        <div id="report-feedback" style="margin-top: 10px;"></div>
        ${
          appState.reportOpen
            ? `
            <form id="report-listing-form" class="form-grid" style="margin-top: 10px;">
              <div class="form-field">
                <label class="form-label" for="report-reason-input">Reason for Report</label>
                <textarea
                  id="report-reason-input"
                  name="reason"
                  class="form-control"
                  minlength="5"
                  maxlength="400"
                  required
                  placeholder="Describe misleading details, pricing discrepancy, or policy concern..."
                ></textarea>
              </div>
              <button type="submit" class="btn btn-secondary btn-sm" style="color: var(--color-error);">Submit Report</button>
            </form>
            `
            : ''
        }
      </div>
    `
    : '';
  const bookingModuleHtml = isQuote
    ? `
      <aside class="booking-module">
        <div style="margin-bottom:14px;">
          <span class="price-text tabular-nums" style="font-size:1.625rem;">Packages from ${escapeHtml(formatInr(unitPrice))}</span>
          <p class="meta-line" style="margin:6px 0 0;">Final pricing depends on your event requirements. No payment is collected with this enquiry.</p>
        </div>
        <form id="event-quote-form" class="form-grid">
          <div class="form-field">
            <label class="form-label" for="event-date">Event Date</label>
            <input id="event-date" name="event_date" class="form-control tabular-nums" type="date" min="${escapeHtml(todayStr)}" required value="${escapeHtml(inquiry.event_date)}" />
          </div>
          <div class="form-field">
            <label class="form-label" for="event-location">Event Location</label>
            <input id="event-location" name="event_location" class="form-control" type="text" minlength="5" maxlength="240" required placeholder="Area, city, and venue details" value="${escapeHtml(inquiry.event_location)}" />
          </div>
          <div class="form-field">
            <label class="form-label" for="event-guest-count">Expected Guest Count</label>
            <input id="event-guest-count" name="guest_count" class="form-control tabular-nums" type="number" min="1" max="10000" step="1" required placeholder="e.g. 80" value="${escapeHtml(inquiry.guest_count)}" />
          </div>
          <div class="form-field">
            <label class="form-label" for="event-requirements">Custom Requirements (optional)</label>
            <textarea id="event-requirements" name="requirements" class="form-control" maxlength="1200" rows="4" placeholder="Share your event type, schedule, package preferences, or other details">${escapeHtml(inquiry.requirements)}</textarea>
          </div>
          ${inquiry.message ? `<div class="alert alert-success" role="status">${escapeHtml(inquiry.message)}</div>` : ''}
          ${inquiry.error ? `<div class="alert alert-error" role="alert">${escapeHtml(inquiry.error)}</div>` : ''}
          <button type="submit" class="btn btn-primary" ${inquiry.submitting ? 'disabled' : ''}>${inquiry.submitting ? 'Sending enquiry...' : 'Request a Quote'}</button>
        </form>
        <div id="detail-action-feedback"></div>
        <button type="button" class="btn btn-subtle" id="detail-fav-btn" style="width:100%;margin-top:10px;">
          ${isFavourite ? 'Saved to Favourites (Remove)' : 'Add to Favourites'}
        </button>
        ${reportHtml}
      </aside>
    `
    : `
      <aside class="booking-module">
        <div style="display:flex; align-items:baseline; justify-content:space-between; margin-bottom:14px;">
          <span class="price-text tabular-nums" style="font-size:1.625rem;">${escapeHtml(formatInr(unitPrice))}</span>
          <span class="meta-line tabular-nums">${escapeHtml(svc.duration_minutes)} mins</span>
        </div>
        ${
          isHealthcareVerified
            ? `<div class="alert alert-success" role="status">Provider healthcare credentials verified by SERVORA.</div>`
            : ''
        }
        ${
          requiresHealthcareReview
            ? `<div class="alert alert-info" role="status">Appointment requests are unavailable until this provider’s qualifications are verified by SERVORA. This is a non-emergency home-care service; for emergencies, contact local emergency services.</div>`
            : ''
        }
        <div style="margin-bottom:14px;">
          <strong style="display:block;font-size:0.875rem;margin-bottom:4px;">Operating Days</strong>
          <p class="meta-line" style="margin:0;">${escapeHtml((svc.availability_days || []).join(' · ') || 'Flexible')}</p>
        </div>
        <div class="form-field" style="margin-bottom:14px;">
          <label class="form-label" for="detail-date-input">Select Appointment Date</label>
          <input id="detail-date-input" class="form-control tabular-nums" type="date" min="${escapeHtml(todayStr)}" value="${escapeHtml(selectedDate)}" />
        </div>
        <div style="margin-bottom:16px;">
          <strong style="display:block;font-size:0.875rem;margin-bottom:8px;">Available Time Slots</strong>
          ${slotSectionHtml}
        </div>
        <div class="form-row-2" style="margin-bottom:14px;align-items:end;">
          <div class="form-field">
            <span class="form-label">Quantity</span>
            <div class="qty-stepper">
              <button type="button" id="detail-qty-minus" aria-label="Decrease quantity" ${qty <= 1 ? 'disabled' : ''}>-</button>
              <span class="tabular-nums" id="detail-qty-val">${escapeHtml(qty)}</span>
              <button type="button" id="detail-qty-plus" aria-label="Increase quantity" ${qty >= 5 ? 'disabled' : ''}>+</button>
            </div>
          </div>
          <div style="text-align:right;">
            <span class="meta-line" style="justify-content:flex-end;">Subtotal</span>
            <strong class="price-text tabular-nums">${escapeHtml(formatInr(estTotal))}</strong>
          </div>
        </div>
        <div class="form-field" style="margin-bottom:16px;">
          <label class="form-label" for="detail-instructions-input">Special Instructions (optional)</label>
          <input id="detail-instructions-input" class="form-control" type="text" maxlength="400" placeholder="e.g. Focus on kitchen & balcony" value="${escapeHtml(slotState.instructions || '')}" />
        </div>
        <div id="detail-action-feedback"></div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button type="button" class="btn btn-primary" id="detail-book-btn" ${requiresHealthcareReview ? 'disabled aria-disabled="true"' : ''}>Book Now</button>
          <button type="button" class="btn btn-secondary" id="detail-add-cart-btn" ${requiresHealthcareReview ? 'disabled aria-disabled="true"' : ''}>Add to Cart</button>
          <button type="button" class="btn btn-subtle" id="detail-fav-btn">
            ${isFavourite ? 'Saved to Favourites (Remove)' : 'Add to Favourites'}
          </button>
        </div>
        ${reportHtml}
      </aside>
    `;

  const reviewsHtml = reviews.length
    ? `<div class="review-list">
        ${reviews
          .map(
            (r) => `
          <article class="review-item">
            <div class="review-item-head">
              <strong>${escapeHtml(r.customer_name || 'Verified Customer')}</strong>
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
    : `<p style="margin: 0; color: var(--color-text-secondary); font-size: 0.9375rem;">
        No customer reviews yet. Verified reviews from completed bookings appear here.
      </p>`;

  return `
    <section class="section">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <button type="button" data-nav-btn="services">Services</button>
          <span aria-hidden="true">/</span>
          <span>${escapeHtml(svc.category_name || svc.category_slug)}</span>
          <span aria-hidden="true">/</span>
          <span>${escapeHtml(svc.title)}</span>
        </nav>

        <div class="detail-grid">
          <div>
            <div class="detail-gallery">
              ${renderImageWithFallback(heroImage, svc.image_alt || svc.title, svc.category_name || 'Service', serviceFallbackImage)}
            </div>

            <div class="meta-line" style="margin-bottom: 10px;">
              <span>${escapeHtml(svc.category_name || svc.category_slug)}</span>
              <span aria-hidden="true">&middot;</span>
              <span>${escapeHtml(svc.service_area)}</span>
              <span aria-hidden="true">&middot;</span>
              <span class="tabular-nums">${escapeHtml(ratingText)}</span>
            </div>

            <h1 class="section-title" style="margin-bottom: 14px;">${escapeHtml(svc.title)}</h1>
            <p style="margin: 0 0 28px; color: var(--color-text-secondary); line-height: 1.7;">
              ${escapeHtml(svc.description)}
            </p>

            ${
              svc.merchant
                ? `
                <div class="panel" style="margin-bottom: 24px;">
                  <div class="provider-header" style="margin-bottom: 12px;">
                    <div class="provider-avatar">
                      ${renderImageWithFallback(
                        svc.merchant.profile_image || heroImage,
                        svc.merchant.business_name,
                        svc.merchant.business_name,
                      )}
                    </div>
                    <div style="flex:1;">
                      <h2 class="service-title">${escapeHtml(svc.merchant.business_name)}</h2>
                      <p class="meta-line" style="margin: 2px 0 0;">
                        <span>${escapeHtml(svc.merchant.primary_category)}</span>
                        <span aria-hidden="true">&middot;</span>
                        <span>${escapeHtml(svc.merchant.service_area)}</span>
                      </p>
                    </div>
                    <button type="button" class="btn btn-secondary btn-sm" data-view-merchant="${escapeHtml(svc.merchant.id)}">
                      View Provider
                    </button>
                  </div>
                  <p style="margin: 0; color: var(--color-text-secondary); font-size: 0.9375rem;">
                    ${escapeHtml(svc.merchant.bio || 'Independent verified service provider on SERVORA.')}
                  </p>
                  ${healthcareCredentialsHtml}
                </div>
                `
                : ''
            }

            <div class="panel">
              <div class="panel-header" style="margin-bottom: 16px; padding-bottom: 12px;">
                <h2 class="panel-title">Customer Reviews (${escapeHtml(reviews.length)})</h2>
                <span class="meta-line tabular-nums">${escapeHtml(ratingText)}</span>
              </div>
              ${reviewsHtml}
            </div>
          </div>

          ${bookingModuleHtml}
        </div>
      </div>
    </section>
  `;
}

export function renderProvidersView() {
  const {merchants, merchantsLoading} = appState;

  return `
    <section class="section">
      <div class="container">
        <div class="section-header">
          <div>
            <h1 class="section-title">Service providers</h1>
            <p class="section-subtitle">
              Browse independent merchants offering verified services across SERVORA categories.
            </p>
          </div>
          <button type="button" class="btn btn-primary" data-auth-cta="merchant">Become a Merchant</button>
        </div>

        ${
          merchantsLoading
            ? `<div class="panel"><p style="margin:0;">Loading service providers...</p></div>`
            : merchants.length === 0
              ? `<div class="empty-state">
                  <h3>No service providers listed yet</h3>
                  <p>Register a merchant account to create your business profile and list services.</p>
                  <button type="button" class="btn btn-primary" data-auth-cta="merchant">Register as Merchant</button>
                </div>`
              : `<div class="grid-3">
                  ${merchants
                    .map(
                      (m) => `
                    <article class="provider-card">
                      <div class="provider-header">
                        <div class="provider-avatar">
                          ${renderImageWithFallback(
                            m.profile_image || '/src/assets/images/service_home_cleaning_1796378301143.jpg',
                            m.business_name,
                            m.business_name,
                          )}
                        </div>
                        <div>
                          <h2 class="service-title">${escapeHtml(m.business_name)}</h2>
                          <p class="meta-line" style="margin: 2px 0 0;">
                            <span>${escapeHtml(m.primary_category)}</span>
                          </p>
                        </div>
                      </div>
                      <p class="service-copy">${escapeHtml(m.bio || 'Independent service provider on SERVORA.')}</p>
                      <div class="meta-line tabular-nums">
                        <span>${escapeHtml(m.service_area || 'Local')}</span>
                        <span aria-hidden="true">&middot;</span>
                        <span>${escapeHtml(m.service_count)} service(s)</span>
                        ${m.rating_avg > 0 ? `<span aria-hidden="true">&middot;</span><span>${escapeHtml(m.rating_avg.toFixed(1))} rating</span>` : ''}
                      </div>
                      <div class="service-footer" style="margin-top: auto;">
                        <span class="meta-line">${m.is_verified ? 'Verified Merchant' : 'Active Merchant'}</span>
                        <button type="button" class="btn btn-subtle btn-sm" data-view-merchant="${escapeHtml(m.id)}">
                          View Services
                        </button>
                      </div>
                    </article>
                  `,
                    )
                    .join('')}
                </div>`
        }
      </div>
    </section>
  `;
}

export function renderProviderDetailView() {
  const data = appState.selectedMerchantData;
  if (!data || !data.merchant) {
    return `
      <section class="section">
        <div class="container">
          <div class="empty-state">
            <h3>Provider not found</h3>
            <p>Unable to load this merchant profile.</p>
            <button type="button" class="btn btn-primary" data-nav-btn="providers">Back to Providers</button>
          </div>
        </div>
      </section>
    `;
  }

  const {merchant, services} = data;
  return `
    <section class="section">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <button type="button" data-nav-btn="providers">Providers</button>
          <span aria-hidden="true">/</span>
          <span>${escapeHtml(merchant.business_name)}</span>
        </nav>

        <div class="panel" style="margin-bottom: 32px;">
          <div class="provider-header" style="margin-bottom: 14px;">
            <div class="provider-avatar" style="width: 72px; height: 72px;">
              ${renderImageWithFallback(
                merchant.profile_image || '/src/assets/images/service_home_cleaning_1796378301143.jpg',
                merchant.business_name,
                merchant.business_name,
              )}
            </div>
            <div>
              <h1 class="section-title" style="margin-bottom: 4px;">${escapeHtml(merchant.business_name)}</h1>
              <p class="meta-line" style="margin: 0;">
                <span>${escapeHtml(merchant.primary_category)}</span>
                <span aria-hidden="true">&middot;</span>
                <span>${escapeHtml(merchant.service_area)}</span>
                <span aria-hidden="true">&middot;</span>
                <span class="tabular-nums">${escapeHtml(services.length)} active service(s)</span>
              </p>
            </div>
          </div>
          <p style="margin: 0; color: var(--color-text-secondary); max-width: 72ch;">
            ${escapeHtml(merchant.bio || 'Independent service provider on SERVORA.')}
          </p>
        </div>

        <h2 class="section-title" style="font-size: 1.375rem; margin-bottom: 20px;">Services offered</h2>
        ${
          services.length === 0
            ? `<div class="empty-state"><h3>No active services yet</h3><p>This merchant has not published active services yet.</p></div>`
            : `<div class="grid-3">
                ${services
                  .map((svc) => {
                    const serviceCategories = appState.categories.length ? appState.categories : SERVICE_CATEGORIES;
                    const img = getServiceImage(svc, serviceCategories);
                    const fallbackImage = getServiceFallbackImage(svc, serviceCategories);
                    return `
                      <article class="service-card">
                        <div class="service-thumb">
                          ${renderImageWithFallback(img, svc.image_alt || svc.title, svc.category_name, fallbackImage)}
                        </div>
                        <div class="service-body">
                          <div class="meta-line">
                            <span>${escapeHtml(svc.category_name)}</span>
                            <span aria-hidden="true">&middot;</span>
                            <span class="tabular-nums">${escapeHtml(svc.duration_minutes)} mins</span>
                          </div>
                          <h3 class="service-title">${escapeHtml(svc.title)}</h3>
                          <p class="service-copy">${escapeHtml(svc.short_description || svc.description)}</p>
                          <div class="service-footer">
                            <span class="price-text tabular-nums">${escapeHtml(svc.price_review_required ? 'Currency review required' : svc.pricing_type === 'quote' ? `Packages from ${formatInr(svc.price)}` : formatInr(svc.price))}</span>
                            <button type="button" class="btn btn-primary btn-sm" data-view-service="${escapeHtml(svc.id)}">
                              View Details
                            </button>
                          </div>
                        </div>
                      </article>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </div>
    </section>
  `;
}
