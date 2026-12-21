(function () {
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
    dealer: {}
  };

  function t(key) {
    const dict = (window.I18N && window.I18N[state.lang]) || (window.I18N && window.I18N.en) || {};
    return dict[key] !== undefined ? dict[key] : key;
  }

  function applyTranslations() {
    const isHi = state.lang === "hi";
    const d = state.dealer;
    document.documentElement.lang = state.lang;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });

    document.getElementById("lang-toggle-text").textContent = t("langToggleLabel");

    const brand = d.brandName || "Auto24";
    const tagline = isHi ? (d.taglineHi || d.taglineEn || "") : (d.taglineEn || d.taglineHi || "");
    const logo = d.logoPath || "assets/logo.svg";

    document.title = `${t("navAbout")} — ${brand}`;
    document.getElementById("nav-brand-name").textContent = brand;
    document.getElementById("nav-brand-sub").textContent = d.poweredBy || "Powered by Xarsha";
    document.getElementById("nav-brand-logo").src = logo;

    const about = d.about || {};
    document.getElementById("about-story-text").textContent = isHi
      ? (about.storyHi || about.storyEn || "")
      : (about.storyEn || about.storyHi || "");

    const founder = d.founder || {};
    document.getElementById("founder-photo").src = founder.photo || "assets/founder.png";
    document.getElementById("founder-name").textContent = founder.name || t("founderNameFallback");
    document.getElementById("founder-role").textContent = isHi ? (founder.roleHi || "संस्थापक") : (founder.roleEn || "Founder");
    document.getElementById("founder-bio").textContent = isHi ? (founder.bioHi || founder.bioEn || "") : (founder.bioEn || founder.bioHi || "");

    const dev = d.developer || {};
    document.getElementById("dev-photo").src = dev.photo || "assets/developer.png";
    document.getElementById("dev-name").textContent = dev.name || "Manish Gupta";
    document.getElementById("dev-role").textContent = isHi ? (dev.roleHi || "वेब डेवलपर") : (dev.roleEn || "Web Developer");
    document.getElementById("dev-bio").textContent = isHi ? (dev.bioHi || dev.bioEn || "") : (dev.bioEn || dev.bioHi || "");

    document.getElementById("footer-brand-logo").src = logo;
    document.getElementById("footer-brand-name").textContent = brand;
    document.getElementById("footer-tagline").textContent = d.poweredBy || "Powered by Xarsha";
    document.getElementById("footer-address").textContent = (isHi ? (d.addressHi || d.addressEn) : (d.addressEn || d.addressHi)) || t("addressNotSet");
    document.getElementById("footer-phone").textContent = d.phone || t("phoneNotSet");
    document.getElementById("footer-dev-photo").src = dev.photo || "assets/developer.png";
    document.getElementById("footer-dev-name").textContent = dev.name || "Manish Gupta";
    document.getElementById("footer-dev-role").textContent = isHi ? (dev.roleHi || "वेब डेवलपर") : (dev.roleEn || "Web Developer");
    document.getElementById("footer-year").textContent = new Date().getFullYear();

    const ld = {
      "@context": "https://schema.org",
      "@type": "AutoDealer",
      "name": brand,
      "description": about.storyEn || tagline,
      "telephone": d.phone || undefined,
      "address": d.addressEn || undefined
    };
    const ldEl = document.getElementById("seo-jsonld");
    if (ldEl) ldEl.textContent = JSON.stringify(ld);

    lucide.createIcons();
  }

  document.addEventListener("DOMContentLoaded", async () => {
    try {
      const res = await fetch("config/dealer.json", { cache: "no-store" });
      if (res.ok) state.dealer = await res.json();
    } catch (e) {}

    applyTranslations();

    document.getElementById("lang-toggle-btn").addEventListener("click", () => {
      state.lang = state.lang === "en" ? "hi" : "en";
      saveLS("auto24_lang", state.lang);
      applyTranslations();
    });
  });
})();
