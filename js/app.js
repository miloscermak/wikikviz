/*
 * Hlavní logika hry: stav, vykreslení kola, tipování, skóre, vyhledávání a nastavení.
 */
(() => {
  "use strict";

  /* ---------- Úložiště (localStorage může být v soukromém režimu nedostupné) ---------- */

  const STORAGE = {
    lang: "wikikviz.lang",
    ai: "wikikviz.ai",                 // "off", když hráč AI kola vypnul
    best: "wikikviz.bestStreak",
    seen: "wikikviz.seenCurated",
    supported: "wikikviz.supported"    // kdy hráč naposledy klikl na příspěvek
  };

  // Stripe Payment Link pro dobrovolný příspěvek (stejný jako u projektu SLOVO)
  const DONATE_URL = "https://buy.stripe.com/dRmcN50xf2So7eybO93ZK00";
  // Velkou výzvu k příspěvku ukážeme, až hráč odehraje tolik kol
  const SUPPORT_AFTER_ROUNDS = 3;
  // Kdo na příspěvek klikl, toho výzvou dva měsíce neotravujeme
  const SUPPORT_QUIET_DAYS = 60;

  const store = {
    get(key) {
      try { return localStorage.getItem(key); } catch { return null; }
    },
    set(key, value) {
      try { localStorage.setItem(key, value); } catch { /* bez úložiště hra funguje dál */ }
    },
    remove(key) {
      try { localStorage.removeItem(key); } catch { /* viz výše */ }
    }
  };

  // Převzetí jazyka z první verze kvízu. Vlastní klíče ke Gemini už hra nepoužívá,
  // tak je z prohlížeče smažeme, aby tam zbytečně neležely.
  const oldLang = store.get("wiki_lie_lang");
  if (oldLang !== null && store.get(STORAGE.lang) === null) store.set(STORAGE.lang, oldLang);
  ["wiki_lie_lang", "wiki_lie_gemini_key", "wikikviz.geminiKey", "wikikviz.geminiModel"].forEach(store.remove);

  /* ---------- Prvky stránky ---------- */

  const $ = (id) => document.getElementById(id);
  const el = {
    searchForm: $("searchForm"),
    topicInput: $("topicInput"),
    suggestList: $("suggestList"),
    randomBtn: $("randomBtn"),
    categories: $("categories"),
    notice: $("notice"),
    noticeText: $("noticeText"),
    noticeClose: $("noticeClose"),
    stage: $("stage"),
    round: $("round"),
    topicMedia: $("topicMedia"),
    sourceBadge: $("sourceBadge"),
    roundCounter: $("roundCounter"),
    topicTitle: $("topicTitle"),
    topicDesc: $("topicDesc"),
    question: $("question"),
    claims: $("claims"),
    verdict: $("verdict"),
    verdictTitle: $("verdictTitle"),
    verdictBody: $("verdictBody"),
    nextBtn: $("nextBtn"),
    moreBtn: $("moreBtn"),
    wikiLink: $("wikiLink"),
    statScore: $("statScore"),
    statStreak: $("statStreak"),
    statBest: $("statBest"),
    settingsBtn: $("settingsBtn"),
    settingsDialog: $("settingsDialog"),
    langSelect: $("langSelect"),
    aiToggle: $("aiToggle"),
    modeStatus: $("modeStatus"),
    resetStatsBtn: $("resetStatsBtn"),
    support: $("support"),
    supportLater: $("supportLater")
  };

  /* ---------- Stav ---------- */

  function loadSeen() {
    try { return new Set(JSON.parse(store.get(STORAGE.seen) || "[]")); } catch { return new Set(); }
  }

  const state = {
    lang: store.get(STORAGE.lang) || "cs",
    aiEnabled: store.get(STORAGE.ai) !== "off",
    aiDown: !AI.supported,       // AI kola nejsou k dispozici (z disku, bez klíče, došel kredit)
    supportDismissed: false,     // hráč výzvu k příspěvku v této návštěvě zavřel
    best: Number(store.get(STORAGE.best)) || 0,
    seen: loadSeen(),            // ručně připravené otázky, které hráč už někdy viděl
    score: { correct: 0, total: 0, streak: 0 },
    round: null,                 // právě zobrazené kolo
    article: null,               // načtené heslo z Wikipedie (pro další kola)
    curatedIndex: -1,            // index ručně připravené otázky, pokud ji právě hrajeme
    roundNo: 0,                  // kolikáté kolo ze stejného hesla
    loading: false,
    requestId: 0,                // starší požadavky, které doběhnou pozdě, ignorujeme
    abort: null,
    played: new Set(),           // témata, která v této relaci už padla
    decks: {}                    // zamíchané balíčky témat pro náhodný výběr
  };

  const SOURCE_LABELS = {
    curated: "Ručně připravená otázka",
    local: "Z Wikipedie · jeden údaj je pozměněný",
    ai: "Z Wikipedie · lež vymyslela AI",
    loading: "Načítám heslo z Wikipedie…"
  };

  const QUESTIONS = {
    curated: "Která věta je vymyšlená?",
    ai: "Která věta je vymyšlená?",
    local: "Ve které větě je pozměněný údaj?"
  };

  const HEADLINES = {
    right: ["Odhaleno.", "Přesně tak.", "Lež má krátké nohy.", "Trefa."],
    wrong: ["Vedle. Tahle věta je pravdivá.", "Tahle je bohužel pravdivá.", "Realita bývá podivnější než fikce."]
  };

  const CHANGE_LABELS = {
    year: "letopočet",
    number: "číslo",
    place: "místo",
    month: "měsíc",
    century: "století"
  };

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- Pomocné funkce ---------- */

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function monogram(title) {
    const words = title.replace(/\(.*?\)/g, "").trim().split(/\s+/);
    const capitals = words.filter((w) => /^\p{Lu}/u.test(w)).map((w) => w[0]);
    return (capitals.length ? capitals.slice(0, 2).join("") : title.slice(0, 1)).toUpperCase();
  }

  // Při prvním načtení stránkou neposouváme, hráč má vidět hlavičku i vyhledávání
  let booted = false;

  function scrollIntoViewIfNeeded(node) {
    if (!booted) return;
    const rect = node.getBoundingClientRect();
    if (rect.top < 0 || rect.top > window.innerHeight * 0.55) {
      node.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "start" });
    }
  }

  /* ---------- Hlášky ---------- */

  function showNotice(message, type = "info") {
    el.noticeText.textContent = message;
    el.notice.dataset.type = type;
    el.notice.hidden = false;
  }

  function hideNotice() {
    el.notice.hidden = true;
  }

  /* ---------- Skóre ---------- */

  function updateStats(animate = false) {
    const { correct, total, streak } = state.score;
    const values = [
      [el.statScore, `${correct}/${total}`],
      [el.statStreak, String(streak)],
      [el.statBest, String(state.best)]
    ];
    values.forEach(([node, value]) => {
      if (node.textContent === value) return;
      node.textContent = value;
      if (animate) {
        node.classList.remove("bump");
        void node.offsetWidth; // restart animace
        node.classList.add("bump");
      }
    });
  }

  /* ---------- Řízení požadavků ---------- */

  function beginRequest() {
    state.requestId++;
    state.abort?.abort();
    state.abort = new AbortController();
    state.loading = true;
    el.stage.setAttribute("aria-busy", "true");
    hideNotice();
    return state.requestId;
  }

  function isCurrent(id) {
    return id === state.requestId;
  }

  function endRequest(id) {
    if (!isCurrent(id)) return;
    state.loading = false;
    el.stage.removeAttribute("aria-busy");
  }

  /* ---------- Vykreslení ---------- */

  function renderMedia(topic) {
    el.topicMedia.innerHTML = "";
    const showMonogram = () => {
      el.topicMedia.innerHTML = "";
      const span = document.createElement("span");
      span.className = "monogram";
      span.textContent = monogram(topic.title);
      el.topicMedia.appendChild(span);
    };
    if (!topic.image) {
      showMonogram();
      return;
    }
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.src = topic.image;
    img.addEventListener("error", showMonogram, { once: true });
    el.topicMedia.appendChild(img);
  }

  function renderTopic(round) {
    const { topic } = round;
    el.topicTitle.textContent = topic.title;
    el.topicDesc.textContent = topic.description || "";
    el.topicDesc.hidden = !topic.description;
    el.sourceBadge.textContent = SOURCE_LABELS[round.kind];
    el.sourceBadge.dataset.kind = round.kind;
    el.roundCounter.textContent = round.roundNo > 1 ? `${round.roundNo}. kolo` : "";
    renderMedia(topic);
  }

  function renderClaims(round) {
    el.claims.innerHTML = "";
    round.claims.forEach((claim, i) => {
      const li = document.createElement("li");
      li.style.setProperty("--i", i);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "claim";
      btn.innerHTML = `
        <span class="claim-num" aria-hidden="true">${i + 1}</span>
        <span class="claim-body">
          <span class="claim-text"></span>
          <span class="claim-note"></span>
        </span>
        <span class="stamp" aria-hidden="true"></span>`;
      btn.querySelector(".claim-text").textContent = claim.text;
      btn.addEventListener("click", () => guess(i));
      li.appendChild(btn);
      el.claims.appendChild(li);
    });
  }

  function showRound(round, { scroll = true } = {}) {
    state.round = round;
    el.round.hidden = false;
    el.round.classList.remove("is-loading", "is-revealed");
    // Restart vstupní animace u nového kola
    el.round.classList.remove("is-entering");
    void el.round.offsetWidth;
    el.round.classList.add("is-entering");

    renderTopic(round);
    el.question.textContent = QUESTIONS[round.kind];
    renderClaims(round);

    if (round.picked !== null) {
      reveal(round);
      renderVerdict(round);
    } else {
      el.verdict.hidden = true;
    }
    if (scroll) scrollIntoViewIfNeeded(el.round);
  }

  function showLoading(title, { keepMedia = false } = {}) {
    el.round.hidden = false;
    el.round.classList.add("is-loading");
    el.round.classList.remove("is-revealed", "is-entering");
    el.topicTitle.textContent = title;
    el.topicDesc.hidden = true;
    el.sourceBadge.textContent = SOURCE_LABELS.loading;
    el.sourceBadge.dataset.kind = "loading";
    el.roundCounter.textContent = "";
    if (!keepMedia) el.topicMedia.innerHTML = `<span class="monogram is-skeleton"></span>`;
    el.question.textContent = useAi() ? "Vybírám fakta a vymýšlím lež… Trvá to asi deset vteřin." : "Vybírám věty…";
    el.claims.innerHTML = [0, 1, 2].map(() => `
      <li><div class="claim is-skeleton" aria-hidden="true">
        <span class="claim-num"></span>
        <span class="claim-body"><span class="sk-line"></span><span class="sk-line"></span><span class="sk-line short"></span></span>
      </div></li>`).join("");
    el.verdict.hidden = true;
  }

  function diffHtml(diff) {
    return `${escapeHtml(diff.before)}<del>${escapeHtml(diff.fake)}</del> <ins>${escapeHtml(diff.real)}</ins>${escapeHtml(diff.after)}`;
  }

  function reveal(round) {
    el.round.classList.add("is-revealed");
    el.claims.querySelectorAll(".claim").forEach((btn, i) => {
      const claim = round.claims[i];
      const isPicked = i === round.picked;
      btn.disabled = true;
      btn.classList.add(claim.isLie ? "is-lie" : "is-truth");
      btn.classList.toggle("is-picked", isPicked);
      btn.querySelector(".stamp").textContent = claim.isLie ? "Lež" : "Pravda";

      if (claim.isLie && claim.diff) {
        btn.querySelector(".claim-text").innerHTML = diffHtml(claim.diff);
      }

      const notes = [];
      if (isPicked) notes.push(`<span class="pick-tag">Váš tip</span>`);
      if (claim.quote) notes.push(`<span class="quote-tag">Wikipedie: „${escapeHtml(claim.quote)}“</span>`);
      btn.querySelector(".claim-note").innerHTML = notes.join("");
    });
  }

  function canPlayMore() {
    if (state.curatedIndex >= 0) return true;
    if (!state.article) return false;
    return useAi() || Generator.canBuild(state.article);
  }

  function renderVerdict(round) {
    el.verdict.hidden = false;
    el.verdict.dataset.result = round.correct ? "right" : "wrong";
    el.verdictTitle.textContent = round.headline;

    let body = "";
    if (round.kind === "local") {
      const m = round.mutation;
      body += `<p>Větu jsme vzali z Wikipedie a změnili v ní ${CHANGE_LABELS[m.kind]}. Ve skutečnosti zní takhle:</p>`;
      body += `<blockquote class="source-quote">„${escapeHtml(m.before)}<mark>${escapeHtml(m.from)}</mark>${escapeHtml(m.after)}“</blockquote>`;
    } else {
      body += `<p>${escapeHtml(round.explanation)}</p>`;
    }
    if (round.newRecord) {
      body += `<p class="record">Nový rekord: ${state.best} správně v řadě.</p>`;
    }
    el.verdictBody.innerHTML = body;

    el.wikiLink.href = round.topic.url;
    el.moreBtn.hidden = !canPlayMore();
    el.moreBtn.textContent = state.curatedIndex >= 0 ? "Další kolo z Wikipedie" : "Další kolo ze stejného hesla";
  }

  /* ---------- Tipování ---------- */

  function guess(index) {
    const round = state.round;
    if (!round || state.loading || round.picked !== null || index >= round.claims.length) return;

    round.picked = index;
    round.correct = round.claims[index].isLie;
    round.headline = pick(round.correct ? HEADLINES.right : HEADLINES.wrong);

    state.score.total++;
    if (round.correct) {
      state.score.correct++;
      state.score.streak++;
    } else {
      state.score.streak = 0;
    }
    round.newRecord = false;
    if (state.score.streak > state.best) {
      state.best = state.score.streak;
      store.set(STORAGE.best, String(state.best));
      round.newRecord = state.best > 1;
    }

    updateStats(true);
    reveal(round);
    renderVerdict(round);
    if (state.score.total >= SUPPORT_AFTER_ROUNDS) showSupport();
    el.nextBtn.focus({ preventScroll: true });
    window.requestAnimationFrame(() => {
      el.verdict.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "nearest" });
    });
  }

  /* ---------- Hraní témat ---------- */

  function markSeen(index) {
    state.seen.add(index);
    // Když hráč viděl všechno, začneme počítat znovu
    if (state.seen.size >= Topics.CURATED.length) state.seen = new Set([index]);
    store.set(STORAGE.seen, JSON.stringify([...state.seen]));
  }

  function playCurated(index) {
    const id = beginRequest();
    endRequest(id);

    const data = Topics.CURATED[index];
    const wikiTitle = Topics.wikiTitle(data);
    state.played.add(`c:${index}`);
    markSeen(index);
    state.article = null;
    state.curatedIndex = index;
    state.roundNo = 1;

    const round = {
      kind: "curated",
      topic: { title: data.title, url: data.wikiUrl, description: "", image: "" },
      claims: Generator.shuffle([
        { text: data.truths[0], isLie: false },
        { text: data.truths[1], isLie: false },
        { text: data.lie, isLie: true }
      ]),
      explanation: data.explanation,
      roundNo: 1,
      picked: null
    };
    showRound(round);

    // Obrázek a popis dotáhneme na pozadí; bez internetu zůstane monogram
    Wiki.fetchSummary(wikiTitle, "cs")
      .then((summary) => {
        if (state.round !== round) return;
        round.topic.image = summary.image;
        round.topic.description = summary.description;
        renderMedia(round.topic);
        el.topicDesc.textContent = summary.description;
        el.topicDesc.hidden = !summary.description;
      })
      .catch(() => {});
  }

  async function playArticleRound(id) {
    const article = state.article;
    let round = null;
    let aiProblem = null;

    if (useAi()) {
      try {
        const ai = await AI.buildRound(article, { avoid: article.aiFacts, signal: state.abort.signal });
        if (!isCurrent(id)) return;
        article.aiFacts.push(...ai.facts);
        round = { kind: "ai", claims: ai.claims, explanation: ai.explanation };
      } catch (err) {
        if (err.name === "AbortError" || !isCurrent(id)) return;
        if (err.permanent) state.aiDown = true;
        aiProblem = err;
      }
    }

    if (!round) {
      const local = Generator.buildRound(article);
      if (!local) {
        throw new Error(state.roundNo
          ? `Z hesla „${article.title}“ už další kolo nesložím. Zkuste jiné téma.`
          : `Z hesla „${article.title}“ se nepodařilo vybrat vhodné věty. Zkuste jiné téma.`);
      }
      round = { kind: "local", claims: local.claims, mutation: local.mutation };
    }

    endRequest(id);
    state.roundNo++;
    round.topic = { title: article.title, url: article.url, description: article.description, image: article.image };
    round.roundNo = state.roundNo;
    round.picked = null;
    showRound(round);

    if (aiProblem?.credit) {
      showNotice(`${aiProblem.message} Hrajete teď bez AI, kvíz ale funguje dál. Doplnit kredit pomůže příspěvek dole pod kolem.`, "info");
      showSupport({ force: true });
    } else if (aiProblem && !aiProblem.silent) {
      showNotice(`${aiProblem.message || "AI kolo se nepovedlo."} Tohle kolo proto hrajete bez AI.`, "info");
    }
  }

  async function playLive(query, { fromPool = false, random = false, category = null } = {}) {
    const id = beginRequest();
    const signal = state.abort.signal;
    // Kdyby načtení selhalo, vrátíme se k předchozímu kolu i s jeho heslem
    const previous = { article: state.article, curatedIndex: state.curatedIndex, roundNo: state.roundNo };
    showLoading(query);
    scrollIntoViewIfNeeded(el.round);

    try {
      const title = fromPool ? await Wiki.translateTitle(query, state.lang, signal) : query;
      const article = await Wiki.loadArticle(title, state.lang, signal);
      if (!isCurrent(id)) return;

      article.sentences = Generator.prepare(article.extract);
      article.used = new Set();
      article.aiFacts = [];
      state.article = article;
      state.curatedIndex = -1;
      state.roundNo = 0;
      state.played.add(`l:${query}`);
      state.played.add(`l:${article.title}`);

      await playArticleRound(id);
    } catch (err) {
      if (err.name === "AbortError" || !isCurrent(id)) return;
      endRequest(id);
      Object.assign(state, previous);
      handleLoadError(err, { random, category });
    }
  }

  async function playMore() {
    if (state.curatedIndex >= 0) {
      // Ručně připravené téma: další kola už z živé Wikipedie
      playLive(Topics.wikiTitle(Topics.CURATED[state.curatedIndex]), { fromPool: true });
      return;
    }
    if (!state.article) return;
    const id = beginRequest();
    if (useAi()) showLoading(state.article.title, { keepMedia: true });
    try {
      await playArticleRound(id);
    } catch (err) {
      if (!isCurrent(id)) return;
      endRequest(id);
      handleLoadError(err);
    }
  }

  function curatedFallback(category) {
    const indices = Topics.CURATED
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => !category || t.categories.includes(category))
      .map(({ i }) => i);
    const pool = indices.length ? indices : Topics.CURATED.map((_, i) => i);
    const fresh = pool.filter((i) => !state.played.has(`c:${i}`));
    return pick(fresh.length ? fresh : pool);
  }

  function handleLoadError(err, { random = false, category = null } = {}) {
    const message = err.message || "Něco se pokazilo.";
    if (random) {
      // Náhodné téma se nenačetlo: místo prázdné obrazovky nabídneme ručně připravenou otázku
      playCurated(curatedFallback(category));
      showNotice(`${message} Mezitím tu máte ručně připravenou otázku.`, "error");
      return;
    }
    showNotice(message, "error");
    if (state.round) showRound(state.round, { scroll: false });
    else el.round.hidden = true;
  }

  function playQuery(raw) {
    const query = raw.trim();
    if (!query) {
      playRandom();
      return;
    }
    // Ručně připravenou otázku zahrajeme jen poprvé, pak už jde téma živě z Wikipedie
    const curated = Topics.findCurated(query);
    if (curated >= 0 && !state.played.has(`c:${curated}`)) playCurated(curated);
    else playLive(query);
  }

  /* ---------- Náhodný výběr ---------- */

  function buildDeck(category) {
    const curated = Topics.CURATED
      .map((t, index) => ({ type: "curated", index, key: `c:${index}`, categories: t.categories }))
      .filter((e) => !category || e.categories.includes(category));
    // Ručně připravené otázky, které hráč ještě neviděl, jdou dopředu
    const queueCurated = [
      ...Generator.shuffle(curated.filter((e) => !state.seen.has(e.index))),
      ...Generator.shuffle(curated.filter((e) => state.seen.has(e.index)))
    ];
    const queueLive = Generator.shuffle(
      Topics.poolEntries(category).map((p) => ({ type: "live", title: p.title, key: `l:${p.title}` }))
    );
    // Střídání: jedna ručně připravená otázka, dvě z živé Wikipedie
    const deck = [];
    while (queueCurated.length || queueLive.length) {
      if (queueCurated.length) deck.push(queueCurated.shift());
      if (queueLive.length) deck.push(queueLive.shift());
      if (queueLive.length) deck.push(queueLive.shift());
    }
    return deck;
  }

  function drawTopic(category) {
    const key = category || "all";
    let deck = state.decks[key] || [];
    let entry = null;
    while (deck.length && !entry) {
      const candidate = deck.shift();
      if (!state.played.has(candidate.key)) entry = candidate;
    }
    if (!entry) {
      // Všechno z balíčku už padlo: zamícháme znovu a opakování připustíme
      deck = buildDeck(category);
      entry = deck.shift();
    }
    state.decks[key] = deck;
    return entry;
  }

  function playRandom(category = null) {
    const entry = drawTopic(category);
    el.topicInput.value = "";
    closeSuggest();
    if (entry.type === "curated") playCurated(entry.index);
    else playLive(entry.title, { fromPool: true, random: true, category });
  }

  /* ---------- Našeptávač ---------- */

  const suggest = { items: [], active: -1, timer: 0, controller: null };

  function curatedSuggestions(query) {
    return Topics.searchCurated(query).map((index) => ({
      title: Topics.CURATED[index].title,
      description: "Ručně připravená otázka",
      curatedIndex: index
    }));
  }

  function renderSuggest(items) {
    suggest.items = items;
    suggest.active = -1;
    el.topicInput.removeAttribute("aria-activedescendant");
    if (!items.length) {
      closeSuggest();
      return;
    }
    el.suggestList.innerHTML = "";
    items.forEach((item, i) => {
      const li = document.createElement("li");
      li.id = `suggest-${i}`;
      li.className = "suggest-item";
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", "false");
      if (item.curatedIndex !== undefined) li.classList.add("is-curated");

      const thumb = document.createElement("span");
      thumb.className = "suggest-thumb";
      if (item.thumb) {
        const img = new Image();
        img.alt = "";
        img.src = item.thumb;
        img.addEventListener("error", () => { thumb.textContent = monogram(item.title); img.remove(); }, { once: true });
        thumb.appendChild(img);
      } else {
        thumb.textContent = item.curatedIndex !== undefined ? "★" : monogram(item.title);
      }

      const text = document.createElement("span");
      text.className = "suggest-text";
      text.innerHTML = `<span class="suggest-title"></span><span class="suggest-desc"></span>`;
      text.querySelector(".suggest-title").textContent = item.title;
      text.querySelector(".suggest-desc").textContent = item.description;

      li.append(thumb, text);
      // mousedown místo click, aby pole neztratilo fokus dřív, než se výběr zpracuje
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        chooseSuggestion(i);
      });
      el.suggestList.appendChild(li);
    });
    el.suggestList.hidden = false;
    el.topicInput.setAttribute("aria-expanded", "true");
  }

  function setActiveSuggestion(index) {
    suggest.active = index;
    [...el.suggestList.children].forEach((li, i) => {
      const active = i === index;
      li.classList.toggle("is-active", active);
      li.setAttribute("aria-selected", String(active));
      if (active) {
        el.topicInput.setAttribute("aria-activedescendant", li.id);
        li.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function closeSuggest() {
    clearTimeout(suggest.timer);
    suggest.controller?.abort();
    suggest.items = [];
    suggest.active = -1;
    el.suggestList.hidden = true;
    el.topicInput.setAttribute("aria-expanded", "false");
    el.topicInput.removeAttribute("aria-activedescendant");
  }

  async function loadSuggestions(query) {
    suggest.controller?.abort();
    suggest.controller = new AbortController();
    try {
      const wiki = await Wiki.suggest(query, state.lang, suggest.controller.signal);
      if (el.topicInput.value.trim() !== query || document.activeElement !== el.topicInput) return;
      const curated = curatedSuggestions(query);
      const curatedTitles = new Set(curated.map((c) => Topics.normalize(Topics.wikiTitle(Topics.CURATED[c.curatedIndex]))));
      renderSuggest([...curated, ...wiki.filter((w) => !curatedTitles.has(Topics.normalize(w.title)))].slice(0, 7));
    } catch {
      // Našeptávač je jen pomocník, jeho chyba hru nezastaví
    }
  }

  function chooseSuggestion(index) {
    const item = suggest.items[index];
    if (!item) return;
    closeSuggest();
    el.topicInput.value = item.title;
    el.topicInput.blur();
    if (item.curatedIndex !== undefined) playCurated(item.curatedIndex);
    else playLive(item.title);
  }

  /* ---------- Nastavení ---------- */

  function useAi() {
    return state.aiEnabled && !state.aiDown;
  }

  function updateModeStatus() {
    const wiki = state.lang === "cs" ? "česká Wikipedie" : "anglická Wikipedie";
    let mode = "lži vymýšlí AI";
    if (!state.aiEnabled) mode = "bez AI";
    else if (state.aiDown) mode = "bez AI (AI kola teď nejsou k dispozici)";
    el.modeStatus.textContent = `Teď hrajete: ${wiki}, ${mode}.`;
  }

  function syncSettings() {
    el.langSelect.value = state.lang;
    el.aiToggle.checked = state.aiEnabled;
    updateModeStatus();
  }

  /* ---------- Výzva k příspěvku ---------- */

  function recentlySupported() {
    const last = Number(store.get(STORAGE.supported)) || 0;
    return Date.now() - last < SUPPORT_QUIET_DAYS * 86400000;
  }

  // Velká výzva se ukáže hráčům, které kvíz baví (odehráli pár kol), nebo když došel kredit
  function showSupport({ force = false } = {}) {
    if (!el.support.hidden) return;
    if (!force && (state.supportDismissed || recentlySupported())) return;
    el.support.hidden = false;
  }

  /* ---------- Události ---------- */

  el.searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    closeSuggest();
    el.topicInput.blur();
    playQuery(el.topicInput.value);
  });

  el.topicInput.addEventListener("input", () => {
    clearTimeout(suggest.timer);
    const query = el.topicInput.value.trim();
    if (query.length < 2) {
      closeSuggest();
      return;
    }
    // Ručně připravené otázky ukážeme hned, Wikipedii s krátkým zpožděním
    renderSuggest(curatedSuggestions(query));
    suggest.timer = setTimeout(() => loadSuggestions(query), 200);
  });

  el.topicInput.addEventListener("keydown", (e) => {
    const count = suggest.items.length;
    if (el.suggestList.hidden || !count) {
      if (e.key === "Escape") el.topicInput.blur();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveSuggestion((suggest.active + 1) % count);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveSuggestion((suggest.active - 1 + count) % count);
    } else if (e.key === "Enter" && suggest.active >= 0) {
      e.preventDefault();
      chooseSuggestion(suggest.active);
    } else if (e.key === "Escape") {
      closeSuggest();
    }
  });

  el.topicInput.addEventListener("blur", closeSuggest);

  el.randomBtn.addEventListener("click", () => playRandom());
  el.nextBtn.addEventListener("click", () => playRandom());
  el.moreBtn.addEventListener("click", playMore);
  el.noticeClose.addEventListener("click", hideNotice);

  Topics.CATEGORIES.forEach((category) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.dataset.category = category.id;
    btn.textContent = category.label;
    btn.addEventListener("click", () => playRandom(category.id));
    el.categories.appendChild(btn);
  });

  el.settingsBtn.addEventListener("click", () => {
    syncSettings();
    el.settingsDialog.showModal();
  });

  // Kliknutí mimo okno nastavení ho zavře
  el.settingsDialog.addEventListener("click", (e) => {
    if (e.target === el.settingsDialog) el.settingsDialog.close();
  });

  el.langSelect.addEventListener("change", () => {
    state.lang = el.langSelect.value;
    store.set(STORAGE.lang, state.lang);
    updateModeStatus();
  });

  el.aiToggle.addEventListener("change", () => {
    state.aiEnabled = el.aiToggle.checked;
    if (state.aiEnabled) store.remove(STORAGE.ai);
    else store.set(STORAGE.ai, "off");
    updateModeStatus();
  });

  // Odkazy na příspěvek: v hlavičce, ve výzvě a v patičce
  document.querySelectorAll("[data-donate]").forEach((link) => {
    link.href = DONATE_URL;
    link.addEventListener("click", () => {
      store.set(STORAGE.supported, String(Date.now()));
      if (link.closest("#support")) {
        el.support.classList.add("is-thanked");
        el.supportLater.textContent = "Zavřít";
      }
    });
  });

  el.supportLater.addEventListener("click", () => {
    state.supportDismissed = true;
    el.support.hidden = true;
  });

  el.resetStatsBtn.addEventListener("click", () => {
    if (!window.confirm("Opravdu vynulovat skóre i rekord?")) return;
    state.score = { correct: 0, total: 0, streak: 0 };
    state.best = 0;
    store.remove(STORAGE.best);
    updateStats();
  });

  document.addEventListener("keydown", (e) => {
    // Zkratky nesmí kolidovat s Cmd+C, psaním do polí ani s otevřeným dialogem
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (el.settingsDialog.open) return;
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;

    if (e.key === "/") {
      e.preventDefault();
      el.topicInput.focus();
      el.topicInput.select();
      return;
    }
    const index = { 1: 0, 2: 1, 3: 2 }[e.key];
    if (index !== undefined) {
      guess(index);
      return;
    }
    if (e.key.toLowerCase() === "n" && state.round?.picked !== null && !state.loading) {
      playRandom();
    }
  });

  /* ---------- Start ---------- */

  updateStats();
  syncSettings();
  playRandom();
  booted = true;
})();
