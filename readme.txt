=== FrontConsent ===
Contributors: davidperez, sacrajaimez, alexcm13, closetechnology, amulero
Tags: cookies, consent, gdpr, cookie notice, aepd
Requires at least: 5.8
Tested up to: 7.2
Stable tag: 1.0.4
Version: 1.0.3
License: GPLv2 or later
License URI: http://www.gnu.org/licenses/gpl-2.0.html

GDPR/ePrivacy-compliant cookie consent banner for WordPress, following the Spanish AEPD guide.

== Description ==

FrontConsent shows a lightweight, configurable cookie consent banner with Accept and Reject actions, following the guide published by Spain's AEPD (Agencia Española de Protección de Datos) as well as GDPR/ePrivacy requirements. Rejecting costs the visitor the same number of clicks as accepting, no non-essential cookie is set before the visitor decides, and the decision can be changed at any time.

Choose between a full-width bottom bar, a boxed panel (bottom-left or bottom-right) or a centered popup, and customize the message, button labels, cookie policy page, accent color and cookie expiration.

**Google Consent Mode v2:**
Google Tag Manager and/or GA4 are only requested and loaded after a visitor accepts — never before — and returning visitors who already accepted get the scripts on normal page load. Implements Google Consent Mode v2, so it also holds back tracking from other analytics/ads plugins that respect it — including **Google Site Kit** — until the visitor decides.

**Tracking integrations:**
Paste a Google Tag Manager or GA4 ID (or install snippet), or a Clientify, Brevo or ChatGPT Ads snippet, and FrontConsent automatically detects which tool it belongs to and only loads it after consent.

**Acceptance stats:**
The settings page shows a simple accepted/rejected acceptance-rate stat (site administrators are excluded from the count).

**Advanced Cookie Management (FrontConsent PRO):**
Extend Cookie Notice with separate Necessary, Analytics and Marketing preferences, a customizable preferences dialog and a reusable trigger that lets visitors update their choices later. Google Ads, Meta Pixel and Microsoft Clarity only run after the relevant category is accepted. It also supports the official Meta Pixel for WordPress plugin by holding its Pixel and Conversions API signals until Marketing consent.

More information in the [FrontConsent PRO](https://close.technology/en/wordpress-plugins/frontconsent-pro/?utm_source=WordPressORGReadme&utm_medium=link&utm_campaign=frontconsent) page.

== Installation ==

1. Upload the plugin files to the `/wp-content/plugins/frontconsent` directory, or install the plugin through the WordPress plugins screen directly.
2. Activate the plugin through the 'Plugins' screen in WordPress.
3. Configure the banner under Settings → FrontConsent.

== Frequently Asked Questions ==

= I was using FrontBlocks' Cookie Notice. What happens now? =

Activating FrontConsent copies your existing Cookie Notice settings and acceptance/rejection stats from FrontBlocks into FrontConsent automatically, and turns off FrontBlocks' own banner so only one is ever shown.

= Does this store consent records for audit purposes? =

The free version keeps a simple aggregate accepted/rejected count. Per-visitor consent logging and cookie scanning are part of the planned Pro version.

= Can I import my settings from GDPR Cookie Compliance? =

Yes. If its settings are found, FrontConsent shows an "Import settings" button on its settings page. It imports Google Analytics 4 and Google Tag Manager IDs from the Integrations tab (including the GTM4WP integration, using the container ID configured in GTM4WP), plus the banner text, button labels, consent expiration and position, without overwriting anything you already configured in FrontConsent. Integrations FrontConsent has no equivalent for (Google Ads, Meta Pixel, Microsoft Advertising, Microsoft Clarity, reCAPTCHA blocker) are listed as not imported. The other plugin is never modified: deactivate it yourself after checking the result.

= Does FrontConsent hold back WooCommerce order attribution cookies? =

Yes. WooCommerce's order attribution scripts (`sourcebuster-js` and `wc-order-attribution`) set `sbjs_*` cookies on the first page view, so FrontConsent keeps them inert and runs them only after the visitor accepts. Use the `frcn_cookie_notice_gated_script_handles` filter to change the list, or return an empty array to disable this.

= Does FrontConsent work with PixelYourSite? =

Yes. FrontConsent keeps PixelYourSite's script and its helper libraries inert and runs them only after the visitor accepts, so no pixel loads and no `pys_*` cookie is set before that. It also answers PixelYourSite's `pys_check_consent_by_gdpr` filter, so events PixelYourSite sends from the server (such as Meta Conversions API) wait for consent too. Use the `frcn_cookie_notice_pixelyoursite_consent` filter to change the decision per pixel.

= What happens to analytics cookies when a visitor rejects or withdraws consent? =

FrontConsent deletes them. Rejecting, withdrawing an earlier acceptance from the cookie icon, or visiting again after rejecting removes the known tracking cookies (Google Analytics `_ga`/`_ga_*`/`_gid`/`_gat*`, Google Ads `_gcl_*`, Meta Pixel `_fbp`/`_fbc`, Microsoft Clarity `_clck`/`_clsk`, Brevo `sib_cuid`, WooCommerce `sbjs_*` and PixelYourSite `pys_*`/`pysTrafficSource`/`last_pys*`/`pbid`), including those set on the parent domain. Use the `frcn_cookie_notice_purge_cookies` filter to change the list; an entry ending in `*` matches a prefix.

= Does FrontConsent work with the WP Consent API? =

Yes. When the [WP Consent API](https://wordpress.org/plugins/wp-consent-api/) plugin is active, FrontConsent reports itself as an opt-in consent type and answers `wp_has_consent()` from the visitor's decision, so plugins that support the API wait for consent too. Functional cookies are always allowed; preferences, statistics and marketing only after the visitor accepts. The decision is also copied to the API in the browser on every page load and whenever the visitor accepts, rejects or withdraws. Without the WP Consent API installed, nothing changes.

= GTM4WP sends its own Consent Mode default. Is that a problem? =

FrontConsent already sends a denied default first. To avoid a second, conflicting default (GTM4WP can grant analytics storage), FrontConsent turns GTM4WP's own consent default off. Return false on the `frcn_cookie_notice_suppress_gtm4wp_consent_default` filter to keep it.

== External services ==

This plugin only connects to external services that the site owner explicitly configures or requests — none are contacted by default. The tracking services below are loaded entirely in the visitor's own browser, after that visitor has accepted the relevant cookie category. The only request made from the server is the compliance scan, and only when an administrator clicks "Scan my site".

**tuwebcumple.es (compliance scanner)**
When an administrator clicks "Scan my site" in the Scanner tab, the site's public home URL is sent from the server to the tuwebcumple.es API (`https://tuwebcumple.es/api/v1/scans`), which visits the site like a first-time visitor and returns the result; the plugin then asks the same API for the result until the scan finishes. No visitor or personal data is sent. The last result is stored in the site's database and shown in the Scanner tab and a dashboard widget.
Service provided by CLOSE Marketing: [Terms and privacy](https://tuwebcumple.es/).

**Google Tag Manager / Google Analytics 4 (GA4)**
If a site administrator enters a Google Tag Manager container ID or a GA4 Measurement ID in the plugin settings, the visitor's browser loads the corresponding Google script (`https://www.googletagmanager.com/gtm.js` or `https://www.googletagmanager.com/gtag/js`) once the visitor accepts. This sends standard Google Tag Manager/Analytics data (e.g. page views, and any events the site's own tag configuration adds) to Google.
Service provided by Google: [Terms of Service](https://marketingplatform.google.com/about/analytics/terms/us/), [Privacy Policy](https://policies.google.com/privacy).

**Clientify Analytics (Plus or classic)**
If a site administrator adds a Clientify Analytics tracking ID, the visitor's browser loads Clientify's tracking script (`https://analyticsplusdev.clientify.net` or `https://analytics.clientify.net`) once the visitor accepts, sending page-view and visitor tracking data to Clientify.
Service provided by Clientify: [Terms of Service](https://clientify.com/terminos-y-condiciones/), [Privacy Policy](https://clientify.com/politica-de-privacidad/).

**Brevo**
If a site administrator adds a Brevo tracking snippet, the visitor's browser loads Brevo's SDK (`https://cdn.brevo.com/js/sdk-loader.js`) once the visitor accepts, sending visitor tracking data to Brevo.
Service provided by Brevo: [Terms of Service](https://www.brevo.com/legal/termsofuse/), [Privacy Policy](https://www.brevo.com/legal/privacypolicy/).

**ChatGPT Ads (OpenAI)**
If a site administrator adds a ChatGPT Ads Pixel ID, the visitor's browser loads OpenAI's ads pixel script (`https://bzrcdn.openai.com/sdk/oaiq.min.js`) once the visitor accepts, sending conversion/attribution tracking data to OpenAI.
Service provided by OpenAI: [Terms of Use](https://openai.com/policies/terms-of-use/), [Privacy Policy](https://openai.com/policies/privacy-policy/).

== Changelog ==

= 1.0.4 =
* The Settings tab no longer leaves an empty column on the left of the Cookie Notice panel; the settings now use the full width.
* WP Rocket: FrontConsent's own scripts are excluded from "Delay JavaScript execution", so the banner responds to the first click and Consent Mode reaches Google tags before they fire.
* Developers: the Layout and Position options are now filterable with `frcn_cookie_notice_layouts` and `frcn_cookie_notice_layout_positions`, and the saved position is checked against the selected layout. FrontConsent PRO uses this to add its compact card layout.

= 1.0.3 =
* Added a Scanner tab that checks the site's cookie compliance through tuwebcumple.es and lists the result per requirement, plus a dashboard widget with the last grade.
* The Reject button now has the same style as Accept, so neither choice is visually favoured over the other.
* YouTube embeds now load from `youtube-nocookie.com` and Vimeo embeds get `dnt=1`, so videos set no cookies before the visitor decides. Editors keep pasting normal links; the URL is rewritten on output (lazy-loaded embeds included). Turn it off with the `frcn_privacy_enhanced_embeds` filter.
* Rejecting or withdrawing consent now also deletes the OpenAI ChatGPT Ads pixel's `__obref` cookie, and the purge now clears matching entries from localStorage/sessionStorage too (e.g. the pixel's `oaiq_cs:*` entry).
* Tracking cookies are now cleared on every page view until the visitor accepts, so Google Analytics' `_ga_*` session cookie no longer survives a withdrawal of consent.
* Fixed the GDPR Cookie Compliance importer: tracking integrations and banner texts were reported as imported but not saved on a real site. It now also flags integrations whose consent category differs and invalid consent expirations.

= 1.0.2 =
* Added an importer for GDPR Cookie Compliance settings in a new Integrations tab: migrates banner texts, layout, position, policy link and tracking IDs (GTM, GA4, GT-/AW-), enables the banner and reports any integration it couldn't map.
* The "Cookie preferences" reopen trigger is now an icon-only cookie button (accessible name via `aria-label`), and stays hidden until the visitor has made a consent decision.
* The "Learn more" link now uses the policy page's own title (WCAG 2.4.4) and keeps readable hover/focus colors regardless of the theme's link styles.
* Tracking cookies already set (Google Analytics, Google Ads, Meta Pixel, Microsoft Clarity, Brevo, WooCommerce `sbjs_*`) are now deleted, including on the parent domain, when the visitor rejects or withdraws consent. The list can be changed with the `frcn_cookie_notice_purge_cookies` filter.

= 1.0.1 =
* Settings page now uses tabs, so a companion plugin can add its own tab via the new `frontconsent_settings_tabs` filter, rendering its panel on either `frontconsent_settings_form_tab_panels` (fields saved through the main settings form) or `frontconsent_settings_tab_panels` (a panel with its own form, e.g. FrontConsent PRO's License tab).
* Added a FrontConsent PRO upsell tab and an inline promo link on the Cookie Notice tab, shown only when FrontConsent PRO isn't installed.

= 1.0.0 =
* Initial release: cookie consent banner (full-width bar, boxed panel or centered popup) with Accept/Reject actions, custom message, accent color and expiration, extracted from FrontBlocks Site Tools' Cookie Notice module.
* Google Tag Manager and GA4 only load after consent is accepted; Google Consent Mode v2 support holds back tracking from other analytics/ads plugins (including Google Site Kit) until the visitor decides.
* Automatic migration of settings and stats from FrontBlocks' bundled Cookie Notice module.
