<?php
/**
 * Packages repository: CRUD for cot_packages table. Primary key amelia_package_id.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Packages_Repository extends COT_Dashboard_Repository_Base {

	public function __construct() {
		parent::__construct( 'cot_packages' );
	}

	public function find_all() {
		$sql = "SELECT amelia_package_id, level, hours, price FROM {$this->table_name} ORDER BY amelia_package_id ASC";
		return $this->wpdb->get_results( $sql, ARRAY_A );
	}

	public function find_by_id( $id ) {
		$sql = $this->wpdb->prepare(
			"SELECT amelia_package_id, level, hours, price FROM {$this->table_name} WHERE amelia_package_id = %d",
			$id
		);
		$row = $this->wpdb->get_row( $sql, ARRAY_A );
		return $row ?: null;
	}

	public function insert( $data ) {
		return $this->wpdb->insert(
			$this->table_name,
			array(
				'amelia_package_id' => $data['amelia_package_id'],
				'level'             => $data['level'],
				'hours'             => $data['hours'],
				'price'             => $data['price'],
			),
			array( '%d', '%s', '%d', '%d' )
		) !== false;
	}

	public function update( $id, $data ) {
		$update_data = array();
		$formats     = array();
		$allowed     = array( 'level' => '%s', 'hours' => '%d', 'price' => '%d' );
		foreach ( $allowed as $key => $format ) {
			if ( array_key_exists( $key, $data ) ) {
				$update_data[ $key ] = $data[ $key ];
				$formats[]           = $format;
			}
		}
		if ( empty( $update_data ) ) {
			return true;
		}
		return $this->wpdb->update( $this->table_name, $update_data, array( 'amelia_package_id' => $id ), $formats, array( '%d' ) ) !== false;
	}

	public function delete( $id ) {
		$result = $this->wpdb->delete( $this->table_name, array( 'amelia_package_id' => $id ), array( '%d' ) );
		return $result !== false && $result > 0;
	}
}
