/**
 * FrontConsent Cookie Notice
 *
 * @package FrontConsent
 * @version 1.0.0
 */

(function () {
	'use strict';

	// Run immediately, at parse time — not gated by DOMContentLoaded. This is
	// the CSP fallback for the inline wp_head script (render_consent_mode_default()):
	// on a site whose Content Security Policy blocks that unnonced inline
	// script, this is what actually establishes Consent Mode's default state
	// before any independently loaded, Consent Mode-aware tag (e.g. Google
	// Site Kit) reads it. That only works if this file is enqueued to print
	// in <head> (in_footer: false — see enqueue_assets()) and this call runs
	// before deferring to DOMContentLoaded; waiting for the DOM to be ready
	// would be too late; a tag placed earlier in <head> could already have
	// initialized with Google's own default (granted) by then.
	if (typeof frcnCookieNotice !== 'undefined') {
		setConsentModeDefault();
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}

	function readCookie(name) {
		var match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));

		if (!match) {
			return '';
		}

		try {
			return decodeURIComponent(match[1]);
		} catch (e) {
			// Malformed percent-encoding: treat it the same as no cookie at all.
			return '';
		}
	}

	/**
	 * Whether a cookie name matches one of the purge patterns: an exact name
	 * ('_gid') or a prefix ending in '*' ('_ga_*').
	 */
	function matchesPurgePattern(name, patterns) {
		return patterns.some(function (pattern) {
			if ('*' === pattern.charAt(pattern.length - 1)) {
				return 0 === name.indexOf(pattern.slice(0, -1));
			}

			return name === pattern;
		});
	}

	/**
	 * Delete the analytics/marketing cookies a tracking script may already
	 * have written (see CookieNotice::get_purge_cookie_patterns()). Rejecting
	 * or withdrawing consent only stops new tags from loading; without this,
	 * cookies set while consent was granted (e.g. `_ga`) would stay on the
	 * visitor's device. Each cookie is expired with no domain and with every
	 * parent domain of the current host, since tags such as GA set theirs
	 * on the registrable domain ('.example.com') rather than the exact host.
	 */
	function purgeTrackingCookies(ignoreFilter) {
		var patterns = Array.isArray(frcnCookieNotice.purgeCookies) ? frcnCookieNotice.purgeCookies : [];

		// An add-on that lets the visitor grant only part of the tracking
		// (e.g. FrontConsent PRO's categories) can keep the cookies of what
		// was granted by narrowing the list here. It receives a copy and must
		// return the patterns that should still be deleted. A full withdrawal
		// skips it: nothing is granted any more, so everything goes.
		if (!ignoreFilter && typeof window.frcnCookieNoticeFilterPurgePatterns === 'function') {
			try {
				var filtered = window.frcnCookieNoticeFilterPurgePatterns(patterns.slice());

				// Only a list of non-empty strings is usable: anything else
				// (e.g. [null]) would throw while matching cookie names below.
				if (Array.isArray(filtered) && filtered.every(function (pattern) {
					return 'string' === typeof pattern && '' !== pattern;
				})) {
					patterns = filtered;
				}
			} catch (e) {
				// A broken filter must not stop the purge: delete everything.
			}
		}

		if (!patterns.length) {
			return;
		}

		purgeTrackingStorage(patterns);

		if (!document.cookie) {
			return;
		}

		var hostname = window.location && window.location.hostname ? window.location.hostname : '';
		var labels = hostname.split('.');
		var domains = [''];

		for (var i = 0; i < labels.length - 1; i++) {
			domains.push('; domain=.' + labels.slice(i).join('.'));
		}

		document.cookie.split('; ').forEach(function (pair) {
			var name = pair.split('=')[0];

			if (!name || name === frcnCookieNotice.cookieName || !matchesPurgePattern(name, patterns)) {
				return;
			}

			domains.forEach(function (domain) {
				document.cookie = name + '=; path=/; max-age=0' + domain;
			});
		});
	}

	/**
	 * Same purge for localStorage/sessionStorage: some tags keep their
	 * identifiers there instead of (or as well as) in cookies — e.g. the
	 * OpenAI ChatGPT Ads pixel's `oaiq_cs:<pixel id>` session entry.
	 * Storage access can throw (blocked site data, private windows), so each
	 * store is handled on its own and failures are ignored.
	 *
	 * @param {string[]} patterns Purge patterns (see purgeTrackingCookies()).
	 */
	function purgeTrackingStorage(patterns) {
		['localStorage', 'sessionStorage'].forEach(function (storeName) {
			try {
				var store = window[storeName];

				if (!store) {
					return;
				}

				var keys = [];

				for (var i = 0; i < store.length; i++) {
					keys.push(store.key(i));
				}

				keys.forEach(function (key) {
					if (key && matchesPurgePattern(key, patterns)) {
						store.removeItem(key);
					}
				});
			} catch (e) {
				// Storage unavailable: nothing to purge.
			}
		});
	}

	function dispatchDocumentEvent(name, detail) {
		var event;

		try {
			event = new CustomEvent(name, { detail: detail });
		} catch (e) {
			event = document.createEvent('CustomEvent');
			event.initCustomEvent(name, true, true, detail);
		}

		document.dispatchEvent(event);
	}

	/**
	 * Copy the visitor's decision into the WP Consent API, when that plugin
	 * is active, so plugins checking wp_has_consent() in the browser follow
	 * it too. Runs on every page load as well, which also covers a visitor
	 * who decided before the API was installed. wp_set_consent() only
	 * notifies listeners when a value actually changes.
	 */
	function syncWpConsentApi() {
		if (typeof window.wp_set_consent !== 'function') {
			return;
		}

		var accepted = readCookie(frcnCookieNotice.cookieName) === 'accepted';
		var statistics = accepted;
		var marketing = accepted;

		// An add-on tracking per-category consent describes it through the
		// same Consent Mode state it sends to Google, which takes precedence
		// over the binary cookie exactly as in setConsentModeDefault(): a
		// partial choice (e.g. Analytics only) is stored there as 'rejected'.
		if (typeof window.frcnCookieNoticeConsentModeState === 'function') {
			var state = window.frcnCookieNoticeConsentModeState();

			if (state) {
				statistics = state.analytics_storage === 'granted';
				marketing = state.ad_storage === 'granted';
			}
		}

		if (typeof window.frcnCookieNoticeIsConsentStale === 'function' && window.frcnCookieNoticeIsConsentStale()) {
			statistics = false;
			marketing = false;
		}

		var values = {
			functional: 'allow',
			preferences: statistics || marketing ? 'allow' : 'deny',
			statistics: statistics ? 'allow' : 'deny',
			'statistics-anonymous': statistics ? 'allow' : 'deny',
			marketing: marketing ? 'allow' : 'deny'
		};

		window.wp_consent_type = 'optin';

		Object.keys(values).forEach(function (category) {
			window.wp_set_consent(category, values[category]);
		});
	}

	function defineActivateGatedHelper() {
		window.frcnCookieNoticeActivateGated = window.frcnCookieNoticeActivateGated || function (allowedCategories) {
			if (allowedCategories && !allowedCategories.analytics) {
				return;
			}

			var run = function () {
				var gated = Array.prototype.slice.call(document.querySelectorAll('script[data-frcn-consent=analytics]')).filter(function (node) {
					return 'text/plain' === node.type;
				});

				var next = function () {
					var inert = gated.shift();
					if (!inert) {
						return;
					}
					var live = document.createElement('script');
					live.async = false;
					live.onload = next;
					live.onerror = next;
					live.src = inert.src;
					inert.parentNode.replaceChild(live, inert);
				};
				next();
			};

			if ('loading' === document.readyState) {
				document.addEventListener('DOMContentLoaded', run);
			} else {
				run();
			}
		};
	}

	function defineInjectHelper() {
		window.frcnCookieNoticeInject = window.frcnCookieNoticeInject || function (gtmId, ga4Id, trackingIntegrations, allowedCategories) {
			var allowsCategory = function (category) {
				return !allowedCategories || !!allowedCategories[category];
			};

			if (gtmId && allowsCategory('analytics')) {
				window.dataLayer = window.dataLayer || [];
				window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });

				var gtmScript = document.createElement('script');
				gtmScript.async = true;
				gtmScript.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(gtmId);
				document.head.appendChild(gtmScript);
			}

			if (ga4Id && allowsCategory('analytics')) {
				var ga4Script = document.createElement('script');
				ga4Script.async = true;
				ga4Script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ga4Id);
				document.head.appendChild(ga4Script);

				window.dataLayer = window.dataLayer || [];
				window.gtag = window.gtag || function () {
					window.dataLayer.push(arguments);
				};
				window.gtag('js', new Date());
				window.gtag('config', ga4Id);
			}

			if (!Array.isArray(trackingIntegrations)) {
				trackingIntegrations = [];
			}

			trackingIntegrations.forEach(function (integration) {
				var trackingType = integration && integration.type ? integration.type : '';
				var trackingId = integration && integration.id ? integration.id : '';
				var trackingCategory = integration && integration.category ? integration.category : 'marketing';

				if (!trackingId || !allowsCategory(trackingCategory)) {
					return;
				}

			if (trackingType === 'clientify_analytics_plus') {
				var clientifyPixel = document.createElement('script');
				clientifyPixel.defer = true;
				clientifyPixel.src = 'https://analyticsplusdev.clientify.net/analytics_plus/pixel/' + encodeURIComponent(trackingId);
				document.head.appendChild(clientifyPixel);
			} else if (trackingType === 'clientify_analytics_classic') {
				(function (d, w, u, o) {
					w[o] = w[o] || function () {
						(w[o].q = w[o].q || []).push(arguments);
					};
					var a = d.createElement('script'),
						m = d.getElementsByTagName('script')[0];
					a.async = 1; a.src = u;
					m.parentNode.insertBefore(a, m);
				})(document, window, 'https://analytics.clientify.net/tracker.js', 'ana');
				window.ana('setTrackerUrl', 'https://analytics.clientify.net');
				window.ana('setTrackingCode', trackingId);
				window.ana('trackPageview');
			} else if (trackingType === 'brevo') {
				var brevoScript = document.createElement('script');
				brevoScript.async = true;
				brevoScript.src = 'https://cdn.brevo.com/js/sdk-loader.js';
				document.head.appendChild(brevoScript);

				window.Brevo = window.Brevo || [];
				window.Brevo.push(['init', { client_key: trackingId }]);
			} else if (trackingType === 'openai_chatgpt_ads') {
				if (!window.oaiq) {
					window.oaiq = function () {
						window.oaiq.q.push(arguments);
					};
					window.oaiq.q = [];

					var openaiScript = document.createElement('script');
					openaiScript.async = true;
					openaiScript.src = 'https://bzrcdn.openai.com/sdk/oaiq.min.js';
					document.head.appendChild(openaiScript);
				}

				window.oaiq('init', { pixelId: trackingId, debug: true });
			} else if (typeof window.frcnCookieNoticeInjectIntegration === 'function') {
				window.frcnCookieNoticeInjectIntegration(integration);
			} else {
				window.frcnCookieNoticePendingIntegrations = window.frcnCookieNoticePendingIntegrations || [];
				window.frcnCookieNoticePendingIntegrations.push(integration);
			}
			});

			window.frcnCookieNoticeActivateGated(allowedCategories);
		};
	}

	function fetchAndInjectScripts() {
		var formData = new FormData();
		formData.append('action', 'frcn_get_cookie_notice_config');

		fetch(frcnCookieNotice.ajaxUrl, {
			method: 'POST',
			credentials: 'same-origin',
			body: formData
		})
			.then(function (response) {
				return response.json();
			})
			.then(function (response) {
				if (response && response.success && response.data && window.frcnCookieNoticeInject) {
					window.frcnCookieNoticeInject(response.data.gtmId, response.data.ga4Id, response.data.trackingIntegrations, response.data.allowedCategories);
				}
			})
			.catch(function () {
				// Network hiccup: consent is already stored locally; nothing else to do here.
			});
	}

	/**
	 * For an already-decided visitor, request the tracking scripts (accepted)
	 * or simply do nothing further (rejected). Normally an inline bootstrap
	 * script printed on wp_head already does this as early as possible, well
	 * before this file even loads — this is the fallback for sites whose
	 * Content Security Policy blocks that unnonced inline script, so tracking
	 * still starts there too, just later.
	 *
	 * Deliberately separate from hiding the banner (see hideBannerIfDecided()):
	 * that inline copy runs on wp_head, before '#frcn-cookie-notice' exists in
	 * the DOM at all, so it can never do the hiding itself — only this file,
	 * running once the DOM is ready, can.
	 */
	/**
	 * Set Google Consent Mode's default state. Normally the inline script
	 * printed on wp_head (render_consent_mode_default()) already does this,
	 * as early as possible, before this registered file even loads. This is
	 * the fallback for a site whose Content Security Policy blocks that
	 * unnonced inline script: without it, a Consent Mode-aware tag loaded
	 * independently (e.g. Google Site Kit) would run with Google's own
	 * default (granted) instead of denied, since nothing would ever have
	 * told it otherwise.
	 */
	function setConsentModeDefault() {
		window.dataLayer = window.dataLayer || [];
		window.gtag = window.gtag || function () {
			window.dataLayer.push(arguments);
		};

		var granted = readCookie(frcnCookieNotice.cookieName) === 'accepted' ? 'granted' : 'denied';
		var state = {
			ad_storage: granted,
			ad_user_data: granted,
			ad_personalization: granted,
			analytics_storage: granted
		};

		// An add-on tracking per-category consent (analytics vs. marketing)
		// can define this — reading its own cookie the same way — to send the
		// granular signals Consent Mode actually expects instead of this
		// binary default.
		if (typeof window.frcnCookieNoticeConsentModeState === 'function') {
			var overrideState = window.frcnCookieNoticeConsentModeState();

			if (overrideState) {
				state = overrideState;
			}
		}

		// Applied last, after any override: an add-on reporting its own
		// per-category consent as stale (e.g. the site admin just added a
		// new integration) means a fresh decision is needed, so deny by
		// default regardless of what the override state said — otherwise a
		// stale "granted" from before the new integration was added would
		// leak through while the visitor is being re-prompted.
		if (typeof window.frcnCookieNoticeIsConsentStale === 'function' && window.frcnCookieNoticeIsConsentStale()) {
			state = {
				ad_storage: 'denied',
				ad_user_data: 'denied',
				ad_personalization: 'denied',
				analytics_storage: 'denied'
			};
		}

		var consentMode = frcnCookieNotice.consentMode || {};
		var waitForUpdate = parseInt(consentMode.waitForUpdate, 10);

		// Added last, so an add-on's state above keeps it too.
		if (waitForUpdate > 0) {
			state.wait_for_update = waitForUpdate;
		}

		window.gtag('consent', 'default', state);

		if (consentMode.adsDataRedaction && '0' !== consentMode.adsDataRedaction) {
			window.gtag('set', 'ads_data_redaction', true);
		}

		if (consentMode.urlPassthrough && '0' !== consentMode.urlPassthrough) {
			window.gtag('set', 'url_passthrough', true);
		}
	}

	function requestTrackingIfNeeded() {
		if (window.frcnCookieNoticeBootstrapped) {
			return;
		}

		defineActivateGatedHelper();
		defineInjectHelper();

		var isStale = typeof window.frcnCookieNoticeIsConsentStale === 'function' && window.frcnCookieNoticeIsConsentStale();

		if (readCookie(frcnCookieNotice.cookieName) === 'accepted' && !isStale) {
			fetchAndInjectScripts();
		}

		window.frcnCookieNoticeBootstrapped = true;
	}

	function hideBannerIfDecided(banner) {
		var consent = readCookie(frcnCookieNotice.cookieName);

		// An add-on tracking per-category consent (analytics vs. marketing) can
		// define this to say "the categories cookie is stale — e.g. the site
		// admin just added a new integration — so re-prompt even though the
		// legacy accepted/rejected cookie here still looks decided."
		if (typeof window.frcnCookieNoticeIsConsentStale === 'function' && window.frcnCookieNoticeIsConsentStale()) {
			return false;
		}

		if (banner && (consent === 'accepted' || consent === 'rejected')) {
			banner.style.display = 'none';
			return true;
		}

		return false;
	}

	/**
	 * Reveal the persistent "Cookie preferences" trigger once a decision
	 * cookie exists, and wire it to let the visitor withdraw an acceptance or
	 * replace a rejection at any time — the only way to do so short of
	 * deleting the cookie by hand. Reloading the page after clearing the
	 * cookie is deliberately simple: it lets the server render a fresh,
	 * undecided banner exactly the way a first-time visitor gets one,
	 * instead of duplicating that logic client-side.
	 */
	var reopenTriggerWired = false;

	function setUpReopenTrigger() {
		var reopenBtn = document.getElementById('frcn-cookie-reopen');

		if (!reopenBtn) {
			return;
		}

		var consent = readCookie(frcnCookieNotice.cookieName);

		if (consent !== 'accepted' && consent !== 'rejected') {
			return;
		}

		reopenBtn.hidden = false;

		if (reopenTriggerWired) {
			// Already bound on the initial DOMContentLoaded pass — this second
			// call (from handleDecision(), right after a same-page decision)
			// only needed to reveal the button, not rebind its click handler.
			return;
		}

		reopenTriggerWired = true;
		reopenBtn.addEventListener('click', function () {
			document.cookie = frcnCookieNotice.cookieName + '=; path=' + frcnCookieNotice.cookiePath + '; max-age=0; SameSite=Lax';
			// Synchronous: an add-on keeping its own consent cookie (e.g. the
			// PRO per-category cookie) deletes it here, before the purge below
			// and the reload, so nothing it granted survives the withdrawal.
			dispatchDocumentEvent('frcnCookieConsentWithdrawn', null);
			syncWpConsentApi();
			// Deny before purging: this click is itself a tracked event, and
			// Google Analytics would otherwise rewrite its _ga_* cookies right
			// after the purge below, while the page is still granted.
			window.dataLayer = window.dataLayer || [];
			window.gtag = window.gtag || function () {
				window.dataLayer.push(arguments);
			};
			window.gtag('consent', 'update', {
				ad_storage: 'denied',
				ad_user_data: 'denied',
				ad_personalization: 'denied',
				analytics_storage: 'denied'
			});
			// Withdrawing consent must not leave behind what was set while it
			// was granted: the page reloads undecided, so nothing is allowed.
			purgeTrackingCookies(true);

			if (frcnCookieNotice.isPolicyPage && frcnCookieNotice.homeUrl) {
				window.location.href = frcnCookieNotice.homeUrl;
			} else {
				window.location.reload();
			}
		});
	}

	function init() {
		if (typeof frcnCookieNotice === 'undefined') {
			return;
		}

		// Falls back to plain English if the localized strings object is
		// missing for any reason (e.g. an add-on/theme prints its own copy of
		// this file without going through enqueue_assets()) — the live
		// region should still say *something* rather than stay silent.
		var i18n = typeof frcnCookieNoticeA11y !== 'undefined' ? frcnCookieNoticeA11y : {
			bannerOpened: 'Cookie consent banner opened.',
			accepted: 'Cookies accepted.',
			rejected: 'Cookies rejected.'
		};

		requestTrackingIfNeeded();
		setUpReopenTrigger();
		// Also callable by an add-on that records a decision outside this
		// banner's buttons (e.g. a per-category preferences dialog).
		window.frcnCookieNoticeSyncWpConsentApi = syncWpConsentApi;
		syncWpConsentApi();

		// Without an acceptance nothing may be stored, so clear tracking
		// cookies on every page view. This covers a rejected visitor carrying
		// cookies from before the decision (an earlier acceptance, or a tag
		// that ran before FrontConsent was installed) and an undecided one
		// right after withdrawing: Google Analytics rewrites its _ga_*
		// session cookie while the page unloads for the withdrawal reload,
		// after the purge in the reopen handler has already run.
		if (readCookie(frcnCookieNotice.cookieName) !== 'accepted') {
			purgeTrackingCookies();
		}

		var banner = document.getElementById('frcn-cookie-notice');

		if (!banner) {
			return;
		}

		if (hideBannerIfDecided(banner)) {
			// Already decided: nothing left to wire up.
			return;
		}

		var acceptBtn = banner.querySelector('[data-frcn-cookie-action="accept"]');
		var rejectBtn = banner.querySelector('[data-frcn-cookie-action="reject"]');
		var isPopup = banner.classList.contains('frcn-cookie-notice--popup');
		var previouslyFocused = document.activeElement;
		var announcer = document.getElementById('frcn-cookie-notice-announcer');

		/**
		 * Push a message into the always-present live region (see
		 * CookieNotice::render_status_announcer()) so a screen reader user
		 * hears the banner appearing and any later consent-decision state
		 * change — a purely visual reveal/hide, or the accepted/rejected
		 * cookie being set, otherwise conveys nothing to them.
		 */
		function announce(message) {
			if (announcer) {
				announcer.textContent = message;
			}
		}

		revealBanner();

		if (acceptBtn) {
			// preventDefault() is what stops the button's form="..." submit
			// attribute (the no-JS fallback — see render_banner_markup() and
			// log_consent_form_callback()) from actually navigating the page
			// away when JavaScript can run: this handles the decision instead,
			// entirely client-side.
			acceptBtn.addEventListener('click', function (event) {
				event.preventDefault();
				handleDecision('accepted');
			});
		}

		if (rejectBtn) {
			rejectBtn.addEventListener('click', function (event) {
				event.preventDefault();
				handleDecision('rejected');
			});
		}

		var customizeBtn = banner.querySelector('[data-frcn-cookie-action="customize"]');

		if (customizeBtn) {
			// Deliberately not routed through handleDecision(): clicking it isn't a
			// decision by itself, just a request to see more detail. An add-on
			// listens for this to open its own categories dialog.
			customizeBtn.addEventListener('click', function () {
				var event;

				try {
					event = new CustomEvent('frcnCookieNoticeCustomize');
				} catch (e) {
					event = document.createEvent('CustomEvent');
					event.initCustomEvent('frcnCookieNoticeCustomize', true, true, null);
				}

				document.dispatchEvent(event);
			});
		}

		/**
		 * Reveal the banner: removes the '--init' class printed by PHP so the
		 * CSS transition animates it in (slide up for the bar, slide in from
		 * its anchored edge for the box, scale/fade in for the popup). The
		 * popup gets a short extra delay first, per its layout's own request,
		 * so it doesn't feel jarring the instant the page loads.
		 */
		function revealBanner() {
			var delay = isPopup ? 150 : 20;

			window.setTimeout(function () {
				banner.classList.remove('frcn-cookie-notice--init');

				// Non-modal layouts (bar/box) deliberately never move focus —
				// per WAI-ARIA Authoring Practices, an unsolicited focus grab
				// on every single page load is more disruptive to a screen
				// reader/keyboard user than helpful; the live-region
				// announcement below is what tells them it appeared instead,
				// leaving focus exactly where they left it.
				announce(i18n.bannerOpened);

				if (isPopup) {
					document.body.classList.add('frcn-cookie-notice-lock-scroll');

					// A true modal (the popup layout blocks the rest of the
					// page) must move focus into itself on open — the first
					// focusable control is the reject button in DOM order,
					// but the accept button is used here to keep the
					// pre-existing default behavior/tests unchanged.
					if (acceptBtn) {
						acceptBtn.focus({ preventScroll: true });
					}

					document.addEventListener('keydown', handleModalKeydown);
				}
			}, delay);
		}

		function getFocusableElements() {
			return Array.prototype.slice.call(
				banner.querySelectorAll('a[href], button, input, [tabindex]:not([tabindex="-1"])')
			);
		}

		function trapFocus(event) {
			var focusable = getFocusableElements();

			if (!focusable.length) {
				return;
			}

			var first = focusable[0];
			var last = focusable[focusable.length - 1];

			if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		}

		/**
		 * Keydown handler bound only while the popup (true modal) layout is
		 * open: Tab/Shift+Tab loop within the dialog's own focusable elements
		 * (trapFocus()) and Escape is treated as an explicit reject — a valid,
		 * equivalent consent decision, not a silent dismissal — so a keyboard
		 * user always has a way out that doesn't just abandon the dialog
		 * without a decision being recorded (see handleDecision()).
		 */
		function handleModalKeydown(event) {
			if (event.key === 'Tab') {
				trapFocus(event);
			} else if (event.key === 'Escape' || event.key === 'Esc') {
				event.preventDefault();
				handleDecision('rejected');
			}
		}

		var decided = false;

		function handleDecision(decision) {
			if (decided) {
				return;
			}

			decided = true;

			setConsentCookie(decision);
			updateConsentMode(decision);
			announce(decision === 'accepted' ? i18n.accepted : i18n.rejected);
			hideBanner();
			setUpReopenTrigger();
			dispatchConsentEvent(decision);
			// After the event: an add-on with per-category consent writes its
			// own cookie in its listener, and the sync reads that cookie.
			syncWpConsentApi();
			logDecision(decision);

			if (decision === 'accepted') {
				fetchAndInjectScripts();
			} else {
				purgeTrackingCookies();
			}
		}

		function updateConsentMode(decision) {
			var granted = decision === 'accepted' ? 'granted' : 'denied';

			window.dataLayer = window.dataLayer || [];
			window.gtag = window.gtag || function () {
				window.dataLayer.push(arguments);
			};
			window.gtag('consent', 'update', {
				ad_storage: granted,
				ad_user_data: granted,
				ad_personalization: granted,
				analytics_storage: granted
			});
		}

		function setConsentCookie(decision) {
			var maxAge = parseInt(frcnCookieNotice.expirationDays, 10) * 24 * 60 * 60;
			var secure = window.location.protocol === 'https:' ? '; Secure' : '';

			document.cookie = frcnCookieNotice.cookieName + '=' + decision +
				'; path=' + frcnCookieNotice.cookiePath + '; max-age=' + maxAge + '; SameSite=Lax' + secure;
		}

		function hideBanner() {
			banner.classList.add('frcn-cookie-notice--hidden');
			document.body.classList.remove('frcn-cookie-notice-lock-scroll');
			document.removeEventListener('keydown', handleModalKeydown);

			if (isPopup && previouslyFocused && typeof previouslyFocused.focus === 'function') {
				previouslyFocused.focus({ preventScroll: true });
			}

			window.setTimeout(function () {
				if (banner.parentNode) {
					banner.parentNode.removeChild(banner);
				}
			}, 300);
		}

		function dispatchConsentEvent(decision) {
			var event;

			try {
				event = new CustomEvent('frcnCookieConsent', { detail: { consent: decision } });
			} catch (e) {
				event = document.createEvent('CustomEvent');
				event.initCustomEvent('frcnCookieConsent', true, true, { consent: decision });
			}

			document.dispatchEvent(event);
		}

		function logDecision(decision) {
			var nonceForm = new FormData();
			nonceForm.append('action', 'frcn_get_cookie_notice_log_nonce');

			fetch(frcnCookieNotice.ajaxUrl, {
				method: 'POST',
				credentials: 'same-origin',
				body: nonceForm
			})
				.then(function (response) {
					return response.json();
				})
				.then(function (response) {
					if (!response || !response.success || !response.data) {
						return;
					}

					var formData = new FormData();
					formData.append('action', 'frcn_log_cookie_consent');
					formData.append('nonce', response.data.nonce);
					formData.append('decision', decision);

					return fetch(frcnCookieNotice.ajaxUrl, {
						method: 'POST',
						credentials: 'same-origin',
						body: formData
					});
				})
				.catch(function () {
					// Best-effort: the aggregate stat is not critical to the consent flow.
				});
		}
	}
})();
