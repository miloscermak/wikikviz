/*
 * Lokální generátor kol bez AI.
 * Z textu hesla vybere samostatné věty a v jedné z nich nenápadně změní
 * konkrétní údaj (letopočet, číslo, místo, měsíc, století).
 * Dvě další věty zůstanou beze změny. Hráč hledá tu pozměněnou.
 */
const Generator = (() => {
  // Sekce, které nejsou souvislý text: reference, literatura, odkazy, seznamy děl
  const SKIP_SECTION = /^(odkazy|reference|poznámky|literatura|prameny|zdroje|citace|externí odkazy|související články|galerie|bibliografie|filmografie|diskografie|see also|references|notes|footnotes|sources|citations|bibliography|further reading|external links|filmography|discography|gallery|works cited)\b/i;

  // Zkratky, za kterými tečka nekončí větu
  const ABBREVIATIONS = [
    "tzv", "např", "tj", "tzn", "mj", "apod", "atd", "aj", "popř", "resp", "cca", "vs", "sv",
    "dr", "prof", "doc", "ing", "mgr", "bc", "judr", "mudr", "phdr", "rndr", "paeddr", "č", "čp",
    "r", "st", "stol", "př", "n", "l", "ml", "ul", "str", "s", "gen", "plk", "pplk", "kpt", "mjr",
    "por", "arch", "kol", "mil", "mld", "tis", "obr", "viz", "srov", "vyd", "nar", "zem", "hl",
    "mr", "mrs", "ms", "jr", "sr", "vol", "ca", "approx", "inc", "ltd", "mt", "ft", "jun", "sen"
  ];
  const ABBR_RE = new RegExp(`(?<![\\p{L}])(${ABBREVIATIONS.join("|")})\\.`, "giu");
  const DOT = "\u0001";

  // Věty začínající odkazem na předchozí text nedávají bez kontextu smysl
  const CONTEXT_START = /^(Ten|Ta|To|Ti|Ty|Tito|Tato|Toto|Tyto|Tento|Tomu|Toho|Tím|Jeho|Její|Jejich|On|Ona|Ono|Oni|Ony|Zde|Tam|Tehdy|Tehdejší|Proto|Nicméně|Avšak|Ale|Také|Dále|Později|Poté|Následně|Následující\p{L}*|Zároveň|Rovněž|Přesto|Naopak|Dokonce|Což|Kromě toho|Navíc|Mezi nimi|V té době|Do té doby|Od té doby|Kvůli tomu|Díky tomu|Ve stejném|Téhož|V následujících|O \S+ \S+ později|He|She|It|They|This|These|That|Those|His|Her|Its|Their|However|Also|Later|There)(?![\p{L}])/u;
  // Ukazovací zájmeno na začátku věty („Část těchto jednotek…“) odkazuje na předchozí text
  const EARLY_DEMONSTRATIVE = /^(\S+\s+){0,4}(tento|tato|toto|tyto|těchto|této|tohoto|tomto|tímto|těmito|tomuto|tuto|těmto|zmíněn\p{L}*|uveden\p{L}*|this|these|those)(?![\p{L}])/iu;
  const JUNK = /(ISBN|ISSN|doi:|https?:|www\.|\{|\}|\[|\]|↑|\^|=)/i;

  const CURRENT_YEAR = new Date().getFullYear();

  /* ---------- Pomocné funkce ---------- */

  function randInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  function randSign() {
    return Math.random() < 0.5 ? -1 : 1;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  // Hranice slova, která funguje i pro písmena s diakritikou (\b v JS na "ě" nefunguje)
  function wordRe(word, flags = "u") {
    return new RegExp(`(?<![\\p{L}\\p{N}-])${escapeRegExp(word)}(?![\\p{L}\\p{N}-])`, flags);
  }

  /* ---------- Příprava textu ---------- */

  // Vrátí odstavce souvislého textu bez nadpisů, seznamů a referencí
  function proseParagraphs(extract) {
    const out = [];
    let skipLevel = 0;
    for (const rawLine of extract.split("\n")) {
      const line = rawLine.trim();
      if (!line) continue;
      const heading = line.match(/^(={2,})\s*(.+?)\s*={2,}$/);
      if (heading) {
        const level = heading[1].length;
        if (skipLevel && level > skipLevel) continue;
        skipLevel = SKIP_SECTION.test(heading[2]) ? level : 0;
        continue;
      }
      if (skipLevel) continue;
      // Položky seznamů bývají krátké a bez tečky na konci
      if (line.length < 60 || !/[.!?…]["“”»)]?$/.test(line)) continue;
      out.push(line);
    }
    return out;
  }

  function splitSentences(paragraph) {
    const protectedText = paragraph
      .replace(/\s+/g, " ")
      .replace(ABBR_RE, `$1${DOT}`)
      // Iniciály: T. G. Masaryk, J. R. R. Tolkien
      .replace(/(?<![\p{L}])(\p{Lu})\.(?=\s*\p{Lu})/gu, `$1${DOT}`)
      // Římské číslice za jménem: Karel IV. Lucemburský
      .replace(/(?<![\p{L}])([IVXLCDM]{1,6})\.(?=\s)/gu, `$1${DOT}`)
      // Datum zapsané čísly: 5. 10. 1936
      .replace(/(\d{1,2})\.(?=\s?\d)/g, `$1${DOT}`);

    return protectedText
      .split(/(?<=[.!?…]["“”»)]?)\s+(?=["„“«(]?\p{Lu})/u)
      .map((s) => s.replaceAll(DOT, ".").trim());
  }

  function isGoodSentence(s) {
    if (s.length < 60 || s.length > 210) return false;
    if (s.split(" ").length < 8) return false;
    if (!/[.!?]["“”»)]?$/.test(s)) return false;
    if (CONTEXT_START.test(s) || EARLY_DEMONSTRATIVE.test(s)) return false;
    if (JUNK.test(s)) return false;
    // Neúplné závorky nebo uvozovky znamenají useknutý fragment
    if ((s.match(/\(/g) || []).length !== (s.match(/\)/g) || []).length) return false;
    if ((s.match(/„/g) || []).length !== (s.match(/“/g) || []).length) return false;
    return true;
  }

  // Připraví heslo: vrátí seznam vhodných vět v pořadí, v jakém jsou v textu
  function prepare(extract) {
    const seen = new Set();
    const sentences = [];
    proseParagraphs(extract).forEach((paragraph) => {
      splitSentences(paragraph).forEach((s) => {
        const key = s.toLowerCase();
        if (isGoodSentence(s) && !seen.has(key)) {
          seen.add(key);
          sentences.push(s);
        }
      });
    });
    // První věta bývá definice hesla s daty narození a úmrtí, je příliš snadná
    return sentences.length > 6 ? sentences.slice(1) : sentences;
  }

  /* ---------- Strategie pozměnění údaje ---------- */

  // Každá strategie vrací seznam možných změn: { kind, index, from, to }

  function yearCandidates(s) {
    const out = [];
    const years = [...s.matchAll(/(?<![\d.,])(1\d{3}|20[0-2]\d)(?![\d]|[.,]\d)/g)];
    years.forEach((m) => {
      const year = Number(m[1]);
      if (year < 1000 || year > CURRENT_YEAR) return;
      // Zkrácený rozsah „1988–89“ by po změně prvního roku nedával smysl
      if (/^\s*[–-]\s*\d{2}(?!\d)/.test(s.slice(m.index + 4))) return;
      const others = new Set(years.map((y) => Number(y[1])));
      for (let attempt = 0; attempt < 6; attempt++) {
        let fake = year + randSign() * randInt(3, 14);
        if (fake > CURRENT_YEAR) fake = year - randInt(3, 14);
        if (others.has(fake)) continue;
        const mutated = s.slice(0, m.index) + fake + s.slice(m.index + m[1].length);
        // Rozsah let (1914–1918) musí zůstat ve správném pořadí
        const broken = [...mutated.matchAll(/(\d{4})\s*[–-]\s*(\d{4})/g)].some((r) => Number(r[1]) >= Number(r[2]));
        if (broken) continue;
        out.push({ kind: "year", index: m.index, from: m[1], to: String(fake) });
        break;
      }
    });
    return out;
  }

  function mutateNumber(n) {
    if (n <= 12) {
      let fake = n + randSign() * randInt(1, 3);
      if (fake < 2) fake = n + randInt(1, 3);
      return fake;
    }
    // Zachová „kulatost“ čísla: 1 500 se změní po stovkách, 37 po jednotkách
    const magnitude = 10 ** Math.max(0, String(n).length - 2);
    const factor = 1 + randSign() * (randInt(15, 40) / 100);
    let fake = Math.round((n * factor) / magnitude) * magnitude;
    if (fake === n || fake < 2) fake = n + magnitude;
    return fake;
  }

  function formatLike(original, value) {
    const sep = original.match(/\d([   ])\d/);
    const plain = String(value);
    if (!sep) return plain;
    return plain.replace(/\B(?=(\d{3})+(?!\d))/g, sep[1]);
  }

  function numberCandidates(s) {
    const out = [];
    // Čísla, která nejsou letopočtem, řadovou číslovkou (2. světová) ani desetinným číslem
    const re = /(?<![\d.,\p{L}])(\d{1,3}(?:[   ]\d{3})+|\d+)(?![\d\p{L}]|[.,]\d|\.\s*\p{Ll}|\.\s*\d)/gu;
    for (const m of s.matchAll(re)) {
      const n = Number(m[1].replace(/\D/g, ""));
      if (n < 2) continue;
      if (/^\d{4}$/.test(m[1]) && n >= 1000 && n <= CURRENT_YEAR + 5) continue;
      // Číslo v názvu (Charta 77, Apollo 11, Expo 58) by změna udělala nápadně nesmyslným
      if (/\p{Lu}\p{L}*\s$/u.test(s.slice(0, m.index))) continue;
      out.push({ kind: "number", index: m.index, from: m[1], to: formatLike(m[1], mutateNumber(n)) });
    }
    return out;
  }

  // Místa v různých pádech: [1. pád, 2. pád, 6. pád]. Měníme za místo stejného typu ve stejném pádu.
  const PLACE_GROUPS = [
    [
      ["Praha", "Prahy", "Praze"], ["Brno", "Brna", "Brně"], ["Olomouc", "Olomouce", "Olomouci"],
      ["Plzeň", "Plzně", "Plzni"], ["Ostrava", "Ostravy", "Ostravě"], ["Liberec", "Liberce", "Liberci"],
      ["Kutná Hora", "Kutné Hory", "Kutné Hoře"], ["Hradec Králové", "Hradce Králové", "Hradci Králové"],
      ["Pardubice", "Pardubic", "Pardubicích"], ["Tábor", "Tábora", "Táboře"], ["Opava", "Opavy", "Opavě"]
    ],
    [
      ["Vídeň", "Vídně", "Vídni"], ["Paříž", "Paříže", "Paříži"], ["Londýn", "Londýna", "Londýně"],
      ["Berlín", "Berlína", "Berlíně"], ["Řím", "Říma", "Římě"], ["Moskva", "Moskvy", "Moskvě"],
      ["Mnichov", "Mnichova", "Mnichově"], ["Drážďany", "Drážďan", "Drážďanech"], ["Varšava", "Varšavy", "Varšavě"],
      ["Krakov", "Krakova", "Krakově"], ["Benátky", "Benátek", "Benátkách"], ["Madrid", "Madridu", "Madridu"],
      ["New York", "New Yorku", "New Yorku"], ["Boston", "Bostonu", "Bostonu"], ["Petrohrad", "Petrohradu", "Petrohradě"],
      ["Curych", "Curychu", "Curychu"], ["Ženeva", "Ženevy", "Ženevě"], ["Amsterdam", "Amsterdamu", "Amsterdamu"],
      ["Budapešť", "Budapešti", "Budapešti"], ["Lipsko", "Lipska", "Lipsku"], ["Milán", "Milána", "Miláně"]
    ],
    [
      ["Francie", "Francie", "Francii"], ["Itálie", "Itálie", "Itálii"], ["Německo", "Německa", "Německu"],
      ["Rakousko", "Rakouska", "Rakousku"], ["Rusko", "Ruska", "Rusku"], ["Polsko", "Polska", "Polsku"],
      ["Anglie", "Anglie", "Anglii"], ["Španělsko", "Španělska", "Španělsku"], ["Švýcarsko", "Švýcarska", "Švýcarsku"],
      ["Nizozemsko", "Nizozemska", "Nizozemsku"], ["Belgie", "Belgie", "Belgii"], ["Maďarsko", "Maďarska", "Maďarsku"],
      ["Švédsko", "Švédska", "Švédsku"], ["Řecko", "Řecka", "Řecku"], ["Dánsko", "Dánska", "Dánsku"]
    ],
    [
      ["Japonsko", "Japonska", "Japonsku"], ["Kanada", "Kanady", "Kanadě"], ["Mexiko", "Mexika", "Mexiku"],
      ["Egypt", "Egypta", "Egyptě"], ["Indie", "Indie", "Indii"], ["Čína", "Číny", "Číně"],
      ["Turecko", "Turecka", "Turecku"], ["Brazílie", "Brazílie", "Brazílii"], ["Argentina", "Argentiny", "Argentině"],
      ["Austrálie", "Austrálie", "Austrálii"], ["Írán", "Íránu", "Íránu"]
    ],
    [
      ["London"], ["Paris"], ["Berlin"], ["Vienna"], ["Rome"], ["Moscow"], ["New York"], ["Boston"],
      ["Chicago"], ["Philadelphia"], ["Munich"], ["Florence"], ["Venice"], ["Prague"], ["Madrid"], ["Amsterdam"]
    ],
    [
      ["France"], ["Italy"], ["Germany"], ["Austria"], ["Russia"], ["Poland"], ["Spain"], ["England"],
      ["Scotland"], ["Japan"], ["Canada"], ["Mexico"], ["China"], ["India"], ["Egypt"], ["Switzerland"]
    ]
  ];

  // Odstraní diakritiku, aby šlo porovnat „Itálie“ a „italský“
  function plain(str) {
    return str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function placeCandidates(s) {
    const out = [];
    PLACE_GROUPS.forEach((group) => {
      group.forEach((place) => {
        const forms = [...new Set(place)];
        forms.forEach((form) => {
          const m = s.match(wordRe(form));
          if (!m) return;
          // Když věta jinde zmiňuje odvozené slovo („Francie … francouzské vlády“), záměna by byla nesmyslná
          const rest = plain(s.slice(0, m.index) + s.slice(m.index + form.length));
          if (rest.includes(plain(form).slice(0, 4))) return;
          // Pády, kterým tvar odpovídá (např. „Francie“ je 1. i 2. pád)
          const cases = place.map((f, i) => (f === form ? i : -1)).filter((i) => i >= 0);
          const targets = group.filter((other) =>
            other !== place &&
            !s.includes(other[cases[0]]) &&
            cases.every((c) => other[c] === other[cases[0]])
          );
          if (!targets.length) return;
          out.push({ kind: "place", index: m.index, from: form, to: pick(targets)[cases[0]] });
        });
      });
    });
    return out;
  }

  const MONTHS = [
    ["ledna", "února", "března", "dubna", "května", "června", "července", "srpna", "září", "října", "listopadu", "prosince"],
    ["lednu", "únoru", "březnu", "dubnu", "květnu", "červnu", "červenci", "srpnu", "září", "říjnu", "listopadu", "prosinci"],
    ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
  ];

  function monthCandidates(s) {
    const out = [];
    MONTHS.forEach((list) => {
      list.forEach((month, i) => {
        const m = s.match(wordRe(month));
        if (!m) return;
        // Anglické „May“ je i sloveso, bereme ho jen s číslem dne
        if (month === "May" && !/\d\s*May|May\s*\d/.test(s)) return;
        const day = Number((s.slice(0, m.index).match(/(\d{1,2})\.?\s*$/) || [])[1] || 0);
        for (let attempt = 0; attempt < 6; attempt++) {
          const j = (i + randSign() * randInt(2, 5) + 12) % 12;
          if (list[j] === month) continue;
          if (day > 28 && j === 1) continue; // 30. února neexistuje
          out.push({ kind: "month", index: m.index, from: month, to: list[j] });
          break;
        }
      });
    });
    return out;
  }

  function centuryCandidates(s) {
    const out = [];
    for (const m of s.matchAll(/(?<!\d)(\d{1,2})\.(\s)(století)/gu)) {
      const n = Number(m[1]);
      if (n < 2 || n > 21) continue;
      const fake = n === 21 ? 20 : n + randSign();
      out.push({ kind: "century", index: m.index, from: `${n}.${m[2]}${m[3]}`, to: `${fake}.${m[2]}${m[3]}` });
    }
    for (const m of s.matchAll(/(?<!\d)(\d{1,2})(st|nd|rd|th) century/g)) {
      const n = Number(m[1]);
      if (n < 2 || n > 21) continue;
      const fake = n === 21 ? 20 : n + randSign();
      const suffix = fake % 10 === 1 && fake !== 11 ? "st" : fake % 10 === 2 && fake !== 12 ? "nd" : fake % 10 === 3 && fake !== 13 ? "rd" : "th";
      out.push({ kind: "century", index: m.index, from: m[0], to: `${fake}${suffix} century` });
    }
    return out;
  }

  // Váhy: letopočty jsou nejpřirozenější lež, století nejsnazší
  const STRATEGIES = [
    { fn: yearCandidates, weight: 4 },
    { fn: numberCandidates, weight: 3 },
    { fn: placeCandidates, weight: 2 },
    { fn: monthCandidates, weight: 2 },
    { fn: centuryCandidates, weight: 1 }
  ];

  function mutate(sentence) {
    const options = [];
    STRATEGIES.forEach(({ fn, weight }) => {
      fn(sentence).forEach((c) => options.push({ ...c, weight }));
    });
    if (!options.length) return null;

    const total = options.reduce((sum, o) => sum + o.weight, 0);
    let roll = Math.random() * total;
    const chosen = options.find((o) => (roll -= o.weight) < 0) || options[0];

    const before = sentence.slice(0, chosen.index);
    const after = sentence.slice(chosen.index + chosen.from.length);
    return {
      kind: chosen.kind,
      original: sentence,
      lie: before + chosen.to + after,
      before,
      after,
      from: chosen.from,
      to: chosen.to
    };
  }

  const hasDigit = (s) => /\d/.test(s);

  /* ---------- Sestavení kola ---------- */

  function unusedSentences(article) {
    return article.sentences.filter((s) => !article.used.has(s));
  }

  function canBuild(article) {
    const unused = unusedSentences(article);
    return unused.length >= 3 && unused.some((s) => mutate(s));
  }

  // Vrátí kolo: tři tvrzení, z nichž jedno má pozměněný údaj
  function buildRound(article) {
    const unused = unusedSentences(article);
    if (unused.length < 3) return null;

    // Lež vybíráme spíš z první části hesla, kde jsou podstatnější fakta
    const lieCandidates = shuffle(unused.slice(0, 30))
      .map((s) => mutate(s))
      .filter(Boolean);
    if (!lieCandidates.length) return null;

    const mutation = lieCandidates[0];
    const lieLen = mutation.lie.length;
    const lieHasDigit = hasDigit(mutation.from);

    // Pravdivé věty: podobná délka a podobný „tvar“, aby lež neprozradilo,
    // že jako jediná obsahuje číslo. Nesmí obsahovat původní údaj (byl by to tahák).
    const truths = unused
      .filter((s) => s !== mutation.original && !s.includes(mutation.from))
      .map((s) => {
        let score = Math.abs(s.length - lieLen) / lieLen;
        if (lieHasDigit && hasDigit(s)) score -= 0.25;
        score += Math.random() * 0.3;
        return { s, score };
      })
      .sort((a, b) => a.score - b.score)
      .slice(0, 2)
      .map((x) => x.s);

    if (truths.length < 2) return null;

    article.used.add(mutation.original);
    truths.forEach((s) => article.used.add(s));

    return {
      claims: shuffle([
        { text: truths[0], isLie: false },
        { text: truths[1], isLie: false },
        { text: mutation.lie, isLie: true, diff: { before: mutation.before, fake: mutation.to, real: mutation.from, after: mutation.after } }
      ]),
      mutation
    };
  }

  return { prepare, proseParagraphs, splitSentences, mutate, buildRound, canBuild, shuffle };
})();

// Umožní testovat generátor v Node.js
if (typeof module !== "undefined") module.exports = Generator;
