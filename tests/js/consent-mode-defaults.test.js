const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const scriptPath = path.resolve(__dirname, '../../assets/cookie-notice/frontconsent-cookie-notice.js');
const cookieNoticeScript = fs.readFileSync(scriptPath, 'utf8');

/**
 * Run the script at parse time (the CSP fallback, setConsentModeDefault())
 * and return every gtag() call it queued on the dataLayer.
 */
function runDefault(consentMode, windowProps) {
	const dataLayerEntries = [];
	const frcnCookieNotice = {
		ajaxUrl: 'https://example.test/wp-admin/admin-ajax.php',
		cookieName: 'frcn_cookie_consent',
		cookiePath: '/',
		expirationDays: 365,
		isPolicyPage: '',
		homeUrl: 'https://example.test/'
	};

	if (consentMode) {
		frcnCookieNotice.consentMode = consentMode;
	}

	vm.runInNewContext(cookieNoticeScript, {
		Array,
		CustomEvent: function () {},
		Date,
		FormData: function () { this.append = function () {}; },
		decodeURIComponent,
		document: {
			readyState: 'loading',
			cookie: '',
			addEventListener() {},
			getElementById() { return null; }
		},
		encodeURIComponent,
		fetch() { return Promise.resolve({ json: () => Promise.resolve({ success: false }) }); },
		frcnCookieNotice,
		window: Object.assign({
			get dataLayer() { return dataLayerEntries; },
			set dataLayer(value) { dataLayerEntries.length = 0; dataLayerEntries.push(...value); },
			location: { protocol: 'https:' },
			setTimeout(callback) { callback(); }
		}, windowProps)
	});

	return dataLayerEntries.map((entry) => Array.from(entry));
}

const find = (calls, command, name) => calls.find((call) => call[0] === command && call[1] === name);

test('the default state waits for the update and redacts ads data', () => {
	const calls = runDefault({ waitForUpdate: 500, adsDataRedaction: true, urlPassthrough: false });

	assert.equal(find(calls, 'consent', 'default')[2].wait_for_update, 500);
	assert.deepEqual(find(calls, 'set', 'ads_data_redaction'), ['set', 'ads_data_redaction', true]);
	assert.equal(find(calls, 'set', 'url_passthrough'), undefined);
});

test('url_passthrough is only set when enabled', () => {
	const calls = runDefault({ waitForUpdate: 500, adsDataRedaction: true, urlPassthrough: true });

	assert.deepEqual(find(calls, 'set', 'url_passthrough'), ['set', 'url_passthrough', true]);
});

test('wait_for_update and ads_data_redaction can be turned off', () => {
	const calls = runDefault({ waitForUpdate: 0, adsDataRedaction: false, urlPassthrough: false });

	assert.equal('wait_for_update' in find(calls, 'consent', 'default')[2], false);
	assert.equal(find(calls, 'set', 'ads_data_redaction'), undefined);
});

test('an add-on state keeps wait_for_update', () => {
	const calls = runDefault(
		{ waitForUpdate: 500, adsDataRedaction: true, urlPassthrough: false },
		{
			frcnCookieNoticeConsentModeState() {
				return { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' };
			}
		}
	);
	const state = find(calls, 'consent', 'default')[2];

	assert.equal(state.analytics_storage, 'granted');
	assert.equal(state.wait_for_update, 500);
});

test('without the localized settings (older cached page) the default is sent as before', () => {
	const calls = runDefault(null);
	const state = find(calls, 'consent', 'default')[2];

	assert.equal(state.analytics_storage, 'denied');
	assert.equal('wait_for_update' in state, false);
	assert.equal(find(calls, 'set', 'ads_data_redaction'), undefined);
});
