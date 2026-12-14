<?php
/**
 * Tests for answering the WP Consent API from FrontConsent's own decision.
 *
 * @package FrontConsent
 */

use FrontConsent\Frontend\CookieNotice;
use Yoast\WPTestUtils\WPIntegration\TestCase;

class CookieNoticeWpConsentApiTest extends TestCase {

	/**
	 * @var CookieNotice
	 */
	private $cookie_notice;

	public function set_up() {
		parent::set_up();
		$this->cookie_notice = new CookieNotice();
		unset( $_COOKIE['frcn_cookie_consent'] );
	}

	public function tear_down() {
		unset( $_COOKIE['frcn_cookie_consent'] );
		remove_all_filters( 'frcn_cookie_notice_has_tracking_consent' );
		remove_all_filters( 'frcn_cookie_notice_allowed_tracking_categories' );
		delete_option( 'frontconsent_settings' );
		parent::tear_down();
	}

	public function test_consent_type_is_optin() {
		$this->assertSame( 'optin', $this->cookie_notice->filter_wp_consent_type() );
	}

	public function test_filters_are_registered_only_when_the_cookie_notice_is_enabled() {
		remove_all_filters( 'wp_get_consent_type' );
		remove_all_filters( 'wp_has_consent' );

		$disabled = new CookieNotice();
		$this->assertFalse( has_filter( 'wp_get_consent_type', array( $disabled, 'filter_wp_consent_type' ) ) );
		$this->assertFalse( has_filter( 'wp_has_consent', array( $disabled, 'filter_wp_has_consent' ) ) );

		update_option( 'frontconsent_settings', array( 'enable_cookie_notice' => true ) );
		$enabled = new CookieNotice();
		$this->assertNotFalse( has_filter( 'wp_get_consent_type', array( $enabled, 'filter_wp_consent_type' ) ) );
		$this->assertNotFalse( has_filter( 'wp_has_consent', array( $enabled, 'filter_wp_has_consent' ) ) );

		remove_all_filters( 'wp_get_consent_type' );
		remove_all_filters( 'wp_has_consent' );
	}

	public function test_functional_is_always_allowed() {
		$this->assertTrue( $this->cookie_notice->filter_wp_has_consent( false, 'functional' ) );
	}

	public function test_undecided_visitor_has_no_consent_even_if_the_api_cookie_says_allow() {
		foreach ( array( 'preferences', 'statistics', 'statistics-anonymous', 'marketing' ) as $category ) {
			$this->assertFalse( $this->cookie_notice->filter_wp_has_consent( true, $category ), $category );
		}
	}

	public function test_rejected_visitor_has_no_consent() {
		$_COOKIE['frcn_cookie_consent'] = 'rejected';

		$this->assertFalse( $this->cookie_notice->filter_wp_has_consent( true, 'statistics' ) );
		$this->assertFalse( $this->cookie_notice->filter_wp_has_consent( true, 'marketing' ) );
	}

	public function test_accepted_visitor_has_consent_before_the_api_cookie_exists() {
		$_COOKIE['frcn_cookie_consent'] = 'accepted';

		foreach ( array( 'preferences', 'statistics', 'statistics-anonymous', 'marketing' ) as $category ) {
			$this->assertTrue( $this->cookie_notice->filter_wp_has_consent( false, $category ), $category );
		}
	}

	public function test_follows_the_shared_tracking_consent_filter() {
		$_COOKIE['frcn_cookie_consent'] = 'accepted';
		add_filter( 'frcn_cookie_notice_has_tracking_consent', '__return_false' );

		$this->assertFalse( $this->cookie_notice->filter_wp_has_consent( true, 'statistics' ) );
	}

	public function test_per_category_consent_from_an_add_on() {
		$_COOKIE['frcn_cookie_consent'] = 'accepted';
		add_filter(
			'frcn_cookie_notice_allowed_tracking_categories',
			static function () {
				return array(
					'analytics' => true,
					'marketing' => false,
				);
			}
		);

		$this->assertTrue( $this->cookie_notice->filter_wp_has_consent( false, 'statistics' ) );
		$this->assertTrue( $this->cookie_notice->filter_wp_has_consent( false, 'statistics-anonymous' ) );
		$this->assertTrue( $this->cookie_notice->filter_wp_has_consent( false, 'preferences' ) );
		$this->assertFalse( $this->cookie_notice->filter_wp_has_consent( true, 'marketing' ) );
	}

	public function test_preferences_need_an_allowed_category_from_an_add_on() {
		$_COOKIE['frcn_cookie_consent'] = 'accepted';
		add_filter(
			'frcn_cookie_notice_allowed_tracking_categories',
			static function () {
				return array(
					'analytics' => false,
					'marketing' => false,
				);
			}
		);

		$this->assertFalse( $this->cookie_notice->filter_wp_has_consent( true, 'preferences' ) );
	}
}
