<?php
/**
 * Tests for the PixelYourSite integration: its script waits for consent, its
 * server-side consent check follows the visitor's decision and its cookies
 * are purged.
 *
 * @package FrontConsent
 */

use FrontConsent\Frontend\CookieNotice;
use Yoast\WPTestUtils\WPIntegration\TestCase;

/**
 * PixelYourSite integration test case.
 */
class CookieNoticePixelYourSiteTest extends TestCase {

	/**
	 * CookieNotice instance under test.
	 *
	 * @var CookieNotice
	 */
	private $cookie_notice;

	/**
	 * Consent cookie name.
	 *
	 * @var string
	 */
	private $cookie_name = 'frcn_cookie_consent';

	/**
	 * Enable the banner and build the CookieNotice instance.
	 *
	 * @return void
	 */
	public function set_up() {
		parent::set_up();
		update_option( 'frontconsent_settings', array( 'enable_cookie_notice' => true ) );
		$this->cookie_notice = new CookieNotice();
		$this->cookie_name   = $this->get_cookie_name();
	}

	/**
	 * Reset the cookie, hooks and options set by the test.
	 *
	 * @return void
	 */
	public function tear_down() {
		unset( $_COOKIE[ $this->cookie_name ] );
		remove_all_filters( 'pys_check_consent_by_gdpr' );
		remove_all_filters( 'frcn_cookie_notice_pixelyoursite_consent' );
		remove_all_filters( 'frcn_cookie_notice_has_tracking_consent' );
		remove_all_actions( 'wp_head' );
		remove_all_actions( 'wp_footer' );
		remove_all_actions( 'wp_enqueue_scripts' );
		delete_option( 'frontconsent_settings' );

		parent::tear_down();
	}

	/**
	 * PixelYourSite's script is held back like the other gated scripts.
	 *
	 * @return void
	 */
	public function test_pixelyoursite_script_is_made_inert() {
		// Its helper libraries too: a script optimizer must not hold them
		// back after 'pys' has run.
		foreach ( array( 'jquery-bind-first', 'js-cookie-pys', 'js-sha256', 'pys' ) as $handle ) {
			$this->assertContains( $handle, CookieNotice::get_gated_script_handles(), $handle );
		}

		$tag   = "<script type='text/javascript' src='https://example.org/wp-content/plugins/pixelyoursite/dist/scripts/public.min.js?ver=11.4.5' id='pys-js'></script>\n"; // phpcs:ignore WordPress.WP.EnqueuedResources.NonEnqueuedScript -- Fixture tag.
		$gated = $this->cookie_notice->gate_analytics_scripts( $tag, 'pys' );

		$this->assertStringStartsWith( '<script type="text/plain" data-frcn-consent="analytics"', $gated );
		$this->assertStringContainsString( "id='pys-js'", $gated );
	}

	/**
	 * The consent filter is registered when the banner is enabled.
	 *
	 * @return void
	 */
	public function test_consent_filter_is_registered() {
		$this->assertNotFalse( has_filter( 'pys_check_consent_by_gdpr', array( $this->cookie_notice, 'filter_pixelyoursite_consent' ) ) );
	}

	/**
	 * With the banner off, FrontConsent leaves PixelYourSite alone.
	 *
	 * @return void
	 */
	public function test_consent_filter_is_not_registered_when_banner_is_off() {
		remove_all_filters( 'pys_check_consent_by_gdpr' );
		update_option( 'frontconsent_settings', array( 'enable_cookie_notice' => false ) );

		$cookie_notice = new CookieNotice();

		$this->assertFalse( has_filter( 'pys_check_consent_by_gdpr', array( $cookie_notice, 'filter_pixelyoursite_consent' ) ) );
	}

	/**
	 * Pixels may fire only once the visitor accepted.
	 *
	 * @return void
	 */
	public function test_pixels_follow_the_visitor_decision() {
		$this->assertFalse( $this->cookie_notice->filter_pixelyoursite_consent( true, 'facebook' ), 'No decision yet.' );

		$_COOKIE[ $this->cookie_name ] = 'rejected';
		$this->assertFalse( $this->cookie_notice->filter_pixelyoursite_consent( true, 'facebook' ), 'Rejected.' );

		$_COOKIE[ $this->cookie_name ] = 'garbage';
		$this->assertFalse( $this->cookie_notice->filter_pixelyoursite_consent( true, 'facebook' ), 'Unknown value.' );

		$_COOKIE[ $this->cookie_name ] = 'accepted';
		$this->assertTrue( $this->cookie_notice->filter_pixelyoursite_consent( true, 'facebook' ), 'Accepted.' );
	}

	/**
	 * An add-on that grants or denies tracking consent through the shared
	 * filter (e.g. PRO's logged-in role bypass) decides for PixelYourSite too.
	 *
	 * @return void
	 */
	public function test_follows_the_shared_tracking_consent_filter() {
		add_filter( 'frcn_cookie_notice_has_tracking_consent', '__return_true' );
		$this->assertTrue( $this->cookie_notice->filter_pixelyoursite_consent( true, 'facebook' ), 'Granted by an add-on with no cookie.' );
		remove_filter( 'frcn_cookie_notice_has_tracking_consent', '__return_true' );

		$_COOKIE[ $this->cookie_name ] = 'accepted';
		add_filter( 'frcn_cookie_notice_has_tracking_consent', '__return_false' );
		$this->assertFalse( $this->cookie_notice->filter_pixelyoursite_consent( true, 'facebook' ), 'Denied by an add-on.' );
	}

	/**
	 * A pixel PixelYourSite already turned off stays off after acceptance.
	 *
	 * @return void
	 */
	public function test_keeps_a_pixel_already_denied() {
		$_COOKIE[ $this->cookie_name ] = 'accepted';

		$this->assertFalse( $this->cookie_notice->filter_pixelyoursite_consent( false, 'ga' ) );
	}

	/**
	 * An add-on can change the decision per pixel.
	 *
	 * @return void
	 */
	public function test_decision_is_filterable_per_pixel() {
		$_COOKIE[ $this->cookie_name ] = 'accepted';

		add_filter(
			'frcn_cookie_notice_pixelyoursite_consent',
			function ( $allowed, $pixel ) {
				return 'facebook' === $pixel ? false : $allowed;
			},
			10,
			2
		);

		$this->assertFalse( $this->cookie_notice->filter_pixelyoursite_consent( true, 'facebook' ) );
		$this->assertTrue( $this->cookie_notice->filter_pixelyoursite_consent( true, 'ga' ) );
	}

	/**
	 * PixelYourSite's cookies are deleted on reject and withdrawal.
	 *
	 * @return void
	 */
	public function test_pixelyoursite_cookies_are_purged() {
		$patterns = CookieNotice::get_purge_cookie_patterns();

		foreach ( array( 'pys_*', 'pysTrafficSource', 'last_pys*', 'pbid' ) as $pattern ) {
			$this->assertContains( $pattern, $patterns );
		}
	}

	/**
	 * The consent cookie name the banner uses.
	 *
	 * @return string
	 */
	private function get_cookie_name() {
		$method = new ReflectionMethod( CookieNotice::class, 'get_cookie_name' );
		$method->setAccessible( true );

		return (string) $method->invoke( $this->cookie_notice );
	}
}
