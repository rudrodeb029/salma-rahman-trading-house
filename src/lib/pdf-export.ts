import type { CompanySetup } from '@/types/erp';

export interface PdfSummaryItem {
  label: string;
  value: string;
  subvalue?: string;
  tone?: 'default' | 'success' | 'danger';
}

export interface PdfHorizontalBarTag {
  label: string;
  tone?: 'neutral' | 'in' | 'out' | 'return' | 'damage';
}

export interface PdfHorizontalBarItem {
  label: string;
  value: number;
  valueLabel?: string;
  tags?: PdfHorizontalBarTag[];
  status?: 'healthy' | 'low' | 'out';
  color?: string;
}

export interface PdfVerticalBarItem {
  label: string;
  shortLabel?: string;
  value: number;
  valueLabel?: string;
  color?: string;
}

export interface PdfCategoryMixItem {
  label: string;
  value: number;
  pct: number;
  valueLabel?: string;
  color: string;
}

export interface PdfMiniBarColumn {
  title: string;
  badge?: string;
  items: Array<{
    label: string;
    value: number;
    valueLabel?: string;
    color?: string;
  }>;
  emptyText?: string;
}

export type PdfChartSection =
  | {
      type: 'horizontal-bars';
      title: string;
      badge?: string;
      subtitle?: string;
      items: PdfHorizontalBarItem[];
      emptyText?: string;
    }
  | {
      type: 'vertical-bars';
      title: string;
      badge?: string;
      subtitle?: string;
      items: PdfVerticalBarItem[];
      emptyText?: string;
    }
  | {
      type: 'category-mix';
      title: string;
      badge?: string;
      subtitle?: string;
      items: PdfCategoryMixItem[];
    }
  | {
      type: 'mini-bars-grid';
      columns: PdfMiniBarColumn[];
    };

export interface PdfExtraTable {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
}

export interface PdfExportOptions {
  filename: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  tableTitle?: string;
  tableSubtitle?: string;
  extraTables?: PdfExtraTable[];
  company?: CompanySetup;
  summary?: PdfSummaryItem[];
  charts?: PdfChartSection[];
  orientation?: 'portrait' | 'landscape';
  hideGeneratedBadge?: boolean;
  hideHeaderMeta?: boolean;
  footerPeriodLabel?: string;
}

const DEFAULT_COMPANY: CompanySetup = {
  name: 'Salma Rahman',
  tagline: 'Trading House',
  logoText: 'SRTH',
  logoDataUrl: '/company-logo.png',
  address: 'Shop #14-15, Noor Mansion, Islampur Road, Dhaka-1100',
  phone: '+880 1711-842910',
};

function resolveCompany(explicit?: CompanySetup): CompanySetup {
  if (explicit) return explicit;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem('srth_stock_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { company?: CompanySetup };
        if (parsed?.company?.name) return parsed.company;
      }
    } catch {
      // ignore storage read error
    }
  }
  return DEFAULT_COMPANY;
}

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isNumericColumn(header: string, colIndex: number, rows: (string | number)[][]): boolean {
  if (/(qty|quantity|stock|opening|purchased|sold|returned|damaged|units|pcs|dozen|limit|count|movement|transactions|%|in|out)/i.test(header)) {
    return true;
  }
  const sample = rows.slice(0, 6).map((r) => r[colIndex]).filter((v) => v !== '' && v !== '—' && v !== undefined);
  if (sample.length === 0) return false;
  return sample.every((v) => typeof v === 'number' || /^[+\-−]?[\d,.]+(%|\s*pcs|\s*doz|\s*units)?$/i.test(String(v).trim()));
}

function formatGeneratedTimestamp(): string {
  const now = new Date();
  return now.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function sanitizePdfFilename(filename: string): string {
  return filename
    .replace(/\.csv$/i, '')
    .replace(/\.pdf$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-');
}

const DEFAULT_HBAR_PALETTE = [
  '#1b6b50',
  '#1e3a5f',
  '#0f766e',
  '#3730a3',
  '#4d6b2a',
  '#9a5b25',
  '#334155',
  '#5b3e70',
];

function renderHorizontalBarsChart(section: Extract<PdfChartSection, { type: 'horizontal-bars' }>): string {
  const maxVal = Math.max(1, ...section.items.map((item) => Math.max(0, item.value)));
  const keepTogether = section.items.length <= 12;

  const bodyHtml =
    section.items.length === 0
      ? `<div class="chart-empty">${escapeHtml(section.emptyText || 'No data available')}</div>`
      : `<div class="hbar-list">${section.items
          .map((item, idx) => {
            const safeVal = Math.max(0, item.value);
            const widthPct = safeVal <= 0 ? 0 : Math.min(100, Math.max(4, Math.round((safeVal / maxVal) * 100)));
            const barColor =
              item.color ??
              (item.status === 'out'
                ? '#c2410c'
                : item.status === 'low'
                  ? '#d97706'
                  : (DEFAULT_HBAR_PALETTE[idx % DEFAULT_HBAR_PALETTE.length] ?? '#1b6b50'));

            const statusBadge =
              item.status === 'out'
                ? '<span class="status-pill status-out">Out of Stock</span>'
                : item.status === 'low'
                  ? '<span class="status-pill status-low">Low Stock</span>'
                  : item.status === 'healthy'
                    ? '<span class="status-pill status-healthy">Healthy</span>'
                    : '';

            const tagsHtml =
              item.tags && item.tags.length > 0
                ? `<div class="hbar-tags">${item.tags
                    .map(
                      (tag) =>
                        `<span class="hbar-tag tag-${escapeHtml(tag.tone ?? 'neutral')}">${escapeHtml(tag.label)}</span>`,
                    )
                    .join('')}</div>`
                : '';

            const valueText = item.valueLabel ?? `${item.value.toLocaleString('en-IN')} pcs`;

            return `
              <div class="hbar-row">
                <div class="hbar-meta">
                  <div class="hbar-title-group">
                    <span class="hbar-label">${escapeHtml(item.label)}</span>
                    ${statusBadge}
                  </div>
                  ${tagsHtml}
                </div>
                <div class="hbar-track-wrap">
                  <div class="hbar-track">
                    ${
                      widthPct > 0
                        ? `<div class="hbar-fill" style="width:${widthPct}%;background:${escapeHtml(barColor)};"></div>`
                        : ''
                    }
                  </div>
                  <div class="hbar-value">${escapeHtml(valueText)}</div>
                </div>
              </div>`;
          })
          .join('')}</div>`;

  return `
    <section class="chart-card ${keepTogether ? 'keep-together' : ''}">
      <div class="chart-header">
        <div>
          <h3 class="chart-title">${escapeHtml(section.title)}</h3>
          ${section.subtitle ? `<p class="chart-subtitle">${escapeHtml(section.subtitle)}</p>` : ''}
        </div>
        ${section.badge ? `<span class="chart-badge">${escapeHtml(section.badge)}</span>` : ''}
      </div>
      ${bodyHtml}
    </section>`;
}

function renderVerticalBarsChart(section: Extract<PdfChartSection, { type: 'vertical-bars' }>): string {
  if (section.items.length === 0) {
    return `
      <section class="chart-card keep-together">
        <div class="chart-header">
          <div>
            <h3 class="chart-title">${escapeHtml(section.title)}</h3>
            ${section.subtitle ? `<p class="chart-subtitle">${escapeHtml(section.subtitle)}</p>` : ''}
          </div>
          ${section.badge ? `<span class="chart-badge">${escapeHtml(section.badge)}</span>` : ''}
        </div>
        <div class="chart-empty">${escapeHtml(section.emptyText || 'No data available')}</div>
      </section>`;
  }

  const items = section.items.slice(0, 12);
  const maxVal = Math.max(1, ...items.map((item) => Math.max(0, item.value)));
  const svgWidth = 680;
  const svgHeight = 168;
  const padLeft = 18;
  const padRight = 18;
  const padTop = 22;
  const padBottom = 42;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const slotW = plotW / items.length;
  const barW = Math.min(44, Math.max(16, Math.floor(slotW * 0.56)));

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const y = Math.round(padTop + plotH * (1 - ratio));
      return `<line x1="${padLeft}" y1="${y}" x2="${svgWidth - padRight}" y2="${y}" stroke="${ratio === 0 ? '#cbd0c6' : '#eaede6'}" stroke-width="${ratio === 0 ? 1.2 : 1}" ${ratio === 0 ? '' : 'stroke-dasharray="3 3"'} />`;
    })
    .join('');

  const barsSvg = items
    .map((item, idx) => {
      const safeVal = Math.max(0, item.value);
      const barH = safeVal <= 0 ? 4 : Math.max(8, Math.round((safeVal / maxVal) * plotH));
      const cx = padLeft + slotW * idx + slotW / 2;
      const x = Math.round(cx - barW / 2);
      const y = Math.round(padTop + plotH - barH);
      const fill = item.color ?? (idx === 0 ? '#9ccf32' : idx < 3 ? '#1f211d' : '#7b847d');
      const valText = item.valueLabel ?? item.value.toLocaleString('en-IN');
      const shortLbl = item.shortLabel ?? item.label.slice(0, 10);
      const fullLbl = item.label.length > 13 ? `${item.label.slice(0, 12)}…` : item.label;

      return `
        <g>
          <text x="${cx}" y="${Math.max(12, y - 5)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1a1c19">${escapeHtml(valText)}</text>
          <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="4" ry="4" fill="${escapeHtml(fill)}" />
          <text x="${cx}" y="${padTop + plotH + 15}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#2a2c28">${escapeHtml(shortLbl)}</text>
          <text x="${cx}" y="${padTop + plotH + 28}" text-anchor="middle" font-size="8" fill="#6b6f68">${escapeHtml(fullLbl)}</text>
        </g>`;
    })
    .join('');

  return `
    <section class="chart-card keep-together">
      <div class="chart-header">
        <div>
          <h3 class="chart-title">${escapeHtml(section.title)}</h3>
          ${section.subtitle ? `<p class="chart-subtitle">${escapeHtml(section.subtitle)}</p>` : ''}
        </div>
        ${section.badge ? `<span class="chart-badge">${escapeHtml(section.badge)}</span>` : ''}
      </div>
      <div class="vbar-svg-wrap">
        <svg viewBox="0 0 ${svgWidth} ${svgHeight}" width="100%" height="168" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(section.title)}">
          ${gridLines}
          ${barsSvg}
        </svg>
      </div>
    </section>`;
}

function renderCategoryMixChart(section: Extract<PdfChartSection, { type: 'category-mix' }>): string {
  const totalVal = section.items.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const segmentsHtml =
    totalVal <= 0
      ? '<div class="mix-segment-empty">No stock in hand</div>'
      : section.items
          .filter((item) => item.value > 0)
          .map((item) => {
            const widthPct = Math.max(2, (item.value / totalVal) * 100);
            const showInside = widthPct >= 14;
            return `<div class="mix-segment" style="width:${widthPct.toFixed(2)}%;background:${escapeHtml(item.color)};">${
              showInside ? `<span>${escapeHtml(item.label)} ${item.pct}%</span>` : ''
            }</div>`;
          })
          .join('');

  const legendHtml = section.items
    .map(
      (item) => `
      <div class="mix-legend-item">
        <span class="mix-dot" style="background:${escapeHtml(item.color)};"></span>
        <div class="mix-legend-text">
          <div class="mix-legend-name">${escapeHtml(item.label)}</div>
          <div class="mix-legend-sub">${escapeHtml(item.valueLabel ?? `${item.value.toLocaleString('en-IN')} pcs`)}</div>
        </div>
        <div class="mix-legend-pct">${item.pct}%</div>
      </div>`,
    )
    .join('');

  return `
    <section class="chart-card keep-together">
      <div class="chart-header">
        <div>
          <h3 class="chart-title">${escapeHtml(section.title)}</h3>
          ${section.subtitle ? `<p class="chart-subtitle">${escapeHtml(section.subtitle)}</p>` : ''}
        </div>
        ${section.badge ? `<span class="chart-badge">${escapeHtml(section.badge)}</span>` : ''}
      </div>
      <div class="mix-bar">${segmentsHtml}</div>
      <div class="mix-legend">${legendHtml}</div>
    </section>`;
}

function renderMiniBarsGrid(section: Extract<PdfChartSection, { type: 'mini-bars-grid' }>): string {
  const colsHtml = section.columns
    .map((col) => {
      const maxVal = Math.max(1, ...col.items.map((i) => Math.max(0, i.value)));
      const nonZeroOrTop = col.items.slice(0, 6);
      const rowsHtml =
        nonZeroOrTop.length === 0
          ? `<div class="chart-empty compact">${escapeHtml(col.emptyText || 'No records')}</div>`
          : `<div class="mini-bar-list">${nonZeroOrTop
              .map((item, idx) => {
                const safeVal = Math.max(0, item.value);
                const widthPct = safeVal <= 0 ? 0 : Math.min(100, Math.max(6, Math.round((safeVal / maxVal) * 100)));
                const fill = item.color ?? (DEFAULT_HBAR_PALETTE[idx % DEFAULT_HBAR_PALETTE.length] ?? '#1b6b50');
                const valText = item.valueLabel ?? `${item.value.toLocaleString('en-IN')} pcs`;
                return `
                  <div class="mini-bar-row">
                    <div class="mini-bar-top">
                      <span class="mini-bar-label">${escapeHtml(item.label)}</span>
                      <span class="mini-bar-val">${escapeHtml(valText)}</span>
                    </div>
                    <div class="mini-bar-track">
                      ${
                        widthPct > 0
                          ? `<div class="mini-bar-fill" style="width:${widthPct}%;background:${escapeHtml(fill)};"></div>`
                          : ''
                      }
                    </div>
                  </div>`;
              })
              .join('')}</div>`;

      return `
        <div class="chart-card mini-card keep-together">
          <div class="chart-header compact">
            <h3 class="chart-title">${escapeHtml(col.title)}</h3>
            ${col.badge ? `<span class="chart-badge">${escapeHtml(col.badge)}</span>` : ''}
          </div>
          ${rowsHtml}
        </div>`;
    })
    .join('');

  return `<div class="mini-grid" style="grid-template-columns:repeat(${Math.max(1, section.columns.length)}, minmax(0, 1fr));">${colsHtml}</div>`;
}

function renderChartsHtml(charts?: PdfChartSection[]): string {
  if (!charts || charts.length === 0) return '';
  const rendered = charts
    .map((section) => {
      switch (section.type) {
        case 'horizontal-bars':
          return renderHorizontalBarsChart(section);
        case 'vertical-bars':
          return renderVerticalBarsChart(section);
        case 'category-mix':
          return renderCategoryMixChart(section);
        case 'mini-bars-grid':
          return renderMiniBarsGrid(section);
        default:
          return '';
      }
    })
    .join('');
  return `<div class="charts-stack">${rendered}</div>`;
}

/**
 * Generates a professional, branded A4 PDF document with company logo letterhead,
 * repeating diagonal company logo + name watermark on every page, formatted data table,
 * and signatory footer via a popup-safe hidden print iframe (SSR-safe).
 */
export function exportToPDF(options: PdfExportOptions): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const company = resolveCompany(options.company);
  const orientation =
    options.orientation ?? (options.headers.length >= 7 ? 'landscape' : 'portrait');
  const pageMinHeight = orientation === 'landscape' ? 'calc(210mm - 1mm)' : 'calc(297mm - 1mm)';
  const cleanTitle = sanitizePdfFilename(options.filename);
  const generatedAt = formatGeneratedTimestamp();

  const rightAlignFlags = options.headers.map((h, idx) =>
    isNumericColumn(h, idx, options.rows),
  );

  const logoMarkup = company.logoDataUrl
    ? `<img src="${escapeHtml(company.logoDataUrl)}" alt="${escapeHtml(company.name)}" class="brand-logo-img" />`
    : `<div class="brand-logo-badge">${escapeHtml(company.logoText || company.name.slice(0, 2).toUpperCase())}</div>`;

  const watermarkLogoMarkup = company.logoDataUrl
    ? `<img src="${escapeHtml(company.logoDataUrl)}" alt="" class="wm-logo-img" />`
    : `<div class="wm-logo-badge">${escapeHtml(company.logoText || company.name.slice(0, 2).toUpperCase())}</div>`;

  const summaryHtml =
    options.summary && options.summary.length > 0
      ? `<div class="summary-grid">${options.summary
          .map(
            (s) => `
          <div class="summary-card">
            <div class="summary-label">${escapeHtml(s.label)}</div>
            <div class="summary-value ${s.tone === 'success' ? 'tone-success' : s.tone === 'danger' ? 'tone-danger' : ''}">${escapeHtml(s.value)}</div>
            ${s.subvalue ? `<div class="summary-sub">${escapeHtml(s.subvalue)}</div>` : ''}
          </div>`,
          )
          .join('')}</div>`
      : '';

  const chartsHtml = renderChartsHtml(options.charts);

  const tableHeadingHtml = options.tableTitle
    ? `<div class="table-section-head">
        <div>
          <h3 class="chart-title">${escapeHtml(options.tableTitle)}</h3>
          ${options.tableSubtitle ? `<p class="chart-subtitle">${escapeHtml(options.tableSubtitle)}</p>` : ''}
        </div>
      </div>`
    : '';

  const theadHtml = `<tr>${options.headers
    .map(
      (h, idx) =>
        `<th class="${rightAlignFlags[idx] ? 'num' : ''}">${escapeHtml(h)}</th>`,
    )
    .join('')}</tr>`;

  const tbodyHtml =
    options.rows.length > 0
      ? options.rows
          .map(
            (row) =>
              `<tr>${row
                .map((cell, idx) => {
                  const text = cell === '' || cell === null || cell === undefined ? '—' : String(cell);
                  return `<td class="${rightAlignFlags[idx] ? 'num' : ''}">${escapeHtml(text)}</td>`;
                })
                .join('')}</tr>`,
          )
          .join('')
      : `<tr><td colspan="${Math.max(1, options.headers.length)}" class="empty-row">No records available for this report.</td></tr>`;

  const extraTablesHtml = (options.extraTables ?? [])
    .map((extra) => {
      const extraAlign = extra.headers.map((h, idx) => isNumericColumn(h, idx, extra.rows));
      const extraHead = `<tr>${extra.headers
        .map((h, idx) => `<th class="${extraAlign[idx] ? 'num' : ''}">${escapeHtml(h)}</th>`)
        .join('')}</tr>`;
      const extraBody =
        extra.rows.length > 0
          ? extra.rows
              .map(
                (row) =>
                  `<tr>${row
                    .map((cell, idx) => {
                      const text =
                        cell === '' || cell === null || cell === undefined ? '—' : String(cell);
                      return `<td class="${extraAlign[idx] ? 'num' : ''}">${escapeHtml(text)}</td>`;
                    })
                    .join('')}</tr>`,
              )
              .join('')
          : `<tr><td colspan="${Math.max(1, extra.headers.length)}" class="empty-row">No records available for this section.</td></tr>`;
      return `<div style="margin-top: 16px;">
        <div class="table-section-head">
          <div>
            <h3 class="chart-title">${escapeHtml(extra.title)}</h3>
            ${extra.subtitle ? `<p class="chart-subtitle">${escapeHtml(extra.subtitle)}</p>` : ''}
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>${extraHead}</thead>
            <tbody>${extraBody}</tbody>
          </table>
        </div>
      </div>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title></title>
  <style>
    @page {
      size: A4 ${orientation};
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      font-family: "Geist", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Bengali", Arial, sans-serif;
      color: #1a1c19;
      background: #ffffff;
      font-size: 10.5px;
      line-height: 1.45;
    }
    @media print {
      html, body {
        margin: 0;
        padding: 0;
      }
    }

    /* Repeating diagonal company logo & name watermark on every printed PDF page */
    .watermark {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      z-index: 0;
      overflow: hidden;
    }
    .watermark-inner {
      transform: rotate(-28deg);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      opacity: 0.065;
      text-align: center;
      user-select: none;
    }
    .wm-logo-img {
      width: 110px;
      height: 110px;
      object-fit: contain;
      border-radius: 18px;
      filter: grayscale(100%);
    }
    .wm-logo-badge {
      width: 96px;
      height: 96px;
      border-radius: 22px;
      border: 4px solid #1a1c19;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 38px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #1a1c19;
    }
    .wm-company-name {
      font-size: 40px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #1a1c19;
      white-space: nowrap;
    }
    .wm-tagline {
      font-size: 14px;
      font-weight: 600;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: #1a1c19;
    }

    /* Foreground document wrapper */
    .doc {
      position: relative;
      z-index: 1;
      width: 100%;
      display: flex;
      flex-direction: column;
      min-height: ${pageMinHeight};
      padding: 14mm 12mm 14mm 12mm;
    }

    /* Executive Letterhead */
    .letterhead {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 20px;
      padding-bottom: 12px;
      border-bottom: 2px solid #1f211d;
      position: relative;
    }
    .letterhead::after {
      content: "";
      position: absolute;
      left: 0;
      bottom: -2px;
      width: 96px;
      height: 3px;
      background: #b7e34a;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-logo-img {
      width: 48px;
      height: 48px;
      object-fit: contain;
      background: transparent;
      border: none;
      box-shadow: none;
    }
    .brand-logo-badge {
      width: 48px;
      height: 48px;
      border-radius: 10px;
      background: #1f211d;
      color: #c5f055;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .company-name {
      font-size: 18px;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin: 0;
      color: #1a1c19;
    }
    .company-tagline {
      font-size: 10px;
      font-weight: 600;
      color: #555952;
      margin: 1px 0 3px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
    .company-contact {
      font-size: 9.5px;
      color: #6b6f68;
      margin: 0;
    }

    .doc-meta {
      text-align: right;
      min-width: 210px;
    }
    .doc-title {
      font-size: 14px;
      font-weight: 700;
      color: #1a1c19;
      margin: 0;
    }
    .doc-subtitle {
      font-size: 10px;
      color: #555952;
      margin: 2px 0 6px;
    }
    .meta-pills {
      display: inline-flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 6px;
      font-size: 9px;
      color: #4b4f48;
    }
    .meta-pill {
      background: #f4f5f0;
      border: 1px solid #e3e5dd;
      border-radius: 5px;
      padding: 2px 7px;
      font-weight: 500;
    }

    /* Optional Summary KPI Strip */
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
      gap: 8px;
      margin-top: 12px;
    }
    .summary-card {
      border: 1px solid #e4e5df;
      border-radius: 8px;
      padding: 8px 10px;
      background: #fafaf7;
    }
    .summary-label {
      font-size: 8.5px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #6b6f68;
      font-weight: 600;
    }
    .summary-value {
      font-size: 13px;
      font-weight: 700;
      margin-top: 2px;
      color: #1a1c19;
      font-variant-numeric: tabular-nums;
    }
    .summary-sub {
      font-size: 8.5px;
      color: #6b6f68;
      margin-top: 2px;
      font-variant-numeric: tabular-nums;
    }
    .tone-success { color: #1b7f46; }
    .tone-danger { color: #b84a27; }

    /* Graphical Chart Sections */
    .charts-stack {
      margin-top: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .chart-card {
      border: 1px solid #e2e4dc;
      border-radius: 10px;
      padding: 10px 12px;
      background: #ffffff;
    }
    .keep-together {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .chart-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 8px;
      padding-bottom: 6px;
      border-bottom: 1px solid #eef0e9;
    }
    .chart-header.compact {
      margin-bottom: 6px;
      padding-bottom: 4px;
    }
    .chart-title {
      margin: 0;
      font-size: 11px;
      font-weight: 700;
      color: #1a1c19;
      letter-spacing: -0.01em;
    }
    .chart-subtitle {
      margin: 1px 0 0;
      font-size: 8.5px;
      color: #6b6f68;
    }
    .chart-badge {
      background: #eef7d6;
      border: 1px solid #d7e9a8;
      color: #243810;
      border-radius: 999px;
      padding: 2px 8px;
      font-size: 8.8px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .chart-empty {
      padding: 14px;
      text-align: center;
      font-size: 9.5px;
      color: #6b6f68;
      background: #f8f9f5;
      border-radius: 7px;
      font-style: italic;
    }
    .chart-empty.compact {
      padding: 10px 8px;
      font-size: 8.5px;
    }

    /* Horizontal Product Quantity Bars */
    .hbar-list {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .hbar-row {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .hbar-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 3px;
    }
    .hbar-title-group {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .hbar-label {
      font-size: 9.5px;
      font-weight: 600;
      color: #1a1c19;
    }
    .status-pill {
      font-size: 7.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 1px 5px;
      border-radius: 4px;
      white-space: nowrap;
    }
    .status-healthy {
      background: #e7f6ed;
      color: #166534;
    }
    .status-low {
      background: #fef3c7;
      color: #b45309;
    }
    .status-out {
      background: #fee2e2;
      color: #b91c1c;
    }
    .hbar-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      justify-content: flex-end;
    }
    .hbar-tag {
      font-size: 7.8px;
      font-weight: 600;
      padding: 1px 5px;
      border-radius: 4px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .tag-neutral { background: #f3f4ef; color: #4b4f48; }
    .tag-in { background: #e8f5ee; color: #166534; }
    .tag-out { background: #eef2ff; color: #3730a3; }
    .tag-return { background: #ecfeff; color: #0e7490; }
    .tag-damage { background: #ffedd5; color: #c2410c; }
    .hbar-track-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .hbar-track {
      flex: 1;
      height: 12px;
      border-radius: 5px;
      background: #eef0ea;
      overflow: hidden;
    }
    .hbar-fill {
      height: 100%;
      border-radius: 5px;
    }
    .hbar-value {
      min-width: 58px;
      text-align: right;
      font-size: 9.5px;
      font-weight: 700;
      color: #1a1c19;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    /* Vertical Bar Chart SVG */
    .vbar-svg-wrap {
      width: 100%;
      overflow: hidden;
    }

    /* Category Mix Segmented Bar */
    .mix-bar {
      display: flex;
      height: 20px;
      border-radius: 6px;
      overflow: hidden;
      background: #eef0ea;
      gap: 2px;
    }
    .mix-segment {
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #ffffff;
      font-size: 8.5px;
      font-weight: 700;
      white-space: nowrap;
      overflow: hidden;
      padding: 0 4px;
    }
    .mix-segment-empty {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 8.5px;
      color: #6b6f68;
    }
    .mix-legend {
      margin-top: 8px;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }
    .mix-legend-item {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 5px 8px;
      border-radius: 7px;
      background: #f9faf6;
      border: 1px solid #eceee7;
    }
    .mix-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .mix-legend-text {
      min-width: 0;
      flex: 1;
    }
    .mix-legend-name {
      font-size: 9.5px;
      font-weight: 600;
      color: #1a1c19;
    }
    .mix-legend-sub {
      font-size: 8.5px;
      color: #6b6f68;
      font-variant-numeric: tabular-nums;
    }
    .mix-legend-pct {
      font-size: 10.5px;
      font-weight: 700;
      color: #1a1c19;
      font-variant-numeric: tabular-nums;
    }

    /* Mini 3-Column Breakdown Grid */
    .mini-grid {
      display: grid;
      gap: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .mini-card {
      padding: 8px 10px;
    }
    .mini-bar-list {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .mini-bar-top {
      display: flex;
      justify-content: space-between;
      gap: 6px;
      font-size: 8.5px;
      margin-bottom: 2px;
    }
    .mini-bar-label {
      font-weight: 600;
      color: #242622;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .mini-bar-val {
      font-weight: 700;
      color: #1a1c19;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .mini-bar-track {
      height: 7px;
      border-radius: 4px;
      background: #eef0ea;
      overflow: hidden;
    }
    .mini-bar-fill {
      height: 100%;
      border-radius: 4px;
    }

    /* Table Section Header */
    .table-section-head {
      margin-top: 14px;
      margin-bottom: 6px;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      break-after: avoid;
      page-break-after: avoid;
    }

    /* Professional Table */
    .table-wrap {
      margin-top: 12px;
    }
    .table-section-head + .table-wrap {
      margin-top: 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.5px;
    }
    thead {
      display: table-header-group;
    }
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    th {
      background: #1f211d;
      color: #ffffff;
      font-weight: 600;
      text-align: left;
      padding: 7px 8px;
      font-size: 8.8px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border-bottom: 2px solid #b7e34a;
      white-space: nowrap;
    }
    td {
      padding: 6px 8px;
      border-bottom: 1px solid #e7e8e2;
      color: #242622;
      vertical-align: top;
    }
    tbody tr:nth-child(even) td {
      background: rgba(246, 247, 242, 0.72);
    }
    th.num, td.num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .empty-row {
      text-align: center;
      padding: 20px;
      color: #6b6f68;
      font-style: italic;
    }

    /* Signatory & Document Footer */
    .page-bottom {
      margin-top: auto;
      padding-top: 24px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .signatures {
      margin-top: 0;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 28px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sig-box {
      padding-top: 26px;
      border-top: 1px solid #b8bbb3;
      text-align: center;
    }
    .sig-title {
      font-size: 9.5px;
      font-weight: 600;
      color: #2a2c28;
    }
    .sig-sub {
      font-size: 8.5px;
      color: #6b6f68;
      margin-top: 2px;
    }

    .doc-footer {
      margin-top: 18px;
      padding-top: 8px;
      border-top: 1px solid #e4e5df;
      display: flex;
      justify-content: space-between;
      font-size: 8.5px;
      color: #777b74;
    }
  </style>
</head>
<body>
  <div class="watermark" aria-hidden="true">
    <div class="watermark-inner">
      ${watermarkLogoMarkup}
      <div class="wm-company-name">${escapeHtml(company.name)}</div>
      ${company.tagline ? `<div class="wm-tagline">${escapeHtml(company.tagline)}</div>` : ''}
    </div>
  </div>

  <div class="doc">
    <header class="letterhead">
      <div class="brand">
        ${logoMarkup}
        <div>
          <h1 class="company-name">${escapeHtml(company.name)}</h1>
          ${company.tagline ? `<p class="company-tagline">${escapeHtml(company.tagline)}</p>` : ''}
          <p class="company-contact">${escapeHtml(company.address)}${company.phone ? ` &bull; ${escapeHtml(company.phone)}` : ''}</p>
        </div>
      </div>
      ${
        options.hideHeaderMeta
          ? ''
          : `<div class="doc-meta">
        <h2 class="doc-title">${escapeHtml(options.title)}</h2>
        ${options.subtitle ? `<p class="doc-subtitle">${escapeHtml(options.subtitle)}</p>` : ''}
        ${
          options.hideGeneratedBadge
            ? ''
            : `<div class="meta-pills">
          <span class="meta-pill">Generated ${escapeHtml(generatedAt)}</span>
        </div>`
        }
      </div>`
      }
    </header>

    ${summaryHtml}

    ${chartsHtml}

    ${tableHeadingHtml}
    <div class="table-wrap">
      <table>
        <thead>${theadHtml}</thead>
        <tbody>${tbodyHtml}</tbody>
      </table>
    </div>

    ${extraTablesHtml}

    <div class="page-bottom">
      <div class="signatures">
        <div class="sig-box">
          <div class="sig-title">Prepared By</div>
          <div class="sig-sub">Inventory / Operations</div>
        </div>
        <div class="sig-box">
          <div class="sig-title">Checked By</div>
          <div class="sig-sub">Branch Manager</div>
        </div>
        <div class="sig-box">
          <div class="sig-title">Authorized Signatory</div>
          <div class="sig-sub">${escapeHtml(company.name)}</div>
        </div>
      </div>

      <footer class="doc-footer">
        <span>${escapeHtml(company.name)} &mdash; Official Inventory &amp; Stock Report</span>
        <span>${options.footerPeriodLabel ? `Report Period: ${escapeHtml(options.footerPeriodLabel)} &nbsp;&bull;&nbsp; ` : ''}Printed ${escapeHtml(generatedAt)}</span>
      </footer>
    </div>
  </div>
</body>
</html>`;

  // Use a hidden iframe so browser popup blockers never block the PDF dialog
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!iframeDoc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  const previousTitle = document.title;
  const triggerPrint = () => {
    try {
      document.title = cleanTitle;
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        document.title = previousTitle;
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    }
  };

  // Wait for any embedded logo image to finish loading before opening Save-as-PDF dialog
  const images = Array.from(iframeDoc.images);
  if (images.length === 0) {
    setTimeout(triggerPrint, 120);
  } else {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      setTimeout(triggerPrint, 120);
    };
    Promise.all(
      images.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.onload = () => resolve();
              img.onerror = () => resolve();
            }),
      ),
    ).then(finish);
    setTimeout(finish, 800);
  }
}
