const numberFormat = new Intl.NumberFormat('ko-KR');
const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const SVG_NS = 'http://www.w3.org/2000/svg';

function formatEok(amountKrw) {
  return `${(amountKrw / 1e8).toFixed(2)}억`;
}

function formatPercent(part, total) {
  return `${((part / total) * 100).toFixed(1)}%`;
}

function connectTabs(list, onChange) {
  if (!list) return null;
  const tabs = $$('[role="tab"]', list);
  const select = (tab, focus = false) => {
    tabs.forEach((item) => {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
    });
    onChange(tab);
    if (focus) tab.focus();
  };

  list.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab && list.contains(tab) && !tab.disabled) select(tab);
  });

  list.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    let next;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      if (!tabs[next].disabled) select(tabs[next], true);
    }
  });
  return { select };
}

function describeArc(cx, cy, r, startAngle, endAngle) {
  const rad = (deg) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad(startAngle));
  const y1 = cy + r * Math.sin(rad(startAngle));
  const x2 = cx + r * Math.cos(rad(endAngle));
  const y2 = cy + r * Math.sin(rad(endAngle));
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

function initFinancialSection(data) {
  const yearMap = new Map(data.financials.years.map((y) => [String(y.year), y]));
  const summaryPanel = $('#fs-summary-panel');
  const yearTabs = $('#fs-year-tabs');

  const renderYear = (yearKey) => {
    const y = yearMap.get(yearKey);
    if (!y || !summaryPanel) return;
    const grossMargin = ((y.grossProfit / y.revenue) * 100).toFixed(1);
    const invOrLiabLabel = y.inventory > 0 ? '기말재고·자산' : '자본총계';
    const invOrLiabVal = y.inventory > 0 ? formatEok(y.inventory) : formatEok(y.equity);
    const sub4 = `총자산 ${formatEok(y.assets)}`;

    summaryPanel.replaceChildren();
    const cards = [
      { label: '매출액', val: formatEok(y.revenue), sub: `${numberFormat.format(y.revenue)}원` },
      { label: '매출총이익', val: formatEok(y.grossProfit), sub: `매출총이익률 ${grossMargin}%` },
      { label: '영업이익', val: formatEok(y.operatingProfit), sub: `당기순익 ${formatEok(y.netIncome)}` },
      { label: invOrLiabLabel, val: invOrLiabVal, sub: sub4 },
    ];
    for (const c of cards) {
      const box = document.createElement('div');
      box.className = 'fs-metric';
      const s = document.createElement('span');
      s.textContent = c.label;
      const st = document.createElement('strong');
      st.textContent = c.val;
      const sm = document.createElement('small');
      sm.textContent = c.sub;
      box.append(s, st, sm);
      summaryPanel.appendChild(box);
    }
  };

  connectTabs(yearTabs, (tab) => renderYear(tab.dataset.year));

  // Render interactive SVG donut for 2023 SGA breakdown
  const donutEl = $('#sga-donut');
  const svg = $('.donut-svg', donutEl);
  const legend = $('#sga-legend');
  const centerLabel = $('#donut-center-label');
  const centerValue = $('#donut-center-value');
  const centerSub = $('#donut-center-sub');
  const noteEl = $('#sga-insight-note');
  const defaultNote = noteEl ? noteEl.innerHTML : '';

  if (svg && legend) {
    const total = data.financials.sga2023Total;
    let angle = 0;
    const paths = new Map();
    for (const item of data.financials.sga2023Breakdown) {
      const sweep = (item.amountKrw / total) * 360;
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', describeArc(110, 110, 82, angle + 1.5, angle + sweep - 1.5));
      path.setAttribute('stroke', item.color);
      path.setAttribute('stroke-width', '26');
      path.setAttribute('stroke-linecap', 'butt');
      path.setAttribute('fill', 'none');
      path.setAttribute('class', 'donut-arc');
      path.dataset.sgaId = item.id;
      svg.appendChild(path);
      paths.set(item.id, path);
      angle += sweep;
    }

    let selectedId = null;
    const setSelection = (id) => {
      selectedId = selectedId === id ? null : id;
      const buttons = $$('.legend-button', legend);
      buttons.forEach((btn) => {
        const active = btn.dataset.sgaId === selectedId;
        btn.setAttribute('aria-pressed', String(active));
      });
      paths.forEach((p, key) => {
        p.classList.toggle('is-dim', Boolean(selectedId && key !== selectedId));
      });

      if (!selectedId) {
        centerLabel.textContent = '2023 판관비 합계';
        centerValue.textContent = formatEok(total);
        centerSub.textContent = `${numberFormat.format(total)}원`;
        if (noteEl) noteEl.innerHTML = defaultNote;
      } else {
        const found = data.financials.sga2023Breakdown.find((x) => x.id === selectedId);
        if (found) {
          centerLabel.textContent = found.label;
          centerValue.textContent = formatPercent(found.amountKrw, total);
          centerSub.textContent = `${numberFormat.format(found.amountKrw)}원`;
          if (noteEl) noteEl.textContent = `${found.label}: ${found.lever}`;
        }
      }
    };

    legend.addEventListener('click', (e) => {
      const btn = e.target.closest('.legend-button');
      if (btn) setSelection(btn.dataset.sgaId);
    });
    svg.addEventListener('click', (e) => {
      const arc = e.target.closest('.donut-arc');
      if (arc) setSelection(arc.dataset.sgaId);
    });
  }
}

function initJunePartnerAudit(data) {
  const bar = $('#june-partner-bar');
  const list = $('#june-partner-list');
  const auditNote = $('#audit-note');
  if (!bar || !list || !auditNote) return;

  const partnerMap = new Map(data.scrapOperations.juneReconciliation.partners.map((p) => [p.id, p]));
  const totalSupply = data.scrapOperations.juneReconciliation.totalSupplyKrw;
  const defaultAuditHtml = auditNote.innerHTML;
  let activePartner = null;

  const togglePartner = (partnerId) => {
    if (!partnerMap.has(partnerId)) return;
    activePartner = activePartner === partnerId ? null : partnerId;

    $$('span[data-partner]', bar).forEach((seg) => {
      seg.classList.toggle('is-dim', Boolean(activePartner && seg.dataset.partner !== activePartner));
    });
    $$('button.partner-chip[data-partner]', list).forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.partner === activePartner));
    });

    if (!activePartner) {
      auditNote.innerHTML = defaultAuditHtml;
    } else {
      const p = partnerMap.get(activePartner);
      auditNote.textContent = `${p.code} · 세금계산서 ${p.invoices}건 · 공급가액 ${numberFormat.format(p.supplyKrw)}원 (비중 ${formatPercent(p.supplyKrw, totalSupply)} / VAT포함 ${numberFormat.format(p.grossKrw)}원) · ${p.type}`;
    }
  };

  bar.addEventListener('click', (e) => {
    const seg = e.target.closest('span[data-partner]');
    if (seg) togglePartner(seg.dataset.partner);
  });
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('button.partner-chip[data-partner]');
    if (btn) togglePartner(btn.dataset.partner);
  });
}

function initStrategySection(data, explorerControls) {
  const tabs = $('#strategy-tabs');
  const trackMap = new Map(data.tracks.map((t) => [t.id, t]));
  const kickerEl = $('#track-kicker');
  const titleEl = $('#track-title');
  const ownerEl = $('#track-owner');
  const summaryEl = $('#track-summary');
  const kpisEl = $('#track-kpis');
  const delivEl = $('#track-deliverables');
  const timelineEl = $('#track-timeline');
  const linkEl = $('#track-related-link');

  const renderTrack = (trackId, tabId) => {
    const t = trackMap.get(trackId);
    if (!t) return;
    const panel = $('#strategy-panel');
    if (panel && tabId) panel.setAttribute('aria-labelledby', tabId);

    kickerEl.textContent = t.kicker;
    titleEl.textContent = t.title;
    ownerEl.textContent = t.owner;
    summaryEl.textContent = t.summary;
    timelineEl.textContent = t.timeline;

    kpisEl.replaceChildren(...t.kpis.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
    delivEl.replaceChildren(...t.deliverables.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));

    linkEl.textContent = `${t.relatedLabel} →`;
    linkEl.dataset.targetGroup = t.relatedTab;
  };

  connectTabs(tabs, (tab) => renderTrack(tab.dataset.track, tab.id));

  if (linkEl) {
    linkEl.addEventListener('click', (e) => {
      const targetGroup = linkEl.dataset.targetGroup;
      if (targetGroup && explorerControls) {
        const expTab = $(`#explorer-tabs [data-group="${targetGroup}"]`);
        if (expTab) explorerControls.select(expTab);
      }
    });
  }
}

function initExplorerSection(data) {
  const tabs = $('#explorer-tabs');
  const groupMap = new Map(data.explorerGroups.map((g) => [g.id, g]));
  const sourceMap = new Map(data.sources.map((s) => [s.id, s]));

  const titleEl = $('#explorer-title');
  const subEl = $('#explorer-subtitle');
  const countEl = $('#explorer-count');
  const listEl = $('#explorer-list');
  const noteEl = $('#explorer-note');
  const panelEl = $('#explorer-panel');

  const renderGroup = (groupId, tabId) => {
    const group = groupMap.get(groupId);
    if (!group || !listEl) return;
    if (panelEl && tabId) panelEl.setAttribute('aria-labelledby', tabId);

    titleEl.textContent = group.label;
    subEl.textContent = group.subtitle;
    countEl.textContent = `${group.sampleCount}개 검증 항목`;
    noteEl.textContent = group.note;

    listEl.replaceChildren();
    group.items.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'price-row';

      const detailId = `exp-detail-${group.id}-${idx}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'price-row-toggle';
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', detailId);

      const nameSpan = document.createElement('span');
      nameSpan.className = 'price-name';
      nameSpan.textContent = item.name;

      const barWrap = document.createElement('span');
      barWrap.className = 'price-bar-wrap';
      const track = document.createElement('span');
      track.className = 'price-track';
      const fill = document.createElement('span');
      fill.className = 'price-fill';
      fill.style.width = `${item.barPercent}%`;
      track.appendChild(fill);
      const val = document.createElement('span');
      val.className = 'price-val';
      val.textContent = item.displayValue;
      barWrap.append(track, val);

      const tag = document.createElement('span');
      tag.className = 'price-tag';
      tag.textContent = item.tag;

      btn.append(nameSpan, barWrap, tag);

      const detail = document.createElement('div');
      detail.id = detailId;
      detail.className = 'price-detail';
      detail.hidden = true;

      const p = document.createElement('p');
      p.textContent = item.detail;
      detail.appendChild(p);

      const src = sourceMap.get(item.sourceId);
      if (src) {
        const link = document.createElement('a');
        link.href = src.url;
        if (src.url.startsWith('http')) {
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        }
        link.textContent = `근거: ${src.title} ↗`;
        detail.appendChild(link);
      }

      btn.addEventListener('click', () => {
        const expanded = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!expanded));
        detail.hidden = expanded;
      });

      row.append(btn, detail);
      listEl.appendChild(row);
    });
  };

  renderGroup('scrap_unit', 'exp-tab-scrap');
  return connectTabs(tabs, (tab) => renderGroup(tab.dataset.group, tab.id));
}

function initMarginSimulator() {
  const grossEl = $('#sim-gross-kg');
  const tareEl = $('#sim-tare-kg');
  const buyEl = $('#sim-buy-price');
  const sellEl = $('#sim-sell-price');
  const freightEl = $('#sim-freight');
  const feeSaveEl = $('#sim-fee-save');

  if (!grossEl || !tareEl || !buyEl || !sellEl || !freightEl || !feeSaveEl) return;

  const netMarginEl = $('#sim-net-margin');
  const spreadTextEl = $('#sim-spread-text');
  const netKgEl = $('#sim-net-kg');
  const buySupplyEl = $('#sim-buy-supply');
  const buyVatEl = $('#sim-buy-vat');
  const sellSupplyEl = $('#sim-sell-supply');
  const improvedEl = $('#sim-improved-margin');

  const presets = {
    jun_lot: { gross: 32000, tare: 16670, buy: 194, sell: 225, freight: 320000, feeSave: 0 },
    jun_month: { gross: 375000, tare: 191030, buy: 194, sell: 225, freight: 2550000, feeSave: 0 },
    direct_mkt: { gross: 375000, tare: 191030, buy: 194, sell: 225, freight: 2550000, feeSave: 12 },
  };

  const calculate = () => {
    const gross = Math.max(0, Number(grossEl.value) || 0);
    const tare = Math.max(0, Number(tareEl.value) || 0);
    const netKg = Math.max(0, gross - tare);
    const buyPrice = Math.max(0, Number(buyEl.value) || 0);
    const sellPrice = Math.max(0, Number(sellEl.value) || 0);
    const freight = Math.max(0, Number(freightEl.value) || 0);
    const feeSave = Math.max(0, Number(feeSaveEl.value) || 0);

    const buySupply = Math.round(netKg * buyPrice);
    const buyVat = Math.round(buySupply * 1.1);
    const sellSupply = Math.round(netKg * sellPrice);
    const netMargin = sellSupply - buySupply - freight;
    const improvedMargin = netMargin + Math.round(netKg * feeSave);
    const perKg = netKg > 0 ? (netMargin / netKg).toFixed(1) : '0.0';

    netMarginEl.textContent = `${numberFormat.format(netMargin)}원`;
    spreadTextEl.textContent = `실수량 ${numberFormat.format(netKg)} kg · 순스프레드 ${Number(perKg) >= 0 ? '+' : ''}${perKg}원/kg`;
    netKgEl.textContent = `${numberFormat.format(netKg)} kg`;
    buySupplyEl.textContent = `${numberFormat.format(buySupply)}원`;
    buyVatEl.textContent = `${numberFormat.format(buyVat)}원`;
    sellSupplyEl.textContent = `${numberFormat.format(sellSupply)}원`;
    improvedEl.textContent = `${numberFormat.format(improvedMargin)}원 (+${numberFormat.format(Math.round(netKg * feeSave))}원)`;
  };

  [grossEl, tareEl, buyEl, sellEl, freightEl, feeSaveEl].forEach((input) => {
    input.addEventListener('input', calculate);
  });

  $$('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = presets[btn.dataset.preset];
      if (!p) return;
      $$('.preset-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      grossEl.value = p.gross;
      tareEl.value = p.tare;
      buyEl.value = p.buy;
      sellEl.value = p.sell;
      freightEl.value = p.freight;
      feeSaveEl.value = p.feeSave;
      calculate();
    });
  });

  calculate();
}

function initNavigation() {
  const toggle = $('.menu-toggle');
  const mobileMenu = $('#mobile-menu');
  if (toggle && mobileMenu) {
    const closeMenu = () => {
      toggle.setAttribute('aria-expanded', 'false');
      mobileMenu.hidden = true;
    };
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      mobileMenu.hidden = open;
    });
    $$('a', mobileMenu).forEach((a) => a.addEventListener('click', closeMenu));
  }

  const navLinks = $$('.desktop-nav a');
  const sections = navLinks.map((a) => $(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            navLinks.forEach((a) => {
              const match = a.getAttribute('href') === `#${entry.target.id}`;
              if (match) a.setAttribute('aria-current', 'location');
              else a.removeAttribute('aria-current');
            });
          }
        });
      },
      { rootMargin: '-35% 0px -55% 0px' }
    );
    sections.forEach((sec) => observer.observe(sec));
  }
}

async function boot() {
  initNavigation();
  initMarginSimulator();

  try {
    const res = await fetch('content/research-data.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    initFinancialSection(data);
    initJunePartnerAudit(data);
    const explorerControls = initExplorerSection(data);
    initStrategySection(data, explorerControls);
  } catch (err) {
    console.error('Failed to load research-data.json:', err);
  }
}

document.addEventListener('DOMContentLoaded', boot);
