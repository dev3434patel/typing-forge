/**
 * Harder vocabulary for people who already type the everyday words quickly: longer words,
 * double letters, accents, rare letters, conjuncts and awkward finger movements.
 * Original editorial lists, not a measured difficulty ranking. Changing a list needs a new
 * HARD_CONTENT_VERSION in content-policy.ts, because saved results are compared by it.
 * Load it through loadHardWords(), so the first page stays small.
 */

const list = (source: string): readonly string[] => Object.freeze([...new Set(source.normalize('NFC').split(/\s+/u).filter(Boolean))]);

/** Keyed by content pack id; every pack has a list. */
export const hardWords: Readonly<Record<string, readonly string[]>> = {
  en: list(`
    abbreviation accommodate accomplish achievement acknowledge acquaintance acquisition adequately adjacent advantageous
    aesthetic aggressive algorithm ambiguous analytical anniversary anonymous apparatus appreciate approximately
    arbitrary architecture assessment asymmetric atmosphere authentic awkward bankruptcy beautifully beginning
    benevolent bibliography boundary breakthrough brilliant bureaucracy calculation camouflage category ceiling
    challenging championship characteristic chronological circumstance colleague committee comparison compelling comprehensive
    concurrent conscience conscientious consequence consequently contemporary controversy convenience correspondence curiosity
    definitely deliberately democracy deterioration dictionary dilemma disappear disappointment discipline discrepancy
    distinguished dizzying earthquake eccentric efficiency electricity eliminate embarrass emphasize encyclopedia
    enthusiasm entrepreneur environment equilibrium equivalent exaggerate excellence exhaustion exhilarating existence
    experimental expertise extraordinary extravagant fascinating fluctuation foreigner fundamental geography government
    grammatical guarantee haphazard harassment hemisphere hierarchy hypothesis hypocrisy identical illuminate
    immediately independent indispensable infrastructure ingenious innovative inquisitive instantaneous intelligence interpretation
    irresistible jeopardize jewellery journalism judicious justification juxtapose kaleidoscope kilometre knowledgeable
    labyrinth legitimate leisure liaison lieutenant lightweight luxurious magnificent maintenance manoeuvre
    mathematics mechanism metropolitan millennium miniature miscellaneous mischievous mysterious necessary negotiate
    neighbourhood noticeable obsolete occasionally occurrence optimization orchestra outrageous overwhelming parallel
    parallax parliament peculiar permanent perseverance personnel phenomenon philosophy phrase physically
    pneumonia possession precision predecessor prejudice preliminary privilege probability pronunciation psychology
    questionnaire quizzical rebellious receipt recommend reconnaissance rehearsal reluctant remembrance renaissance
    resilience restaurant rhythm sacrifice satellite schedule scholarship scrutinize silhouette simultaneous
    sophisticated spontaneous squeezing strengthen subconscious subsequently substantial subtlety successful supersede
    surveillance susceptible symmetrical synchronize technique temperature threshold throughout tranquility transparent
    twelfth ubiquitous unanimous unforgettable unnecessary vacuum vengeance versatile vocabulary voluntary
    vulnerable weightlessness whimsical wholesome withdrawal xylophone yesterday zealous zigzag zoology
  `),
  es: list(`
    abastecimiento abreviación acontecimiento acuífero adquisición agradecimiento almacenamiento análisis antigüedad aprendizaje
    aprovechar arquitectura atmósfera automóvil averiguar ayuntamiento bibliográfico bilingüe brújula burbujear
    búsqueda calefacción característica catástrofe cigüeña circunstancia comportamiento comprensión comunicación conocimiento
    consecuencia construcción contraseña cortocircuito crecimiento cuestionario desafortunadamente desarrollo descubrimiento desenvolverse
    desgraciadamente dieciséis diccionario difícilmente enciclopedia enfermedad enriquecer entusiasmo equilibrio equivocación
    escalofrío esdrújula especialización espectáculo establecimiento estadística estrategia excepcional exhaustivo experimentar
    extraordinario farmacéutico ferrocarril filosofía flexibilidad fotografía funcionamiento generalización geográfico guitarrista
    herramienta hipótesis huésped identificación imprescindible incertidumbre independiente infraestructura inolvidable inquietud
    instantáneo intercambio investigación jeroglífico jurisdicción kilómetro laboratorio lingüística llovizna matemáticas
    mecanismo murciélago necesariamente obstáculo ortografía paralelepípedo parcialmente pedagógico pingüino precaución
    psicología quehacer quirófano rascacielos reconocimiento refrigerador responsabilidad semáforo sencillez significativo
    simultáneamente sorprendente subterráneo tecnología temperatura transcurrir trabalenguas universitario vergüenza vocabulario
  `),
  fr: list(`
    accomplissement accueillir acquérir aéroport aiguille ambiguïté améliorer anniversaire apparaître apprentissage
    approfondir architecture authentique avertissement bibliothèque bienveillance bouleversement brouillard bruyamment
    caractéristique catastrophe chaleureusement chirurgien chronologique cinquante citoyenneté commencement communauté compréhension
    concurrence connaissance conscience conséquence coïncidence coquelicot croissance cueillir cyclique débrouillard
    déséquilibre développement dictionnaire différemment diplômé disponibilité éblouissant écureuil efficacité égoïsme
    électricité embouteillage émerveillement encyclopédie enseignement enthousiasme environnement épanouissement équilibre étonnamment
    événement exceptionnel exigeant expérience extraordinaire feuilleter fréquemment gouvernement grenouille habituellement
    hiérarchie hypothèse immédiatement inconnu indépendance infrastructure inoubliable intelligence interprétation investissement
    jardinage judiciaire juxtaposer labyrinthe magnifique malheureusement mathématiques merveilleux millefeuille
    naïveté nécessaire nettoyage orthographe orgueilleux parallèle parapluie particulièrement pharmacie philosophie
    phénomène pneumatique précédemment prononciation psychologie quatorze quelquefois quincaillerie rafraîchissement reconnaissance
    réfléchir renouvellement rythme scientifique serrurerie soigneusement sympathique technologie température tranquillité
    trébucher vieillissement voyageur vraisemblablement
  `),
  de: list(`
    Abenteuer Abhängigkeit abschließend Achterbahn allmählich Angelegenheit anschließend Arbeitsgemeinschaft Atmosphäre außergewöhnlich
    ausführlich Auszeichnung Bedürfnis begeistert Beschäftigung Bevölkerung Bibliothek Bleistiftspitzer Brückenpfeiler Bürgermeister
    Charakter durchschnittlich eigentümlich Eichhörnchen einschließlich Entscheidung Entwicklung Erkältung Erlebnis erwünscht
    Fähigkeit Fahrkartenautomat fortschrittlich Freundschaft Frühstück Führerschein Gedächtnis Gelegenheit Geschwindigkeit Gesellschaft
    gewöhnlich gleichgültig Gleichgewicht Grundstück Handschuhe Hauptbahnhof herausfordernd hervorragend Höflichkeit jahrhundertelang
    Kreuzung Krankenversicherung künstlerisch Kühlschrank Landwirtschaft Leidenschaft leistungsfähig Lieblingsbuch Mannschaft Mittelpunkt
    möglicherweise Nachbarschaft nachträglich Oberfläche öffentlich ordnungsgemäß Persönlichkeit Pflichtbewusstsein pünktlich Quadratmeter
    Qualität Quittung Rechtschreibung regelmäßig Rhythmus Rückschritt Sehenswürdigkeit Schlüsselbund Schmetterling schließlich
    Schwierigkeit selbstverständlich Streichholzschächtelchen Süßigkeiten Tätigkeit Überraschung überwältigend überzeugend umständlich Unabhängigkeit
    unermüdlich unglaublich ursprünglich Verantwortung verhältnismäßig Verständnis verschwenderisch Vergnügen vollständig Vorstellungskraft
    wahrscheinlich Weihnachtsbaum Wettbewerb Wissenschaft Wörterbuch Zahnarzt Zeitschrift Zufriedenheit zusammengehörig zwanzigste
    Zwischenzeit zweifellos
  `),
  pt: list(`
    abastecimento abrangência acolhimento acontecimento administração agradecimento alimentação ambiguidade aniversário aperfeiçoamento
    aprendizagem aquecimento arquitetura atenciosamente autêntico avaliação bibliotecário bússola cabeçalho características
    catástrofe circunstância coincidência compreensão comunicação conhecimento consciência consequência construção contemporâneo
    crescimento cumprimentar curiosidade desafiador desempenho desenvolvimento dicionário disponibilidade educação eficiência
    eletricidade embarcação empreendedor enciclopédia engenheiro entusiasmo equilíbrio esclarecimento espontâneo essencialmente
    estatística estratégia exaustivo excelência exceção excepcional experiência extraordinário filosofia flexibilidade
    fotógrafo funcionário generosidade geográfico habilidade hipótese honestidade identificação imediatamente imprescindível
    independência inesquecível infraestrutura inteligência interpretação investigação jabuticaba jornalismo jurisdição laboratório
    linguística maravilhoso matemática mecanismo necessidade negociação obrigatório obstáculo oportunidade orçamento
    ortografia paralelepípedo perseverança planejamento possibilidade precaução privilégio psicologia quilômetro questionário
    reconhecimento relâmpago responsabilidade satisfação simultâneo sobrancelha substituição superfície tecnologia temperatura
    tranquilidade transparência travesseiro vocabulário
  `),
  it: list(`
    abbigliamento abbreviazione abitudine accappatoio accelerare accoglienza acquisizione affascinante aggiornamento aggressivo
    allenamento ambiguità anniversario apparecchio apprendimento approfondire architettura arricchire asciugamano atmosfera
    atteggiamento attraversare autenticità avvenimento avvicinare bellezza biblioteca bottiglia caratteristica catastrofe
    cinquantacinque circostanza coincidenza comprensione comunicazione conchiglia conoscenza conseguenza consapevolezza coraggioso
    cucchiaino curiosità decisamente difficoltà disoccupazione dizionario efficienza elettricità enciclopedia entusiasmo
    equilibrio esattezza esperienza eccezionale fazzoletto festeggiare fiammifero filosofia flessibilità fotografia
    gentilezza ghiacciaio giustificazione gorgheggiare grattacielo guadagnare handicap immaginazione immediatamente impegnativo
    incoraggiare indimenticabile indipendenza infrastruttura innaffiatoio insegnamento intelligenza interpretazione investigazione jazzista
    labirinto lungimirante magnifico matematica meccanismo meraviglioso millennio mezzogiorno necessario obbligatorio
    occasionalmente occhiali opportunità orchestra orgoglioso palcoscenico parallelo passeggiata pazienza pennarello
    possibilità precedentemente privilegio pronuncia psicologia pubblicità quaderno questionario raccogliere ragionevole
    responsabilità riconoscimento ringraziamento scioglilingua sciogliere semplicità soddisfazione sopracciglia sottolineare specchio
    straordinario sviluppo temperatura tranquillità ufficiale uguaglianza vocabolario zucchero
  `),
  ru: list(`
    абсолютно автобиография администрация аккуратность аплодисменты архитектура безопасность беспокойство библиотека благодарность
    благополучие бутерброд велосипедист взаимодействие вдохновение воображение воспоминание впечатление выключатель высказывание
    гостеприимство государственный грамматика действительность деятельность достопримечательность доказательство доверчивость драгоценность естественный
    животноводство жизнерадостный заблуждение заинтересованность законодательство замечательный землетрясение здравствуйте знаменитость изобретение
    иллюстрация исключительный исследование искусственный источник калейдоскоп качественный квалификация колокольчик компьютерный
    конструкция корреспондент кратковременный лаборатория лестница любознательный математика международный мировоззрение молниеносный
    мужественность наблюдательность наслаждение национальность независимость необходимость неожиданность обстоятельство обязательный объяснение
    объявление окрестность оптимистический ответственность очаровательный параллельный педагогический переключатель перпендикулярный подразделение
    подъезд последовательность превосходный предпочтение предприниматель представление преимущество преподаватель приключение приветствие
    происшествие производительность пространство профессиональный психология путешественник равновесие разнообразие распространение рассуждение
    революция режиссёр самостоятельный сверхъестественный свидетельство своеобразный следовательно совершенство современный сопротивление
    соревнование сосредоточенность сотрудничество справедливость строительство существование счастливый съёмочный телевизионный терпеливость
    торжественный трудолюбивый удовольствие университет усовершенствование учреждение характеристика художественный целеустремлённость человечество
    чувствительность шестнадцать щедрость экспериментальный электричество энциклопедия
  `),
  hi: list(`
    अंतरराष्ट्रीय अध्यक्ष अध्यापिका अनिश्चितता अनुच्छेद अनुशासन अपेक्षाकृत अभिव्यक्ति अर्थव्यवस्था अवस्था
    आत्मनिर्भर आत्मविश्वास आध्यात्मिक आवश्यकता आश्चर्यजनक इच्छाशक्ति उच्चारण उज्ज्वल उत्कृष्ट उत्तरदायित्व
    उत्साहपूर्वक उद्देश्य उपलब्धि उपस्थिति ऐतिहासिक औद्योगिक औपचारिक कर्तव्यनिष्ठ कार्यक्रम कार्यान्वयन
    कृतज्ञता कृत्रिम कृष्ण क्रमशः क्षमता क्षेत्रफल गणतंत्र ग्रंथालय ग्रामीण चक्रवृद्धि
    चिकित्सालय जिज्ञासा ज्ञानवर्धक ज्योतिष ज्वालामुखी तत्काल तात्पर्य दृष्टिकोण दुर्घटना
    दुर्भाग्यवश द्वितीय धैर्यपूर्वक नागरिकता निरीक्षण निर्देशक निर्वाचन निष्कर्ष निष्पक्षता न्यायालय
    न्यायाधीश पत्रकारिता परिप्रेक्ष्य परिवर्तन परिश्रम पर्यावरण पर्यवेक्षक पारिश्रमिक पुनर्निर्माण पृष्ठभूमि
    प्रक्रिया प्रतिक्रिया प्रतिनिधित्व प्रतिस्पर्धा प्रत्यक्ष प्रधानमंत्री प्रशासनिक प्रशिक्षण प्रसिद्ध प्रस्तुतीकरण
    प्राथमिकता प्रायश्चित्त प्रोत्साहन बुद्धिमत्ता ब्रह्मांड भ्रष्टाचार मंत्रालय मनोवैज्ञानिक महत्त्वपूर्ण महत्त्वाकांक्षा
    मुख्यमंत्री मूल्यांकन यथार्थवादी राष्ट्रपति राष्ट्रीयकरण लोकतांत्रिक वक्तृत्व वार्षिकोत्सव विज्ञापन विद्यार्थी
    विद्युत विश्लेषण विश्वविद्यालय विश्वसनीय विशेषज्ञ वैज्ञानिक व्यक्तित्व व्यवसाय व्यवस्थापक व्यावहारिक
    शिष्टाचार शृंखला श्रद्धांजलि संक्षिप्त संघर्ष संपूर्णता संबंधित संरक्षण संविधान संस्कृति
    सर्वश्रेष्ठ सहानुभूति साक्षात्कार साम्राज्य सार्वजनिक सिद्धांत सौंदर्य स्पष्टीकरण स्वतंत्रता स्वास्थ्य
    स्मृतिचिह्न हस्तक्षेप हस्ताक्षर हृदयस्पर्शी
  `),
  ar: list(`
    استراتيجية استقلالية استكشاف استمرارية استنتاجات استهلاك استثنائي استفسارات اقتصادية اكتشافات
    الأخلاقيات الإبداعية الإحصائيات الاحتمالات الاختراعات الاستثمارات الاستعدادات الامتحانات الانطباعات البرمجيات
    البيئية التاريخية التخصصات التحديات التطبيقات التعليمات التفاصيل التكنولوجيا التواصل الجغرافيا
    الحضارات الديمقراطية الرياضيات السلوكيات الصحافة الضرورية الطموحات الظروف العلاقات الفلسفة
    القدرات الكهرباء اللغويات المؤتمرات المؤسسات المجتمعات المحافظة المخطوطات المستشفيات المستقبل
    المسؤولية المشروعات المصطلحات المعلومات المفاوضات المكتبات الملاحظات المنافسة المهندسون الموسوعة
    النظريات الهندسة الوثائق انخفاض انعكاسات بالإضافة بروتوكول تخطيط ترجمة تشجيع
    تصميمات تطوير تعاون تفاؤل تقديرات تكاملية تلقائيا جمهورية ديناميكية سيناريوهات
    شخصيات صلاحيات ضوضاء طائرات ظواهر عبقرية غطرسة فيزيائية قاموس كيميائية
    لاجئون مؤثرات متخصصون متسلسلة مثابرة محاضرات مختبرات مرونة مستحيل مستودعات
    مشاركة مصداقية مضاعفات مظاهرات معادلات مغامرات مقترحات ملابسات منهجية موضوعية
    نشاطات هيدروجين وسائل يتساءلون
  `),
  'gu-Latn': list(`
    aabhushan aadhyatmik aakarshak aantarrashtriya aarthik aashcharya abhinandan abhivyakti adhyapak adhyaksha
    akasmaat anubhav anushasan arthvyavastha atmavishwas avashyakta avkash bhashantar bhavishya brahmand
    buddhishali chamatkar chikitsalay chitrakam dharmashala dhyanpurvak drashtikon farajiyat ganatantra granthalay
    gujarati hastakshar hoshiyar itihaskar jagrukta janmadivas jignasa jivancharitra jvalamukhi karyakram
    kartavya khagolshastra kshetrafal lokpriyata lokshahi mahattvapurna mantralaya margdarshan mukhyamantri mulyankan
    nagarpalika nirikshan nishkarsh nyayadhish nyayalay paristhiti parivartan parishram paryavaran patrakar
    prabhavshali pradarshan pradhanmantri pragatishil prakashak prakruti pramanikta prasiddha pratinidhi prayogshala
    prerana protsahan pustakalay rashtrapati rashtriya sahityakar samajshastra samvidhan sanrakshan sanskruti
    sarvashreshtha shikshan shraddhanjali siddhant spardhatmak spashtikaran svatantrata swabhavik swasthya tatkalik
    uchcharan utkrushta utsahpurvak vaignanik vidyarthi vigyapan vishleshan vishwavidyalay vyaktitva vyavasthapak
    vyavahar yogyata
  `),
};
