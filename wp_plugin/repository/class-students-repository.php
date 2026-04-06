<?php
/**
 * Students repository: CRUD for cot_students table. Primary key wp_id.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Students_Repository extends COT_Dashboard_Repository_Base {

	public function __construct() {
		parent::__construct( 'cot_students' );
	}

	/**
	 * @return array[] List of all students.
	 */
	public function find_all() {
		$sql = "SELECT wp_id, amelia_id, last_appointment_id FROM {$this->table_name} ORDER BY wp_id ASC";
		return $this->wpdb->get_results( $sql, ARRAY_A );
	}

	/**
	 * @param int $id wp_id.
	 * @return array|null Single row or null.
	 */
	public function find_by_id( $id ) {
		$sql = $this->wpdb->prepare(
			"SELECT wp_id, amelia_id, last_appointment_id FROM {$this->table_name} WHERE wp_id = %d",
			$id
		);
		$row = $this->wpdb->get_row( $sql, ARRAY_A );
		return $row ?: null;
	}

	/**
	 * @param int $amelia_id Amelia customer id.
	 * @return array|null Single row (wp_id, amelia_id) or null.
	 */
	public function find_by_amelia_id( $amelia_id ) {
		$sql = $this->wpdb->prepare(
			"SELECT wp_id, amelia_id, last_appointment_id FROM {$this->table_name} WHERE amelia_id = %d",
			$amelia_id
		);
		$row = $this->wpdb->get_row( $sql, ARRAY_A );
		return $row ?: null;
	}

	/**
	 * @param array $data wp_id, amelia_id (optional).
	 * @return bool True on success.
	 */
	public function insert( $data ) {
		$result = $this->wpdb->insert(
			$this->table_name,
			array(
				'wp_id'     => $data['wp_id'],
				'amelia_id' => isset( $data['amelia_id'] ) ? $data['amelia_id'] : null,
				'last_appointment_id' => isset( $data['last_appointment_id'] ) ? $data['last_appointment_id'] : null,
			),
			array( '%d', '%d', '%d' )
		);
		return $result !== false;
	}

	/**
	 * @param int   $id   wp_id.
	 * @param array $data amelia_id (optional).
	 * @return bool True if a row was updated.
	 */
	public function update( $id, $data ) {
		$update_data = array();
		$formats     = array();
		if ( array_key_exists( 'amelia_id', $data ) ) {
			$update_data['amelia_id'] = $data['amelia_id'];
			$formats[]                = '%d';
		}
		if ( array_key_exists( 'last_appointment_id', $data ) ) {
			$update_data['last_appointment_id'] = $data['last_appointment_id'];
			$formats[]                          = '%d';
		}
		if ( empty( $update_data ) ) {
			return true;
		}
		$result = $this->wpdb->update(
			$this->table_name,
			$update_data,
			array( 'wp_id' => $id ),
			$formats,
			array( '%d' )
		);
		return $result !== false;
	}

	/**
	 * @param int $id wp_id.
	 * @return bool True if a row was deleted.
	 */
	public function delete( $id ) {
		$result = $this->wpdb->delete( $this->table_name, array( 'wp_id' => $id ), array( '%d' ) );
		return $result !== false && $result > 0;
	}
}
