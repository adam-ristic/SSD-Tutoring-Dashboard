<?php
/**
 * Fetches student sessions (appointments/bookings) from Amelia MySQL tables.
 * Used by GET /students/{wp_id}/sessions so Next.js can use wp_id without resolving amelia_id first.
 *
 * Amelia table names use $wpdb->prefix (e.g. wp_amelia_appointments).
 * Column names may be camelCase (bookingStart, customerId, etc.) depending on Amelia version.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Amelia_Sessions {

	/**
	 * Get session rows for a student by WordPress user id.
	 * Resolves amelia_id from cot_students, then queries Amelia appointments + customer_bookings.
	 *
	 * @param int    $wp_id     WordPress user id (student).
	 * @param string $start_date YYYY-MM-DD.
	 * @param string $end_date   YYYY-MM-DD.
	 * @return array List of session rows (bookingId, appointmentId, date, timeMinutesFromMidnight, serviceName, providerName, status, price, durationMinutes, lessonSpaceLink, location, extrasCount, paylink).
	 */
	public static function get_sessions_for_student( $wp_id, $start_date, $end_date ) {
		global $wpdb;
		$prefix = $wpdb->prefix;

		// 1. Get amelia_id from cot_students.
		$cot_table = $prefix . 'cot_students';
		$student   = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT wp_id, amelia_id FROM {$cot_table} WHERE wp_id = %d LIMIT 1",
				$wp_id
			),
			ARRAY_A
		);
		if ( ! $student || empty( $student['amelia_id'] ) ) {
			return array();
		}
		$amelia_customer_id = (int) $student['amelia_id'];

		// 2. Amelia table names (Amelia plugin uses prefix + amelia_*).
		$t_appointments = $prefix . 'amelia_appointments';
		$t_bookings     = $prefix . 'amelia_customer_bookings';
		$t_services     = $prefix . 'amelia_services';
		$t_users        = $prefix . 'amelia_users';
		$t_locations    = $prefix . 'amelia_locations';

		// Check that Amelia tables exist (avoid fatal SQL errors).
		$appointments_exists = $wpdb->get_var( $wpdb->prepare( "SHOW TABLES LIKE %s", $t_appointments ) ) === $t_appointments;
		$bookings_exists     = $wpdb->get_var( $wpdb->prepare( "SHOW TABLES LIKE %s", $t_bookings ) ) === $t_bookings;
		if ( ! $appointments_exists || ! $bookings_exists ) {
			return array();
		}

		// 3. Query bookings for this customer in date range. Amelia columns are often camelCase.
		$booking_start_col = self::column_exists( $t_appointments, 'bookingStart' ) ? 'bookingStart' : 'booking_start';
		$service_id_col    = self::column_exists( $t_appointments, 'serviceId' ) ? 'serviceId' : 'service_id';
		$provider_id_col   = self::column_exists( $t_appointments, 'providerId' ) ? 'providerId' : 'provider_id';
		$location_id_col   = self::column_exists( $t_appointments, 'locationId' ) ? 'locationId' : 'location_id';

		$cb_customer_col = self::column_exists( $t_bookings, 'customerId' ) ? 'customerId' : 'customer_id';
		$cb_appointment_col = self::column_exists( $t_bookings, 'appointmentId' ) ? 'appointmentId' : 'appointment_id';

		$sql = $wpdb->prepare(
			"SELECT cb.id AS booking_id, cb.{$cb_appointment_col} AS appointment_id, cb.status AS booking_status, cb.price AS booking_price, cb.duration AS booking_duration, cb.extras AS booking_extras,
				a.{$booking_start_col} AS booking_start, a.{$service_id_col} AS service_id, a.{$provider_id_col} AS provider_id, a.{$location_id_col} AS location_id,
				a.lessonSpace AS lesson_space
			FROM {$t_bookings} cb
			INNER JOIN {$t_appointments} a ON a.id = cb.{$cb_appointment_col}
			WHERE cb.{$cb_customer_col} = %d
			AND a.{$booking_start_col} >= %s
			AND a.{$booking_start_col} < DATE_ADD(%s, INTERVAL 1 DAY)
			ORDER BY a.{$booking_start_col} ASC",
			$amelia_customer_id,
			$start_date . ' 00:00:00',
			$end_date
		);

		$rows = $wpdb->get_results( $sql, ARRAY_A );
		if ( ! is_array( $rows ) ) {
			return array();
		}

		// 4. Resolve service names and provider names (optional; if tables missing return basic data).
		$services_by_id = array();
		$users_by_id    = array();
		$locations_by_id = array();

		if ( $wpdb->get_var( $wpdb->prepare( "SHOW TABLES LIKE %s", $t_services ) ) === $t_services ) {
			$name_col = self::column_exists( $t_services, 'name' ) ? 'name' : 'name';
			$id_col   = self::column_exists( $t_services, 'id' ) ? 'id' : 'id';
			$svc      = $wpdb->get_results( "SELECT {$id_col} AS id, {$name_col} AS name FROM {$t_services}", ARRAY_A );
			if ( is_array( $svc ) ) {
				foreach ( $svc as $s ) {
					$services_by_id[ (int) $s['id'] ] = isset( $s['name'] ) ? $s['name'] : 'Session';
				}
			}
		}
		if ( $wpdb->get_var( $wpdb->prepare( "SHOW TABLES LIKE %s", $t_users ) ) === $t_users ) {
			$fn = self::column_exists( $t_users, 'firstName' ) ? 'firstName' : 'first_name';
			$ln = self::column_exists( $t_users, 'lastName' ) ? 'lastName' : 'last_name';
			$usr = $wpdb->get_results( "SELECT id, {$fn} AS first_name, {$ln} AS last_name FROM {$t_users} WHERE type = 'provider'", ARRAY_A );
			if ( is_array( $usr ) ) {
				foreach ( $usr as $u ) {
					$users_by_id[ (int) $u['id'] ] = trim( ( $u['first_name'] ?? '' ) . ' ' . ( $u['last_name'] ?? '' ) ) ?: 'Tutor';
				}
			}
		}
		if ( $wpdb->get_var( $wpdb->prepare( "SHOW TABLES LIKE %s", $t_locations ) ) === $t_locations ) {
			$loc = $wpdb->get_results( "SELECT id, name FROM {$t_locations}", ARRAY_A );
			if ( is_array( $loc ) ) {
				foreach ( $loc as $l ) {
					$locations_by_id[ (int) $l['id'] ] = $l['name'] ?? '';
				}
			}
		}

		// 5. Map to the shape expected by Next.js (CustomerAppointmentRow).
		$out = array();
		foreach ( $rows as $r ) {
			$booking_start = isset( $r['booking_start'] ) ? $r['booking_start'] : '';
			$date_part    = substr( $booking_start, 0, 10 );
			$time_minutes = self::booking_start_to_minutes( $booking_start );
			$service_id   = isset( $r['service_id'] ) ? (int) $r['service_id'] : 0;
			$provider_id  = isset( $r['provider_id'] ) ? (int) $r['provider_id'] : 0;
			$location_id  = isset( $r['location_id'] ) ? (int) $r['location_id'] : 0;

			$extras_json = isset( $r['booking_extras'] ) ? $r['booking_extras'] : '';
			$extras_arr  = is_string( $extras_json ) ? json_decode( $extras_json, true ) : array();
			$extras_count = is_array( $extras_arr ) ? count( $extras_arr ) : 0;

			$out[] = array(
				'bookingId'               => (int) $r['booking_id'],
				'appointmentId'           => (int) $r['appointment_id'],
				'date'                    => $date_part,
				'timeMinutesFromMidnight' => $time_minutes,
				'serviceName'             => $services_by_id[ $service_id ] ?? 'Session',
				'providerName'            => $users_by_id[ $provider_id ] ?? 'Tutor',
				'status'                  => self::map_booking_status( $r['booking_status'] ?? '' ),
				'price'                   => isset( $r['booking_price'] ) && is_numeric( $r['booking_price'] ) ? (float) $r['booking_price'] : 0,
				'durationMinutes'         => isset( $r['booking_duration'] ) && is_numeric( $r['booking_duration'] ) ? (int) round( (int) $r['booking_duration'] / 60 ) : 60,
				'lessonSpaceLink'         => isset( $r['lesson_space'] ) ? (string) $r['lesson_space'] : '',
				'location'                => $locations_by_id[ $location_id ] ?? '',
				'extrasCount'             => $extras_count,
				'paylink'                 => '',
			);
		}
		return $out;
	}

	private static function column_exists( $table, $column ) {
		global $wpdb;
		$col = $wpdb->get_var( $wpdb->prepare( "SHOW COLUMNS FROM {$table} LIKE %s", $column ) );
		return $col === $column;
	}

	private static function booking_start_to_minutes( $booking_start ) {
		if ( ! is_string( $booking_start ) || strlen( $booking_start ) < 16 ) {
			return 0;
		}
		$time = substr( $booking_start, 11, 5 );
		$parts = explode( ':', $time );
		$h = isset( $parts[0] ) ? (int) $parts[0] : 0;
		$m = isset( $parts[1] ) ? (int) $parts[1] : 0;
		return ( ( $h % 24 ) * 60 + $m ) % 1440;
	}

	private static function map_booking_status( $status ) {
		$s = strtolower( (string) $status );
		if ( $s === 'approved' ) {
			return 'approved';
		}
		if ( $s === 'pending' ) {
			return 'pending';
		}
		return 'canceled';
	}
}
