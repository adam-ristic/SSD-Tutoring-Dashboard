<?php
/**
 * REST controller for subscriptions.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Subscriptions_Controller extends COT_Dashboard_Rest_Controller_Base {

	/** @var COT_Dashboard_Subscriptions_Repository */
	private $repository;

	public function __construct( COT_Dashboard_Subscriptions_Repository $repository ) {
		$this->repository = $repository;
	}

	public function get_items( $request ) {
		$rows = $this->repository->find_all();
		return $this->success_response( $request, $rows, 200 );
	}

	public function get_item( $request ) {
		$id = (int) $request['id'];
		$row = $this->repository->find_by_id( $id );
		if ( ! $row ) {
			return $this->error_not_found();
		}
		return $this->success_response( $request, $row, 200 );
	}

	public function create_item( $request ) {
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			$params = array();
		}
		$data = COT_Dashboard_Validator::subscription( $params, false );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		$exists = $this->repository->find_by_id( $data['amelia_subscription_id'] );
		if ( $exists ) {
			return $this->error_bad_request( __( 'Subscription with this amelia_subscription_id already exists.', 'cot-dashboard-api' ), 400 );
		}
		$ok = $this->repository->insert( $data );
		if ( ! $ok ) {
			return new WP_Error( 'db_error', __( 'Failed to create subscription.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}
		$row = $this->repository->find_by_id( $data['amelia_subscription_id'] );
		return $this->success_response( $request, $row, 201 );
	}

	public function update_item( $request ) {
		$id = (int) $request['id'];
		$existing = $this->repository->find_by_id( $id );
		if ( ! $existing ) {
			return $this->error_not_found();
		}
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			$params = array();
		}
		$data = COT_Dashboard_Validator::subscription( $params, true );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		if ( empty( $data ) ) {
			return $this->success_response( $request, $existing, 200 );
		}
		$ok = $this->repository->update( $id, $data );
		if ( ! $ok ) {
			return new WP_Error( 'db_error', __( 'Failed to update subscription.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}
		$row = $this->repository->find_by_id( $id );
		return $this->success_response( $request, $row, 200 );
	}

	public function delete_item( $request ) {
		$id = (int) $request['id'];
		$existing = $this->repository->find_by_id( $id );
		if ( ! $existing ) {
			return $this->error_not_found();
		}
		$ok = $this->repository->delete( $id );
		if ( ! $ok ) {
			return new WP_Error( 'db_error', __( 'Failed to delete subscription.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}
		return new WP_REST_Response( array( 'deleted' => true ), 200 );
	}
}
