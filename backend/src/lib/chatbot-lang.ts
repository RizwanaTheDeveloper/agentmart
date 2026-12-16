// Telugu and Hindi for Aira, the iSmart Realty assistant (chatbot.ts).
// 1. botNormalize turns Telugu or Hindi words (native script or typed in English letters) into the English words the
//    parser in chatbot.ts already understands: "గుంటూరులో 50 లక్షల లోపు ఇళ్లు" → "Guntur under 50 lakhs house".
// 2. botCopy holds every reply in English, Telugu and Hindi.
// Machine-assisted translation: have a native speaker review it before release.
import type { BotQuery, BotRole } from './chatbot';

export type BotLang = 'en' | 'te' | 'hi';

// Place names typed in Telugu or Hindi script, and the English name sellers use in listings.
const botPlaceNames: [string, string, string][] = [
  ['Guntur', 'గుంటూరు', 'गुंटूर'], ['Vijayawada', 'విజయవాడ', 'विजयवाड़ा'], ['Amaravati', 'అమరావతి', 'अमरावती'],
  ['Visakhapatnam', 'విశాఖపట్నం', 'विशाखापत्तनम'], ['Visakhapatnam', 'విశాఖ', 'विशाखा'], ['Visakhapatnam', 'వైజాగ్', 'वाइज़ैग'],
  ['Hyderabad', 'హైదరాబాద్', 'हैदराबाद'], ['Tenali', 'తెనాలి', 'तेनाली'], ['Mangalagiri', 'మంగళగిరి', 'मंगलगिरि'],
  ['Tirupati', 'తిరుపతి', 'तिरुपति'], ['Nellore', 'నెల్లూరు', 'नेल्लोर'], ['Kurnool', 'కర్నూలు', 'कुरनूल'],
  ['Rajahmundry', 'రాజమండ్రి', 'राजमुंदरी'], ['Kakinada', 'కాకినాడ', 'काकीनाडा'], ['Ongole', 'ఒంగోలు', 'ओंगोल'],
  ['Eluru', 'ఏలూరు', 'एलुरु'], ['Warangal', 'వరంగల్', 'वारंगल'], ['Thullur', 'తుళ్లూరు', 'तुल्लूर'],
  ['Tadepalli', 'తాడేపల్లి', 'ताडेपल्ली'], ['Narasaraopet', 'నరసరావుపేట', 'नरसरावपेट'], ['Chilakaluripet', 'చిలకలూరిపేట', 'चिलकलूरिपेट'],
];

// Telugu joins words ("గుంటూరులో" = "in Guntur"), so these match anywhere in a word. Longer phrases come first.
const botTelugu: [string, string][] = [
  // General questions (chatbot-general.ts): who are you, real-estate terms, EMI and land areas.
  ['నువ్వు ఎవరు', 'who are you'], ['మీరు ఎవరు', 'who are you'], ['ఎవరు నువ్వు', 'who are you'], ['ఎలా ఉన్నావు', 'how are you'], ['ఎలా ఉన్నారు', 'how are you'],
  ['అంటే ఏమిటి', '_whatis_'], ['అంటే ఏంటి', '_whatis_'], ['అంటే', '_whatis_'], ['ఎన్ని', 'how many'],
  ['సేల్ డీడ్', 'sale deed'], ['దస్తావేజు', 'sale deed'], ['రిజిస్ట్రేషన్', 'registration'], ['స్టాంప్ డ్యూటీ', 'stamp duty'], ['మ్యుటేషన్', 'mutation'],
  ['పట్టాదార్ పాస్బుక్', 'passbook'], ['పాస్బుక్', 'passbook'], ['పట్టా', 'patta'], ['అడంగల్', 'adangal'], ['పహాణీ', 'pahani'], ['సర్వే నంబర్', 'survey number'],
  ['రెరా', 'rera'], ['లేఅవుట్ అనుమతి', 'layout approval'], ['అనుమతి', 'approval'], ['కార్పెట్ ఏరియా', 'carpet area'], ['బిల్ట్ అప్', 'built up'], ['వాస్తు', 'vastu'],
  ['అగ్రిమెంట్', 'agreement'], ['ఒప్పందం', 'agreement'], ['అడ్వాన్స్', 'advance'], ['ఆస్తి పన్ను', 'property tax'], ['ఇంటి పన్ను', 'property tax'], ['పన్ను', 'tax'],
  ['గృహ రుణం', 'home loan'], ['హోమ్ లోన్', 'home loan'], ['రుణం', 'loan'], ['రుణానికి', 'loan'], ['లోన్', 'loan'], ['వడ్డీ', 'interest'], ['డౌన్ పేమెంట్', 'down payment'],
  ['సంవత్సరాల', 'years'], ['సంవత్సరాలు', 'years'], ['ఏళ్ల', 'years'], ['ఏళ్లు', 'years'], ['నెలల', 'months'], ['నెలలు', 'months'],
  ['ఎకరాలు', 'acres'], ['ఎకరాల', 'acres'], ['ఎకరం', 'acre'], ['ఎకరా', 'acre'], ['సెంట్లు', 'cents'], ['సెంటు', 'cent'], ['గజాలు', 'sq yards'], ['గజాల', 'sq yards'], ['గజం', 'sq yards'],
  ['చదరపు అడుగులు', 'sq ft'], ['చదరపు అడుగు', 'sq ft'], ['అడుగులు', 'sq ft'], ['చదరపు మీటర్లు', 'sq m'], ['గుంటలు', 'gunthas'], ['గుంట', 'guntha'], ['అంకణాలు', 'ankanams'], ['అంకణం', 'ankanam'], ['హెక్టార్', 'hectare'],
  ['కంటే తక్కువ', '_under_'], ['లోపు', '_under_'], ['లోపల', '_under_'], ['వరకు', '_under_'], ['తక్కువ', '_under_'],
  ['కంటే ఎక్కువ', '_above_'], ['పైన', '_above_'], ['పైగా', '_above_'], ['ఎక్కువ', '_above_'],
  ['నుండి', 'to'], ['నుంచి', 'to'], ['మధ్య', ''],
  ['లక్షలు', 'lakhs'], ['లక్షల', 'lakhs'], ['లక్ష', 'lakhs'], ['కోట్లు', 'crore'], ['కోట్ల', 'crore'], ['కోటి', 'crore'], ['వేలు', 'thousand'], ['వేల', 'thousand'],
  ['బీహెచ్కే', 'bhk'], ['బిహెచ్కె', 'bhk'], ['బీహెచ్కె', 'bhk'], ['బిహెచ్కే', 'bhk'], ['బెడ్రూమ్', 'bedroom'], ['పడక గది', 'bedroom'], ['పడకగది', 'bedroom'],
  ['ఒకటి', '1'], ['ఒక', '1'], ['రెండు', '2'], ['మూడు', '3'], ['నాలుగు', '4'], ['ఐదు', '5'],
  ['ఈశాన్య', 'north-east'], ['వాయువ్య', 'north-west'], ['ఆగ్నేయ', 'south-east'], ['నైరుతి', 'south-west'],
  ['తూర్పు', 'east'], ['పడమర', 'west'], ['పశ్చిమ', 'west'], ['ఉత్తర', 'north'], ['దక్షిణ', 'south'], ['ఫేసింగ్', 'facing'], ['ముఖం', 'facing'], ['ముఖ', 'facing'],
  ['వ్యవసాయ', 'farm land'], ['పొలాలు', 'farm land'], ['పొలం', 'farm land'],
  ['అపార్ట్మెంట్', 'apartment'], ['ఫ్లాట్', 'flat'], ['ప్లాట్', 'plot'], ['స్థలాలు', 'plot'], ['స్థలం', 'plot'], ['భూములు', 'land'], ['భూమి', 'land'],
  ['ఇళ్లు', 'house'], ['ఇల్లు', 'house'], ['ఇండ్లు', 'house'], ['ఇంటి', 'house'], ['విల్లా', 'villa'], ['దుకాణ', 'shop'], ['షాప్', 'shop'], ['ఆఫీస్', 'office'], ['వాణిజ్య', 'commercial'],
  ['అమ్మకందారు', 'seller'], ['విక్రేత', 'seller'], ['కొనుగోలుదారు', 'buyer'],
  ['అద్దె', 'rent'], ['అమ్మకానికి', 'sale'], ['అమ్మకం', 'sale'], ['కొనాలి', 'buy'], ['కొనుగోలు', 'buy'], ['కొనడానికి', 'buy'],
  ['ధర అంచనా', 'price prediction'], ['సగటు', 'average'], ['ధరలు', 'price'], ['ధర', 'price'],
  ['కొత్త శోధన', 'new search'], ['చూపించు', 'show'], ['చూపండి', 'show'], ['కావాలి', 'want'], ['వెతుకు', 'search'], ['వెతక', 'search'], ['శోధ', 'search'],
  ['ఆస్తులు', 'properties'], ['ఆస్తి', 'property'], ['ప్రాపర్టీ', 'property'],
  ['ఐరా', 'aira'],
  ['నమస్కారం', 'hello'], ['నమస్తే', 'hello'], ['హలో', 'hello'], ['హాయ్', 'hi'], ['ధన్యవాదాలు', 'thanks'], ['థాంక్స్', 'thanks'],
  ['ఎలా', 'how'], ['ఎక్కడ', 'where'],
  ['షార్ట్లిస్ట్', 'shortlist'], ['సేవ్', 'save'], ['పోల్చ', 'compare'], ['పోలిక', 'compare'], ['సంప్రదించ', 'contact'], ['కాంటాక్ట్', 'contact'],
  ['ఈసీ', 'ec'], ['ఎన్కంబ్రెన్స్', 'encumbrance'], ['పత్రాలు', 'documents'], ['పత్రం', 'document'], ['డాక్యుమెంట్', 'documents'],
  ['ధృవీకర', 'verify'], ['వెరిఫై', 'verify'], ['నమ్మక', 'trust'], ['భాష', 'language'], ['ఫోటో', 'photos'], ['చిత్రాలు', 'photos'],
  ['ప్రచురించ', 'publish'], ['పబ్లిష్', 'publish'], ['పాస్వర్డ్ మర్చిపో', 'forgot password'], ['పాస్వర్డ్', 'password'],
  ['నివేదిక', 'reports'], ['రిపోర్ట్', 'reports'], ['టీమ్', 'team'], ['బృంద', 'team'], ['సందర్శన', 'visit'], ['విజిట్', 'visit'],
  ['మ్యాప్', 'map'], ['మొబైల్ నంబర్', 'mobile number'], ['డ్రాఫ్ట్', 'draft'], ['చాట్', 'chats'], ['సమాధాన', 'reply'], ['విచారణ', 'enquiry'], ['జోడించ', 'add'],
  // Voice typing writes spoken English words in Telugu letters. "కరెంట్" and "ల్యాండ్‌మార్క్" contain shorter words, so they come first.
  ['కరెంట్', 'electricity'], ['ల్యాండ్మార్క్', 'landmark'], ['బి హెచ్ కే', 'bhk'], ['బీ హెచ్ కే', 'bhk'], ['బి హెచ్ కె', 'bhk'],
  ['హౌస్', 'house'], ['ఇళ్ళు', 'house'], ['ల్యాండ్', 'land'], ['రెంట్', 'rent'], ['సేల్', 'sale'], ['అండర్', 'under'], ['లాక్స్', 'lakhs'], ['లాక్', 'lakhs'], ['క్రోర్స్', 'crore'], ['క్రోర్', 'crore'], ['చూపించండి', 'show'],
];

// Hindi separates words with spaces, so these match from the start of a word; `true` also needs the word to end there
// (so "से" does not match inside "कैसे"). Longer phrases come first.
const botHindi: [string, string, boolean?][] = [
  // General questions (chatbot-general.ts): who are you, real-estate terms, EMI and land areas.
  ['तुम कौन हो', 'who are you', true], ['आप कौन हैं', 'who are you', true], ['आप कौन हो', 'who are you', true], ['कैसे हो', 'how are you', true], ['कैसे हैं', 'how are you', true],
  ['क्या होता है', '_whatis_', true], ['क्या होती है', '_whatis_', true], ['क्या है', '_whatis_', true], ['का मतलब', '_whatis_', true], ['कितने', 'how many', true], ['कितना', 'how many', true],
  ['सेल डीड', 'sale deed'], ['बैनामा', 'sale deed'], ['रजिस्ट्री', 'registration'], ['रजिस्ट्रेशन', 'registration'], ['स्टांप ड्यूटी', 'stamp duty'], ['स्टाम्प ड्यूटी', 'stamp duty'],
  ['दाखिल-खारिज', 'mutation'], ['दाखिल खारिज', 'mutation'], ['म्यूटेशन', 'mutation'], ['पासबुक', 'passbook'], ['सर्वे नंबर', 'survey number'], ['रेरा', 'rera'],
  ['कारपेट एरिया', 'carpet area'], ['वास्तु', 'vastu'], ['इकरारनामा', 'agreement'], ['बयाना', 'token advance'], ['प्रॉपर्टी टैक्स', 'property tax'], ['टैक्स', 'tax'],
  ['होम लोन', 'home loan'], ['लोन', 'loan', true], ['ऋण', 'loan', true], ['ब्याज', 'interest'], ['डाउन पेमेंट', 'down payment'],
  ['साल', 'years', true], ['वर्ष', 'years', true], ['महीने', 'months', true], ['एकड़', 'acres', true], ['एकड', 'acres', true], ['सेंट', 'cents', true], ['गज', 'sq yards', true],
  ['वर्ग फुट', 'sq ft', true], ['वर्ग मीटर', 'sq m', true], ['गुंठा', 'guntha', true], ['गुंठे', 'gunthas', true], ['हेक्टेयर', 'hectare', true],
  ['से कम', '_under_', true], ['के अंदर', '_under_', true], ['के भीतर', '_under_', true], ['तक', '_under_', true],
  ['से ज़्यादा', '_above_', true], ['से ज्यादा', '_above_', true], ['से अधिक', '_above_', true], ['से ऊपर', '_above_', true],
  ['के बीच', '', true], ['बीच', '', true], ['से', 'to', true], ['में', '', true],
  ['लाख', 'lakhs'], ['करोड़', 'crore'], ['करोड', 'crore'], ['हज़ार', 'thousand'], ['हजार', 'thousand'],
  ['बीएचके', 'bhk'], ['बेडरूम', 'bedroom'],
  ['एक', '1', true], ['दो', '2', true], ['तीन', '3', true], ['चार', '4', true], ['पांच', '5', true], ['पाँच', '5', true],
  ['उत्तर-पूर्व', 'north-east'], ['उत्तर पूर्व', 'north-east'], ['ईशान', 'north-east'], ['पूर्व', 'east'], ['पश्चिम', 'west'], ['उत्तर', 'north'], ['दक्षिण', 'south'],
  ['मुखी', 'facing'], ['फेसिंग', 'facing'],
  ['कृषि भूमि', 'farm land'], ['खेती', 'farm land'], ['खेत', 'farm land'], ['फार्म', 'farm'],
  ['अपार्टमेंट', 'apartment'], ['फ्लैट', 'flat'], ['प्लॉट', 'plot'], ['प्लाट', 'plot'], ['ज़मीन', 'land'], ['जमीन', 'land'], ['भूमि', 'land'],
  ['मकान', 'house'], ['घर', 'house'], ['विला', 'villa'], ['दुकान', 'shop'], ['ऑफिस', 'office'], ['कमर्शियल', 'commercial'], ['व्यावसायिक', 'commercial'],
  ['विक्रेता', 'seller'], ['खरीदार', 'buyer'],
  ['किराए', 'rent'], ['किराये', 'rent'], ['किराया', 'rent'], ['बिक्री', 'sale'], ['ख़रीद', 'buy'], ['खरीद', 'buy'],
  ['कीमत का अनुमान', 'price prediction'], ['औसत', 'average'], ['क़ीमत', 'price'], ['कीमत', 'price'], ['दाम', 'price'], ['भाव', 'price'],
  ['नई खोज', 'new search'], ['दिखाओ', 'show'], ['दिखाइए', 'show'], ['दिखाएं', 'show'], ['दिखाएँ', 'show'], ['चाहिए', 'want'], ['ढूंढ', 'search'], ['ढूँढ', 'search'], ['खोज', 'search'],
  ['प्रॉपर्टी', 'property'], ['संपत्ति', 'property'],
  ['आयरा', 'aira', true], ['आइरा', 'aira', true],
  ['नमस्ते', 'hello'], ['नमस्कार', 'hello'], ['हेलो', 'hello'], ['हाय', 'hi'], ['धन्यवाद', 'thanks'], ['शुक्रिया', 'thanks'],
  ['कैसे', 'how'], ['कहाँ', 'where'], ['कहां', 'where'],
  ['शॉर्टलिस्ट', 'shortlist'], ['सेव', 'save'], ['सहेज', 'save'], ['तुलना', 'compare'], ['संपर्क', 'contact'],
  ['ईसी', 'ec'], ['भार प्रमाण पत्र', 'encumbrance'], ['दस्तावेज़', 'documents'], ['दस्तावेज', 'documents'], ['कागज़ात', 'documents'], ['कागजात', 'documents'],
  ['सत्यापित', 'verify'], ['वेरिफाई', 'verify'], ['भरोसा', 'trust'], ['भाषा', 'language'], ['फोटो', 'photos'], ['तस्वीर', 'photos'],
  ['प्रकाशित', 'publish'], ['पब्लिश', 'publish'], ['पासवर्ड भूल', 'forgot password'], ['पासवर्ड', 'password'],
  ['रिपोर्ट', 'reports'], ['टीम', 'team'], ['विज़िट', 'visit'], ['विजिट', 'visit'], ['नक्शा', 'map'], ['मैप', 'map'],
  ['मोबाइल नंबर', 'mobile number'], ['ड्राफ़्ट', 'draft'], ['ड्राफ्ट', 'draft'], ['चैट', 'chats'], ['जवाब', 'reply'], ['पूछताछ', 'enquiry'], ['जोड़', 'add'], ['जोड', 'add'],
  // Voice typing writes spoken English words in Hindi letters.
  ['बी एच के', 'bhk'], ['हाउस', 'house'], ['लैंड', 'land', true], ['रेंट', 'rent', true], ['सेल', 'sale', true], ['अंडर', 'under', true], ['क्रोर', 'crore', true],
];

// Numbers as they are spoken: "యాభై ఐదు లక్షలు", "पचास लाख", "త్రీ బీహెచ్‌కే". They count only right before a money word or BHK,
// because the same letters also occur inside other words.
const botTens: Record<string, number> = { పది: 10, ఇరవై: 20, ముప్పై: 30, నలభై: 40, యాభై: 50, అరవై: 60, డెబ్బై: 70, ఎనభై: 80, తొంభై: 90 };
const botOnes: Record<string, number> = { ఒకటి: 1, ఒక: 1, రెండు: 2, మూడు: 3, నాలుగు: 4, ఐదు: 5, ఆరు: 6, ఏడు: 7, ఎనిమిది: 8, తొమ్మిది: 9 };
const botAmounts: Record<string, number> = {
  పదిహేను: 15, ఒకటిన్నర: 1.5, రెండున్నర: 2.5, ఆరు: 6, ఏడు: 7, ఎనిమిది: 8, తొమ్మిది: 9,
  डेढ़: 1.5, ढाई: 2.5, छह: 6, सात: 7, आठ: 8, नौ: 9, दस: 10, पंद्रह: 15, बीस: 20, पच्चीस: 25, तीस: 30, पैंतीस: 35, चालीस: 40, पैंतालीस: 45, पचास: 50, पचपन: 55, साठ: 60, पैंसठ: 65, सत्तर: 70, पचहत्तर: 75, अस्सी: 80, नब्बे: 90,
};
const botRooms: Record<string, number> = { సింగిల్: 1, వన్: 1, డబుల్: 2, టూ: 2, త్రిబుల్: 3, ట్రిపుల్: 3, త్రీ: 3, ఫోర్: 4, सिंगल: 1, वन: 1, डबल: 2, टू: 2, ट्रिपल: 3, थ्री: 3, फोर: 4, फ़ोर: 4 };

// Telugu and Hindi typed in English letters ("50 lakh se kam ghar", "guntur lo illu kavali").
const botRoman: [string, string][] = [
  ['se kam', '_under_'], ['ke andar', '_under_'], ['tak', '_under_'], ['se zyada', '_above_'], ['se jyada', '_above_'], ['se upar', '_above_'],
  ['kante takkuva', '_under_'], ['lopu', '_under_'], ['lopala', '_under_'], ['takkuva', '_under_'], ['kante ekkuva', '_above_'], ['paina', '_above_'], ['ekkuva', '_above_'],
  ['ke beech', ''], ['madhya', ''], ['nundi', 'to'], ['se', 'to'], ['mein', ''],
  ['lakshalu', 'lakhs'], ['lakshala', 'lakhs'], ['laksha', 'lakhs'], ['karod', 'crore'], ['karor', 'crore'], ['kotlu', 'crore'], ['koti', 'crore'], ['hazaar', 'thousand'], ['hazar', 'thousand'], ['velu', 'thousand'],
  ['ghar', 'house'], ['makaan', 'house'], ['makan', 'house'], ['illu', 'house'], ['indlu', 'house'], ['intlu', 'house'],
  ['zameen', 'land'], ['jameen', 'land'], ['sthalalu', 'plot'], ['sthalam', 'plot'], ['polalu', 'farm land'], ['polam', 'farm land'], ['kheti', 'farm land'], ['dukaan', 'shop'], ['dukan', 'shop'],
  ['kiraaye', 'rent'], ['kiraye', 'rent'], ['kiraya', 'rent'], ['addeku', 'rent'], ['adde', 'rent'],
  ['dikhao', 'show'], ['dikhaiye', 'show'], ['chahiye', 'want'], ['kavali', 'want'], ['chupinchandi', 'show'], ['chupinchu', 'show'],
  ['kaise', 'how'], ['elaa', 'how'], ['ela', 'how'], ['ausat', 'average'], ['sagatu', 'average'], ['dhara', 'price'], ['keemat', 'price'], ['kimat', 'price'],
];

// Words that show "emi" is a loan payment, and the Telugu words that follow "emi" when it means "what".
const botLoanWords = '(?:[Ll]oan|LOAN|[Bb]ank|[Vv]add[iy]|[Ii]nterest|[Mm]onth|\\b[Nn]ela|\\b[Kk]att|[Cc]alculat|[Ll]akh|[Ll]aksh|[Cc]rore|\\b[Kk]oti|%|\\d{5})';
const botAfterWhat = 'ka+[vw]a+li|undh?i|unn[a-z]*|le+du|ka+du|chepp(?:a|ina)[a-z]*|av[ut][a-z]*|ayy?[a-z]*|jar[iu]g[a-z]*|kon[a-z]*|tin[a-z]*|anta[rv][a-z]*|antun[a-z]*|anuk[a-z]*|adag[a-z]*|ma+tla+d[a-z]*|ist[a-z]*|vast[a-z]*|teli[a-z]*|telus[a-z]*|chu+[ds][a-z]*|choo[ds][a-z]*|te+su[a-z]*|ivv[a-z]*';

// Everyday phrases typed in English letters, where people spell the same word in several ways ("evaru nuvvu", "nuvu yevaru").
// These run before the single words above, and whole phrases come before their parts.
const botRomanPhrases: [RegExp, string][] = [
  // A question of one word, sent on its own: "evaru" (who), "peru" (name), "enti" (what). In a longer message these words mean other things.
  [/^\s*(?:y?evar[ua](?:\s+(?:andi|ra|idi))?|kaun|koun|who|ఎవరు(?:\s+(?:మీరు|నువ్వు))?|कौन)[\s?.!]*$/i, ' who are you '],
  [/^\s*(?:peru|na+m|పేరు|नाम)[\s?.!]*$/i, ' your name '],
  [/^\s*(?:y?enti|y?emiti|kya|ఏంటి|ఏమిటి|क्या)[\s?.!]*$/i, ' help '],
  [/\b(?:nuv+u|me+ru|miru)\s+y?evar[ua]\b|\by?evar[ua]\s+(?:nuv+u|me+ru|miru)\b/gi, ' who are you '],
  [/\b(?:tum|tu|aap|ap)\s+(?:kaun|koun|kon)\s+(?:ho|hai|hain|h)\b|\b(?:kaun|koun|kon)\s+(?:ho|hai|hain)\s+(?:tum|tu|aap|ap)\b/gi, ' who are you '],
  [/\b(?:ne+|ni|me+|mi)\s+(?:peru|pe+ru)\s+(?:y?enti|y?emiti|y?e+mi|y?e+m)\b/gi, ' your name '],
  [/\b(?:tumhara|tera|aapka|apka)\s+na+m\s+(?:kya|kia)\b(?:\s+(?:hai|he|h)\b)?/gi, ' your name '],
  [/\b(?:nuv+u|me+ru|miru)\s+y?e+mi?\s+(?:chesta+v?u?|chesta+ru|cheyagala+v?u?|cheyagala+ru)\b/gi, ' what can you do '],
  [/\b(?:tum|aap|ap)\s+(?:kya|kia)\s+(?:kya\s+)?(?:kar\s+sakte|karte)\s+(?:ho|hai|hain)\b/gi, ' what can you do '],
  [/\b(?:(?:nuv+u|me+ru|miru)\s+)?e+la+\s+un+(?:a+vu?|a+ru)\b|\bba+gun+a+(?:ra+|va+)\b/gi, ' how are you '],
  [/\b(?:(?:tum|aap|ap)\s+)?kaise\s+(?:ho|hai|hain)\b|\b(?:kya|kia)\s+ha+l\s+(?:hai|he|h)\b/gi, ' how are you '],
  [/\bante\s+(?:y?enti|y?emiti|y?e+mi)\b|\b(?:kya|kia)\s+(?:hota\s+|hoti\s+)?(?:hai|hain)\b|\bka\s+matlab\b/gi, ' _whatis_ '],
  // "emi" is "what" in Telugu and also a loan EMI. "emi cheyali" is always "what to do"; before the other Telugu words it is "what"
  // unless the message is about loan money or EMI is typed in capitals.
  [/\bemi(?=\s+che(?:y|s|dd?a)[a-z]*\b)/gi, ' emiti '],
  [new RegExp(`(?<!${botLoanWords}[\\s\\S]*)\\b[Ee]mi(?=\\s+(?:${botAfterWhat})\\b)(?![\\s\\S]*${botLoanWords})`, 'g'), ' emiti '],
  [new RegExp(`(?<!${botLoanWords}[\\s\\S]*)(?<=\\b(?:[Ii]di|[Aa]di|[Ii]nka|[Aa]salu|[Ii]pp?udu|[Mm]ari)\\s+)[Ee]mi(?=(?:\\s+(?:andi|ra))?[\\s?.!]*$)`, 'g'), ' emiti '],
  [/\bnamasth?e\b|\bnamaskar(?:am)?\b/gi, ' hello '], [/\bdhanyava+d(?:a+lu|a+l)?\b|\bshukriya+\b/gi, ' thanks '],
  [/\bcho+pinch(?:u|andi)\b|\bchup(?:u|andi)\b/gi, ' show '], [/\bka+[vw]a+li\b/gi, ' want '], [/\bkona+li\b|\bkharidna+\b/gi, ' buy '],
  [/\bekkada\b|\bkaha+n?\b/gi, ' where '],
];

const botZeroWidth = new RegExp('[\\u200B-\\u200D\\uFEFF]', 'g');
const botPrep = (text: string) => text.normalize('NFC').replace(botZeroWidth, '');
const botEscape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const botTeluguRules = botTelugu.map(([from, to]) => [new RegExp(botEscape(botPrep(from)), 'gu'), ` ${to} `] as const);
const botHindiRules = botHindi.map(([from, to, whole]) => [new RegExp(`(?<![\\p{L}\\p{M}])${botEscape(botPrep(from))}${whole ? '(?![\\p{L}\\p{M}])' : ''}`, 'gu'), ` ${to} `] as const);
const botRomanRules = botRoman.map(([from, to]) => [new RegExp(`\\b${botEscape(from)}\\b`, 'gi'), ` ${to} `] as const);
const botAnyOf = (words: Record<string, number>) => Object.keys(words).map(word => botEscape(botPrep(word))).sort((a, b) => b.length - a.length).join('|');
const botValues = new Map(Object.entries({ ...botTens, ...botOnes, ...botAmounts, ...botRooms }).map(([word, value]) => [botPrep(word), value]));
const botMoneyNext = botPrep('(?=\\s*(?:లక్ష|కోటి|కోట్ల|వేల|లాక్|క్రోర్|लाख|करोड़|करोड|हज़ार|हजार))');
const botTensRule = new RegExp(`(?<![\\p{L}\\p{M}])(${botAnyOf(botTens)})(?:\\s*(${botAnyOf(botOnes)}))?${botMoneyNext}`, 'gu');
const botAmountRule = new RegExp(`(?<![\\p{L}\\p{M}])(${botAnyOf(botAmounts)})${botMoneyNext}`, 'gu');
const botRoomRule = new RegExp(`(?<![\\p{L}\\p{M}])(${botAnyOf(botRooms)})${botPrep('(?=\\s*(?:బి|బీ|బెడ్|बी|बेड|bhk|bed))')}`, 'giu');
const botPlaceRules = botPlaceNames.flatMap(([en, te, hi]) => [te, hi].map(name => [new RegExp(botEscape(botPrep(name)), 'gu'), en] as const));

// The script a message is written in, if it is not English letters.
export function botDetectLang(message: string): BotLang | undefined {
  if (/\p{Script=Telugu}/u.test(message)) return 'te';
  if (/\p{Script=Devanagari}/u.test(message)) return 'hi';
  return undefined;
}

// Rewrites a Telugu or Hindi message into the English words the parser understands. English text passes through unchanged,
// apart from Hindi or Telugu words typed in English letters. `places` lists the places that were named in Telugu or Hindi script.
export function botNormalize(message: string): { text: string; places: string[] } {
  let text = botPrep(message);
  // Telugu (౦–౯) and Devanagari (०–९) digits become 0–9.
  text = text.replace(/\p{Nd}/gu, digit => { const code = digit.charCodeAt(0); return code >= 0x0C66 && code <= 0x0C6F ? String(code - 0x0C66) : code >= 0x0966 && code <= 0x096F ? String(code - 0x0966) : digit; });
  const places: string[] = [];
  for (const [pattern, en] of botPlaceRules) text = text.replace(pattern, () => { places.push(en); return ` ${en} `; });
  if (botDetectLang(text)) {
    text = text.replace(botAmountRule, (_, word) => ` ${botValues.get(word)} `).replace(botTensRule, (_, tens, ones) => ` ${botValues.get(tens)! + (ones ? botValues.get(ones)! : 0)} `).replace(botRoomRule, (_, word) => ` ${botValues.get(word)} `);
    // Keep English letters and digits apart from Telugu or Hindi letters: "50లక్షల" → "50 లక్షల".
    text = text.replace(/([\p{Script=Latin}\d])(?=[\p{Script=Telugu}\p{Script=Devanagari}])/gu, '$1 ').replace(/([\p{Script=Telugu}\p{Script=Devanagari}])(?=[\p{Script=Latin}\d])/gu, '$1 ');
    for (const [pattern, to] of botTeluguRules) text = text.replace(pattern, to);
    for (const [pattern, to] of botHindiRules) text = text.replace(pattern, to);
  }
  for (const [pattern, to] of botRomanPhrases) text = text.replace(pattern, to);
  for (const [pattern, to] of botRomanRules) text = text.replace(pattern, to);
  // Telugu and Hindi put "under" after the amount ("50 లక్షల లోపు", "50 लाख तक"); English puts it before.
  text = text.replace(/(\d[\d,]*(?:\.\d+)?\s*(?:lakhs|lakh|crore|thousand|cr|l|k)?)\s*_(under|above)_/gi, ' $2 $1 ').replace(/_(under|above)_/g, ' $1 ');
  text = text.replace(/\s+/g, ' ').trim();
  // "ఈసీ అంటే ఏమిటి" / "ईसी क्या है": "what is" moves to the front, as in English.
  if (text.includes('_whatis_')) text = `what is ${text.replace(/_whatis_/g, ' ')}`.replace(/\s+/g, ' ').trim();
  // "ఎలా సేవ్ చేయాలి" / "सेव कैसे करें": the question word moves to the front, as in English.
  if (/\b(how|where)\b/i.test(text) && !/^(how|where|what|can i|why|when|is it|do i|does)\b/i.test(text)) text = `how ${text}`;
  return { text, places: [...new Set(places)] };
}

// A place name in the reader's language, when it is one we know.
export function botPlaceName(name: string, lang: BotLang) {
  if (lang === 'en') return name;
  const known = botPlaceNames.find(([en]) => en.toLowerCase() === name.toLowerCase());
  return known ? known[lang === 'te' ? 1 : 2] : name;
}

export function botMoney(value: number, lang: BotLang = 'en') {
  if (!Number.isFinite(value)) return '';
  const words = { en: ['Cr', 'L', 'K'], te: ['కోట్లు', 'లక్షలు', 'వేలు'], hi: ['करोड़', 'लाख', 'हज़ार'] }[lang];
  if (value >= 1e7) return `₹${+(value / 1e7).toFixed(2)} ${words[0]}`;
  if (value >= 1e5) return `₹${+(value / 1e5).toFixed(2)} ${words[1]}`;
  if (value >= 1e3) return `₹${+(value / 1e3).toFixed(1)} ${words[2]}`;
  return `₹${Math.round(value)}`;
}

const botKinds: Record<BotLang, Record<string, string>> = {
  en: { Plot: 'plots', Apartment: 'apartments', House: 'houses', Commercial: 'commercial properties', 'Farm land': 'farm land', '': 'properties' },
  te: { Plot: 'ప్లాట్లు', Apartment: 'ఫ్లాట్లు', House: 'ఇళ్లు', Commercial: 'వాణిజ్య ఆస్తులు', 'Farm land': 'వ్యవసాయ భూములు', '': 'ఆస్తులు' },
  hi: { Plot: 'प्लॉट', Apartment: 'फ्लैट', House: 'मकान', Commercial: 'कमर्शियल प्रॉपर्टी', 'Farm land': 'कृषि भूमि', '': 'प्रॉपर्टी' },
};
const botFacings: Record<'te' | 'hi', Record<string, string>> = {
  te: { east: 'తూర్పు ముఖ', west: 'పడమర ముఖ', north: 'ఉత్తర ముఖ', south: 'దక్షిణ ముఖ', 'north-east': 'ఈశాన్య ముఖ', 'north-west': 'వాయువ్య ముఖ', 'south-east': 'ఆగ్నేయ ముఖ', 'south-west': 'నైరుతి ముఖ' },
  hi: { east: 'पूर्व मुखी', west: 'पश्चिम मुखी', north: 'उत्तर मुखी', south: 'दक्षिण मुखी', 'north-east': 'उत्तर-पूर्व मुखी', 'north-west': 'उत्तर-पश्चिम मुखी', 'south-east': 'दक्षिण-पूर्व मुखी', 'south-west': 'दक्षिण-पश्चिम मुखी' },
};

// A short description of a search, such as "2 BHK apartments in Guntur under ₹50 L".
export function botDescribe(q: BotQuery, lang: BotLang = 'en') {
  const kind = botKinds[lang][q.type || ''] ?? botKinds[lang][''];
  const place = [q.locality, q.city].filter(Boolean).map(p => botPlaceName(p as string, lang)).join(', ');
  const m = (v: number) => botMoney(v, lang);
  if (lang === 'en') {
    const parts = [q.bedrooms ? `${q.bedrooms} BHK` : '', q.facing ? `${q.facing}-facing` : '', kind];
    if (q.purpose) parts.push(q.purpose === 'Rent' ? 'for rent' : 'for sale');
    if (place) parts.push(`in ${place}`);
    if (q.minPrice && q.maxPrice) parts.push(`between ${m(q.minPrice)} and ${m(q.maxPrice)}`);
    else if (q.maxPrice) parts.push(`under ${m(q.maxPrice)}`);
    else if (q.minPrice) parts.push(`above ${m(q.minPrice)}`);
    return parts.filter(Boolean).join(' ');
  }
  const te = lang === 'te';
  const price = q.minPrice && q.maxPrice ? (te ? `${m(q.minPrice)} – ${m(q.maxPrice)} మధ్య` : `${m(q.minPrice)} से ${m(q.maxPrice)} के बीच`)
    : q.maxPrice ? `${m(q.maxPrice)} ${te ? 'లోపు' : 'से कम'}` : q.minPrice ? `${m(q.minPrice)} ${te ? 'పైన' : 'से ज़्यादा'}` : '';
  const purpose = q.purpose ? (te ? (q.purpose === 'Rent' ? 'అద్దెకు' : 'అమ్మకానికి') : (q.purpose === 'Rent' ? 'किराए पर' : 'बिक्री के लिए')) : '';
  const facing = q.facing ? botFacings[lang][q.facing] || q.facing : '';
  const parts = te
    ? [place ? `${place}లో` : '', price, q.bedrooms ? `${q.bedrooms} BHK` : '', facing, purpose, kind]
    : [place ? `${place} में` : '', price, q.bedrooms ? `${q.bedrooms} BHK` : '', facing, kind, purpose];
  return parts.filter(Boolean).join(' ');
}

type BotCopy = {
  welcome: Record<BotRole, string>; thanks: string; human: string; unknown: Record<BotRole, string>;
  noPlace: (place: string, cities: string[]) => string; placeChip: (city: string) => string;
  stats: (n: number, desc: string, avg: string, low: string, high: string, rate: string, unit: string) => string;
  noCompare: (desc: string) => string; found: (n: number, desc: string, shown: number) => string;
  loosened: (desc: string, dropped: string[], n: number, relaxed: string) => string;
  none: (desc: string) => string; empty: string;
  labels: Record<'facing' | 'locality' | 'bedrooms' | 'minPrice' | 'maxPrice' | 'purpose' | 'type', string>;
  starters: Record<BotRole, string[]>;
  chips: { under50: string; bhk2: string; rent: string; average: string; fresh: string };
};

export const botCopy: Record<BotLang, BotCopy> = {
  en: {
    welcome: {
      buyer: "Hi! I'm Aira, your iSmart Realty assistant. Tell me what you're looking for, like \"3 BHK house in Vijayawada under 1 crore\", or ask me how something in the app works.",
      seller: "Hi! I'm Aira, your iSmart Realty assistant. I can answer questions about Seller Studio and compare prices of published listings. What would you like to know?",
    },
    thanks: 'Happy to help! Ask me anything else whenever you need.',
    human: 'For a question about a specific property, open it and tap "Start chat with seller". The seller replies in Chats.',
    unknown: {
      buyer: "Sorry, I didn't get that. Try something like \"plots in Amaravati under 40 lakhs\", \"2 BHK for rent\", or ask how to save, compare or contact a seller.",
      seller: "Sorry, I didn't get that. Try asking how to add, publish or price a property, or about chats, documents, team or reports.",
    },
    noPlace: (place, cities) => `There are no published properties in "${place}" right now.${cities.length ? ` Places with listings: ${cities.join(', ')}.` : ''}`,
    placeChip: city => `Properties in ${city}`,
    stats: (n, desc, avg, low, high, rate, unit) => n === 1 ? `Only 1 published listing matches ${desc}. Its asking price is ${avg}.${rate ? ` That is about ${rate} per ${unit}.` : ''} This is an asking price set by the seller, not a valuation.` : `Across ${n} published ${desc}, the average price is ${avg} (lowest ${low}, highest ${high}).${rate ? ` That is about ${rate} per ${unit}.` : ''} These are asking prices set by sellers, not valuations.`,
    noCompare: desc => `I couldn't find published ${desc} to compare.`,
    found: (n, desc, shown) => n === 1 ? `I found 1 match for ${desc}. Tap it to open it.` : `I found ${n} ${desc}${n > shown ? `. Here are the top ${shown}` : ''}. Tap one to open it.`,
    loosened: (desc, dropped, n, relaxed) => `No exact matches for ${desc}. Without the ${dropped.join(' and ')} filter I found ${n === 1 ? `1 match for ${relaxed}` : `${n} ${relaxed}`}:`,
    none: desc => `No published ${desc} right now. Try another city or a bigger budget.`,
    empty: 'There are no published properties right now. Please check again later.',
    labels: { facing: 'facing', locality: 'locality', bedrooms: 'BHK', minPrice: 'minimum price', maxPrice: 'budget', purpose: 'rent or sale', type: 'type' },
    starters: {
      buyer: ['2 BHK flats under 60 lakhs', 'Plots for sale', 'How do I contact a seller?', 'How do I check the EC?'],
      seller: ['How do I add a property?', 'Average price of plots', 'How do I publish a listing?', 'How do I share documents with a buyer?'],
    },
    chips: { under50: 'Under 50 lakhs', bhk2: '2 BHK', rent: 'For rent', average: 'Average price', fresh: 'New search' },
  },
  te: {
    welcome: {
      buyer: 'నమస్కారం! నేను Aira, మీ iSmart Realty అసిస్టెంట్‌ని. మీకు ఏం కావాలో చెప్పండి, ఉదాహరణకు "విజయవాడలో 1 కోటి లోపు 3 BHK ఇల్లు", లేదా యాప్‌లో ఏదైనా ఎలా చేయాలో అడగండి.',
      seller: 'నమస్కారం! నేను Aira, మీ iSmart Realty అసిస్టెంట్‌ని. Seller Studio గురించి మీ ప్రశ్నలకు సమాధానం ఇస్తాను, ప్రచురించిన లిస్టింగ్‌ల ధరలను పోల్చి చూపిస్తాను. ఏం తెలుసుకోవాలనుకుంటున్నారు?',
    },
    thanks: 'సహాయం చేయడం సంతోషం! ఇంకేమైనా కావాలంటే ఎప్పుడైనా అడగండి.',
    human: 'ఒక ఆస్తి గురించి ప్రశ్న ఉంటే, దాన్ని తెరిచి "అమ్మకందారుతో చాట్ ప్రారంభించండి" నొక్కండి. అమ్మకందారు సమాధానం చాట్‌లలో వస్తుంది.',
    unknown: {
      buyer: 'క్షమించండి, అర్థం కాలేదు. "అమరావతిలో 40 లక్షల లోపు ప్లాట్లు", "అద్దెకు 2 BHK" లాగా అడగండి, లేదా సేవ్, పోలిక, అమ్మకందారును సంప్రదించడం ఎలాగో అడగండి.',
      seller: 'క్షమించండి, అర్థం కాలేదు. ఆస్తిని ఎలా జోడించాలి, ప్రచురించాలి లేదా ధర ఎలా నిర్ణయించాలి అని అడగండి, లేదా చాట్‌లు, పత్రాలు, టీమ్, నివేదికల గురించి అడగండి.',
    },
    noPlace: (place, cities) => `"${place}"లో ప్రస్తుతం ప్రచురించిన ఆస్తులు లేవు.${cities.length ? ` లిస్టింగ్‌లు ఉన్న ప్రాంతాలు: ${cities.join(', ')}.` : ''}`,
    placeChip: city => `${city}లో ఆస్తులు`,
    stats: (n, desc, avg, low, high, rate, unit) => `ప్రచురించిన ${n} ${desc} సగటు ధర ${avg} (తక్కువ ${low}, ఎక్కువ ${high}).${rate ? ` అంటే ఒక్కో ${unit}కు సుమారు ${rate}.` : ''} ఇవి అమ్మకందారులు అడుగుతున్న ధరలు, అధికారిక విలువలు కావు.`,
    noCompare: desc => `పోల్చడానికి ప్రచురించిన ${desc} దొరకలేదు.`,
    found: (n, desc, shown) => `${n} ${desc} దొరికాయి.${n > shown ? ` మొదటి ${shown} ఇక్కడ ఉన్నాయి.` : ''} తెరవడానికి ఒకదాన్ని నొక్కండి.`,
    loosened: (desc, dropped, n, relaxed) => `${desc} సరిగ్గా సరిపోయేవి లేవు. ${dropped.join(', ')} ఫిల్టర్ లేకుండా ${n} ${relaxed} దొరికాయి:`,
    none: desc => `ప్రస్తుతం ప్రచురించిన ${desc} లేవు. వేరే నగరం లేదా ఎక్కువ బడ్జెట్ ప్రయత్నించండి.`,
    empty: 'ప్రస్తుతం ప్రచురించిన ఆస్తులు ఏవీ లేవు. తర్వాత మళ్లీ చూడండి.',
    labels: { facing: 'ముఖం', locality: 'ప్రాంతం', bedrooms: 'BHK', minPrice: 'కనీస ధర', maxPrice: 'బడ్జెట్', purpose: 'అద్దె/అమ్మకం', type: 'రకం' },
    starters: {
      buyer: ['60 లక్షల లోపు 2 BHK ఫ్లాట్లు', 'అమ్మకానికి ప్లాట్లు', 'అమ్మకందారును ఎలా సంప్రదించాలి?', 'ఈసీ ఎలా చూడాలి?'],
      seller: ['ఆస్తిని ఎలా జోడించాలి?', 'ప్లాట్ల సగటు ధర', 'లిస్టింగ్‌ను ఎలా ప్రచురించాలి?', 'కొనుగోలుదారుతో పత్రాలు ఎలా పంచుకోవాలి?'],
    },
    chips: { under50: '50 లక్షల లోపు', bhk2: '2 BHK', rent: 'అద్దెకు', average: 'సగటు ధర', fresh: 'కొత్త శోధన' },
  },
  hi: {
    welcome: {
      buyer: 'नमस्ते! मैं Aira हूँ, आपका iSmart Realty असिस्टेंट। बताइए आप क्या ढूंढ रहे हैं, जैसे "विजयवाड़ा में 1 करोड़ से कम 3 BHK मकान", या पूछिए कि ऐप में कोई काम कैसे करें।',
      seller: 'नमस्ते! मैं Aira हूँ, आपका iSmart Realty असिस्टेंट। मैं Seller Studio से जुड़े सवालों के जवाब देता हूँ और प्रकाशित लिस्टिंग की कीमतों की तुलना करता हूँ। आप क्या जानना चाहते हैं?',
    },
    thanks: 'मदद करके खुशी हुई! कुछ और जानना हो तो कभी भी पूछिए।',
    human: 'किसी प्रॉपर्टी के बारे में सवाल हो तो उसे खोलें और "विक्रेता से चैट शुरू करें" दबाएँ। विक्रेता का जवाब चैट में आएगा।',
    unknown: {
      buyer: 'माफ़ कीजिए, मैं समझ नहीं पाया। ऐसे पूछें: "अमरावती में 40 लाख से कम प्लॉट", "किराए पर 2 BHK", या पूछें कि सेव, तुलना या विक्रेता से संपर्क कैसे करें।',
      seller: 'माफ़ कीजिए, मैं समझ नहीं पाया। पूछें कि प्रॉपर्टी कैसे जोड़ें, प्रकाशित करें या उसकी कीमत कैसे तय करें, या चैट, दस्तावेज़, टीम और रिपोर्ट के बारे में पूछें।',
    },
    noPlace: (place, cities) => `"${place}" में अभी कोई प्रकाशित प्रॉपर्टी नहीं है।${cities.length ? ` जिन जगहों पर लिस्टिंग है: ${cities.join(', ')}।` : ''}`,
    placeChip: city => `${city} में प्रॉपर्टी`,
    stats: (n, desc, avg, low, high, rate, unit) => `${n} प्रकाशित ${desc} की औसत कीमत ${avg} है (सबसे कम ${low}, सबसे ज़्यादा ${high})।${rate ? ` यानी लगभग ${rate} प्रति ${unit}।` : ''} ये विक्रेताओं की माँगी गई कीमतें हैं, मूल्यांकन नहीं।`,
    noCompare: desc => `तुलना के लिए कोई प्रकाशित ${desc} नहीं मिली।`,
    found: (n, desc, shown) => `${n} ${desc} मिलीं।${n > shown ? ` पहली ${shown} यहाँ हैं।` : ''} खोलने के लिए किसी एक पर टैप करें।`,
    loosened: (desc, dropped, n, relaxed) => `${desc} से पूरी तरह मेल खाती कोई प्रॉपर्टी नहीं मिली। ${dropped.join(' और ')} फ़िल्टर के बिना ${n} ${relaxed} मिलीं:`,
    none: desc => `अभी कोई प्रकाशित ${desc} नहीं है। कोई दूसरा शहर या ज़्यादा बजट आज़माएँ।`,
    empty: 'अभी कोई प्रकाशित प्रॉपर्टी नहीं है। बाद में फिर देखें।',
    labels: { facing: 'दिशा', locality: 'इलाका', bedrooms: 'BHK', minPrice: 'न्यूनतम कीमत', maxPrice: 'बजट', purpose: 'किराया/बिक्री', type: 'प्रकार' },
    starters: {
      buyer: ['60 लाख से कम 2 BHK फ्लैट', 'बिक्री के लिए प्लॉट', 'विक्रेता से संपर्क कैसे करें?', 'ईसी कैसे देखें?'],
      seller: ['प्रॉपर्टी कैसे जोड़ें?', 'प्लॉट की औसत कीमत', 'लिस्टिंग कैसे प्रकाशित करें?', 'खरीदार के साथ दस्तावेज़ कैसे साझा करें?'],
    },
    chips: { under50: '50 लाख से कम', bhk2: '2 BHK', rent: 'किराए पर', average: 'औसत कीमत', fresh: 'नई खोज' },
  },
};

// FAQ answers in Telugu and Hindi, keyed "role.id" to match the English lists in chatbot.ts.
export const botFaqAnswers: Record<'te' | 'hi', Record<string, string>> = {
  te: {
    'buyer.find': '"అన్వేషించండి" తెరవండి. నగరం, ప్రాంతం లేదా ఆస్తి పేరుతో వెతకండి, ఆపై రకం, ప్రాంతం, ధర, క్రమం ఫిల్టర్లతో జాబితాను తగ్గించండి. లేదా మీకు ఏం కావాలో నాకు చెప్పండి, ఉదాహరణకు "గుంటూరులో 50 లక్షల లోపు 2 BHK".',
    'buyer.save': 'ఆస్తిని తెరిచి "మీ షార్ట్‌లిస్ట్‌కు సేవ్ చేయండి" నొక్కండి. సేవ్ చేసిన ఆస్తులు మెనూలో "సేవ్ చేసినవి"లో ఉంటాయి.',
    'buyer.compare': 'ఆస్తి కార్డుపై "+ పోల్చండి" నొక్కండి, ఆపై మెనూ నుండి "పోల్చండి" తెరిచి గరిష్ఠంగా మూడు ఆస్తులను పక్కపక్కనే చూడండి.',
    'buyer.contact': 'మీ నంబర్ పంచుకోకుండానే iSmart Realtyలో చాట్ చేయడానికి ఆస్తిని తెరిచి "అమ్మకందారుతో చాట్ ప్రారంభించండి" నొక్కండి. అమ్మకందారు మొబైల్ నంబర్ ఇచ్చి ఉంటే "WhatsApp లో సందేశం పంపండి" కూడా నొక్కవచ్చు. ముందుగా సైన్ ఇన్ చేయాలి.',
    'buyer.replies': 'అమ్మకందారుల సమాధానాలు "చాట్‌లు"లో కనిపిస్తాయి. మీకు నోటిఫికేషన్ కూడా వస్తుంది; దాన్ని సెట్టింగ్‌లు → నోటిఫికేషన్‌లులో ఆన్ లేదా ఆఫ్ చేయవచ్చు.',
    'buyer.drafts': 'ఆస్తిపై మీ ప్రశ్నలను పంపకుండానే ప్రైవేట్ డ్రాఫ్ట్‌గా సేవ్ చేయవచ్చు. డ్రాఫ్ట్‌లు, మీరు పంపిన విచారణలు మెనూలో "డ్రాఫ్ట్‌లు"లో ఉంటాయి.',
    'buyer.ec': 'ఆస్తిని తెరిచి ఎన్‌కంబ్రెన్స్ సర్టిఫికేట్ (ఈసీ) బటన్ నొక్కండి. ఏ వివరాలు కావాలో అది చెబుతుంది, అధికారిక రాష్ట్ర రిజిస్ట్రేషన్ వెబ్‌సైట్ (IGRS ఆంధ్రప్రదేశ్ లేదా తెలంగాణ) తెరుస్తుంది; అక్కడ ఈసీని ఉచితంగా వెతకవచ్చు. ఈసీ ఉపయోగపడుతుంది, కానీ డబ్బు చెల్లించే లేదా సంతకం చేసే ముందు అసలు పత్రాలను తప్పక పరిశీలించండి.',
    'buyer.documents': 'ఆస్తిపై అసలు పత్రాలు చూడటానికి అమ్మకందారును అనుమతి అడగవచ్చు. అమ్మకందారు 24 గంటలు, 3 రోజులు లేదా 7 రోజులు అనుమతి ఇవ్వవచ్చు; ఆమోదించిన తర్వాత అది ఆస్తిపై కనిపిస్తుంది.',
    'buyer.tools': 'మ్యాప్ ఆస్తుల స్థానాలను, CRDA పార్సెల్ సరిహద్దులను చూపిస్తుంది. లీగల్ అధికారిక రికార్డు పోర్టల్‌లకు లింకులు ఇస్తుంది, ప్రైవేట్ పత్రాల చెక్‌లిస్ట్‌లను ఉంచుతుంది. CRDA మాస్టర్ ప్లాన్‌లో CRDA ప్లాట్ వివరాలు చూడవచ్చు. ఇవి యాజమాన్యాన్ని గానీ ప్లాట్ అమ్మకానికి ఉందని గానీ నిరూపించవు.',
    'buyer.prediction': 'ఆస్తిని తెరిచి ధర అంచనా చార్ట్ వరకు స్క్రోల్ చేయండి. రాబోయే సంవత్సరాల్లో ఆ ఆస్తి చుట్టూ ధరలు ఎలా మారవచ్చో అది అంచనా వేస్తుంది. ఇది అంచనా మాత్రమే, హామీ కాదు.',
    'buyer.verify': 'iSmart Realty లిస్టింగ్‌లను ధృవీకరించదు. అమ్మకందారులు తమ లిస్టింగ్‌లను తామే ప్రచురిస్తారు; ప్రచురణ యాజమాన్యాన్ని నిరూపించదు. డబ్బు చెల్లించే లేదా సంతకం చేసే ముందు పత్రాలు, ఈసీ పరిశీలించి, ఆస్తిని స్వయంగా సందర్శించండి.',
    'buyer.language': 'సెట్టింగ్‌లు → యాప్ ప్రాధాన్యతలుకు వెళ్లండి. అక్కడ English, తెలుగు లేదా हिन्दी భాష, లైట్ లేదా డార్క్ థీమ్, కిలోమీటర్లు లేదా మైళ్లు ఎంచుకోవచ్చు.',
    'buyer.mobile': 'సెట్టింగ్‌లకు వెళ్లి పైన "ప్రొఫైల్ సవరించండి" నొక్కండి. అక్కడ మీ 10 అంకెల మొబైల్ నంబర్, ప్రొఫైల్ ఫోటో జోడించవచ్చు.',
    'buyer.visit': 'ఆస్తి నుండి అమ్మకందారుతో చాట్ ప్రారంభించి సైట్ సందర్శనకు సమయం నిర్ణయించుకోండి. సందర్శనను గరిష్ఠంగా రెండుసార్లు మార్చవచ్చు, సందర్శనకు 2 గంటల ముందు నుండి మార్చలేరు.',
    'seller.add': '"ప్రాపర్టీలు" తెరిచి "ప్రాపర్టీ జోడించండి" నొక్కండి. రకం, ధర, విస్తీర్ణం, నగరం, ప్రాంతం నింపి, ఫోటోలు, స్థానం జోడించి సేవ్ చేయండి. ప్రచురించే వరకు అది ప్రైవేట్ డ్రాఫ్ట్‌గానే ఉంటుంది.',
    'seller.publish': 'ఆస్తిని తెరిచి "లిస్టింగ్ ప్రచురించండి" నొక్కి, దాన్ని ప్రకటించడానికి మీకు అధికారం ఉందని నిర్ధారించండి. మేనేజర్లు మాత్రమే ప్రచురించగలరు. ప్రచురించిన లిస్టింగ్‌ను మార్చితే మళ్లీ ప్రచురించాలి; "లిస్టింగ్ ఉపసంహరించండి" దాన్ని కొనుగోలుదారులకు కనబడకుండా చేస్తుంది.',
    'seller.photos': 'ఒక్కో లిస్టింగ్‌కు 1 నుండి 8 ఫోటోలు ఉండవచ్చు. ఆస్తిని సవరిస్తున్నప్పుడు వాటిని జోడించండి. ఫోటోలు Cloudinaryలో నిల్వ అవుతాయి, కాబట్టి కొనుగోలుదారు యాప్‌లో త్వరగా లోడ్ అవుతాయి.',
    'seller.enquiries': 'కొనుగోలుదారుల సందేశాలు "చాట్‌లు"లో ఉంటాయి. ఒకదాన్ని తెరిచి సమాధానం ఇవ్వండి, విచారణను అంగీకరించండి లేదా తిరస్కరించండి, దశను మార్చండి, తదుపరి ఫాలో-అప్ సమయం పెట్టండి. కొనుగోలుదారులు మిమ్మల్ని సంప్రదించాలని ఎంచుకుంటే తప్ప మీ పూర్తి మొబైల్ నంబర్ చూడలేరు.',
    'seller.documents': 'ప్రైవేట్ పత్రాలను "పత్రాలు"లో అప్‌లోడ్ చేయండి; అవి ఎన్‌క్రిప్ట్ చేసి నిల్వ అవుతాయి. కొనుగోలుదారు ఒక ఆస్తి అసలు పత్రాలు అడిగితే, ఆస్తిని తెరిచి 24 గంటలు, 3 రోజులు లేదా 7 రోజులు అనుమతి ఇవ్వండి, లేదా తిరస్కరించండి. అనుమతిని ఎప్పుడైనా రద్దు చేయవచ్చు.',
    'seller.location': 'ఆస్తిని సవరిస్తున్నప్పుడు కోఆర్డినేట్లు నమోదు చేయండి లేదా GPS వాడండి, ఆపై పిన్‌ను నిర్ధారించండి. నిర్ధారించిన పిన్‌లు మాత్రమే సమీప ల్యాండ్‌మార్క్‌లతో పాటు కొనుగోలుదారులకు కనిపిస్తాయి.',
    'seller.team': 'మేనేజర్లు టీమ్ సభ్యులను మేనేజర్, ఏజెంట్ లేదా వ్యూయర్‌గా ఆహ్వానించవచ్చు. ఆహ్వానాలు ఒక ఈమెయిల్‌కు మాత్రమే, 72 గంటల్లో గడువు ముగుస్తుంది. ఏజెంట్లు తమకు కేటాయించిన ఆస్తులను మాత్రమే చూడగలరు.',
    'seller.reports': '"నివేదికలు" తెరిచి మీ పైప్‌లైన్, ఇన్వెంటరీ మొత్తాలు, కార్యకలాపాల లాగ్ చూడండి. వాటిని CSVగా ఎగుమతి చేయవచ్చు.',
    'seller.research': '"పరిశోధన"లో CRDA రిఫరెన్స్ శోధన, దిగుమతి, అధికారిక లీగల్ పోర్టల్ లింకులు, పెట్టుబడి దృశ్యాలు ఉన్నాయి; అక్కడ ధర వృద్ధి, అద్దె, నిర్వహణ ఖర్చులు, అమ్మకపు ఖర్చులు మార్చి చూడవచ్చు.',
    'seller.password': 'సైన్-ఇన్ స్క్రీన్‌పై "Forgot password?" నొక్కి, మీ మొబైల్ నంబర్ నమోదు చేసి, వచ్చిన SMS కోడ్ టైప్ చేసి కొత్త పాస్‌వర్డ్ ఎంచుకోండి.',
    'seller.language': 'భాష (English, తెలుగు లేదా हिन्दी), ఇతర ప్రాధాన్యతలు మార్చడానికి సెట్టింగ్‌లు తెరవండి.',
    'seller.pricing': 'ఇలాంటి లిస్టింగ్‌ల సగటు ధర అడగండి, ఉదాహరణకు "గుంటూరులో ప్లాట్ల సగటు ధర"; iSmart Realtyలో ప్రచురించిన లిస్టింగ్‌లతో పోల్చి చెబుతాను.',
  },
  hi: {
    'buyer.find': '"खोजें" खोलें। शहर, इलाके या प्रॉपर्टी के नाम से खोजें, फिर प्रकार, स्थान, कीमत और क्रम फ़िल्टर से सूची छोटी करें। या मुझे बताइए कि आपको क्या चाहिए, जैसे "गुंटूर में 50 लाख से कम 2 BHK"।',
    'buyer.save': 'प्रॉपर्टी खोलें और "अपनी शॉर्टलिस्ट में सहेजें" दबाएँ। सहेजी गई प्रॉपर्टी मेनू में "सहेजे गए" में मिलेंगी।',
    'buyer.compare': 'प्रॉपर्टी कार्ड पर "+ तुलना करें" दबाएँ, फिर मेनू से "तुलना करें" खोलकर तीन तक प्रॉपर्टी साथ-साथ देखें।',
    'buyer.contact': 'अपना नंबर बताए बिना iSmart Realty में चैट करने के लिए प्रॉपर्टी खोलें और "विक्रेता से चैट शुरू करें" दबाएँ। अगर विक्रेता ने मोबाइल नंबर दिया है तो "WhatsApp पर संदेश भेजें" भी दबा सकते हैं। पहले साइन इन करना होगा।',
    'buyer.replies': 'विक्रेताओं के जवाब "चैट" में दिखते हैं। आपको सूचना भी मिलती है, जिसे सेटिंग → सूचनाएँ में चालू या बंद कर सकते हैं।',
    'buyer.drafts': 'प्रॉपर्टी पर अपने सवाल भेजे बिना निजी ड्राफ़्ट के रूप में सहेज सकते हैं। ड्राफ़्ट और भेजी गई पूछताछ मेनू में "ड्राफ़्ट" में हैं।',
    'buyer.ec': 'प्रॉपर्टी खोलें और एन्कम्ब्रेंस सर्टिफिकेट (ईसी) बटन दबाएँ। यह बताता है कि कौन-सी जानकारी चाहिए और राज्य की आधिकारिक रजिस्ट्रेशन वेबसाइट (IGRS आंध्र प्रदेश या तेलंगाना) खोलता है, जहाँ आप ईसी मुफ़्त में खोज सकते हैं। ईसी मददगार है, पर पैसे देने या हस्ताक्षर करने से पहले मूल दस्तावेज़ ज़रूर जाँचें।',
    'buyer.documents': 'प्रॉपर्टी पर आप विक्रेता से मूल दस्तावेज़ देखने की अनुमति माँग सकते हैं। विक्रेता 24 घंटे, 3 दिन या 7 दिन की अनुमति दे सकता है; मंज़ूरी के बाद यह प्रॉपर्टी पर दिखेगा।',
    'buyer.tools': 'मैप प्रॉपर्टी की जगहें और CRDA पार्सल की सीमाएँ दिखाता है। लीगल आधिकारिक रिकॉर्ड पोर्टल के लिंक देता है और निजी दस्तावेज़ चेकलिस्ट रखता है। CRDA मास्टर प्लान में CRDA प्लॉट संदर्भ देख सकते हैं। ये स्वामित्व या प्लॉट के बिकाऊ होने का प्रमाण नहीं हैं।',
    'buyer.prediction': 'प्रॉपर्टी खोलें और कीमत अनुमान चार्ट तक स्क्रॉल करें। यह बताता है कि आने वाले वर्षों में उस प्रॉपर्टी के आसपास कीमतें कैसे बदल सकती हैं। यह सिर्फ़ अनुमान है, गारंटी नहीं।',
    'buyer.verify': 'iSmart Realty लिस्टिंग का सत्यापन नहीं करता। विक्रेता अपनी लिस्टिंग खुद प्रकाशित करते हैं, और प्रकाशन स्वामित्व साबित नहीं करता। पैसे देने या हस्ताक्षर करने से पहले दस्तावेज़ और ईसी जाँचें और प्रॉपर्टी खुद देखें।',
    'buyer.language': 'सेटिंग → ऐप प्राथमिकताएँ में जाएँ। वहाँ English, తెలుగు या हिन्दी भाषा, लाइट या डार्क थीम, और किलोमीटर या मील चुन सकते हैं।',
    'buyer.mobile': 'सेटिंग में जाकर ऊपर "प्रोफ़ाइल संपादित करें" दबाएँ। वहाँ अपना 10 अंकों का मोबाइल नंबर और प्रोफ़ाइल फोटो जोड़ सकते हैं।',
    'buyer.visit': 'प्रॉपर्टी से विक्रेता के साथ चैट शुरू करें और साइट विज़िट का समय तय करें। विज़िट ज़्यादा से ज़्यादा दो बार बदली जा सकती है, और विज़िट से 2 घंटे पहले के भीतर नहीं।',
    'seller.add': '"प्रॉपर्टी" खोलें और "प्रॉपर्टी जोड़ें" दबाएँ। प्रकार, कीमत, क्षेत्रफल, शहर और इलाका भरें, फोटो और स्थान जोड़ें, फिर सहेजें। प्रकाशित करने तक यह निजी ड्राफ़्ट रहती है।',
    'seller.publish': 'प्रॉपर्टी खोलें, "लिस्टिंग प्रकाशित करें" दबाएँ और पुष्टि करें कि आपको इसका विज्ञापन करने का अधिकार है। केवल मैनेजर प्रकाशित कर सकते हैं। प्रकाशित लिस्टिंग बदलने पर उसे फिर से प्रकाशित करना होता है, और "लिस्टिंग वापस लें" उसे खरीदारों से छिपा देता है।',
    'seller.photos': 'हर लिस्टिंग में 1 से 8 फोटो हो सकती हैं। प्रॉपर्टी संपादित करते समय उन्हें जोड़ें। फोटो Cloudinary पर रखी जाती हैं, इसलिए खरीदार ऐप में जल्दी खुलती हैं।',
    'seller.enquiries': 'खरीदारों के संदेश "चैट" में हैं। किसी को खोलकर जवाब दें, पूछताछ स्वीकार या अस्वीकार करें, चरण बदलें और अगला फ़ॉलो-अप तय करें। खरीदार आपका पूरा मोबाइल नंबर तभी देखते हैं जब वे आपसे संपर्क करना चुनते हैं।',
    'seller.documents': 'निजी दस्तावेज़ "दस्तावेज़" में अपलोड करें; वे एन्क्रिप्ट करके रखे जाते हैं। जब कोई खरीदार किसी प्रॉपर्टी के मूल दस्तावेज़ देखना चाहे, तो प्रॉपर्टी खोलकर 24 घंटे, 3 दिन या 7 दिन की अनुमति दें, या अस्वीकार करें। अनुमति कभी भी वापस ले सकते हैं।',
    'seller.location': 'प्रॉपर्टी संपादित करते समय निर्देशांक डालें या GPS इस्तेमाल करें, फिर पिन की पुष्टि करें। केवल पुष्टि किए गए पिन ही आसपास के लैंडमार्क के साथ खरीदारों को दिखते हैं।',
    'seller.team': 'मैनेजर टीम सदस्यों को मैनेजर, एजेंट या व्यूअर के रूप में आमंत्रित कर सकते हैं। आमंत्रण एक ईमेल से बँधा होता है और 72 घंटे में समाप्त हो जाता है। एजेंट केवल अपनी सौंपी गई प्रॉपर्टी देखते हैं।',
    'seller.reports': '"रिपोर्ट" खोलकर अपनी पाइपलाइन, इन्वेंटरी के कुल आँकड़े और गतिविधि लॉग देखें। इन्हें CSV के रूप में निर्यात कर सकते हैं।',
    'seller.research': '"रिसर्च" में CRDA संदर्भ खोज और आयात, आधिकारिक लीगल पोर्टल लिंक और निवेश परिदृश्य हैं, जहाँ कीमत वृद्धि, किराया, रखरखाव लागत और बिक्री लागत बदलकर देख सकते हैं।',
    'seller.password': 'साइन-इन स्क्रीन पर "Forgot password?" दबाएँ, अपना मोबाइल नंबर डालें, आया हुआ SMS कोड लिखें और नया पासवर्ड चुनें।',
    'seller.language': 'भाषा (English, తెలుగు या हिन्दी) और दूसरी प्राथमिकताएँ बदलने के लिए सेटिंग खोलें।',
    'seller.pricing': 'मिलती-जुलती लिस्टिंग की औसत कीमत पूछें, जैसे "गुंटूर में प्लॉट की औसत कीमत", और मैं iSmart Realty पर प्रकाशित लिस्टिंग से तुलना करके बताऊँगा।',
  },
};
