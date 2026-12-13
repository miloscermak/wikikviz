/*
 * Volitelný režim s AI (Gemini, vlastní API klíč hráče).
 * Model vybere dvě fakta z hesla a vymyslí třetí, smyšlené tvrzení.
 * Každé pravdivé tvrzení musí doložit doslovnou citací z hesla. Citace ověřujeme,
 * aby se mezi „pravdy“ nedostala halucinace.
 */
const AI = (() => {
  const API_BASE = "https://generativelanguage.googleapis.com/v1beta";
  // Alias na nejnovější model Flash. Kdyby přestal existovat, najdeme jiný přes seznam modelů.
  const DEFAULT_MODEL = "gemini-flash-latest";
  const MODEL_STORAGE_KEY = "wikikviz.geminiModel";

  function normalize(str) {
    return String(str)
      .toLowerCase()
      .replace(/[„“”"'«»‚‘’]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Je citace opravdu v textu hesla? Tolerujeme drobné odchylky (interpunkce, mezery).
  function isQuoted(quote, text) {
    const q = normalize(quote);
    const t = normalize(text);
    if (q.length < 25) return false;
    if (t.includes(q)) return true;
    const words = q.split(" ");
    if (words.length < 6) return false;
    let hits = 0;
    let total = 0;
    for (let i = 0; i + 3 <= words.length; i++) {
      total++;
      if (t.includes(words.slice(i, i + 3).join(" "))) hits++;
    }
    return hits / total >= 0.75;
  }

  async function request(model, apiKey, body) {
    return fetch(`${API_BASE}/models/${model}:generateContent`, {
      method: "POST",
      // Klíč posíláme v hlavičce, ne v URL, aby nezůstával v historii a logech
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(body)
    });
  }

  // Najde dostupný model Flash, když alias nefunguje
  async function discoverModel(apiKey) {
    const resp = await fetch(`${API_BASE}/models?pageSize=200`, { headers: { "x-goog-api-key": apiKey } });
    if (!resp.ok) return null;
    const data = await resp.json();
    const flash = (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map((m) => m.name.replace(/^models\//, ""))
      .filter((name) => /flash/.test(name) && !/lite|image|tts|live|audio|thinking|exp|preview/.test(name))
      .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
    return flash[0] || null;
  }

  function buildPrompt(article, text, avoid) {
    const english = article.lang === "en";
    const avoidBlock = avoid.length
      ? `\nTato fakta už ve hře padla, vyber jiná:\n${avoid.map((a) => `- ${a}`).join("\n")}\n`
      : "";
    return `Jsi redaktor vědomostní hry „Dvě pravdy, jedna lež“. Dostaneš text hesla z Wikipedie „${article.title}“.

Úkol:
1. Vyber z textu DVA zajímavé, méně známé a jasně ověřitelné fakty. Každý přepiš jako jednu samostatně srozumitelnou větu (100–170 znaků).
2. Ke každému faktu přidej doslovnou citaci z textu (zkopírovaný úsek 40–200 znaků), která ho dokládá.
3. Vymysli TŘETÍ tvrzení, které je nepravdivé, ale zní stejně věcně a věrohodně. Musí se týkat stejného tématu, mít podobnou délku a stejný styl. Nesmí být v rozporu s obecně známými fakty tak očividně, aby se dalo snadno uhodnout.
4. Napiš 1–2 věty vysvětlení, proč je třetí tvrzení nepravdivé a jak to bylo doopravdy (pokud to text uvádí).
${english ? "Tvrzení piš anglicky, vysvětlení česky." : "Piš přirozenou, kultivovanou češtinou."}
${avoidBlock}
Vrať POUZE JSON:
{"truth1": "...", "quote1": "...", "truth2": "...", "quote2": "...", "lie": "...", "explanation": "..."}

TEXT HESLA:
${text}`;
  }

  function parseJson(raw) {
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    return JSON.parse(cleaned);
  }

  async function buildRound(article, apiKey, { avoid = [] } = {}) {
    // Modelu posíláme jen souvislý text, bez seznamů literatury a odkazů
    const text = Generator.proseParagraphs(article.extract).join("\n").slice(0, 9000);
    const body = {
      contents: [{ parts: [{ text: buildPrompt(article, text, avoid) }] }],
      generationConfig: { temperature: 0.9, responseMimeType: "application/json" }
    };

    let model = localStorage.getItem(MODEL_STORAGE_KEY) || DEFAULT_MODEL;
    let resp = await request(model, apiKey, body);
    if (resp.status === 404) {
      const found = await discoverModel(apiKey);
      if (found) {
        model = found;
        localStorage.setItem(MODEL_STORAGE_KEY, model);
        resp = await request(model, apiKey, body);
      }
    }

    if (resp.status === 400 || resp.status === 401 || resp.status === 403) {
      throw new Error("Gemini odmítlo API klíč. Zkontrolujte ho v Nastavení.");
    }
    if (resp.status === 429) throw new Error("Gemini má teď vyčerpaný limit dotazů.");
    if (!resp.ok) throw new Error(`Gemini vrátilo chybu ${resp.status}.`);

    const data = await resp.json();
    const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    let parsed;
    try {
      parsed = parseJson(raw);
    } catch {
      throw new Error("Gemini vrátilo odpověď v nečekaném formátu.");
    }

    const { truth1, truth2, quote1, quote2, lie, explanation } = parsed;
    if (![truth1, truth2, lie].every((s) => typeof s === "string" && s.trim().length > 20)) {
      throw new Error("Gemini nevrátilo tři použitelná tvrzení.");
    }
    if (!isQuoted(quote1 || "", article.extract) || !isQuoted(quote2 || "", article.extract)) {
      throw new Error("Gemini nedoložilo fakta citací z hesla.");
    }

    return {
      claims: Generator.shuffle([
        { text: truth1.trim(), isLie: false, quote: quote1.trim() },
        { text: truth2.trim(), isLie: false, quote: quote2.trim() },
        { text: lie.trim(), isLie: true }
      ]),
      explanation: (explanation || "Tohle tvrzení si vymyslela AI tak, aby znělo stejně věrohodně jako fakta z Wikipedie.").trim(),
      facts: [truth1.trim(), truth2.trim()]
    };
  }

  return { buildRound };
})();
