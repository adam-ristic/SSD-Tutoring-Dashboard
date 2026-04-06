<?php
/**
 * REST controller for students.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Students_Controller extends COT_Dashboard_Rest_Controller_Base {

	/** @var COT_Dashboard_Students_Repository */
	private $repository;

	public function __construct( COT_Dashboard_Students_Repository $repository ) {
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
		$enriched = COT_Dashboard_Enriched_Profile::build_student( $row, $id, null );
		return $this->success_response( $request, $enriched, 200 );
	}

	/**
	 * Get enriched student by Amelia customer id (for getProfile(customerId) from Next.js).
	 */
	public function get_item_by_customer( $request ) {
		$customer_id = (int) $request['customer_id'];
		$row         = $this->repository->find_by_amelia_id( $customer_id );
		if ( ! $row ) {
			return $this->error_not_found();
		}
		$wp_id = isset( $row['wp_id'] ) ? (int) $row['wp_id'] : 0;
		$enriched = COT_Dashboard_Enriched_Profile::build_student( $row, $wp_id, null );
		return $this->success_response( $request, $enriched, 200 );
	}

	/**
	 * Get sessions (appointments/bookings) for a student by wp_id.
	 * Query params: start_date, end_date (YYYY-MM-DD). Resolves amelia_id from cot_students and reads from Amelia MySQL tables.
	 */
	public function get_sessions( $request ) {
		$wp_id = (int) $request['id'];
		$row   = $this->repository->find_by_id( $wp_id );
		if ( ! $row ) {
			return $this->error_not_found();
		}
		$start_date = $request->get_param( 'start_date' );
		$end_date   = $request->get_param( 'end_date' );
		if ( ! is_string( $start_date ) || ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $start_date ) ) {
			$start_date = gmdate( 'Y-m-d', strtotime( '-30 days' ) );
		}
		if ( ! is_string( $end_date ) || ! preg_match( '/^\d{4}-\d{2}-\d{2}$/', $end_date ) ) {
			$end_date = gmdate( 'Y-m-d', strtotime( '+90 days' ) );
		}
		$sessions = COT_Dashboard_Amelia_Sessions::get_sessions_for_student( $wp_id, $start_date, $end_date );
		return $this->success_response( $request, $sessions, 200 );
	}

	/**
	 * Returns the latest booking id saved on cot_students.last_appointment_id.
	 * Also resolves appointment/provider/service context from Amelia when available.
	 */
	public function get_last_appointment( $request ) {
		global $wpdb;
		$wp_id = (int) $request['id'];
		$row   = $this->repository->find_by_id( $wp_id );
		if ( ! $row ) {
			return $this->error_not_found();
		}

		$last_appointment_id = isset( $row['last_appointment_id'] ) && is_numeric( $row['last_appointment_id'] )
			? (int) $row['last_appointment_id']
			: null;

		$payload = array(
			'wp_id'               => (int) $wp_id,
			'amelia_id'           => isset( $row['amelia_id'] ) && is_numeric( $row['amelia_id'] ) ? (int) $row['amelia_id'] : null,
			'last_appointment_id' => $last_appointment_id,
			'booking_id'          => $last_appointment_id,
			'appointment_id'      => null,
			'provider_id'         => null,
			'service_id'          => null,
		);

		if ( $last_appointment_id && $last_appointment_id > 0 ) {
			$bookings_table = $wpdb->prefix . 'amelia_customer_bookings';
			$appt_table     = $wpdb->prefix . 'amelia_appointments';

			$cb_id_col          = self::column_exists( $bookings_table, 'id' ) ? 'id' : '';
			$cb_appointment_col = self::column_exists( $bookings_table, 'appointmentId' ) ? 'appointmentId' : ( self::column_exists( $bookings_table, 'appointment_id' ) ? 'appointment_id' : '' );
			$a_id_col           = self::column_exists( $appt_table, 'id' ) ? 'id' : '';
			$a_provider_col     = self::column_exists( $appt_table, 'providerId' ) ? 'providerId' : ( self::column_exists( $appt_table, 'provider_id' ) ? 'provider_id' : '' );
			$a_service_col      = self::column_exists( $appt_table, 'serviceId' ) ? 'serviceId' : ( self::column_exists( $appt_table, 'service_id' ) ? 'service_id' : '' );

			if ( '' !== $cb_id_col && '' !== $cb_appointment_col ) {
				$appointment_id = $wpdb->get_var(
					$wpdb->prepare(
						"SELECT {$cb_appointment_col} FROM {$bookings_table} WHERE {$cb_id_col} = %d LIMIT 1",
						$last_appointment_id
					)
				);
				if ( is_numeric( $appointment_id ) ) {
					$payload['appointment_id'] = (int) $appointment_id;
				}
			}

			if ( $payload['appointment_id'] && '' !== $a_id_col && '' !== $a_provider_col && '' !== $a_service_col ) {
				$amelia_appt = $wpdb->get_row(
					$wpdb->prepare(
						"SELECT {$a_provider_col} AS provider_id, {$a_service_col} AS service_id FROM {$appt_table} WHERE {$a_id_col} = %d LIMIT 1",
						(int) $payload['appointment_id']
					),
					ARRAY_A
				);
				if ( is_array( $amelia_appt ) ) {
					if ( isset( $amelia_appt['provider_id'] ) && is_numeric( $amelia_appt['provider_id'] ) ) {
						$payload['provider_id'] = (int) $amelia_appt['provider_id'];
					}
					if ( isset( $amelia_appt['service_id'] ) && is_numeric( $amelia_appt['service_id'] ) ) {
						$payload['service_id'] = (int) $amelia_appt['service_id'];
					}
				}
			}
		}

		return $this->success_response( $request, $payload, 200 );
	}

	public function create_item( $request ) {
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			$params = array();
		}
		$data = COT_Dashboard_Validator::student( $params, false );
		if ( is_wp_error( $data ) ) {
			return $data;
		}

		$email      = $data['email'];
		$password   = $data['password'];
		$first_name = $data['first_name'];
		$last_name  = $data['last_name'];
		$role       = ! empty( $data['role'] ) ? $data['role'] : 'amelia-customer';

		if ( ! get_role( $role ) ) {
			// Ensure role exists in environments where it was not pre-created.
			add_role( $role, 'Amelia Customer', array( 'read' => true ) );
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
				'type'       => 'customer',
				'externalId' => (int) $wp_user_id,
				'status'     => 'visible',
			),
			array( '%s', '%s', '%s', '%s', '%d', '%s' )
		);

		if ( false === $amelia_ok ) {
			require_once ABSPATH . 'wp-admin/includes/user.php';
			wp_delete_user( (int) $wp_user_id );
			return new WP_Error( 'db_error', __( 'Failed to create Amelia customer.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}

		$amelia_id = (int) $wpdb->insert_id;
		$ok        = $this->repository->insert(
			array(
				'wp_id'     => (int) $wp_user_id,
				'amelia_id' => $amelia_id,
			)
		);
		if ( ! $ok ) {
			$wpdb->delete( $amelia_table, array( 'id' => $amelia_id ), array( '%d' ) );
			require_once ABSPATH . 'wp-admin/includes/user.php';
			wp_delete_user( (int) $wp_user_id );
			return new WP_Error( 'db_error', __( 'Failed to create student mapping.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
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
		$data = COT_Dashboard_Validator::student( $params, true );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		if ( empty( $data ) ) {
			return $this->success_response( $request, $existing, 200 );
		}
		$ok = $this->repository->update( $id, $data );
		if ( ! $ok ) {
			return new WP_Error( 'db_error', __( 'Failed to update student.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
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
			return new WP_Error( 'db_error', __( 'Failed to delete student.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}
		return new WP_REST_Response( array( 'deleted' => true ), 200 );
	}

	/**
	 * Check if a table contains a given column.
	 *
	 * @param string $table
	 * @param string $column
	 * @return bool
	 */
	private static function column_exists( $table, $column ) {
		global $wpdb;
		$result = $wpdb->get_var(
			$wpdb->prepare( "SHOW COLUMNS FROM {$table} LIKE %s", $column )
		);
		return ! empty( $result );
	}
}
