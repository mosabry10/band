"use strict";
(function () {
  const VERSION = "20270101-updatefix1";
  const script = name => name + "?v=" + VERSION;
  const DASHBOARD_CSS = [
    ["css/admin/control-shared.css", "adminDesignCss"],
    ["css/admin/dark-responsive.css", "adminDesignCss"],
    ["css/badges.css", "adminMfaCss"]
  ];
  const SHARED_DASHBOARD = [
    "admin/overview.js",
    "admin/more.js",
    "admin/packages.js",
    "admin/actions.js"
  ];
  const BUNDLES = {
    overview: {
      sections: ["statsSection", "overviewExtraSection", "alertsSection", "weeklySection"],
      scripts: ["admin/templates/overview.js", "admin/control-overview-users.js"],
      ready: () => !!el("statsSection") && typeof renderOverview === "function"
    },
    users: {
      sections: ["usersSection"],
      scripts: ["admin/templates/users.js", "admin/users-events.js", "admin/control-overview-users.js"],
      ready: () => !!el("usersSection") && typeof annotateUsers === "function"
    },
    packages: {
      sections: ["plansSection", "subscriptionSection", "maintenanceSection"],
      scripts: ["admin/templates/packages.js", "admin/packages.js", "admin/control-packages.js", "admin/packages-events.js"],
      ready: () => !!el("plansSection") && typeof renderPlans === "function"
    },
    promos: {
      sections: ["promoSection", "sourcesSection"],
      scripts: ["admin/templates/promos.js", "admin/templates/codes.js", "admin/control-promos-codes.js", "admin/control-more-features.js", "admin/packages-events.js"],
      ready: () => !!el("promoSection") && !!el("sourcesSection") && typeof renderPromoPanel === "function" && typeof renderAudit === "function"
    },
    announcements: {
      sections: ["announcementsSection"],
      scripts: ["admin/templates/announcements.js", "admin/announcements.js", "admin/control-announcements.js", "admin/announcements-events.js"],
      ready: () => !!el("announcementsSection") && typeof renderControlAnnouncements === "function"
    },
    features: {
      sections: ["featuresSection", "betaSection"],
      css: [["css/admin/features.css", "adminDesignCss"]],
      scripts: ["admin/templates/features.js", "admin/control-more-features.js", "admin/packages-events.js"],
      ready: () => !!el("featuresSection") && !!el("betaSection") && typeof renderFeatures === "function"
    },
    more: {
      sections: ["healthSection", "usageSection", "auditSection", "supportSection", "feedbackSection", "assistantsSection", "errorsSection", "backupsSection"],
      scripts: ["admin/templates/more.js", "admin/announcements.js", "admin/announcements-events.js", "admin/packages-events.js"],
      ready: () => !!el("healthSection") && !!el("errorsSection") && typeof renderErrors === "function"
    }
  };
  const SECTION_TAB = {};
  Object.entries(BUNDLES).forEach(([tab, bundle]) => {
    bundle.sections.forEach(section => { SECTION_TAB[section] = tab; });
  });
  const tabPromises = {};
  const cssPromises = {};
  let dashboardPromise = null;

  function updateRenderRegistry() {
    const registry = window.BandAdminRender || {};
    if (typeof renderUsers === "function") registry.renderUsers = renderUsers;
    if (typeof renderNewUsers === "function") registry.renderNewUsers = renderNewUsers;
    if (typeof renderChart === "function") registry.renderChart = renderChart;
    if (typeof renderAdminExtras === "function") registry.renderAdminExtras = renderAdminExtras;
    if (typeof bindSubscriptionsEnabled === "function") registry.bindSubscriptionsEnabled = bindSubscriptionsEnabled;
    if (typeof refreshSubscriptionsEnabled === "function") registry.refreshSubscriptionsEnabled = refreshSubscriptionsEnabled;
    if (typeof renderErrors === "function") registry.renderErrors = renderErrors;
    if (typeof auditActionLabel === "function") registry.auditActionLabel = auditActionLabel;
    if (typeof auditDetailsSummary === "function") registry.auditDetailsSummary = auditDetailsSummary;
    if (typeof updateMaintenanceButtons === "function") registry.updateMaintenanceButtons = updateMaintenanceButtons;
    if (typeof maintenanceState === "function") registry.maintenanceState = maintenanceState;
    window.BandAdminRender = registry;
  }

  function afterBundle() {
    flushAdminBindings();
    if (typeof refreshSubscriptionsEnabled === "function") refreshSubscriptionsEnabled();
    else if (typeof bindSubscriptionsEnabled === "function" && typeof adminSuite !== "undefined" && adminSuite) bindSubscriptionsEnabled(BandAdminSettings.get(adminSuite));
    updateRenderRegistry();
    if (window.BandAdminDesign) window.BandAdminDesign.apply();
    if (window.BandAdminI18n) window.BandAdminI18n.apply(document.body);
  }

  function loadCss(href, beforeId) {
    const src = script(href);
    if (!cssPromises[src]) cssPromises[src] = new Promise((resolve, reject) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = src;
      link.onload = resolve;
      link.onerror = () => { delete cssPromises[src]; link.remove(); reject(new Error("ADMIN_CSS_LOAD_FAILED")); };
      const before = beforeId && el(beforeId);
      if (before) before.before(link);
      else document.head.appendChild(link);
    });
    return cssPromises[src];
  }

  async function loadScripts(names) {
    await Promise.all(names.map(name => loadAdminScript(script(name))));
    afterBundle();
  }

  function dashboardReady() {
    return BUNDLES.overview.ready() &&
      typeof loadUsers === "function" &&
      typeof loadSuite === "function" &&
      typeof renderAdminExtras === "function";
  }

  function loadDashboard() {
    if (dashboardReady()) {
      afterBundle();
      return Promise.resolve(true);
    }
    if (!dashboardPromise) dashboardPromise = (async () => {
      await Promise.all(DASHBOARD_CSS.map(([href, before]) => loadCss(href, before)));
      await loadScripts(SHARED_DASHBOARD);
      await loadScripts(BUNDLES.overview.scripts);
      afterBundle();
      return true;
    })().catch(error => { dashboardPromise = null; throw error; });
    return dashboardPromise;
  }

  function showLoading(tab) {
    removeLoading(tab);
    const bundle = BUNDLES[tab];
    const placeholder = bundle.sections
      .map(section => document.querySelector('[data-admin-template="' + section + '"]'))
      .find(Boolean);
    const card = document.createElement("section");
    card.className = "card admin-section";
    card.dataset.adminTab = tab;
    card.dataset.adminLazyLoading = tab;
    card.setAttribute("role", "status");
    card.innerHTML = '<div class="skeleton-wrap"><div class="skeleton"></div><div class="skeleton short"></div></div><p class="muted">جارٍ تحميل القسم…</p>';
    if (placeholder) placeholder.before(card);
    else if (el("dashboardMsg")) el("dashboardMsg").before(card);
    return card;
  }

  function removeLoading(tab) {
    document.querySelectorAll('[data-admin-lazy-loading="' + tab + '"]')
      .forEach(node => node.remove());
  }

  function showLoadError(tab) {
    const card = showLoading(tab);
    card.innerHTML = '<p class="msg">تعذر تحميل القسم الآن. تحقق من الاتصال وحاول مرة أخرى.</p><button type="button" class="primary">إعادة المحاولة</button>';
    card.querySelector("button").onclick = async () => {
      card.remove();
      try {
        await loadTab(tab);
        if (window.BandAdminControl) await window.BandAdminControl.showTab(tab, false);
      } catch (e) {}
    };
  }

  function loadTab(tab) {
    const bundle = BUNDLES[tab];
    if (!bundle) return Promise.resolve(false);
    if (bundle.ready()) {
      removeLoading(tab);
      afterBundle();
      return Promise.resolve(true);
    }
    if (!tabPromises[tab]) {
      showLoading(tab);
      tabPromises[tab] = (async () => {
        await loadDashboard();
        if (bundle.css) {
          await Promise.all(bundle.css.map(([href, before]) => loadCss(href, before)));
        }
        await loadScripts(bundle.scripts);
        afterBundle();
        removeLoading(tab);
        return true;
      })().catch(error => {
        delete tabPromises[tab];
        showLoadError(tab);
        throw error;
      });
    }
    return tabPromises[tab];
  }

  function prefetch(tab) {
    const dashboard = el("dashboardView");
    if (!dashboard || dashboard.classList.contains("hidden")) return;
    loadTab(tab).catch(() => {});
  }

  let dashboardPrefetchStarted = false;
  function prefetchDashboardIdle() {
    if (dashboardPrefetchStarted || dashboardReady()) return;
    const connection = navigator.connection || {};
    if (connection.saveData || /^(slow-)?2g$/.test(connection.effectiveType || "")) return;
    dashboardPrefetchStarted = true;
    const run = () => loadDashboard().catch(() => { dashboardPrefetchStarted = false; });
    if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 2000 });
    else setTimeout(run, 600);
  }

  let idlePrefetchStarted = false;
  function prefetchAllIdle() {
    if (idlePrefetchStarted) return;
    const connection = navigator.connection || {};
    if (connection.saveData || /^(slow-)?2g$/.test(connection.effectiveType || "")) return;
    idlePrefetchStarted = true;
    const queue = ["users", "packages", "promos", "announcements", "features", "more"];
    const next = () => {
      const tab = queue.shift();
      if (!tab) return;
      const run = () => prefetch(tab);
      if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 1500 });
      else setTimeout(run, 350);
      setTimeout(next, 350);
    };
    setTimeout(next, 300);
  }

  document.querySelectorAll("[data-admin-tab-btn]").forEach(button => {
    const tab = button.dataset.adminTabBtn;
    button.addEventListener("pointerdown", () => { button.classList.add("pressed"); prefetch(tab); }, { passive: true });
    ["pointerup","pointercancel","pointerleave"].forEach(ev => button.addEventListener(ev, () => button.classList.remove("pressed"), { passive: true }));
    button.addEventListener("mouseenter", () => prefetch(tab));
    button.addEventListener("focus", () => prefetch(tab));
  });

  window.BandAdminLazy = {
    loadDashboard,
    loadTab,
    prefetch,
    prefetchDashboardIdle,
    prefetchAllIdle,
    isReady: tab => !!(BUNDLES[tab] && BUNDLES[tab].ready()),
    tabForSection: section => SECTION_TAB[section] || null,
    bundles: BUNDLES
  };
})();
