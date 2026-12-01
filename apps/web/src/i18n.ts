import { createI18n } from "vue-i18n";
import ru from "./locales/ru";
import kk from "./locales/kk";
import en from "./locales/en";
export const languages = { ru: "Русский", kk: "Қазақша", en: "English" };
export type Locale = keyof typeof languages;
function initialLocale(): Locale {
  const saved = localStorage.getItem("everyday.language");
  if (saved && Object.hasOwn(languages, saved)) return saved as Locale;
  for (const tag of navigator.languages) {
    const language = tag.toLowerCase().split("-")[0];
    if (Object.hasOwn(languages, language)) return language as Locale;
  }
  return "ru";
}
export const i18n = createI18n({
  legacy: false,
  locale: initialLocale(),
  fallbackLocale: "ru",
  messages: { ru, kk, en },
});
export const dictionaries = { ru, kk, en };
