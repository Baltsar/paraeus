// Only type imports from the model: tools load this file with plain Node,
// which cannot resolve an extensionless value import.
import type { GlossaryDraft } from "../model";

// The explanations below are unreviewed drafts. A clinician must check every
// explanation before launch. Only a handful of Arabic and Spanish translations
// ship for now. They were drafted by a model from the Swedish, corrected for
// the errors a reviewer flagged, and no reader of either language has checked
// them yet, so they stay marked unreviewed in the reader's language; the rest
// land language by language after a volunteer who speaks the language has
// checked each one (and the Swedish is clinician-reviewed). The glossary
// content is licensed CC BY-SA 4.0.
// Words that are themselves a verdict, such as godartad, elakartad, malign and
// malignitet, are left out until the clinician reviewer decides whether the
// glossary may explain them: their meaning alone tells the reader what a
// finding was.
export const healthSvDrafts: readonly GlossaryDraft[] = [
  {
    term: "Kontaktorsak",
    aliases: [],
    explain: "Anledningen till kontakten med vården. Ibland är det vården som har hört av sig.",
    translations: { ar: "سبب التواصل مع الرعاية الصحية. أحيانًا تكون الرعاية الصحية هي التي بادرت بالتواصل.", es: "El motivo del contacto con la atención sanitaria. A veces es la atención sanitaria la que se ha puesto en contacto." },
  },
  {
    term: "Anamnes",
    aliases: [],
    explain: "Det som har berättats om besvären och hälsan, oftast av personen själv, ibland av en närstående, så som vårdpersonalen skrev ner det.",
  },
  {
    term: "coxartros",
    aliases: [],
    explain: "Förslitning i höftleden (artros). Brosket i leden har blivit tunnare, så höften kan bli stel och göra ont. Vanligt med stigande ålder.",
  },
  {
    term: "Ortostatiskt blodtryck",
    aliases: [],
    explain: "Blodtrycket mäts liggande och sedan stående, för att se om det sjunker när du reser dig. Ett stort fall kan ge yrsel.",
  },
  {
    term: "rollator",
    aliases: [],
    explain: "Ett gåhjälpmedel med hjul, handtag och bromsar som du går bakom och stöder dig på. Har ofta en sits.",
  },
  {
    term: "arbetsterapeut",
    aliases: [],
    explain: "En yrkesperson som hjälper dig att klara vardagen, till exempel med hjälpmedel.",
  },
  {
    term: "Rtg",
    aliases: [],
    explain: "Röntgen.",
    translations: { ar: "الأشعة السينية.", es: "Radiografía." },
  },
  {
    term: "kotkropp",
    aliases: [],
    explain: "Den bärande delen av en ryggkota.",
  },
  {
    term: "osteoporotisk",
    aliases: [],
    explain: "Som har med benskörhet (osteoporos) att göra. Vid benskörhet är skelettet skörare och går lättare sönder.",
  },
  {
    term: "kompressionsfraktur",
    aliases: [],
    explain: "Ett benbrott där en ryggkota har tryckts ihop och blivit lägre.",
  },
  {
    term: "DT",
    aliases: [],
    explain: "Datortomografi (skiktröntgen, CT). En röntgen som ger detaljerade bilder i tunna skikt.",
  },
  {
    term: "Diktat",
    aliases: [],
    explain: "Anteckningen talades in och skrevs sedan ut.",
  },
  {
    term: "artros",
    aliases: [],
    explain: "Brosket i en led blir tunnare, så leden kan bli stel och göra ont. Vanligt med stigande ålder. Inte samma sak som artrit.",
  },
  {
    term: "artrit",
    aliases: [],
    explain: "Inflammation i en led. Leden kan bli svullen, varm, stel och öm. Det finns många orsaker. Inte samma sak som artros.",
  },
  {
    term: "Spondylos",
    aliases: [],
    explain: "Förändringar i ryggraden som kommer med åldern, ungefär som artros i ryggen. Syns ofta på röntgen och ger inte alltid besvär.",
  },
  {
    term: "MR",
    aliases: ["MRT"],
    explain: "Magnetkamera. Ger detaljerade bilder med hjälp av magnetfält, utan röntgenstrålning.",
  },
  {
    term: "progress",
    aliases: ["progression"],
    explain: "Att något har blivit mer uttalat sedan förra gången. Betyder inte framsteg eller förbättring.",
  },
  {
    term: "fraktur",
    aliases: ["frakturer"],
    explain: "Benbrott.",
  },
  {
    term: "Status",
    aliases: [],
    explain: "Det vårdpersonalen fann vid undersökningen, till exempel vad de såg, kände, lyssnade på och mätte.",
  },
  {
    term: "status post",
    aliases: [],
    explain: "Efter, alltså att något har gjorts tidigare, oftast en operation.",
  },
  {
    term: "Bedömning",
    aliases: [],
    explain: "Vårdpersonalens slutsats vid just det här tillfället, utifrån det de visste då. Den kan vara säker eller preliminär.",
  },
  {
    term: "Planering",
    aliases: [],
    explain: "Vad som ska hända härnäst.",
  },
  {
    term: "ömmar",
    aliases: ["ömhet"],
    explain: "Gör ont när man trycker där.",
  },
  {
    term: "utan anmärkning",
    aliases: ["u.a."],
    explain: "Inget avvikande hittades vid undersökningen.",
  },
  {
    term: "L1",
    aliases: ["L2", "L3", "L4", "L5"],
    explain: "Kotorna i ländryggen räknas uppifrån, L1 till L5. L1 är den översta.",
  },
  {
    term: "hö",
    aliases: [],
    explain: "Höger.",
  },
  {
    term: "vä",
    aliases: [],
    explain: "Vänster.",
  },
  {
    term: "misstänkt",
    aliases: ["misstänkta", "misstänks", "misstanke"],
    explain: "Att vården överväger något som inte är fastställt. Står ingen, inga eller ej före, betyder det att vården inte tror det.",
  },
  {
    term: "ingen misstanke om",
    aliases: [
      "ingen misstanke",
      "inga misstänkta",
      "ej misstänkt",
      "ej misstänkta",
      "inte misstänkt",
      "inte sannolik",
      "inte sannolikt",
      "ej sannolik",
      "ej sannolikt",
    ],
    explain: "Vården tror inte att det är så.",
  },
  {
    term: "kan ej uteslutas",
    aliases: ["kan inte uteslutas"],
    explain: "Det går inte att säga säkert att det inte är så, därför undersöker man vidare. Det betyder inte att det är troligt.",
  },
  {
    term: "troligen",
    aliases: ["troligt", "trolig", "sannolikt", "sannolik"],
    explain: "Vården tror att det är så, men det är inte helt säkert.",
  },
  {
    term: "möjlig",
    aliases: ["möjligt", "möjliga"],
    explain: "Det kan vara så, men det är inte fastställt.",
  },
  // Drafted from the most common hard words in made-up notes
  // (tools/glossary/candidates.json) and checked by a second model. Unreviewed.
  {
    term: "kreatinin",
    aliases: ["kreatininet"],
    explain: "Ett ämne som bildas i musklerna och rensas bort av njurarna. Halten i blodet beror både på hur mycket muskler man har och på hur njurarna arbetar.",
  },
  {
    term: "viktnedgång",
    aliases: ["viktnedgången"],
    explain: "Att kroppsvikten har minskat.",
  },
  {
    term: "andfåddhet",
    aliases: ["andfådd", "andfådda"],
    explain: "Att man blir andfådd, alltså känner att man inte får luft nog, till exempel när man anstränger sig.",
  },
  {
    term: "röntgen",
    aliases: ["röntgenbild", "röntgenbilden", "röntgenbilder", "röntgenundersökning", "röntgenundersökningen", "röntgad", "röntgas", "röntgats"],
    explain: "En undersökning där strålning används för att ta bilder av insidan av kroppen, till exempel av skelettet eller lungorna.",
  },
  {
    term: "intravenöst",
    aliases: ["intravenös", "intravenösa"],
    explain: "I en ven: läkemedel eller vätska ges direkt i blodet, oftast genom en tunn plastslang i armen.",
  },
  {
    term: "Prednisolon",
    aliases: [],
    explain: "Ett kortisonläkemedel som dämpar inflammation och kroppens immunförsvar.",
  },
  {
    term: "rökstopp",
    aliases: ["rökstoppet"],
    explain: "Att sluta röka.",
  },
  {
    term: "ultraljud",
    aliases: ["ultraljudet", "ultraljudsundersökning", "ultraljudsundersökningen"],
    explain: "En undersökning där ljudvågor som inte hörs ger bilder av insidan av kroppen. Ingen strålning används.",
  },
  {
    term: "andningsfrekvens",
    aliases: ["andningsfrekvensen"],
    explain: "Hur många andetag en person tar per minut.",
  },
  {
    term: "Diagnos",
    aliases: ["diagnosen", "diagnoser", "diagnoserna"],
    explain: "Namnet på den sjukdom eller det tillstånd som vården har kommit fram till att besvären beror på.",
  },
  {
    term: "andnöd",
    aliases: ["andnöden"],
    explain: "En stark känsla av att inte få tillräckligt med luft.",
  },
  {
    term: "palpabel",
    aliases: ["palpabelt", "palpabla"],
    explain: "Går att känna med fingrarna när vårdpersonalen känner på kroppen utifrån.",
  },
  {
    term: "recidiv",
    aliases: ["recidivet", "recidiven"],
    explain: "Att en sjukdom kommer tillbaka efter att den har blivit bättre eller behandlats.",
  },
  {
    term: "anhörig",
    aliases: ["anhöriga"],
    explain: "En närstående person, till exempel partner, barn, förälder eller syskon.",
  },
  {
    term: "domning",
    aliases: ["domningar", "domningen", "domningarna"],
    explain: "En känsla av att en kroppsdel har somnat, med sämre känsel eller stickningar.",
  },
  {
    term: "kalcium",
    aliases: [],
    explain: "Ett mineral i blodet som behövs för skelettet, musklerna och nerverna. Mäts med ett blodprov.",
  },
  {
    term: "slemhinna",
    aliases: ["slemhinnor", "slemhinnan", "slemhinnorna"],
    explain: "Den fuktiga hinna som klär insidan av till exempel munnen, näsan, magen och tarmen.",
  },
  {
    term: "ekokardiografi",
    aliases: ["ekokardiografin"],
    explain: "Ultraljud av hjärtat. Visar hur hjärtat och dess klaffar ser ut och hur väl hjärtat pumpar.",
  },
  {
    term: "saturation",
    aliases: ["saturationen"],
    explain: "Hur mycket syre blodet bär, oftast mätt med en klämma på fingret.",
  },
  {
    term: "urinsticka",
    aliases: ["urinstickan", "urinstickor"],
    explain: "Ett snabbtest där en sticka doppas i urinen. Den ändrar färg om urinen innehåller till exempel blod, socker eller tecken på bakterier.",
  },
  {
    term: "Visus",
    aliases: [],
    explain: "Synskärpa: hur skarpt ögat ser, mätt med en tavla med bokstäver eller tecken.",
  },
  {
    term: "avföring",
    aliases: ["avföringen"],
    explain: "Det som kommer ut ur tarmen när man går på toaletten, alltså bajs.",
  },
  {
    term: "kräkningar",
    aliases: ["kräkning", "kräkningen", "kräkningarna"],
    explain: "Att kräkas, alltså att det man har i magen kommer upp genom munnen.",
  },
  {
    term: "nitrit",
    aliases: [],
    explain: "Ett ämne som vissa bakterier bildar i urinen. Kan synas på en urinsticka och tyder då på bakterier i urinvägarna.",
  },
  {
    term: "njurfunktion",
    aliases: ["njurfunktionen"],
    explain: "Hur väl njurarna arbetar med att rena blodet. Mäts oftast med ett blodprov.",
  },
  {
    term: "hjärtklappning",
    aliases: ["hjärtklappningen"],
    explain: "En känsla av att hjärtat slår hårt, snabbt eller ojämnt.",
  },
  {
    term: "kalium",
    aliases: [],
    explain: "Ett salt i blodet som behövs för att musklerna och hjärtat ska fungera. Mäts med ett blodprov.",
  },
  {
    term: "komplikation",
    aliases: ["komplikationer", "komplikationen", "komplikationerna"],
    explain: "Ett problem som tillkommer under en sjukdom eller efter en behandling eller operation.",
  },
  {
    term: "pneumoni",
    aliases: ["pneumonin"],
    explain: "Lunginflammation: en infektion i lungan, oftast av bakterier eller virus.",
  },
  {
    term: "urinodling",
    aliases: ["urinodlingen", "urinodlingar"],
    explain: "Ett urinprov där bakterier som kan finnas får växa, så att man kan se om det finns några och vilka de är.",
  },
  {
    term: "utbredd",
    aliases: ["utbrett", "utbredda"],
    explain: "Spridd över ett större område.",
  },
  {
    term: "ödem",
    aliases: ["ödemet", "ödemen"],
    explain: "Svullnad av vätska som har samlats i vävnaden, till exempel i benen, i lungorna eller i hjärnan.",
  },
  {
    term: "bortfall",
    aliases: ["bortfallet"],
    explain: "Att en förmåga som styrs av nervsystemet saknas eller är nedsatt, till exempel kraft, känsel eller tal.",
  },
  {
    term: "D-vitamin",
    aliases: ["D-vitaminet"],
    explain: "Ett vitamin som behövs för skelettet. Kroppen bildar det i solljus och får det också från mat.",
  },
  {
    term: "DT buk",
    aliases: ["DT av buken"],
    explain: "Datortomografi av buken: en röntgenundersökning som tar bilder i tunna skikt av magen och organen där.",
  },
  {
    term: "elektrolyter",
    aliases: ["elektrolyterna"],
    explain: "Salter i blodet, som natrium och kalium, som behövs för nerverna, musklerna och kroppens vätskebalans.",
  },
  {
    term: "infiltrat",
    aliases: ["infiltratet"],
    explain: "Ett område där vätska eller celler har samlats i vävnaden, till exempel i lungan eller i huden.",
  },
  {
    term: "lungröntgen",
    aliases: ["lungröntgenen"],
    explain: "Röntgenbild av lungorna och bröstkorgen.",
  },
  {
    term: "peritonit",
    aliases: ["peritoniten"],
    explain: "Bukhinneinflammation: inflammation i den hinna som klär insidan av buken.",
  },
  {
    term: "peritonittecken",
    aliases: [],
    explain: "Tecken på bukhinneinflammation som vårdpersonalen letar efter när de känner på magen, till exempel att det gör ont när de släpper trycket.",
  },
  {
    term: "utvärdering",
    aliases: ["utvärderingen"],
    explain: "En bedömning av hur något har gått, till exempel en behandling.",
  },
  {
    term: "albumin",
    aliases: ["albuminet"],
    explain: "Ett protein i blodet som bildas i levern. Kan mätas i blodet eller i urinen.",
  },
  {
    term: "betablockerare",
    aliases: [],
    explain: "Läkemedel som får hjärtat att slå lugnare och sänker blodtrycket.",
  },
  {
    term: "bilirubin",
    aliases: ["bilirubinet"],
    explain: "Ett gult ämne som bildas när röda blodkroppar bryts ner och som levern tar hand om. Mäts med ett blodprov.",
  },
  {
    term: "blodgas",
    aliases: ["blodgasen", "blodgaser"],
    explain: "Ett blodprov som visar hur mycket syre och koldioxid blodet bär och hur surt blodet är.",
  },
  {
    term: "blododling",
    aliases: ["blododlingar", "blododlingen", "blododlingarna"],
    explain: "Blodprov där bakterier som kan finnas får växa, för att se om det finns bakterier i blodet och i så fall vilka.",
  },
  {
    term: "fysioterapi",
    aliases: ["fysioterapin", "sjukgymnastik", "sjukgymnastiken"],
    explain: "Behandling med träning, rörelse och övningar för att kroppen ska fungera bättre. Kallas också sjukgymnastik.",
  },
  {
    term: "fysioterapeut",
    aliases: ["fysioterapeuten", "sjukgymnast", "sjukgymnasten"],
    explain: "En yrkesperson som hjälper dig med träning och rörelse för att kroppen ska fungera bättre. Kallades förr sjukgymnast.",
  },
  {
    term: "förmaksflimmer",
    aliases: ["förmaksflimret"],
    explain: "En ojämn hjärtrytm där hjärtats förmak darrar i stället för att slå i takt.",
  },
  {
    term: "gastroskopi",
    aliases: ["gastroskopin"],
    explain: "En undersökning där en tunn böjlig slang med kamera förs ner genom munnen för att se matstrupen, magsäcken och tolvfingertarmen.",
  },
  {
    term: "kapillär återfyllnad",
    aliases: [],
    explain: "Hur snabbt färgen kommer tillbaka i huden efter att man tryckt på den. Visar hur väl blodet når ut i huden.",
  },
  {
    term: "koksalt",
    aliases: ["koksaltlösning"],
    explain: "Vanligt salt löst i vatten. Ges till exempel som dropp eller används för att skölja.",
  },
  {
    term: "nackstelhet",
    aliases: [],
    explain: "Att nacken är stel och svår att böja framåt.",
  },
  {
    term: "nedtrappning",
    aliases: ["nedtrappningen"],
    explain: "Att minska något steg för steg i stället för att sluta tvärt, till exempel ett läkemedel.",
  },
  {
    term: "postoperativ",
    aliases: ["postoperativt", "postoperativa"],
    explain: "Efter operationen.",
  },
  {
    term: "provtagning",
    aliases: ["provtagningen"],
    explain: "När prover tas, till exempel blodprov eller urinprov.",
  },
  {
    term: "trombocyter",
    aliases: ["trombocyterna"],
    explain: "Blodplättar: mycket små delar i blodet som hjälper till att stoppa blödningar.",
  },
  {
    term: "abscess",
    aliases: ["abscessen", "abscesser"],
    explain: "En böld: en samling var under huden eller inne i kroppen.",
  },
  {
    term: "acetylsalicylsyra",
    aliases: [],
    explain: "Ett läkemedel mot smärta och feber. I låg dos används det för att blodet inte ska levra sig lika lätt.",
  },
  {
    term: "allmäntillstånd",
    aliases: ["allmäntillståndet"],
    explain: "Hur personen verkar må i stort, så som vårdpersonalen ser det.",
  },
  {
    term: "appendicit",
    aliases: ["appendiciten"],
    explain: "Blindtarmsinflammation: inflammation i blindtarmens bihang.",
  },
  {
    term: "biopsi",
    aliases: ["biopsin", "biopsier"],
    explain: "Ett litet vävnadsprov som tas ut för att undersökas i mikroskop.",
  },
  {
    term: "Doxycyklin",
    aliases: [],
    explain: "Ett antibiotikum som används mot flera slags bakterieinfektioner.",
  },
  {
    term: "epigastriet",
    aliases: ["epigastrium"],
    explain: "Övre delen av magen, mitt under bröstbenet.",
  },
  {
    term: "ferritin",
    aliases: ["ferritinet"],
    explain: "Ett protein som lagrar järn. Mängden i blodet speglar kroppens järnförråd, men den stiger också vid inflammation.",
  },
  {
    term: "fossa",
    aliases: [],
    explain: "Latin för grop eller fördjupning. Ordet följs ofta av var gropen sitter, till exempel i magen eller i armvecket.",
  },
  {
    term: "frossa",
    aliases: ["frossan", "frossbrytningar"],
    explain: "Att frysa och skaka i hela kroppen, ofta när febern stiger.",
  },
  {
    term: "Furosemid",
    aliases: [],
    explain: "Ett vätskedrivande läkemedel. Det får kroppen att göra sig av med vatten och salt genom urinen.",
  },
  {
    term: "högläge",
    aliases: [],
    explain: "Att ha en kroppsdel, oftast benet eller armen, upphöjd för att svullnaden ska minska.",
  },
  {
    term: "kornea",
    aliases: [],
    explain: "Hornhinnan: den genomskinliga främre delen av ögat.",
  },
  {
    term: "kvadrant",
    aliases: ["kvadranten"],
    explain: "En fjärdedel, till exempel ett av fyra områden när magen eller ögat delas upp i fyra delar.",
  },
  {
    term: "lymfknutor",
    aliases: ["lymfknuta", "lymfknutan", "lymfknutorna", "lymfkörtel", "lymfkörtlar", "lymfkörtlarna"],
    explain: "Små körtlar som hör till immunförsvaret. De kan svullna vid infektion och kännas till exempel på halsen.",
  },
  {
    term: "läkning",
    aliases: ["läkningen"],
    explain: "När en skada eller ett sår blir bra igen.",
  },
  {
    term: "miktion",
    aliases: ["miktioner", "miktionen"],
    explain: "Att kissa.",
  },
  {
    term: "Naproxen",
    aliases: [],
    explain: "Ett inflammationsdämpande läkemedel mot smärta, inflammation och feber.",
  },
  {
    term: "natrium",
    aliases: [],
    explain: "Ett salt i blodet som behövs för kroppens vätskebalans och för nerverna. Mäts med ett blodprov.",
  },
  {
    term: "pupiller",
    aliases: ["pupill", "pupillen", "pupillerna"],
    explain: "Det svarta runda hålet mitt i ögat. Det blir större i mörker och mindre i ljus.",
  },
  {
    term: "purulent",
    aliases: ["purulenta"],
    explain: "Med var, till exempel ett sår eller slem som innehåller var.",
  },
  {
    term: "rassel",
    aliases: [],
    explain: "Ett knastrande eller bubblande ljud som hörs i lungorna med stetoskop.",
  },
  {
    term: "svalg",
    aliases: ["svalget"],
    explain: "Hålrummet bakom munnen och näsan, där mat och luft passerar ner mot matstrupen och luftstrupen.",
  },
  {
    term: "tonsill",
    aliases: ["tonsiller", "tonsillen", "tonsillerna"],
    explain: "Halsmandel: en av de två körtlarna på var sin sida längst bak i munnen.",
  },
  {
    term: "tremor",
    aliases: ["tremorn"],
    explain: "Darrning: skakningar man inte styr själv, oftast i händerna.",
  },
  {
    term: "urinvägsinfektion",
    aliases: ["urinvägsinfektionen", "urinvägsinfektioner"],
    explain: "En infektion i urinvägarna, oftast i urinblåsan, orsakad av bakterier. Kan ge sveda när man kissar.",
  },
  {
    term: "Alvedon",
    aliases: [],
    explain: "Ett läkemedel mot smärta och feber som innehåller paracetamol.",
  },
  {
    term: "Amoxicillin",
    aliases: [],
    explain: "Ett antibiotikum av penicillintyp som används mot bakterieinfektioner.",
  },
  {
    term: "Cefotaxim",
    aliases: [],
    explain: "Ett antibiotikum som ges direkt i blodet, oftast på sjukhus, mot bakterieinfektioner.",
  },
  {
    term: "cytostatika",
    aliases: [],
    explain: "Cellgifter: läkemedel som hindrar celler från att dela sig. Används främst mot cancer.",
    translations: { ar: "أدوية مضادة للسرطان: أدوية تمنع الخلايا من الانقسام. تُستخدم بشكل رئيسي ضد السرطان.", es: "Citostáticos: medicamentos que impiden que las células se dividan. Se utilizan principalmente contra el cáncer." },
  },
  {
    term: "dilatation",
    aliases: ["dilatationen"],
    explain: "Vidgning: att något är eller görs vidare än förut, till exempel ett blodkärl, en gång i kroppen eller pupillen.",
  },
  {
    term: "dilaterad",
    aliases: ["dilaterat", "dilaterade"],
    explain: "Vidgad, alltså vidare än den brukar vara.",
  },
  {
    term: "dimsyn",
    aliases: [],
    explain: "Att se suddigt, som genom dimma.",
  },
  {
    term: "dislokation",
    aliases: ["dislokationen"],
    explain: "Att något har flyttat sig ur sitt läge, till exempel benbitarna vid ett benbrott eller en led som har hoppat ur.",
  },
  {
    term: "Eliquis",
    aliases: [],
    explain: "Ett blodförtunnande läkemedel: blodet levrar sig inte lika lätt, så det bildas färre proppar.",
  },
  {
    term: "Fenoximetylpenicillin",
    aliases: [],
    explain: "Penicillin som tablett eller mixtur, ett antibiotikum mot till exempel halsfluss och vissa hudinfektioner.",
  },
  {
    term: "fotpuls",
    aliases: ["fotpulsar", "fotpulsarna"],
    explain: "Pulsen som känns på foten. Visar att blodet når ut i benet.",
  },
  {
    term: "fritt T4",
    aliases: [],
    explain: "Den del av sköldkörtelhormonet tyroxin som är fri i blodet och inte bunden till proteiner. Mäts för att se hur sköldkörteln arbetar.",
  },
  {
    term: "förtjockad",
    aliases: ["förtjockat", "förtjockade"],
    explain: "Tjockare än den brukar vara, till exempel väggen i ett organ.",
  },
  {
    term: "graviditetstest",
    aliases: ["graviditetstestet"],
    explain: "Ett test av urin eller blod som visar om en person är gravid.",
  },
  {
    term: "hemtjänst",
    aliases: ["hemtjänsten"],
    explain: "Hjälp i hemmet från kommunen, till exempel med mat, städning eller personlig omvårdnad.",
  },
  {
    term: "infektionsklinik",
    aliases: ["infektionskliniken"],
    explain: "En avdelning eller mottagning på sjukhuset för infektionssjukdomar.",
  },
  {
    term: "injektion",
    aliases: ["injektioner", "injektionen"],
    explain: "En spruta: läkemedel som ges med en nål genom huden.",
  },
  {
    term: "ipratropium",
    aliases: [],
    explain: "Ett läkemedel som vidgar luftrören när man andas in det. Som nässpray minskar det i stället snuva.",
  },
  {
    term: "leverprover",
    aliases: ["levervärden", "levervärdena", "leverproverna"],
    explain: "Blodprov som mäter ämnen från levern, för att se hur levern arbetar.",
  },
  {
    term: "lungfälten",
    aliases: ["lungfält"],
    explain: "Lungornas områden, så som de syns på en röntgenbild eller hörs med stetoskop.",
  },
  {
    term: "Metformin",
    aliases: [],
    explain: "Ett läkemedel som sänker blodsockret. Det används bland annat vid diabetes typ två.",
  },
  {
    term: "migrän",
    aliases: ["migränen", "migränanfall"],
    explain: "En sorts huvudvärk som kommer i anfall, ofta med illamående och känslighet för ljus.",
  },
  {
    term: "mikrogram",
    aliases: [],
    explain: "En miljondels gram. Används för läkemedel som ges i mycket små mängder.",
  },
  {
    term: "osteoporos",
    aliases: ["osteoporosen"],
    explain: "Benskörhet: skelettet har blivit svagare och skörare, så att benen lättare går av.",
  },
  {
    term: "partiell",
    aliases: ["partiellt", "partiella"],
    explain: "Delvis, inte helt.",
  },
  {
    term: "preventivmedel",
    aliases: ["preventivmedlet"],
    explain: "Skydd mot graviditet, till exempel p-piller, kondom eller spiral.",
  },
  {
    term: "reflexer",
    aliases: ["reflexerna"],
    explain: "Kroppens automatiska rörelser, till exempel när läkaren knackar lätt under knät och benet rycker till.",
  },
  {
    term: "remission",
    aliases: ["remissionen"],
    explain: "Att en sjukdom har gått tillbaka, helt eller delvis. Det betyder inte att den är botad.",
  },
  {
    term: "ronki",
    aliases: [],
    explain: "Pipande eller snarkande ljud från luftrören som hörs med stetoskop.",
  },
  {
    term: "Salbutamol",
    aliases: [],
    explain: "Ett läkemedel som snabbt vidgar luftrören, till exempel vid astma. Det tas oftast genom att man andas in det.",
  },
  {
    term: "slöhet",
    aliases: [],
    explain: "Att vara trött och dåsig och ha svårt att hålla sig vaken eller svara.",
  },
  {
    term: "smittspårning",
    aliases: ["smittspårningen"],
    explain: "Att ta reda på vem som kan ha smittat eller blivit smittad, så att de kan testas.",
  },
  {
    term: "troponin",
    aliases: ["troponinet"],
    explain: "Ett ämne från hjärtmuskeln. Mäts i blodet för att se om hjärtmuskeln har skadats.",
  },
  {
    term: "trängningar",
    aliases: [],
    explain: "Ett plötsligt och starkt behov av att kissa eller bajsa.",
  },
  {
    term: "ulkus",
    aliases: ["ulcus"],
    explain: "Ett sår i huden eller i en slemhinna som har svårt att läka, till exempel i magsäcken eller på benet.",
  },
  {
    term: "utstrålning",
    aliases: [],
    explain: "Att smärtan känns även på ett annat ställe än där den kommer ifrån, till exempel ut i armen.",
  },
  // Drafted from the most common hard words in made-up notes
  // (tools/glossary/candidates.json) and checked by a second model. Unreviewed.
  {
    term: "abduktion",
    aliases: [],
    explain: "En rörelse där en arm eller ett ben förs ut åt sidan, bort från kroppen.",
  },
  {
    term: "adrenalin",
    aliases: [],
    explain: "Ett stresshormon som kroppen bildar. Ges också som läkemedel, till exempel vid svår allergisk reaktion.",
  },
  {
    term: "afebril",
    aliases: [],
    explain: "Utan feber.",
  },
  {
    term: "antikroppar",
    aliases: ["antikropp", "antikropparna"],
    explain: "Ämnen som immunförsvaret bildar mot till exempel bakterier och virus, och ibland mot kroppens egna celler.",
  },
  {
    term: "Atorvastatin",
    aliases: [],
    explain: "Ett läkemedel som sänker blodfetterna, särskilt kolesterolet.",
  },
  {
    term: "bastest",
    aliases: [],
    explain: "Ett blodprov inför en blodtransfusion. Det kontrollerar blodgruppen och letar efter antikroppar mot andras blod.",
  },
  {
    term: "bisfosfonat",
    aliases: ["bisfosfonater"],
    explain: "Läkemedel som gör skelettet starkare, till exempel vid benskörhet.",
  },
  {
    term: "blodgruppering",
    aliases: [],
    explain: "Ett blodprov som visar vilken blodgrupp en person har, till exempel inför en blodtransfusion.",
  },
  {
    term: "cellulit",
    aliases: [],
    explain: "En bakterieinfektion i huden och vävnaden under, med rodnad, värme och svullnad.",
  },
  {
    term: "cirkulationspåverkan",
    aliases: [],
    explain: "Att blodcirkulationen är påverkad, till exempel att blodtrycket är lågt eller att blodet inte når ut ordentligt i kroppen.",
  },
  {
    term: "dagtrötthet",
    aliases: [],
    explain: "Att vara trött och sömnig på dagen.",
  },
  {
    term: "diskbråck",
    aliases: ["diskbråcket"],
    explain: "När den mjuka disken mellan två ryggkotor buktar ut och kan trycka på en nerv.",
  },
  {
    term: "dorsalflexion",
    aliases: [],
    explain: "Att böja foten uppåt mot underbenet, eller handen bakåt mot underarmens ovansida.",
  },
  {
    term: "dysuri",
    aliases: [],
    explain: "Sveda eller smärta när man kissar.",
  },
  {
    term: "exacerbation",
    aliases: ["exacerbationen", "exacerbationer"],
    explain: "En försämring av en långvarig sjukdom, till exempel astma.",
  },
  {
    term: "excision",
    aliases: ["excisionen"],
    explain: "Att skära bort något, till exempel en hudförändring.",
  },
  {
    term: "extension",
    aliases: ["extensionen"],
    explain: "Sträckning: att räta ut en led, till exempel knät eller handleden.",
  },
  {
    term: "febernedsättande",
    aliases: [],
    explain: "Läkemedel som sänker feber, till exempel paracetamol.",
  },
  {
    term: "fertiliteten",
    aliases: ["fertilitet"],
    explain: "Förmågan att få barn.",
  },
  {
    term: "flankömhet",
    aliases: [],
    explain: "Ömhet i sidan av ryggen, ungefär där njurarna sitter.",
  },
  {
    term: "folsyra",
    aliases: [],
    explain: "Ett B-vitamin som kroppen behöver för att bilda nya celler och blod.",
  },
  {
    term: "frekvens",
    aliases: ["frekvensen"],
    explain: "Hur ofta något sker, till exempel hur många gånger hjärtat slår per minut.",
  },
  {
    term: "funktionsnedsättning",
    aliases: ["funktionsnedsättningen", "funktionsnedsättningar"],
    explain: "En nedsatt förmåga i kroppen, i psyket eller i tänkandet, som kan göra vardagen svårare.",
  },
  {
    term: "förkalkningar",
    aliases: ["förkalkning"],
    explain: "Kalk som har lagrats i vävnad eller i blodkärl. Syns ofta på röntgen.",
  },
  {
    term: "gastrointestinal",
    aliases: ["gastrointestinala"],
    explain: "Som gäller magen och tarmarna.",
    translations: { ar: "المتعلق بالمعدة والأمعاء.", es: "Relativo al estómago y los intestinos." },
  },
  {
    term: "gastrointestinal blödning",
    aliases: [],
    explain: "Blödning någonstans i matstrupen, magen eller tarmarna.",
  },
  {
    term: "glukos",
    aliases: [],
    explain: "Ett socker, också kallat druvsocker, som är kroppens viktigaste bränsle. Finns till exempel i blodet.",
  },
  {
    term: "hepatit B",
    aliases: [],
    explain: "En virusinfektion i levern som smittar via blod och sex.",
  },
  {
    term: "hjärtinfarkt",
    aliases: ["hjärtinfarkten"],
    explain: "När ett blodkärl till hjärtat täpps till, så att en del av hjärtmuskeln inte får blod och skadas.",
  },
  {
    term: "hypofys",
    aliases: ["hypofysen"],
    explain: "En liten körtel under hjärnan som styr många av kroppens hormoner.",
  },
  {
    term: "idiopatisk",
    aliases: ["idiopatiskt", "idiopatiska"],
    explain: "Utan känd orsak.",
  },
  {
    term: "inhalationssteroid",
    aliases: ["inhalationssteroider", "inhalationssteroiden"],
    explain: "Kortisonläkemedel som man andas in. Det dämpar inflammation i luftrören, till exempel vid astma.",
  },
  {
    term: "insulininfusion",
    aliases: [],
    explain: "Insulin som ges i blodet genom dropp, i jämn takt.",
  },
  {
    term: "ketoacidos",
    aliases: [],
    explain: "Att blodet blir surt av ämnen som kallas ketoner. Det sker oftast när kroppen har för lite insulin, vid diabetes.",
  },
  {
    term: "kolecystektomi",
    aliases: [],
    explain: "En operation där gallblåsan tas bort.",
  },
  {
    term: "kolecystit",
    aliases: [],
    explain: "Gallblåseinflammation: inflammation i gallblåsan, oftast på grund av gallsten.",
  },
  {
    term: "kompression",
    aliases: ["kompressionen"],
    explain: "Att något trycks ihop eller pressas, till exempel med ett stramt förband eller när en nerv kläms.",
  },
  {
    term: "kortison",
    aliases: [],
    explain: "Ett hormon som också ges som läkemedel för att dämpa inflammation och immunförsvaret.",
  },
  {
    term: "krepitationer",
    aliases: [],
    explain: "Knastrande ljud, till exempel i lungorna när läkaren lyssnar med stetoskop, eller i en led när den rör sig.",
  },
  {
    term: "känselnedsättning",
    aliases: [],
    explain: "Att känseln är sämre än vanligt i en del av kroppen.",
  },
  {
    term: "körförbud",
    aliases: [],
    explain: "Att man inte får köra bil eller annat fordon under en tid av medicinska skäl.",
  },
  {
    term: "ledbesvär",
    aliases: [],
    explain: "Besvär från lederna, till exempel värk, stelhet eller svullnad.",
  },
  {
    term: "leukocyter",
    aliases: ["leukocyterna"],
    explain: "Vita blodkroppar: celler i immunförsvaret. Kan mätas i blodet eller i urinen.",
  },
  {
    term: "lokalbedövning",
    aliases: [],
    explain: "Bedövning av ett litet område, så att det inte gör ont just där. Man är vaken under tiden.",
  },
  {
    term: "lungfunktion",
    aliases: ["lungfunktionen"],
    explain: "Hur väl lungorna arbetar, ofta mätt genom att man blåser i ett rör.",
  },
  {
    term: "mani",
    aliases: [],
    explain: "Ett tillstånd med mycket förhöjd stämning, rastlöshet och minskat sömnbehov.",
  },
  {
    term: "medialt",
    aliases: [],
    explain: "Närmare kroppens mittlinje.",
  },
  {
    term: "mediastinum",
    aliases: ["mediastinet"],
    explain: "Utrymmet mitt i bröstkorgen mellan lungorna, där hjärtat och stora blodkärl finns.",
  },
  {
    term: "medicinavdelning",
    aliases: ["medicinavdelningen"],
    explain: "En vårdavdelning på sjukhuset för sjukdomar som behandlas med läkemedel och inte med operation.",
  },
  {
    term: "Metoprolol",
    aliases: [],
    explain: "En betablockerare: ett läkemedel som får hjärtat att slå lugnare och sänker blodtrycket.",
  },
  {
    term: "nebulisator",
    aliases: [],
    explain: "En apparat som gör läkemedel till en fin dimma som man andas in genom en mask eller ett munstycke.",
  },
  {
    term: "nekros",
    aliases: ["nekrosen"],
    explain: "Vävnad som har dött.",
  },
  {
    term: "neurokirurgi",
    aliases: [],
    explain: "Kirurgi på hjärnan, ryggmärgen och nerverna.",
  },
  {
    term: "neurologstatus",
    aliases: ["neurologiskt status"],
    explain: "En undersökning av nervsystemet, till exempel kraft, känsel, reflexer, balans och hur ögonen rör sig.",
  },
  {
    term: "neutrofiler",
    aliases: [],
    explain: "En sorts vita blodkroppar som bekämpar bakterier.",
  },
  {
    term: "njurlogerna",
    aliases: ["njurloger"],
    explain: "Områdena i ryggen på båda sidor där njurarna sitter.",
  },
  {
    term: "näthinna",
    aliases: ["näthinnan"],
    explain: "Det ljuskänsliga lagret längst bak i ögat som tar emot det man ser.",
  },
  {
    term: "näthinneavlossning",
    aliases: [],
    explain: "När näthinnan lossnar från lagret under den, längst bak i ögat.",
  },
  {
    term: "Omeprazol",
    aliases: [],
    explain: "Ett läkemedel som minskar syran i magsäcken.",
  },
  {
    term: "ortoped",
    aliases: ["ortopeden"],
    explain: "En läkare som är specialist på skelett, leder och muskler.",
  },
  {
    term: "otoskopi",
    aliases: [],
    explain: "Att titta in i örongången och på trumhinnan med en lampa.",
  },
  {
    term: "Oxikodon",
    aliases: [],
    explain: "Ett starkt smärtstillande läkemedel av opioidtyp.",
  },
  {
    term: "palpation",
    aliases: [],
    explain: "Att vårdpersonalen känner på kroppen med händerna för att undersöka den.",
  },
  {
    term: "palpationsöm",
    aliases: [],
    explain: "Öm när man trycker på stället.",
  },
  {
    term: "pipande andning",
    aliases: [],
    explain: "Ett pipande ljud när man andas, oftast när man andas ut och luftrören är trånga.",
  },
  {
    term: "Pivmecillinam",
    aliases: [],
    explain: "Ett antibiotikum som främst används mot urinvägsinfektion.",
  },
  {
    term: "pneumothorax",
    aliases: [],
    explain: "Luft har kommit in mellan lungan och bröstkorgens vägg, så att lungan faller ihop helt eller delvis.",
  },
  {
    term: "preoperativ",
    aliases: ["preoperativt", "preoperativa"],
    explain: "Före operationen.",
  },
  {
    term: "protes",
    aliases: ["protesen", "proteser"],
    explain: "En konstgjord ersättning för en kroppsdel, till exempel en höftled, en hjärtklaff eller tänder.",
  },
  {
    term: "protonpumpshämmare",
    aliases: [],
    explain: "Läkemedel som minskar syran i magsäcken.",
  },
  {
    term: "psykos",
    aliases: ["psykosen"],
    explain: "Ett tillstånd där man har svårt att skilja på vad som är verkligt, till exempel hör röster som andra inte hör.",
  },
  {
    term: "pyelonefrit",
    aliases: [],
    explain: "Njurbäckeninflammation: en bakterieinfektion i njuren och njurbäckenet.",
  },
  {
    term: "reposition",
    aliases: [],
    explain: "Att föra tillbaka något till sitt rätta läge, till exempel benbitarna vid ett benbrott eller en led som har hoppat ur.",
  },
  {
    term: "ruptur",
    aliases: ["rupturen"],
    explain: "En bristning: att något har gått sönder, till exempel en sena, en muskel eller ett blodkärl.",
  },
  {
    term: "röntgenkontroll",
    aliases: [],
    explain: "En ny röntgen för att följa hur något har läkt eller förändrats.",
  },
  {
    term: "sekret",
    aliases: ["sekretet"],
    explain: "Vätska som bildas och kommer ut från kroppen, till exempel från ett sår, näsan eller luftrören.",
  },
  {
    term: "sekretion",
    aliases: [],
    explain: "När vätska bildas och kommer ut från kroppen, till exempel från ett sår eller örat.",
  },
  {
    term: "sepsis",
    aliases: [],
    explain: "Blodförgiftning: kroppen reagerar mycket kraftigt på en infektion, så att organen kan påverkas.",
  },
  {
    term: "sertralin",
    aliases: [],
    explain: "Ett läkemedel mot depression och ångest.",
  },
  {
    term: "sinusrytm",
    aliases: [],
    explain: "Hjärtrytm som styrs från hjärtats egen taktgivare, sinusknutan.",
  },
  {
    term: "skulderblad",
    aliases: ["skulderbladet"],
    explain: "Det platta benet på baksidan av axeln.",
  },
  {
    term: "skymfält",
    aliases: [],
    explain: "Ett område i synfältet där man ser sämre eller inte alls.",
  },
  {
    term: "släppömhet",
    aliases: [],
    explain: "Att det gör ont i magen just när vårdpersonalen släpper efter att ha tryckt.",
  },
  {
    term: "spaltlampa",
    aliases: [],
    explain: "Ett mikroskop med en smal ljusstråle som används för att undersöka ögat.",
  },
  {
    term: "spirometri",
    aliases: [],
    explain: "Ett test där man blåser i ett rör för att mäta hur mycket luft man kan andas ut och hur snabbt det går.",
  },
  {
    term: "spironolakton",
    aliases: [],
    explain: "Ett vätskedrivande läkemedel som används bland annat vid hjärtsvikt och högt blodtryck.",
  },
  {
    term: "statin",
    aliases: ["statiner"],
    explain: "Läkemedel som sänker blodfetterna, särskilt kolesterolet.",
  },
  {
    term: "symfysen",
    aliases: [],
    explain: "Leden framtill där bäckenets två halvor möts, strax ovanför könsorganen.",
  },
  {
    term: "synovit",
    aliases: [],
    explain: "Inflammation i ledhinnan, den hinna som klär insidan av en led.",
  },
  {
    term: "sömnapné",
    aliases: [],
    explain: "Andningsuppehåll under sömnen, ofta med snarkning.",
  },
  {
    term: "sömnbrist",
    aliases: [],
    explain: "Att man inte får tillräckligt med sömn.",
  },
  {
    term: "sömnhygien",
    aliases: [],
    explain: "Vanor kring sömnen, till exempel fasta tider och ett mörkt och svalt sovrum.",
  },
  {
    term: "tarmljud",
    aliases: [],
    explain: "Ljud från tarmarna som hörs med stetoskop när man lyssnar på magen.",
  },
  {
    term: "testikel",
    aliases: ["testiklar", "testikeln", "testiklarna"],
    explain: "En av de två körtlarna i pungen som bildar spermier och manligt könshormon.",
  },
  {
    term: "testosteron",
    aliases: [],
    explain: "Det manliga könshormonet. Finns hos alla, men mest hos män.",
  },
  {
    term: "trumhinna",
    aliases: ["trumhinnan"],
    explain: "Den tunna hinnan längst in i örongången som rör sig av ljud.",
  },
  {
    term: "uppresning",
    aliases: [],
    explain: "När man reser sig upp från liggande eller sittande.",
  },
  {
    term: "utgjutning",
    aliases: ["utgjutningen"],
    explain: "Vätska som har samlats där den inte brukar finnas, till exempel i en led eller runt lungan.",
  },
  {
    term: "uttorkning",
    aliases: [],
    explain: "Att kroppen har för lite vätska.",
  },
  {
    term: "Valaciklovir",
    aliases: [],
    explain: "Ett läkemedel mot vissa virus, till exempel det som ger munsår och det som ger bältros.",
  },
  {
    term: "vesikler",
    aliases: [],
    explain: "Små blåsor med vätska i huden.",
  },
  {
    term: "virusutlöst",
    aliases: [],
    explain: "Orsakad av ett virus.",
  },
  {
    term: "vänsterkammarfunktion",
    aliases: [],
    explain: "Hur väl hjärtats vänstra kammare pumpar ut blod i kroppen.",
  },
  {
    term: "vätskerestriktion",
    aliases: [],
    explain: "Att man begränsar hur mycket man dricker, till exempel vid hjärtsvikt.",
  },
  {
    term: "återfall",
    aliases: ["återfallet"],
    explain: "Att en sjukdom eller ett besvär kommer tillbaka.",
  },
  {
    term: "ögontryck",
    aliases: ["ögontrycket"],
    explain: "Trycket inne i ögat.",
  },
  {
    term: "aneurysm",
    aliases: ["aneurysmet", "aneurysmen"],
    explain: "En utbuktning på ett blodkärl, där kärlväggen har blivit svag.",
  },
  {
    term: "angiografi",
    aliases: ["angiografin"],
    explain: "En undersökning av blodkärlen med röntgen eller magnetkamera, oftast med kontrastmedel.",
  },
  {
    term: "antihistamin",
    aliases: ["antihistaminer"],
    explain: "Läkemedel mot allergi, till exempel mot klåda, nysningar och rinnande ögon.",
  },
  {
    term: "antikoagulantia",
    aliases: [],
    explain: "Blodförtunnande läkemedel: de gör att blodet inte levrar sig lika lätt.",
  },
  {
    term: "apixaban",
    aliases: [],
    explain: "Ett blodförtunnande läkemedel: blodet levrar sig inte lika lätt, så det bildas färre proppar.",
  },
  {
    term: "artroskopi",
    aliases: ["artroskopin"],
    explain: "En titthålsoperation i en led, där en tunn kamera förs in genom ett litet snitt.",
  },
  {
    term: "auskultation",
    aliases: [],
    explain: "Att lyssna på kroppen med stetoskop, till exempel på hjärtat och lungorna.",
  },
  {
    term: "benskörhet",
    aliases: [],
    explain: "Att skelettet har blivit svagare och skörare, så att benen lättare går av.",
  },
  {
    term: "bensår",
    aliases: ["bensåret"],
    explain: "Ett sår på underbenet som läker långsamt.",
  },
  {
    term: "bentäthet",
    aliases: ["bentätheten"],
    explain: "Hur kompakt och stark benvävnaden är. Mäts med en särskild röntgen.",
  },
  {
    term: "blodpropp",
    aliases: ["blodproppen", "blodproppar"],
    explain: "En klump av levrat blod som täpper till ett blodkärl.",
  },
  {
    term: "blåsljud",
    aliases: [],
    explain: "Ett susande ljud från hjärtat som hörs med stetoskop, när blodet inte flyter jämnt.",
  },
  {
    term: "bradykardi",
    aliases: [],
    explain: "Att hjärtat slår långsamt.",
  },
  {
    term: "ejektionsfraktion",
    aliases: [],
    explain: "Hur stor del av blodet i hjärtats vänstra kammare som pumpas ut vid varje slag.",
  },
  {
    term: "erysipelas",
    aliases: [],
    explain: "Rosfeber: en bakterieinfektion i huden med rodnad, svullnad och ofta feber.",
  },
  {
    term: "expirium",
    aliases: [],
    explain: "Utandningen, alltså när man andas ut.",
  },
  {
    term: "extremiteter",
    aliases: ["extremiteterna"],
    explain: "Armarna och benen.",
  },
  {
    term: "facialispares",
    aliases: [],
    explain: "Förlamning i ansiktets muskler, ofta på ena sidan.",
  },
  {
    term: "feberfri",
    aliases: [],
    explain: "Utan feber.",
  },
  {
    term: "fistel",
    aliases: ["fisteln", "fistlar"],
    explain: "En förbindelse mellan till exempel två organ, eller mellan ett organ och huden. Kan bildas av sjukdom eller göras med en operation.",
  },
  {
    term: "Helicobacter pylori",
    aliases: [],
    explain: "En bakterie som kan leva i magsäcken och ge magkatarr eller magsår.",
  },
  {
    term: "hematuri",
    aliases: [],
    explain: "Blod i urinen.",
  },
  {
    term: "hemipares",
    aliases: [],
    explain: "Förlamning eller svaghet i ena sidan av kroppen.",
  },
  {
    term: "hemorrojder",
    aliases: [],
    explain: "Svullna blodkärl vid ändtarmsöppningen som kan klia, blöda eller göra ont.",
  },
  {
    term: "Herpes zoster",
    aliases: [],
    explain: "Bältros: ett utslag med blåsor och smärta, orsakat av samma virus som vattkoppor.",
  },
  {
    term: "hydronefros",
    aliases: [],
    explain: "Att njurbäckenet är vidgat, ofta för att urinen har svårt att rinna vidare.",
  },
  {
    term: "hyperkalemi",
    aliases: [],
    explain: "För mycket kalium i blodet.",
  },
  {
    term: "höftfraktur",
    aliases: ["höftfrakturen"],
    explain: "Ett brott på lårbenet nära höftleden.",
  },
  {
    term: "incision",
    aliases: [],
    explain: "Ett snitt med kniv, till exempel för att tömma en böld.",
  },
  {
    term: "inkontinens",
    aliases: [],
    explain: "Att man inte kan hålla tätt, så att urin eller avföring läcker.",
    translations: { ar: "عدم القدرة على التحكم في التبول أو التبرز، مما يؤدي إلى تسرب البول أو البراز.", es: "No poder contener la orina o las heces, de modo que se escapan." },
  },
  {
    term: "ischemi",
    aliases: [],
    explain: "Att en del av kroppen får för lite blod och därmed för lite syre.",
  },
  {
    term: "kateter",
    aliases: ["katetern", "katetrar"],
    explain: "En tunn slang som förs in i kroppen, till exempel i urinblåsan eller i ett blodkärl.",
  },
  {
    term: "koloskopi",
    aliases: ["koloskopin"],
    explain: "En undersökning där en tunn böjlig slang med kamera förs in genom ändtarmen för att se tjocktarmen.",
  },
  // Drafted from the most common hard words in made-up notes
  // (tools/glossary/candidates.json) and checked by a second model. Unreviewed.
  {
    term: "acidos",
    aliases: ["acidosen"],
    explain: "Att blodet har blivit för surt.",
  },
  {
    term: "adrenalininjektion",
    aliases: [],
    explain: "En spruta med adrenalin, till exempel vid svår allergisk reaktion.",
  },
  {
    term: "akne",
    aliases: [],
    explain: "Finnar och pormaskar i huden, oftast i ansiktet, på bröstet och på ryggen.",
  },
  {
    term: "akutvårdsavdelning",
    aliases: [],
    explain: "En avdelning på sjukhuset där man ligger en kort tid, ofta direkt efter akuten, för undersökningar och behandling.",
  },
  {
    term: "albumin-kreatinin-kvot",
    aliases: [],
    explain: "Ett urinprov som jämför mängden albumin med mängden kreatinin, för att se om njurarna släpper ut protein i urinen.",
  },
  {
    term: "alkoholberoende",
    aliases: [],
    explain: "Ett beroende av alkohol: det är svårt att låta bli att dricka trots att det ställer till problem.",
  },
  {
    term: "aminoglykosid",
    aliases: ["aminoglykosider"],
    explain: "En grupp antibiotika som oftast ges i blodet på sjukhus mot bakterieinfektioner.",
  },
  {
    term: "andningsljud",
    aliases: [],
    explain: "Ljudet av luften i lungorna när man lyssnar med stetoskop.",
  },
  {
    term: "andningsuppehåll",
    aliases: [],
    explain: "Att andningen stannar en stund, till exempel under sömnen.",
  },
  {
    term: "ankel-arm-index",
    aliases: [],
    explain: "En mätning som jämför blodtrycket vid ankeln med blodtrycket i armen, för att se hur blodet når ut i benen.",
  },
  {
    term: "anti-TPO",
    aliases: [],
    explain: "Antikroppar mot ett enzym i sköldkörteln. De mäts i blodet och kan tyda på att immunförsvaret har reagerat mot körteln.",
  },
  {
    term: "antiemetika",
    aliases: [],
    explain: "Läkemedel mot illamående och kräkningar.",
  },
  {
    term: "antiepileptisk",
    aliases: ["antiepileptiska", "antiepileptika"],
    explain: "Som används mot epilepsi, till exempel läkemedel som förebygger anfall.",
  },
  {
    term: "antikoagulation",
    aliases: [],
    explain: "Behandling med blodförtunnande läkemedel, så att blodet inte levrar sig lika lätt.",
  },
  {
    term: "avhållsamhet",
    aliases: [],
    explain: "Att avstå från något, till exempel sex eller alkohol, under en tid.",
  },
  {
    term: "axelluxation",
    aliases: [],
    explain: "När överarmsbenet har hoppat ur axelleden.",
  },
  {
    term: "basala rassel",
    aliases: [],
    explain: "Knastrande eller bubblande ljud längst ner i lungorna, som hörs med stetoskop.",
  },
  {
    term: "beroendemottagning",
    aliases: [],
    explain: "En mottagning som hjälper personer med beroende, till exempel av alkohol eller läkemedel.",
  },
  {
    term: "bronkdilaterare",
    aliases: [],
    explain: "Läkemedel som vidgar luftrören, oftast sådana som man andas in.",
  },
  {
    term: "bukkramper",
    aliases: [],
    explain: "Krampartad smärta i magen.",
  },
  {
    term: "bäckenbottenträning",
    aliases: [],
    explain: "Övningar som stärker musklerna i bäckenbotten, till exempel för att lättare kunna hålla tätt.",
  },
  {
    term: "calprotectin",
    aliases: [],
    explain: "Ett ämne som mäts i avföringen för att se om det finns inflammation i tarmen.",
  },
  {
    term: "Ciprofloxacin",
    aliases: [],
    explain: "Ett antibiotikum som används mot flera slags bakterieinfektioner, till exempel i urinvägarna.",
  },
  {
    term: "cirkulatorisk",
    aliases: ["cirkulatoriskt", "cirkulatoriska"],
    explain: "Som gäller blodets cirkulation i kroppen.",
  },
  {
    term: "depressiv episod",
    aliases: [],
    explain: "En period med depression: nedstämdhet och minskad glädje och ork under flera veckor.",
  },
  {
    term: "dermatom",
    aliases: [],
    explain: "Ett hudområde där känseln kommer från en och samma nervrot i ryggen.",
  },
  {
    term: "dermatoskopi",
    aliases: [],
    explain: "Att undersöka huden, till exempel ett födelsemärke, med ett förstoringsglas med ljus.",
  },
  {
    term: "diabetesmottagning",
    aliases: [],
    explain: "En mottagning för personer med diabetes.",
  },
  {
    term: "dietistkontakt",
    aliases: [],
    explain: "Kontakt med en dietist, en yrkesperson som ger råd om mat.",
  },
  {
    term: "dislocerad",
    aliases: ["dislocerat", "dislocerade"],
    explain: "Har flyttat sig ur sitt läge, till exempel benbitar vid ett benbrott.",
  },
  {
    term: "dosreduktion",
    aliases: [],
    explain: "Att dosen av ett läkemedel minskas.",
  },
  {
    term: "DT skalle",
    aliases: [],
    explain: "Datortomografi av huvudet: en röntgenundersökning som tar bilder i tunna skikt av skallen och hjärnan.",
  },
  {
    term: "egenkontroll",
    aliases: [],
    explain: "Kontroller som man gör själv, till exempel av blodsocker eller blodtryck hemma.",
  },
  {
    term: "endokrinmottagning",
    aliases: [],
    explain: "En mottagning för sjukdomar i kroppens hormonkörtlar, till exempel sköldkörteln.",
  },
  {
    term: "erosion",
    aliases: [],
    explain: "Att ytan på något har nötts eller frätts bort, till exempel på skelettet vid en led, i huden, i en slemhinna eller på tänderna.",
  },
  {
    term: "fettstråk",
    aliases: [],
    explain: "Strimmor i fettet runt ett organ som syns på skiktröntgen.",
  },
  {
    term: "fibrinbeläggning",
    aliases: [],
    explain: "Ett gulvitt lager på botten av ett sår, som bildas av ett ämne från blodet.",
  },
  {
    term: "fjällande",
    aliases: [],
    explain: "Att huden flagnar i små flagor.",
  },
  {
    term: "flankvärk",
    aliases: [],
    explain: "Värk i sidan av ryggen, ungefär där njurarna sitter.",
  },
  {
    term: "fokala bortfall",
    aliases: [],
    explain: "Att en avgränsad förmåga som styrs av nervsystemet saknas, till exempel kraften i ena armen.",
  },
  {
    term: "fosfat",
    aliases: [],
    explain: "Ett mineral i blodet som behövs för skelettet och kroppens energi. Mäts med ett blodprov.",
  },
  {
    term: "fotsår",
    aliases: [],
    explain: "Ett sår på foten.",
  },
  {
    term: "fotterapeut",
    aliases: [],
    explain: "En yrkesperson som tar hand om fötterna, till exempel förhårdnader, naglar och fotsår.",
  },
  {
    term: "framfall",
    aliases: [],
    explain: "När ett organ i bäckenet, till exempel livmodern eller urinblåsan, har sjunkit ner mot slidan.",
  },
  {
    term: "följsamhet",
    aliases: [],
    explain: "Hur väl man kan följa en behandling, till exempel ta läkemedlen som det är tänkt.",
  },
  {
    term: "gallvägar",
    aliases: ["gallvägarna"],
    explain: "De gångar som leder gallan från levern och gallblåsan till tarmen.",
  },
  {
    term: "Graves sjukdom",
    aliases: [],
    explain: "En sjukdom där immunförsvaret får sköldkörteln att bilda för mycket hormon.",
  },
  {
    term: "grimma",
    aliases: [],
    explain: "En tunn slang under näsan som ger syrgas.",
  },
  {
    term: "handledsstöd",
    aliases: [],
    explain: "Ett stöd som håller handleden stilla.",
  },
  {
    term: "hjärtsviktsmottagning",
    aliases: [],
    explain: "En mottagning för personer med hjärtsvikt.",
  },
  {
    term: "hormonspiral",
    aliases: [],
    explain: "En spiral i livmodern som ger ett hormon och skyddar mot graviditet.",
  },
  {
    term: "huvudvärksdagbok",
    aliases: [],
    explain: "En dagbok där man skriver upp när man har huvudvärk och vad som hände runt omkring.",
  },
  {
    term: "hydrokolloidförband",
    aliases: [],
    explain: "Ett förband som håller såret fuktigt och skyddar det medan det läker.",
  },
  {
    term: "hydrokortison",
    aliases: [],
    explain: "Kortisol, ett hormon som binjurarna bildar, givet som läkemedel. Finns till exempel som kräm och som tabletter.",
  },
  {
    term: "hyperparatyreoidism",
    aliases: [],
    explain: "Att bisköldkörtlarna bildar för mycket hormon. Hormonet styr halten av kalcium i blodet.",
    translations: { ar: "أن الغدد جار الدرقية تنتج كمية كبيرة من الهرمون. يتحكم الهرمون في مستوى الكالسيوم في الدم.", es: "Que las glándulas paratiroides producen demasiada hormona. La hormona controla el nivel de calcio en la sangre." },
  },
  {
    term: "hyperpigmentering",
    aliases: [],
    explain: "Mörkare fläckar i huden där det har bildats mer färgämne.",
    translations: { ar: "بقع داكنة في الجلد حيث تتشكل المزيد من الصبغة.", es: "Manchas más oscuras en la piel donde se ha formado más pigmento." },
  },
  {
    term: "hypofysadenom",
    aliases: [],
    explain: "En knuta av celler i hypofysen, den lilla körteln under hjärnan som styr många hormoner.",
  },
  {
    term: "hypokondrium",
    aliases: [],
    explain: "Området i övre delen av magen under revbenen, till höger eller till vänster.",
  },
  {
    term: "infarkt",
    aliases: ["infarkten"],
    explain: "Att en del av ett organ har dött för att den inte fått blod, till exempel i hjärtat eller hjärnan.",
  },
  {
    term: "inkarceration",
    aliases: [],
    explain: "Att ett bråck har fastnat och inte går att trycka tillbaka.",
  },
  {
    term: "intrakraniell blödning",
    aliases: [],
    explain: "En blödning inne i skallen.",
  },
  {
    term: "intramuskulärt",
    aliases: [],
    explain: "I en muskel, till exempel en spruta som ges i muskeln.",
  },
  {
    term: "ischemisk stroke",
    aliases: [],
    explain: "En stroke som beror på att en blodpropp täpper till ett blodkärl i hjärnan.",
  },
  {
    term: "kardiologmottagning",
    aliases: [],
    explain: "En mottagning för hjärtsjukdomar.",
  },
  {
    term: "ketoner",
    aliases: [],
    explain: "Ämnen som bildas när kroppen bränner fett i stället för socker. Kan mätas i blodet eller i urinen.",
  },
  {
    term: "Kolkicin",
    aliases: [],
    explain: "Ett läkemedel mot giktanfall och vissa inflammationer.",
  },
  {
    term: "koncentrationssvårigheter",
    aliases: [],
    explain: "Svårt att koncentrera sig och hålla tankarna på en sak.",
  },
  {
    term: "konkrement",
    aliases: [],
    explain: "En sten i kroppen, till exempel en gallsten eller en njursten.",
  },
  {
    term: "kontaktsporter",
    aliases: [],
    explain: "Idrott där man stöter i varandra, till exempel fotboll, ishockey eller kampsport.",
  },
  {
    term: "kortisol",
    aliases: [],
    explain: "Ett stresshormon som binjurarna bildar. Kan mätas i blod, saliv eller urin.",
  },
  {
    term: "kryckor",
    aliases: [],
    explain: "Gångstöd med handtag och stöd för underarmen, som man går med för att avlasta ett ben.",
  },
  {
    term: "kurator",
    aliases: [],
    explain: "En yrkesperson inom vården som ger samtalsstöd och hjälp med sociala frågor.",
  },
  {
    term: "Lasègue",
    aliases: [],
    explain: "Ett test där man lyfter det raka benet medan personen ligger på rygg, för att se om en nerv från ländryggen är irriterad.",
  },
  {
    term: "ledpunktion",
    aliases: [],
    explain: "Att man sticker in en nål i en led för att ta ut vätska eller ge läkemedel.",
  },
  {
    term: "leverpåverkan",
    aliases: [],
    explain: "Att levern är påverkad, till exempel så att det syns på leverproverna.",
  },
  {
    term: "lilla bäckenet",
    aliases: [],
    explain: "Den nedre delen av bäckenet, där urinblåsan, ändtarmen och de inre könsorganen ligger.",
  },
  {
    term: "ljus- och ljudkänslighet",
    aliases: [],
    explain: "Att ljus och ljud känns obehagliga, till exempel vid migrän.",
  },
  {
    term: "lockkänsla",
    aliases: [],
    explain: "En känsla av lock för örat, som när man åker flygplan.",
  },
  {
    term: "logoped",
    aliases: [],
    explain: "En yrkesperson som hjälper till med tal, språk, röst och sväljning.",
  },
  {
    term: "långtidsverkande",
    aliases: [],
    explain: "Att ett läkemedel eller ett preventivmedel verkar under lång tid.",
  },
  {
    term: "malleolen",
    aliases: [],
    explain: "Fotknölen: den runda benknölen på insidan eller utsidan av fotleden.",
  },
  {
    term: "medvetandegrad",
    aliases: [],
    explain: "Hur vaken och klar en person är.",
  },
  {
    term: "melanom",
    aliases: [],
    explain: "En sorts hudcancer som uppstår i hudens färgceller.",
  },
  {
    term: "meningit",
    aliases: [],
    explain: "Hjärnhinneinflammation: inflammation i hinnorna runt hjärnan och ryggmärgen.",
  },
  {
    term: "mensvärk",
    aliases: [],
    explain: "Värk i nedre delen av magen i samband med mens.",
  },
  {
    term: "Metotrexat",
    aliases: [],
    explain: "Ett läkemedel som dämpar immunförsvaret, till exempel vid ledgångsreumatism. I högre doser används det mot cancer.",
  },
  {
    term: "Metronidazol",
    aliases: [],
    explain: "Ett antibiotikum mot vissa bakterier och parasiter.",
  },
  {
    term: "mikromol",
    aliases: [],
    explain: "En måttenhet för mängden av ett ämne, ofta i blodprov.",
  },
  {
    term: "mittlinjen",
    aliases: [],
    explain: "En tänkt linje rakt ner mitt på kroppen.",
  },
  {
    term: "mjälten",
    aliases: [],
    explain: "Ett organ till vänster högt upp i magen som hör till immunförsvaret och rensar blodet.",
  },
  {
    term: "monofilament",
    aliases: [],
    explain: "En tunn nylontråd som trycks mot foten för att testa känseln, till exempel vid diabetes.",
  },
  {
    term: "Murphys tecken",
    aliases: [],
    explain: "Att det gör ont så att man slutar andas in när läkaren trycker under högra revbensbågen. Undersöks vid besvär från gallblåsan.",
  },
  {
    term: "nedstämdhet",
    aliases: [],
    explain: "Att känna sig ledsen och ha mindre lust och ork.",
  },
  {
    term: "nervrot",
    aliases: [],
    explain: "Den del av en nerv som går ut från ryggmärgen mellan två ryggkotor.",
  },
  {
    term: "neurofysiologi",
    aliases: [],
    explain: "Undersökningar som mäter elektriska signaler från hjärnan, nerverna eller musklerna.",
  },
  {
    term: "neuropsykiatrisk",
    aliases: [],
    explain: "Som gäller hur hjärnan sköter uppmärksamhet, inlärning och samspel med andra, till exempel vid ADHD och autism.",
  },
  {
    term: "nitrofurantoin",
    aliases: [],
    explain: "Ett antibiotikum mot urinvägsinfektion.",
  },
  {
    term: "noduli",
    aliases: ["nodulus"],
    explain: "Små knölar, till exempel i sköldkörteln eller i lungan.",
  },
  {
    term: "obstruktivitet",
    aliases: [],
    explain: "Att luftrören är trånga, så att det är svårt att andas ut.",
  },
  {
    term: "odlingssvar",
    aliases: [],
    explain: "Svaret på en odling: om bakterier har vuxit och i så fall vilka.",
  },
  {
    term: "peroralt",
    aliases: [],
    explain: "Genom munnen, till exempel en tablett som man sväljer.",
  },
  {
    term: "ortopedjour",
    aliases: [],
    explain: "Den ortoped som har jour för akuta fall, till exempel på kvällen.",
  },
  {
    term: "ortopedmottagning",
    aliases: [],
    explain: "En mottagning för skelett, leder och muskler.",
  },
  {
    term: "ortostatism",
    aliases: [],
    explain: "Att blodtrycket sjunker när man reser sig, vilket kan ge yrsel.",
  },
  {
    term: "p-stav",
    aliases: [],
    explain: "En liten stav under huden på armen som ger ett hormon och skyddar mot graviditet.",
  },
  {
    term: "pankreas",
    aliases: [],
    explain: "Bukspottkörteln: ett organ bakom magsäcken som bildar insulin och ämnen för matsmältningen.",
  },
  {
    term: "partnerbehandling",
    aliases: [],
    explain: "Att också partnern behandlas, så att infektionen inte går fram och tillbaka mellan dem.",
  },
  {
    term: "perforation",
    aliases: [],
    explain: "Ett hål som har uppstått i till exempel tarmen, magsäcken eller trumhinnan.",
  },
  {
    term: "petekier",
    aliases: [],
    explain: "Små punktformiga blödningar i huden eller i en slemhinna, som inte bleknar när man trycker på dem.",
  },
  {
    term: "portio",
    aliases: [],
    explain: "Livmodertappen: den nedre delen av livmodern som syns längst in i slidan.",
  },
  {
    term: "postherpetisk neuralgi",
    aliases: [],
    explain: "Nervsmärta som finns kvar efter bältros.",
  },
  {
    term: "progredierande",
    aliases: [],
    explain: "Som blir mer uttalad efter hand.",
  },
  {
    term: "propranolol",
    aliases: [],
    explain: "En betablockerare som får hjärtat att slå lugnare. Används till exempel mot högt blodtryck och för att förebygga migrän.",
  },
  {
    term: "prostatahyperplasi",
    aliases: [],
    explain: "Förstorad prostata, som kan göra det svårare att kissa.",
  },
  {
    term: "radiusfraktur",
    aliases: [],
    explain: "Ett brott på strålbenet, det ena av underarmens två ben, ofta nära handleden.",
  },
  {
    term: "reponerbart",
    aliases: [],
    explain: "Går att trycka tillbaka på plats, till exempel ett bråck.",
  },
  {
    term: "Romberg",
    aliases: [],
    explain: "Ett balanstest där man står med fötterna ihop och blundar.",
  },
  {
    term: "rörelseomfång",
    aliases: [],
    explain: "Hur mycket en led kan röra sig.",
  },
  {
    term: "saltrestriktion",
    aliases: [],
    explain: "Att man äter mindre salt, till exempel vid högt blodtryck eller hjärtsvikt.",
  },
  {
    term: "samhällsförvärvad pneumoni",
    aliases: [],
    explain: "Lunginflammation som man har fått utanför sjukhuset.",
  },
  {
    term: "samtycke",
    aliases: [],
    explain: "Att man säger ja till något, till exempel en undersökning eller en behandling.",
  },
  {
    term: "sedering",
    aliases: [],
    explain: "Att man får lugnande läkemedel så att man blir dåsig och avslappnad, till exempel inför en undersökning.",
  },
  {
    term: "sensibilitet",
    aliases: [],
    explain: "Känsel: förmågan att känna beröring, smärta, värme och kyla.",
  },
  {
    term: "skalltrauma",
    aliases: [],
    explain: "En skada mot huvudet, till exempel efter ett slag eller ett fall.",
  },
  {
    term: "skelettdensitometri",
    aliases: [],
    explain: "En särskild röntgen som mäter hur kompakt och stark skelettet är.",
  },
  {
    term: "skelettmetastaser",
    aliases: [],
    explain: "Spridning av cancer till skelettet.",
  },
  {
    term: "skov",
    aliases: [],
    explain: "En period då en sjukdom blossar upp, till exempel vid MS eller tarminflammation.",
  },
  {
    term: "sputum",
    aliases: [],
    explain: "Slem som man hostar upp.",
  },
  {
    term: "ST-höjningar",
    aliases: [],
    explain: "En förändring på EKG där en del av kurvan ligger högre än annars. Det kan bero på syrebrist i hjärtmuskeln eller på inflammation i hjärtsäcken.",
  },
  {
    term: "ST-sänkning",
    aliases: [],
    explain: "En förändring på EKG som kan bero på syrebrist i hjärtmuskeln.",
  },
  {
    term: "sternum",
    aliases: [],
    explain: "Bröstbenet: det platta benet mitt fram på bröstkorgen.",
  },
  {
    term: "streptokocker",
    aliases: [],
    explain: "En grupp bakterier som kan ge till exempel halsfluss och hudinfektioner.",
  },
  {
    term: "stridor",
    aliases: [],
    explain: "Ett pipande eller väsande ljud när man andas in, när de övre luftvägarna är trånga.",
  },
  {
    term: "strokeenhet",
    aliases: [],
    explain: "En avdelning på sjukhuset för vård av personer med stroke.",
  },
  {
    term: "stödstrumpa",
    aliases: ["stödstrumpor"],
    explain: "En tät strumpa som trycker på benet och minskar svullnad.",
  },
  {
    term: "sumatriptan",
    aliases: [],
    explain: "Ett läkemedel mot migränanfall.",
  },
  {
    term: "suprapubisk",
    aliases: [],
    explain: "Ovanför blygdbenet, längst ner på magen.",
  },
  {
    term: "synfältsbortfall",
    aliases: [],
    explain: "Att en del av synfältet saknas, så att man inte ser allt man brukar se.",
  },
  {
    term: "synförlust",
    aliases: [],
    explain: "Att synen har försvunnit, helt eller delvis.",
  },
  {
    term: "synskärpa",
    aliases: [],
    explain: "Hur skarpt ögat ser.",
  },
  {
    term: "sängläge",
    aliases: [],
    explain: "Att ligga i sängen, till exempel för att vila en skada.",
  },
  {
    term: "sårinfektion",
    aliases: [],
    explain: "En infektion i ett sår, med till exempel rodnad, värme, svullnad eller var.",
  },
  {
    term: "Tamsulosin",
    aliases: [],
    explain: "Ett läkemedel som gör det lättare att kissa vid förstorad prostata.",
  },
  {
    term: "thorakalt",
    aliases: [],
    explain: "I bröstkorgen eller i bröstryggen.",
  },
  {
    term: "Tikagrelor",
    aliases: [],
    explain: "Ett läkemedel som gör att blodplättarna inte klumpar ihop sig lika lätt, till exempel efter en hjärtinfarkt.",
  },
  {
    term: "toxicitet",
    aliases: [],
    explain: "Hur giftigt något är, till exempel den skada ett läkemedel kan göra i kroppen.",
  },
  {
    term: "transfusion",
    aliases: [],
    explain: "Att få blod eller delar av blod från en annan person genom dropp.",
  },
  {
    term: "transvaginalt ultraljud",
    aliases: [],
    explain: "Ultraljud där ett smalt ultraljudshuvud förs in i slidan för att se livmodern och äggstockarna.",
  },
  {
    term: "trombolys",
    aliases: [],
    explain: "Behandling som löser upp en blodpropp med läkemedel.",
  },
  {
    term: "trombosprofylax",
    aliases: [],
    explain: "Behandling som förebygger blodproppar, till exempel sprutor efter en operation.",
  },
  {
    term: "tyreoidea",
    aliases: [],
    explain: "Sköldkörteln: en körtel på halsen som bildar hormoner som styr ämnesomsättningen.",
  },
  {
    term: "tyreotoxikos",
    aliases: [],
    explain: "Att det finns för mycket sköldkörtelhormon i kroppen.",
  },
  {
    term: "underlob",
    aliases: [],
    explain: "Den nedre delen av en lunga.",
  },
  {
    term: "upphostning",
    aliases: [],
    explain: "Slem eller annat som man hostar upp.",
  },
  {
    term: "urinretention",
    aliases: [],
    explain: "Att man inte kan tömma urinblåsan.",
  },
  {
    term: "urtikaria",
    aliases: [],
    explain: "Nässelutslag: kliande, upphöjda utslag i huden.",
  },
  {
    term: "utåtrotation",
    aliases: [],
    explain: "En rörelse där en arm eller ett ben vrids utåt.",
  },
  {
    term: "uvula",
    aliases: [],
    explain: "Tungspenen: den lilla tappen som hänger längst bak i munnen.",
  },
  {
    term: "vattenkastning",
    aliases: [],
    explain: "Att kissa.",
  },
  {
    term: "Ventoline",
    aliases: [],
    explain: "Ett läkemedel som man andas in och som snabbt vidgar luftrören, till exempel vid astma.",
  },
  {
    term: "vibrationssinne",
    aliases: [],
    explain: "Förmågan att känna vibrationer, som testas med en stämgaffel.",
  },
  {
    term: "värmevallningar",
    aliases: [],
    explain: "Plötslig värmekänsla och svettning, till exempel i klimakteriet.",
  },
  {
    term: "vätskebalans",
    aliases: [],
    explain: "Balansen mellan hur mycket vätska kroppen får i sig och hur mycket den gör sig av med.",
  },
  {
    term: "ögonbottenfotografering",
    aliases: [],
    explain: "En fotografering av ögats bakre del med näthinnan, till exempel vid diabetes.",
  },
  {
    term: "ögonbottenundersökning",
    aliases: [],
    explain: "En undersökning av ögats bakre del, där näthinnan och synnerven finns.",
  },
  // Drafted from the most common hard words in made-up notes
  // (tools/glossary/candidates.json) and checked by a second model. Unreviewed.
  {
    term: "NSAID",
    aliases: ["NSAID-preparat"],
    explain: "Inflammationshämmande värkmediciner, till exempel ibuprofen och naproxen.",
  },
  {
    term: "HRCT",
    aliases: [],
    explain: "En sorts skiktröntgen med mycket tunna snitt, som visar lungvävnaden i detalj.",
  },
  {
    term: "KBT",
    aliases: [],
    explain: "Kognitiv beteendeterapi. En samtalsbehandling där man arbetar med tankar och beteenden som håller kvar besvären.",
  },
  {
    term: "ACE-hämmare",
    aliases: [],
    explain: "En sorts blodtrycksmedicin som får blodkärlen att vidga sig. Den används också vid hjärtsvikt.",
  },
  {
    term: "ACTH",
    aliases: [],
    explain: "Ett hormon från hypofysen som styr hur mycket kortisol binjurarna bildar.",
  },
  {
    term: "ADHD",
    aliases: [],
    explain: "En neuropsykiatrisk funktionsnedsättning som påverkar uppmärksamhet, aktivitetsnivå och impulsivitet.",
    translations: { ar: "اضطراب عصبي نفسي يؤثر على الانتباه ومستوى النشاط والاندفاعية.", es: "Un trastorno neuropsiquiátrico que afecta la atención, el nivel de actividad y la impulsividad." },
  },
  {
    term: "GCS",
    aliases: [],
    explain: "Glasgow Coma Scale. En skala som beskriver hur vaken och kontaktbar någon är.",
  },
  {
    term: "HLA-B27",
    aliases: [],
    explain: "Ett ärftligt anlag som mäts med blodprov. Det finns oftare hos personer med vissa sjukdomar där rygg och leder blir inflammerade.",
  },
  {
    term: "PPI",
    aliases: [],
    explain: "Protonpumpshämmare. Läkemedel som minskar bildningen av magsyra, till exempel omeprazol.",
  },
  {
    term: "SSRI",
    aliases: [],
    explain: "En grupp läkemedel mot depression och ångest, till exempel sertralin och escitalopram.",
  },
  {
    term: "TRAb",
    aliases: [],
    explain: "Antikroppar som kan få sköldkörteln att bilda för mycket hormon. De mäts med blodprov.",
  },
  {
    term: "AFP",
    aliases: [],
    explain: "Alfafetoprotein. Ett protein som mäts i blodet, till exempel vid utredning av vissa sorters cancer i levern eller testiklarna.",
  },
  {
    term: "AHI",
    aliases: ["apné-hypopnéindex"],
    explain: "Ett mått på hur ofta andningen stannar upp eller blir ytligare under sömnen, räknat per timme.",
  },
  {
    term: "BVC",
    aliases: [],
    explain: "Barnavårdscentralen. Där små barn och deras föräldrar får hälsokontroller, vaccinationer och stöd.",
  },
  {
    term: "CEA",
    aliases: [],
    explain: "Ett protein som mäts i blodet, till exempel för att följa vissa sorters cancer i tarmen.",
  },
  {
    term: "HPV",
    aliases: [],
    explain: "Humant papillomvirus. Ett vanligt virus som smittar vid sex och kan ge vårtor eller cellförändringar, till exempel på livmoderhalsen.",
  },
  {
    term: "MMSE",
    aliases: [],
    explain: "Ett kort test av minne och andra tankeförmågor, till exempel vid utredning av demens.",
  },
  {
    term: "NIHSS",
    aliases: [],
    explain: "En skala som beskriver hur mycket en stroke påverkar till exempel tal, syn, styrka och känsel.",
  },
  {
    term: "NSTEMI",
    aliases: [],
    explain: "En sorts hjärtinfarkt som inte ger den typiska förändringen med höjd ST-sträcka på EKG.",
  },
  {
    term: "QTc",
    aliases: [],
    explain: "QT-tiden på EKG, omräknad efter pulsen. Den visar hur lång tid hjärtats elektriska återhämtning tar.",
  },
  {
    term: "QT-tid",
    aliases: ["QT-tiden"],
    explain: "En sträcka på EKG som visar hur lång tid hjärtats kammare tar på sig att aktiveras och återhämta sig.",
  },
  {
    term: "TAVI",
    aliases: [],
    explain: "Ett ingrepp där en ny aortaklaff förs in genom ett blodkärl, oftast i ljumsken, utan öppen hjärtkirurgi.",
  },
  {
    term: "FRAX",
    aliases: [],
    explain: "Ett verktyg som räknar ut hur sannolikt ett benbrott är de kommande åren, utifrån bland annat ålder och bentäthet.",
  },
  {
    term: "CO2",
    aliases: [],
    explain: "Koldioxid. En gas som bildas i kroppen och andas ut. Den mäts ibland i blodet.",
  },
  {
    term: "ECOG",
    aliases: [],
    explain: "En skala som beskriver hur mycket en sjukdom påverkar förmågan att klara vardagen, till exempel vid cancer.",
  },
  {
    term: "MADRS-S",
    aliases: [],
    explain: "Ett frågeformulär där man själv skattar sina symtom på depression.",
  },
  {
    term: "CHA2DS2-VASc",
    aliases: [],
    explain: "Ett poängsystem vid förmaksflimmer som visar hur sannolik en stroke är, utifrån till exempel ålder och andra sjukdomar.",
  },
  {
    term: "IGF-1",
    aliases: [],
    explain: "Ett hormon som mäts i blodet och speglar hur mycket tillväxthormon kroppen bildar.",
  },
  {
    term: "SHBG",
    aliases: [],
    explain: "Ett protein i blodet som binder könshormoner, till exempel testosteron.",
  },
  {
    term: "CDT",
    aliases: [],
    explain: "Ett blodprov som kan visa om man har druckit mycket alkohol de senaste veckorna.",
  },
  {
    term: "EDSS",
    aliases: [],
    explain: "En skala som beskriver hur mycket MS påverkar till exempel gången och andra funktioner.",
  },
  {
    term: "CRB-65",
    aliases: [],
    explain: "Ett enkelt poängsystem för hur svår en lunginflammation är, utifrån bland annat ålder, andning och blodtryck.",
  },
  {
    term: "PK-INR",
    aliases: [],
    explain: "Ett blodprov som visar hur lång tid det tar för blodet att levra sig, till exempel vid behandling med warfarin.",
  },
  {
    term: "BI-RADS",
    aliases: [],
    explain: "Ett system som beskriver fynd vid mammografi och andra undersökningar av brösten.",
  },
  {
    term: "FOLFOX",
    aliases: [],
    explain: "En kombination av cellgifter som ges till exempel vid cancer i tarmen.",
  },
  {
    term: "FESS",
    aliases: [],
    explain: "En operation i bihålorna som görs genom näsan med ett tunt kikarinstrument.",
  },
  {
    term: "CD4",
    aliases: [],
    explain: "En sorts vita blodkroppar i immunförsvaret. Antalet mäts till exempel vid hiv.",
  },
  {
    term: "SCORE2",
    aliases: [],
    explain: "Ett verktyg som räknar ut hur sannolik hjärt-kärlsjukdom är de kommande åren, utifrån bland annat ålder, blodtryck och blodfetter.",
  },
  {
    term: "ABVD-schema",
    aliases: ["ABVD"],
    explain: "En kombination av cellgifter som ges till exempel vid Hodgkins lymfom.",
  },
  {
    term: "EC-schema",
    aliases: [],
    explain: "En kombination av två cellgifter som ges till exempel vid bröstcancer.",
  },
  {
    term: "HFpEF",
    aliases: [],
    explain: "En sorts hjärtsvikt där hjärtats pumpkraft är bevarad, men hjärtat är stelt och fylls sämre.",
  },
  {
    term: "HER2-negativ",
    aliases: [],
    explain: "Att cancercellerna inte har extra mycket av proteinet HER2 på ytan, till exempel vid bröstcancer.",
  },
  {
    term: "EGFR-mutation",
    aliases: [],
    explain: "En förändring i en gen i cancercellerna, till exempel vid lungcancer. Vissa läkemedel verkar just mot den.",
  },
  {
    term: "LHRH-analog",
    aliases: [],
    explain: "Läkemedel som stänger av kroppens bildning av könshormoner, till exempel vid prostatacancer.",
  },
  {
    term: "RS-virus",
    aliases: [],
    explain: "Ett vanligt virus som ger förkylning, och hos små barn ibland infektion längre ner i luftvägarna.",
  },
  {
    term: "MRSA-odling",
    aliases: [],
    explain: "Ett prov som letar efter MRSA, gula stafylokocker som inte påverkas av många vanliga antibiotika.",
  },
  {
    term: "PCI-larm",
    aliases: [],
    explain: "Ett akut larm inför PCI, där ett tilltäppt kranskärl i hjärtat öppnas med en ballong genom ett blodkärl.",
  },
  {
    term: "QRS-bredd",
    aliases: [],
    explain: "Hur lång tid den del av EKG-kurvan tar som visar att hjärtats kammare aktiveras.",
  },
  {
    term: "MCP-leder",
    aliases: ["MCP-led", "MCP-leden", "MCP-lederna"],
    explain: "Knogarnas leder, där fingrarna sitter fast i handen.",
  },
  {
    term: "MTP-led",
    aliases: ["MTP-leden", "MTP-leder", "MTP-lederna"],
    explain: "Leden mellan en tå och mellanfoten.",
  },
  {
    term: "Child-Pugh",
    aliases: [],
    explain: "Ett poängsystem som beskriver hur mycket en leversjukdom påverkar leverns funktion.",
  },
  {
    term: "Dix-Hallpike",
    aliases: [],
    explain: "Ett test där man snabbt läggs ner med huvudet vridet, för att se om yrseln kommer från kristaller i innerörat.",
  },
  {
    term: "Brandt-Daroff",
    aliases: [],
    explain: "Övningar som man gör själv mot yrsel som kommer från kristaller i innerörat.",
  },
  {
    term: "DT-angiografi",
    aliases: [],
    explain: "Skiktröntgen av blodkärlen med kontrastmedel.",
  },
  {
    term: "ERAS-programmet",
    aliases: ["ERAS"],
    explain: "Ett arbetssätt kring operationer som ska ge snabbare återhämtning, till exempel med tidig mat och tidig rörelse.",
  },
  {
    term: "ERP-behandling",
    aliases: [],
    explain: "En del av KBT där man möter det man är rädd för utan att göra sina tvångshandlingar.",
  },
  {
    term: "PECARN-kriterierna",
    aliases: [],
    explain: "Regler som hjälper vården att bedöma om ett barn med en skallskada ska undersökas med skiktröntgen.",
  },
  {
    term: "Ringer-Acetat",
    aliases: [],
    explain: "En saltlösning som ges i dropp för att ersätta vätska.",
  },
  {
    term: "T-score",
    aliases: [],
    explain: "Ett mått från en bentäthetsmätning, som jämför ens bentäthet med en ung vuxens.",
  },
  {
    term: "Epworth-sömnighetsskala",
    aliases: [],
    explain: "Ett frågeformulär om hur lätt man somnar i olika vardagliga situationer.",
  },
  {
    term: "Centorkriterier",
    aliases: ["Centorkriterierna"],
    explain: "Några tecken som vården använder för att bedöma om halsont kan bero på streptokocker.",
  },
  {
    term: "Alvarado",
    aliases: [],
    explain: "Ett poängsystem som hjälper vården att bedöma om magont kan bero på blindtarmsinflammation.",
  },
  {
    term: "Breslow",
    aliases: [],
    explain: "Hur tjockt ett melanom är, mätt i mikroskop.",
  },
  {
    term: "odling",
    aliases: [],
    explain: "Ett prov där man låter bakterier eller svamp växa i ett labb, för att se vilka som finns.",
  },
  {
    term: "beläggningar",
    aliases: [],
    explain: "En hinna eller ett lager på en yta, till exempel på halsmandlarna, tungan eller tänderna.",
  },
  {
    term: "cisterner",
    aliases: [],
    explain: "Utrymmen med hjärnvätska runt hjärnan, som syns på skiktröntgen.",
  },
  {
    term: "frakturrisk",
    aliases: [],
    explain: "Hur sannolikt det är att få ett benbrott.",
  },
  {
    term: "icke-småcellig",
    aliases: [],
    explain: "Om lungcancer: ett samlingsnamn för de vanligaste sorterna, till skillnad från småcellig lungcancer.",
  },
  {
    term: "kavitet",
    aliases: ["kaviteten", "kaviteter"],
    explain: "Ett hålrum, till exempel i en lunga eller i en tand.",
  },
  {
    term: "njurskada",
    aliases: ["njurskadan", "njurskador"],
    explain: "En skada på njurarna som gör att de renar blodet sämre.",
  },
  {
    term: "Prehn-tecknet",
    aliases: [],
    explain: "Ett tecken vid undersökning av ont i pungen, där man ser om smärtan minskar när pungen lyfts upp.",
  },
  {
    term: "spondylartrit",
    aliases: [],
    explain: "En grupp ledsjukdomar med inflammation, som ofta sitter i ryggen och bäckenlederna.",
  },
  {
    term: "transsfenoidal",
    aliases: [],
    explain: "Genom näsan och kilbenet, en väg som används vid operationer på hypofysen.",
  },
  {
    term: "5-alfareduktashämmare",
    aliases: [],
    explain: "Läkemedel som minskar bildningen av ett starkare manligt könshormon. De används till exempel vid förstorad prostata eller håravfall.",
  },
  {
    term: "abirateron",
    aliases: [],
    explain: "Ett läkemedel mot prostatacancer som minskar kroppens bildning av manligt könshormon.",
  },
  {
    term: "abstinens",
    aliases: ["abstinensen", "abstinensbesvär"],
    explain: "Besvär som kommer när man slutar med eller minskar ett beroendeframkallande ämne, till exempel alkohol.",
  },
  {
    term: "acetonlukt",
    aliases: [],
    explain: "En söt, fruktig lukt i andedräkten som kan komma av ketoner i blodet.",
  },
  {
    term: "acetazolamid",
    aliases: [],
    explain: "Ett läkemedel som till exempel sänker trycket i ögat. Det används också mot höjdsjuka och vid vissa sorters epilepsi.",
  },
  {
    term: "Achillesreflexen",
    aliases: ["akillesreflexen"],
    explain: "Reflexen när man knackar på hälsenan och foten rör sig nedåt.",
  },
  {
    term: "adapalenkräm",
    aliases: [],
    explain: "En kräm mot akne som gör att porerna inte täpps igen lika lätt.",
  },
  {
    term: "adenokarcinom",
    aliases: [],
    explain: "En sorts cancer som utgår från körtelceller, till exempel i tarmen, lungan eller bröstet.",
  },
  {
    term: "adrenalinpenna",
    aliases: [],
    explain: "En penna med adrenalin som man sticker in i låret vid en svår allergisk reaktion.",
  },
  {
    term: "agorafobi",
    aliases: [],
    explain: "Rädsla för platser och situationer där det känns svårt att ta sig därifrån eller få hjälp, till exempel folkmassor.",
  },
  {
    term: "agraffer",
    aliases: [],
    explain: "Små metallklamrar som håller ihop ett sår eller ett operationssnitt.",
  },
  {
    term: "agranulocytos",
    aliases: [],
    explain: "Att det nästan helt saknas de vita blodkroppar som försvarar kroppen mot bakterier.",
  },
  {
    term: "akillesseneruptur",
    aliases: [],
    explain: "Att hälsenan har gått av.",
  },
  {
    term: "akromegali",
    aliases: [],
    explain: "En sjukdom där kroppen bildar för mycket tillväxthormon, så att till exempel händer, fötter och ansikte växer.",
  },
  {
    term: "akromioklavikularleden",
    aliases: [],
    explain: "Leden mellan nyckelbenet och skulderbladet, uppe på axeln.",
  },
  {
    term: "albuminuri",
    aliases: [],
    explain: "Att det finns protein, så kallat albumin, i urinen.",
  },
  {
    term: "aldosteron-renin-kvot",
    aliases: [],
    explain: "Ett blodprov som jämför hormonet aldosteron med enzymet renin. Båda styr blodtrycket och saltet i kroppen.",
  },
  {
    term: "alendronat",
    aliases: ["alendronsyra"],
    explain: "Ett läkemedel som stärker skelettet, till exempel vid benskörhet.",
  },
  {
    term: "allergiskt kontakteksem",
    aliases: ["allergisk kontakteksem"],
    explain: "Eksem som kommer när huden har kontakt med något man är allergisk mot, till exempel nickel.",
  },
  {
    term: "allopurinol",
    aliases: [],
    explain: "Ett läkemedel som sänker halten av urinsyra i blodet, till exempel för att förebygga gikt.",
  },
  {
    term: "alteplas",
    aliases: [],
    explain: "Ett läkemedel som löser upp blodproppar, till exempel vid stroke.",
  },
  {
    term: "amitriptylin",
    aliases: [],
    explain: "Ett läkemedel som används mot vissa sorters långvarig smärta och mot depression.",
  },
  {
    term: "Amslerkort",
    aliases: [],
    explain: "Ett rutnät man tittar på för att se om raka linjer ser vågiga ut eller om delar saknas, till exempel vid sjukdom i gula fläcken.",
  },
  {
    term: "amylas",
    aliases: [],
    explain: "Ett enzym från bukspottkörteln och spottkörtlarna som mäts i blodet.",
  },
  {
    term: "anafylaxi",
    aliases: [],
    explain: "En kraftig allergisk reaktion som påverkar hela kroppen, till exempel andningen och blodtrycket.",
  },
  {
    term: "analfissur",
    aliases: [],
    explain: "En liten spricka i huden vid ändtarmsöppningen.",
  },
  {
    term: "analkanalen",
    aliases: [],
    explain: "Den sista biten av tarmen, närmast ändtarmsöppningen.",
  },
  {
    term: "angioödem",
    aliases: [],
    explain: "En snabb svullnad djupt i huden eller slemhinnan, till exempel i läppar, tunga eller ögonlock.",
  },
  {
    term: "ankyloserande spondylit",
    aliases: [],
    explain: "En sjukdom med inflammation i ryggen och bäckenlederna, som kan göra ryggen stel.",
  },
  {
    term: "ansträngningsinkontinens",
    aliases: [],
    explain: "Att urin läcker ut när man anstränger sig, till exempel när man hostar, nyser eller lyfter.",
  },
  {
    term: "antalgi",
    aliases: ["antalgisk"],
    explain: "Att man går eller håller kroppen på ett annat sätt än vanligt för att slippa smärta.",
  },
  {
    term: "anti-Scl-70",
    aliases: [],
    explain: "Antikroppar som mäts i blodet, till exempel vid utredning av sklerodermi.",
  },
  {
    term: "anti-SSA",
    aliases: [],
    explain: "Antikroppar som mäts i blodet, till exempel vid utredning av Sjögrens syndrom eller lupus.",
  },
  {
    term: "antikolinergika",
    aliases: [],
    explain: "Läkemedel som bromsar vissa nervsignaler, till exempel mot överaktiv blåsa.",
  },
  {
    term: "antikonception",
    aliases: [],
    explain: "Preventivmedel, alltså skydd mot graviditet.",
  },
  {
    term: "aortaklaffen",
    aliases: [],
    explain: "Hjärtklaffen mellan vänster kammare och stora kroppspulsådern.",
  },
  {
    term: "aortastenos",
    aliases: [],
    explain: "Att aortaklaffen i hjärtat har blivit trång, så att blodet får svårare att komma ut.",
  },
  {
    term: "apraxi",
    aliases: [],
    explain: "Svårigheter att utföra handlingar man kan, till exempel att klä på sig, fast musklerna orkar.",
  },
  {
    term: "arytmi",
    aliases: ["arytmier"],
    explain: "En rubbning i hjärtats rytm, så att det slår oregelbundet, för fort eller för långsamt.",
  },
  {
    term: "ascites",
    aliases: [],
    explain: "Vätska som har samlats i bukhålan.",
  },
  {
    term: "atopiskt eksem",
    aliases: [],
    explain: "En långvarig sorts eksem med torr hud som kliar. Den kommer ofta redan i barndomen.",
  },
  {
    term: "atrofi",
    aliases: [],
    explain: "Att en vävnad eller ett organ har krympt eller tunnats ut, till exempel en muskel.",
  },
  {
    term: "avföringsodling",
    aliases: [],
    explain: "Ett prov där man låter bakterier från avföringen växa, för att se vilka som finns.",
  },
  {
    term: "avsvällande",
    aliases: [],
    explain: "Som minskar svullnad, till exempel en nässpray som får slemhinnan i näsan att svälla av.",
  },
  {
    term: "Bankart-skada",
    aliases: [],
    explain: "En skada på broskkanten i axelleden, som ofta uppstår när axeln har hoppat ur led.",
  },
  {
    term: "basalcellscancer",
    aliases: [],
    explain: "En vanlig och långsamt växande sorts hudcancer.",
  },
  {
    term: "benmärg",
    aliases: ["benmärgen"],
    explain: "Den mjuka vävnaden inne i skelettet där blodkropparna bildas.",
  },
  {
    term: "bensodiazepiner",
    aliases: ["bensodiazepin"],
    explain: "Lugnande läkemedel, till exempel diazepam. De kan också användas som sömnmedel, mot kramper och för att slappna av i musklerna.",
  },
  {
    term: "bensoylperoxid",
    aliases: [],
    explain: "Ett medel mot akne som dödar bakterier i huden.",
  },
  {
    term: "bensylpenicillin",
    aliases: [],
    explain: "Penicillin som ges i dropp eller som spruta.",
  },
  {
    term: "bentäthetsmätning",
    aliases: ["densitometri"],
    explain: "En röntgenundersökning som mäter hur kompakt skelettet är.",
  },
  {
    term: "betaagonist",
    aliases: ["betaagonister"],
    explain: "Läkemedel som vidgar luftrören, till exempel vid astma.",
  },
  {
    term: "betablockad",
    aliases: [],
    explain: "Behandling med betablockerare, läkemedel som sänker pulsen och blodtrycket.",
  },
  {
    term: "bettskena",
    aliases: [],
    explain: "En skena av plast som man har på tänderna, oftast på natten, för att skydda dem när man gnisslar eller biter ihop.",
  },
  {
    term: "binjurebarksvikt",
    aliases: [],
    explain: "Att binjurarna bildar för lite av hormonet kortisol.",
  },
  {
    term: "biologisk behandling",
    aliases: [],
    explain: "Läkemedel som är tillverkade med hjälp av levande celler och riktar sig mot en viss del av immunförsvaret.",
  },
  {
    term: "bleomycin",
    aliases: [],
    explain: "Ett cellgift som används vid vissa sorters cancer.",
  },
  {
    term: "blodförtunnande",
    aliases: [],
    explain: "Om läkemedel: som gör att blodet inte levrar sig lika lätt.",
  },
  {
    term: "blodtrycksfall",
    aliases: [],
    explain: "Att blodtrycket sjunker, till exempel när man reser sig upp.",
  },
  {
    term: "blåskatarr",
    aliases: [],
    explain: "Urinvägsinfektion i urinblåsan.",
  },
  {
    term: "blåskateter",
    aliases: [],
    explain: "En tunn slang som förs in i urinblåsan för att tömma den.",
  },
  {
    term: "borrelia",
    aliases: [],
    explain: "En bakterie som sprids med fästingar och kan ge infektion i huden, lederna eller nerverna.",
  },
  {
    term: "brachyterapi",
    aliases: [],
    explain: "Strålbehandling där strålkällan placeras inne i kroppen, i eller nära tumören.",
  },
  {
    term: "bradykinesi",
    aliases: [],
    explain: "Att rörelserna har blivit långsamma, till exempel vid Parkinsons sjukdom.",
  },
  {
    term: "bredspektrumantibiotika",
    aliases: [],
    explain: "Antibiotika som verkar mot många olika sorters bakterier.",
  },
  {
    term: "bronkiektasier",
    aliases: [],
    explain: "Vidgade och skadade luftrör där slem lätt samlas.",
  },
  {
    term: "bronkiolit",
    aliases: [],
    explain: "En infektion i de minsta luftrören, vanlig hos små barn.",
  },
  {
    term: "bronkoskopi",
    aliases: [],
    explain: "En undersökning där läkaren tittar in i luftrören med en tunn slang med kamera.",
  },
  {
    term: "broskdefekt",
    aliases: [],
    explain: "En skada i brosket i en led.",
  },
  {
    term: "bråckplastik",
    aliases: [],
    explain: "En operation där ett bråck lagas, ofta med ett nät.",
  },
  {
    term: "bråcksäck",
    aliases: [],
    explain: "Den ficka av bukhinna som buktar ut genom ett bråck.",
  },
  {
    term: "bröstkörtel",
    aliases: [],
    explain: "Den del av bröstet som kan bilda mjölk.",
  },
  {
    term: "bulbus duodeni",
    aliases: [],
    explain: "Den första delen av tolvfingertarmen, närmast magsäcken.",
  },
  {
    term: "bulkmedel",
    aliases: [],
    explain: "Medel med fibrer som binder vatten i tarmen. Avföringen blir större och kan bli mjukare eller fastare.",
  },
  {
    term: "campylobacter",
    aliases: ["campylobacterinfektion"],
    explain: "En bakterie som kan ge magsjuka med diarré, ofta från kyckling.",
  },
  {
    term: "cauda equina",
    aliases: [],
    explain: "Nervtrådarna längst ner i ryggradskanalen, som går till benen, blåsan och tarmen.",
  },
  {
    term: "celiaki",
    aliases: [],
    explain: "Glutenintolerans. Tunntarmen reagerar på gluten, ett protein i vete, råg och korn.",
  },
  {
    term: "cellprovtagning",
    aliases: [],
    explain: "Ett prov från livmoderhalsen som letar efter viruset HPV och efter cellförändringar.",
  },
  {
    term: "centralstimulantia",
    aliases: [],
    explain: "Läkemedel som stimulerar hjärnan. De används till exempel vid ADHD och vid narkolepsi.",
  },
  {
    term: "cefalosporin",
    aliases: ["cefalosporiner"],
    explain: "En grupp antibiotika.",
  },
  {
    term: "ceftriaxon",
    aliases: [],
    explain: "Ett antibiotikum av sorten cefalosporiner, som ges i dropp eller som spruta.",
  },
  {
    term: "cefuroxim",
    aliases: [],
    explain: "Ett antibiotikum av sorten cefalosporiner.",
  },
  {
    term: "cefadroxil",
    aliases: [],
    explain: "Ett antibiotikum av sorten cefalosporiner, som tas som tablett eller mixtur.",
  },
  {
    term: "cetirizin",
    aliases: [],
    explain: "Ett läkemedel mot allergi.",
  },
  {
    term: "klamydiaprov",
    aliases: ["chlamydiaprov"],
    explain: "Ett prov som letar efter klamydia, en infektion som smittar vid sex.",
  },
  {
    term: "cremasterreflexen",
    aliases: [],
    explain: "Reflexen när man stryker på insidan av låret och testikeln dras uppåt.",
  },
  {
    term: "Crohns sjukdom",
    aliases: [],
    explain: "En långvarig inflammation i tarmen som kan sitta var som helst från munnen till ändtarmen.",
  },
  {
    term: "cystocele",
    aliases: [],
    explain: "Att urinblåsan buktar ner mot slidan.",
  },
  {
    term: "cytologi",
    aliases: [],
    explain: "Undersökning av celler i mikroskop.",
  },
  {
    term: "dagkirurgi",
    aliases: [],
    explain: "Operation där man går hem samma dag.",
  },
  {
    term: "daktylit",
    aliases: [],
    explain: "Inflammation som gör att ett helt finger eller en hel tå svullnar upp.",
  },
  {
    term: "dalteparin",
    aliases: [],
    explain: "Ett blodförtunnande läkemedel som ges som spruta under huden.",
  },
  {
    term: "dehydrering",
    aliases: ["dehydrerad"],
    explain: "Uttorkning. Kroppen har förlorat mer vätska än den har fått i sig.",
  },
  {
    term: "delirium",
    aliases: [],
    explain: "Ett tillstånd av plötslig förvirring där vakenheten växlar, ofta när man är sjuk.",
  },
  {
    term: "demens",
    aliases: ["demenssjukdom"],
    explain: "Ett samlingsnamn för sjukdomar som med tiden försämrar minnet och andra förmågor att tänka.",
  },
  {
    term: "dermografism",
    aliases: [],
    explain: "Att huden får upphöjda strimmor där man har kliat eller strukit på den.",
  },
  {
    term: "desorienterad",
    aliases: [],
    explain: "Att inte veta var man är, vilken tid det är eller vem man är.",
  },
  {
    term: "detorsion",
    aliases: [],
    explain: "Att något som har vridit sig vrids tillbaka, till exempel en testikel.",
  },
  {
    term: "dexametason",
    aliases: [],
    explain: "Ett kortisonläkemedel.",
  },
  {
    term: "diffusionskapacitet",
    aliases: [],
    explain: "Ett mått på hur lätt syre tar sig från lungorna över till blodet.",
  },
  {
    term: "diplopi",
    aliases: [],
    explain: "Dubbelseende.",
  },
  {
    term: "distalt",
    aliases: ["distal", "distala"],
    explain: "Längre ut mot handen eller foten. I tarmen eller ett annat rör: längre fram mot rörets slut.",
  },
  {
    term: "dorsalt",
    aliases: ["dorsal", "dorsala"],
    explain: "På baksidan, eller på ovansidan av handen eller foten.",
  },
  {
    term: "diures",
    aliases: [],
    explain: "Hur mycket urin kroppen bildar.",
  },
  {
    term: "diuretikum",
    aliases: ["diuretika"],
    explain: "Vätskedrivande läkemedel.",
  },
  {
    term: "divertiklar",
    aliases: [],
    explain: "Små fickor som buktar ut från tarmväggen.",
  },
  {
    term: "divertikulit",
    aliases: [],
    explain: "Inflammation i en eller flera av de små fickor som kan bukta ut från tarmväggen.",
  },
  {
    term: "divertikulos",
    aliases: [],
    explain: "Att det finns flera små fickor som buktar ut från tarmväggen.",
  },
  {
    term: "doppler",
    aliases: ["dopplerundersökning"],
    explain: "En ultraljudsundersökning som visar hur blodet flödar, till exempel i hjärtat eller i blodkärlen.",
  },
  {
    term: "dyskinesier",
    aliases: [],
    explain: "Ofrivilliga rörelser, till exempel ryckningar eller vridningar.",
  },
  {
    term: "efterstarr",
    aliases: [],
    explain: "Att den tunna hinnan bakom en ny lins blir grumlig, en tid efter en operation för grå starr.",
  },
  {
    term: "endometrios",
    aliases: [],
    explain: "Att vävnad som liknar livmoderns slemhinna växer utanför livmodern.",
  },
  {
    term: "endometriom",
    aliases: [],
    explain: "En cysta på äggstocken med vävnad som liknar livmoderns slemhinna.",
  },
  {
    term: "endometriepolyp",
    aliases: [],
    explain: "En utväxt från livmoderns slemhinna.",
  },
  {
    term: "enterit",
    aliases: [],
    explain: "Inflammation i tunntarmen.",
  },
  {
    term: "enteser",
    aliases: [],
    explain: "Platser där senor och ligament fäster i skelettet.",
  },
  {
    term: "epididymis",
    aliases: [],
    explain: "Bitestikeln. Ett rör bakom testikeln där spermierna mognar.",
  },
  {
    term: "epididymit",
    aliases: [],
    explain: "Inflammation i bitestikeln.",
  },
  {
    term: "epiduralkateter",
    aliases: [],
    explain: "En tunn slang i ryggen som ger smärtlindring nära nerverna.",
  },
  {
    term: "epikutantest",
    aliases: [],
    explain: "Ett lapptest på ryggen som visar om huden är allergisk mot olika ämnen.",
  },
  {
    term: "epistaxis",
    aliases: [],
    explain: "Näsblod.",
  },
  {
    term: "epiteldefekt",
    aliases: [],
    explain: "En skada i det yttersta lagret av celler, till exempel på hornhinnan.",
  },
  {
    term: "Epley",
    aliases: [],
    explain: "En manöver där huvudet vrids i olika lägen för att flytta kristaller i innerörat vid yrsel.",
  },
  // Drafted from the most common hard words in made-up notes
  // (tools/glossary/candidates.json) and checked by a second model. Unreviewed.
  {
    term: "erytem",
    aliases: ["erytemet"],
    explain: "Rodnad i huden.",
  },
  {
    term: "erytematös",
    aliases: ["erytematösa", "erytematöst"],
    explain: "Röd, om huden eller en slemhinna.",
  },
  {
    term: "erythema migrans",
    aliases: [],
    explain: "Ett rött utslag som växer ut runt ett fästingbett, vid infektion med borrelia.",
  },
  {
    term: "erytrocyter",
    aliases: [],
    explain: "Röda blodkroppar.",
  },
  {
    term: "esofagit",
    aliases: [],
    explain: "Inflammation i matstrupen.",
  },
  {
    term: "etambutol",
    aliases: [],
    explain: "Ett läkemedel mot tuberkulos.",
  },
  {
    term: "etanolprov",
    aliases: [],
    explain: "Ett prov som mäter alkohol i blodet.",
  },
  {
    term: "exkoriationer",
    aliases: ["excoriationer"],
    explain: "Skrapsår i huden, till exempel efter klåda.",
  },
  {
    term: "expressiv afasi",
    aliases: [],
    explain: "Svårigheter att få fram ord och tala, fast man förstår vad andra säger.",
  },
  {
    term: "exsudat",
    aliases: [],
    explain: "Vätska eller ämnen som har läckt ut från blodkärlen, till exempel i ett sår, i en lunga eller i ögats näthinna.",
  },
  {
    term: "facoemulsifikation",
    aliases: [],
    explain: "En operation för grå starr där den grumliga linsen delas sönder med ultraljud, sugs ut och byts mot en konstgjord lins.",
  },
  {
    term: "fascia",
    aliases: ["fascian"],
    explain: "En tunn hinna av bindväv som omger muskler.",
  },
  {
    term: "fasciotomi",
    aliases: [],
    explain: "En operation där muskelhinnan skärs upp för att minska trycket i en muskel.",
  },
  {
    term: "fasteglukos",
    aliases: [],
    explain: "Blodsocker som mäts innan man har ätit, oftast på morgonen.",
  },
  {
    term: "feberkrampanfall",
    aliases: ["feberkramp", "feberkramper"],
    explain: "Kramper hos ett litet barn som kommer i samband med feber.",
  },
  {
    term: "febril neutropeni",
    aliases: [],
    explain: "Feber när man har mycket få av de vita blodkroppar som försvarar mot bakterier, till exempel efter cellgifter.",
  },
  {
    term: "femurhalsfraktur",
    aliases: [],
    explain: "Brott på lårbenshalsen, högst upp på lårbenet nära höften.",
  },
  {
    term: "fibrin",
    aliases: [],
    explain: "Ett protein som bildar trådar när blodet levrar sig.",
  },
  {
    term: "fjällning",
    aliases: [],
    explain: "Att huden flagnar i små fjäll.",
  },
  {
    term: "fjärilsutslag",
    aliases: [],
    explain: "Ett rött utslag över näsan och kinderna, format som en fjäril.",
  },
  {
    term: "flank",
    aliases: ["flanken"],
    explain: "Sidan av kroppen mellan revbenen och höften.",
  },
  {
    term: "flukloxacillin",
    aliases: ["Flucloxacillin"],
    explain: "Ett antibiotikum av penicillinsorten, ofta mot infektioner i huden.",
  },
  {
    term: "fludrokortison",
    aliases: [],
    explain: "Ett läkemedel som hjälper kroppen att hålla kvar salt, ungefär som hormonet aldosteron.",
  },
  {
    term: "flukonazol",
    aliases: [],
    explain: "Ett läkemedel mot svampinfektioner.",
  },
  {
    term: "fluoresceinfärgning",
    aliases: [],
    explain: "Gul färg som droppas i ögat så att skador på hornhinnan syns i blått ljus.",
  },
  {
    term: "fluorouracil",
    aliases: [],
    explain: "Ett cellgift som ges i dropp mot cancer, eller på huden mot cellförändringar och ytlig hudcancer.",
  },
  {
    term: "fontanell",
    aliases: ["fontanellen"],
    explain: "Den mjuka fläcken på huvudet hos ett spädbarn, där skallbenen inte har vuxit ihop än.",
  },
  {
    term: "fototerapi",
    aliases: [],
    explain: "Behandling med ljus, till exempel mot eksem, psoriasis eller gulsot hos nyfödda.",
  },
  {
    term: "fotvalv",
    aliases: ["fotvalvet"],
    explain: "Den bågformade undersidan av foten.",
  },
  {
    term: "fragilitetsfraktur",
    aliases: [],
    explain: "Ett benbrott som uppstår vid ett litet fall eller en liten skada, ofta vid benskörhet.",
  },
  {
    term: "Fragmin",
    aliases: [],
    explain: "Ett blodförtunnande läkemedel som ges som spruta under huden.",
  },
  {
    term: "frekvenskontroll",
    aliases: ["frekvensreglering"],
    explain: "Behandling som håller nere pulsen vid förmaksflimmer, utan att försöka få tillbaka den vanliga rytmen.",
  },
  {
    term: "fritt PSA",
    aliases: [],
    explain: "Den del av PSA i blodet som inte är bunden. Andelen används vid utredning av prostatan.",
  },
  {
    term: "främre kammaren",
    aliases: [],
    explain: "Det vätskefyllda rummet i ögat mellan hornhinnan och regnbågshinnan.",
  },
  {
    term: "främre korsbandet",
    aliases: [],
    explain: "Ett band inne i knäleden som håller ihop lårbenet och skenbenet.",
  },
  {
    term: "främre korsbandsruptur",
    aliases: [],
    explain: "Att främre korsbandet i knät har gått av.",
  },
  {
    term: "fusidinsyra",
    aliases: ["fusidinsyraögondroppar"],
    explain: "Ett antibiotikum som används i kräm eller ögondroppar.",
  },
  {
    term: "förhårdnader",
    aliases: [],
    explain: "Förtjockad, hård hud, till exempel under foten.",
  },
  {
    term: "förträngning",
    aliases: ["förträngningen", "förträngningar"],
    explain: "Att en passage, till exempel ett blodkärl eller en tarm, har blivit trängre.",
  },
  {
    term: "gallgång",
    aliases: ["gallgången", "gallgångar", "gallgångarna"],
    explain: "Rör som leder galla från levern och gallblåsan till tarmen.",
  },
  {
    term: "gallgångssten",
    aliases: [],
    explain: "En gallsten som har fastnat i gallgången.",
  },
  {
    term: "gallstensanfall",
    aliases: [],
    explain: "Smärta i övre delen av magen när en gallsten tillfälligt täpper till gallblåsans utgång.",
  },
  {
    term: "gastroenterit",
    aliases: [],
    explain: "Magsjuka, en inflammation i magsäck och tarm, ofta med kräkningar och diarré.",
  },
  {
    term: "gastroesofageal refluxsjukdom",
    aliases: [],
    explain: "Besvär när magsyra rinner upp i matstrupen, till exempel halsbränna.",
  },
  {
    term: "genombrottsdos",
    aliases: [],
    explain: "En extra dos smärtstillande som tas när smärtan kommer trots den vanliga behandlingen.",
  },
  {
    term: "gestagen",
    aliases: [],
    explain: "Ett hormon som liknar kroppens gulkroppshormon. Det finns i många preventivmedel och ges också vid klimakteriet.",
  },
  {
    term: "giktartrit",
    aliases: [],
    explain: "Ledinflammation som orsakas av gikt.",
  },
  {
    term: "glaskroppen",
    aliases: ["glaskropp"],
    explain: "Den geléartade massan som fyller ögat innanför linsen.",
  },
  {
    term: "glaskroppsavlossning",
    aliases: [],
    explain: "Att glaskroppen i ögat släpper från näthinnan. Det kan ge prickar eller blixtar i synfältet.",
  },
  {
    term: "Gleason",
    aliases: [],
    explain: "En gradering av hur prostatacancer ser ut i mikroskop.",
  },
  {
    term: "glenoiden",
    aliases: [],
    explain: "Ledskålen i skulderbladet, där överarmsbenets huvud ligger.",
  },
  {
    term: "glyceryltrinitrat",
    aliases: [],
    explain: "Ett läkemedel som vidgar blodkärlen, till exempel mot kärlkramp eller mot en spricka vid ändtarmsöppningen.",
  },
  {
    term: "gonioskopi",
    aliases: [],
    explain: "En undersökning med en särskild lins av vinkeln i ögat där vätskan rinner ut.",
  },
  {
    term: "gonokockodling",
    aliases: [],
    explain: "Ett prov som letar efter gonokocker, bakterierna som ger gonorré.",
  },
  {
    term: "graviditetslängd",
    aliases: [],
    explain: "Hur länge graviditeten har pågått, räknat i veckor.",
  },
  {
    term: "guarding",
    aliases: [],
    explain: "Att bukmusklerna spänns ofrivilligt när man trycker på magen, som ett skydd mot smärta.",
  },
  {
    term: "hallucinationer",
    aliases: [],
    explain: "Att se, höra eller känna något som inte finns.",
  },
  {
    term: "hallux valgus",
    aliases: [],
    explain: "Att stortån är snedställd in mot de andra tårna, med en knöl vid stortåns bas.",
  },
  {
    term: "halsvenstas",
    aliases: [],
    explain: "Att halsvenerna syns fyllda och utspända.",
  },
  {
    term: "halvprotes",
    aliases: [],
    explain: "En protes som bara ersätter en del av en led, till exempel ledhuvudet i höften.",
  },
  {
    term: "hematom",
    aliases: ["hematomet"],
    explain: "En blodansamling i vävnaden, som ett blåmärke eller en bula.",
  },
  {
    term: "hemikolektomi",
    aliases: [],
    explain: "En operation där ungefär halva tjocktarmen tas bort.",
  },
  {
    term: "hemiscrotum",
    aliases: [],
    explain: "Den ena halvan av pungen.",
  },
  {
    term: "hemisfär",
    aliases: ["hemisfären", "hjärnhalva", "hjärnhalvan"],
    explain: "Den ena halvan av hjärnan.",
  },
  {
    term: "hemodynamiskt",
    aliases: ["hemodynamisk"],
    explain: "Som har med blodcirkulationen att göra, till exempel blodtryck och puls.",
  },
  {
    term: "hemolytisk",
    aliases: [],
    explain: "Som har med nedbrytning av röda blodkroppar att göra.",
  },
  {
    term: "hemsjukvård",
    aliases: ["hemsjukvården"],
    explain: "Vård som ges i hemmet av sjuksköterskor och annan vårdpersonal.",
  },
  {
    term: "hemsyrgas",
    aliases: [],
    explain: "Syrgas som man har och använder hemma.",
  },
  {
    term: "Hib",
    aliases: [],
    explain: "En bakterie som kan ge svåra infektioner hos små barn. Barn vaccineras mot den.",
  },
  {
    term: "hilus",
    aliases: [],
    explain: "Den del av ett organ där blodkärl och gångar går in, till exempel i lungan eller njuren.",
  },
  {
    term: "hiluslymfkörtlar",
    aliases: [],
    explain: "Lymfkörtlar vid lungans rot, där luftrör och blodkärl går in.",
  },
  {
    term: "hivinfektion",
    aliases: [],
    explain: "Infektion med hiv, ett virus som angriper immunförsvaret.",
  },
  {
    term: "hjälpandning",
    aliases: [],
    explain: "Att man använder extra muskler i hals och bröst för att andas, när andningen är tung.",
  },
  {
    term: "hjärt-kärlsjukdom",
    aliases: ["hjärt-kärlsjukdomar"],
    explain: "Sjukdomar i hjärtat och blodkärlen, till exempel hjärtinfarkt och stroke.",
  },
  {
    term: "hjärtintensivvård",
    aliases: [],
    explain: "En avdelning där man övervakas noga, till exempel efter en hjärtinfarkt.",
  },
  {
    term: "hjärtrehabilitering",
    aliases: [],
    explain: "Träning och stöd efter en hjärtsjukdom, för att bygga upp kroppen och hälsan igen.",
  },
  {
    term: "hjässa",
    aliases: ["hjässan"],
    explain: "Översta delen av huvudet.",
  },
  {
    term: "Hodgkins lymfom",
    aliases: [],
    explain: "En sorts cancer i lymfsystemet.",
  },
  {
    term: "Holter",
    aliases: ["Holter-EKG"],
    explain: "En bärbar EKG-apparat som registrerar hjärtrytmen under ett eller flera dygn.",
  },
  {
    term: "honungskakemönster",
    aliases: [],
    explain: "Ett mönster som liknar en bikaka, som syns på skiktröntgen av lungorna vid ärrbildning.",
  },
  {
    term: "hormonreceptorpositiv",
    aliases: [],
    explain: "Att cancercellerna har mottagare för hormoner, till exempel östrogen, och kan påverkas av hormonbehandling.",
  },
  {
    term: "hudturgor",
    aliases: [],
    explain: "Hur spänstig huden är, och hur snabbt den slätas ut efter att man har nypt i den.",
  },
  {
    term: "humerushuvudet",
    aliases: [],
    explain: "Ledhuvudet högst upp på överarmsbenet, i axelleden.",
  },
  {
    term: "huvudomfång",
    aliases: [],
    explain: "Hur stort huvudet är runt om, mätt med måttband.",
  },
  {
    term: "hydrops",
    aliases: [],
    explain: "En ansamling av vätska, till exempel i en led eller i innerörat.",
  },
  {
    term: "hydroxiklorokin",
    aliases: [],
    explain: "Ett läkemedel mot vissa sjukdomar med inflammation, till exempel ledgångsreumatism och lupus.",
  },
  {
    term: "hyperaldosteronism",
    aliases: [],
    explain: "Att binjurarna bildar för mycket av hormonet aldosteron.",
  },
  {
    term: "hyperekogen",
    aliases: ["hyperekogena", "hyperekogent"],
    explain: "Om ultraljud: som ger starkare eko och ser ljusare ut än det som finns runt omkring.",
  },
  {
    term: "hyperkeratos",
    aliases: ["hyperkeratotiska", "hyperkeratotisk"],
    explain: "Att det yttersta lagret av huden har blivit förtjockat.",
  },
  {
    term: "hyperprolaktinemi",
    aliases: [],
    explain: "För mycket av hormonet prolaktin i blodet.",
  },
  {
    term: "hyperresonans",
    aliases: [],
    explain: "Ett ihåligt ljud när man knackar på bröstkorgen, som när det finns extra luft.",
  },
  {
    term: "hyperventilerar",
    aliases: ["hyperventilation"],
    explain: "Att man andas snabbt och djupt, mer än kroppen behöver.",
  },
  {
    term: "hypoglykemi",
    aliases: [],
    explain: "Lågt blodsocker.",
  },
  {
    term: "hypoxi",
    aliases: [],
    explain: "Syrebrist i kroppen eller i en vävnad.",
  },
  {
    term: "hålbildning",
    aliases: [],
    explain: "Att ett hålrum har bildats, till exempel i en lunga.",
  },
  {
    term: "höftartros",
    aliases: [],
    explain: "Förslitning i höftleden (artros). Brosket i leden bryts ner och blir tunnare.",
  },
  {
    term: "höftleden",
    aliases: ["höftled", "höftlederna"],
    explain: "Leden mellan lårbenet och bäckenet.",
  },
  {
    term: "höftprotes",
    aliases: [],
    explain: "En konstgjord höftled.",
  },
  {
    term: "hörselgången",
    aliases: ["hörselgång"],
    explain: "Kanalen från ytterörat in till trumhinnan.",
  },
  {
    term: "Ibumetin",
    aliases: [],
    explain: "Ett läkemedel mot smärta, feber och inflammation, med ämnet ibuprofen.",
  },
  {
    term: "ikterus",
    aliases: ["icterus"],
    explain: "Gulsot. Huden och ögonvitorna blir gula.",
  },
  {
    term: "idiopatisk lungfibros",
    aliases: [],
    explain: "Ärrbildning i lungorna utan känd orsak.",
  },
  {
    term: "ileus",
    aliases: [],
    explain: "Tarmvred. Tarmens innehåll kommer inte vidare.",
  },
  {
    term: "immunglobuliner",
    aliases: [],
    explain: "Antikroppar, proteiner i immunförsvaret.",
  },
  {
    term: "immunsupprimerade",
    aliases: ["immunsupprimerad"],
    explain: "Om personer: vars immunförsvar är försvagat, till exempel av sjukdom eller läkemedel.",
  },
  {
    term: "impetigo contagiosa",
    aliases: ["impetigo"],
    explain: "Svinkoppor, en smittsam bakterieinfektion i huden.",
  },
  {
    term: "infliximab",
    aliases: [],
    explain: "Ett biologiskt läkemedel som dämpar inflammation, till exempel vid Crohns sjukdom och reumatism.",
  },
  {
    term: "inguinal orkiektomi",
    aliases: [],
    explain: "En operation där en testikel tas bort genom ett snitt i ljumsken.",
  },
  {
    term: "interkostalrummet",
    aliases: ["interkostalrum"],
    explain: "Utrymmet mellan två revben.",
  },
  {
    term: "interglutealvecket",
    aliases: [],
    explain: "Vecket mellan skinkorna.",
  },
  {
    term: "interdigitalrummet",
    aliases: [],
    explain: "Utrymmet mellan två tår eller två fingrar.",
  },
  {
    term: "intratympanal",
    aliases: [],
    explain: "In i mellanörat, genom trumhinnan.",
  },
  {
    term: "intravenös kontrast",
    aliases: [],
    explain: "Kontrastmedel som ges i ett blodkärl, så att organ och blodkärl syns bättre på bilderna.",
  },
  {
    term: "invasiv duktal",
    aliases: [],
    explain: "En vanlig sorts bröstcancer som utgår från mjölkgångarna och har växt ut i vävnaden runt omkring.",
  },
  {
    term: "ischemiska förändringar",
    aliases: [],
    explain: "Förändringar som visar att en vävnad har fått för lite blod och syre.",
  },
  {
    term: "ischiassmärta",
    aliases: [],
    explain: "Smärta som strålar från ryggen ner i benet, när en nerv i ryggen är irriterad.",
  },
  {
    term: "isoniazid",
    aliases: [],
    explain: "Ett läkemedel mot tuberkulos.",
  },
  {
    term: "isotretinoin",
    aliases: [],
    explain: "Ett läkemedel mot akne som tas som kapslar.",
  },
  {
    term: "jodkontrast",
    aliases: [],
    explain: "Kontrastmedel med jod, som används vid röntgen.",
  },
  {
    term: "järnbrist",
    aliases: [],
    explain: "Att kroppen har för lite järn.",
  },
  {
    term: "järnbristanemi",
    aliases: [],
    explain: "Blodbrist som beror på brist på järn.",
  },
  {
    term: "jättecellsarterit",
    aliases: [],
    explain: "Inflammation i blodkärl, oftast i tinningen, hos äldre personer.",
  },
  {
    term: "kabergolin",
    aliases: [],
    explain: "Ett läkemedel som sänker hormonet prolaktin.",
  },
  {
    term: "kalciumantagonist",
    aliases: ["kalciumantagonister"],
    explain: "En sorts läkemedel som vidgar blodkärlen. Det används mot högt blodtryck, kärlkramp och ibland mot för snabb hjärtrytm.",
  },
  {
    term: "kallbrand",
    aliases: [],
    explain: "Att vävnad dör för att den får för lite blod, eller av en infektion.",
  },
  {
    term: "kammartakykardi",
    aliases: ["kammartakykardier"],
    explain: "Snabb hjärtrytm som startar i hjärtats kammare.",
  },
  {
    term: "kammarvinkel",
    aliases: ["kammarvinkeln"],
    explain: "Vinkeln i ögat där vätskan rinner ut.",
  },
  {
    term: "kapilloskopi",
    aliases: [],
    explain: "En undersökning av de minsta blodkärlen vid nagelbanden med mikroskop.",
  },
  {
    term: "karbidopa",
    aliases: [],
    explain: "Ett läkemedel som ges tillsammans med levodopa vid Parkinsons sjukdom.",
  },
  {
    term: "levodopa",
    aliases: [],
    explain: "Ett läkemedel mot Parkinsons sjukdom som omvandlas till dopamin i hjärnan.",
  },
  {
    term: "karpaltunneln",
    aliases: [],
    explain: "En trång kanal i handleden där en nerv och senor går.",
  },
  {
    term: "karpaltunnelsyndrom",
    aliases: [],
    explain: "Domningar och stickningar i handen när en nerv kläms i handleden.",
  },
  {
    term: "katarakt",
    aliases: [],
    explain: "Grå starr. Ögats lins blir grumlig.",
  },
  {
    term: "klaffbyte",
    aliases: [],
    explain: "En operation där en hjärtklaff byts ut mot en konstgjord eller en från djur.",
  },
  {
    term: "klamydiainfektion",
    aliases: [],
    explain: "En infektion med bakterien klamydia, som smittar vid sex.",
  },
  {
    term: "klaritromycin",
    aliases: ["Klarithromycin"],
    explain: "Ett antibiotikum.",
  },
  {
    term: "klimakteriebesvär",
    aliases: [],
    explain: "Besvär som värmevallningar och svettningar runt den tid då mensen upphör.",
  },
  {
    term: "klotrimazolkräm",
    aliases: [],
    explain: "En kräm mot svampinfektioner i huden.",
  },
  {
    term: "kloxacillin",
    aliases: [],
    explain: "Ett antibiotikum av penicillinsorten, som ges i dropp.",
  },
  {
    term: "knipövningar",
    aliases: [],
    explain: "Träning av musklerna i bäckenbotten.",
  },
  {
    term: "koagel",
    aliases: [],
    explain: "Levrat blod, en klump av blod som har stelnat.",
  },
  {
    term: "kognitiv svikt",
    aliases: [],
    explain: "Att minnet och förmågan att tänka har blivit sämre.",
  },
  {
    term: "kolekalciferol",
    aliases: [],
    explain: "D-vitamin.",
  },
  {
    term: "kolikartad",
    aliases: [],
    explain: "Om smärta: som kommer i vågor och är krampaktig.",
  },
  {
    term: "kollateralligamentet",
    aliases: [],
    explain: "Ett ledband på sidan av en led, till exempel i knät.",
  },
  {
    term: "kolmonoxid",
    aliases: [],
    explain: "En giftig gas utan lukt som bildas vid förbränning.",
  },
  {
    term: "kolonisation",
    aliases: [],
    explain: "Att bakterier finns på huden eller i kroppen utan att ge infektion.",
  },
  {
    term: "kolposkopi",
    aliases: [],
    explain: "En undersökning av livmoderhalsen med ett förstoringsinstrument.",
  },
  {
    term: "kompartmentsyndrom",
    aliases: [],
    explain: "Att trycket i ett slutet utrymme i kroppen, oftast en muskelloge, blir så högt att blodet inte når fram.",
  },
  {
    term: "komplett remission",
    aliases: [],
    explain: "Att det inte längre går att hitta några tecken på sjukdomen efter behandlingen, till exempel vid cancer.",
  },
  {
    term: "kompressionsstrumpor",
    aliases: [],
    explain: "Strumpor som trycker på benen så att blodet lättare går tillbaka till hjärtat.",
  },
  {
    term: "konjunktivit",
    aliases: [],
    explain: "Inflammation i ögats bindehinna.",
  },
  {
    term: "konjunktival injektion",
    aliases: [],
    explain: "Rodnad i ögonvitan, när blodkärlen i bindehinnan är vidgade.",
  },
  {
    term: "konservativ behandling",
    aliases: [],
    explain: "Behandling utan operation, till exempel vila, träning eller läkemedel.",
  },
  {
    term: "kopparspiral",
    aliases: [],
    explain: "En spiral av koppar i livmodern som skyddar mot graviditet.",
  },
  {
    term: "koprolit",
    aliases: [],
    explain: "En hård klump av avföring, till exempel i blindtarmen.",
  },
  {
    term: "kornealt ulcus",
    aliases: [],
    explain: "Ett sår på hornhinnan.",
  },
  {
    term: "kranskärl",
    aliases: ["kranskärlen"],
    explain: "Blodkärlen som förser hjärtmuskeln med blod.",
  },
  {
    term: "kranskärlsröntgen",
    aliases: [],
    explain: "En röntgenundersökning av hjärtats kranskärl med kontrastmedel, genom ett blodkärl.",
  },
  {
    term: "kugghjulstecken",
    aliases: [],
    explain: "Att en led känns ryckig, som ett kugghjul, när den böjs. Det ses till exempel vid Parkinsons sjukdom.",
  },
  {
    term: "kyfotisk",
    aliases: ["kyfos"],
    explain: "Om ryggen: framåtböjd och rundad.",
  },
  {
    term: "laktulos",
    aliases: [],
    explain: "Ett läkemedel som gör avföringen mjukare.",
  },
  {
    term: "laparoskopi",
    aliases: ["laparoskopisk"],
    explain: "Titthålsoperation i buken.",
  },
  {
    term: "laryngit",
    aliases: [],
    explain: "Inflammation i struphuvudet, ofta med heshet.",
  },
  {
    term: "laryngoskopi",
    aliases: [],
    explain: "En undersökning av struphuvudet och stämbanden.",
  },
  {
    term: "laseriridotomi",
    aliases: [],
    explain: "En laserbehandling som gör ett litet hål i regnbågshinnan, så att vätskan i ögat kan passera genom hålet.",
  },
  {
    term: "latanoprost",
    aliases: [],
    explain: "Ögondroppar som sänker trycket i ögat.",
  },
  {
    term: "lateral epikondylit",
    aliases: [],
    explain: "Tennisarmbåge. Smärta på utsidan av armbågen där musklernas senor fäster.",
  },
  {
    term: "laterala malleolen",
    aliases: [],
    explain: "Den yttre fotknölen.",
  },
  {
    term: "ledspalt",
    aliases: ["ledspalten"],
    explain: "Utrymmet mellan benen i en led, som syns på röntgen.",
  },
  {
    term: "ledvätska",
    aliases: [],
    explain: "Vätskan inne i en led.",
  },
  {
    term: "levercirros",
    aliases: [],
    explain: "Skrumplever. Levern har fått mycket ärrvävnad.",
  },
  {
    term: "leverfläck",
    aliases: [],
    explain: "Ett födelsemärke, en brun fläck i huden.",
  },
  {
    term: "levotyroxin",
    aliases: ["Levaxin"],
    explain: "Sköldkörtelhormon som ges som tablett.",
  },
  {
    term: "lichenifiering",
    aliases: [],
    explain: "Att huden har blivit tjock och läderartad av långvarigt kliande.",
  },
  {
    term: "lidokain",
    aliases: [],
    explain: "Ett lokalbedövningsmedel.",
  },
  {
    term: "lipas",
    aliases: [],
    explain: "Ett enzym från bukspottkörteln som mäts i blodet.",
  },
  {
    term: "lipider",
    aliases: [],
    explain: "Fetter, till exempel blodfetter.",
  },
  {
    term: "lipidstatus",
    aliases: [],
    explain: "Blodprover som mäter blodfetterna.",
  },
  {
    term: "litium",
    aliases: [],
    explain: "Ett läkemedel som jämnar ut humöret, till exempel vid bipolär sjukdom.",
  },
  {
    term: "ljusskygghet",
    aliases: [],
    explain: "Att ljus känns obehagligt för ögonen.",
  },
  {
    term: "lokalanestesi",
    aliases: [],
    explain: "Lokalbedövning.",
  },
  {
    term: "loperamid",
    aliases: [],
    explain: "Ett läkemedel mot diarré.",
  },
  {
    term: "luftvätskenivåer",
    aliases: [],
    explain: "Gränser mellan luft och vätska som syns på röntgen, till exempel i tarmen.",
  },
  {
    term: "lumbalpunktion",
    aliases: [],
    explain: "Ett prov där man tar ryggmärgsvätska med en nål i ländryggen.",
  },
  {
    term: "lungödem",
    aliases: [],
    explain: "Vätska i lungorna.",
  },
  {
    term: "lymfadenopati",
    aliases: [],
    explain: "Förstorade lymfkörtlar.",
  },
  {
    term: "lymfocytos",
    aliases: [],
    explain: "Att det finns mer lymfocyter, en sorts vita blodkroppar, i blodet än vanligt.",
  },
  {
    term: "läkemedelsgenomgång",
    aliases: [],
    explain: "När läkaren går igenom alla läkemedel man tar.",
  },
  {
    term: "magkatarr",
    aliases: [],
    explain: "Inflammation i magsäckens slemhinna.",
  },
  {
    term: "magnetkamera",
    aliases: [],
    explain: "En undersökning som tar bilder av kroppen med magnetfält och radiovågor, utan röntgenstrålning.",
  },
  {
    term: "makroadenom",
    aliases: [],
    explain: "En större knuta av celler i hypofysen, den lilla körteln under hjärnan som styr många hormoner.",
  },
  {
    term: "makuladegeneration",
    aliases: [],
    explain: "Förändringar i gula fläcken i ögat som gör den skarpa synen sämre.",
  },
  {
    term: "makroskopisk hematuri",
    aliases: [],
    explain: "Blod i urinen som syns med blotta ögat.",
  },
  {
    term: "mastoidit",
    aliases: [],
    explain: "Inflammation i benet bakom örat.",
  },
  {
    term: "hypertoni",
    aliases: ["hypertonin"],
    explain: "Oftast högt blodtryck under lång tid. När nerver och muskler undersöks kan det i stället betyda ökad spänning i musklerna.",
  },
  {
    term: "hypotyreos",
    aliases: ["hypotyreosen"],
    explain: "Att sköldkörteln bildar för lite hormon. Det kallas också underfunktion i sköldkörteln.",
  },
  {
    term: "nitroglycerin",
    aliases: [],
    explain: "Ett läkemedel som vidgar blodkärlen. Det används till exempel mot kärlkramp.",
  },
  {
    term: "referensintervall",
    aliases: ["referensintervallet", "referensintervallen", "referensintervallets"],
    explain: "Det spann av värden som ett labb anger för ett prov. Spannet bygger på mätningar hos många personer, och vården läser värdet tillsammans med annat om personen.",
  },
];
