/*
 * Obsah hry: kategorie, ručně připravené otázky a zásobník témat pro náhodný výběr.
 * Ručně připravené otázky fungují i offline. Témata ze zásobníku se hrají
 * přes živou Wikipedii (lokální generátor nebo AI).
 */
const Topics = (() => {
  const CATEGORIES = [
    { id: "osobnosti", label: "Osobnosti" },
    { id: "dejiny", label: "Dějiny" },
    { id: "veda", label: "Věda a technika" },
    { id: "kultura", label: "Kultura" },
    { id: "mista", label: "Místa" },
    { id: "sport", label: "Sport" }
  ];

  // Ručně připravené otázky: dvě ověřené pravdy, jedna vymyšlená lež a vysvětlení
  const CURATED = [
    {
      title: "Karel IV.",
      categories: ["osobnosti", "dejiny"],
      aliases: ["karel iv", "karel 4", "karel ctvrty"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Karel_IV.",
      truths: [
        "Při křtu dostal jméno Václav a teprve při biřmování ve Francii přijal jméno Karel po svém strýci a kmotrovi, králi Karlu IV. Sličném.",
        "Ovládal pět jazyků, konkrétně češtinu, němčinu, francouzštinu, italštinu a latinu, a sepsal vlastní životopis, u středověkého panovníka zcela výjimečný."
      ],
      lie: "Během pobytu v Paříži si zlomil zápěstí na rytířském turnaji, a proto musel po zbytek života podepisovat královské listiny levou rukou.",
      explanation: "Karel IV. měl podle antropologů vážně poraněnou krční páteř a čelist, možná z turnaje, ale historka o zlomeném zápěstí v Paříži a podepisování levou rukou je vymyšlená."
    },
    {
      title: "Nikola Tesla",
      categories: ["osobnosti", "veda"],
      aliases: ["tesla", "nikola tesla"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Nikola_Tesla",
      truths: [
        "V roce 1880 chodil v Praze jako hospitant na univerzitní přednášky z filozofie, řádně zapsán ale nebyl, protože přijel pozdě a neuměl řecky.",
        "V roce 1893 jako první na světě veřejně předvedl radiokomunikační přístroj, tedy zařízení pro bezdrátový přenos signálu na dálku."
      ],
      lie: "V roce 1903 podal v New Yorku patent na bezdrátový elektrický holicí strojek, který však nikdy nevstoupil do sériové výroby kvůli vysoké ceně.",
      explanation: "Tesla držel stovky patentů v oblasti elektrotechniky, bezdrátový elektrický holicí strojek si však v roce 1903 nikdy nepatentoval."
    },
    {
      title: "Marie Curie-Skłodowská",
      categories: ["osobnosti", "veda"],
      aliases: ["marie curie", "curie", "marie curie sklodowska", "marie sklodowska"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Marie_Curie-Sk%C5%82odowsk%C3%A1",
      truths: [
        "Dodnes zůstává jediným člověkem v historii, který získal Nobelovu cenu ve dvou různých přírodovědných oborech, a to za fyziku i za chemii.",
        "Její laboratorní zápisníky jsou stále natolik radioaktivní, že jsou uloženy v olověných schránkách a badatelé k nim smí jen v ochranném oděvu."
      ],
      lie: "Po získání druhé Nobelovy ceny odmítla nabídku na profesuru v Cambridge, protože univerzita trvala na tom, aby přednášela v angličtině.",
      explanation: "Marie Curie-Skłodowská od roku 1906 přednášela na pařížské Sorbonně; nabídku na profesuru v Cambridge s podmínkou angličtiny nikdy nedostala."
    },
    {
      title: "Franz Kafka",
      categories: ["osobnosti", "kultura"],
      aliases: ["kafka", "franz kafka"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Franz_Kafka",
      truths: [
        "Velkou část dospělého života pracoval jako úředník v Dělnické úrazové pojišťovně v Praze, kde se zabýval bezpečností práce v továrnách.",
        "Před svou smrtí požádal přítele Maxe Broda, aby spálil všechny jeho nevydané rukopisy, ten však jeho přání vědomě nesplnil a dílo vydal."
      ],
      lie: "Během studií práv si přivydělával jako noční korektor jízdních řádů pro rakouské dráhy, což podle životopisců inspirovalo atmosféru románu Zámek.",
      explanation: "Kafka pracoval v pojišťovnách Assicurazioni Generali a v Dělnické úrazové pojišťovně; jako korektor železničních jízdních řádů nikdy nepůsobil."
    },
    {
      title: "Přistání na Měsíci (Apollo 11)",
      categories: ["dejiny", "veda"],
      aliases: ["apollo 11", "pristani na mesici", "mesic", "neil armstrong"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Apollo_11",
      truths: [
        "Když lunární modul Eagle přistával, zbývalo mu podle tehdejších údajů palivo už jen na necelých třicet sekund řízeného letu.",
        "Kvůli obavám z neznámých měsíčních mikroorganismů museli všichni tři astronauti do karantény, která trvala tři týdny od odletu z Měsíce."
      ],
      lie: "Neil Armstrong při výstupu omylem upustil na měsíční povrch náhradní čočku fotoaparátu, kterou musel Buzz Aldrin vyzvednout pomocí kleští.",
      explanation: "Žádná upuštěná čočka fotoaparátu se během výstupu na Měsíc neřešila — jde o zcela vymyšlenou příhodu."
    },
    {
      title: "Potopení Titaniku",
      categories: ["dejiny"],
      aliases: ["titanic", "titanik", "potopeni titaniku"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Titanic",
      truths: [
        "Čtvrtý komín parníku byl ve skutečnosti jen maketa pro lepší estetický dojem a sloužil pouze k odvětrávání, mimo jiné lodní kuchyně.",
        "Hlídce ve vraním hnízdě chyběly dalekohledy, protože je důstojník David Blair, odvelený těsně před vyplutím, uložil ve své kajutě."
      ],
      lie: "Krátce před nárazem do ledovce nechal kapitán Smith vypnout venkovní osvětlení palub, aby hlídky v mlze lépe rozeznaly obrysy kry na hladině.",
      explanation: "V noci potopení Titaniku nebyla mlha (noc byla jasná a bezměsíčná) a kapitán Smith venkovní osvětlení palub nevypínal."
    },
    {
      title: "Jaroslav Hašek",
      categories: ["osobnosti", "kultura"],
      aliases: ["hasek", "jaroslav hasek", "svejk"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Jaroslav_Ha%C5%A1ek",
      truths: [
        "V roce 1911 založil recesistickou Stranu mírného pokroku v mezích zákona a kandidoval za ni na Královských Vinohradech, tehdy samostatném městě.",
        "Během pobytu v sovětském Rusku vstoupil do Rudé armády a vydával několik časopisů, mimo jiné vůbec první časopis v burjatštině."
      ],
      lie: "Poslední nedokončenou kapitolu Švejka nadiktoval v Lipnici nad Sázavou svému lékaři na zadní stranu receptu jen dva dny před svou smrtí.",
      explanation: "Hašek sice v Lipnici diktoval Švejka písaři, ale historka o diktování lékaři na zadní stranu receptu je smyšlená."
    },
    {
      title: "Leonardo da Vinci",
      categories: ["osobnosti", "kultura"],
      aliases: ["leonardo", "da vinci", "leonardo da vinci"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Leonardo_da_Vinci",
      truths: [
        "Většinu svých soukromých poznámek a náčrtů zapisoval zrcadlovým písmem zprava doleva, pravděpodobně proto, že byl levák.",
        "V roce 1482 se ucházel o službu u milánského vévody dopisem, v němž se představil především jako vojenský inženýr a malířství zmínil až na konci."
      ],
      lie: "Během pobytu ve Florencii navrhl pro rodinu Medicejů mechanickou loutnu poháněnou vodním kolem, která dokázala sama přehrát dvě krátké melodie.",
      explanation: "Leonardo sice navrhl několik originálních hudebních nástrojů, ale mechanickou loutnu poháněnou vodním kolem pro Mediceje nikdy nevytvořil."
    },
    {
      title: "Emil Zátopek",
      categories: ["osobnosti", "sport"],
      aliases: ["zatopek", "emil zatopek"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Emil_Z%C3%A1topek",
      truths: [
        "Na letních olympijských hrách v Helsinkách roku 1952 vyhrál běh na pět i deset kilometrů a přidal zlato v maratonu, který tehdy běžel poprvé.",
        "Jednu ze svých helsinských zlatých medailí, tu z běhu na deset kilometrů, věnoval roku 1966 Australanovi Ronu Clarkeovi, který olympiádu nikdy nevyhrál."
      ],
      lie: "V zimních měsících trénoval vytrvalost tak, že běhal s batohem plným mokrého písku po zasněžené sjezdovce v Beskydech v těžkých vojenských botách.",
      explanation: "Zátopek skutečně trénoval v těžkých vojenských botách a nosíval na zádech manželku Danu, ale batoh s mokrým pískem na sjezdovce v Beskydech je vymyšlený."
    },
    {
      title: "Sametová revoluce",
      categories: ["dejiny"],
      aliases: ["sametova revoluce", "17 listopad", "1989"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Sametov%C3%A1_revoluce",
      truths: [
        "Studentská demonstrace 17. listopadu byla původně oficiálně povolenou pietní akcí k padesátému výročí uzavření českých vysokých škol nacisty.",
        "Václav Havel byl 29. prosince 1989 zvolen prezidentem jednomyslně, tedy i hlasy komunistických poslanců, pro které byl donedávna nepřítelem."
      ],
      lie: "Během generální stávky 27. listopadu se na dvě hodiny zastavila i výroba v pivovaru v Plzni, kde sládci vyvěsili na varnu československou vlajku.",
      explanation: "Generální stávka 27. listopadu skutečně trvala dvě hodiny, konkrétní historka o zastavení varny a vlajce v plzeňském pivovaru je ale vymyšlená."
    },
    {
      title: "Albert Einstein",
      categories: ["osobnosti", "veda"],
      aliases: ["einstein", "albert einstein"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Albert_Einstein",
      truths: [
        "V roce 1952 dostal oficiální nabídku stát se druhým prezidentem Izraele, kterou však zdvořile odmítl s tím, že mu chybí zkušenosti s lidmi.",
        "Nobelovu cenu za fyziku nezískal za teorii relativity, ale za vysvětlení fotoelektrického jevu a za zásluhy o rozvoj teoretické fyziky."
      ],
      lie: "Během ročního působení na německé univerzitě v Praze si oblíbil hraní šachů v kavárně Slavia, kde pravidelně prohrával s místním vrchním.",
      explanation: "Einstein v Praze v letech 1911–1912 skutečně působil, ale pravidelné šachové partie s vrchním v kavárně Slavia jsou smyšlené."
    },
    {
      title: "Alan Turing",
      categories: ["osobnosti", "veda"],
      aliases: ["turing", "alan turing"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Alan_Turing",
      truths: [
        "Byl vynikající vytrvalec: při pokusu o nominaci na olympiádu 1948 zaběhl maraton jen o jedenáct minut pomaleji než pozdější britský stříbrný medailista.",
        "Během druhé světové války působil v britském Bletchley Parku, kde zásadně přispěl k prolomení německé šifry Enigma pomocí stroje zvaného Bombe."
      ],
      lie: "Po válce krátce pracoval jako poradce pro britskou poštu, kde navrhl mechanický třídič dopisů schopný rozpoznávat poštovní směrovací čísla.",
      explanation: "Turing po válce pracoval v National Physical Laboratory a v Manchesteru; poštovní směrovací čísla byla v Británii zavedena až po jeho smrti."
    },
    {
      title: "Pražská defenestrace (1618)",
      categories: ["dejiny"],
      aliases: ["defenestrace", "prazska defenestrace", "1618"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Pra%C5%BEsk%C3%A1_defenestrace_(1618)",
      truths: [
        "Oba královští místodržící i písař Filip Fabricius pád z okna Starého královského paláce přežili a Fabricius později dostal přídomek „z Hohenfallu“.",
        "Katolíci přičítali zázračné přežití ochraně Panny Marie, zatímco protestanté tvrdili, že pád ztlumila hromada listin a odpadků pod okny."
      ],
      lie: "Jednoho z místodržících zachytil při pádu železný držák na pochodně, takže si při dopadu na zem pouze vymkl kotník a okamžitě utekl pěšky na Malou Stranu.",
      explanation: "Slavata si při pádu vážně poranil hlavu a ostatní mu pomohli do Lobkovického paláce; železný držák na pochodně a útěk s vymknutým kotníkem jsou vymyšlené."
    },
    {
      title: "Charles Darwin",
      categories: ["osobnosti", "veda"],
      aliases: ["darwin", "charles darwin"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Charles_Darwin",
      truths: [
        "Předtím než nastoupil na loď Beagle jako přírodovědec, studoval v Edinburghu medicínu, ale studia zanechal mimo jiné kvůli odporu k tehdejším operacím.",
        "Vydání svého klíčového díla O původu druhů odkládal téměř dvacet let a publikoval ho až poté, co k podobné teorii dospěl nezávisle Alfred Russel Wallace."
      ],
      lie: "Z plavby po Galapágách si přivezl živého leguána mořského, kterého choval ve vyhřívaném skleníku svého domu v Downu ještě dalších šest let.",
      explanation: "Darwin leguány mořské na Galapágách pozoroval, ale žádného si domů do skleníku v Downu nepřivezl ani nechoval."
    },
    {
      title: "Božena Němcová",
      categories: ["osobnosti", "kultura"],
      aliases: ["nemcova", "bozena nemcova"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Bo%C5%BEena_N%C4%9Bmcov%C3%A1",
      truths: [
        "Ačkoli je považována za zakladatelku moderní české prózy, v dětství se na vychování ve Chvalkovicích učila německy a český pravopis zdokonalovala až v dospělosti.",
        "Její nejznámější dílo Babička vyšlo poprvé roku 1855 ve čtyřech sešitech v době, kdy spisovatelka trpěla těžkou chudobou a ztrátou nejstaršího syna."
      ],
      lie: "Během pobytu na Slovensku se naučila vázat knihy a několik prvních výtisků svých pohádek vlastnoručně svázala do lněného plátna pro své přátele.",
      explanation: "Němcová na Slovensku sbírala lidové pohádky a písně, ale knihařství se nikdy neučila ani vlastní výtisky nesvazovala."
    },
    {
      title: "Bitva u Slavkova",
      categories: ["dejiny"],
      aliases: ["slavkov", "bitva u slavkova", "austerlitz", "napoleon"],
      wikiUrl: "https://cs.wikipedia.org/wiki/Bitva_u_Slavkova",
      truths: [
        "Napoleon schválně oslabil své pravé křídlo, aby spojenecká vojska vylákal ze strategicky výhodných Prateckých výšin, které pak rychle obsadil.",
        "Historka o tisících ruských vojáků utopených po rozstřílení ledu na Žatčanském rybníku byla z velké části Napoleonovou propagandou a obětí bylo jen několik."
      ],
      lie: "Před začátkem bitvy nechal francouzský maršál Davout rozdat svým pěšákům vlněné rukavice ukořistěné den předtím ze zásobovacího vozu v Brně.",
      explanation: "Davoutův sbor dorazil ke Slavkovu po vyčerpávajícím nuceném pochodu z Vídně, nikoli s ukořistěnými rukavicemi z Brna."
    }
  ];

  // Témata pro náhodný výběr přes živou Wikipedii (názvy českých hesel)
  const POOL = {
    osobnosti: [
      "Václav Havel", "Tomáš Garrigue Masaryk", "Jan Hus", "Jan Amos Komenský", "Milada Horáková",
      "Jan Palach", "Napoleon Bonaparte", "Kleopatra VII.", "Winston Churchill", "Mahátma Gándhí",
      "Abraham Lincoln", "Jára Cimrman", "Coco Chanel", "Steve Jobs", "Marie Terezie", "Rudolf II."
    ],
    dejiny: [
      "Bitva na Bílé hoře", "Mnichovská dohoda", "Operace Anthropoid", "Pražské jaro",
      "Invaze vojsk Varšavské smlouvy do Československa", "Pád Berlínské zdi", "Velká francouzská revoluce",
      "Havárie jaderné elektrárny Černobyl", "Velký požár Londýna", "Husitské války", "Zlatá bula sicilská",
      "Kubánská raketová krize"
    ],
    veda: [
      "Otto Wichterle", "Isaac Newton", "Galileo Galilei", "Ada Lovelace", "Stephen Hawking",
      "Gregor Johann Mendel", "Penicilin", "Sputnik 1", "Hubbleův vesmírný teleskop", "Černá díra",
      "Tyrannosaurus", "Jaroslav Heyrovský"
    ],
    kultura: [
      "Mona Lisa", "Wolfgang Amadeus Mozart", "Antonín Dvořák", "Bedřich Smetana", "Karel Čapek",
      "Alfons Mucha", "Frida Kahlo", "Miloš Forman", "Charlie Chaplin", "The Beatles", "Elvis Presley",
      "Harry Potter", "Kytice (Erben)", "Jan Werich"
    ],
    mista: [
      "Pražský orloj", "Karlův most", "Pražský hrad", "Eiffelova věž", "Socha Svobody", "Velká čínská zeď",
      "Stonehenge", "Tádž Mahal", "Machu Picchu", "Koloseum", "Mount Everest", "Sněžka", "Pompeje"
    ],
    sport: [
      "Pelé", "Usain Bolt", "Michael Jordan", "Roger Federer", "Martina Navrátilová", "Věra Čáslavská",
      "Jaromír Jágr", "Dominik Hašek", "Tour de France", "Wimbledon", "Olympijské hry", "Mistrovství světa ve fotbale"
    ]
  };

  function normalize(str) {
    return String(str)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Název hesla odvozený z odkazu (kvůli obrázku a dalším kolům z Wikipedie)
  function wikiTitle(round) {
    return decodeURIComponent(round.wikiUrl.split("/wiki/")[1]).replace(/_/g, " ");
  }

  // Přesná shoda dotazu s ručně připravenou otázkou (název nebo přezdívka)
  function findCurated(query) {
    const q = normalize(query);
    if (!q) return -1;
    return CURATED.findIndex((t) =>
      normalize(t.title) === q ||
      normalize(wikiTitle(t)) === q ||
      t.aliases.some((a) => normalize(a) === q)
    );
  }

  // Volnější shoda pro našeptávač
  function searchCurated(query) {
    const q = normalize(query);
    if (q.length < 3) return [];
    return CURATED
      .map((t, index) => ({ t, index }))
      .filter(({ t }) => [t.title, ...t.aliases].some((name) => normalize(name).includes(q)))
      .slice(0, 2)
      .map(({ index }) => index);
  }

  function poolEntries(category) {
    const ids = category ? [category] : Object.keys(POOL);
    return ids.flatMap((id) => POOL[id].map((title) => ({ title, category: id })));
  }

  return { CATEGORIES, CURATED, POOL, normalize, wikiTitle, findCurated, searchCurated, poolEntries };
})();
