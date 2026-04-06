<?php
/**
 * Amelia integration hooks.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Amelia_Booking_Hooks {

	/**
	 * Register all Amelia hooks consumed by this plugin.
	 * amelia_after_booking_added: fires with $appointment (front-end form, back-end, customer panel).
	 * amelia_after_appointment_booking_saved: fires with ($booking, $service, $appointment) when a booking is saved to DB (may also run for API-created bookings).
	 */
	public static function register() {
		add_action( 'amelia_after_booking_added', array( __CLASS__, 'on_after_booking_added' ), 10, 1 );
		add_action( 'amelia_after_appointment_booking_saved', array( __CLASS__, 'on_after_appointment_booking_saved' ), 10, 3 );
	}

	/**
	 * Hook handler for amelia_after_booking_added.
	 * Receives $appointment (object). Persists the latest Amelia booking id into cot_students.last_appointment_id.
	 *
	 * @param mixed $payload Hook payload (appointment object; may have ->bookings[0]->id, ->bookings[0]->customerId).
	 */
	public static function on_after_booking_added( $payload ) {
		self::persist_last_booking_for_customer( $payload );
	}

	/**
	 * Hook handler for amelia_after_appointment_booking_saved.
	 * Fires when a booking is saved to the database (may run for API-created bookings).
	 *
	 * @param mixed $booking  Booking entity (id, customerId).
	 * @param mixed $service  Service entity (unused).
	 * @param mixed $appointment Appointment entity (unused here; we use $booking).
	 */
	public static function on_after_appointment_booking_saved( $booking, $service, $appointment ) {
		self::persist_last_booking_for_customer( $booking );
	}

	/**
	 * Resolve booking id and customer id from payload, then set cot_students.last_appointment_id for that customer.
	 *
	 * @param mixed $payload Appointment object, booking object, or array.
	 */
	private static function persist_last_booking_for_customer( $payload ) {
		global $wpdb;

		$booking_id = self::extract_booking_id( $payload );
		if ( $booking_id <= 0 ) {
			return;
		}

		$customer_id = self::extract_customer_id( $payload );
		if ( $customer_id <= 0 ) {
			$customer_id = self::find_customer_id_by_booking( $booking_id );
		}
		if ( $customer_id <= 0 ) {
			return;
		}

		$students_table = $wpdb->prefix . 'cot_students';
		$wpdb->update(
			$students_table,
			array( 'last_appointment_id' => $booking_id ),
			array( 'amelia_id' => $customer_id ),
			array( '%d' ),
			array( '%d' )
		);
	}

	/**
	 * @param int $booking_id Amelia booking id from amelia_customer_bookings.id.
	 * @return int Amelia customer id or 0.
	 */
	private static function find_customer_id_by_booking( $booking_id ) {
		global $wpdb;
		$table = $wpdb->prefix . 'amelia_customer_bookings';

		$customer_col = self::column_exists( $table, 'customerId' ) ? 'customerId' : 'customer_id';
		$id_col       = self::column_exists( $table, 'id' ) ? 'id' : '';
		if ( '' === $id_col || '' === $customer_col ) {
			return 0;
		}

		$value = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT {$customer_col} FROM {$table} WHERE {$id_col} = %d LIMIT 1",
				$booking_id
			)
		);
		return is_numeric( $value ) ? (int) $value : 0;
	}

	/**
	 * @param mixed  $payload Hook payload (appointment with bookings[], or booking with id).
	 * @return int
	 */
	private static function extract_booking_id( $payload ) {
		if ( is_numeric( $payload ) ) {
			return (int) $payload;
		}
		$data = self::to_array( $payload );
		if ( empty( $data ) ) {
			return 0;
		}

		$candidates = array(
			$data['bookingId'] ?? null,
			$data['booking_id'] ?? null,
			$data['id'] ?? null,
			$data['booking']['id'] ?? null,
			$data['data']['booking']['id'] ?? null,
		);
		// Amelia appointment object: appointment->bookings[0]->id
		if ( ! empty( $data['bookings'] ) && is_array( $data['bookings'] ) ) {
			$first = $data['bookings'][0] ?? null;
			if ( is_array( $first ) && isset( $first['id'] ) ) {
				$candidates[] = $first['id'];
			}
		}
		foreach ( $candidates as $candidate ) {
			if ( is_numeric( $candidate ) && (int) $candidate > 0 ) {
				return (int) $candidate;
			}
		}
		return 0;
	}

	/**
	 * @param mixed $payload Hook payload (appointment with bookings[], or booking with customerId).
	 * @return int
	 */
	private static function extract_customer_id( $payload ) {
		$data = self::to_array( $payload );
		if ( empty( $data ) ) {
			return 0;
		}

		$candidates = array(
			$data['customerId'] ?? null,
			$data['customer_id'] ?? null,
			$data['customer']['id'] ?? null,
			$data['booking']['customerId'] ?? null,
			$data['booking']['customer_id'] ?? null,
			$data['data']['booking']['customerId'] ?? null,
		);
		// Amelia appointment: appointment->bookings[0]->customerId
		if ( ! empty( $data['bookings'] ) && is_array( $data['bookings'] ) ) {
			$first = $data['bookings'][0] ?? null;
			if ( is_array( $first ) ) {
				$candidates[] = $first['customerId'] ?? null;
				$candidates[] = $first['customer_id'] ?? null;
			}
		}
		foreach ( $candidates as $candidate ) {
			if ( is_numeric( $candidate ) && (int) $candidate > 0 ) {
				return (int) $candidate;
			}
		}
		return 0;
	}

	/**
	 * @param mixed $value Raw payload.
	 * @return array
	 */
	private static function to_array( $value ) {
		if ( is_array( $value ) ) {
			return $value;
		}
		if ( is_object( $value ) ) {
			return json_decode( wp_json_encode( $value ), true );
		}
		return array();
	}

	/**
	 * @param string $table Table name.
	 * @param string $column Column to check.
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
