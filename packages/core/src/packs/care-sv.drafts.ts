// Only type imports from the model: tools load this file with plain Node,
// which cannot resolve an extensionless value import.
import type { GlossaryDraft } from "../model";

// Words from the care system itself: how care is organised, paid for and
// written down. Unreviewed drafts written by a model in plain Swedish; each is
// anchored to an open source in care-sv.ledger.json, which the founder checks
// with the source sheet. Fees and day counts never go in the text. The
// The Arabic and Spanish translations are unreviewed drafts too: a volunteer
// who speaks the language checks each one. The glossary content is licensed
// CC BY-SA 4.0.
export const careSvDrafts: readonly GlossaryDraft[] = [
  {
    term: "remiss",
    aliases: ["remissen", "remisser", "remisserna", "remissens"],
    explain: "En begäran från vården till en annan mottagning om att ta emot en patient eller göra en undersökning.",
    translations: { ar: "طلب من الرعاية الصحية إلى عيادة أخرى لاستقبال مريض أو إجراء فحص.", es: "Una solicitud de atención médica a otra práctica para recibir a un paciente o realizar un examen." },
  },
  {
    term: "egenremiss",
    aliases: ["egenremissen", "egenremisser", "egen vårdbegäran"],
    explain: "En begäran om vård som du skriver själv till en mottagning, utan remiss från vården. Kallas också egen vårdbegäran.",
    translations: { ar: "طلب رعاية تكتبه بنفسك إلى مكتب الاستقبال، دون إحالة من الرعاية. ويسمى أيضًا طلب العناية الشخصية.", es: "Una solicitud de atención que usted mismo redactará en recepción, sin derivación de la atención. También llamada solicitud de atención personal." },
  },
  {
    term: "epikris",
    aliases: ["epikrisen", "epikriser"],
    explain: "En sammanfattning av en vårdperiod, ofta skriven när någon lämnar sjukhuset. Den beskriver vad som gjordes och vad som händer sedan.",
    translations: { ar: "ملخص لفترة الرعاية، يُكتب غالبًا عندما يغادر الشخص المستشفى. ويصف ما تم وما سيحدث بعد ذلك.", es: "Un resumen de un período de atención, a menudo escrito cuando alguien sale del hospital. Describe lo que se hizo y lo que sucede después." },
  },
  {
    term: "återbesök",
    aliases: ["återbesöket", "återbesöken"],
    explain: "Ett nytt besök på samma mottagning, som hänger ihop med ett tidigare besök eller en tidigare vårdperiod.",
    translations: { ar: "زيارة جديدة لنفس الاستقبال تكون مرتبطة بزيارة سابقة أو بفترة رعاية سابقة.", es: "Una nueva visita a la misma recepción, que está relacionada con una visita anterior o un período de atención anterior." },
  },
  {
    term: "vårdcentral",
    aliases: ["vårdcentralen", "vårdcentraler", "vårdcentralens"],
    explain: "En mottagning i primärvården, dit man oftast vänder sig först med besvär som inte är akuta.",
    translations: { ar: "حفل استقبال في الرعاية الأولية، حيث يتم عادةً تقديم الشكاوى غير العاجلة أولاً.", es: "Una recepción en atención primaria, donde se suele acudir primero con quejas que no son urgentes." },
  },
  {
    term: "sjukskrivning",
    aliases: ["sjukskrivningen", "sjukskrivningar", "sjukskriven", "sjukskrivs"],
    explain: "När en läkare intygar att en sjukdom eller skada sätter ned förmågan att arbeta, så att man kan få ersättning under tiden.",
    translations: { ar: "عندما يشهد الطبيب أن المرض أو الإصابة تقلل من القدرة على العمل، بحيث يمكنك الحصول على تعويض في هذه الأثناء.", es: "Cuando un médico certifica que una enfermedad o lesión reduce la capacidad para trabajar, para que puedas recibir una compensación mientras tanto." },
  },
  {
    term: "läkarintyg",
    aliases: ["läkarintyget", "läkarintygen"],
    explain: "Ett intyg som en läkare skriver, till exempel till Försäkringskassan om hur en sjukdom påverkar förmågan att arbeta.",
    translations: { ar: "شهادة يكتبها الطبيب، على سبيل المثال، إلى وكالة التأمين الاجتماعي، حول كيفية تأثير المرض على القدرة على العمل.", es: "Un certificado que redacta un médico, por ejemplo a la Seguridad Social, sobre cómo una enfermedad afecta a la capacidad para trabajar." },
  },
  {
    term: "provsvar",
    aliases: ["provsvaret", "provsvaren"],
    explain: "Resultatet av ett prov, till exempel ett blodprov. Provsvar skrivs in i journalen.",
    translations: { ar: "نتيجة الاختبار، على سبيل المثال فحص الدم. يتم إدخال إجابات الاختبار في المجلة.", es: "El resultado de una prueba, por ejemplo un análisis de sangre. Las respuestas de las pruebas se ingresan en el diario." },
  },
  {
    term: "vårdgaranti",
    aliases: ["vårdgarantin"],
    explain: "Regionens löfte enligt lag om att du inom en viss tid får kontakt med vården, en bedömning, ett besök eller planerad vård.",
    translations: { ar: "وعد المنطقة بموجب القانون بأنك ستتصل خلال فترة زمنية معينة للحصول على الرعاية أو التقييم أو الزيارة أو الرعاية المخطط لها.", es: "La promesa de la región por ley de que dentro de un tiempo determinado usted se pondrá en contacto para recibir atención, una evaluación, una visita o una atención planificada." },
  },
  {
    term: "högkostnadsskydd",
    aliases: ["högkostnadsskyddet"],
    explain: "Ett tak för vad du själv betalar för öppenvård eller läkemedel under tolv månader. När taket är nått betalar du inget mer för det som ingår.",
    translations: { ar: "الحد الأقصى لما تدفعه بنفسك مقابل رعاية المرضى الخارجيين أو الدواء خلال اثني عشر شهرًا. عندما يتم الوصول إلى السقف، فإنك لا تدفع شيئًا أكثر مقابل ما تم تضمينه.", es: "Un límite máximo para lo que usted mismo paga por atención ambulatoria o medicamentos durante doce meses. Cuando se alcanza el límite máximo, no pagas nada más por lo que está incluido." },
  },
  {
    term: "frikort",
    aliases: ["frikortet"],
    explain: "Ett bevis på att du har nått taket i högkostnadsskyddet, så att vissa vårdbesök eller läkemedel är gratis resten av perioden.",
    translations: { ar: "دليل على وصولك إلى الحد الأقصى لتغطية التكلفة العالية، بحيث تكون بعض زيارات الرعاية الصحية أو الأدوية مجانية لبقية الفترة.", es: "Una prueba de que has alcanzado el límite máximo de la cobertura de alto coste, de modo que determinadas visitas sanitarias o medicamentos son gratuitos durante el resto del período." },
  },
  {
    term: "patientavgift",
    aliases: ["patientavgiften", "patientavgifter", "patientavgifterna", "egenavgift", "egenavgiften"],
    explain: "Det du själv betalar för ett vårdbesök eller för läkemedel. Resten betalas oftast av regionen.",
    translations: { ar: "ما تدفعه بنفسك مقابل زيارة الرعاية الصحية أو الدواء. وعادة ما يتم دفع الباقي من قبل المنطقة.", es: "Lo que usted mismo paga por una visita médica o por un medicamento. El resto lo suele pagar la región." },
  },
  {
    term: "slutenvård",
    aliases: ["slutenvården", "sluten vård", "den slutna vården"],
    explain: "Vård när patienten är inlagd på sjukhus och har en vårdplats dygnet runt.",
    translations: { ar: "الرعاية عند دخول المريض إلى المستشفى ويوجد مكان للعناية به على مدار الساعة.", es: "Atención cuando el paciente se encuentra hospitalizado y dispone de un lugar de atención las 24 horas." },
  },
  {
    term: "öppenvård",
    aliases: ["öppenvården", "öppen vård", "den öppna vården"],
    explain: "Vård där patienten går hem samma dag, till exempel ett besök på en mottagning.",
    translations: { ar: "الرعاية حيث يعود المريض إلى المنزل في نفس اليوم، على سبيل المثال زيارة العيادة.", es: "Atención donde el paciente regresa a casa el mismo día, por ejemplo una visita a una clínica." },
  },
  {
    term: "utskrivning",
    aliases: ["utskrivningen", "utskrivningar"],
    explain: "Oftast att en vårdperiod på sjukhus avslutas och patienten lämnar sin vårdplats. Kan också betyda att ett läkemedel skrivs ut.",
    translations: { ar: "في أغلب الأحيان، تنتهي فترة الرعاية في المستشفى ويغادر المريض مكان رعايته. يمكن أن يعني أيضًا أن الدواء موصوف.", es: "En la mayoría de los casos, finaliza un período de atención en el hospital y el paciente abandona su lugar de atención. También puede significar que se prescribe un medicamento." },
  },
  {
    term: "Försäkringskassan",
    aliases: ["Försäkringskassans"],
    explain: "Den statliga myndighet som beslutar om och betalar ut ersättningar, till exempel sjukpenning när någon är sjukskriven.",
    translations: { ar: "السلطة الحكومية التي تقرر المزايا وتدفعها، على سبيل المثال الأجر المرضي عندما يكون شخص ما في إجازة مرضية.", es: "La autoridad gubernamental que decide y paga las prestaciones, por ejemplo, la paga por enfermedad cuando alguien está de baja por enfermedad." },
  },
  {
    term: "ny medicinsk bedömning",
    aliases: ["förnyad medicinsk bedömning", "nya medicinska bedömningen"],
    explain: "En bedömning av en annan läkare, inom eller utanför den egna regionen. Patientlagen ger den möjligheten vid svåra sjukdomar och skador.",
    translations: { ar: "تقييم من قبل طبيب آخر، داخل أو خارج المنطقة الخاصة به. وينص قانون المريض على هذا الخيار في حالة الأمراض والإصابات الخطيرة.", es: "Una valoración por otro médico, dentro o fuera de la propia región. La Ley del Paciente ofrece esta opción en caso de enfermedades y lesiones graves." },
  },
  {
    term: "vårdplan",
    aliases: ["vårdplanen", "vårdplaner", "vårdplanerna"],
    explain: "En plan för en patients vård, som beskriver vad som ska göras och av vem.",
    translations: { ar: "خطة لرعاية المريض تصف ما سيتم القيام به ومن سيقوم به.", es: "Un plan para la atención de un paciente, que describe qué se hará y quién lo hará." },
  },
  {
    term: "journalanteckning",
    aliases: ["journalanteckningen", "journalanteckningar", "journalanteckningarna"],
    explain: "Det vårdpersonal skriver i journalen om en kontakt med patienten, till exempel ett besök eller ett samtal.",
    translations: { ar: "يكتب طاقم الرعاية في السجل الطبي عن اتصال مع المريض، على سبيل المثال زيارة أو محادثة.", es: "El personal sanitario anota en la historia clínica sobre un contacto con el paciente, por ejemplo una visita o una conversación." },
  },
];
