<?php
/**
 * REST controller for professors.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Professors_Controller extends COT_Dashboard_Rest_Controller_Base {

	/** @var COT_Dashboard_Professors_Repository */
	private $repository;

	public function __construct( COT_Dashboard_Professors_Repository $repository ) {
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
		$enriched = COT_Dashboard_Enriched_Profile::build_professor( $row, $id );
		return $this->success_response( $request, $enriched, 200 );
	}

	/**
	 * GET enriched professor by Amelia provider id (for student book-session URLs).
	 */
	public function get_item_by_amelia( $request ) {
		$amelia_id = (int) $request['amelia_id'];
		$row       = $this->repository->find_by_amelia_id( $amelia_id );
		if ( ! $row ) {
			return $this->error_not_found();
		}
		$wp_id    = isset( $row['wp_id'] ) ? (int) $row['wp_id'] : 0;
		$enriched = COT_Dashboard_Enriched_Profile::build_professor( $row, $wp_id );
		return $this->success_response( $request, $enriched, 200 );
	}

	public function create_item( $request ) {
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			$params = array();
		}
		$data = COT_Dashboard_Validator::professor( $params, false );
		if ( is_wp_error( $data ) ) {
			return $data;
		}

		$email      = $data['email'];
		$password   = $data['password'];
		$first_name = $data['first_name'];
		$last_name  = $data['last_name'];
		$role       = ! empty( $data['role'] ) ? $data['role'] : 'amelia-employee';

		if ( ! get_role( $role ) ) {
			add_role( $role, 'Amelia Employee', array( 'read' => true ) );
		}

		if ( email_exists( $email ) || username_exists( $email ) ) {
			return $this->error_bad_request( __( 'A WordPress user with this email already exists.', 'cot-dashboard-api' ), 400 );
		}

		$wp_user_id = wp_insert_user(
			array(
				'user_login'   => $email,
				'user_pass'    => $password,
				'user_email'   => $email,
				'first_name'   => $first_name,
				'last_name'    => $last_name,
				'display_name' => trim( $first_name . ' ' . $last_name ),
				'role'         => $role,
			)
		);
		if ( is_wp_error( $wp_user_id ) ) {
			return new WP_Error(
				'wp_user_create_failed',
				$wp_user_id->get_error_message(),
				array( 'status' => 400 )
			);
		}

		global $wpdb;
		$amelia_table = $wpdb->prefix . 'amelia_users';
		$amelia_ok    = $wpdb->insert(
			$amelia_table,
			array(
				'firstName'  => $first_name,
				'lastName'   => $last_name,
				'email'      => $email,
				'type'       => 'provider',
				'externalId' => (int) $wp_user_id,
				'status'     => 'visible',
			),
			array( '%s', '%s', '%s', '%s', '%d', '%s' )
		);

		if ( false === $amelia_ok ) {
			require_once ABSPATH . 'wp-admin/includes/user.php';
			wp_delete_user( (int) $wp_user_id );
			return new WP_Error( 'db_error', __( 'Failed to create Amelia provider.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}

		$amelia_id = (int) $wpdb->insert_id;

		$ok = $this->repository->insert(
			array(
				'wp_id'         => (int) $wp_user_id,
				'amelia_id'     => $amelia_id,
				'about'         => isset( $data['about'] ) ? $data['about'] : null,
				'about_session' => isset( $data['about_session'] ) ? $data['about_session'] : null,
				'price'         => isset( $data['price'] ) ? $data['price'] : null,
				'background'    => isset( $data['background'] ) ? $data['background'] : null,
			)
		);
		if ( ! $ok ) {
			$wpdb->delete( $amelia_table, array( 'id' => $amelia_id ), array( '%d' ) );
			require_once ABSPATH . 'wp-admin/includes/user.php';
			wp_delete_user( (int) $wp_user_id );
			return new WP_Error( 'db_error', __( 'Failed to create professor mapping.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}

		$row = $this->repository->find_by_id( (int) $wp_user_id );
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
		$data = COT_Dashboard_Validator::professor( $params, true );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		if ( empty( $data ) ) {
			return $this->success_response( $request, $existing, 200 );
		}
		$ok = $this->repository->update( $id, $data );
		if ( ! $ok ) {
			return new WP_Error( 'db_error', __( 'Failed to update professor.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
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
			return new WP_Error( 'db_error', __( 'Failed to delete professor.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}
		return new WP_REST_Response( array( 'deleted' => true ), 200 );
	}
}
