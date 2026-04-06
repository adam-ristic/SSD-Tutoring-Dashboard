<?php
/**
 * Packages purchased repository: manages cot_packages_purchased table.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Packages_Purchased_Repository extends COT_Dashboard_Repository_Base {

	public function __construct() {
		parent::__construct( 'cot_packages_purchased' );
	}

	public function find_by_student_id( $student_id ) {
		global $wpdb;
		$packages_table = $wpdb->prefix . 'cot_packages';
		$sql             = $wpdb->prepare(
			"SELECT
				pp.amelia_package_id,
				pp.student_id,
				pp.purchased,
				pp.remaining_hours,
				p.level,
				p.hours AS package_hours,
				p.price
			FROM {$this->table_name} pp
			JOIN {$packages_table} p ON p.amelia_package_id = pp.amelia_package_id
			WHERE pp.student_id = %d
			ORDER BY pp.purchased ASC, pp.amelia_package_id ASC",
			$student_id
		);
		return $this->wpdb->get_results( $sql, ARRAY_A );
	}

	public function sum_remaining_hours( $student_id ) {
		$sql = $this->wpdb->prepare(
			"SELECT COALESCE(SUM(remaining_hours), 0) AS remaining_hours FROM {$this->table_name} WHERE student_id = %d",
			$student_id
		);
		$val = $this->wpdb->get_var( $sql );
		return ( is_numeric( $val ) ? (int) $val : 0 );
	}

	/**
	 * Create or reset a package purchase row for (student_id, amelia_package_id).
	 * Sets purchased=CURDATE() and remaining_hours = cot_packages.hours.
	 */
	public function purchase( $student_id, $amelia_package_id ) {
		$package_hours = (int) $this->wpdb->get_var(
			$this->wpdb->prepare(
				"SELECT hours FROM {$this->wpdb->prefix}cot_packages WHERE amelia_package_id = %d LIMIT 1",
				$amelia_package_id
			)
		);
		if ( $package_hours <= 0 ) {
			return false;
		}

		$ok = $this->wpdb->query(
			$this->wpdb->prepare(
				"INSERT INTO {$this->table_name} (amelia_package_id, student_id, purchased, remaining_hours)
				 VALUES (%d, %d, CURDATE(), %d)
				 ON DUPLICATE KEY UPDATE
					purchased = CURDATE(),
					remaining_hours = VALUES(remaining_hours)",
				$amelia_package_id,
				$student_id,
				$package_hours
			)
		);

		return $ok !== false;
	}

	/**
	 * Atomically decrement 1 remaining hour from the oldest purchase with remaining_hours > 0.
	 */
	public function decrement_one_hour( $student_id ) {
		$affected = $this->wpdb->query(
			$this->wpdb->prepare(
				"UPDATE {$this->table_name}
				 SET remaining_hours = remaining_hours - 1
				 WHERE student_id = %d
				 AND remaining_hours > 0
				 ORDER BY purchased ASC, amelia_package_id ASC
				 LIMIT 1",
				$student_id
			)
		);

		return $affected !== false && $affected > 0;
	}
}

