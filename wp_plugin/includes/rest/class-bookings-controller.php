<?php
/**
 * REST controller for bookings.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Bookings_Controller extends COT_Dashboard_Rest_Controller_Base {

	/** @var COT_Dashboard_Bookings_Repository */
	private $repository;

	public function __construct( COT_Dashboard_Bookings_Repository $repository ) {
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

	/**
	 * Get COT booking row by Amelia appointment id.
	 * Resolves booking id from amelia_customer_bookings and then loads cot_bookings by PK.
	 */
	public function get_item_by_appointment( $request ) {
		global $wpdb;
		$appointment_id = (int) $request['appointment_id'];
		if ( $appointment_id <= 0 ) {
			return $this->error_bad_request( __( 'appointment_id is required.', 'cot-dashboard-api' ), 400 );
		}

		$t_bookings = $wpdb->prefix . 'amelia_customer_bookings';
		$cb_id_col  = self::column_exists( $t_bookings, 'id' ) ? 'id' : '';
		$cb_appt_col = self::column_exists( $t_bookings, 'appointmentId' ) ? 'appointmentId' : ( self::column_exists( $t_bookings, 'appointment_id' ) ? 'appointment_id' : '' );
		if ( '' === $cb_id_col || '' === $cb_appt_col ) {
			return $this->error_not_found();
		}

		// Pick the latest booking for that appointment (appointments can have multiple bookings).
		$booking_id = (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT {$cb_id_col} FROM {$t_bookings} WHERE {$cb_appt_col} = %d ORDER BY {$cb_id_col} DESC LIMIT 1",
				$appointment_id
			)
		);
		if ( $booking_id <= 0 ) {
			return $this->error_not_found();
		}

		$row = $this->repository->find_by_id( $booking_id );
		if ( ! $row ) {
			return $this->error_not_found();
		}
		$row['appointment_id'] = $appointment_id;
		return $this->success_response( $request, $row, 200 );
	}

	private static function column_exists( $table, $column ) {
		global $wpdb;
		$result = $wpdb->get_var(
			$wpdb->prepare( "SHOW COLUMNS FROM {$table} LIKE %s", $column )
		);
		return ! empty( $result );
	}

	public function create_item( $request ) {
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			$params = array();
		}
		$data = COT_Dashboard_Validator::booking( $params, false );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		$exists = $this->repository->find_by_id( $data['amelia_booking'] );
		if ( $exists ) {
			return $this->error_bad_request( __( 'Booking with this amelia_booking id already exists.', 'cot-dashboard-api' ), 400 );
		}

		// If paying with package hours, consume 1 hour before inserting the booking.
		// This keeps "is_paid_with_tokens" consistent with having remaining_hours available.
		if ( array_key_exists( 'is_paid_with_tokens', $data ) && (int) $data['is_paid_with_tokens'] === 1 ) {
			$student_id = isset( $data['student_id'] ) ? (int) $data['student_id'] : 0;
			if ( $student_id <= 0 ) {
				return $this->error_bad_request( __( 'student_id is required when is_paid_with_tokens is enabled.', 'cot-dashboard-api' ), 400 );
			}

			$packages_purchased_repo = new COT_Dashboard_Packages_Purchased_Repository();
			$ok = $packages_purchased_repo->decrement_one_hour( $student_id );
			if ( ! $ok ) {
				return $this->error_bad_request( __( 'No package hours remaining.', 'cot-dashboard-api' ), 400 );
			}
		}

		$ok = $this->repository->insert( $data );
		if ( ! $ok ) {
			return new WP_Error( 'db_error', __( 'Failed to create booking.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}
		$row = $this->repository->find_by_id( $data['amelia_booking'] );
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
		$data = COT_Dashboard_Validator::booking( $params, true );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		if ( empty( $data ) ) {
			return $this->success_response( $request, $existing, 200 );
		}
		$ok = $this->repository->update( $id, $data );
		if ( ! $ok ) {
			return new WP_Error( 'db_error', __( 'Failed to update booking.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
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
			return new WP_Error( 'db_error', __( 'Failed to delete booking.', 'cot-dashboard-api' ), array( 'status' => 500 ) );
		}
		return new WP_REST_Response( array( 'deleted' => true ), 200 );
	}
}
