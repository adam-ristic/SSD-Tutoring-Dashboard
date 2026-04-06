<?php
/**
 * REST controller for packages purchases + remaining hours.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Packages_Purchased_Controller extends COT_Dashboard_Rest_Controller_Base {

	/** @var COT_Dashboard_Packages_Purchased_Repository */
	private $repository;

	public function __construct( COT_Dashboard_Packages_Purchased_Repository $repository ) {
		$this->repository = $repository;
	}

	/**
	 * GET /students/{wp_id}/packages
	 */
	public function get_packages( $request ) {
		$wp_id = (int) $request['wp_id'];
		$rows  = $this->repository->find_by_student_id( $wp_id );
		return $this->success_response( $request, $rows, 200 );
	}

	/**
	 * GET /students/{wp_id}/package-hours
	 */
	public function get_package_hours( $request ) {
		$wp_id      = (int) $request['wp_id'];
		$remaining  = $this->repository->sum_remaining_hours( $wp_id );
		$payload    = array( 'total_remaining_hours' => $remaining );
		return $this->success_response( $request, $payload, 200 );
	}

	/**
	 * POST /students/{wp_id}/packages/purchase
	 * Body: { amelia_package_id }
	 */
	public function purchase_package( $request ) {
		$wp_id  = (int) $request['wp_id'];
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			$params = array();
		}

		$amelia_package_id = isset( $params['amelia_package_id'] ) ? (int) $params['amelia_package_id'] : 0;
		if ( $wp_id <= 0 || $amelia_package_id <= 0 ) {
			return $this->error_bad_request( __( 'wp_id and amelia_package_id are required.', 'cot-dashboard-api' ), 400 );
		}

		$ok = $this->repository->purchase( $wp_id, $amelia_package_id );
		if ( ! $ok ) {
			return $this->error_bad_request( __( 'Failed to purchase package.', 'cot-dashboard-api' ), 400 );
		}

		$rows = $this->repository->find_by_student_id( $wp_id );
		return $this->success_response( $request, array( 'packages' => $rows ), 201 );
	}
}

