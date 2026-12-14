const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const scriptPath = path.resolve(__dirname, '../../assets/cookie-notice/frontconsent-cookie-notice.js');
const cookieNoticeScript = fs.readFileSync(scriptPath, 'utf8');

/**
 * Load the cookie notice script with a fake page, and record what it
 * passes to the WP Consent API's wp_set_consent().
 *
 * @param {Object} cookies     Cookies present when the page loads, by name.
 * @param {Object} windowProps Extra window properties (add-on hooks, or wp_set_consent: undefined).
 */
function createEnvironment(cookies, windowProps) {
	const jar = Object.assign({}, cookies);
	const listeners = {};
	const actionListeners = {};
	const reopenListeners = {};
	const consent = {};
	const calls = [];
	const banner = {
		classList: { add() {}, contains() { return false; }, remove() {} },
		parentNode: { removeChild() {} },
		querySelector(selector) {
			const actionMatch = selector.match(/^\[data-frcn-cookie-action="(accept|reject)"\]$/);
			if (actionMatch) {
				return {
					addEventListener(event, callback) {
						actionListeners[actionMatch[1]] = callback;
					}
				};
			}
			return null;
		},
		querySelectorAll() { return []; },
		style: {}
	};
	const reopenBtn = {
		hidden: true,
		addEventListener(event, callback) { reopenListeners[event] = callback; }
	};
	const document = {
		activeElement: null,
		body: { classList: { add() {}, remove() {} } },
		get cookie() {
			return Object.keys(jar).map((name) => name + '=' + jar[name]).join('; ');
		},
		set cookie(raw) {
			const parts = raw.split(';').map((part) => part.trim());
			const [name, value] = parts[0].split('=');
			if (parts.includes('max-age=0')) {
				delete jar[name];
			} else {
				jar[name] = value;
			}
		},
		head: { appendChild() {} },
		readyState: 'loading',
		addEventListener(event, callback) { listeners[event] = callback; },
		createElement() { return {}; },
		dispatchEvent() {},
		getElementById(id) { return id === 'frcn-cookie-reopen' ? reopenBtn : banner; },
		getElementsByTagName() { return []; },
		querySelectorAll() { return []; },
		removeEventListener() {}
	};
	const window = Object.assign({
		location: { protocol: 'https:', hostname: 'www.example.com', reload() {} },
		sessionStorage: { length: 0, key() { return null; }, removeItem() {} },
		setTimeout(callback) { callback(); },
		wp_set_consent(category, value) {
			calls.push([category, value]);
			consent[category] = value;
		}
	}, windowProps);

	vm.runInNewContext(cookieNoticeScript, {
		Array,
		CustomEvent: function (type) { this.type = type; },
		Date,
		FormData: function () { this.append = function () {}; },
		Object,
		decodeURIComponent,
		document,
		encodeURIComponent,
		fetch() { return Promise.resolve({ json() { return Promise.resolve({}); } }); },
		frcnCookieNotice: {
			ajaxUrl: 'https://www.example.com/wp-admin/admin-ajax.php',
			cookieName: 'frcn_cookie_consent',
			cookiePath: '/',
			expirationDays: 365,
			isPolicyPage: '',
			homeUrl: 'https://www.example.com/',
			purgeCookies: []
		},
		window
	});
	listeners.DOMContentLoaded();

	return { actionListeners, calls, consent, document, reopenListeners, setCookie: (raw) => { document.cookie = raw; }, window };
}

const ALL_ALLOWED = {
	functional: 'allow',
	preferences: 'allow',
	statistics: 'allow',
	'statistics-anonymous': 'allow',
	marketing: 'allow'
};

const ONLY_FUNCTIONAL = {
	functional: 'allow',
	preferences: 'deny',
	statistics: 'deny',
	'statistics-anonymous': 'deny',
	marketing: 'deny'
};

test('an undecided visitor is reported as opt-in with only functional cookies allowed', () => {
	const environment = createEnvironment({});

	assert.equal(environment.window.wp_consent_type, 'optin');
	assert.deepEqual(environment.consent, ONLY_FUNCTIONAL);
});

test('accepting allows every category', () => {
	const environment = createEnvironment({});

	environment.actionListeners.accept({ preventDefault() {} });

	assert.deepEqual(environment.consent, ALL_ALLOWED);
});

test('rejecting denies everything but functional cookies', () => {
	const environment = createEnvironment({});

	environment.actionListeners.reject({ preventDefault() {} });

	assert.deepEqual(environment.consent, ONLY_FUNCTIONAL);
});

test('a returning visitor who accepted is synced on page load', () => {
	const environment = createEnvironment({ frcn_cookie_consent: 'accepted' });

	assert.deepEqual(environment.consent, ALL_ALLOWED);
});

test('withdrawing an acceptance denies every category before the reload', () => {
	const environment = createEnvironment({ frcn_cookie_consent: 'accepted' });

	environment.reopenListeners.click();

	assert.deepEqual(environment.consent, ONLY_FUNCTIONAL);
});

test('per-category consent from an add-on is reported per category', () => {
	const environment = createEnvironment({ frcn_cookie_consent: 'accepted' }, {
		frcnCookieNoticeConsentModeState() {
			return { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
		}
	});

	assert.deepEqual(environment.consent, {
		functional: 'allow',
		preferences: 'allow',
		statistics: 'allow',
		'statistics-anonymous': 'allow',
		marketing: 'deny'
	});
});

test('consent an add-on reports as stale is denied', () => {
	const environment = createEnvironment({ frcn_cookie_consent: 'accepted' }, {
		frcnCookieNoticeIsConsentStale() { return true; }
	});

	assert.deepEqual(environment.consent, ONLY_FUNCTIONAL);
});

test('nothing is called when the WP Consent API is not active', () => {
	const environment = createEnvironment({}, { wp_set_consent: undefined });

	environment.actionListeners.accept({ preventDefault() {} });

	assert.equal(environment.window.wp_consent_type, undefined);
	assert.deepEqual(environment.calls, []);
});

test('accepting reads per-category consent an add-on writes while handling the decision', () => {
	let addOnCategories = null;
	const environment = createEnvironment({}, {
		frcnCookieNoticeConsentModeState() {
			return addOnCategories;
		}
	});
	const dispatchEvent = environment.document.dispatchEvent;
	environment.document.dispatchEvent = function (event) {
		if ('frcnCookieConsent' === event.type) {
			addOnCategories = { analytics_storage: 'denied', ad_storage: 'granted' };
		}
		dispatchEvent(event);
	};

	environment.actionListeners.accept({ preventDefault() {} });

	assert.equal(environment.consent.statistics, 'deny');
	assert.equal(environment.consent.marketing, 'allow');
});

test('an add-on can trigger the sync after recording a decision itself', () => {
	let accepted = false;
	const environment = createEnvironment({}, {
		frcnCookieNoticeConsentModeState() {
			return accepted ? { analytics_storage: 'granted', ad_storage: 'denied' } : null;
		}
	});

	accepted = true;
	environment.setCookie('frcn_cookie_consent=accepted; path=/');
	environment.window.frcnCookieNoticeSyncWpConsentApi();

	assert.equal(environment.consent.statistics, 'allow');
	assert.equal(environment.consent.marketing, 'deny');
});

test('a partial per-category choice stored as rejected still allows its category', () => {
	const environment = createEnvironment({ frcn_cookie_consent: 'rejected' }, {
		frcnCookieNoticeConsentModeState() {
			return { analytics_storage: 'granted', ad_storage: 'denied' };
		}
	});

	assert.equal(environment.consent.statistics, 'allow');
	assert.equal(environment.consent.marketing, 'deny');
});
