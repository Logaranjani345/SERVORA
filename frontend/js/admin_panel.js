import {escapeHtml, formatHistoricalAmount, formatInr} from './ui.js';

export function renderAdminTabPanel(tab, adminData, loading, error) {
  if (loading && !adminData) {
    return `
      <div class="panel">
        <div class="panel-header">
          <h1 class="panel-title">Admin Workspace</h1>
        </div>
        <div class="alert alert-info" style="margin-bottom:0;">Loading platform moderation data...</div>
      </div>
    `;
  }

  if (error) {
    return `
      <div class="panel">
        <div class="panel-header">
          <h1 class="panel-title">Admin Workspace</h1>
          <button type="button" class="btn btn-secondary btn-sm" id="refresh-admin-btn">Retry</button>
        </div>
        <div class="alert alert-error" style="margin-bottom:0;">${escapeHtml(error)}</div>
      </div>
    `;
  }

  if (!adminData) {
    return `
      <div class="panel">
        <div class="panel-header">
          <h1 class="panel-title">Admin Workspace</h1>
          <button type="button" class="btn btn-secondary btn-sm" id="refresh-admin-btn">Load Data</button>
        </div>
      </div>
    `;
  }

  const {stats = {}, database = {}, users = [], categories = [], services = [], bookings = [], reports = []} = adminData;

  if (tab === 'users') {
    const rowsHtml = users.length
      ? users
          .map(
            (u) => `
          <tr>
            <td>${escapeHtml(u.full_name)}</td>
            <td>${escapeHtml(u.email)}</td>
            <td style="text-transform: capitalize;">${escapeHtml(u.role)}</td>
            <td>${escapeHtml(u.merchant_profile?.business_name || u.city || '—')}</td>
            <td>${u.is_active ? 'Active' : 'Deactivated'}</td>
            <td class="mono">${escapeHtml((u.created_at || '').slice(0, 10))}</td>
            <td>
              ${
                u.role === 'admin'
                  ? `<span class="meta-line">Protected</span>`
                  : `<button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      data-admin-user-toggle="${escapeHtml(u.id)}"
                      data-next-active="${u.is_active ? 'false' : 'true'}"
                    >
                      ${u.is_active ? 'Deactivate' : 'Activate'}
                    </button>`
              }
            </td>
          </tr>
        `,
          )
          .join('')
      : `<tr><td colspan="7" style="text-align:center; color: var(--color-text-muted);">No accounts registered yet.</td></tr>`;

    return `
      <div class="panel">
        <div class="panel-header">
          <div>
            <h1 class="panel-title">Registered Accounts (${escapeHtml(users.length)})</h1>
            <p style="margin: 4px 0 0; color: var(--color-text-secondary); font-size: 0.9375rem;">
              Review customer and merchant accounts and suspend or reactivate access.
            </p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="refresh-admin-btn">Refresh</button>
        </div>
        <div id="admin-panel-feedback"></div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Business / Area</th>
                <th>Status</th>
                <th>Joined</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  if (tab === 'categories') {
    const catRows = categories.length
      ? categories
          .map(
            (c) => `
          <tr>
            <td>${escapeHtml(c.name)}</td>
            <td class="mono">${escapeHtml(c.slug)}</td>
            <td class="tabular-nums">${escapeHtml(c.service_count ?? 0)}</td>
            <td>${c.is_active ? 'Active' : 'Inactive'}</td>
            <td>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                data-admin-cat-toggle="${escapeHtml(c.id)}"
                data-next-active="${c.is_active ? 'false' : 'true'}"
              >
                ${c.is_active ? 'Deactivate' : 'Activate'}
              </button>
            </td>
          </tr>
        `,
          )
          .join('')
      : `<tr><td colspan="5" style="text-align:center; color: var(--color-text-muted);">No categories found.</td></tr>`;

    return `
      <div class="panel">
        <div class="panel-header">
          <div>
            <h1 class="panel-title">Service Categories (${escapeHtml(categories.length)})</h1>
            <p style="margin: 4px 0 0; color: var(--color-text-secondary); font-size: 0.9375rem;">
              Add new marketplace categories or toggle visibility across customer search and merchant forms.
            </p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="refresh-admin-btn">Refresh</button>
        </div>
        <div id="admin-panel-feedback"></div>
        <form id="admin-create-category-form" class="admin-inline-form">
          <div class="form-field" style="flex: 1 1 180px;">
            <label class="form-label" for="admin-cat-name">Category Name</label>
            <input id="admin-cat-name" name="name" class="form-control" type="text" required minlength="3" maxlength="80" placeholder="e.g. Landscaping" />
          </div>
          <div class="form-field" style="flex: 2 1 240px;">
            <label class="form-label" for="admin-cat-desc">Description</label>
            <input id="admin-cat-desc" name="description" class="form-control" type="text" maxlength="200" placeholder="Lawn care, pruning, and garden upkeep" />
          </div>
          <div class="form-field" style="min-width: 140px;">
            <label class="form-label" for="admin-cat-icon">Icon Style</label>
            <select id="admin-cat-icon" name="icon" class="form-control">
              <option value="sparkles">Sparkles</option>
              <option value="home">Home</option>
              <option value="wrench">Wrench</option>
              <option value="bolt">Bolt</option>
              <option value="tools">Tools</option>
              <option value="brush">Brush</option>
              <option value="truck">Truck</option>
              <option value="cpu">Tech</option>
              <option value="chat">Consultation</option>
            </select>
          </div>
          <button type="submit" class="btn btn-primary btn-sm">Add Category</button>
        </form>

        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Slug</th>
                <th>Services</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>${catRows}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  if (tab === 'services') {
    const reportRows = reports.length
      ? reports
          .map(
            (r) => `
          <tr>
            <td>${escapeHtml(r.service_title || 'Unknown Service')}</td>
            <td>${escapeHtml(r.reporter_name || 'User')}</td>
            <td style="white-space: normal; min-width: 220px;">${escapeHtml(r.reason)}</td>
            <td style="text-transform: capitalize;">${escapeHtml(r.status)}</td>
            <td>
              ${
                r.status === 'open'
                  ? `<div class="admin-action-group">
                      <button
                        type="button"
                        class="btn btn-primary btn-sm"
                        data-admin-report-action="${escapeHtml(r.id)}:resolved:true"
                      >
                        Resolve &amp; Deactivate Listing
                      </button>
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        data-admin-report-action="${escapeHtml(r.id)}:dismissed:false"
                      >
                        Dismiss
                      </button>
                    </div>`
                  : `<span class="meta-line">${escapeHtml(r.admin_note || `Closed (${r.status})`)}</span>`
              }
            </td>
          </tr>
        `,
          )
          .join('')
      : `<tr><td colspan="5" style="text-align:center; color: var(--color-text-muted);">No listing reports submitted.</td></tr>`;

    const svcRows = services.length
      ? services
          .map(
            (s) => `
          <tr>
            <td>${escapeHtml(s.title)}</td>
            <td>${escapeHtml(s.merchant?.business_name || 'Merchant')}</td>
            <td>${escapeHtml(s.category_name || s.category_slug)}</td>
            <td class="tabular-nums">${escapeHtml(s.price_review_required ? 'Currency review required' : formatInr(s.price))}</td>
            <td class="tabular-nums">${s.review_count > 0 ? `${s.rating_avg.toFixed(1)} (${s.review_count})` : '—'}</td>
            <td>${s.is_active ? 'Active' : 'Inactive'}</td>
            <td>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                data-admin-svc-toggle="${escapeHtml(s.id)}"
                data-next-active="${s.is_active ? 'false' : 'true'}"
              >
                ${s.is_active ? 'Deactivate' : 'Activate'}
              </button>
            </td>
          </tr>
        `,
          )
          .join('')
      : `<tr><td colspan="7" style="text-align:center; color: var(--color-text-muted);">No services listed yet.</td></tr>`;

    return `
      <div class="panel">
        <div class="panel-header">
          <div>
            <h1 class="panel-title">Reported Listings Moderation (${escapeHtml(reports.length)})</h1>
            <p style="margin: 4px 0 0; color: var(--color-text-secondary); font-size: 0.9375rem;">
              Review customer and merchant listing reports and deactivate non-compliant listings.
            </p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="refresh-admin-btn">Refresh</button>
        </div>
        <div id="admin-panel-feedback"></div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Service</th>
                <th>Reporter</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Moderation Action</th>
              </tr>
            </thead>
            <tbody>${reportRows}</tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h2 class="panel-title">All Service Listings (${escapeHtml(services.length)})</h2>
        </div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Service Title</th>
                <th>Merchant</th>
                <th>Category</th>
                <th>Price</th>
                <th>Rating</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>${svcRows}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  // Default: 'overview'
  const bookingRows = bookings.length
    ? bookings
        .map(
          (b) => `
        <tr>
          <td class="mono">${escapeHtml(b.booking_reference)}</td>
          <td>${escapeHtml(b.service_title)}</td>
          <td>${escapeHtml(b.merchant_name)}</td>
          <td>${escapeHtml(b.customer?.full_name || 'Customer')}</td>
          <td class="tabular-nums">${escapeHtml(b.appointment_date)} ${escapeHtml(b.appointment_time)}</td>
          <td style="text-transform: capitalize;">${escapeHtml(b.booking_status)}</td>
          <td class="tabular-nums">${escapeHtml(formatHistoricalAmount(b.total_amount, b.currency_review_required))}</td>
        </tr>
      `,
        )
        .join('')
    : `<tr><td colspan="7" style="text-align:center; color: var(--color-text-muted);">No platform bookings yet.</td></tr>`;

  return `
    <div class="metrics-grid">
      <div class="metric-tile">
        <span class="metric-label">Total Accounts</span>
        <span class="metric-value">${escapeHtml(stats.total_users ?? 0)}</span>
        <span class="meta-line" style="margin-top: 4px;">${escapeHtml(stats.customers ?? 0)} customers &middot; ${escapeHtml(stats.merchants ?? 0)} merchants</span>
      </div>
      <div class="metric-tile">
        <span class="metric-label">Active Services</span>
        <span class="metric-value">${escapeHtml(stats.active_services ?? 0)}</span>
        <span class="meta-line" style="margin-top: 4px;">${escapeHtml(stats.total_services ?? 0)} total listed</span>
      </div>
      <div class="metric-tile">
        <span class="metric-label">Platform Bookings</span>
        <span class="metric-value">${escapeHtml(stats.total_bookings ?? 0)}</span>
        <span class="meta-line" style="margin-top: 4px;">${escapeHtml(stats.total_categories ?? 0)} categories</span>
      </div>
      <div class="metric-tile">
        <span class="metric-label">Open Reports</span>
        <span class="metric-value">${escapeHtml(stats.open_reports ?? 0)}</span>
        <span class="meta-line" style="margin-top: 4px;">DB: ${escapeHtml(database.mode || 'connected')}</span>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header">
        <div>
          <h1 class="panel-title">Recent Platform Bookings</h1>
          <p style="margin: 4px 0 0; color: var(--color-text-secondary); font-size: 0.9375rem;">
            Live booking activity across customers and independent merchants.
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="refresh-admin-btn">Refresh Data</button>
      </div>
      <div id="admin-panel-feedback"></div>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Reference</th>
              <th>Service</th>
              <th>Merchant</th>
              <th>Customer</th>
              <th>Appointment</th>
              <th>Status</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>${bookingRows}</tbody>
        </table>
      </div>
    </div>
  `;
}
