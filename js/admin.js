(function () {
  // Embedded salted SHA-256 credentials (no plaintext username/password stored)
  // Default login: username = "admin", password = "Auto24@2026"
  // Use the built-in "Change Credentials" tool inside the Admin Panel to generate new hashes.
  const AUTH_CONFIG = {
    salt: "auto24_salt_v1::",
    usernameHash: "5f05dec7a11e62da37f92bafef60009bfaf486e9793e615f65db31c9d0ea57e9",
    passwordHash: "2d890babb7d76883e419bcec95e287bb33bbc9d4b1665c641bb0a81804ce50fe"
  };

  // Pure-JS SHA-256 fallback so login works even on local file:// (where crypto.subtle is unavailable)
  function sha256Fallback(ascii) {
    function rightRotate(v, amt) { return (v >>> amt) | (v << (32 - amt)); }
    const maxWord = Math.pow(2, 32);
    let result = "";
    const words = [];
    const asciiBitLength = ascii.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += "\x80";
    while ((ascii.length % 64) - 56) ascii += "\x00";
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 = hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] = i < 16 ? w[i] : (
            w[i - 16] +
            (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
            w[i - 7] +
            (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
          ) | 0);
        const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  async function sha256Hex(str) {
    const encoded = new TextEncoder().encode(str);
    if (window.crypto && window.crypto.subtle) {
      const buf = await window.crypto.subtle.digest("SHA-256", encoded);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    // UTF-8 byte string for fallback
    let bin = "";
    encoded.forEach((b) => { bin += String.fromCharCode(b); });
    return sha256Fallback(bin);
  }

  function loadLS(key, fallback) {
    try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : fallback; } catch (e) { return fallback; }
  }
  function saveLS(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  const state = {
    lang: loadLS("auto24_lang", "en"),
    dealer: {},
    cars: []
  };

  function showToast(msg, type = "success") {
    const c = document.getElementById("toast-container");
    const cls = type === "error" ? "bg-red-600 text-white" : type === "info" ? "bg-[#0F2544] text-white" : "bg-emerald-600 text-white";
    const el = document.createElement("div");
    el.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-semibold animate-fade ${cls}`;
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function isLoggedIn() {
    try { return sessionStorage.getItem("auto24_admin_auth") === "1"; } catch (e) { return false; }
  }
  function setLoggedIn(flag) {
    try {
      if (flag) sessionStorage.setItem("auto24_admin_auth", "1");
      else sessionStorage.removeItem("auto24_admin_auth");
    } catch (e) {}
  }

  function updateLanguageUI() {
    const isHi = state.lang === "hi";
    document.documentElement.lang = state.lang;
    const navLang = document.getElementById("lang-toggle-text");
    if (navLang) navLang.textContent = isHi ? "English" : "हिंदी";
    const loginLang = document.getElementById("login-lang-text");
    if (loginLang) loginLang.textContent = isHi ? "English" : "हिंदी";
    const lTitle = document.getElementById("login-title");
    if (lTitle) lTitle.textContent = isHi ? "डीलर और एडमिन पोर्टल" : "Dealer & Admin Portal";
    const lSub = document.getElementById("login-sub");
    if (lSub) lSub.textContent = isHi ? "बलिया, उत्तर प्रदेश • पावर्ड बाय Xarsha" : "Ballia, Uttar Pradesh • Powered by Xarsha";
    const uLbl = document.getElementById("login-user-label");
    if (uLbl) uLbl.textContent = isHi ? "एडमिन यूज़रनेम" : "Admin Username";
    const pLbl = document.getElementById("login-pass-label");
    if (pLbl) pLbl.textContent = isHi ? "पासवर्ड" : "Password";
    const subBtn = document.getElementById("login-submit-btn");
    if (subBtn) subBtn.textContent = isHi ? "पोर्टल में साइन इन करें" : "Sign In to Portal";
    const backTxt = document.getElementById("back-home-text");
    if (backTxt) backTxt.textContent = isHi ? "शोरूम पर वापस जाएं" : "Back to Showroom";
    document.getElementById("dash-title").textContent = isHi ? "एडमिन डैशबोर्ड" : "Admin Dashboard";
    document.getElementById("logout-btn-text").textContent = isHi ? "लॉगआउट" : "Logout";
  }

  function showView() {
    const authed = isLoggedIn();
    document.getElementById("login-section").classList.toggle("hidden", authed);
    document.getElementById("dashboard-section").classList.toggle("hidden", !authed);
    document.getElementById("logout-btn").classList.toggle("hidden", !authed);
    const topbar = document.getElementById("admin-topbar");
    if (topbar) topbar.classList.toggle("hidden", !authed);
    if (authed) {
      populateDealerForm();
      loadSheetCars();
    }
    lucide.createIcons();
  }

  function populateDealerForm() {
    const d = state.dealer || {};
    document.getElementById("cfg-brand").value = d.brandName || "";
    document.getElementById("cfg-owner").value = d.ownerName || "";
    document.getElementById("cfg-phone").value = d.phone || "";
    document.getElementById("cfg-whatsapp").value = d.whatsapp || "";
    document.getElementById("cfg-city").value = d.city || "";
    document.getElementById("cfg-address-en").value = d.addressEn || "";
    document.getElementById("cfg-address-hi").value = d.addressHi || "";
    document.getElementById("cfg-maps").value = d.googleMapsUrl || "";
    document.getElementById("cfg-script").value = d.appsScriptUrl || "";
    document.getElementById("cfg-form").value = d.googleFormUrl || "";
  }

  async function loadSheetCars() {
    const listEl = document.getElementById("admin-cars-list");
    const url = String((state.dealer && state.dealer.appsScriptUrl) || "").trim();
    if (!url) {
      listEl.innerHTML = `<div class="text-xs text-slate-500 py-4 text-center">Set <code>appsScriptUrl</code> in <code>config/dealer.json</code> to load live cars from Google Sheets.</div>`;
      return;
    }
    listEl.innerHTML = `<div class="text-xs text-slate-500 py-4 text-center">Loading cars from Google Sheet...</div>`;
    try {
      const res = await fetch(url, { cache: "no-store" });
      const data = await res.json();
      const cars = Array.isArray(data) ? data : (data.cars || []);
      state.cars = cars;
      const statEl = document.getElementById("stat-admin-cars");
      if (statEl) statEl.textContent = cars.length;
      const invBadge = document.getElementById("tab-inv-count");
      if (invBadge) invBadge.textContent = cars.length;
      if (cars.length === 0) {
        listEl.innerHTML = `<div class="text-center py-10 px-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200">
          <div class="text-sm font-bold text-[#0F2544]">No cars listed yet</div>
          <div class="text-xs text-slate-500 mt-1">Switch to the "Add Car" tab to publish your first vehicle.</div>
        </div>`;
        return;
      }
      listEl.innerHTML = cars.map((c) => `
        <div class="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50/80 hover:bg-orange-50/40 border border-slate-200/80 transition">
          <div class="flex items-center gap-3 min-w-0">
            ${c.image
              ? `<img src="${escapeHtml(c.image)}" alt="" class="w-16 h-12 rounded-xl object-cover border border-slate-200 shrink-0" />`
              : `<div class="w-16 h-12 rounded-xl bg-slate-200/70 flex items-center justify-center text-slate-400 shrink-0"><i data-lucide="car-front" class="w-5 h-5"></i></div>`}
            <div class="min-w-0">
              <div class="font-extrabold text-sm text-[#0F2544] truncate">${escapeHtml(c.year || "")} ${escapeHtml(c.title || "")} ${escapeHtml(c.variant || "")}</div>
              <div class="text-xs text-slate-500 mt-0.5 truncate">${escapeHtml(c.rto || "")} • ${escapeHtml(c.city || "")} • ${Number(c.km || 0).toLocaleString("en-IN")} km • ${escapeHtml(c.fuel || "")}</div>
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="font-extrabold text-sm sm:text-base text-orange-600">₹${Number(c.price || 0).toLocaleString("en-IN")}</div>
            <span class="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 uppercase">${escapeHtml(c.status || "available")}</span>
          </div>
        </div>
      `).join("");
      lucide.createIcons();
    } catch (err) {
      listEl.innerHTML = `<div class="text-xs text-red-600 py-4 text-center">Failed to fetch from Apps Script URL.</div>`;
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    try {
      const res = await fetch("config/dealer.json", { cache: "no-store" });
      if (res.ok) state.dealer = await res.json();
    } catch (e) {}

    if (state.dealer.brandName) {
      document.getElementById("nav-brand-name").textContent = state.dealer.brandName;
    }
    if (state.dealer.logoPath) {
      document.getElementById("nav-brand-logo").src = state.dealer.logoPath;
    }

    updateLanguageUI();
    showView();

    // Language toggle
    document.getElementById("lang-toggle-btn").addEventListener("click", () => {
      state.lang = state.lang === "en" ? "hi" : "en";
      saveLS("auto24_lang", state.lang);
      updateLanguageUI();
    });

    // Dashboard segmented tabs
    const tabBtns = document.querySelectorAll(".admin-tab-btn");
    const tabPanels = document.querySelectorAll(".admin-tab-panel");
    tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.adminTab;
        tabBtns.forEach((b) => {
          const active = b.dataset.adminTab === target;
          b.className = active
            ? "admin-tab-btn flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white shadow-sm"
            : "admin-tab-btn flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition text-slate-600 hover:bg-slate-100";
        });
        tabPanels.forEach((p) => p.classList.toggle("hidden", p.id !== `tab-panel-${target}`));
        lucide.createIcons();
      });
    });

    // Login screen language toggle
    const loginLangBtn = document.getElementById("login-lang-toggle-btn");
    if (loginLangBtn) {
      loginLangBtn.addEventListener("click", () => {
        state.lang = state.lang === "en" ? "hi" : "en";
        saveLS("auto24_lang", state.lang);
        updateLanguageUI();
      });
    }

    // Show / Hide Password toggle
    const togglePassBtn = document.getElementById("toggle-password-btn");
    const passInput = document.getElementById("login-password");
    if (togglePassBtn && passInput) {
      togglePassBtn.addEventListener("click", () => {
        const isHidden = passInput.type === "password";
        passInput.type = isHidden ? "text" : "password";
        togglePassBtn.textContent = isHidden ? "Hide" : "Show";
      });
    }

    // Login submit
    document.getElementById("login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const user = document.getElementById("login-username").value.trim();
      const pass = document.getElementById("login-password").value;
      const errBox = document.getElementById("login-error");
      errBox.classList.add("hidden");

      const uHash = await sha256Hex(AUTH_CONFIG.salt + user);
      const pHash = await sha256Hex(AUTH_CONFIG.salt + pass);

      if (uHash === AUTH_CONFIG.usernameHash && pHash === AUTH_CONFIG.passwordHash) {
        setLoggedIn(true);
        e.target.reset();
        showToast("Welcome back! Logged in.");
        showView();
      } else {
        errBox.textContent = state.lang === "hi" ? "गलत यूज़रनेम या पासवर्ड।" : "Invalid username or password.";
        errBox.classList.remove("hidden");
      }
    });

    // Logout
    document.getElementById("logout-btn").addEventListener("click", () => {
      setLoggedIn(false);
      showToast("Logged out.", "info");
      showView();
    });

  let selectedAdminImage = null;

  function compressImageToBase64(file, maxW = 1200, quality = 0.82) {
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

    document.getElementById("adm-image-file").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      const prev = document.getElementById("adm-image-preview");
      if (!file) {
        selectedAdminImage = null;
        prev.classList.add("hidden");
        return;
      }
      try {
        selectedAdminImage = await compressImageToBase64(file);
        prev.src = selectedAdminImage.dataUrl;
        prev.classList.remove("hidden");
      } catch (err) {
        showToast("Could not read image file.", "error");
      }
    });

    // Add car from Admin Panel
    document.getElementById("admin-add-car-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const url = String((state.dealer && state.dealer.appsScriptUrl) || "").trim();
      if (!url) {
        showToast("Please set appsScriptUrl in config/dealer.json first.", "error");
        return;
      }
      const car = {
        id: "car-" + Date.now(),
        title: document.getElementById("adm-title").value.trim(),
        variant: document.getElementById("adm-variant").value.trim(),
        year: Number(document.getElementById("adm-year").value),
        price: Number(document.getElementById("adm-price").value),
        oldPrice: Number(document.getElementById("adm-oldprice").value || 0),
        km: Number(document.getElementById("adm-km").value),
        fuel: document.getElementById("adm-fuel").value,
        transmission: document.getElementById("adm-trans").value,
        bodyType: document.getElementById("adm-body").value,
        owner: document.getElementById("adm-owner").value,
        rto: document.getElementById("adm-rto").value.trim().toUpperCase(),
        city: document.getElementById("adm-city").value.trim(),
        badge: "Verified",
        image: document.getElementById("adm-image").value.trim(),
        imageBase64: selectedAdminImage ? selectedAdminImage.base64 : "",
        imageMimeType: selectedAdminImage ? selectedAdminImage.mimeType : "",
        imageName: selectedAdminImage ? selectedAdminImage.fileName : "",
        notes: document.getElementById("adm-notes").value.trim(),
        status: "available"
      };
      try {
        await fetch(url, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ type: "car", car })
        });
        e.target.reset();
        selectedAdminImage = null;
        document.getElementById("adm-image-preview").classList.add("hidden");
        showToast("Car & photo uploaded to Google Drive & Sheet!");
        setTimeout(loadSheetCars, 1200);
      } catch (err) {
        showToast("Failed to save car to Google Sheet.", "error");
      }
    });

    document.getElementById("admin-refresh-btn").addEventListener("click", loadSheetCars);

    // Download updated config/dealer.json
    document.getElementById("export-dealer-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const updated = Object.assign({}, state.dealer, {
        brandName: document.getElementById("cfg-brand").value.trim(),
        ownerName: document.getElementById("cfg-owner").value.trim(),
        phone: document.getElementById("cfg-phone").value.trim(),
        whatsapp: document.getElementById("cfg-whatsapp").value.trim(),
        city: document.getElementById("cfg-city").value.trim(),
        addressEn: document.getElementById("cfg-address-en").value.trim(),
        addressHi: document.getElementById("cfg-address-hi").value.trim(),
        googleMapsUrl: document.getElementById("cfg-maps").value.trim(),
        appsScriptUrl: document.getElementById("cfg-script").value.trim(),
        googleFormUrl: document.getElementById("cfg-form").value.trim()
      });
      const blob = new Blob([JSON.stringify(updated, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "dealer.json";
      a.click();
      URL.revokeObjectURL(a.href);
      showToast("Updated dealer.json downloaded! Replace config/dealer.json in your repo.");
    });

    // Hash Generator for changing embedded credentials
    document.getElementById("hash-gen-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const newU = document.getElementById("new-user").value.trim();
      const newP = document.getElementById("new-pass").value;
      const uH = await sha256Hex(AUTH_CONFIG.salt + newU);
      const pH = await sha256Hex(AUTH_CONFIG.salt + newP);
      const out = document.getElementById("hash-output");
      out.textContent = `usernameHash: "${uH}",\npasswordHash: "${pH}"`;
      out.classList.remove("hidden");
      showToast("New SHA-256 hashes generated! Paste into js/admin.js.");
    });
  });
})();
