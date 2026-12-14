/*
 * Kola s AI. Prohlížeč pošle serverové funkci (netlify/functions/kolo.mjs) jen název hesla.
 * Funkce si text stáhne z Wikipedie, nechá jazykový model vybrat dvě fakta a vymyslet lež
 * a pravdivá tvrzení ověří citací z hesla. Klíč k modelu drží server, hráč žádný nepotřebuje.
 */
const AI = (() => {
  const ENDPOINT = "/api/kolo";
  const TIMEOUT_MS = 32000; // víc než limity ve funkci, ať o chybě rozhodne ona

  // Po otevření přímo z disku serverová funkce neexistuje
  const supported = location.protocol === "http:" || location.protocol === "https:";

  // permanent: AI kola do konce návštěvy vypneme (chybí funkce nebo klíč, došel kredit)
  // silent: hráči nic nehlásíme, prostě hraje bez AI
  function aiError(message, { permanent = false, silent = false, credit = false } = {}) {
    return Object.assign(new Error(message), { permanent, silent, credit });
  }

  function errorFor(status, code) {
    if (status === 402 || code === "credit") {
      return aiError("Kredit na kola s AI došel.", { permanent: true, credit: true });
    }
    // Na Netlify chybí klíč, nebo funkce na tomhle serveru vůbec neběží (místní náhled)
    if (code === "no-key" || ([404, 405, 501].includes(status) && !code)) {
      return aiError("", { permanent: true, silent: true });
    }
    if (status === 429) return aiError("Hrajete rychleji, než AI stíhá.");
    if (code === "unverified") return aiError("AI tentokrát nedoložila fakta citací z hesla.");
    if (code === "short" || code === "not-found") return aiError("", { silent: true });
    return aiError("AI teď neodpovídá.");
  }

  async function buildRound(article, { avoid = [], signal } = {}) {
    // Vlastní časový limit, navázaný na zrušení celého požadavku
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort);

    let resp;
    try {
      resp = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: article.title, lang: article.lang, avoid }),
        signal: controller.signal
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw aiError("AI teď neodpovídá.");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }

    let data = {};
    try {
      data = await resp.json();
    } catch { /* chybová odpověď nemusí být JSON */ }
    if (!resp.ok) throw errorFor(resp.status, data.error);

    const [first, second] = data.truths || [];
    if (!first || !second || !data.lie?.text) throw aiError("AI vrátila neúplné kolo.");

    return {
      claims: Generator.shuffle([
        { text: first.text, isLie: false, quote: first.quote },
        { text: second.text, isLie: false, quote: second.quote },
        // Citace u lži po odhalení ukáže, jak to na Wikipedii stojí doopravdy
        { text: data.lie.text, isLie: true, quote: data.lie.quote }
      ]),
      explanation: data.explanation || "Tohle tvrzení si vymyslela AI tak, aby znělo stejně věrohodně jako fakta z Wikipedie.",
      facts: [first.text, second.text]
    };
  }

  return { supported, buildRound };
})();
