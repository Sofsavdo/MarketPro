import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["uz", "ru", "en"],
  defaultLocale: "uz",
  localePrefix: "always",
  // The locale is explicit in every page URL, so an additional locale cookie
  // is redundant. Avoiding it also lets public /uz pages use the edge cache.
  localeCookie: false,
});

export type Locale = (typeof routing.locales)[number];
