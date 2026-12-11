/// <reference path="../.astro/types.d.ts" />
declare namespace App {
  interface Locals {
    adminSession?: import("./lib/server/auth").Session;
    locale?: import("./lib/i18n").Locale;
    siteSettings?: import("./lib/content/settings").SiteSettings;
  }
}
