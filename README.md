# Dvě pravdy, jedna lež

Kvíz z Wikipedie. Zadejte osobnost, událost, místo nebo cokoli jiného, co má heslo na Wikipedii. Hra ukáže tři tvrzení: dvě jsou pravdivá, jedno lže. Poznáte, které?

**Hrát:** https://wikikviz.inspiruj.se/

## Jak to funguje

- **Ručně připravené otázky.** Šestnáct témat od Karla IV. po Sametovou revoluci, s fakty ověřenými proti Wikipedii.
- **Kola s AI.** Jazykový model (Claude Haiku přes OpenRouter) vybere z hesla dvě fakta a třetí si vymyslí. Každé pravdivé tvrzení musí doložit doslovnou citací z hesla. Když ji nedoloží, hra ho nepustí.
- **Kola bez AI.** Hra vezme z hesla tři skutečné věty a v jedné nenápadně změní rok, číslo, místo nebo měsíc. Po odhalení ukáže, co bylo v originále.

K tomu našeptávač hesel s fotkami, náhodná témata v šesti kategoriích, víc kol z jednoho hesla, série a rekord, tmavý režim a klávesové zkratky (`1` `2` `3` tip, `N` nové téma, `/` hledat).

## Spuštění

Stačí otevřít `index.html` v prohlížeči, nebo spustit jednoduchý server:

```bash
python3 -m http.server 8765
```

Bez serverové funkce hra kola s AI vynechá a hraje bez nich. S funkcí to jde přes [Netlify CLI](https://docs.netlify.com/cli/get-started/):

```bash
netlify dev
```

Funkce potřebuje klíč od [OpenRouteru](https://openrouter.ai/) v proměnné prostředí `OPENROUTER_API_KEY`.

## Technika

Čisté HTML, CSS a JavaScript bez frameworku a bez buildu. Texty a obrázky jdou z veřejného API Wikipedie přímo v prohlížeči. Kola s AI počítá serverová funkce na Netlify (`netlify/functions/kolo.mjs`). Dostane jen název hesla, text si stáhne sama a klíč k modelu nikdy neopustí server.

Podrobnosti pro vývoj jsou v [CLAUDE.md](CLAUDE.md).

## Podpora

Kvíz je zdarma a bez reklam. Kola s AI ale něco stojí. Pokud vás baví, můžete [přispět na provoz](https://buy.stripe.com/dRmcN50xf2So7eybO93ZK00).

## Licence

Texty z Wikipedie jsou pod licencí [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Projekt Miloše Čermáka a [Inspiruj.se](https://inspiruj.se), [AIdvent 2026](https://aidvent.inspiruj.se/), den 14.
