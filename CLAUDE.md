# Dvě pravdy, jedna lež (WikiKviz)

Vědomostní kvíz nad libovolným heslem z Wikipedie. Hráč vidí tři tvrzení o osobnosti, události nebo čemkoli jiném. Dvě jsou pravdivá, jedno lže. Den 14 AIdventu 2026.

- Web: https://wikikviz.inspiruj.se/ (Netlify projekt `wikikviz`, záložní adresa https://wikikviz.netlify.app/)
- Repozitář: https://github.com/miloscermak/wikikviz, push do `main` spustí nasazení

## Soubory

- `index.html` – stránka (hlavička, vyhledávání, kolo, výzva k příspěvku, nastavení)
- `css/style.css` – vzhled „stůl ověřovatele faktů“: papír, razítka LEŽ/PRAVDA, zvýrazňovač, tmavý režim
- `js/topics.js` – 16 ručně připravených otázek (fakta ověřená proti Wikipedii v prosinci 2026) a 79 témat pro náhodný výběr v šesti kategoriích
- `js/generator.js` – kolo bez AI: vybere tři věty z hesla a v jedné změní údaj. Sdílí ho stránka i serverová funkce (čištění textu hesla).
- `js/wiki.js` – Wikipedie z prohlížeče: našeptávač, text hesla, obrázek
- `js/ai.js` – kolo s AI: pošle serverové funkci název hesla a zpracuje odpověď
- `js/app.js` – stav hry, vykreslení, skóre, zkratky, nastavení, výzva k příspěvku
- `netlify/functions/kolo.mjs` – serverová funkce `/api/kolo` se sdíleným klíčem k modelu
- `netlify.toml` – publikuje kořen repozitáře, balí funkci přes esbuild, bezpečnostní hlavičky

Čisté HTML, CSS a vanilla JS bez buildu. Skripty jsou klasické (`defer`), ne moduly, aby stránka fungovala i po otevření z disku.

## Tři druhy kol

1. **Ručně připravená otázka** (`Topics.CURATED`): pravdy, lež i vysvětlení napsané předem. Zdarma, bez AI.
2. **S AI** (výchozí pro živá hesla): model vybere z hesla dvě fakta a třetí tvrzení si vymyslí. Každou pravdu musí doložit doslovnou citací z hesla. Funkce citace ověří, a když nesedí, kolo se složí bez AI.
3. **Bez AI** (záloha, nebo když si hráč AI vypne v Nastavení): tři skutečné věty z hesla, v jedné je pozměněný rok, číslo, místo, měsíc nebo století. Po odhalení se ukáže přeškrtnutý podvrh a původní věta.

Náhodné téma střídá jednu ručně připravenou otázku a dvě živá hesla. V jedné návštěvě se nic neopakuje.

## AI: serverová funkce a sdílený klíč

Postavené stejně jako u projektu SLOVO.

- Prohlížeč pošle na `/api/kolo` jen `{ title, lang, avoid }`: název hesla, jazyk (`cs`/`en`) a fakta z dřívějších kol stejného hesla. Text si funkce stáhne z Wikipedie sama, takže ji nejde použít na nic jiného než na kvízové kolo.
- Klíč od OpenRouteru je na Netlify v proměnné prostředí **`OPENROUTER_API_KEY`** (označená jako secret). Do prohlížeče se nedostane. Hráč žádný klíč nezadává.
- **Model:** `anthropic/claude-haiku-5.5` (konstanta `MODEL` ve funkci). Cena 0,10 $ za milion vstupních a 0,50 $ za milion výstupních tokenů (OpenRouter, prosinec 2026).
- **Cena kola:** vstup je prompt a nejvýš 9 000 znaků souvislého textu hesla, tedy zhruba 3 000–4 500 tokenů. Výstup je JSON se třemi tvrzeními, kolem 300 tokenů. Kolo tak vychází zhruba na **0,0004–0,0006 $**, asi 1–1,5 haléře, a za dolar je kolem 2 000 kol. Odhad je z délky textu. Skutečnou spotřebu funkce zapisuje do logu (`[KVIZ] usage`) a uvidíš ji i v přehledu OpenRouteru pod jménem WikiKviz.
- **Ochrana kreditu:**
  - pevný limit útraty u klíče na OpenRouteru;
  - nejvýš 12 kol za minutu z jedné IP adresy (`config.rateLimit`);
  - kontrola vstupu: název bez `|`, jazyk jen `cs`/`en`, nejvýš 10 položek `avoid`.
- **Chyby:** funkce vrací 503 bez klíče, 402 po vyčerpání kreditu, 429 při přetížení, 422 při neověřených citacích a 404 u neexistujícího hesla. Stránka pak kolo složí bez AI. Když chybí funkce nebo klíč, nebo došel kredit, AI do konce návštěvy vypne. Po vyčerpání kreditu ukáže výzvu k příspěvku.
- **Místní náhled:** `python3 -m http.server` (konfigurace `wikikviz` v `.claude/launch.json`) funkci nespustí. Hra pak potichu hraje bez AI. S funkcí to jde přes `netlify dev`, s klíčem v místním prostředí.

Proč OpenRouter a ne přímo Gemini jako v první verzi: jeden účet s limitem útraty u každého klíče, stejně jako SLOVO, a model jde vyměnit jedním řádkem. Dražší alternativy pro srovnání ceny kola: `google/gemini-3.8-flash` asi 0,005 $, `openai/gpt-6.2-sol` asi 0,011 $.

## Příspěvek na provoz

- Stripe Payment Link je v `DONATE_URL` v `js/app.js`. Je stejný jako u projektu SLOVO. Odkazy s atributem `data-donate` dostanou adresu až ze skriptu.
- Odkaz na příspěvek je na třech místech:
  1. Tlačítko „Podpořit kvíz“ v hlavičce vidí každý hned po příchodu.
  2. Velká výzva „Baví vás to? Podpořte provoz kvízu“ pod kolem se ukáže po třetím zodpovězeném kole (`SUPPORT_AFTER_ROUNDS`). Je pro hráče, které kvíz baví. Tlačítko „Teď ne“ ji skryje do příští návštěvy. Kdo klikne na příspěvek, toho výzva 60 dní neotravuje (`SUPPORT_QUIET_DAYS`, v `localStorage` klíč `wikikviz.supported`). Když dojde kredit, výzva se ukáže vždycky.
  3. Odkaz „Přispět na provoz“ je v patičce.
- Peníze jdou na Stripe účet. Kredit na OpenRouteru se sám nedobíjí.

## Podpis AIdventu

Patička nese podpis AIdventu 2026, den 14, podle `snippety/aidvent-podpis.html` z projektu advent26.

## Nasazení

- Netlify projekt `wikikviz` v týmu miloscermak (Inspiruj.se) je napojený na GitHub. Push do `main` nasadí web i funkci. Build příkaz žádný není, publikuje se kořen repozitáře.
- Doména `wikikviz.inspiruj.se`: DNS pro inspiruj.se je u Hostingeru (ns1.dns-parking.com). Potřebuje CNAME `wikikviz` → `wikikviz.netlify.app`.
- Klíč: `netlify env:set OPENROUTER_API_KEY <klíč> --secret` (nebo v Netlify: Project configuration → Environment variables). Po změně proměnné je potřeba nové nasazení.
- Zabalení funkce lokálně: `netlify build --offline`, výstup v `.netlify/` (je v `.gitignore`).

## Konvence

- Komentáře v kódu česky a vysvětlují záměr. Názvy proměnných anglicky.
- Commit messages anglicky, krátce, v imperativu.
- Texty na webu podle `~/.claude/STYLE.md`: konkrétně, bez frází.
- `localStorage` klíče mají předponu `wikikviz.` a přístup k nim jde přes obal `store`. V soukromém režimu prohlížeče může úložiště chybět.

## Známá omezení

1. Bez AI hra hledá pozměněný údaj, ne vymyšlenou větu. Generátor nezná kontext, takže občas vyrobí moc snadnou lež („Louvre v Londýně“).
2. Generátor je laděný na češtinu. Na anglické Wikipedii funguje hlavně na letopočtech a číslech.
3. AI kola se sdíleným klíčem zatím nikdo nezkoušel s ostrým modelem. Funkce je otestovaná proti skutečné Wikipedii, ale s podvrženou odpovědí modelu. Po nastavení klíče ověř kvalitu lží v češtině a skutečnou cenu kola.
4. Písmo Fraunces se stahuje z Google Fonts. Bez internetu se použije Georgia.
