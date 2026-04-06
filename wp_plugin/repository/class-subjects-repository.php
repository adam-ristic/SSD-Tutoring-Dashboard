<?php
/**
 * Subjects repository: CRUD for cot_subjects table.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Subjects_Repository extends COT_Dashboard_Repository_Base {

	public function __construct() {
		parent::__construct( 'cot_subjects' );
	}

	public function find_all() {
		$sql = "SELECT id, slug, name FROM {$this->table_name} ORDER BY name ASC";
		return $this->wpdb->get_results( $sql, ARRAY_A );
	}

	public function find_by_slug( $slug ) {
		$sql = $this->wpdb->prepare(
			"SELECT id, slug, name FROM {$this->table_name} WHERE slug = %s LIMIT 1",
			$slug
		);
		$row = $this->wpdb->get_row( $sql, ARRAY_A );
		return $row ?: null;
	}
}

