// Only type imports from the model: tools/glossary loads this file with plain
// Node, which cannot resolve an extensionless value import.
import type { GlossaryDraft } from "../model";

// Unreviewed drafts written by a model from general medical knowledge. Each
// says what the short form stands for and what it means in general. Where a
// short form has two common meanings, both are written out. No Arabic or
// Spanish translations ship in this pack yet: they land language by language
// after a volunteer who speaks the language has checked each one. The glossary
// content is licensed CC BY-SA 4.0.
export const shortFormDrafts: readonly GlossaryDraft[] = [
  {
    term: "pga",
    aliases: ["Pga", "p.g.a.", "p g a"],
    explain: "På grund av.",
  },
  {
    term: "ua",
    aliases: ["Ua"],
    explain: "Utan anmärkning: inget särskilt att notera vid undersökningen.",
  },
  {
    term: "pat",
    aliases: ["pat."],
    explain: "Patient, alltså den som får vård.",
  },
  {
    term: "bilat",
    aliases: ["bilat."],
    explain: "Bilateralt: på båda sidorna av kroppen, till exempel i båda benen eller båda lungorna.",
  },
  {
    term: "Cor",
    aliases: [],
    explain: "Latin för hjärtat. Står före det som hördes när hjärtat lyssnades på med stetoskop.",
  },
  {
    term: "Pulm",
    aliases: [],
    explain: "Latin för lungorna. Står före det som hördes när lungorna lyssnades på med stetoskop.",
  },
  {
    term: "BT",
    aliases: [],
    explain: "Blodtryck: trycket i blodkärlen, både när hjärtat drar ihop sig och när det vilar.",
  },
  {
    term: "AT",
    aliases: [],
    explain: "Allmäntillstånd: hur personen verkar må i stort. Kan också betyda AT-läkare, en ny läkare under praktisk tjänstgöring.",
  },
  {
    term: "reg",
    aliases: [],
    explain: "Oftast regelbunden, till exempel om hjärtats rytm. Kan också betyda registrerad.",
  },
  {
    term: "dx",
    aliases: ["dx."],
    explain: "Dexter, latin för höger.",
  },
  {
    term: "ev",
    aliases: [],
    explain: "Eventuellt, alltså kanske.",
  },
  {
    term: "bl a",
    aliases: ["bl.a.", "bl. a."],
    explain: "Bland annat.",
  },
  {
    term: "t ex",
    aliases: ["t.ex.", "t. ex."],
    explain: "Till exempel.",
  },
  {
    term: "mm",
    aliases: [],
    explain: "Kan betyda millimeter, en tusendels meter. Kan också betyda med mera.",
  },
  {
    term: "m fl",
    aliases: ["m.fl.", "m. fl."],
    explain: "Med flera.",
  },
  {
    term: "osv",
    aliases: ["o.s.v."],
    explain: "Och så vidare.",
  },
  {
    term: "dvs",
    aliases: ["d.v.s."],
    explain: "Det vill säga.",
  },
  // Only the spelling with a colon: bare "ca" also stands for cancer
  // ("bröst-ca", "ca mammae"), where "Cirka" would be wrong.
  {
    term: "c:a",
    aliases: [],
    explain: "Cirka, ungefär.",
  },
  {
    term: "inkl",
    aliases: [],
    explain: "Inklusive, alltså med det inräknat.",
  },
  {
    term: "exkl",
    aliases: [],
    explain: "Exklusive, alltså utan det inräknat.",
  },
  {
    term: "f.n.",
    aliases: [],
    explain: "För närvarande, alltså just nu.",
  },
  {
    term: "vb",
    aliases: ["vb.", "v.b.", "vid beh", "vid beh."],
    explain: "Vid behov: ett läkemedel som tas bara när det behövs, inte på fasta tider.",
  },
  {
    term: "dgl",
    aliases: [],
    explain: "Dagligen, alltså varje dag.",
  },
  {
    term: "fd",
    aliases: ["f.d."],
    explain: "Före detta, alltså tidigare.",
  },
  {
    term: "St cor",
    aliases: ["St. cor"],
    explain: "Status cor: det som hördes när hjärtat lyssnades på med stetoskop.",
  },
  {
    term: "St pulm",
    aliases: ["St. pulm"],
    explain: "Status pulmones: det som hördes när lungorna lyssnades på med stetoskop.",
  },
  {
    term: "AF",
    aliases: [],
    explain: "Kan betyda andningsfrekvens, hur många andetag som tas per minut. Kan också betyda förmaksflimmer, en ojämn hjärtrytm.",
  },
  {
    term: "FF",
    aliases: [],
    explain: "Förmaksflimmer: hjärtats förmak slår snabbt och oregelbundet, så att pulsen blir ojämn. Kan ibland betyda förmaksfladder.",
  },
  {
    term: "RR",
    aliases: [],
    explain: "Kan betyda regelbunden rytm, när hjärtat lyssnas på. Kan också betyda blodtryck eller andningsfrekvens.",
  },
  {
    term: "SaO2",
    aliases: [],
    explain: "Syremättnad i blod från en pulsåder: hur mycket syre blodet bär. Mäts i ett blodprov.",
  },
  {
    term: "Sat",
    aliases: [],
    explain: "Saturation, syremättnad: hur mycket syre blodet bär. Mäts ofta med en klämma på fingret.",
  },
  {
    term: "SpO2",
    aliases: [],
    explain: "Syremättnad mätt med en klämma på fingret eller örat: hur mycket syre blodet bär.",
  },
  {
    term: "AF/min",
    aliases: [],
    explain: "Andetag per minut.",
  },
  {
    term: "S/min",
    aliases: [],
    explain: "Slag per minut, alltså pulsen.",
  },
  {
    term: "slag/min",
    aliases: [],
    explain: "Hjärtslag per minut, alltså pulsen.",
  },
  {
    term: "andn/min",
    aliases: [],
    explain: "Andetag per minut.",
  },
  {
    term: "mmHg",
    aliases: [],
    explain: "Millimeter kvicksilver, den enhet som blodtryck mäts i.",
  },
  {
    term: "BMI",
    aliases: [],
    explain: "Body mass index: ett mått på vikten i förhållande till längden.",
  },
  {
    term: "BSA",
    aliases: [],
    explain: "Kroppsyta, räknad fram ur längd och vikt. Används bland annat när doser av vissa läkemedel räknas fram.",
  },
  {
    term: "KAD",
    aliases: [],
    explain: "Kvarliggande kateter: en tunn slang genom urinröret in i urinblåsan, som leder urinen till en påse.",
  },
  {
    term: "PVK",
    aliases: [],
    explain: "Perifer venkateter: en tunn plastslang i en ven, oftast på handen eller armen, för dropp och läkemedel.",
  },
  {
    term: "CVK",
    aliases: [],
    explain: "Central venkateter: en tunn slang i en stor ven nära hjärtat, för dropp, näring och läkemedel.",
  },
  {
    term: "PICC",
    aliases: ["PICC-line"],
    explain: "En tunn slang som läggs in via en ven i armen och slutar nära hjärtat. Kan sitta kvar länge.",
  },
  {
    term: "i.v.",
    aliases: [],
    explain: "Intravenöst: direkt i blodet genom en ven, till exempel som dropp eller spruta.",
  },
  {
    term: "im",
    aliases: ["i.m."],
    explain: "Intramuskulärt: som en spruta in i en muskel.",
  },
  {
    term: "sc",
    aliases: ["s.c."],
    explain: "Subkutant: som en spruta i fettet strax under huden.",
  },
  {
    term: "p.o.",
    aliases: [],
    explain: "Per os: genom munnen, till exempel som tablett eller mixtur.",
  },
  {
    term: "p.r.",
    aliases: [],
    explain: "Per rektum: genom ändtarmen, till exempel som stolpiller.",
  },
  {
    term: "inh",
    aliases: [],
    explain: "Inhalation: läkemedlet andas in, till exempel med en inhalator.",
  },
  {
    term: "kl",
    aliases: [],
    explain: "Klockan.",
  },
  {
    term: "f.m.",
    aliases: [],
    explain: "Förmiddag.",
  },
  {
    term: "e.m.",
    aliases: [],
    explain: "Eftermiddag.",
  },
  {
    term: "ffa",
    aliases: ["f.f.a."],
    explain: "Framför allt.",
  },
  {
    term: "jfr",
    aliases: [],
    explain: "Jämför.",
  },
  {
    term: "ref",
    aliases: [],
    explain: "Referens. Vid ett provsvar är det spannet som svaret jämförs med. Annars en hänvisning till något annat.",
  },
  {
    term: "åb",
    aliases: [],
    explain: "Återbesök: ett nytt besök för att följa upp.",
  },
  {
    term: "tel",
    aliases: [],
    explain: "Telefon.",
  },
  {
    term: "info.",
    aliases: [],
    explain: "Information.",
  },
  {
    term: "rekv",
    aliases: [],
    explain: "Rekvirerat, alltså beställt, till exempel prover eller en undersökning.",
  },
  {
    term: "ssk",
    aliases: [],
    explain: "Sjuksköterska.",
  },
  {
    term: "usk",
    aliases: [],
    explain: "Undersköterska.",
  },
  {
    term: "läk",
    aliases: [],
    explain: "Läkare.",
  },
  {
    term: "UL",
    aliases: [],
    explain: "Ultraljud: ljudvågor ger bilder av kroppens inre. Ingen strålning.",
  },
  {
    term: "pt",
    aliases: [],
    explain: "Patient, alltså den som får vård.",
  },
  {
    term: "vc",
    aliases: [],
    explain: "Vårdcentral.",
  },
  {
    term: "LMA",
    aliases: [],
    explain: "Larynxmask: en mask i svalget som håller luftvägen öppen under narkos. Kan också betyda LMA-kort, ett kort för asylsökande.",
  },
  {
    term: "IVA",
    aliases: [],
    explain: "Intensivvårdsavdelning: en avdelning med noggrann övervakning och vård dygnet runt.",
  },
  {
    term: "IMA",
    aliases: [],
    explain: "Kan betyda intermediärvårdsavdelning. I en operationsberättelse kan det betyda en pulsåder i bröstkorgen, som vid bypass, eller en till tarmen.",
  },
  {
    term: "OP",
    aliases: [],
    explain: "Operation, eller operationsavdelningen.",
  },
  {
    term: "EDA",
    aliases: [],
    explain: "Epiduralbedövning: smärtlindring som ges genom en tunn slang i ryggen.",
  },
  {
    term: "PCA",
    aliases: [],
    explain: "Smärtpump där personen själv trycker fram smärtstillande. I röntgensvar kan det i stället betyda en pulsåder i hjärnan.",
  },
  {
    term: "PEG",
    aliases: [],
    explain: "En tunn slang genom bukväggen direkt in i magsäcken, för näring och läkemedel.",
  },
  {
    term: "PEJ",
    aliases: [],
    explain: "En tunn slang genom bukväggen in i tunntarmen, för näring och läkemedel.",
  },
  {
    term: "TPN",
    aliases: [],
    explain: "Total parenteral nutrition: all näring ges direkt i blodet genom en ven.",
  },
  {
    term: "PN",
    aliases: [],
    explain: "Parenteral nutrition: näring som ges direkt i blodet genom en ven.",
  },
  {
    term: "NGS",
    aliases: [],
    explain: "Nasogastrisk sond: en tunn slang genom näsan ner i magsäcken. Vid gentester kan det i stället betyda en metod att läsa arvsmassan.",
  },
  {
    term: "TURP",
    aliases: ["TUR-P"],
    explain: "Transuretral resektion av prostata: en operation genom urinröret där en del av prostatan tas bort.",
  },
  {
    term: "TURB",
    aliases: ["TUR-B", "TURBT"],
    explain: "Transuretral resektion av urinblåsan: en operation genom urinröret där vävnad tas bort från blåsans insida.",
  },
  {
    term: "PSA",
    aliases: [],
    explain: "Prostataspecifikt antigen: ett ämne från prostatan som mäts i blodet.",
  },
  {
    term: "CRP",
    aliases: ["P-CRP"],
    explain: "C-reaktivt protein: ett ämne i blodet som stiger vid inflammation och infektion.",
  },
  {
    term: "Hb",
    aliases: ["B-Hb"],
    explain: "Hemoglobin, blodvärdet: det ämne i de röda blodkropparna som bär syre.",
  },
  {
    term: "LPK",
    aliases: ["B-LPK"],
    explain: "Leukocyter: antalet vita blodkroppar, en del av kroppens immunförsvar.",
  },
  {
    term: "TPK",
    aliases: ["B-TPK"],
    explain: "Trombocyter: antalet blodplättar, som hjälper blodet att levra sig.",
  },
  {
    term: "SR",
    aliases: [],
    explain: "Kan betyda sänkningsreaktion, sänkan, ett blodprov vid inflammation. På EKG betyder det sinusrytm: slagen startar i sinusknutan.",
  },
  {
    term: "Na",
    aliases: ["P-Na"],
    explain: "Natrium, ett salt i blodet. Mäts i ett blodprov.",
  },
  {
    term: "P-K",
    aliases: [],
    explain: "Kalium i blodet, ett salt som bland annat hjärtat och musklerna behöver.",
  },
  {
    term: "Mg",
    aliases: [],
    explain: "Kan betyda milligram, en tusendels gram. I ett blodprov betyder det magnesium.",
  },
  {
    term: "Fe",
    aliases: [],
    explain: "Järn. Mäts i ett blodprov.",
  },
  {
    term: "TIBC",
    aliases: [],
    explain: "Total järnbindande förmåga: hur mycket järn blodet kan bära. Mäts i ett blodprov.",
  },
  {
    term: "TSH",
    aliases: [],
    explain: "Tyreoideastimulerande hormon: ett hormon från hypofysen som styr sköldkörteln. Mäts i blodet.",
  },
  {
    term: "fT4",
    aliases: [],
    explain: "Fritt tyroxin, ett hormon från sköldkörteln. Mäts i blodet.",
  },
  {
    term: "fT3",
    aliases: [],
    explain: "Fritt trijodtyronin, ett hormon från sköldkörteln. Mäts i blodet.",
  },
  {
    term: "T4",
    aliases: [],
    explain: "Tyroxin, ett hormon från sköldkörteln. Mäts i blodet.",
  },
  {
    term: "T3",
    aliases: [],
    explain: "Trijodtyronin, ett hormon från sköldkörteln. Mäts i blodet.",
  },
  {
    term: "HbA1c",
    aliases: [],
    explain: "Långtidssocker: ett blodprov som visar den genomsnittliga sockerhalten i blodet de senaste månaderna.",
  },
  {
    term: "B-Glukos",
    aliases: ["P-Glukos", "B-glukos"],
    explain: "Blodsocker: hur mycket socker det finns i blodet när provet tas.",
  },
  {
    term: "P-Krea",
    aliases: ["S-Krea", "Krea"],
    explain: "Kreatinin: ett ämne från musklerna som njurarna rensar bort. Visar hur njurarna arbetar.",
  },
  {
    term: "eGFR",
    aliases: [],
    explain: "Beräknad njurfunktion: hur mycket blod njurarna renar per minut, uträknat ur ett blodprov.",
  },
  {
    term: "GFR",
    aliases: [],
    explain: "Glomerulär filtration: hur mycket blod njurarna renar per minut.",
  },
  {
    term: "ALAT",
    aliases: [],
    explain: "Alaninaminotransferas: ett ämne i levercellerna. Mäts i blodet som ett leverprov.",
  },
  {
    term: "ASAT",
    aliases: [],
    explain: "Aspartataminotransferas: ett ämne i levern, hjärtat och musklerna. Mäts i blodet.",
  },
  {
    term: "ALP",
    aliases: [],
    explain: "Alkaliskt fosfatas: ett ämne från levern, gallvägarna och skelettet. Mäts i blodet.",
  },
  {
    term: "GT",
    aliases: ["GGT", "gamma-GT"],
    explain: "Gamma-GT: ett ämne från levern och gallvägarna. Mäts i blodet som ett leverprov.",
  },
  {
    term: "LD",
    aliases: ["LDH"],
    explain: "Laktatdehydrogenas: ett ämne som finns i nästan alla celler och kommer ut i blodet när celler skadas.",
  },
  {
    term: "CK",
    aliases: [],
    explain: "Kreatinkinas: ett ämne från musklerna. Mäts i blodet och stiger när muskler skadas eller ansträngs.",
  },
  {
    term: "CK-MB",
    aliases: [],
    explain: "En form av kreatinkinas som främst finns i hjärtmuskeln. Mäts i blodet.",
  },
  {
    term: "TnT",
    aliases: [],
    explain: "Troponin T: ett ämne från hjärtmuskeln. Mäts i blodet och stiger när hjärtmuskeln skadas.",
  },
  {
    term: "TnI",
    aliases: [],
    explain: "Troponin I: ett ämne från hjärtmuskeln. Mäts i blodet och stiger när hjärtmuskeln skadas.",
  },
  {
    term: "Trop",
    aliases: [],
    explain: "Troponin: ett ämne från hjärtmuskeln. Mäts i blodet och stiger när hjärtmuskeln skadas.",
  },
  {
    term: "NT-proBNP",
    aliases: ["proBNP", "pro-BNP", "Pro-BNP"],
    explain: "Ett ämne som hjärtat släpper ut i blodet när det får arbeta hårt. Mäts i ett blodprov.",
  },
  {
    term: "BNP",
    aliases: [],
    explain: "Ett ämne som hjärtat släpper ut i blodet när det får arbeta hårt. Mäts i ett blodprov.",
  },
  {
    term: "D-dimer",
    aliases: [],
    explain: "Ett ämne som bildas när en blodpropp löses upp. Mäts i blodet.",
  },
  {
    term: "INR",
    aliases: ["PK", "PK(INR)", "PK (INR)"],
    explain: "Protrombinkomplex: ett blodprov som visar hur snabbt blodet levrar sig. Följs vid behandling med vissa blodförtunnande läkemedel.",
  },
  {
    term: "APTT",
    aliases: [],
    explain: "Ett blodprov som visar hur snabbt blodet levrar sig.",
  },
  {
    term: "TT",
    aliases: [],
    explain: "Trombintid: ett blodprov som visar hur snabbt blodet levrar sig.",
  },
  {
    term: "B12",
    aliases: ["B-12"],
    explain: "Vitamin B12: ett vitamin som behövs för blodet och nerverna. Mäts i ett blodprov.",
  },
  {
    term: "Vit D",
    aliases: ["vit. D"],
    explain: "D-vitamin: ett vitamin som behövs för skelettet. Bildas i huden av solljus och finns i viss mat.",
  },
  {
    term: "25-OH-D",
    aliases: ["25-OH-vitamin D"],
    explain: "Ett blodprov som visar hur mycket D-vitamin kroppen har.",
  },
  {
    term: "PTH",
    aliases: [],
    explain: "Parathormon: ett hormon från bisköldkörtlarna som styr kalkhalten i blodet och skelettet.",
  },
  {
    term: "LDL",
    aliases: [],
    explain: "LDL-kolesterol: den del av blodfetterna som kan lagras i blodkärlens väggar.",
  },
  {
    term: "HDL",
    aliases: [],
    explain: "HDL-kolesterol: den del av blodfetterna som förs från blodkärlen tillbaka till levern.",
  },
  {
    term: "TG",
    aliases: [],
    explain: "Triglycerider: en sorts fett i blodet.",
  },
  {
    term: "U-sticka",
    aliases: [],
    explain: "Urinsticka: en remsa som doppas i urinen och visar bland annat socker, protein, blod och tecken på infektion.",
  },
  {
    term: "U-Odling",
    aliases: [],
    explain: "Urinodling: urinen odlas i labbet för att se om den innehåller bakterier, och i så fall vilka.",
  },
  {
    term: "U-alb",
    aliases: [],
    explain: "Albumin i urinen: ett protein som kan läcka ut i urinen när njurarna påverkas.",
  },
  {
    term: "U-Krea",
    aliases: [],
    explain: "Kreatinin i urinen. Används för att andra urinprov ska gå att jämföra.",
  },
  {
    term: "Alb/Krea",
    aliases: ["ACR", "U-Alb/Krea"],
    explain: "Kvoten mellan albumin och kreatinin i urinen: ett mått på hur mycket protein som läcker ut i urinen.",
  },
  {
    term: "U-Prot",
    aliases: [],
    explain: "Protein i urinen.",
  },
  {
    term: "UVI",
    aliases: [],
    explain: "Urinvägsinfektion: en infektion i urinblåsan eller urinvägarna.",
  },
  {
    term: "F-Hb",
    aliases: ["FOBT"],
    explain: "Ett prov på avföringen som letar efter blod som inte syns med blotta ögat.",
  },
  {
    term: "Calpro",
    aliases: ["Kalprotektin", "F-Calpro", "F-Kalprotektin"],
    explain: "Kalprotektin: ett ämne i avföringen som visar om det finns inflammation i tarmen.",
  },
  {
    term: "ANA",
    aliases: [],
    explain: "Antinukleära antikroppar: antikroppar mot cellernas kärnor. Mäts vid utredning av reumatiska sjukdomar.",
  },
  {
    term: "RF",
    aliases: [],
    explain: "Reumatoid faktor: en antikropp i blodet som mäts vid utredning av ledgångsreumatism.",
  },
  {
    term: "anti-CCP",
    aliases: [],
    explain: "Antikroppar mot CCP: ett blodprov som mäts vid utredning av ledgångsreumatism.",
  },
  {
    term: "dsDNA",
    aliases: ["anti-dsDNA"],
    explain: "Antikroppar mot kroppens eget DNA. Mäts vid utredning av den reumatiska sjukdomen SLE.",
  },
  {
    term: "ANCA",
    aliases: [],
    explain: "Antikroppar mot ämnen inuti vissa vita blodkroppar, neutrofiler. Mäts vid utredning av inflammation i blodkärlen.",
  },
  {
    term: "ASAT/ALAT",
    aliases: [],
    explain: "Står oftast för de två leverproverna ASAT och ALAT. Ibland betyder det kvoten mellan dem.",
  },
  {
    term: "pH",
    aliases: [],
    explain: "Surhetsgrad. I en blodgas visar det hur surt eller basiskt blodet är.",
  },
  {
    term: "pCO2",
    aliases: [],
    explain: "Trycket av koldioxid i blodet. Mäts i en blodgas och visar hur lungorna vädrar ut koldioxid.",
  },
  {
    term: "pO2",
    aliases: [],
    explain: "Trycket av syre i blodet. Mäts i en blodgas.",
  },
  {
    term: "HCO3",
    aliases: [],
    explain: "Bikarbonat: ett ämne i blodet som motverkar syra. Mäts i en blodgas.",
  },
  {
    term: "Laktat",
    aliases: ["laktat"],
    explain: "Mjölksyra i blodet. Bildas bland annat när kroppens celler får för lite syre.",
  },
  {
    term: "Hct",
    aliases: ["EVF"],
    explain: "Hematokrit, även kallat EVF: hur stor del av blodet som består av röda blodkroppar.",
  },
  {
    term: "MCV",
    aliases: [],
    explain: "Den genomsnittliga storleken på de röda blodkropparna.",
  },
  {
    term: "MCH",
    aliases: [],
    explain: "Den genomsnittliga mängden hemoglobin i varje röd blodkropp.",
  },
  {
    term: "MCHC",
    aliases: [],
    explain: "Hur tätt hemoglobinet är packat i de röda blodkropparna, i genomsnitt.",
  },
  {
    term: "RDW",
    aliases: [],
    explain: "Hur mycket de röda blodkropparna skiljer sig åt i storlek.",
  },
  {
    term: "EKG",
    aliases: [],
    explain: "Elektrokardiogram: hjärtats elektriska signaler registreras med elektroder på bröstet, armarna och benen.",
  },
  {
    term: "UKG",
    aliases: [],
    explain: "Ultraljud av hjärtat: visar hjärtats storlek, väggar och klaffar och hur det pumpar.",
  },
  {
    term: "CT",
    aliases: [],
    explain: "Datortomografi, skiktröntgen: röntgenbilder i tunna skikt genom kroppen. Kallas också DT.",
  },
  {
    term: "MRI",
    aliases: [],
    explain: "Magnetkameraundersökning: bilder av kroppens inre med magnetfält och radiovågor, utan röntgenstrålning.",
  },
  {
    term: "PET",
    aliases: [],
    explain: "En undersökning med ett svagt radioaktivt ämne som visar hur aktiva olika vävnader i kroppen är.",
  },
  {
    term: "PET-CT",
    aliases: ["PET/CT"],
    explain: "PET och datortomografi i samma undersökning: visar både hur vävnaderna ser ut och hur aktiva de är.",
  },
  {
    term: "SPECT",
    aliases: [],
    explain: "En bildundersökning med ett svagt radioaktivt ämne, till exempel för att se blodflödet i hjärtmuskeln.",
  },
  {
    term: "DXA",
    aliases: ["DEXA"],
    explain: "Bentäthetsmätning: en röntgenmätning av hur tätt skelettet är, oftast i höften och ländryggen.",
  },
  {
    term: "EEG",
    aliases: [],
    explain: "Elektroencefalografi: hjärnans elektriska aktivitet registreras med elektroder på huvudet.",
  },
  {
    term: "EMG",
    aliases: [],
    explain: "Elektromyografi: musklernas elektriska aktivitet mäts, ofta med en tunn nål i muskeln.",
  },
  {
    term: "ENeG",
    aliases: [],
    explain: "Elektroneurografi: en mätning av hur nerverna leder signaler.",
  },
  {
    term: "ENG",
    aliases: [],
    explain: "Kan betyda elektroneurografi, en mätning av hur nerverna leder signaler, eller en mätning av ögonrörelser vid yrsel.",
  },
  {
    term: "ERG",
    aliases: [],
    explain: "Elektroretinografi: en mätning av hur näthinnan i ögat svarar på ljus.",
  },
  {
    term: "VEP",
    aliases: [],
    explain: "Visuellt framkallade potentialer: en mätning av hur synintryck leds från ögonen till hjärnan.",
  },
  {
    term: "SEP",
    aliases: [],
    explain: "Framkallade potentialer från känseln: en mätning av hur känselsignaler leds från kroppen till hjärnan.",
  },
  {
    term: "LP",
    aliases: [],
    explain: "Lumbalpunktion: ryggvätska tas med en tunn nål i ländryggen och undersöks.",
  },
  {
    term: "BAEP",
    aliases: ["ABR"],
    explain: "En mätning av hur ljud leds från örat genom hörselnerven till hjärnstammen. Kallas också ABR.",
  },
  {
    term: "FEV1",
    aliases: [],
    explain: "Hur mycket luft som kan blåsas ut under första sekunden av en kraftig utandning. Mäts vid spirometri.",
  },
  {
    term: "FVC",
    aliases: [],
    explain: "Hur mycket luft som totalt kan blåsas ut efter ett djupt andetag. Mäts vid spirometri.",
  },
  {
    term: "PEF",
    aliases: [],
    explain: "Det högsta flödet vid en kraftig utandning. Mäts med en liten PEF-mätare.",
  },
  {
    term: "DLCO",
    aliases: [],
    explain: "Hur väl syre går över från lungorna till blodet. Mäts med ett särskilt andningstest.",
  },
  {
    term: "6MWT",
    aliases: [],
    explain: "Sex minuters gångtest: hur långt en person går på sex minuter. Visar ork och kondition.",
  },
  {
    term: "LTEKG",
    aliases: ["LT-EKG", "24h-EKG"],
    explain: "Långtids-EKG: hjärtats rytm registreras under ett eller flera dygn med en liten apparat som bärs på kroppen.",
  },
  {
    term: "24h-BT",
    aliases: [],
    explain: "Blodtryck som mäts automatiskt med jämna mellanrum under ett helt dygn.",
  },
  {
    term: "TTE",
    aliases: [],
    explain: "Ultraljud av hjärtat där mätstaven hålls mot bröstkorgen.",
  },
  {
    term: "TEE",
    aliases: [],
    explain: "Ultraljud av hjärtat där en tunn mätstav förs ner i matstrupen. Svalget bedövas, och ofta ges ett lätt lugnande medel.",
  },
  {
    term: "KAG",
    aliases: [],
    explain: "Kranskärlsröntgen: hjärtats kranskärl fylls med kontrastmedel via en tunn slang och röntgas.",
  },
  {
    term: "PCI",
    aliases: [],
    explain: "Ballongvidgning av ett trångt kranskärl, oftast med ett nätrör (stent) som håller kärlet öppet.",
  },
  {
    term: "PTCA",
    aliases: [],
    explain: "Ballongvidgning av ett trångt kranskärl via en tunn slang.",
  },
  {
    term: "CABG",
    aliases: [],
    explain: "Bypassoperation: nya blodkärl sys in förbi förträngningar i hjärtats kranskärl.",
  },
  {
    term: "ICD",
    aliases: [],
    explain: "Kan betyda en inopererad defibrillator, som kan ge hjärtat en elstöt vid vissa rytmrubbningar. Kan också betyda systemet för diagnoskoder.",
  },
  {
    term: "CRT",
    aliases: [],
    explain: "Kan betyda kapillär återfyllnadstid: hur fort färgen återkommer när huden tryckts. Kan också vara en pacemaker som får hjärtats båda kammare att slå i takt.",
  },
  {
    term: "EP",
    aliases: [],
    explain: "Elektrofysiologisk undersökning: hjärtats elektriska ledningar undersöks med tunna slangar via ljumsken.",
  },
  {
    term: "ECV",
    aliases: [],
    explain: "Kan betyda elkonvertering, en kort elstöt under sövning som ska ge hjärtat dess vanliga rytm. Vid graviditet: yttre vändning av fostret.",
  },
  {
    term: "DC",
    aliases: [],
    explain: "Likström. DC-konvertering är en kort elstöt under sövning som ska få hjärtat tillbaka till sin vanliga rytm.",
  },
];
