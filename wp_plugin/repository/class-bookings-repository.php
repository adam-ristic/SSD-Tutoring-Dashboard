<?php
/**
 * Bookings repository: CRUD for cot_bookings table. Primary key amelia_booking.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Bookings_Repository extends COT_Dashboard_Repository_Base {

	public function __construct() {
		parent::__construct( 'cot_bookings' );
	}

	public function find_all() {
		$sql = "SELECT amelia_booking, student_id, student_first, student_last, course_code, professor_id, notes, professor_notes, is_paid_with_tokens FROM {$this->table_name} ORDER BY amelia_booking ASC";
		return $this->wpdb->get_results( $sql, ARRAY_A );
	}

	public function find_by_id( $id ) {
		$sql = $this->wpdb->prepare(
			"SELECT amelia_booking, student_id, student_first, student_last, course_code, professor_id, notes, professor_notes, is_paid_with_tokens FROM {$this->table_name} WHERE amelia_booking = %d",
			$id
		);
		$row = $this->wpdb->get_row( $sql, ARRAY_A );
		return $row ?: null;
	}

	public function insert( $data ) {
		return $this->wpdb->insert(
			$this->table_name,
			array(
				'amelia_booking'       => $data['amelia_booking'],
				'student_id'           => isset( $data['student_id'] ) ? $data['student_id'] : null,
				'student_first'        => isset( $data['student_first'] ) ? $data['student_first'] : null,
				'student_last'         => isset( $data['student_last'] ) ? $data['student_last'] : null,
				'course_code'          => isset( $data['course_code'] ) ? $data['course_code'] : null,
				'professor_id'         => isset( $data['professor_id'] ) ? $data['professor_id'] : null,
				'notes'                => isset( $data['notes'] ) ? $data['notes'] : null,
				'professor_notes'      => isset( $data['professor_notes'] ) ? $data['professor_notes'] : null,
				'is_paid_with_tokens'  => isset( $data['is_paid_with_tokens'] ) ? $data['is_paid_with_tokens'] : null,
			),
			array( '%d', '%d', '%s', '%s', '%s', '%d', '%s', '%s', '%d' )
		) !== false;
	}

	public function update( $id, $data ) {
		$update_data = array();
		$formats     = array();
		$allowed     = array(
			'student_id'          => '%d',
			'student_first'       => '%s',
			'student_last'        => '%s',
			'course_code'         => '%s',
			'professor_id'        => '%d',
			'notes'               => '%s',
			'professor_notes'     => '%s',
			'is_paid_with_tokens' => '%d',
		);
		foreach ( $allowed as $key => $format ) {
			if ( array_key_exists( $key, $data ) ) {
				$update_data[ $key ] = $data[ $key ];
				$formats[]           = $format;
			}
		}
		if ( empty( $update_data ) ) {
			return true;
		}
		return $this->wpdb->update( $this->table_name, $update_data, array( 'amelia_booking' => $id ), $formats, array( '%d' ) ) !== false;
	}

	public function delete( $id ) {
		$result = $this->wpdb->delete( $this->table_name, array( 'amelia_booking' => $id ), array( '%d' ) );
		return $result !== false && $result > 0;
	}
}
