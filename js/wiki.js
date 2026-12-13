/*
 * Komunikace s Wikipedií: našeptávač hesel, stažení textu hesla, náhledový obrázek.
 * Všechno běží přímo z prohlížeče přes veřejné API (CORS přes origin=*).
 */
const Wiki = (() => {
  const summaryCache = new Map();

  function apiUrl(lang, params) {
    const url = new URL(`https://${lang}.wikipedia.org/w/api.php`);
    const all = { format: "json", formatversion: "2", origin: "*", ...params };
    Object.entries(all).forEach(([key, value]) => url.searchParams.set(key, value));
    return url.toString();
  }

  // Jednotné zpracování chyb, aby hráč dostal srozumitelnou hlášku místo technické
  async function getJson(url, signal) {
    let resp;
    try {
      resp = await fetch(url, { signal });
    } catch (err) {
      if (err.name === "AbortError") throw err;
      throw new Error("Wikipedie teď není dostupná. Jste připojeni k internetu?");
    }
    if (resp.status === 429) {
      throw new Error("Wikipedie právě dostává příliš mnoho dotazů. Zkuste to prosím za chvilku.");
    }
    if (!resp.ok) throw new Error(`Wikipedie odpověděla chybou ${resp.status}.`);
    try {
      return await resp.json();
    } catch {
      throw new Error("Wikipedie vrátila nečitelnou odpověď. Zkuste to znovu.");
    }
  }

  function absoluteUrl(src) {
    if (!src) return "";
    return src.startsWith("//") ? `https:${src}` : src;
  }

  function articleUrl(title, lang) {
    return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
  }

  /* ---------- Našeptávač ---------- */

  async function suggest(query, lang, signal) {
    const url = `https://${lang}.wikipedia.org/w/rest.php/v1/search/title?q=${encodeURIComponent(query)}&limit=7`;
    const data = await getJson(url, signal);
    return (data.pages || [])
      .filter((p) => !/rozcestník|disambiguation/i.test(p.description || ""))
      .slice(0, 6)
      .map((p) => ({
        title: p.title,
        description: p.description || "",
        thumb: absoluteUrl(p.thumbnail?.url)
      }));
  }

  /* ---------- Heslo ---------- */

  const PAGE_PARAMS = {
    action: "query",
    redirects: "1",
    prop: "extracts|info|pageimages|pageprops|description",
    explaintext: "1",
    inprop: "url",
    piprop: "thumbnail",
    pithumbsize: "320",
    ppprop: "disambiguation"
  };

  async function fetchPage(title, lang, signal) {
    const data = await getJson(apiUrl(lang, { ...PAGE_PARAMS, titles: title }), signal);
    return data?.query?.pages?.[0] || null;
  }

  function isUsable(page) {
    return Boolean(
      page && !page.missing && !page.invalid &&
      !page.pageprops?.disambiguation &&
      (page.extract || "").length >= 500
    );
  }

  async function searchTitles(query, lang, signal) {
    const data = await getJson(apiUrl(lang, {
      action: "query",
      generator: "search",
      gsrsearch: query,
      gsrlimit: "5",
      prop: "pageprops",
      ppprop: "disambiguation"
    }), signal);
    return (data?.query?.pages || [])
      .filter((p) => !p.pageprops?.disambiguation)
      .sort((a, b) => a.index - b.index)
      .map((p) => p.title);
  }

  // Nejdřív zkusí přesný název hesla (jeden dotaz), teprve pak fulltextové hledání
  async function loadArticle(query, lang, signal) {
    let page = await fetchPage(query, lang, signal);

    if (!isUsable(page)) {
      const titles = await searchTitles(query, lang, signal);
      if (!titles.length) {
        throw new Error(`Na Wikipedii jsem k „${query}“ nic nenašel. Zkuste jiný název.`);
      }
      for (const title of titles.slice(0, 2)) {
        page = await fetchPage(title, lang, signal);
        if (isUsable(page)) break;
      }
      if (!isUsable(page)) {
        throw new Error(`Heslo „${titles[0]}“ je na hru příliš krátké. Zkuste jiné téma.`);
      }
    }

    return {
      title: page.title,
      url: page.fullurl || articleUrl(page.title, lang),
      description: page.description || "",
      image: absoluteUrl(page.thumbnail?.source),
      lang,
      extract: page.extract
    };
  }

  // Témata v nabídce jsou česky; pro anglickou Wikipedii najde odpovídající heslo
  async function translateTitle(csTitle, lang, signal) {
    if (lang === "cs") return csTitle;
    const data = await getJson(apiUrl("cs", {
      action: "query",
      titles: csTitle,
      redirects: "1",
      prop: "langlinks",
      lllang: lang
    }), signal);
    return data?.query?.pages?.[0]?.langlinks?.[0]?.title || csTitle;
  }

  // Obrázek a krátký popis pro ručně připravené otázky (nevadí, když selže)
  async function fetchSummary(title, lang = "cs") {
    const key = `${lang}:${title}`;
    if (summaryCache.has(key)) return summaryCache.get(key);
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`;
    const data = await getJson(url);
    const summary = {
      image: absoluteUrl(data.thumbnail?.source),
      description: data.description || ""
    };
    summaryCache.set(key, summary);
    return summary;
  }

  return { suggest, loadArticle, translateTitle, fetchSummary, articleUrl };
})();
