<?php
/**
 * REST controller for reviews. Uses composite key (professor_id, student_id).
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Reviews_Controller extends COT_Dashboard_Rest_Controller_Base {

	/** @var COT_Dashboard_Reviews_Repository */
	private $repository;

	public function __construct( COT_Dashboard_Reviews_Repository $repository ) {
		$this->repository = $repository;
	}

	public function get_items( $request ) {
		$filters = array();
		if ( $request->get_param( 'professor_id' ) !== null && is_numeric( $request->get_param( 'professor_id' ) ) ) {
			$filters['professor_id'] = (int) $request->get_param( 'professor_id' );
		}
		if ( $request->get_param( 'student_id' ) !== null && is_numeric( $request->get_param( 'student_id' ) ) ) {
			$filters['student_id'] = (int) $request->get_param( 'student_id' );
		}
		$rows = $this->repository->find_all( $filters );
		return $this->success_response( $request, $rows, 200 );
	}

	public function get_item( $request ) {
		$professor_id = (int) $request['professor_id'];
		$student_id   = (int) $request['student_id'];
		$row = $this->repository->find_by_composite( $professor_id, $student_id );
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
		$data = COT_Dashboard_Validator::review( $params, false );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		$exists = $this->repository->find_by_composite( $data['professor_id'], $data['student_id'] );
		if ( $exists ) {
			return $this->error_bad_request( __( 'Review for this professor and student already exists.', 'cot-dashboard-api' ), 400 );
		}
		$ok = $this->repository->insert( $data );
		if ( ! $ok ) {
			return new WP_Error( 'db_error', __( 'Failed to create review.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}
		$row = $this->repository->find_by_composite( $data['professor_id'], $data['student_id'] );
		return $this->success_response( $request, $row, 201 );
	}

	public function update_item( $request ) {
		$professor_id = (int) $request['professor_id'];
		$student_id   = (int) $request['student_id'];
		$existing = $this->repository->find_by_composite( $professor_id, $student_id );
		if ( ! $existing ) {
			return $this->error_not_found();
		}
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			$params = array();
		}
		$data = COT_Dashboard_Validator::review( $params, true );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		if ( empty( $data ) ) {
			return $this->success_response( $request, $existing, 200 );
		}
		$ok = $this->repository->update_by_composite( $professor_id, $student_id, $data );
		if ( ! $ok ) {
			return new WP_Error( 'db_error', __( 'Failed to update review.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}
		$row = $this->repository->find_by_composite( $professor_id, $student_id );
		return $this->success_response( $request, $row, 200 );
	}

	public function delete_item( $request ) {
		$professor_id = (int) $request['professor_id'];
		$student_id   = (int) $request['student_id'];
		$existing = $this->repository->find_by_composite( $professor_id, $student_id );
		if ( ! $existing ) {
			return $this->error_not_found();
		}
		$ok = $this->repository->delete_by_composite( $professor_id, $student_id );
		if ( ! $ok ) {
			return new WP_Error( 'db_error', __( 'Failed to delete review.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}
		return new WP_REST_Response( array( 'deleted' => true ), 200 );
	}
}
