<?php
/**
 * Database schema for COT Dashboard API.
 * Uses dbDelta-compatible CREATE TABLE statements. Charset/collation from $wpdb.
 * No foreign keys (application-managed referential integrity; safe for WP upgrades/multisite).
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Schema {

	/**
	 * Create all plugin tables. Idempotent; safe to run on every activation.
	 * Requires wp-admin/includes/upgrade.php for dbDelta().
	 */
	public static function create_tables() {
		global $wpdb;
		$charset_collate = $wpdb->get_charset_collate();
		$prefix          = $wpdb->prefix;
		$sql             = self::get_sql( $prefix, $charset_collate );

		foreach ( $sql as $query ) {
			dbDelta( $query );
		}
	}

	/**
	 * Return table names (with prefix) for the plugin.
	 *
	 * @return string[]
	 */
	public static function get_table_names() {
		global $wpdb;
		$p = $wpdb->prefix;
		return array(
			'students'               => $p . 'cot_students',
			'professors'             => $p . 'cot_professors',
			'bookings'               => $p . 'cot_bookings',
			'subjects'               => $p . 'cot_subjects',
			'subject_courses'        => $p . 'cot_subject_courses',
			'packages'               => $p . 'cot_packages',
			'packages_purchased'     => $p . 'cot_packages_purchased',
			'subscriptions'          => $p . 'cot_subscriptions',
			'subscriptions_purchased' => $p . 'cot_subscriptions_purchased',
			'reviews'                => $p . 'cot_reviews',
		);
	}

	/**
	 * Get CREATE TABLE statements for dbDelta. Key format and spacing must match WordPress expectations.
	 *
	 * @param string $prefix           Table prefix (e.g. wp_).
	 * @param string $charset_collate  Result of $wpdb->get_charset_collate().
	 * @return string[] Array of full CREATE TABLE strings (one per table).
	 */
	public static function get_sql( $prefix, $charset_collate ) {
		$students = "CREATE TABLE {$prefix}cot_students (
  wp_id bigint(20) unsigned NOT NULL,
  amelia_id int(10) unsigned DEFAULT NULL,
  last_appointment_id bigint(20) unsigned DEFAULT NULL,
  PRIMARY KEY  (wp_id),
  KEY amelia_id (amelia_id),
  KEY last_appointment_id (last_appointment_id)
) $charset_collate;";

		$professors = "CREATE TABLE {$prefix}cot_professors (
  wp_id bigint(20) unsigned NOT NULL,
  amelia_id int(10) unsigned DEFAULT NULL,
  about longtext,
  about_session longtext,
  price int(10) unsigned DEFAULT NULL,
  background longtext,
  PRIMARY KEY  (wp_id),
  KEY amelia_id (amelia_id)
) $charset_collate;";

		$bookings = "CREATE TABLE {$prefix}cot_bookings (
  amelia_booking bigint(20) unsigned NOT NULL,
  student_id bigint(20) unsigned DEFAULT NULL,
  student_first varchar(191) DEFAULT NULL,
  student_last varchar(191) DEFAULT NULL,
  course_code varchar(191) DEFAULT NULL,
  professor_id bigint(20) unsigned DEFAULT NULL,
  notes longtext,
  professor_notes longtext,
  is_paid_with_tokens tinyint(1) DEFAULT NULL,
  PRIMARY KEY  (amelia_booking),
  KEY student_id (student_id),
  KEY professor_id (professor_id)
) $charset_collate;";

		$subjects = "CREATE TABLE {$prefix}cot_subjects (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  slug varchar(64) NOT NULL,
  name varchar(191) NOT NULL,
  PRIMARY KEY  (id),
  UNIQUE KEY slug (slug)
) $charset_collate;";

		$subject_courses = "CREATE TABLE {$prefix}cot_subject_courses (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  subject_id bigint(20) unsigned NOT NULL,
  name varchar(191) NOT NULL,
  course_code varchar(32) NOT NULL,
  province varchar(64) DEFAULT NULL,
  level varchar(64) DEFAULT NULL,
  stream varchar(64) DEFAULT NULL,
  pre_requisites text,
  notes text,
  text longtext,
  course_slug varchar(64) NOT NULL,
  PRIMARY KEY  (id),
  UNIQUE KEY course_code (course_code),
  KEY subject_id (subject_id),
  KEY course_slug (course_slug),
  KEY subject_course (subject_id, course_slug)
) $charset_collate;";

		$packages = "CREATE TABLE {$prefix}cot_packages (
  amelia_package_id int(10) unsigned NOT NULL,
  level varchar(20) NOT NULL,
  hours int(10) unsigned NOT NULL,
  price int(10) unsigned NOT NULL,
  PRIMARY KEY  (amelia_package_id)
) $charset_collate;";

		$packages_purchased = "CREATE TABLE {$prefix}cot_packages_purchased (
  amelia_package_id int(10) unsigned NOT NULL,
  student_id bigint(20) unsigned NOT NULL,
  purchased date NOT NULL,
  remaining_hours int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (amelia_package_id, student_id),
  KEY student_id (student_id),
  KEY amelia_package_id (amelia_package_id)
) $charset_collate;";

		$subscriptions = "CREATE TABLE {$prefix}cot_subscriptions (
  amelia_subscription_id int(10) unsigned NOT NULL,
  hours int(10) unsigned NOT NULL,
  price int(10) unsigned NOT NULL,
  PRIMARY KEY  (amelia_subscription_id)
) $charset_collate;";

		$subscriptions_purchased = "CREATE TABLE {$prefix}cot_subscriptions_purchased (
  amelia_subscription_id int(10) unsigned NOT NULL,
  student_id bigint(20) unsigned NOT NULL,
  purchased date NOT NULL,
  PRIMARY KEY  (amelia_subscription_id, student_id),
  KEY student_id (student_id),
  KEY amelia_subscription_id (amelia_subscription_id)
) $charset_collate;";

		$reviews = "CREATE TABLE {$prefix}cot_reviews (
  professor_id bigint(20) unsigned NOT NULL,
  student_id bigint(20) unsigned NOT NULL,
  comment varchar(600) NOT NULL,
  PRIMARY KEY  (professor_id, student_id),
  KEY professor_id (professor_id),
  KEY student_id (student_id)
) $charset_collate;";

		return array(
			$students,
			$professors,
			$bookings,
			$subjects,
			$subject_courses,
			$packages,
			$packages_purchased,
			$subscriptions,
			$subscriptions_purchased,
			$reviews,
		);
	}
}
