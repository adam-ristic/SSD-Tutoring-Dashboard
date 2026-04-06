<?php
/**
 * Professors repository: CRUD for cot_professors table. Primary key wp_id.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Professors_Repository extends COT_Dashboard_Repository_Base {

	public function __construct() {
		parent::__construct( 'cot_professors' );
	}

	public function find_all() {
		$sql = "SELECT * FROM {$this->table_name} ORDER BY wp_id ASC";
		return $this->wpdb->get_results( $sql, ARRAY_A );
	}

	public function find_by_id( $id ) {
		$sql = $this->wpdb->prepare(
			"SELECT * FROM {$this->table_name} WHERE wp_id = %d",
			$id
		);
		$row = $this->wpdb->get_row( $sql, ARRAY_A );
		return $row ?: null;
	}

	/**
	 * Find professor row by Amelia provider id (amelia_users.id).
	 *
	 * @param int $amelia_id Amelia provider primary key.
	 * @return array|null Row or null.
	 */
	public function find_by_amelia_id( $amelia_id ) {
		$sql = $this->wpdb->prepare(
			"SELECT * FROM {$this->table_name} WHERE amelia_id = %d LIMIT 1",
			(int) $amelia_id
		);
		$row = $this->wpdb->get_row( $sql, ARRAY_A );
		return $row ?: null;
	}

	public function insert( $data ) {
		return $this->wpdb->insert(
			$this->table_name,
			array(
				'wp_id'          => $data['wp_id'],
				'amelia_id'      => isset( $data['amelia_id'] ) ? $data['amelia_id'] : null,
				'about'          => isset( $data['about'] ) ? $data['about'] : null,
				'about_session'  => isset( $data['about_session'] ) ? $data['about_session'] : null,
				'price'          => isset( $data['price'] ) ? $data['price'] : null,
				'background'     => isset( $data['background'] ) ? $data['background'] : null,
			),
			array( '%d', '%d', '%s', '%s', '%d', '%s' )
		) !== false;
	}

	public function update( $id, $data ) {
		$update_data = array();
		$formats     = array();
		$allowed     = array( 'amelia_id' => '%d', 'about' => '%s', 'about_session' => '%s', 'price' => '%d', 'background' => '%s' );
		foreach ( $allowed as $key => $format ) {
			if ( array_key_exists( $key, $data ) ) {
				$update_data[ $key ] = $data[ $key ];
				$formats[]           = $format;
			}
		}
		if ( empty( $update_data ) ) {
			return true;
		}
		return $this->wpdb->update( $this->table_name, $update_data, array( 'wp_id' => $id ), $formats, array( '%d' ) ) !== false;
	}

	public function delete( $id ) {
		$result = $this->wpdb->delete( $this->table_name, array( 'wp_id' => $id ), array( '%d' ) );
		return $result !== false && $result > 0;
	}
}
