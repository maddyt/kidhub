// Languages families can read the app's messages in (PRD F19). Codes are BCP 47; names are in the language itself.
export const LANGUAGES: Record<string, { native: string; english: string; show: string }> = {
  es: { native: 'Español', english: 'Spanish', show: 'Traducir' },
  zh: { native: '中文', english: 'Chinese (Simplified)', show: '翻译' },
  vi: { native: 'Tiếng Việt', english: 'Vietnamese', show: 'Dịch' },
  ar: { native: 'العربية', english: 'Arabic', show: 'ترجمة' },
  fr: { native: 'Français', english: 'French', show: 'Traduire' },
  pt: { native: 'Português', english: 'Portuguese', show: 'Traduzir' },
  hi: { native: 'हिन्दी', english: 'Hindi', show: 'अनुवाद करें' },
  ko: { native: '한국어', english: 'Korean', show: '번역' },
  tl: { native: 'Tagalog', english: 'Tagalog', show: 'Isalin' },
  ru: { native: 'Русский', english: 'Russian', show: 'Перевести' },
  ta: { native: 'தமிழ்', english: 'Tamil', show: 'மொழிபெயர்' },
  ur: { native: 'اردو', english: 'Urdu', show: 'ترجمہ' },
  so: { native: 'Soomaali', english: 'Somali', show: 'Turjun' },
  ht: { native: 'Kreyòl ayisyen', english: 'Haitian Creole', show: 'Tradui' },
  de: { native: 'Deutsch', english: 'German', show: 'Übersetzen' },
  ja: { native: '日本語', english: 'Japanese', show: '翻訳' },
};
export const isLanguage = (c: string | null | undefined): c is string => !!c && c in LANGUAGES;
