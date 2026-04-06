<?php
/**
 * REST API permission callbacks. Only administrators can access the custom API.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Permissions {

	/**
	 * Permission callback for all custom REST routes. Requires manage_options.
	 *
	 * @param WP_REST_Request $request Request object.
	 * @return true|WP_Error True if allowed, WP_Error with 403 otherwise.
	 */
	public static function require_admin( $request ) {
		if ( current_user_can( 'manage_options' ) ) {
			return true;
		}
		return new WP_Error(
			'rest_forbidden',
			__( 'Only administrators can access this API.', 'cot-dashboard-api' ),
			array( 'status' => 403 )
		);
	}
}
