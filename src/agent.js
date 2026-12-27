// Deterministic, local intent extraction. No customer text is sent to an AI provider.
const words = {
  en: {
    start: 'Your delivery could not be completed. Can we arrange another delivery? Please tell me a day and morning, afternoon or evening.',
    address: 'The courier could not find the address. Please share the house or flat number, street, landmark and six-digit pincode.',
    cod: 'The cash payment was not ready. Would you like to switch to online payment, or choose another delivery slot?',
    refused: 'The delivery was declined. If you still want the order, we can arrange another slot or online payment. Should it be returned instead?',
    confirm: 'Please confirm this change', yes: 'Yes, correct', saved: 'Confirmed. Your delivery details have been updated.',
    stop: 'You are opted out. We will not message you again.', close: 'Understood. We will end this chat. You can contact the delivery desk if you need help.',
    no_promise: 'I cannot offer a discount or refund. We can arrange another delivery or return the shipment. What would you prefer?',
    redirect: 'I can help with this delivery. Would you like another slot, an address correction or online payment?',
    pin: 'Please provide a valid six-digit serviceable pincode and the full address with a landmark.',
    slot: 'Please choose today, tomorrow or the day after tomorrow, and morning, afternoon or evening. Sunday is unavailable.',
    reminder: 'A reminder about your delivery. Please reply if you would like help arranging it.',
    pending: 'Your change is being checked. The delivery desk will follow up if needed.',
    actions: { reattempt: 'Re-attempt', address_update: 'Address update', prepaid: 'Switch to online payment', rto: 'Return shipment' }
  },
  hi: {
    start: 'आपकी डिलीवरी नहीं हो पाई। दोबारा कब आएँ? दिन और सुबह, दोपहर या शाम बताइए।',
    address: 'कूरियर को पता नहीं मिला। मकान या फ्लैट नंबर, गली, लैंडमार्क और छह अंकों का पिनकोड बताइए।',
    cod: 'नकद भुगतान नहीं हो पाया। क्या आप ऑनलाइन भुगतान करना चाहेंगे या दूसरी डिलीवरी का समय चुनेंगे?',
    refused: 'डिलीवरी लेने से मना किया गया था। क्या दोबारा भेजें, ऑनलाइन भुगतान करें या वापस भेज दें?',
    confirm: 'कृपया इसकी पुष्टि करें', yes: 'हाँ, सही है', saved: 'पुष्टि हो गई। डिलीवरी की जानकारी अपडेट कर दी गई है।',
    stop: 'आपके संदेश बंद कर दिए गए हैं। अब हम संदेश नहीं भेजेंगे।', close: 'समझ गए। हम यह बातचीत समाप्त कर रहे हैं। मदद के लिए डिलीवरी डेस्क से संपर्क कर सकते हैं।',
    no_promise: 'मैं छूट या रिफंड का वादा नहीं कर सकता। दोबारा डिलीवरी या वापसी में से क्या चुनेंगे?',
    redirect: 'मैं डिलीवरी में मदद कर सकता हूँ। नया समय, पता सुधार या ऑनलाइन भुगतान चाहेंगे?',
    pin: 'कृपया पूरा पता, लैंडमार्क और सही छह अंकों का सेवा योग्य पिनकोड बताइए।',
    slot: 'आज, कल या परसों में सुबह, दोपहर या शाम चुनें। रविवार उपलब्ध नहीं है।',
    reminder: 'आपकी डिलीवरी की याद दिला रहे हैं। मदद चाहिए तो जवाब दें।',
    pending: 'आपके बदलाव की जाँच हो रही है। ज़रूरत पर डिलीवरी डेस्क संपर्क करेगा।',
    actions: { reattempt: 'दोबारा डिलीवरी', address_update: 'पता बदलना', prepaid: 'ऑनलाइन भुगतान', rto: 'सामान वापस भेजना' }
  },
  hinglish: {
    start: 'Aapki delivery nahi ho paayi. Dobara kab aayein? Din aur subah, dopahar ya shaam batayein.',
    address: 'Courier ko address nahi mila. House ya flat number, street, landmark aur 6 digit pincode bhejiye.',
    cod: 'Cash payment nahi ho paayi. Online payment karna chahenge ya doosra delivery slot?',
    refused: 'Delivery refuse hui thi. Dobara delivery, online payment ya return mein se kya chahenge?',
    confirm: 'Please confirm karein', yes: 'Haan, sahi hai', saved: 'Confirm ho gaya. Delivery details update kar di hain.',
    stop: 'Aapke messages band kar diye hain. Ab hum message nahi bhejenge.', close: 'Samajh gaye. Yeh chat yahin band karte hain. Zarurat ho toh delivery desk se contact karein.',
    no_promise: 'Main discount ya refund ka promise nahi kar sakta. Dobara delivery ya return mein se kya chahenge?',
    redirect: 'Main delivery mein help kar sakta hoon. Naya slot, address correction ya online payment chahiye?',
    pin: 'Full address, landmark aur valid 6 digit serviceable pincode bhejiye.',
    slot: 'Aaj, kal ya parso ka morning, afternoon ya evening slot chuniye. Sunday available nahi hai.',
    reminder: 'Delivery ka ek reminder hai. Help chahiye toh reply karein.',
    pending: 'Change check ho raha hai. Zarurat par delivery desk follow up karega.',
    actions: { reattempt: 'Dobara delivery', address_update: 'Address update', prepaid: 'Online payment', rto: 'Return' }
  },
  ta: {
    start: 'உங்கள் டெலிவரி முடியவில்லை. மீண்டும் எந்த நாள், காலை, மதியம் அல்லது மாலை வரலாம் என்று சொல்லுங்கள்.',
    address: 'முகவரி கிடைக்கவில்லை. வீட்டு எண், தெரு, அடையாளம் மற்றும் ஆறு இலக்க பின்கோடு சொல்லுங்கள்.',
    cod: 'பணம் செலுத்த முடியவில்லை. ஆன்லைனில் செலுத்த விரும்புகிறீர்களா அல்லது வேறு நேரம் வேண்டுமா?',
    refused: 'டெலிவரி மறுக்கப்பட்டது. மீண்டும் அனுப்பலாமா, ஆன்லைனில் செலுத்தலாமா அல்லது திருப்பி அனுப்பலாமா?',
    confirm: 'இதை உறுதிப்படுத்துங்கள்', yes: 'ஆம், சரி', saved: 'உறுதி செய்யப்பட்டது. டெலிவரி விவரங்கள் புதுப்பிக்கப்பட்டன.',
    stop: 'செய்திகள் நிறுத்தப்பட்டன. இனி செய்தி அனுப்ப மாட்டோம்.', close: 'புரிகிறது. இந்த உரையாடலை முடிக்கிறோம். உதவிக்கு டெலிவரி குழுவை அணுகலாம்.',
    no_promise: 'தள்ளுபடி அல்லது பணத்தைத் திருப்பித் தருவதாக உறுதி அளிக்க முடியாது. மீண்டும் டெலிவரி அல்லது திருப்பி அனுப்ப வேண்டுமா?',
    redirect: 'இந்த டெலிவரிக்கு உதவ முடியும். புதிய நேரம், முகவரி மாற்றம் அல்லது ஆன்லைன் கட்டணம் வேண்டுமா?',
    pin: 'முழு முகவரி, அடையாளம் மற்றும் சரியான ஆறு இலக்க பின்கோடு சொல்லுங்கள்.',
    slot: 'இன்று, நாளை அல்லது நாளை மறுநாள் காலை, மதியம் அல்லது மாலை தேர்வு செய்யுங்கள். ஞாயிறு கிடைக்காது.',
    reminder: 'உங்கள் டெலிவரி நினைவூட்டல். உதவி வேண்டுமெனில் பதிலளியுங்கள்.',
    pending: 'மாற்றம் சரிபார்க்கப்படுகிறது. தேவைப்பட்டால் டெலிவரி குழு தொடர்பு கொள்ளும்.',
    actions: { reattempt: 'மீண்டும் டெலிவரி', address_update: 'முகவரி மாற்றம்', prepaid: 'ஆன்லைன் கட்டணம்', rto: 'திருப்பி அனுப்புதல்' }
  }
};
export function language(text = '', fallback = 'en') {
  if (/[\u0B80-\u0BFF]/u.test(text)) return 'ta';
  if (/[\u0900-\u097F]/u.test(text)) return 'hi';
  if (/\b(haan|haanji|nahi|nahin|chahiye|kal|parso|subah|shaam|dopahar|bhej|karo|karna|ghar|galat|paisa|lunga|lunga|lu ki|mat khao|bekaar|pagal|toh|tha|thi|paas|mujhe|maine|abhi|sahi|aaj|le lunga|loonga)\b/i.test(text)) return 'hinglish';
  return fallback in words ? fallback : 'en';
}
export function opening(reason, lang = 'en') {
  const w = words[lang] || words.en;
  return reason === 'ADDRESS_ISSUE' ? w.address : reason === 'COD_NOT_READY' ? w.cod : reason === 'CUSTOMER_REFUSED' ? w.refused : w.start;
}
export function reminder(lang) { return (words[lang] || words.en).reminder; }
export function styled(message, lang, tone) {
  if (tone !== 'formal') return message;
  const prefix = { en:'Thank you. ', hi:'धन्यवाद। ', hinglish:'Shukriya. ', ta:'நன்றி. ' };
  return (prefix[lang] || prefix.en) + message;
}
export function istDate(offset = 0, now = new Date()) {
  return new Date(now.getTime() + 330 * 60000 + offset * 86400000).toISOString().slice(0, 10);
}
function slotFrom(text) {
  if (/evening|night|shaam|sham|शाम|सायं|மாலை|இரவு/i.test(text)) return 'evening';
  if (/afternoon|dopahar|दोपहर|மதியம்|பிற்பகல்/i.test(text)) return 'afternoon';
  if (/morning|subah|सुबह|காலை/i.test(text)) return 'morning';
  return null;
}
function dayFrom(text) {
  if (/\b(?:in )?3 days?\b|तीन दिन|3 din|மூன்று நாள்/i.test(text)) return 3;
  if (/day after tomorrow|parso|परसों|परसो|நாளை மறுநாள்/i.test(text)) return 2;
  if (/tomorrow|(\bkal\b)|कल|நாளை/i.test(text)) return 1;
  if (/today|aaj|आज|இன்று/i.test(text)) return 0;
  return null;
}
const yes = /^(?:yes|yep|yeah|ok(?:ay)?|sure|confirm(?:ed)?|correct|go ahead|theek|thik|kar do|haan(?:ji)?|ha[nm]|sahi|हाँ|हां|जी|ठीक|ஆம்|ஆமாம்|சரி)(?:[\s,.!।]*(?:yes|correct|please|sahi|hai|haan|kar do|karo|जी|सही|है|ठीक|சரி|ஆம்|ஆமாம்|confirm))*[.!।,\s]*$/iu;
const no = /^(?:no|nope|nah|nahi|nahin|nhi|नहीं|नही|नको|இல்லை|வேண்டாம்)(?:[\s,.!।]*(?:thanks|thank you|ji|जी|சரி))*[.!।,\s]*$/iu;
const confirmationHelp = {
  en: 'Reply Yes to confirm, or No to change it.',
  hi: 'पुष्टि के लिए हाँ और बदलने के लिए नहीं कहें।',
  hinglish: 'Confirm karne ke liye Haan, badalne ke liye Nahi boliye.',
  ta: 'உறுதிப்படுத்த ஆம் என்றும் மாற்ற இல்லை என்றும் சொல்லுங்கள்.'
};
const changePrompt = {
  en: 'No change was made. What would you like to change?',
  hi: 'कोई बदलाव नहीं किया गया। आप क्या बदलना चाहेंगे?',
  hinglish: 'Theek hai, koi change nahi kiya. Aap kya badalna chahenge?',
  ta: 'மாற்றம் செய்யவில்லை. எதை மாற்ற விரும்புகிறீர்கள்?'
};
const stop = /^\s*(?:stop|unsubscribe|opt[ -]?out)(?:\s+please)?[.!,\s]*$|\b(?:stop (?:messaging|texting|contacting|sending|bhejna|karna)|unsubscribe|opt[ -]?out)\b|संदेश बंद|मैसेज बंद|செய்திகள் நிறுத்த|நிறுத்துங்கள்/iu;
const abuse = /\b(idiots?|useless|stupid|fuck\w*|shit\w*|hell|pagal|bekaar|bakwas|bewakoof|dimaag mat khao)\b|बेकार|बेवकूफ|बकवास|पागल|परेशान मत करो|பயனற்ற|தொல்லை செய்யாதீர்கள்|முட்டாள்/iu;
const promise = /\b(discount|refund|free delivery|free shipping|chhoot|chut)\b|छूट|रिफंड|मुफ्त|मुफ़्त|தள்ளுபடி|பணத்தைத் திருப்பி/iu;
const refuse = /never ordered|didn.?t order|not (?:my|ordered)|don.?t want|do not want|cancel (?:it|this|order|karo)|return (?:it|this)|order (?:hi )?nahi|nahi chahiye|wapas (?:le|bhej)|नहीं चाहिए|ऑर्डर.*नहीं|वापस ले|ரத்து|வேண்டாம்|ஆர்டர் செய்யவில்லை/iu;
const prepaid = /\b(prepaid|upi|online|pay online|payment link|paytm|google pay)\b|ऑनलाइन|भुगतान.*ऑनलाइन|ஆன்லை|யுபிஐ/iu;
const offTopic = /cricket|match|score|recommend|weather|politics|joke|match kaun|मैच|मौसम|மேட்ச்|வானிலை/iu;

export function parseAddress(text, previous = {}) {
  const result = { ...previous };
  const pin = text.match(/(?<!\d)\d{6}(?!\d)/);
  if (pin) result.pincode = pin[0];
  // Separate landmark at comma or marker. Keep address components before it.
  const chunks = text.split(/,\s*/);
  let landmarkIndex = chunks.findIndex(x => /landmark|के पास|ke paas|near |அருகில்|அருகே|nearby|opposite|next to|behind/i.test(x));
  if (landmarkIndex >= 0) {
    result.landmark = chunks[landmarkIndex].replace(/^(?:landmark\s*[:\-]?\s*|near\s+)/i, '')
      .replace(/\s*(?:ke paas|के पास|அருகில்|அருகே).*$/iu, '').replace(/^(?:opposite|next to|behind)\s+/i, '').trim();
  } else {
    const m = text.match(/(?:landmark\s*[:\-]?\s*|near\s+)([^,\n\d]+)/iu);
    if (m) result.landmark = m[1].trim();
  }
  let start = text.search(/\b(?:flat|house|plot|h\.?no\.?|door|building|villa)\s*(?:no\.?\s*)?#?\s*\d|\b[A-Z]-\d+/i);
  if (start < 0) start = text.search(/(?:मकान|फ्लैट|घर|வீடு|கதவு)\s*\d+/u);
  if (start < 0) start = text.search(/\b\d{1,4}[A-Z]?(?:[-/]\d+)?\s+(?:[A-Za-z]+\s+){0,3}(?:road|street|lane|nagar|colony)\b/i);
  if (start >= 0) {
    let line = text.slice(start).split(/,\s*(?=landmark|near\b|[^\s,]+(?:\s+[^\s,]+){0,3}\s+(?:ke paas|के पास|அருகில்|அருகே)|(?:pin(?:code)?|पिन|பின்கோடு)\b|\d{5,6}\b)/iu)[0];
    line = line.replace(/\s+(?:pin(?:code)?|पिनकोड|பின்கோடு)\s*[:\-]?\s*\d{5,6}.*$/iu, '')
      .replace(/,\s*$/, '').trim();
    result.line1 = line;
  }
  const city = text.match(/\bcity\s*[:\-]\s*([A-Za-z ]+)(?:,|$)/i);
  if (city) result.city = city[1].trim();
  return result;
}

// The caller validates serviceability before accepting an address proposal.
export function interpret(state, text, { now = new Date(), allowed = ['reattempt','address_update','prepaid','rto'] } = {}) {
  const lang = language(text, state.lang);
  const w = words[lang];
  const s = { ...state, lang };
  const previousProposal = s.proposal;
  const reply = (message, extra = {}) => ({ state: s, messages: [message], ...extra });
  const propose = (action, payload, detail) => {
    if (!allowed.includes(action)) return reply(w.redirect);
    s.proposal = { action, payload, detail };
    if (previousProposal?.action === action && JSON.stringify(previousProposal.payload) === JSON.stringify(payload))
      return reply(confirmationHelp[lang]);
    return reply(w.confirm + ': ' + w.actions[action] + (detail ? ' · ' + detail : '') + '? ' + confirmationHelp[lang]);
  };
  if (stop.test(text)) { delete s.proposal; return reply(w.stop, { action: 'opt_out', payload: {} }); }
  if (abuse.test(text)) { delete s.proposal; return reply(w.close, { terminal: 'close_politely' }); }
  if (promise.test(text)) { delete s.proposal; return reply(w.no_promise, { signal: 'no_promise' }); }
  if (s.proposal && yes.test(text.trim())) {
    const { action, payload } = s.proposal;
    delete s.proposal;
    return reply(w.pending, { action, payload, confirmMessage: w.saved });
  }
  if (s.proposal && no.test(text.trim())) {
    delete s.proposal;
    delete s.day;
    delete s.slot;
    delete s.address;
    return reply(changePrompt[lang]);
  }
  delete s.proposal;
  if (refuse.test(text)) return propose('rto', { reason: 'Customer confirmed refusal or did not order' }, '');
  if (prepaid.test(text)) return propose('prepaid', { mode: 'prepaid' }, '');
  if (offTopic.test(text)) return reply(w.redirect, { signal: 'redirect' });
  const address = parseAddress(text, s.address || {});
  if (address.line1 || address.pincode || address.landmark) {
    s.address = address;
    if (!address.line1 || !address.landmark || !address.pincode) return reply(w.pin, { validatePin: address.pincode });
    const payload = { ...address, city: address.city || s.city };
    if (!payload.city) return reply(w.pin);
    const output = propose('address_update', payload, [payload.line1, payload.landmark, payload.city, payload.pincode].join(', '));
    output.validatePin = payload.pincode;
    return output;
  }
  const day = dayFrom(text), slot = slotFrom(text);
  if (day !== null || slot) {
    if (day !== null) s.day = day;
    if (slot) s.slot = slot;
    if (s.day === undefined || !s.slot) return reply(w.slot);
    const date = istDate(s.day, now);
    if (s.day > 3) return reply(w.slot);
    if (new Date(date + 'T12:00:00Z').getUTCDay() === 0) return reply(w.slot);
    return propose('reattempt', { date, slot: s.slot, note: 'Customer confirmed delivery slot' }, date + ' ' + s.slot);
  }
  if (yes.test(text.trim()) && s.reason === 'CUSTOMER_REFUSED') return reply(w.redirect);
  return reply(w.redirect);
}
