# Throwaway: checks that the closed patterns in the design never take the light from a patient's finding.
import re,json,sys
PLACE=r"(?:huvud\w*|bröstkorg\w*|thorax|bröst(?:et|ryggen)?|hjärt(?:at|infarkt\w*|svikt\w*)?|lung(?:a|an|or|orna|emboli\w*|inflammation\w*)|buk(?:en)?|mage(?:n)?|lever(?:n)?|njur(?:e|en|ar|arna)|(?:höger|vänster)\s+\w+|arm(?:en)?|axel(?:n)?|handled(?:en)?|höft(?:en|er)?|knä(?:t|et|na)?|fot(?:en)?|ben(?:et)?|underben(?:et)?|L[1-5]|rygg(?:en)?|ländrygg(?:en)?|hals(?:en)?|uterus|livmoder\w*|adnexa|ovarier|pankreas|mjälte|gallvägar|(?:ta)?hjärtavdelning\w*|\w*(?:avdelning|mottagning|klinik|konsult|enhet)(?:en)?)"
SYM=r"(?:smärta|smärtor|ömhet|svullnad|rodnad|värk|besvär|klåda|utslag|blödning|fraktur|luxation|andnöd|hosta|feber)"
KIN=r"(?:far|mor|pappa|mamma|bror|syster|syskon|son|dotter|farfar|farmor|morfar|mormor)"
EXC=re.compile(r"\b(?:utom|förutom|bortsett|undantag|men|dock|trots|fortsatt|fortfarande|nu|egen|eget|själv|patienten|pat)\b",re.I)
NORM=r"(?:ua|u\.a\.|utan anmärkning|normala?|normalt)"
def clauses(s): return [c.strip() for c in re.split(r"[;,]|\.\s|\.$|\bmen\b|\bdock\b",s) if c.strip()]
def about(sentence,clause):
    s=sentence.strip(); c=clause.strip(" .")
    if EXC.search(c) or re.search(r"\b(?:utom|förutom|bortsett|undantag)\b",s,re.I): return "self"
    if re.fullmatch(rf"(?:Hereditet|Ärftlighet|Släktanamnes):?\s+(?:för|av|avseende|med)\s+[\w ]+?(?:\s*\([^)]*)?",c,re.I) and not EXC.search(c): return "relative"
    if re.fullmatch(rf"{KIN}\s+(?:hade|har haft|fick|dog av|opererad\w*)\s+[\w ]+",c,re.I): return "relative"
    if re.fullmatch(rf"(?:ingen|inget|inga)\s+(?:tecken på\s+)?{SYM}(?:\s+(?:i|över|på|vid|från)\s+{PLACE})?",c,re.I): return "negated"
    if re.fullmatch(rf"{PLACE}(?:\s+och\s+{PLACE})*\s*:?\s*{NORM}",c,re.I): return "normal"
    if re.fullmatch(r"Buk(?:en)?:?\s+mjuk(?:\s+och\s+oöm)?",s.split(",")[0].strip(" ."),re.I) and re.fullmatch(r"Buk(?:en)?:?\s+mjuk(?:,|\s+och)\s+oöm\.?",s,re.I): return "normal"
    return "self"
def care_unit(word): return re.fullmatch(r"(?:hjärt|lung|njur|hud|ögon|bröst|buk|hand|rygg)(?:avdelning|mottagning|klinik|konsult|enhet)(?:en)?",word,re.I) is not None
MUST_SELF=["Kan inte lyfta vänster arm.","Ingen puls i höger fot.","Det går inte att utesluta fraktur i höger handled.","Smärtan sitter inte i knät utan i höften.","Ingen ömhet utom över L1.","Går utan stöd och har ont i höften.","Hade inte ont i bröstet förrän i dag.","Fortsatt smärta i höger knä trots normal röntgen.","Vänster knä är varmare än normalt.","Oöm knöl i vänster bröst.","Föll hos dottern och slog i höger höft.","Tryck över bröstet sedan mamma dog.","Tidigare sjukdomar: Egen hjärtinfarkt 2019.","Tumören i höger lunga oförändrad trots behandling.","Lever, pankreas och njurar utan anmärkning förutom cystisk förändring 12 mm i vänster njure.","Ingen känsel i vänster fot.","Ingen rörlighet i höger arm.","Inga reflexer i benet."]
MUST_OFF={"Hereditet för hjärtinfarkt (far, 61 år).":"relative","Far fick hjärtinfarkt vid 61 års ålder.":"relative","Ingen smärta i bröstet.":"negated","Ingen ömhet i buken.":"negated","Buk: mjuk, oöm.":"normal","Lungor utan anmärkning.":"normal","Buk: ua.":"normal"}
bad=0
for s in MUST_SELF:
    got={about(s,c) for c in clauses(s)}|{about(s,s)}
    if got!={"self"}: bad+=1; print("HIDES",s,got)
for s,w in MUST_OFF.items():
    got=[about(s,c) for c in clauses(s)]+[about(s,s)]
    print("ok " if w in got else "lit",w,"|",s)
mixed="Hereditet för hjärtinfarkt, nu tryckande smärta i bröstet."
print("mixed",[(c,about(mixed,c)) for c in clauses(mixed)])
print("care",care_unit("hjärtavdelning"),care_unit("lungemboli"))
print("hidden findings:",bad,"of",len(MUST_SELF))
E='EVIDENCE/'
N={n['id']:n['text'] for n in json.load(open(E+'blind-notes.json'))}
hid=0;off={};tot=0
for a in json.load(open(E+'haiku-answers.json')):
    for f in a['findings']:
        tot+=1
        g=about(f['quote'],f['quote'])
        if g!='self':
            off[f['about']]=off.get(f['about'],0)+1
            if f['about']=='patienten': hid+=1; print('HIDES set A',f['quote'])
print('set A quotes',tot,'taken off by label:',off,'patient findings hidden:',hid)
