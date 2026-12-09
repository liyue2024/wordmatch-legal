"use strict";

(() => {
  const rtlLiterals = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|https?:\/\/[^\s<>]+|App Store|Google Play|GitHub Pages|[A-Za-z]+(?:[A-Za-z0-9.-]*[A-Za-z0-9])?|\p{Nd}+(?:[.,:/-]\p{Nd}+)*/gu;
  const storageKey = "wordmatch.website.language";
  const hasLocale = (site, locale) => Object.prototype.hasOwnProperty.call(site.directions, locale);

  function matchLocale(value, site) {
    if (typeof value !== "string" || !value.trim()) return null;

    let locale;
    try {
      locale = new Intl.Locale(value.trim().replace(/_/g, "-"));
    } catch {
      return null;
    }

    if (hasLocale(site, locale.baseName)) return locale.baseName;

    const language = site.aliases[locale.language] ?? locale.language;
    if (language === "zh") {
      if (locale.script === "Hans" || locale.script === "Hant") return `zh-${locale.script}`;
      return ["TW", "HK", "MO"].includes(locale.region) ? "zh-Hant" : "zh-Hans";
    }
    if (language === "pt") return locale.region === "BR" ? "pt-BR" : "pt-PT";
    return hasLocale(site, language) ? language : null;
  }

  function chooseLocale(site, explicit, remembered, preferences) {
    for (const value of [explicit, remembered, ...preferences]) {
      const locale = matchLocale(value, site);
      if (locale) return locale;
    }
    return site.fallback;
  }

  function readPreference() {
    try {
      return sessionStorage.getItem(storageKey);
    } catch {
      return null;
    }
  }

  function remember(locale) {
    // Storage is optional, for example when viewing the files directly.
    try {
      sessionStorage.setItem(storageKey, locale);
    } catch {
      return;
    }
  }

  function rememberOnPage(locale) {
    // A manual choice survives reloading an App link without rewriting its URL.
    try {
      history.replaceState({ ...history.state, wordMatchLocale: locale }, "");
    } catch {
      // The tab's preference remains available when history cannot be edited.
    }
  }

  function isolate(text, direction) {
    return direction === "rtl" ? text.replace(rtlLiterals, token => `\u2066${token}\u2069`) : text;
  }

  function translatedContent(value, strings, links, direction) {
    if (typeof value === "string") return [isolate(value, direction)];

    return value.map(part => {
      if (typeof part === "string") return isolate(part, direction);

      const { href, labelKey, isolateDirection } = links[part[0]];
      const anchor = document.createElement("a");
      anchor.setAttribute("href", href);
      if (direction === "rtl" || isolateDirection) {
        const label = document.createElement("bdi");
        label.dir = isolateDirection ?? "auto";
        label.textContent = strings[labelKey];
        anchor.append(label);
      } else {
        anchor.textContent = strings[labelKey];
      }
      return anchor;
    });
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { matchLocale, chooseLocale, isolate };
    return;
  }

  const site = window.wordMatchLocales;
  const menu = document.querySelector("[data-language]");
  if (!site || !menu) return;

  const textTargets = Array.from(document.querySelectorAll("[data-i18n]"));
  const labels = Array.from(document.querySelectorAll("[data-i18n-label]"));
  const metadata = Array.from(document.querySelectorAll("[data-i18n-content]"));
  const root = document.documentElement;

  function render(locale) {
    const strings = site.strings[locale];
    const direction = site.directions[locale];
    root.lang = locale;
    root.dir = direction;
    menu.dir = direction;

    for (const element of textTargets) {
      const content = translatedContent(strings[element.dataset.i18n], strings, site.links, direction);
      element.replaceChildren(...content);
    }

    for (const element of labels) {
      element.setAttribute("aria-label", isolate(strings[element.dataset.i18nLabel], direction));
    }
    for (const element of metadata) {
      element.setAttribute("content", isolate(strings[element.dataset.i18nContent], direction));
    }

    menu.value = locale;
  }

  const explicit = matchLocale(new URLSearchParams(location.search).get("lang"), site);
  const preferences = navigator.languages?.length ? navigator.languages : [navigator.language];
  const pageChoice = matchLocale(history.state?.wordMatchLocale, site);
  const locale = chooseLocale(site, pageChoice ?? explicit, readPreference(), preferences);
  render(locale);
  if (pageChoice || explicit) remember(locale);
  menu.closest(".language").hidden = false;

  menu.addEventListener("change", () => {
    const selected = matchLocale(menu.value, site);
    if (!selected) return;
    render(selected);
    remember(selected);
    rememberOnPage(selected);
  });

  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    const restored = chooseLocale(site, null, readPreference(), [root.lang, ...preferences]);
    if (restored === root.lang) return;
    render(restored);
    rememberOnPage(restored);
  });
})();
