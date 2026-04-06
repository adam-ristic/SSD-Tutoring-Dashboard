<?php
/**
 * Plugin Name: COT Dashboard API
 * Description: Custom REST API for students, professors, bookings, packages, subscriptions, and reviews. Admin-only. Creates MySQL tables on activation.
 * Version: 1.0.0
 * Author: COT
 * License: GPL v2 or later
 * Text Domain: cot-dashboard-api
 */

defined( 'ABSPATH' ) || exit;

const COT_DASHBOARD_API_VERSION = '1.0.0';
const COT_DASHBOARD_API_NAMESPACE = 'wp-cot/v1';
const COT_DASHBOARD_API_PLUGIN_FILE = __FILE__;

define( 'COT_DASHBOARD_API_PATH', plugin_dir_path( __FILE__ ) );

// Core includes.
require_once COT_DASHBOARD_API_PATH . 'includes/class-activator.php';
require_once COT_DASHBOARD_API_PATH . 'includes/class-schema.php';
require_once COT_DASHBOARD_API_PATH . 'includes/class-permissions.php';
require_once COT_DASHBOARD_API_PATH . 'includes/class-validator.php';
require_once COT_DASHBOARD_API_PATH . 'includes/class-enriched-profile.php';
require_once COT_DASHBOARD_API_PATH . 'includes/class-amelia-sessions.php';
require_once COT_DASHBOARD_API_PATH . 'includes/class-amelia-booking-hooks.php';

// Repositories.
require_once COT_DASHBOARD_API_PATH . 'repository/class-repository-base.php';
require_once COT_DASHBOARD_API_PATH . 'repository/class-students-repository.php';
require_once COT_DASHBOARD_API_PATH . 'repository/class-professors-repository.php';
require_once COT_DASHBOARD_API_PATH . 'repository/class-bookings-repository.php';
require_once COT_DASHBOARD_API_PATH . 'repository/class-packages-repository.php';
require_once COT_DASHBOARD_API_PATH . 'repository/class-packages-purchased-repository.php';
require_once COT_DASHBOARD_API_PATH . 'repository/class-subscriptions-repository.php';
require_once COT_DASHBOARD_API_PATH . 'repository/class-reviews-repository.php';
require_once COT_DASHBOARD_API_PATH . 'repository/class-subjects-repository.php';
require_once COT_DASHBOARD_API_PATH . 'repository/class-subject-courses-repository.php';

// REST controllers.
require_once COT_DASHBOARD_API_PATH . 'includes/rest/class-rest-controller-base.php';
require_once COT_DASHBOARD_API_PATH . 'includes/rest/class-students-controller.php';
require_once COT_DASHBOARD_API_PATH . 'includes/rest/class-professors-controller.php';
require_once COT_DASHBOARD_API_PATH . 'includes/rest/class-bookings-controller.php';
require_once COT_DASHBOARD_API_PATH . 'includes/rest/class-packages-controller.php';
require_once COT_DASHBOARD_API_PATH . 'includes/rest/class-packages-purchased-controller.php';
require_once COT_DASHBOARD_API_PATH . 'includes/rest/class-subscriptions-controller.php';
require_once COT_DASHBOARD_API_PATH . 'includes/rest/class-reviews-controller.php';
require_once COT_DASHBOARD_API_PATH . 'includes/rest/class-subjects-controller.php';

require_once COT_DASHBOARD_API_PATH . 'includes/class-rest-routes.php';

register_activation_hook( COT_DASHBOARD_API_PLUGIN_FILE, array( 'COT_Dashboard_Activator', 'activate' ) );
register_activation_hook( COT_DASHBOARD_API_PLUGIN_FILE, array( 'COT_Dashboard_Activator', 'flush_rewrite_rules' ) );

add_action( 'rest_api_init', function () {
	$routes = new COT_Dashboard_Rest_Routes();
	$routes->register();
} );

COT_Dashboard_Amelia_Booking_Hooks::register();
