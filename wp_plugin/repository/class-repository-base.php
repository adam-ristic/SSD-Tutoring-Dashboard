<?php
/**
 * Base repository: $wpdb and table name. All dynamic values must go through $wpdb->prepare().
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

abstract class COT_Dashboard_Repository_Base {

	/**
	 * @var wpdb
	 */
	protected $wpdb;

	/**
	 * @var string Full table name with prefix.
	 */
	protected $table_name;

	/**
	 * @param string $table_suffix Suffix after prefix, e.g. 'cot_students'.
	 */
	public function __construct( $table_suffix ) {
		global $wpdb;
		$this->wpdb       = $wpdb;
		$this->table_name = $wpdb->prefix . $table_suffix;
	}
}
