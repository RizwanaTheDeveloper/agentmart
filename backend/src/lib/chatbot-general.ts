// General questions for Airaa, the iSmart Realty assistant (chatbot.ts): small talk, real-estate terms, a home-loan EMI
// calculator and land-area conversions, in English, Telugu and Hindi. Still rule-based: no AI service, no API key.
// Messages arrive already normalized to English words by botNormalize (chatbot-lang.ts).
// Answers are general information, not legal or financial advice. Machine-assisted translation: have a native speaker review it.
import { botMoney, type BotLang } from './chatbot-lang';

type BotText = Record<BotLang, string>;
// A key matches whole words; a two-word key counts double.
export type BotTopic = { id: string; keys: string[]; text: BotText };

// "What documents should I verify before buying?" gets a step-by-step checklist: the papers every purchase needs, then the ones for
// the kind of property asked about (all three kinds when none is named), the red flags, and where to get help.
const botChecklistText: Record<'intro' | 'core' | 'plot' | 'flat' | 'house' | 'flags' | 'tip' | 'app', BotText> = {
  intro: {
    en: 'Here are the documents to verify before you buy, and why each one matters:',
    te: 'కొనే ముందు చూడాల్సిన పత్రాలు, ఒక్కొక్కటి ఎందుకు ముఖ్యమో:',
    hi: 'खरीदने से पहले जाँचने वाले दस्तावेज़, और हर एक क्यों ज़रूरी है:',
  },
  core: {
    en: '1. Title deed and link documents: the seller\'s registered sale deed and the earlier deeds for about 30 years. They prove the seller owns it and the chain of owners is unbroken. Get certified copies at the Sub-Registrar office.\n2. Encumbrance Certificate (EC) for the same 30 years: shows any registered loan, mortgage or earlier sale. Free on the state registration website (IGRS AP or Telangana Registration).\n3. Revenue records: patta or pattadar passbook, 1B and Adangal (AP) or Pahani and Dharani (Telangana). The owner\'s name and survey number must match the deed.\n4. Property tax receipts and mutation: the latest tax paid in the seller\'s name, with no dues.\n5. Seller\'s identity: Aadhaar and PAN that match the deed. If someone signs for the owner, a registered GPA; for family property, the consent of all legal heirs.',
    te: '1. టైటిల్ డీడ్, లింక్ డాక్యుమెంట్లు: అమ్మకందారు రిజిస్టర్డ్ సేల్ డీడ్, సుమారు 30 ఏళ్ల పాత దస్తావేజులు. అమ్మకందారే యజమాని అని, యజమానుల గొలుసు తెగలేదని ఇవి నిరూపిస్తాయి. సర్టిఫైడ్ కాపీలు సబ్-రిజిస్ట్రార్ ఆఫీసులో తీసుకోండి.\n2. అదే 30 ఏళ్లకు ఎన్‌కంబ్రెన్స్ సర్టిఫికేట్ (ఈసీ): రిజిస్టర్ అయిన రుణం, తనఖా లేదా ముందటి అమ్మకం ఉంటే చూపిస్తుంది. రాష్ట్ర రిజిస్ట్రేషన్ వెబ్‌సైట్‌లో (IGRS AP లేదా తెలంగాణ రిజిస్ట్రేషన్) ఉచితం.\n3. రెవెన్యూ రికార్డులు: పట్టా లేదా పట్టాదార్ పాస్‌బుక్, 1B, అడంగల్ (AP) లేదా పహాణీ, ధరణి (తెలంగాణ). యజమాని పేరు, సర్వే నంబర్ దస్తావేజుతో సరిపోలాలి.\n4. ఆస్తి పన్ను రసీదులు, మ్యుటేషన్: అమ్మకందారు పేరుపై తాజా పన్ను కట్టి ఉండాలి, బకాయిలు ఉండకూడదు.\n5. అమ్మకందారు గుర్తింపు: దస్తావేజుతో సరిపోలే ఆధార్, పాన్. యజమాని తరఫున వేరెవరైనా సంతకం చేస్తే రిజిస్టర్డ్ GPA; కుటుంబ ఆస్తి అయితే వారసులందరి అంగీకారం.',
    hi: '1. टाइटल डीड और लिंक डॉक्यूमेंट: विक्रेता की रजिस्टर्ड सेल डीड और लगभग 30 साल के पुराने दस्तावेज़। इनसे साबित होता है कि विक्रेता ही मालिक है और मालिकों की कड़ी टूटी नहीं है। प्रमाणित प्रतियाँ सब-रजिस्ट्रार ऑफिस से लें।\n2. उन्हीं 30 साल का एन्कम्ब्रेंस सर्टिफिकेट (ईसी): कोई रजिस्टर्ड कर्ज़, गिरवी या पिछली बिक्री दिखाता है। राज्य की रजिस्ट्रेशन वेबसाइट (IGRS AP या तेलंगाना रजिस्ट्रेशन) पर मुफ़्त।\n3. राजस्व रिकॉर्ड: पट्टा या पट्टादार पासबुक, 1B और अडंगल (AP) या पहाणी और धरणी (तेलंगाना)। मालिक का नाम और सर्वे नंबर डीड से मिलना चाहिए।\n4. प्रॉपर्टी टैक्स रसीदें और दाखिल-खारिज: विक्रेता के नाम पर ताज़ा टैक्स भरा हो, कोई बकाया न हो।\n5. विक्रेता की पहचान: डीड से मिलते आधार और पैन। अगर मालिक की ओर से कोई और हस्ताक्षर करे तो रजिस्टर्ड GPA; पारिवारिक प्रॉपर्टी हो तो सभी कानूनी वारिसों की सहमति।',
  },
  plot: {
    en: 'For a plot or land:\n• Layout approval (DTCP, HMDA, CRDA or VMRDA) with an LP number, or LRS proof if it was regularised\n• Survey sketch (FMB), and the boundaries checked on the ground\n• NALA conversion if it was farmland: a house cannot be built on agricultural land without it\n• Not on the restricted land list (Section 22A in AP, the prohibited list in Telangana)',
    te: 'ప్లాట్ లేదా భూమికి:\n• LP నంబర్‌తో లేఅవుట్ అనుమతి (DTCP, HMDA, CRDA లేదా VMRDA), లేదా క్రమబద్ధీకరిస్తే LRS రుజువు\n• సర్వే స్కెచ్ (FMB), భూమిపై సరిహద్దుల పరిశీలన\n• వ్యవసాయ భూమి అయితే NALA మార్పిడి: అది లేకుండా వ్యవసాయ భూమిలో ఇల్లు కట్టలేరు\n• నిషేధిత భూముల జాబితాలో లేకపోవడం (AP లో సెక్షన్ 22A, తెలంగాణలో నిషేధిత జాబితా)',
    hi: 'प्लॉट या ज़मीन के लिए:\n• LP नंबर के साथ लेआउट मंज़ूरी (DTCP, HMDA, CRDA या VMRDA), या नियमित हुआ हो तो LRS का प्रमाण\n• सर्वे नक्शा (FMB), और ज़मीन पर सीमाओं की जाँच\n• खेती की ज़मीन रही हो तो NALA रूपांतरण: इसके बिना कृषि भूमि पर घर नहीं बन सकता\n• प्रतिबंधित ज़मीन की सूची में न हो (AP में धारा 22A, तेलंगाना में निषिद्ध सूची)',
  },
  flat: {
    en: 'For a flat or a new project:\n• RERA registration of the project\n• Sanctioned building plan, and the Occupancy Certificate (OC) for a finished building\n• UDS (your share of the land) written in the sale deed\n• The builder\'s agreement of sale; for a resale flat, the society or association NOC',
    te: 'ఫ్లాట్ లేదా కొత్త ప్రాజెక్టుకు:\n• ప్రాజెక్టు రెరా రిజిస్ట్రేషన్\n• మంజూరైన బిల్డింగ్ ప్లాన్, పూర్తైన భవనానికి ఆక్యుపెన్సీ సర్టిఫికేట్ (OC)\n• సేల్ డీడ్‌లో UDS (భూమిలో మీ వాటా) రాసి ఉండాలి\n• బిల్డర్ అగ్రిమెంట్ ఆఫ్ సేల్; రీసేల్ ఫ్లాట్ అయితే సొసైటీ లేదా అసోసియేషన్ NOC',
    hi: 'फ़्लैट या नए प्रोजेक्ट के लिए:\n• प्रोजेक्ट का रेरा रजिस्ट्रेशन\n• स्वीकृत बिल्डिंग प्लान, और तैयार इमारत का ऑक्यूपेंसी सर्टिफिकेट (OC)\n• सेल डीड में UDS (ज़मीन में आपका हिस्सा) लिखा हो\n• बिल्डर का एग्रीमेंट ऑफ़ सेल; रीसेल फ़्लैट हो तो सोसाइटी या एसोसिएशन की NOC',
  },
  house: {
    en: 'For an independent house:\n• Sanctioned building plan, and the OC or completion certificate\n• Electricity, water and tax bills in the seller\'s name\n• The built area matches the plan (extra floors may need BRS)',
    te: 'ఇండిపెండెంట్ ఇంటికి:\n• మంజూరైన బిల్డింగ్ ప్లాన్, OC లేదా కంప్లీషన్ సర్టిఫికేట్\n• అమ్మకందారు పేరుపై కరెంటు, నీటి, పన్ను బిల్లులు\n• కట్టిన విస్తీర్ణం ప్లాన్‌తో సరిపోలాలి (అదనపు అంతస్తులకు BRS అవసరం కావచ్చు)',
    hi: 'स्वतंत्र मकान के लिए:\n• स्वीकृत बिल्डिंग प्लान, और OC या कंप्लीशन सर्टिफिकेट\n• विक्रेता के नाम पर बिजली, पानी और टैक्स के बिल\n• बना हुआ क्षेत्र नक्शे से मेल खाए (अतिरिक्त मंज़िलों के लिए BRS लग सकता है)',
  },
  flags: {
    en: 'Red flags: a price far below the market, a seller in a hurry for cash, only a GPA or an unregistered agreement, a different name in the revenue records, or an unapproved layout.',
    te: 'జాగ్రత్త సంకేతాలు: మార్కెట్ కంటే చాలా తక్కువ ధర, నగదు కోసం తొందరపెట్టే అమ్మకందారు, కేవలం GPA లేదా రిజిస్టర్ కాని ఒప్పందం, రెవెన్యూ రికార్డుల్లో వేరే పేరు, అనుమతి లేని లేఅవుట్.',
    hi: 'ख़तरे के संकेत: बाज़ार से बहुत कम कीमत, नकद के लिए जल्दी करता विक्रेता, सिर्फ़ GPA या बिना रजिस्ट्री का एग्रीमेंट, राजस्व रिकॉर्ड में अलग नाम, या बिना मंज़ूरी का लेआउट।',
  },
  tip: {
    en: 'A property lawyer can verify all of this for a modest fee. This is general information, not legal advice.',
    te: 'ఆస్తి న్యాయవాది తక్కువ ఫీజుతో వీటన్నిటినీ పరిశీలించగలరు. ఇది సాధారణ సమాచారం మాత్రమే, న్యాయ సలహా కాదు.',
    hi: 'प्रॉपर्टी वकील थोड़ी फ़ीस में यह सब जाँच सकता है। यह सामान्य जानकारी है, कानूनी सलाह नहीं।',
  },
  app: {
    en: 'In this app, tap "Check risks" under a property to see its RERA, restricted-land and land-record checks.',
    te: 'ఈ యాప్‌లో ఆస్తి కింద "Check risks" నొక్కితే దాని రెరా, నిషేధిత భూమి, భూ రికార్డు తనిఖీలు కనిపిస్తాయి.',
    hi: 'इस ऐप में प्रॉपर्टी के नीचे "Check risks" दबाकर उसका रेरा, प्रतिबंधित ज़मीन और भूमि रिकॉर्ड जाँच देखें।',
  },
};

export function botChecklist(type: string | undefined, lang: BotLang, role: 'buyer' | 'seller' = 'buyer') {
  const c = botChecklistText;
  const kinds = type === 'Plot' || type === 'Farm land' ? [c.plot] : type === 'Apartment' ? [c.flat] : type === 'House' ? [c.house] : [c.plot, c.flat, c.house];
  return [c.intro, c.core, ...kinds, c.flags, c.tip, ...(role === 'buyer' ? [c.app] : [])].map(part => part[lang]).join('\n\n');
}

export const botTopics: BotTopic[] = [
  { id: 'ec', keys: ['ec', 'encumbrance', 'encumbrance certificate'], text: {
    en: 'An Encumbrance Certificate (EC) lists the registered transactions on a property, such as sales, gifts and mortgages, over a chosen period. It shows whether the property is free of registered loans or claims. Get it from the Sub-Registrar office or the state registration website, ideally for the last 30 years. In this app, open a property and tap "Get the Encumbrance Certificate".',
    te: 'ఎన్‌కంబ్రెన్స్ సర్టిఫికేట్ (ఈసీ) ఒక ఆస్తిపై ఎంచుకున్న కాలంలో జరిగిన రిజిస్టర్డ్ లావాదేవీలను (అమ్మకాలు, దానాలు, తనఖాలు) చూపిస్తుంది. ఆస్తిపై రిజిస్టర్ అయిన రుణాలు లేదా హక్కులు లేవో తెలుసుకోవచ్చు. సబ్-రిజిస్ట్రార్ ఆఫీసు లేదా రాష్ట్ర రిజిస్ట్రేషన్ వెబ్‌సైట్ నుండి, వీలైతే గత 30 ఏళ్లకు తీసుకోండి. ఈ యాప్‌లో ఆస్తిని తెరిచి ఈసీ బటన్ నొక్కండి.',
    hi: 'एन्कम्ब्रेंस सर्टिफिकेट (ईसी) किसी प्रॉपर्टी पर चुनी गई अवधि में हुए रजिस्टर्ड लेन-देन (बिक्री, दान, गिरवी) दिखाता है। इससे पता चलता है कि प्रॉपर्टी पर कोई रजिस्टर्ड कर्ज़ या दावा तो नहीं है। इसे सब-रजिस्ट्रार ऑफिस या राज्य की रजिस्ट्रेशन वेबसाइट से, हो सके तो पिछले 30 साल का लें। इस ऐप में प्रॉपर्टी खोलकर ईसी बटन दबाएँ।' } },
  { id: 'rera', keys: ['rera', 'real estate regulation', 'rera registration', 'rera number'], text: {
    en: 'RERA is the Real Estate (Regulation and Development) Act, 2016. Most new projects must be registered with the state RERA before they are advertised, and builders must keep 70% of buyers\' money in a separate account for that project. Check the project\'s RERA number on the state RERA website (AP RERA or TS RERA) before you book.',
    te: 'రెరా అంటే రియల్ ఎస్టేట్ (రెగ్యులేషన్ అండ్ డెవలప్‌మెంట్) చట్టం, 2016. చాలా కొత్త ప్రాజెక్టులు ప్రకటించే ముందు రాష్ట్ర రెరాలో రిజిస్టర్ కావాలి, బిల్డర్లు కొనుగోలుదారుల డబ్బులో 70% ఆ ప్రాజెక్టు కోసం ప్రత్యేక ఖాతాలో ఉంచాలి. బుక్ చేసే ముందు ప్రాజెక్టు రెరా నంబర్‌ను రాష్ట్ర రెరా వెబ్‌సైట్‌లో (AP RERA లేదా TS RERA) చూడండి.',
    hi: 'रेरा यानी रियल एस्टेट (रेगुलेशन एंड डेवलपमेंट) एक्ट, 2016। ज़्यादातर नए प्रोजेक्ट विज्ञापन से पहले राज्य रेरा में रजिस्टर होने चाहिए, और बिल्डर को खरीदारों के पैसे का 70% उस प्रोजेक्ट के अलग खाते में रखना होता है। बुकिंग से पहले प्रोजेक्ट का रेरा नंबर राज्य की रेरा वेबसाइट (AP RERA या TS RERA) पर जाँचें।' } },
  { id: 'approval', keys: ['dtcp', 'hmda', 'crda approval', 'vmrda', 'layout approval', 'approved layout', 'lp number', 'approval', 'approved', 'unapproved', 'plan approval', 'building approval'], text: {
    en: 'Plots should be in a layout approved by the planning authority, such as DTCP, HMDA, CRDA or VMRDA. An approved layout has a layout permit (LP) number, proper roads and space set aside for parks. Buildings need a sanctioned building plan from the municipality. Check the LP number on the authority\'s website, and avoid unapproved layouts: banks often will not lend on them.',
    te: 'ప్లాట్లు DTCP, HMDA, CRDA లేదా VMRDA వంటి ప్లానింగ్ సంస్థ ఆమోదించిన లేఅవుట్‌లో ఉండాలి. ఆమోదిత లేఅవుట్‌కు లేఅవుట్ పర్మిట్ (LP) నంబర్, సరైన రోడ్లు, పార్కుల కోసం స్థలం ఉంటాయి. భవనాలకు మున్సిపాలిటీ మంజూరు చేసిన బిల్డింగ్ ప్లాన్ కావాలి. LP నంబర్‌ను ఆ సంస్థ వెబ్‌సైట్‌లో చూడండి; అనుమతి లేని లేఅవుట్లకు బ్యాంకులు తరచుగా రుణం ఇవ్వవు.',
    hi: 'प्लॉट DTCP, HMDA, CRDA या VMRDA जैसी प्लानिंग अथॉरिटी से मंज़ूर लेआउट में होना चाहिए। मंज़ूर लेआउट का लेआउट परमिट (LP) नंबर होता है, सही सड़कें और पार्क के लिए जगह होती है। इमारतों के लिए नगरपालिका से स्वीकृत बिल्डिंग प्लान चाहिए। LP नंबर अथॉरिटी की वेबसाइट पर जाँचें; बिना मंज़ूरी वाले लेआउट पर बैंक अक्सर लोन नहीं देते।' } },
  { id: 'lrs', keys: ['lrs', 'brs', 'regularisation', 'regularization', 'regularise', 'regularize'], text: {
    en: 'LRS (Layout Regularisation Scheme) and BRS (Building Regularisation Scheme) let owners of plots in unapproved layouts, or of buildings that deviate from the plan, regularise them by paying a fee. They are open only when the state government announces them. A regularised plot is much easier to build on, sell or get a loan for.',
    te: 'LRS (లేఅవుట్ రెగ్యులరైజేషన్ స్కీమ్), BRS (బిల్డింగ్ రెగ్యులరైజేషన్ స్కీమ్) ద్వారా అనుమతి లేని లేఅవుట్లలోని ప్లాట్లు లేదా ప్లాన్‌కు భిన్నంగా కట్టిన భవనాలను ఫీజు చెల్లించి క్రమబద్ధీకరించుకోవచ్చు. రాష్ట్ర ప్రభుత్వం ప్రకటించినప్పుడు మాత్రమే ఇవి అందుబాటులో ఉంటాయి. క్రమబద్ధీకరించిన ప్లాట్‌పై ఇల్లు కట్టడం, అమ్మడం, రుణం పొందడం చాలా సులభం.',
    hi: 'LRS (लेआउट रेगुलराइज़ेशन स्कीम) और BRS (बिल्डिंग रेगुलराइज़ेशन स्कीम) से बिना मंज़ूरी वाले लेआउट के प्लॉट या नक्शे से हटकर बनी इमारतों को फ़ीस देकर नियमित कराया जा सकता है। ये तभी खुलती हैं जब राज्य सरकार इनकी घोषणा करे। नियमित प्लॉट पर घर बनाना, बेचना या लोन लेना बहुत आसान होता है।' } },
  { id: 'saledeed', keys: ['sale deed', 'title deed', 'deed', 'conveyance', 'link documents', 'link document', 'mother deed'], text: {
    en: 'The sale deed is the registered document that transfers ownership from seller to buyer. It is signed and registered at the Sub-Registrar office after stamp duty and registration fees are paid. Before buying, check the chain of earlier deeds (link documents), ideally for 30 years, to confirm the seller really owns the property.',
    te: 'సేల్ డీడ్ అనేది యాజమాన్యాన్ని అమ్మకందారు నుండి కొనుగోలుదారుకు బదిలీ చేసే రిజిస్టర్డ్ పత్రం. స్టాంప్ డ్యూటీ, రిజిస్ట్రేషన్ ఫీజు చెల్లించిన తర్వాత సబ్-రిజిస్ట్రార్ ఆఫీసులో సంతకం చేసి రిజిస్టర్ చేస్తారు. కొనే ముందు, అమ్మకందారు నిజమైన యజమాని అని నిర్ధారించడానికి గత దస్తావేజుల గొలుసు (లింక్ డాక్యుమెంట్లు), వీలైతే 30 ఏళ్లవి చూడండి.',
    hi: 'सेल डीड (बैनामा) वह रजिस्टर्ड दस्तावेज़ है जिससे मालिकाना हक़ विक्रेता से खरीदार को मिलता है। स्टांप ड्यूटी और रजिस्ट्रेशन फ़ीस देने के बाद सब-रजिस्ट्रार ऑफिस में इस पर हस्ताक्षर और रजिस्ट्रेशन होता है। खरीदने से पहले पुराने दस्तावेज़ों की कड़ी (लिंक डॉक्यूमेंट), हो सके तो 30 साल की, जाँचें ताकि पक्का हो कि विक्रेता ही असली मालिक है।' } },
  { id: 'agreement', keys: ['agreement', 'agreement of sale', 'sale agreement', 'token advance', 'advance', 'token'], text: {
    en: 'An agreement of sale is signed before the sale deed. It records the price, the advance paid, the payment schedule and the date for registering the deed. Pay any token advance only after checking the documents, by bank transfer rather than cash, and get a written receipt.',
    te: 'సేల్ డీడ్‌కు ముందు అగ్రిమెంట్ ఆఫ్ సేల్ (అమ్మకపు ఒప్పందం) రాసుకుంటారు. అందులో ధర, చెల్లించిన అడ్వాన్స్, చెల్లింపు షెడ్యూల్, డీడ్ రిజిస్ట్రేషన్ తేదీ ఉంటాయి. టోకెన్ అడ్వాన్స్‌ను పత్రాలు చూసిన తర్వాతే, నగదుగా కాకుండా బ్యాంక్ ద్వారా చెల్లించి, రాతపూర్వక రసీదు తీసుకోండి.',
    hi: 'सेल डीड से पहले बिक्री का इकरारनामा (एग्रीमेंट ऑफ सेल) किया जाता है। इसमें कीमत, दिया गया बयाना, भुगतान का समय और डीड रजिस्ट्री की तारीख लिखी होती है। बयाना दस्तावेज़ जाँचने के बाद ही, नकद नहीं बल्कि बैंक से दें और लिखित रसीद लें।' } },
  { id: 'stampduty', keys: ['stamp duty', 'stamp', 'registration charges', 'registration fee', 'registration fees', 'stamp paper'], text: {
    en: 'Stamp duty is a state tax paid when a sale deed is registered, plus a separate registration fee. Both are a percentage of the property value: the higher of the agreed price and the government market value. Rates differ by state and by type of property and change from time to time, so check the current rates on your state registration department\'s website before you budget.',
    te: 'స్టాంప్ డ్యూటీ అనేది సేల్ డీడ్ రిజిస్టర్ చేసేటప్పుడు చెల్లించే రాష్ట్ర పన్ను; దీనితో పాటు రిజిస్ట్రేషన్ ఫీజు కూడా ఉంటుంది. రెండూ ఆస్తి విలువలో శాతంగా ఉంటాయి: ఒప్పందం ధర, ప్రభుత్వ మార్కెట్ విలువలో ఏది ఎక్కువో దానిపై. రేట్లు రాష్ట్రాన్ని, ఆస్తి రకాన్ని బట్టి మారుతాయి, అప్పుడప్పుడు మారుతుంటాయి; బడ్జెట్ వేసే ముందు రాష్ట్ర రిజిస్ట్రేషన్ శాఖ వెబ్‌సైట్‌లో తాజా రేట్లు చూడండి.',
    hi: 'स्टांप ड्यूटी सेल डीड की रजिस्ट्री पर लगने वाला राज्य का टैक्स है, और इसके साथ अलग से रजिस्ट्रेशन फ़ीस भी लगती है। दोनों प्रॉपर्टी की कीमत का प्रतिशत होती हैं: तय कीमत और सरकारी बाज़ार मूल्य में से जो ज़्यादा हो। दरें राज्य और प्रॉपर्टी के प्रकार के हिसाब से अलग होती हैं और बदलती रहती हैं, इसलिए बजट बनाने से पहले राज्य रजिस्ट्रेशन विभाग की वेबसाइट पर मौजूदा दरें देखें।' } },
  { id: 'registration', keys: ['registration', 'registry', 'sub registrar', 'sro', 'registration process', 'register property', 'register a property', 'register land', 'register plot'], text: {
    en: 'To register a property: 1) check the documents and EC, 2) get the sale deed drafted, 3) pay stamp duty and registration fees online or by challan, 4) book a slot at the Sub-Registrar office, 5) seller, buyer and two witnesses attend with Aadhaar and PAN, give fingerprints and photos, and sign, 6) collect the registered deed. Then apply for mutation to get your name in the revenue and tax records.',
    te: 'ఆస్తి రిజిస్ట్రేషన్: 1) పత్రాలు, ఈసీ చూడండి, 2) సేల్ డీడ్ తయారు చేయించండి, 3) స్టాంప్ డ్యూటీ, రిజిస్ట్రేషన్ ఫీజు ఆన్‌లైన్‌లో లేదా చలానా ద్వారా చెల్లించండి, 4) సబ్-రిజిస్ట్రార్ ఆఫీసులో స్లాట్ బుక్ చేయండి, 5) అమ్మకందారు, కొనుగోలుదారు, ఇద్దరు సాక్షులు ఆధార్, పాన్‌తో వెళ్లి వేలిముద్రలు, ఫోటోలు ఇచ్చి సంతకం చేయాలి, 6) రిజిస్టర్డ్ డీడ్ తీసుకోండి. తర్వాత రెవెన్యూ, పన్ను రికార్డుల్లో మీ పేరు కోసం మ్యుటేషన్‌కు దరఖాస్తు చేయండి.',
    hi: 'प्रॉपर्टी रजिस्ट्री के लिए: 1) दस्तावेज़ और ईसी जाँचें, 2) सेल डीड बनवाएँ, 3) स्टांप ड्यूटी और रजिस्ट्रेशन फ़ीस ऑनलाइन या चालान से भरें, 4) सब-रजिस्ट्रार ऑफिस में स्लॉट बुक करें, 5) विक्रेता, खरीदार और दो गवाह आधार और पैन के साथ जाएँ, अंगूठे का निशान और फोटो दें और हस्ताक्षर करें, 6) रजिस्टर्ड डीड लें। फिर राजस्व और टैक्स रिकॉर्ड में अपना नाम दर्ज कराने के लिए दाखिल-खारिज (म्यूटेशन) का आवेदन करें।' } },
  { id: 'mutation', keys: ['mutation', 'khata', 'name transfer', 'transfer name', 'change owner name'], text: {
    en: 'Mutation updates the owner\'s name in the revenue records (for land) or the municipal records (for houses and flats) after a purchase or inheritance. You need it to pay property tax in your name and to get a pattadar passbook for land. Apply at the Tahsildar (MRO) office or the municipality, often through Meeseva, with the registered deed.',
    te: 'కొనుగోలు లేదా వారసత్వం తర్వాత రెవెన్యూ రికార్డుల్లో (భూమికి) లేదా మున్సిపల్ రికార్డుల్లో (ఇళ్లు, ఫ్లాట్లకు) యజమాని పేరు మార్చడమే మ్యుటేషన్. మీ పేరుతో ఆస్తి పన్ను కట్టడానికి, భూమికి పట్టాదార్ పాస్‌బుక్ పొందడానికి ఇది అవసరం. రిజిస్టర్డ్ డీడ్‌తో తహసీల్దార్ (MRO) ఆఫీసులో లేదా మున్సిపాలిటీలో, తరచుగా మీసేవ ద్వారా, దరఖాస్తు చేయండి.',
    hi: 'दाखिल-खारिज (म्यूटेशन) खरीद या विरासत के बाद राजस्व रिकॉर्ड (ज़मीन के लिए) या नगरपालिका रिकॉर्ड (मकान और फ्लैट के लिए) में मालिक का नाम बदलना है। अपने नाम से प्रॉपर्टी टैक्स भरने और ज़मीन की पासबुक पाने के लिए यह ज़रूरी है। रजिस्टर्ड डीड के साथ तहसीलदार ऑफिस या नगरपालिका में आवेदन करें।' } },
  { id: 'landrecords', keys: ['patta', 'passbook', 'pattadar', 'adangal', 'pahani', '1b', 'meebhoomi', 'land records', 'record of rights', 'dharani', 'bhu bharati'], text: {
    en: 'For agricultural land, the revenue records show who owns and cultivates it: the pattadar passbook and title deed, the record of rights (1B in Andhra Pradesh) and the cultivation record (Adangal in Andhra Pradesh, Pahani in Telangana). Check them online on Meebhoomi (Andhra Pradesh) or the Telangana land records portal, and make sure the seller\'s name and survey number match the documents.',
    te: 'వ్యవసాయ భూమికి ఎవరు యజమాని, ఎవరు సాగు చేస్తున్నారో రెవెన్యూ రికార్డులు చూపిస్తాయి: పట్టాదార్ పాస్‌బుక్, టైటిల్ డీడ్, హక్కుల రికార్డు (ఆంధ్రప్రదేశ్‌లో 1B), సాగు రికార్డు (ఆంధ్రప్రదేశ్‌లో అడంగల్, తెలంగాణలో పహాణీ). వీటిని మీభూమి (ఆంధ్రప్రదేశ్) లేదా తెలంగాణ భూ రికార్డుల పోర్టల్‌లో చూడండి; అమ్మకందారు పేరు, సర్వే నంబర్ పత్రాలతో సరిపోలుతున్నాయో నిర్ధారించుకోండి.',
    hi: 'खेती की ज़मीन के लिए राजस्व रिकॉर्ड बताते हैं कि मालिक कौन है और खेती कौन करता है: पट्टादार पासबुक और टाइटल डीड, अधिकार अभिलेख (आंध्र प्रदेश में 1B) और खेती का रिकॉर्ड (आंध्र प्रदेश में अडंगल, तेलंगाना में पहाणी)। इन्हें मीभूमि (आंध्र प्रदेश) या तेलंगाना भूमि रिकॉर्ड पोर्टल पर देखें, और पक्का करें कि विक्रेता का नाम और सर्वे नंबर दस्तावेज़ों से मेल खाते हों।' } },
  { id: 'survey', keys: ['survey number', 'survey no', 'survey', 'fmb', 'sketch'], text: {
    en: 'A survey number identifies a piece of land in the government revenue records, and sub-divisions are shown as numbers like 123/2A. The survey sketch (FMB) shows its boundaries and size. Make sure the survey number in the deed, the EC, the passbook and the layout plan is the same, and that the land on the ground matches the sketch.',
    te: 'సర్వే నంబర్ ప్రభుత్వ రెవెన్యూ రికార్డుల్లో ఒక భూమి ముక్కను గుర్తిస్తుంది; ఉపవిభాగాలు 123/2A వంటి నంబర్లతో ఉంటాయి. సర్వే స్కెచ్ (FMB) దాని హద్దులు, విస్తీర్ణం చూపిస్తుంది. డీడ్, ఈసీ, పాస్‌బుక్, లేఅవుట్ ప్లాన్‌లో సర్వే నంబర్ ఒకటే ఉందో, భూమి స్కెచ్‌తో సరిపోలుతుందో చూడండి.',
    hi: 'सर्वे नंबर सरकारी राजस्व रिकॉर्ड में ज़मीन के टुकड़े की पहचान है, और उसके हिस्से 123/2A जैसे नंबरों से दिखते हैं। सर्वे नक्शा (FMB) उसकी सीमाएँ और आकार दिखाता है। पक्का करें कि डीड, ईसी, पासबुक और लेआउट प्लान में सर्वे नंबर एक ही हो, और ज़मीन नक्शे से मेल खाती हो।' } },
  { id: 'areas', keys: ['carpet', 'carpet area', 'built up', 'builtup', 'super built', 'super builtup', 'super built up', 'plinth area', 'saleable area'], text: {
    en: 'Carpet area is the usable floor area inside the walls of a flat. Built-up area adds the walls and balconies. Super built-up area also adds your share of common areas such as lifts, stairs and lobbies, so it is usually 20–40% more than the carpet area. Under RERA, builders must state the carpet area, so compare prices per sq ft of carpet area.',
    te: 'కార్పెట్ ఏరియా అంటే ఫ్లాట్ గోడల లోపల వాడుకోగలిగే నేల విస్తీర్ణం. బిల్ట్-అప్ ఏరియాలో గోడలు, బాల్కనీలు కూడా కలుస్తాయి. సూపర్ బిల్ట్-అప్ ఏరియాలో లిఫ్టులు, మెట్లు, లాబీల వంటి ఉమ్మడి ప్రాంతాల్లో మీ వాటా కూడా కలుస్తుంది, కాబట్టి ఇది సాధారణంగా కార్పెట్ ఏరియా కంటే 20–40% ఎక్కువ. రెరా ప్రకారం బిల్డర్లు కార్పెట్ ఏరియా చెప్పాలి, కాబట్టి కార్పెట్ ఏరియా చదరపు అడుగు ధరతో పోల్చండి.',
    hi: 'कारपेट एरिया फ्लैट की दीवारों के अंदर इस्तेमाल होने वाला फ़र्श का क्षेत्र है। बिल्ट-अप एरिया में दीवारें और बालकनी भी जुड़ती हैं। सुपर बिल्ट-अप एरिया में लिफ़्ट, सीढ़ियाँ और लॉबी जैसे साझा हिस्सों में आपका हिस्सा भी जुड़ता है, इसलिए यह आमतौर पर कारपेट एरिया से 20–40% ज़्यादा होता है। रेरा के तहत बिल्डर को कारपेट एरिया बताना होता है, इसलिए कारपेट एरिया के प्रति वर्ग फुट दाम से तुलना करें।' } },
  { id: 'uds', keys: ['uds', 'undivided share', 'undivided'], text: {
    en: 'UDS (undivided share of land) is the part of the apartment plot that legally belongs to each flat owner. It should be written in your sale deed. A larger UDS matters if the building is ever redeveloped, so compare the UDS, not only the flat size.',
    te: 'UDS (అవిభక్త భూమి వాటా) అంటే అపార్ట్‌మెంట్ స్థలంలో ప్రతి ఫ్లాట్ యజమానికి చట్టబద్ధంగా చెందే భాగం. ఇది మీ సేల్ డీడ్‌లో రాసి ఉండాలి. భవనాన్ని ఎప్పుడైనా తిరిగి నిర్మిస్తే ఎక్కువ UDS ముఖ్యం, కాబట్టి ఫ్లాట్ సైజుతో పాటు UDS కూడా పోల్చండి.',
    hi: 'UDS (ज़मीन का अविभाजित हिस्सा) अपार्टमेंट के प्लॉट का वह हिस्सा है जो कानूनी रूप से हर फ्लैट मालिक का होता है। यह आपकी सेल डीड में लिखा होना चाहिए। इमारत दोबारा बनने पर ज़्यादा UDS मायने रखता है, इसलिए फ्लैट के साइज़ के साथ UDS की भी तुलना करें।' } },
  { id: 'oc', keys: ['occupancy', 'occupancy certificate', 'oc', 'completion certificate', 'cc'], text: {
    en: 'An Occupancy Certificate (OC) is issued by the municipality when a building is completed as per the approved plan and is safe to live in. Without it, getting water and power connections, a home loan or a resale buyer can be difficult. Ask the builder for the OC (and the completion certificate) before you take possession.',
    te: 'భవనం ఆమోదిత ప్లాన్ ప్రకారం పూర్తయి, నివసించడానికి సురక్షితంగా ఉన్నప్పుడు మున్సిపాలిటీ ఆక్యుపెన్సీ సర్టిఫికేట్ (OC) ఇస్తుంది. అది లేకుండా నీరు, కరెంటు కనెక్షన్లు, గృహ రుణం, తిరిగి అమ్మడం కష్టం కావచ్చు. స్వాధీనం తీసుకునే ముందు బిల్డర్‌ను OC (మరియు కంప్లీషన్ సర్టిఫికేట్) అడగండి.',
    hi: 'ऑक्यूपेंसी सर्टिफिकेट (OC) नगरपालिका तब देती है जब इमारत मंज़ूर नक्शे के अनुसार पूरी हो और रहने के लिए सुरक्षित हो। इसके बिना पानी-बिजली कनेक्शन, होम लोन या आगे बेचना मुश्किल हो सकता है। कब्ज़ा लेने से पहले बिल्डर से OC (और कंप्लीशन सर्टिफिकेट) माँगें।' } },
  { id: 'gpa', keys: ['gpa', 'power of attorney', 'general power', 'attorney'], text: {
    en: 'A General Power of Attorney (GPA) lets someone act for the owner, but a "GPA sale" does not transfer ownership: the Supreme Court said so in 2011 (Suraj Lamp & Industries). Buy only through a registered sale deed. If the seller signs through a power of attorney, check that it is registered, still valid and specifically allows selling this property.',
    te: 'జనరల్ పవర్ ఆఫ్ అటార్నీ (GPA) ద్వారా ఒకరు యజమాని తరఫున పనులు చేయవచ్చు, కానీ "GPA అమ్మకం" యాజమాన్యాన్ని బదిలీ చేయదు: 2011లో సుప్రీంకోర్టు (సూరజ్ ల్యాంప్ కేసు) ఇదే చెప్పింది. రిజిస్టర్డ్ సేల్ డీడ్ ద్వారానే కొనండి. అమ్మకందారు పవర్ ఆఫ్ అటార్నీ ద్వారా సంతకం చేస్తే, అది రిజిస్టర్ అయిందో, ఇంకా చెల్లుబాటులో ఉందో, ఈ ఆస్తిని అమ్మడానికి స్పష్టంగా అనుమతిస్తుందో చూడండి.',
    hi: 'जनरल पावर ऑफ अटॉर्नी (GPA/मुख्तारनामा) से कोई मालिक की ओर से काम कर सकता है, लेकिन "GPA बिक्री" से मालिकाना हक़ नहीं मिलता: 2011 में सुप्रीम कोर्ट (सूरज लैंप केस) ने यही कहा। केवल रजिस्टर्ड सेल डीड से खरीदें। अगर विक्रेता पावर ऑफ अटॉर्नी से हस्ताक्षर करे, तो जाँचें कि वह रजिस्टर्ड हो, अभी भी मान्य हो और इस प्रॉपर्टी को बेचने की साफ़ अनुमति देती हो।' } },
  { id: 'vastu', keys: ['vastu', 'vaastu', 'vasthu'], text: {
    en: 'Vastu is a traditional system of guidelines for the layout and direction of a home. Many buyers prefer east- or north-facing properties, but it is a personal choice. You can search by direction here, for example "east facing plots".',
    te: 'వాస్తు అనేది ఇంటి అమరిక, దిశలకు సంబంధించిన సంప్రదాయ మార్గదర్శకాలు. చాలా మంది తూర్పు లేదా ఉత్తర ముఖ ఆస్తులను ఇష్టపడతారు, కానీ ఇది వ్యక్తిగత ఎంపిక. ఇక్కడ దిశతో వెతకవచ్చు, ఉదాహరణకు "తూర్పు ముఖం ప్లాట్లు".',
    hi: 'वास्तु घर की बनावट और दिशा से जुड़े पारंपरिक नियम हैं। बहुत से खरीदार पूर्व या उत्तर मुखी प्रॉपर्टी पसंद करते हैं, लेकिन यह निजी पसंद है। यहाँ दिशा से खोज सकते हैं, जैसे "पूर्व मुखी प्लॉट"।' } },
  { id: 'homeloan', keys: ['home loan', 'loan', 'housing loan', 'loan eligibility', 'eligibility', 'cibil', 'credit score', 'ltv'], text: {
    en: 'Banks usually lend 75–90% of the property value (more for smaller loans) and you pay the rest as down payment, plus stamp duty and registration. How much you get depends on your income, existing EMIs, age and credit score (a CIBIL score of 750 or more helps). Keep your total EMIs within about 40–50% of your take-home pay. I can work out an EMI: try "EMI for 40 lakhs at 8.5% for 20 years".',
    te: 'బ్యాంకులు సాధారణంగా ఆస్తి విలువలో 75–90% రుణం ఇస్తాయి (చిన్న రుణాలకు ఎక్కువ); మిగతాది డౌన్ పేమెంట్‌గా, దానితో పాటు స్టాంప్ డ్యూటీ, రిజిస్ట్రేషన్ మీరే చెల్లించాలి. ఎంత వస్తుందనేది మీ ఆదాయం, ఇప్పటికే ఉన్న EMIలు, వయస్సు, క్రెడిట్ స్కోర్‌పై ఆధారపడుతుంది (CIBIL 750 పైన ఉంటే మంచిది). మొత్తం EMIలు మీ చేతికి వచ్చే జీతంలో సుమారు 40–50% లోపు ఉంచండి. EMI లెక్కించగలను: "40 లక్షలకు 8.5% వడ్డీతో 20 ఏళ్ల EMI" అని అడగండి.',
    hi: 'बैंक आमतौर पर प्रॉपर्टी की कीमत का 75–90% लोन देते हैं (छोटे लोन पर ज़्यादा) और बाकी आप डाउन पेमेंट के रूप में देते हैं, साथ में स्टांप ड्यूटी और रजिस्ट्रेशन भी। कितना लोन मिलेगा यह आपकी आय, मौजूदा EMI, उम्र और क्रेडिट स्कोर पर निर्भर है (CIBIL 750 या ज़्यादा हो तो अच्छा)। कुल EMI अपनी हाथ में आने वाली आय के लगभग 40–50% के भीतर रखें। मैं EMI निकाल सकता हूँ: पूछें "40 लाख के लोन पर 8.5% ब्याज, 20 साल की EMI"।' } },
  { id: 'downpayment', keys: ['down payment', 'downpayment', 'own contribution', 'margin money'], text: {
    en: 'The down payment is the part of the price you pay from your own money, usually 10–25%, because banks do not finance the full value. Also keep money aside for stamp duty, registration, legal checks, interiors and moving, since loans usually do not cover these.',
    te: 'డౌన్ పేమెంట్ అంటే ధరలో మీ సొంత డబ్బుతో చెల్లించే భాగం, సాధారణంగా 10–25%, ఎందుకంటే బ్యాంకులు పూర్తి విలువకు రుణం ఇవ్వవు. స్టాంప్ డ్యూటీ, రిజిస్ట్రేషన్, న్యాయ పరిశీలన, ఇంటీరియర్లు, మారడానికి కూడా డబ్బు పక్కన పెట్టుకోండి; రుణాలు సాధారణంగా వీటిని కవర్ చేయవు.',
    hi: 'डाउन पेमेंट कीमत का वह हिस्सा है जो आप अपने पैसे से देते हैं, आमतौर पर 10–25%, क्योंकि बैंक पूरी कीमत का लोन नहीं देते। स्टांप ड्यूटी, रजिस्ट्रेशन, कानूनी जाँच, इंटीरियर और शिफ़्टिंग के लिए भी पैसे अलग रखें, क्योंकि लोन में ये आमतौर पर शामिल नहीं होते।' } },
  { id: 'tax', keys: ['property tax', 'house tax', 'municipal tax', 'tax'], text: {
    en: 'Property tax is paid every year to the municipality or gram panchayat, based on the size, use and location of the building. When buying, ask for the latest tax receipts to make sure there are no dues, and after registration get the tax records changed to your name.',
    te: 'ఆస్తి పన్ను ప్రతి సంవత్సరం మున్సిపాలిటీకి లేదా గ్రామ పంచాయతీకి చెల్లిస్తారు; ఇది భవనం విస్తీర్ణం, వాడకం, ప్రాంతంపై ఆధారపడుతుంది. కొనేటప్పుడు బకాయిలు లేవని నిర్ధారించుకోవడానికి తాజా పన్ను రసీదులు అడగండి; రిజిస్ట్రేషన్ తర్వాత పన్ను రికార్డులను మీ పేరుకు మార్పించుకోండి.',
    hi: 'प्रॉपर्टी टैक्स हर साल नगरपालिका या ग्राम पंचायत को दिया जाता है, जो इमारत के आकार, इस्तेमाल और जगह पर निर्भर करता है। खरीदते समय ताज़ा टैक्स रसीदें माँगें ताकि कोई बकाया न हो, और रजिस्ट्री के बाद टैक्स रिकॉर्ड अपने नाम करवाएँ।' } },
  { id: 'construction', keys: ['under construction', 'ready to move', 'ready', 'gst', 'new project', 'resale'], text: {
    en: 'A ready-to-move home lets you see exactly what you buy and move in at once; no GST is charged once it has an Occupancy Certificate. An under-construction home is often cheaper and can be paid in stages, but GST applies (usually 5%, or 1% for affordable homes) and there is a risk of delay, so check the project\'s RERA registration and the builder\'s track record.',
    te: 'రెడీ-టు-మూవ్ ఇంట్లో మీరు కొనేది సరిగ్గా చూసి వెంటనే చేరవచ్చు; ఆక్యుపెన్సీ సర్టిఫికేట్ వచ్చిన తర్వాత GST ఉండదు. నిర్మాణంలో ఉన్న ఇల్లు తరచుగా చౌకగా ఉంటుంది, దశలవారీగా చెల్లించవచ్చు, కానీ GST వర్తిస్తుంది (సాధారణంగా 5%, అందుబాటు ధర ఇళ్లకు 1%), ఆలస్యం అయ్యే ప్రమాదం ఉంది; ప్రాజెక్టు రెరా రిజిస్ట్రేషన్, బిల్డర్ గత రికార్డు చూడండి.',
    hi: 'रेडी-टू-मूव घर में आप ठीक वही देखते हैं जो खरीद रहे हैं और तुरंत रह सकते हैं; ऑक्यूपेंसी सर्टिफिकेट मिलने के बाद GST नहीं लगता। निर्माणाधीन घर अक्सर सस्ता होता है और किस्तों में भुगतान हो सकता है, लेकिन GST लगता है (आमतौर पर 5%, किफ़ायती घरों पर 1%) और देरी का जोखिम रहता है, इसलिए प्रोजेक्ट का रेरा रजिस्ट्रेशन और बिल्डर का पिछला रिकॉर्ड जाँचें।' } },
  { id: 'conversion', keys: ['nala', 'land conversion', 'conversion', 'convert agricultural', 'agricultural land'], text: {
    en: 'Agricultural land cannot be used for houses or layouts until its use is officially converted to non-agricultural, through the revenue department (often called NALA conversion in Andhra Pradesh and Telangana). Plots in a layout on unconverted farm land can face legal problems, so check the conversion order and the layout approval before buying.',
    te: 'వ్యవసాయ భూమి వాడకాన్ని రెవెన్యూ శాఖ ద్వారా అధికారికంగా వ్యవసాయేతరంగా మార్చే వరకు (ఆంధ్రప్రదేశ్, తెలంగాణలో తరచుగా నాలా మార్పిడి అంటారు) దాన్ని ఇళ్లకు లేదా లేఅవుట్లకు వాడలేరు. మార్పిడి చేయని పొలంలో వేసిన లేఅవుట్ ప్లాట్లకు న్యాయ సమస్యలు రావచ్చు; కొనే ముందు మార్పిడి ఉత్తర్వు, లేఅవుట్ అనుమతి చూడండి.',
    hi: 'खेती की ज़मीन पर घर या लेआउट तब तक नहीं बन सकते जब तक राजस्व विभाग से उसका इस्तेमाल आधिकारिक रूप से गैर-कृषि में न बदला जाए (आंध्र प्रदेश और तेलंगाना में इसे अक्सर नाला कन्वर्जन कहते हैं)। बिना कन्वर्जन वाली खेती की ज़मीन पर बने लेआउट के प्लॉट में कानूनी दिक्कतें आ सकती हैं, इसलिए खरीदने से पहले कन्वर्जन आदेश और लेआउट मंज़ूरी देखें।' } },
  { id: 'checklist', keys: ['which documents', 'what documents', 'documents to check', 'documents needed', 'documents required', 'checklist', 'due diligence', 'before buying', 'legal documents', 'documents to verify', 'verify documents', 'papers to check', 'documents should i', 'before purchasing', 'legal verification', 'documnets', 'documets', 'documants', 'documnts', 'need to verify', 'what to verify', 'what to check', 'should i verify', 'documents need', 'docs to verify'], text: {
    en: 'Before buying, check: the title deed and link documents (about 30 years), an EC for the same period, the layout or building plan approval (DTCP, HMDA, CRDA and so on), RERA registration for new projects, the OC for built homes, the latest property tax receipts, mutation and passbook records for land, the survey sketch, and the seller\'s ID. A property lawyer can review these for a modest fee.',
    te: 'కొనే ముందు ఇవి చూడండి: టైటిల్ డీడ్, లింక్ డాక్యుమెంట్లు (సుమారు 30 ఏళ్లు), అదే కాలానికి ఈసీ, లేఅవుట్ లేదా బిల్డింగ్ ప్లాన్ అనుమతి (DTCP, HMDA, CRDA మొదలైనవి), కొత్త ప్రాజెక్టులకు రెరా రిజిస్ట్రేషన్, కట్టిన ఇళ్లకు OC, తాజా ఆస్తి పన్ను రసీదులు, భూమికి మ్యుటేషన్, పాస్‌బుక్ రికార్డులు, సర్వే స్కెచ్, అమ్మకందారు గుర్తింపు కార్డు. ఆస్తి న్యాయవాది తక్కువ ఫీజుతో వీటిని పరిశీలించగలరు.',
    hi: 'खरीदने से पहले जाँचें: टाइटल डीड और लिंक डॉक्यूमेंट (लगभग 30 साल), उसी अवधि का ईसी, लेआउट या बिल्डिंग प्लान की मंज़ूरी (DTCP, HMDA, CRDA आदि), नए प्रोजेक्ट का रेरा रजिस्ट्रेशन, बने घरों का OC, ताज़ा प्रॉपर्टी टैक्स रसीदें, ज़मीन के दाखिल-खारिज और पासबुक रिकॉर्ड, सर्वे नक्शा और विक्रेता का पहचान पत्र। प्रॉपर्टी वकील थोड़ी फ़ीस में इनकी जाँच कर सकता है।' } },
  { id: 'advice', keys: ['good time', 'should i buy', 'worth buying', 'best area', 'best location', 'where to invest', 'good investment', 'buy or rent', 'rent or buy'], text: {
    en: 'Nobody can promise where prices will go. A good buy usually fits your budget with an EMI you can comfortably afford, has clean documents and approvals, and is close to roads, schools, hospitals and work, or to infrastructure that is actually under construction. Compare prices with "average price of plots in <city>", and see the price prediction chart on each property.',
    te: 'ధరలు ఎలా మారతాయో ఎవరూ హామీ ఇవ్వలేరు. మంచి కొనుగోలు సాధారణంగా మీ బడ్జెట్‌లో, సౌకర్యంగా కట్టగలిగే EMIతో ఉంటుంది; పత్రాలు, అనుమతులు సక్రమంగా ఉంటాయి; రోడ్లు, బడులు, ఆసుపత్రులు, ఆఫీసులకు లేదా నిజంగా నిర్మాణంలో ఉన్న మౌలిక సదుపాయాలకు దగ్గరగా ఉంటుంది. "<నగరం>లో ప్లాట్ల సగటు ధర" అని అడిగి ధరలు పోల్చండి, ప్రతి ఆస్తిపై ధర అంచనా చార్ట్ చూడండి.',
    hi: 'कीमतें कहाँ जाएँगी, इसकी गारंटी कोई नहीं दे सकता। अच्छी खरीद आमतौर पर आपके बजट में होती है और उसकी EMI आप आराम से भर सकते हैं, दस्तावेज़ और मंज़ूरियाँ साफ़ होती हैं, और वह सड़कों, स्कूलों, अस्पतालों और काम की जगह के पास या सच में बन रहे इंफ्रास्ट्रक्चर के पास होती है। "<शहर> में प्लॉट की औसत कीमत" पूछकर कीमतों की तुलना करें, और हर प्रॉपर्टी पर कीमत अनुमान चार्ट देखें।' } },
];

// The best-matching topic and its score, for a message already padded with spaces (see botWords in chatbot.ts).
export function botTopic(padded: string): { topic?: BotTopic; score: number } {
  let topic: BotTopic | undefined, score = 0;
  for (const t of botTopics) {
    let s = 0;
    for (const key of t.keys) if (padded.includes(` ${key} `)) s += key.includes(' ') ? 2 : 1;
    if (s > score) { topic = t; score = s; }
  }
  return { topic, score };
}

const botGeneralCopy: Record<BotLang, { about: string; howAreYou: string; joke: string; time: (time: string, date: string) => string; offTopic: string; emiHelp: string; chips: string[] }> = {
  en: {
    about: "I'm Airaa, your iSmart Realty assistant, a helper built into this app, not a person. I can find properties for you, compare prices, work out home-loan EMIs, convert land areas (acres, cents, gajam, sq ft), explain real-estate terms like EC, RERA or stamp duty, and show you how to use the app.",
    howAreYou: "I'm doing well, thanks for asking! How can I help you with property today?",
    joke: 'Why did the house go to the doctor? It had window pains! Now, shall I find you one without any pains?',
    time: (time, date) => `It's ${time} on ${date} (India time).`,
    offTopic: "I'm a property assistant, so I can't answer that one. I can help with finding properties, prices, home-loan EMIs, land area conversions, and real-estate terms like EC, RERA, stamp duty or sale deed.",
    emiHelp: 'Tell me the loan amount, interest rate and number of years, for example "EMI for 40 lakhs at 8.5% for 20 years".',
    chips: ['What is an EC?', 'EMI for 40 lakhs at 8.5% for 20 years', '1 acre in sq yards', 'What is RERA?'],
  },
  te: {
    about: 'నేను Airaa, మీ iSmart Realty అసిస్టెంట్‌ని, ఈ యాప్‌లో ఉన్న సహాయకుడిని, మనిషిని కాదు. మీ కోసం ఆస్తులు వెతకగలను, ధరలు పోల్చగలను, గృహ రుణ EMI లెక్కించగలను, భూమి కొలతలు (ఎకరాలు, సెంట్లు, గజాలు, చదరపు అడుగులు) మార్చగలను, ఈసీ, రెరా, స్టాంప్ డ్యూటీ వంటి రియల్ ఎస్టేట్ పదాలు వివరించగలను, యాప్ ఎలా వాడాలో చెప్పగలను.',
    howAreYou: 'బాగున్నాను, అడిగినందుకు ధన్యవాదాలు! ఈరోజు ఆస్తి విషయంలో మీకు ఎలా సహాయం చేయగలను?',
    joke: 'ఇల్లు డాక్టర్ దగ్గరకు ఎందుకు వెళ్లింది? దానికి కిటికీ నొప్పులు వచ్చాయి! ఇప్పుడు ఏ నొప్పులూ లేని ఇల్లు మీకు వెతకమంటారా?',
    time: (time, date) => `ఇప్పుడు సమయం ${time}, తేదీ ${date} (భారత కాలమానం).`,
    offTopic: 'నేను ఆస్తుల సహాయకుడిని, కాబట్టి దానికి సమాధానం చెప్పలేను. ఆస్తులు వెతకడం, ధరలు, గృహ రుణ EMI, భూమి కొలతల మార్పిడి, ఈసీ, రెరా, స్టాంప్ డ్యూటీ, సేల్ డీడ్ వంటి రియల్ ఎస్టేట్ పదాల్లో సహాయం చేయగలను.',
    emiHelp: 'రుణ మొత్తం, వడ్డీ రేటు, సంవత్సరాలు చెప్పండి, ఉదాహరణకు "40 లక్షలకు 8.5% వడ్డీతో 20 ఏళ్ల EMI".',
    chips: ['ఈసీ అంటే ఏమిటి?', '40 లక్షలకు 8.5% వడ్డీతో 20 ఏళ్ల EMI', '1 ఎకరం ఎన్ని గజాలు?', 'రెరా అంటే ఏమిటి?'],
  },
  hi: {
    about: 'मैं Airaa हूँ, आपका iSmart Realty असिस्टेंट, इस ऐप में बना एक सहायक, कोई इंसान नहीं। मैं आपके लिए प्रॉपर्टी ढूंढ सकता हूँ, कीमतों की तुलना कर सकता हूँ, होम लोन की EMI निकाल सकता हूँ, ज़मीन की माप (एकड़, सेंट, गज, वर्ग फुट) बदल सकता हूँ, ईसी, रेरा या स्टांप ड्यूटी जैसे रियल एस्टेट शब्द समझा सकता हूँ, और बता सकता हूँ कि ऐप कैसे इस्तेमाल करें।',
    howAreYou: 'मैं ठीक हूँ, पूछने के लिए धन्यवाद! आज प्रॉपर्टी में आपकी क्या मदद करूँ?',
    joke: 'घर डॉक्टर के पास क्यों गया? उसकी खिड़कियों में दर्द था! अब क्या मैं आपके लिए बिना दर्द वाला घर ढूंढूँ?',
    time: (time, date) => `अभी ${date} को ${time} बजे हैं (भारतीय समय)।`,
    offTopic: 'मैं प्रॉपर्टी असिस्टेंट हूँ, इसलिए इसका जवाब नहीं दे सकता। मैं प्रॉपर्टी ढूंढने, कीमतों, होम लोन EMI, ज़मीन की माप बदलने, और ईसी, रेरा, स्टांप ड्यूटी या सेल डीड जैसे रियल एस्टेट शब्दों में मदद कर सकता हूँ।',
    emiHelp: 'लोन की रकम, ब्याज दर और साल बताइए, जैसे "40 लाख के लोन पर 8.5% ब्याज, 20 साल की EMI"।',
    chips: ['ईसी क्या है?', '40 लाख के लोन पर 8.5% ब्याज, 20 साल की EMI', '1 एकड़ में कितने गज?', 'रेरा क्या है?'],
  },
};
export const botGeneralChips = (lang: BotLang) => botGeneralCopy[lang].chips;
export const botOffTopic = (lang: BotLang) => botGeneralCopy[lang].offTopic;

// A greeting gets a short, friendly hello (the chat already shows the longer welcome when it opens).
// "good morning" is answered in kind; "hi there", "hello bot", "hlo" and "hi sir" count as greetings too.
export function botGreeting(lower: string, lang: BotLang, role: 'buyer' | 'seller'): string | undefined {
  const m = lower.match(/^(?:(hi+|hii+|hello+|helo+|hlo+|hey+|heyy+|hai+|hiya|yo|namaste|namaskar(?:am)?|greetings)|good (morning|afternoon|evening|night))(?:[\s,!.]+(?:there|airaa?|bot|assistant|sir|madam|mam|maam|team|all|everyone|friend|buddy|bro|anna|akka|ji|ismart|realty))*[\s!.,]*$/);
  if (!m) return undefined;
  const part = m[2] as 'morning' | 'afternoon' | 'evening' | 'night' | undefined;
  const hello = {
    en: { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Good night', none: 'Hello' },
    te: { morning: 'శుభోదయం', afternoon: 'నమస్కారం', evening: 'శుభ సాయంత్రం', night: 'శుభ రాత్రి', none: 'నమస్కారం' },
    hi: { morning: 'सुप्रभात', afternoon: 'नमस्ते', evening: 'शुभ संध्या', night: 'शुभ रात्रि', none: 'नमस्ते' },
  }[lang][part || 'none'];
  const ask = {
    en: { buyer: 'How can I help you today? I can find properties for you, compare prices, work out a home-loan EMI or explain terms like EC and RERA.', seller: 'How can I help with your listings today? Ask me how to add or publish a property, what similar properties sell for, or anything about the app.' },
    te: { buyer: 'ఈరోజు మీకు ఎలా సహాయం చేయగలను? ఆస్తులు వెతకగలను, ధరలు పోల్చగలను, గృహ రుణ EMI లెక్కించగలను, ఈసీ, రెరా వంటి పదాలు వివరించగలను.', seller: 'ఈరోజు మీ లిస్టింగ్‌లలో ఎలా సహాయం చేయగలను? ఆస్తి ఎలా జోడించాలి, ప్రచురించాలి, ఇలాంటి ఆస్తుల ధరలు ఎంత, లేదా యాప్ గురించి ఏదైనా అడగండి.' },
    hi: { buyer: 'आज मैं आपकी क्या मदद करूँ? मैं प्रॉपर्टी ढूंढ सकता हूँ, कीमतों की तुलना कर सकता हूँ, होम लोन की EMI निकाल सकता हूँ या ईसी और रेरा जैसे शब्द समझा सकता हूँ।', seller: 'आज आपकी लिस्टिंग में क्या मदद करूँ? पूछिए प्रॉपर्टी कैसे जोड़ें या प्रकाशित करें, मिलती-जुलती प्रॉपर्टी की कीमत क्या है, या ऐप के बारे में कुछ भी।' },
  }[lang][role];
  return part === 'night' ? { en: 'Good night! Come back any time you want to look at properties.', te: 'శుభ రాత్రి! ఆస్తులు చూడాలనుకున్నప్పుడు ఎప్పుడైనా రండి.', hi: 'शुभ रात्रि! प्रॉपर्टी देखनी हो तो कभी भी आइए।' }[lang] : `${hello}! 👋 ${ask}`;
}

// Small talk: who are you, how are you, the time and date, a joke. `lower` is the normalized message.
export function botSmallTalk(lower: string, lang: BotLang, now = new Date()): string | undefined {
  const copy = botGeneralCopy[lang];
  if (/^airaa?[\s?.!]*$|\b(?:who|what) is airaa?\b|\babout airaa?\b|\baira\s+(?:y?evar[ua]|ka?un|koun|ఎవరు|कौन)/.test(lower)) return copy.about;
  if (/\b(who are you|what are you|your name|what can you do|what do you do|who made you|who created you|who built you|are you (a |an )?(bot|robot|human|person|ai|real))\b/.test(lower)) return copy.about;
  if (/\b(how are you|how r u|how do you do)\b/.test(lower)) return copy.howAreYou;
  if (/\b(joke|funny)\b/.test(lower)) return copy.joke;
  if (/\b(what time|time now|current time|time is it|today date|todays date|today s date|what date|what is the date|what day is it|which day is it)\b/.test(lower)) {
    const locale = lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN', zone = { timeZone: 'Asia/Kolkata' } as const;
    return copy.time(now.toLocaleTimeString(locale, { ...zone, hour: 'numeric', minute: '2-digit' }), now.toLocaleDateString(locale, { ...zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
  }
  return undefined;
}

// A question that is not about property gets a clear "I can't answer that" rather than "I didn't get that".
export const botQuestionLike = (lower: string) => /^(what|who|why|when|where|how|which|is|are|can|could|do|does|will|would|tell|explain)\b/.test(lower) || /\?\s*$/.test(lower);

// Home-loan EMI: "EMI for 40 lakhs at 8.5% for 20 years". Returns undefined when the message is not about a loan.
export function botEmi(lower: string, lang: BotLang): string | undefined {
  if (!/\b(emi|loan|installment|instalment|monthly payment)\b/.test(lower)) return undefined;
  let amount: number | undefined;
  for (const m of lower.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(crores?|crs?|lakhs?|lacs?|lac|l|k|thousand)?\b(?!\s*(?:%|percent|per cent|years?|yrs?|y\b|months?))/g)) {
    const n = Number(m[1].replace(/,/g, '')), u = m[2] || '';
    const value = /^cr/.test(u) ? n * 1e7 : /^(lakh|lac|l$)/.test(u) ? n * 1e5 : /^(k|thousand)/.test(u) ? n * 1e3 : n;
    if (value >= 10000) { amount = value; break; }
  }
  const rate = Number(lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent|per cent)/)?.[1]);
  const years = lower.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?|y)\b/), months = lower.match(/(\d+)\s*months?\b/);
  const n = years ? Math.round(Number(years[1]) * 12) : months ? Number(months[1]) : 0;
  if (!amount || !(rate > 0 && rate <= 30) || !(n > 0 && n <= 480)) return amount || /\bemi\b/.test(lower) ? botGeneralCopy[lang].emiHelp : undefined;
  const r = rate / 12 / 100, emi = amount * r * (1 + r) ** n / ((1 + r) ** n - 1), total = emi * n;
  const rupees = `₹${Math.round(emi).toLocaleString('en-IN')}`, m = (v: number) => botMoney(v, lang);
  const term = n % 12 === 0 ? { en: `${n / 12} years`, te: `${n / 12} సంవత్సరాల`, hi: `${n / 12} साल` }[lang] : { en: `${n} months`, te: `${n} నెలల`, hi: `${n} महीने` }[lang];
  return {
    en: `EMI for a loan of ${m(amount)} at ${rate}% for ${term}: about ${rupees} a month. Total interest ${m(total - amount)}, total payment ${m(total)}. Banks' actual rates and fees vary.`,
    te: `${m(amount)} రుణానికి ${rate}% వడ్డీతో ${term} కాలానికి నెలవారీ EMI సుమారు ${rupees}. మొత్తం వడ్డీ ${m(total - amount)}, మొత్తం చెల్లింపు ${m(total)}. బ్యాంకుల అసలు వడ్డీ రేట్లు, ఫీజులు మారవచ్చు.`,
    hi: `${m(amount)} के लोन पर ${rate}% ब्याज और ${term} की अवधि के लिए EMI लगभग ${rupees} प्रति माह होगी। कुल ब्याज ${m(total - amount)}, कुल भुगतान ${m(total)}। बैंकों की असली दरें और शुल्क अलग हो सकते हैं।`,
  }[lang];
}

// Land and floor area units, in square feet. Ankanam is an Andhra Pradesh measure (8 ft × 9 ft).
const botUnits: { id: string; sqft: number; pattern: RegExp; name: Record<BotLang, [string, string]> }[] = [
  { id: 'sqft', sqft: 1, pattern: /\b(sq\.?\s?ft|sqft|sft|square\s?f(?:ee|oo)t|sq\s?feet|feet)\b/g, name: { en: ['sq ft', 'sq ft'], te: ['చదరపు అడుగు', 'చదరపు అడుగులు'], hi: ['वर्ग फुट', 'वर्ग फुट'] } },
  { id: 'sqyd', sqft: 9, pattern: /\b(sq\.?\s?yds?|sqyds?|square\s?yards?|yards?|gajams?|gaj)\b/g, name: { en: ['sq yd (gajam)', 'sq yd (gajam)'], te: ['చదరపు గజం', 'చదరపు గజాలు'], hi: ['वर्ग गज', 'वर्ग गज'] } },
  { id: 'sqm', sqft: 10.7639, pattern: /\b(sq\.?\s?m|sqm|square\s?met(?:er|re)s?|met(?:er|re)s?)\b/g, name: { en: ['sq m', 'sq m'], te: ['చదరపు మీటరు', 'చదరపు మీటర్లు'], hi: ['वर्ग मीटर', 'वर्ग मीटर'] } },
  { id: 'acre', sqft: 43560, pattern: /\bacres?\b/g, name: { en: ['acre', 'acres'], te: ['ఎకరం', 'ఎకరాలు'], hi: ['एकड़', 'एकड़'] } },
  { id: 'cent', sqft: 435.6, pattern: /\bcents?\b/g, name: { en: ['cent', 'cents'], te: ['సెంటు', 'సెంట్లు'], hi: ['सेंट', 'सेंट'] } },
  { id: 'guntha', sqft: 1089, pattern: /\bgunt(?:h)?as?\b/g, name: { en: ['guntha', 'gunthas'], te: ['గుంట', 'గుంటలు'], hi: ['गुंठा', 'गुंठे'] } },
  { id: 'hectare', sqft: 107639.1, pattern: /\b(hectares?|ha)\b/g, name: { en: ['hectare', 'hectares'], te: ['హెక్టారు', 'హెక్టార్లు'], hi: ['हेक्टेयर', 'हेक्टेयर'] } },
  { id: 'ankanam', sqft: 72, pattern: /\bankanams?\b/g, name: { en: ['ankanam', 'ankanams'], te: ['అంకణం', 'అంకణాలు'], hi: ['अंकणम', 'अंकणम'] } },
];

// Area conversion: "1 acre in sq yards", "how many sq ft in a cent", "200 gajam to sq ft". Needs two different units.
export function botConvert(lower: string, lang: BotLang): string | undefined {
  const found: { unit: (typeof botUnits)[number]; index: number }[] = [];
  for (const unit of botUnits) for (const m of lower.matchAll(unit.pattern)) found.push({ unit, index: m.index ?? 0 });
  found.sort((a, b) => a.index - b.index);
  const distinct = found.filter((f, i) => found.findIndex(g => g.unit.id === f.unit.id) === i);
  if (distinct.length < 2) return undefined;
  const numberBefore = (i: number) => lower.slice(0, i).match(/(\d[\d,]*(?:\.\d+)?)\s*$/)?.[1];
  let from = distinct.find(f => numberBefore(f.index)), to: (typeof distinct)[number] | undefined;
  if (from) to = distinct.find(f => f !== from);
  else if (/\bhow many\b/.test(lower)) { const many = lower.indexOf('how many'); to = distinct.find(f => f.index > many) || distinct[0]; from = distinct.find(f => f !== to); }
  else { from = distinct[0]; to = distinct[1]; }
  if (!from || !to) return undefined;
  const value = Number((numberBefore(from.index) || '1').replace(/,/g, ''));
  if (!(value > 0)) return undefined;
  const result = value * from.unit.sqft / to.unit.sqft;
  const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: n < 1 ? 4 : 2 });
  const name = (u: (typeof botUnits)[number], n: number) => u.name[lang][n === 1 ? 0 : 1];
  const note = [from, to].some(f => f.unit.id === 'ankanam') ? { en: ' (Ankanam is an Andhra Pradesh measure of 72 sq ft.)', te: ' (అంకణం = 72 చదరపు అడుగులు, ఆంధ్రప్రదేశ్ కొలత.)', hi: ' (अंकणम आंध्र प्रदेश की माप है, 72 वर्ग फुट।)' }[lang] : '';
  return `${fmt(value)} ${name(from.unit, value)} = ${fmt(result)} ${name(to.unit, result)}.${note}`;
}
