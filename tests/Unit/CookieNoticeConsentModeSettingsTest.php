<?php
/**
 * Tests for the extra Google Consent Mode settings sent with the default state.
 *
 * @package FrontConsent
 */

use FrontConsent\Frontend\CookieNotice;
use Yoast\WPTestUtils\WPIntegration\TestCase;

/**
 * Consent Mode settings test case.
 */
class CookieNoticeConsentModeSettingsTest extends TestCase {

	/**
	 * CookieNotice instance under test.
	 *
	 * @var CookieNotice
	 */
	private $cookie_notice;

	/**
	 * Enable the banner and build the CookieNotice instance.
	 *
	 * @return void
	 */
	public function set_up() {
		parent::set_up();
		update_option( 'frontconsent_settings', array( 'enable_cookie_notice' => true ) );
		$this->cookie_notice = new CookieNotice();
	}

	/**
	 * Reset scripts, filters and options.
	 *
	 * @return void
	 */
	public function tear_down() {
		wp_deregister_script( 'frontconsent-cookie-notice' );
		wp_deregister_script( 'frontconsent-consent-mode-default' );
		wp_scripts()->done = array_diff( wp_scripts()->done, array( 'frontconsent-consent-mode-default', 'frontconsent-cookie-notice' ) );
		wp_deregister_style( 'frontconsent-cookie-notice' );
		remove_all_filters( 'frcn_cookie_notice_consent_mode_wait_for_update' );
		remove_all_filters( 'frcn_cookie_notice_consent_mode_ads_data_redaction' );
		remove_all_filters( 'frcn_cookie_notice_consent_mode_url_passthrough' );
		remove_all_actions( 'wp_head' );
		remove_all_actions( 'wp_footer' );
		remove_all_actions( 'wp_enqueue_scripts' );
		delete_option( 'frontconsent_settings' );

		parent::tear_down();
	}

	/**
	 * Print the wp_head Consent Mode default script.
	 *
	 * @return string
	 */
	private function render_default() {
		// wp_print_scripts() prints a handle once per request: start clean.
		wp_deregister_script( 'frontconsent-consent-mode-default' );
		wp_scripts()->done = array_diff( wp_scripts()->done, array( 'frontconsent-consent-mode-default' ) );

		ob_start();
		$this->cookie_notice->render_consent_mode_default();
		return ob_get_clean();
	}

	/**
	 * By default the state waits 500 ms for the update and ad click
	 * identifiers are redacted; URL passthrough stays off.
	 *
	 * @return void
	 */
	public function test_default_waits_for_the_update_and_redacts_ads_data() {
		$html = $this->render_default();

		$this->assertStringContainsString( 'state.wait_for_update = 500;', $html );
		$this->assertStringContainsString( "gtag( 'set', 'ads_data_redaction', true );", $html );
		$this->assertStringNotContainsString( 'url_passthrough', $html );

		// Set after any add-on override, right before the default is sent.
		$this->assertLessThan( strpos( $html, "gtag( 'consent', 'default', state )" ), strpos( $html, 'state.wait_for_update' ) );
		$this->assertGreaterThan( strpos( $html, 'frcnCookieNoticeIsConsentStale' ), strpos( $html, 'state.wait_for_update' ) );
	}

	/**
	 * Each setting can be changed with its filter.
	 *
	 * @return void
	 */
	public function test_settings_are_filterable() {
		add_filter( 'frcn_cookie_notice_consent_mode_wait_for_update', '__return_zero' );
		add_filter( 'frcn_cookie_notice_consent_mode_ads_data_redaction', '__return_false' );
		add_filter( 'frcn_cookie_notice_consent_mode_url_passthrough', '__return_true' );

		$html = $this->render_default();

		$this->assertStringNotContainsString( 'wait_for_update', $html );
		$this->assertStringNotContainsString( 'ads_data_redaction', $html );
		$this->assertStringContainsString( "gtag( 'set', 'url_passthrough', true );", $html );
	}

	/**
	 * A negative wait is treated as off.
	 *
	 * @return void
	 */
	public function test_negative_wait_is_ignored() {
		add_filter(
			'frcn_cookie_notice_consent_mode_wait_for_update',
			function () {
				return -100;
			}
		);

		$this->assertSame( 0, CookieNotice::get_consent_mode_settings()['wait_for_update'] );
		$this->assertStringNotContainsString( 'wait_for_update', $this->render_default() );
	}

	/**
	 * The same settings reach the script's CSP fallback.
	 *
	 * @return void
	 */
	public function test_settings_are_localized_for_the_csp_fallback() {
		add_filter( 'frcn_cookie_notice_consent_mode_url_passthrough', '__return_true' );

		$this->cookie_notice->enqueue_assets();
		$data = wp_scripts()->get_data( 'frontconsent-cookie-notice', 'data' );

		$this->assertStringContainsString( '"consentMode":{"waitForUpdate":500,"adsDataRedaction":true,"urlPassthrough":true}', $data );
	}
}
