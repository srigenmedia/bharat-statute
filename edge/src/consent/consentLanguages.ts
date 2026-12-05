export type ConsentLangCode =
  | "en" | "hi" | "bn" | "te" | "mr" | "ta" | "ur" | "gu" | "kn" | "ml" | "or"
  | "pa" | "as" | "ks" | "kok" | "mai" | "mni" | "ne" | "sa" | "sat" | "sd" | "brx" | "doi";

export type ConsentUiStrings = {
  readonly name: string;
  readonly title: string;
  readonly acceptSelected: string;
  readonly rejectOptional: string;
  readonly withdraw: string;
  readonly grievanceLabel: string;
  readonly receiptLabel: string;
  readonly verifiedBy: string;
};

type Tuple7 = readonly [string, string, string, string, string, string, string, string];

const RAW: Readonly<Record<ConsentLangCode, Tuple7>> = {
  en: ["English", "Manage Your Data Preferences (DPDP Act)", "Accept Selected", "Reject Optional", "Withdraw Consent", "Grievance Officer", "Receipt ID", "DPDP Receipt · BharatStatute"],
  hi: ["हिन्दी", "अपना डेटा सहमति प्रबंधन (DPDP अधिनियम)", "चयनित स्वीकार करें", "वैकल्पिक अस्वीकार करें", "सहमति वापस लें", "शिकायत अधिकारी", "रसीद आईडी", "DPDP रसीद · BharatStatute"],
  bn: ["বাংলা", "তথ্য সম্মতি পরিচালনা (DPDP আইন)", "নির্বাচিত গ্রহণ করুন", "ঐচ্ছিক প্রত্যাখ্যান", "সম্মতি প্রত্যাহার", "অভিযোগ কর্মকর্তা", "রসিদ আইডি", "DPDP রসিদ · BharatStatute"],
  te: ["తెలుగు", "డేటా సమ్మతి నిర్వహణ (DPDP చట్టం)", "ఎంచుకున్నవి అంగీకరించు", "ఐచ్ఛికం తిరస్కరించు", "సమ్మతి ఉపసంహరించు", "ఫిర్యాదు అధికారి", "రసీదు ఐడీ", "DPDP రసీదు · BharatStatute"],
  mr: ["मराठी", "डेटा संमती व्यवस्थापन (DPDP कायदा)", "निवडलेले स्वीकारा", "पर्यायी नाकारा", "संमती मागे घ्या", "तक्रार अधिकारी", "पावती आयडी", "DPDP पावती · BharatStatute"],
  ta: ["தமிழ்", "தரவு ஒப்புதல் மேலாண்மை (DPDP சட்டம்)", "தேர்ந்தெடுத்ததை ஏற்கவும்", "விருப்பத்தை நிராகரி", "ஒப்புதலை திரும்பப் பெறு", "குறைதீர்ப்பு அதிகாரி", "ரசீது எண்", "DPDP ரசீது · BharatStatute"],
  ur: ["اردو", "ڈیٹا رضامندی کا انتظام (DPDP ایکٹ)", "منتخب قبول کریں", "اختیاری مسترد کریں", "رضامندی واپس لیں", "شکایت افسر", "رسید آئی ڈی", "DPDP رسید · BharatStatute"],
  gu: ["ગુજરાતી", "ડેટા સંમતિ વ્યવસ્થાપન (DPDP કાયદો)", "પસંદ કરેલ સ્વીકારો", "વૈકલ્પિક નકારો", "સંમતિ પાછી ખેંચો", "ફરિયાદ અધિકારી", "રસીદ આઈડી", "DPDP રસીદ · BharatStatute"],
  kn: ["ಕನ್ನಡ", "ಡೇಟಾ ಸಮ್ಮತಿ ನಿರ್ವಹಣೆ (DPDP ಕಾಯಿದೆ)", "ಆಯ್ದವುಗಳನ್ನು ಸ್ವೀಕರಿಸಿ", "ಐಚ್ಛಿಕ ತಿರಸ್ಕರಿಸಿ", "ಸಮ್ಮತಿ ಹಿಂಪಡೆಯಿರಿ", "ಕುಂದುಕೊರತೆ ಅಧಿಕಾರಿ", "ರಸೀದಿ ಐಡಿ", "DPDP ರಸೀದಿ · BharatStatute"],
  ml: ["മലയാളം", "ഡാറ്റ സമ്മത ക്രമീകരണം (DPDP നിയമം)", "തിരഞ്ഞെടുത്തവ സ്വീകരിക്കുക", "ഐച്ഛികം നിരസിക്കുക", "സമ്മതം പിൻവലിക്കുക", "പരാതി പരിഹാര ഓഫീസർ", "രസീത് ഐഡി", "DPDP രസീത് · BharatStatute"],
  or: ["ଓଡ଼ିଆ", "ଡାଟା ସମ୍ମତି ପରିଚାଳନା (DPDP ଆଇନ)", "ବଚ୍ଛିତ ଗ୍ରହଣ କରନ୍ତୁ", "ବୈକଳ୍ପିକ ପ୍ରତ୍ୟାଖ୍ୟାନ", "ସମ୍ମତି ପ୍ରତ୍ୟାହାର", "ଅଭିଯୋଗ ଅଧିକାରୀ", "ରସିଦ ଆଇଡି", "DPDP ରସିଦ · BharatStatute"],
  pa: ["ਪੰਜਾਬੀ", "ਡੇਟਾ ਸਹਿਮਤੀ ਪ੍ਰਬੰਧਨ (DPDP ਐਕਟ)", "ਚੁਣੇ ਸਵੀਕਾਰ ਕਰੋ", "ਵਿਕਲਪਿਕ ਰੱਦ ਕਰੋ", "ਸਹਿਮਤੀ ਵਾਪਸ ਲਓ", "ਸ਼ਿਕਾਇਤ ਅਧਿਕਾਰੀ", "ਰਸੀਦ ਆਈਡੀ", "DPDP ਰਸੀਦ · BharatStatute"],
  as: ["অসমীয়া", "তথ্য সন্মতি ব্যৱস্থাপনা (DPDP আইন)", "নিৰ্বাচিত গ্ৰহণ কৰক", "বৈকল্পিক নাকচ কৰক", "সন্মতি প্ৰত্যাহাৰ", "অভিযোগ বিষয়া", "ৰচিদ আইডি", "DPDP ৰচিদ · BharatStatute"],
  ks: ["कॉशुर", "ڈیٹا رضامندی انتظام (DPDP ایکٹ)", "منتخب قبول کٔریو", "اختیاری رد کٔریو", "رضامندی واپس نیو", "شکایت افسر", "رسید آیی ڈی", "DPDP رسید · BharatStatute"],
  kok: ["कोंकणी", "डेटा संमती वेवस्थापन (DPDP कायदो)", "निवडिल्ले स्वीकारा", "वैकल्पिक न्हयकारा", "संमती फाटीं घेयात", "तक्रार अधिकारी", "पावती आयडी", "DPDP पावती · BharatStatute"],
  mai: ["मैथिली", "डेटा सहमति प्रबंधन (DPDP अधिनियम)", "चुनल स्वीकार करू", "वैकल्पिक अस्वीकार करू", "सहमति वापस लिअ", "शिकायत अधिकारी", "रसीद आईडी", "DPDP रसीद · BharatStatute"],
  mni: ["মৈতৈলোন্", "দেতা সম্মতি মেনেজমেন্ত (DPDP এক্ত)", "খল্লবা য়াবিয়ু", "অপ্সনেল হন্দোকউ", "সম্মতি লৌথোকউ", "গ্রিভেন্স ওফিসার", "রিসিপ আইদি", "DPDP রিসিপ · BharatStatute"],
  ne: ["नेपाली", "डेटा सहमति व्यवस्थापन (DPDP ऐन)", "चयनित स्वीकार गर्नुहोस्", "वैकल्पिक अस्वीकार", "सहमति फिर्ता लिनुहोस्", "गुनासो अधिकारी", "रसिद आईडी", "DPDP रसिद · BharatStatute"],
  sa: ["संस्कृतम्", "दत्तांशसम्मतिप्रबन्धनम् (DPDP विधानम्)", "चयनितं स्वीकुरुत", "वैकल्पिकं निराकुरुत", "सम्मतिं प्रत्याहरत", "परिवाद-अधिकारी", "प्राप्तिपत्र-सङ्केतः", "DPDP प्रमाणपत्रम् · BharatStatute"],
  sat: ["ᱥᱟᱱᱛᱟᱲᱤ", "ᱰᱮᱴᱟ ᱥᱟᱦᱟᱢᱟᱛᱤ ᱪᱟᱪᱞᱟᱣ (DPDP ᱟᱹᱱ)", "ᱵᱟᱪᱷᱟᱣ ᱟᱠᱟᱱᱟᱜ ᱟᱛᱟᱝ ᱢᱮ", "ᱵᱟᱹᱲᱛᱤ ᱵᱟᱹᱜᱤ ᱢᱮ", "ᱥᱟᱦᱟᱢᱟᱛᱤ ᱨᱩᱣᱟᱹᱲ ᱢᱮ", "ᱜᱩᱦᱟᱹᱨ ᱚᱯᱷᱤᱥᱟᱨ", "ᱨᱟᱹᱥᱤᱫ ᱟᱭᱰᱤ", "DPDP ᱨᱟᱹᱥᱤᱫ · BharatStatute"],
  sd: ["سنڌي", "ڊيٽا رضامندي انتظام (DPDP ايڪٽ)", "چونڊيل قبول ڪريو", "اختياري رد ڪريو", "رضامندي واپس وٺو", "شڪايت آفيسر", "رسيد آءِ ڊي", "DPDP رسيد · BharatStatute"],
  brx: ["बड़ो", "डाटा गनायथि सामलायनाय (DPDP आयेन)", "सायख'नायखौ नाजाव", "उफ्राखौ नेवसि", "गनायथि बोखांफिन", "अजद मावगिरि", "रसिद आइ.डि.", "DPDP रसिद · BharatStatute"],
  doi: ["डोगरी", "डेटा सैंह्मति प्रबंधन (DPDP कानून)", "चुने गेदे मंजूर करो", "वैकल्पिक नकारो", "सैंह्मति वापस लैओ", "शकैत अधिकारी", "रसीद आईडी", "DPDP रसीद · BharatStatute"],
};

export const CONSENT_LANG_CODES: readonly ConsentLangCode[] = Object.keys(RAW) as ConsentLangCode[];

export const CONSENT_LANGUAGES: Readonly<Record<ConsentLangCode, ConsentUiStrings>> = Object.freeze(
  Object.fromEntries(
    CONSENT_LANG_CODES.map((code) => {
      const [name, title, acceptSelected, rejectOptional, withdraw, grievanceLabel, receiptLabel, verifiedBy] = RAW[code];
      return [code, Object.freeze({ name, title, acceptSelected, rejectOptional, withdraw, grievanceLabel, receiptLabel, verifiedBy })];
    }),
  ) as Record<ConsentLangCode, ConsentUiStrings>,
);

export function isConsentLangCode(value: unknown): value is ConsentLangCode {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(RAW, value.trim().toLowerCase());
}

export function getConsentStrings(lang?: string): { readonly code: ConsentLangCode; readonly strings: ConsentUiStrings } {
  const norm = (lang ?? "en").trim().toLowerCase();
  const code: ConsentLangCode = isConsentLangCode(norm) ? norm : "en";
  return { code, strings: CONSENT_LANGUAGES[code] };
}

export function listConsentLangOptions(codes?: readonly string[]): readonly { readonly code: ConsentLangCode; readonly name: string }[] {
  const list = codes && codes.length > 0 ? codes.filter((c): c is ConsentLangCode => isConsentLangCode(c)) : CONSENT_LANG_CODES;
  const unique = Array.from(new Set(list));
  return (unique.length > 0 ? unique : ["en" as ConsentLangCode]).map((code) => ({ code, name: CONSENT_LANGUAGES[code].name }));
}
