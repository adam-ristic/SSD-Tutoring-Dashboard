<?php
/**
 * Base REST controller: common response and error helpers.
 * Controllers extend this and implement get_items, get_item, create_item, update_item, delete_item.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

abstract class COT_Dashboard_Rest_Controller_Base {

	/**
	 * @var string REST namespace.
	 */
	protected $namespace = COT_DASHBOARD_API_NAMESPACE;

	/**
	 * @param WP_REST_Request $request
	 * @param array|null      $data
	 * @param int             $status
	 * @return WP_REST_Response
	 */
	protected function success_response( $request, $data, $status = 200 ) {
		return new WP_REST_Response( array( 'data' => $data ), $status );
	}

	/**
	 * @param string $message
	 * @param int    $status 404 or 400, etc.
	 * @return WP_Error
	 */
	protected function error_not_found( $message = null, $status = 404 ) {
		return new WP_Error(
			'rest_not_found',
			$message ?: __( 'Resource not found.', 'cot-dashboard-api' ),
			array( 'status' => $status )
		);
	}

	/**
	 * @param string $message
	 * @param int    $status
	 * @return WP_Error
	 */
	protected function error_bad_request( $message, $status = 400 ) {
		return new WP_Error( 'rest_invalid', $message, array( 'status' => $status ) );
	}
}
