(function () {
  const DEFAULT_DEALER_CONFIG = {
    brandName: "Auto24",
    taglineEn: "Verified Pre-Owned Cars",
    taglineHi: "वेरिफाइड सेकंड-हैंड कारें",
    ownerName: "",
    phone: "",
    whatsapp: "",
    email: "",
    city: "",
    addressEn: "",
    addressHi: "",
    workingHoursEn: "Open Daily: 9:30 AM – 8:00 PM",
    workingHoursHi: "रोज़ाना खुला: सुबह 9:30 – रात 8:00 बजे",
    googleMapsUrl: "",
    appsScriptUrl: "",
    googleFormUrl: "",
    defaultLanguage: "en",
    defaultInterestRate: 9.5
  };

  function loadLS(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveLS(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  const state = {
    lang: loadLS("auto24_lang", "en"),
    dealer: Object.assign({}, DEFAULT_DEALER_CONFIG),
    cars: [],
    loading: false,
    wishlist: new Set(loadLS("auto24_wishlist", [])),
    compare: [],
    activeCarId: null,
    filters: {
      search: "",
      bodyType: "All",
      city: "All",
      budget: "All",
      fuel: "All",
      transmission: "All",
      sort: "featured",
      shortlistOnly: false
    }
  };

  function t(key) {
    const dict = (window.I18N && window.I18N[state.lang]) || (window.I18N && window.I18N.en) || {};
    return dict[key] !== undefined ? dict[key] : key;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatINR(num) {
    const n = Number(num) || 0;
    if (n >= 100000) {
      const lakh = (n / 100000).toFixed(2).replace(/\.00$/, "");
      return state.lang === "hi" ? `₹${lakh} लाख` : `₹${lakh} Lakh`;
    }
    return "₹" + n.toLocaleString("en-IN");
  }

  function formatRupees(num) {
    return "₹" + Math.round(Number(num) || 0).toLocaleString("en-IN");
  }

  function calcEMI(principal, annualRate, years) {
    const p = Math.max(0, Number(principal) || 0);
    const r = (Number(annualRate) || 9.5) / 12 / 100;
    const n = Math.max(1, (Number(years) || 5) * 12);
    if (p === 0) return { emi: 0, totalInterest: 0 };
    if (r === 0) return { emi: p / n, totalInterest: 0 };
    const factor = Math.pow(1 + r, n);
    const emi = (p * r * factor) / (factor - 1);
    return { emi, totalInterest: Math.max(0, emi * n - p) };
  }

  function normalizeImageUrl(url) {
    if (!url) return "";
    const m = String(url).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([a-zA-Z0-9_-]+)/);
    if (m && m[1]) {
      return `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1000`;
    }
    return String(url).trim();
  }

  function showToast(message, type = "success") {
    const container = document.getElementById("toast-container");
    const colors = type === "error"
      ? "bg-red-600 text-white"
      : type === "info"
        ? "bg-[#0F2544] text-white"
        : "bg-emerald-600 text-white";
    const el = document.createElement("div");
    el.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-semibold animate-fade ${colors}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  function openWhatsApp(text) {
    const num = String(state.dealer.whatsapp || "").replace(/[^\d]/g, "");
    if (!num) {
      showToast(t("toastNoWhatsApp"), "info");
      return;
    }
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  function triggerCall() {
    const phone = String(state.dealer.phone || "").replace(/[^\d+]/g, "");
    if (!phone) {
      showToast(t("toastNoPhone"), "info");
      return;
    }
    window.location.href = `tel:${phone}`;
  }

  function openMaps() {
    const url = String(state.dealer.googleMapsUrl || "").trim();
    if (!url) {
      showToast(t("toastNoMaps"), "info");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function applyTranslations() {
    document.documentElement.lang = state.lang;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      el.placeholder = t(el.dataset.i18nPlaceholder);
    });

    const langBtnLabel = document.getElementById("lang-toggle-text");
    if (langBtnLabel) langBtnLabel.textContent = t("langToggleLabel");
    const langBtn = document.getElementById("lang-toggle-btn");
    if (langBtn) langBtn.title = t("langToggleTitle");

    renderDealerInfo();
    syncCityOptions();
    renderCars();
    renderCompareBar();
    if (!document.getElementById("detail-modal").classList.contains("hidden") && state.activeCarId) {
      openCarDetail(state.activeCarId);
    }
  }

  function renderDealerInfo() {
    const d = state.dealer;
    const isHi = state.lang === "hi";
    document.title = `${d.brandName || "Auto24"} — ${isHi ? d.taglineHi : d.taglineEn}`;

    document.getElementById("nav-brand-name").textContent = d.brandName || "Auto24";
    const tagline = isHi ? (d.taglineHi || d.taglineEn) : (d.taglineEn || d.taglineHi);
    document.getElementById("nav-brand-sub").textContent = d.poweredBy || "Powered by Xarsha";
    const logoPath = d.logoPath || "assets/logo.svg";
    const navLogo = document.getElementById("nav-brand-logo");
    if (navLogo) navLogo.src = logoPath;
    const footerLogo = document.getElementById("footer-brand-logo");
    if (footerLogo) footerLogo.src = logoPath;
    document.getElementById("footer-brand-name").textContent = d.brandName || "Auto24";
    const footerTag = document.getElementById("footer-tagline");
    if (footerTag) footerTag.textContent = d.poweredBy || "Powered by Xarsha";
    const footerAddr = document.getElementById("footer-address");
    if (footerAddr) footerAddr.textContent = (isHi ? (d.addressHi || d.addressEn) : (d.addressEn || d.addressHi)) || t("addressNotSet");
    const footerPhone = document.getElementById("footer-phone");
    if (footerPhone) footerPhone.textContent = d.phone || t("phoneNotSet");
    const footerYear = document.getElementById("footer-year");
    if (footerYear) footerYear.textContent = new Date().getFullYear();
    const dev = d.developer || {};
    const devImg = document.getElementById("footer-dev-photo");
    if (devImg) devImg.src = dev.photo || "assets/developer.png";
    const devName = document.getElementById("footer-dev-name");
    if (devName) devName.textContent = dev.name || "Manish Gupta";
    const devRole = document.getElementById("footer-dev-role");
    if (devRole) devRole.textContent = isHi ? (dev.roleHi || "वेब डेवलपर") : (dev.roleEn || "Web Developer");

    const addr = isHi ? (d.addressHi || d.addressEn) : (d.addressEn || d.addressHi);
    document.getElementById("contact-address").textContent = addr || t("addressNotSet");

    const hours = isHi ? (d.workingHoursHi || d.workingHoursEn) : (d.workingHoursEn || d.workingHoursHi);
    document.getElementById("contact-hours").textContent = hours || "";

    document.getElementById("contact-phone-display").textContent = d.phone || t("phoneNotSet");
    document.getElementById("contact-owner-display").textContent = d.ownerName ? `${d.ownerName}${d.email ? " • " + d.email : ""}` : (d.email || "");

    const emiStat = document.getElementById("stat-emi-rate");
    if (emiStat) emiStat.textContent = `${d.defaultInterestRate || 9.5}%`;

    const formLinkWrap = document.getElementById("google-form-link-wrap");
    const formLink = document.getElementById("google-form-link");
    if (d.googleFormUrl) {
      formLinkWrap.classList.remove("hidden");
      formLink.href = d.googleFormUrl;
    } else {
      formLinkWrap.classList.add("hidden");
    }
  }

  async function loadDealerConfig() {
    try {
      const res = await fetch("config/dealer.json", { cache: "no-store" });
      if (res.ok) {
        const cfg = await res.json();
        state.dealer = Object.assign({}, DEFAULT_DEALER_CONFIG, cfg);
        if (!loadLS("auto24_lang", null) && cfg.defaultLanguage) {
          state.lang = cfg.defaultLanguage;
        }
      }
    } catch (e) {
      // Fallback to DEFAULT_DEALER_CONFIG if opened directly from local filesystem
    }
  }

  async function fetchCarsFromSheet(showNotification = false) {
    const url = String(state.dealer.appsScriptUrl || "").trim();
    if (!url) {
      state.loading = false;
      renderCars();
      return;
    }
    state.loading = true;
    renderCars();

    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      const rows = Array.isArray(data) ? data : (data.cars || []);
      state.cars = rows.map((r, idx) => ({
        id: String(r.id || `car-${idx + 1}`),
        title: String(r.title || "").trim(),
        variant: String(r.variant || "").trim(),
        year: Number(r.year || 0),
        price: Number(r.price || 0),
        oldPrice: Number(r.oldPrice || 0),
        km: Number(r.km || 0),
        fuel: String(r.fuel || "Petrol").trim(),
        transmission: String(r.transmission || "Manual").trim(),
        bodyType: String(r.bodyType || "SUV").trim(),
        owner: String(r.owner || "1st Owner").trim(),
        rto: String(r.rto || "").trim().toUpperCase(),
        city: String(r.city || "").trim(),
        badge: String(r.badge || "Verified").trim(),
        image: normalizeImageUrl(r.image || ""),
        notes: String(r.notes || "").trim(),
        status: String(r.status || "available").trim().toLowerCase()
      })).filter((c) => c.title);

      if (showNotification) showToast(t("toastSynced"));
    } catch (err) {
      showToast(t("toastSyncError"), "error");
    } finally {
      state.loading = false;
      syncCityOptions();
      renderCars();
      const urlCarId = new URLSearchParams(window.location.search).get("car");
      if (urlCarId && state.cars.some((c) => c.id === urlCarId)) {
        openCarDetail(urlCarId);
      }
    }
  }

  async function postToSheet(payload) {
    const url = String(state.dealer.appsScriptUrl || "").trim();
    if (!url) return false;
    try {
      await fetch(url, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  function syncCityOptions() {
    const select = document.getElementById("filter-city");
    const current = state.filters.city;
    const cities = Array.from(new Set(["Ballia", ...state.cars.map((c) => c.city).filter(Boolean)])).sort();
    select.innerHTML = `<option value="All">${escapeHtml(t("allCities"))}</option>` +
      cities.map((city) => `<option value="${escapeHtml(city)}"${city === current ? " selected" : ""}>${escapeHtml(city)}</option>`).join("");
  }

  function getFilteredCars() {
    const f = state.filters;
    const q = f.search.trim().toLowerCase();
    let list = state.cars.filter((c) => {
      if (f.shortlistOnly && !state.wishlist.has(c.id)) return false;
      if (f.bodyType !== "All" && c.bodyType.toLowerCase() !== f.bodyType.toLowerCase()) return false;
      if (f.city !== "All" && (c.city || "").toLowerCase() !== f.city.toLowerCase()) return false;
      if (f.fuel !== "All" && c.fuel.toLowerCase() !== f.fuel.toLowerCase()) return false;
      if (f.transmission !== "All" && c.transmission.toLowerCase() !== f.transmission.toLowerCase()) return false;
      if (f.budget !== "All") {
        const [min, max] = f.budget.split("-").map(Number);
        if (c.price < min || c.price > max) return false;
      }
      if (q) {
        const hay = `${c.title} ${c.variant} ${c.year} ${c.rto} ${c.city} ${c.fuel} ${c.bodyType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (f.sort === "price-asc") list.sort((a, b) => a.price - b.price);
    else if (f.sort === "price-desc") list.sort((a, b) => b.price - a.price);
    else if (f.sort === "year-desc") list.sort((a, b) => b.year - a.year);
    else if (f.sort === "km-asc") list.sort((a, b) => a.km - b.km);
    return list;
  }

  function renderCarImage(car) {
    if (car.image) {
      const wm = (state.dealer && state.dealer.watermarkPath) || "assets/logo.svg";
      return `<img src="${escapeHtml(car.image)}" alt="${escapeHtml(car.title)}" class="w-full h-full object-cover" loading="lazy" />
        <div class="pointer-events-none absolute bottom-2 left-2.5 flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-950/65 backdrop-blur-sm border border-white/15">
          <img src="${escapeHtml(wm)}" alt="Auto24" class="h-3.5 w-auto object-contain opacity-95" />
          <span class="text-[9px] font-bold tracking-wide text-white/90">Auto24</span>
        </div>`;
    }
    return `
      <div class="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-400">
        <i data-lucide="car-front" class="w-12 h-12 mb-1.5"></i>
        <span class="text-xs font-medium">${escapeHtml(car.title)}</span>
      </div>
    `;
  }

  function renderCars() {
    const grid = document.getElementById("cars-grid");
    const loadingEl = document.getElementById("loading-state");
    const emptyEl = document.getElementById("empty-state");
    const emptyTitle = document.getElementById("empty-title");
    const emptyDesc = document.getElementById("empty-desc");
    const emptyResetBtn = document.getElementById("empty-reset-btn");
    const emptyListBtn = document.getElementById("empty-list-btn");

    document.getElementById("stat-total-cars").textContent = state.cars.length;

    const wBadge = document.getElementById("wishlist-count");
    if (state.wishlist.size > 0) {
      wBadge.textContent = state.wishlist.size;
      wBadge.classList.remove("hidden");
    } else {
      wBadge.classList.add("hidden");
    }

    document.getElementById("shortlist-banner").classList.toggle("hidden", !state.filters.shortlistOnly);

    if (state.loading) {
      grid.innerHTML = "";
      emptyEl.classList.add("hidden");
      loadingEl.classList.remove("hidden");
      document.getElementById("results-count").textContent = `0 ${t("carsFound")}`;
      lucide.createIcons();
      return;
    }

    loadingEl.classList.add("hidden");
    const cars = getFilteredCars();
    document.getElementById("results-count").textContent = `${cars.length} ${cars.length === 1 ? t("carFound") : t("carsFound")}`;

    if (state.cars.length === 0) {
      grid.innerHTML = "";
      emptyEl.classList.remove("hidden");
      emptyTitle.textContent = t("emptyNoCarsTitle");
      emptyDesc.textContent = t("emptyNoCarsDesc");
      emptyResetBtn.classList.add("hidden");
      emptyListBtn.classList.remove("hidden");
      lucide.createIcons();
      return;
    }

    if (cars.length === 0) {
      grid.innerHTML = "";
      emptyEl.classList.remove("hidden");
      emptyTitle.textContent = t("emptyNoMatchTitle");
      emptyDesc.textContent = t("emptyNoMatchDesc");
      emptyResetBtn.classList.remove("hidden");
      emptyListBtn.classList.add("hidden");
      lucide.createIcons();
      return;
    }

    emptyEl.classList.add("hidden");
    const rate = state.dealer.defaultInterestRate || 9.5;

    grid.innerHTML = cars.map((car) => {
      const isFav = state.wishlist.has(car.id);
      const isCmp = state.compare.includes(car.id);
      const emiVal = calcEMI(car.price * 0.8, rate, 5).emi;
      const isSold = car.status === "sold";
      return `
        <article class="car-card bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col">
          <div class="relative aspect-[4/3] bg-slate-100 overflow-hidden cursor-pointer" data-action="view" data-id="${escapeHtml(car.id)}">
            ${renderCarImage(car)}
            <span class="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-bold ${isSold ? "bg-red-600" : "bg-[#0F2544]/90"} text-white backdrop-blur-sm">
              ${escapeHtml(car.badge || "Verified")}
            </span>
            <button type="button" data-action="wishlist" data-id="${escapeHtml(car.id)}" class="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-sm transition" aria-label="Shortlist">
              <i data-lucide="heart" class="w-4 h-4 ${isFav ? "text-red-500 fill-red-500" : "text-slate-600"}"></i>
            </button>
            <label class="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/95 text-[11px] font-semibold text-slate-700 shadow-sm cursor-pointer" onclick="event.stopPropagation()">
              <input type="checkbox" data-action="compare" data-id="${escapeHtml(car.id)}" ${isCmp ? "checked" : ""} class="accent-orange-500 rounded" />
              <span>${escapeHtml(t("compare"))}</span>
            </label>
          </div>

          <div class="p-4 flex-1 flex flex-col">
            <div class="flex items-start justify-between gap-2">
              <div>
                <h3 class="font-extrabold text-base text-[#0F2544] leading-snug cursor-pointer hover:text-orange-600 transition" data-action="view" data-id="${escapeHtml(car.id)}">
                  ${car.year ? escapeHtml(car.year) + " " : ""}${escapeHtml(car.title)}
                </h3>
                <p class="text-xs text-slate-500 font-medium mt-0.5">${escapeHtml(car.variant)}</p>
              </div>
              ${car.rto ? `<span class="shrink-0 px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-bold text-slate-600">${escapeHtml(car.rto)}</span>` : ""}
            </div>

            <div class="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-600">
              <span class="px-2 py-1 rounded-md bg-slate-50 border border-slate-200">${Number(car.km).toLocaleString("en-IN")} km</span>
              <span class="px-2 py-1 rounded-md bg-slate-50 border border-slate-200">${escapeHtml(car.fuel)}</span>
              <span class="px-2 py-1 rounded-md bg-slate-50 border border-slate-200">${escapeHtml(car.transmission)}</span>
              <span class="px-2 py-1 rounded-md bg-slate-50 border border-slate-200">${escapeHtml(car.owner)}</span>
            </div>

            <div class="mt-4 pt-3 border-t border-slate-100 flex items-end justify-between">
              <div>
                <div class="flex items-baseline gap-1.5">
                  <span class="text-lg font-extrabold text-[#0F2544]">${formatINR(car.price)}</span>
                  ${car.oldPrice && car.oldPrice > car.price ? `<span class="text-xs text-slate-400 line-through">${formatINR(car.oldPrice)}</span>` : ""}
                </div>
                <div class="text-[11px] font-semibold text-orange-600">EMI ${formatRupees(emiVal)}/mo*</div>
              </div>
              ${car.city ? `
                <div class="flex items-center gap-1 text-[11px] text-slate-500 font-medium">
                  <i data-lucide="map-pin" class="w-3.5 h-3.5 text-slate-400"></i>
                  <span>${escapeHtml(car.city)}</span>
                </div>` : ""}
            </div>

            <div class="mt-4 grid grid-cols-5 gap-2">
              <button type="button" data-action="view" data-id="${escapeHtml(car.id)}" class="col-span-3 py-2 rounded-xl bg-[#0F2544] hover:bg-slate-800 text-white text-xs font-bold transition">
                ${escapeHtml(t("viewDetails"))}
              </button>
              <button type="button" data-action="wa" data-id="${escapeHtml(car.id)}" class="col-span-2 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1 transition">
                <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
                <span>${escapeHtml(t("whatsapp"))}</span>
              </button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    lucide.createIcons();
  }

  function renderCompareBar() {
    const bar = document.getElementById("compare-bar");
    if (state.compare.length === 0) {
      bar.classList.add("hidden");
      return;
    }
    bar.classList.remove("hidden");
    document.getElementById("compare-count").textContent = state.compare.length;
    const names = state.compare
      .map((id) => state.cars.find((c) => c.id === id))
      .filter(Boolean)
      .map((c) => `${c.year || ""} ${c.title}`.trim());
    document.getElementById("compare-names").textContent = names.join(" vs ");
  }

  function openCarDetail(id) {
    const car = state.cars.find((c) => c.id === id);
    if (!car) return;
    state.activeCarId = id;

    document.getElementById("detail-title").textContent = `${car.year || ""} ${car.title} ${car.variant}`.trim();
    document.getElementById("detail-subtitle").textContent = [car.city, car.rto ? `RTO ${car.rto}` : "", car.bodyType].filter(Boolean).join(" • ");
    document.getElementById("detail-img-wrap").innerHTML = `
      ${renderCarImage(car)}
      <span class="absolute top-3 left-3 px-3 py-1 rounded-full text-xs font-bold bg-[#0F2544] text-white shadow">${escapeHtml(car.badge || "Verified")}</span>
    `;
    document.getElementById("detail-price").textContent = formatINR(car.price);
    document.getElementById("detail-old-price").textContent = car.oldPrice && car.oldPrice > car.price ? formatINR(car.oldPrice) : "";
    document.getElementById("detail-notes").textContent = car.notes || "";
    document.getElementById("detail-notes").classList.toggle("hidden", !car.notes);

    const specs = [
      { label: t("specKm"), value: `${Number(car.km).toLocaleString("en-IN")} km` },
      { label: t("specFuel"), value: car.fuel },
      { label: t("specTransmission"), value: car.transmission },
      { label: t("specOwner"), value: car.owner }
    ];
    document.getElementById("detail-specs-grid").innerHTML = specs.map((s) => `
      <div class="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
        <div class="text-[10px] uppercase font-bold text-slate-400">${escapeHtml(s.label)}</div>
        <div class="text-xs sm:text-sm font-bold text-slate-800 mt-0.5">${escapeHtml(s.value)}</div>
      </div>
    `).join("");

    const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0];
    document.getElementById("td-date").value = tomorrow;
    document.getElementById("emi-rate").value = state.dealer.defaultInterestRate || 9.5;

    updateDetailEMI();
    document.getElementById("detail-modal").classList.remove("hidden");
    lucide.createIcons();
  }

  function updateDetailEMI() {
    const car = state.cars.find((c) => c.id === state.activeCarId);
    if (!car) return;
    const dpPct = Number(document.getElementById("emi-dp-slider").value) || 20;
    const years = Number(document.getElementById("emi-years").value) || 5;
    const rate = Number(document.getElementById("emi-rate").value) || 9.5;
    const dpAmt = Math.round((car.price * dpPct) / 100);
    const loanAmt = Math.max(0, car.price - dpAmt);
    const { emi, totalInterest } = calcEMI(loanAmt, rate, years);

    document.getElementById("emi-dp-label").textContent = `${formatRupees(dpAmt)} (${dpPct}%)`;
    document.getElementById("emi-monthly").textContent = `${formatRupees(emi)}/mo`;
    document.getElementById("emi-loan-amt").textContent = formatRupees(loanAmt);
    document.getElementById("emi-total-int").textContent = formatRupees(totalInterest);
  }

  function closeModal(id) {
    document.getElementById(id).classList.add("hidden");
  }

  document.addEventListener("DOMContentLoaded", async () => {
    await loadDealerConfig();
    applyTranslations();
    fetchCarsFromSheet(false);

    // Language toggle (always visible in header)
    document.getElementById("lang-toggle-btn").addEventListener("click", () => {
      state.lang = state.lang === "en" ? "hi" : "en";
      saveLS("auto24_lang", state.lang);
      applyTranslations();
    });

    // Refresh from Sheet
    document.getElementById("refresh-sheet-btn").addEventListener("click", () => {
      fetchCarsFromSheet(true);
    });

    // Close modals
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    ["detail-modal", "add-car-modal", "compare-modal"].forEach((id) => {
      const m = document.getElementById(id);
      m.addEventListener("click", (e) => {
        if (e.target === m) closeModal(id);
      });
    });

    // Brand home
    document.getElementById("brand-home-btn").addEventListener("click", () => {
      state.filters.shortlistOnly = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
      renderCars();
    });

    // Search
    const onSearch = (val) => {
      state.filters.search = val;
      document.getElementById("search-input").value = val;
      document.getElementById("search-input-mobile").value = val;
      renderCars();
    };
    document.getElementById("search-input").addEventListener("input", (e) => onSearch(e.target.value));
    document.getElementById("search-input-mobile").addEventListener("input", (e) => onSearch(e.target.value));

    // Body type pills
    document.getElementById("body-type-pills").addEventListener("click", (e) => {
      const btn = e.target.closest(".body-pill");
      if (!btn) return;
      state.filters.bodyType = btn.dataset.body;
      document.querySelectorAll(".body-pill").forEach((b) => {
        const active = b.dataset.body === state.filters.bodyType;
        b.className = active
          ? "body-pill px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold bg-orange-500 text-white shadow-sm transition"
          : "body-pill px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium bg-white/10 hover:bg-white/20 text-white border border-white/15 transition";
      });
      renderCars();
    });

    // Filters
    document.getElementById("filter-city").addEventListener("change", (e) => { state.filters.city = e.target.value; renderCars(); });
    document.getElementById("filter-budget").addEventListener("change", (e) => { state.filters.budget = e.target.value; renderCars(); });
    document.getElementById("filter-fuel").addEventListener("change", (e) => { state.filters.fuel = e.target.value; renderCars(); });
    document.getElementById("filter-transmission").addEventListener("change", (e) => { state.filters.transmission = e.target.value; renderCars(); });
    document.getElementById("sort-by").addEventListener("change", (e) => { state.filters.sort = e.target.value; renderCars(); });

    const resetAllFilters = () => {
      state.filters = { search: "", bodyType: "All", city: "All", budget: "All", fuel: "All", transmission: "All", sort: "featured", shortlistOnly: false };
      document.getElementById("search-input").value = "";
      document.getElementById("search-input-mobile").value = "";
      document.getElementById("filter-city").value = "All";
      document.getElementById("filter-budget").value = "All";
      document.getElementById("filter-fuel").value = "All";
      document.getElementById("filter-transmission").value = "All";
      document.getElementById("sort-by").value = "featured";
      document.querySelectorAll(".body-pill").forEach((b) => {
        const active = b.dataset.body === "All";
        b.className = active
          ? "body-pill px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold bg-orange-500 text-white shadow-sm transition"
          : "body-pill px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium bg-white/10 hover:bg-white/20 text-white border border-white/15 transition";
      });
      renderCars();
    };
    document.getElementById("reset-filters-btn").addEventListener("click", resetAllFilters);
    document.getElementById("empty-reset-btn").addEventListener("click", resetAllFilters);

    // Wishlist view toggle
    document.getElementById("wishlist-nav-btn").addEventListener("click", () => {
      state.filters.shortlistOnly = !state.filters.shortlistOnly;
      renderCars();
    });
    document.getElementById("exit-shortlist-btn").addEventListener("click", () => {
      state.filters.shortlistOnly = false;
      renderCars();
    });

    // Delegated card actions
    document.getElementById("cars-grid").addEventListener("click", (e) => {
      const target = e.target.closest("[data-action]");
      if (!target) return;
      const action = target.dataset.action;
      const id = target.dataset.id;

      if (action === "view") {
        openCarDetail(id);
      } else if (action === "wishlist") {
        e.stopPropagation();
        if (state.wishlist.has(id)) {
          state.wishlist.delete(id);
          showToast(t("toastRemovedShortlist"), "info");
        } else {
          state.wishlist.add(id);
          showToast(t("toastAddedShortlist"));
        }
        saveLS("auto24_wishlist", Array.from(state.wishlist));
        renderCars();
      } else if (action === "wa") {
        const car = state.cars.find((c) => c.id === id);
        if (car) {
          const shareUrl = `${window.location.origin}${window.location.pathname}?car=${encodeURIComponent(car.id)}`;
          openWhatsApp(`Hi ${state.dealer.brandName || "Auto24"}, I am interested in ${car.year || ""} ${car.title} ${car.variant} (${formatINR(car.price)}).\nLink: ${shareUrl}`);
        }
      }
    });

    document.getElementById("cars-grid").addEventListener("change", (e) => {
      const cb = e.target.closest('input[data-action="compare"]');
      if (!cb) return;
      const id = cb.dataset.id;
      if (cb.checked) {
        if (state.compare.length >= 3) {
          cb.checked = false;
          showToast(t("toastCompareLimit"), "info");
          return;
        }
        if (!state.compare.includes(id)) state.compare.push(id);
      } else {
        state.compare = state.compare.filter((x) => x !== id);
      }
      renderCompareBar();
    });

    // Compare modal
    document.getElementById("clear-compare-btn").addEventListener("click", () => {
      state.compare = [];
      renderCompareBar();
      renderCars();
    });

    document.getElementById("open-compare-modal-btn").addEventListener("click", () => {
      const items = state.compare.map((id) => state.cars.find((c) => c.id === id)).filter(Boolean);
      if (items.length < 2) {
        showToast(t("toastCompareMin"), "info");
        return;
      }
      const rate = state.dealer.defaultInterestRate || 9.5;
      const rows = [
        [t("specPrice"), (c) => formatINR(c.price)],
        [t("specEmi"), (c) => formatRupees(calcEMI(c.price * 0.8, rate, 5).emi) + "/mo"],
        [t("specYear"), (c) => c.year || "-"],
        [t("specKm"), (c) => Number(c.km).toLocaleString("en-IN") + " km"],
        [t("specFuel"), (c) => c.fuel],
        [t("specTransmission"), (c) => c.transmission],
        [t("specBody"), (c) => c.bodyType],
        [t("specOwner"), (c) => c.owner],
        [t("specRtoCity"), (c) => [c.rto, c.city].filter(Boolean).join(" • ") || "-"]
      ];
      document.getElementById("compare-table-wrap").innerHTML = `
        <table class="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr class="border-b border-slate-200">
              <th class="py-3 pr-4 text-slate-400 font-bold uppercase text-[11px]">Spec</th>
              ${items.map((c) => `
                <th class="py-3 px-3 min-w-[160px]">
                  <div class="w-full h-24 rounded-xl overflow-hidden bg-slate-100 mb-2">${renderCarImage(c)}</div>
                  <div class="font-extrabold text-[#0F2544]">${c.year || ""} ${escapeHtml(c.title)}</div>
                  <div class="text-[11px] font-medium text-slate-500">${escapeHtml(c.variant)}</div>
                </th>
              `).join("")}
            </tr>
          </thead>
          <tbody>
            ${rows.map(([label, fn]) => `
              <tr class="border-b border-slate-100">
                <td class="py-2.5 pr-4 font-semibold text-slate-500">${escapeHtml(label)}</td>
                ${items.map((c) => `<td class="py-2.5 px-3 font-bold text-slate-800">${escapeHtml(fn(c))}</td>`).join("")}
              </tr>
            `).join("")}
          </tbody>
        </table>
      `;
      document.getElementById("compare-modal").classList.remove("hidden");
      lucide.createIcons();
    });

    // EMI calculator listeners
    ["emi-dp-slider", "emi-years", "emi-rate"].forEach((id) => {
      document.getElementById(id).addEventListener("input", updateDetailEMI);
    });

    // Contact buttons
    document.getElementById("detail-wa-btn").addEventListener("click", () => {
      const car = state.cars.find((c) => c.id === state.activeCarId);
      if (!car) return;
      openWhatsApp(`Hi ${state.dealer.brandName}, please share details for ${car.year || ""} ${car.title} ${car.variant} (${formatINR(car.price)}).`);
    });
    document.getElementById("detail-call-btn").addEventListener("click", triggerCall);
    document.getElementById("hero-whatsapp-btn").addEventListener("click", () => openWhatsApp(`Hi ${state.dealer.brandName}, I want to inquire about used cars.`));
    document.getElementById("contact-wa-btn").addEventListener("click", () => openWhatsApp(`Hi ${state.dealer.brandName}, I would like to visit your showroom.`));
    document.getElementById("hero-call-btn").addEventListener("click", triggerCall);
    document.getElementById("contact-call-btn").addEventListener("click", triggerCall);
    document.getElementById("contact-maps-btn").addEventListener("click", openMaps);

    // Test drive submit
    document.getElementById("test-drive-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const car = state.cars.find((c) => c.id === state.activeCarId);
      const name = document.getElementById("td-name").value.trim();
      const phone = document.getElementById("td-phone").value.trim();
      const date = document.getElementById("td-date").value;
      const carLabel = car ? `${car.year || ""} ${car.title} ${car.variant}`.trim() : "Showroom Car";

      const synced = await postToSheet({ type: "inquiry", inquiryType: "Test Drive", name, phone, car: carLabel, date, note: "" });
      e.target.reset();
      closeModal("detail-modal");
      showToast(synced ? t("toastInquirySheet") : t("toastInquiryLocal"));
    });

    // Callback submit
    document.getElementById("callback-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("cb-name").value.trim();
      const phone = document.getElementById("cb-phone").value.trim();
      const note = document.getElementById("cb-note").value.trim();
      const synced = await postToSheet({ type: "inquiry", inquiryType: "Callback", name, phone, car: "General Callback", date: "", note });
      e.target.reset();
      showToast(synced ? t("toastInquirySheet") : t("toastInquiryLocal"));
    });

    // Add Car Modal
    const openAddModal = () => {
      if (state.dealer.city) {
        document.getElementById("add-city").value = state.dealer.city.split(",")[0].trim();
      }
      document.getElementById("add-car-modal").classList.remove("hidden");
      lucide.createIcons();
    };
    document.getElementById("open-add-car-btn").addEventListener("click", openAddModal);
    document.getElementById("empty-list-btn").addEventListener("click", openAddModal);

    let selectedAddImage = null;
    function compressAddImage(file, maxW = 1200, quality = 0.82) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const scale = Math.min(1, maxW / img.width);
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            // Burn subtle Auto24 Xarsha logo watermark in bottom-right corner
            const wmImg = new Image();
            wmImg.onload = () => {
              const wmW = Math.round(canvas.width * 0.18);
              const wmH = Math.round(wmW * (wmImg.height / (wmImg.width || 1)));
              const pad = Math.round(canvas.width * 0.025);
              ctx.save();
              ctx.fillStyle = "rgba(9, 23, 44, 0.58)";
              ctx.fillRect(canvas.width - wmW - pad - 10, canvas.height - wmH - pad - 8, wmW + 20, wmH + 16);
              ctx.globalAlpha = 0.92;
              ctx.drawImage(wmImg, canvas.width - wmW - pad, canvas.height - wmH - pad, wmW, wmH);
              ctx.restore();
              const dataUrl = canvas.toDataURL("image/jpeg", quality);
              resolve({ base64: dataUrl.split(",")[1], dataUrl, mimeType: "image/jpeg", fileName: file.name.replace(/\.[^.]+$/, "") + ".jpg" });
            };
            wmImg.onerror = () => {
              const dataUrl = canvas.toDataURL("image/jpeg", quality);
              resolve({ base64: dataUrl.split(",")[1], dataUrl, mimeType: "image/jpeg", fileName: file.name.replace(/\.[^.]+$/, "") + ".jpg" });
            };
            wmImg.src = (state.dealer && state.dealer.watermarkPath) || "assets/logo.svg";
            return;
            const dataUrl = canvas.toDataURL("image/jpeg", quality);
            resolve({
              base64: dataUrl.split(",")[1],
              dataUrl,
              mimeType: "image/jpeg",
              fileName: file.name.replace(/\.[^.]+$/, "") + ".jpg"
            });
          };
          img.onerror = reject;
          img.src = reader.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }

    document.getElementById("add-image-file").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      const prev = document.getElementById("add-image-preview");
      if (!file) {
        selectedAddImage = null;
        prev.classList.add("hidden");
        return;
      }
      try {
        selectedAddImage = await compressAddImage(file);
        prev.src = selectedAddImage.dataUrl;
        prev.classList.remove("hidden");
      } catch (err) {
        showToast("Could not read image file.", "error");
      }
    });

    document.getElementById("add-car-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const newCar = {
        id: "car-" + Date.now(),
        title: document.getElementById("add-title").value.trim(),
        variant: document.getElementById("add-variant").value.trim(),
        year: Number(document.getElementById("add-year").value),
        price: Number(document.getElementById("add-price").value),
        oldPrice: 0,
        km: Number(document.getElementById("add-km").value),
        fuel: document.getElementById("add-fuel").value,
        transmission: document.getElementById("add-transmission").value,
        bodyType: document.getElementById("add-body").value,
        owner: document.getElementById("add-owner").value,
        rto: document.getElementById("add-rto").value.trim().toUpperCase(),
        city: document.getElementById("add-city").value.trim(),
        badge: "Verified",
        image: selectedAddImage ? selectedAddImage.dataUrl : normalizeImageUrl(document.getElementById("add-image").value.trim()),
        notes: document.getElementById("add-notes").value.trim(),
        status: "available"
      };

      state.cars.unshift(newCar);
      syncCityOptions();
      renderCars();
      e.target.reset();
      closeModal("add-car-modal");

      const sheetCar = Object.assign({}, newCar, {
        image: normalizeImageUrl(document.getElementById("add-image").value.trim()),
        imageBase64: selectedAddImage ? selectedAddImage.base64 : "",
        imageMimeType: selectedAddImage ? selectedAddImage.mimeType : "",
        imageName: selectedAddImage ? selectedAddImage.fileName : ""
      });
      selectedAddImage = null;
      document.getElementById("add-image-preview").classList.add("hidden");
      const synced = await postToSheet({ type: "car", car: sheetCar });
      showToast(synced ? t("toastCarPublishedSheet") : t("toastCarPublishedLocal"));
    });

    // Visitor Lead-Capture Popup (shows once after 4s unless already submitted or dismissed)
    const leadModal = document.getElementById("lead-popup-modal");
    const dismissLeadPopup = () => {
      if (leadModal) leadModal.classList.add("hidden");
      saveLS("auto24_lead_seen", Date.now());
    };
    const closeX = document.getElementById("lead-popup-close-x");
    const skipBtn = document.getElementById("lead-popup-skip");
    if (closeX) closeX.addEventListener("click", dismissLeadPopup);
    if (skipBtn) skipBtn.addEventListener("click", dismissLeadPopup);
    if (leadModal) {
      leadModal.addEventListener("click", (e) => {
        if (e.target === leadModal) dismissLeadPopup();
      });
    }

    const leadForm = document.getElementById("lead-popup-form");
    if (leadForm) {
      leadForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = document.getElementById("lp-name").value.trim();
        const phone = document.getElementById("lp-phone").value.trim();
        const note = document.getElementById("lp-note").value.trim();
        await postToSheet({
          type: "inquiry",
          inquiryType: "Visitor Popup",
          name,
          phone,
          car: "Website Visitor",
          date: "",
          note
        });
        e.target.reset();
        saveLS("auto24_lead_submitted", true);
        dismissLeadPopup();
        showToast(t("toastLeadSaved"));
      });
    }

    const alreadySubmitted = loadLS("auto24_lead_submitted", false);
    const lastSeen = Number(loadLS("auto24_lead_seen", 0));
    const oneDayMs = 24 * 60 * 60 * 1000;
    if (leadModal && !alreadySubmitted && (!lastSeen || Date.now() - lastSeen > oneDayMs)) {
      setTimeout(() => {
        const anyOpen = ["detail-modal", "add-car-modal", "compare-modal"].some(
          (id) => !document.getElementById(id).classList.contains("hidden")
        );
        if (!anyOpen) {
          leadModal.classList.remove("hidden");
          lucide.createIcons();
        }
      }, 4000);
    }
  });
})();
