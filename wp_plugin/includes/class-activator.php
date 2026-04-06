<?php
/**
 * Plugin activation: creates database tables on first run.
 * Uses schema version option to avoid re-running unless version is bumped.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Activator {

	const OPTION_DB_VERSION = 'cot_dashboard_api_db_version';
	const CURRENT_VERSION   = 5;

	/**
	 * Run on plugin activation. Creates tables if schema version is absent or lower than current.
	 */
	public static function activate() {
		if ( ! get_role( 'amelia-customer' ) ) {
			add_role( 'amelia-customer', 'Amelia Customer', array( 'read' => true ) );
		}
		if ( ! get_role( 'amelia-employee' ) ) {
			add_role( 'amelia-employee', 'Amelia Employee', array( 'read' => true ) );
		}

		$installed = (int) get_option( self::OPTION_DB_VERSION, 0 );
		if ( $installed < self::CURRENT_VERSION ) {
			require_once ABSPATH . 'wp-admin/includes/upgrade.php';
			COT_Dashboard_Schema::create_tables();
		}

		// Schema upgrade to v2: rename subscriptions PK column if needed.
		if ( $installed < 2 ) {
			global $wpdb;
			$table = $wpdb->prefix . 'cot_subscriptions';

			$has_old = $wpdb->get_var( $wpdb->prepare( "SHOW COLUMNS FROM {$table} LIKE %s", 'amelia_package_id' ) );
			$has_new = $wpdb->get_var( $wpdb->prepare( "SHOW COLUMNS FROM {$table} LIKE %s", 'amelia_subscription_id' ) );

			if ( $has_old && ! $has_new ) {
				// Keep existing data, just rename the column. Primary key remains on the renamed column.
				$wpdb->query( "ALTER TABLE {$table} CHANGE amelia_package_id amelia_subscription_id int(10) unsigned NOT NULL" );
			}
		}

		// Schema upgrade to v3: add booking/student tracking columns used by Amelia hook flow.
		if ( $installed < 3 ) {
			global $wpdb;
			$students_table = $wpdb->prefix . 'cot_students';
			$bookings_table = $wpdb->prefix . 'cot_bookings';

			$has_last_appointment = $wpdb->get_var(
				$wpdb->prepare(
					"SHOW COLUMNS FROM {$students_table} LIKE %s",
					'last_appointment_id'
				)
			);
			if ( ! $has_last_appointment ) {
				$wpdb->query(
					"ALTER TABLE {$students_table} ADD COLUMN last_appointment_id bigint(20) unsigned DEFAULT NULL"
				);
				$wpdb->query(
					"ALTER TABLE {$students_table} ADD KEY last_appointment_id (last_appointment_id)"
				);
			}

			$has_student_first = $wpdb->get_var(
				$wpdb->prepare(
					"SHOW COLUMNS FROM {$bookings_table} LIKE %s",
					'student_first'
				)
			);
			if ( ! $has_student_first ) {
				$wpdb->query(
					"ALTER TABLE {$bookings_table} ADD COLUMN student_first varchar(191) DEFAULT NULL"
				);
			}

			$has_student_last = $wpdb->get_var(
				$wpdb->prepare(
					"SHOW COLUMNS FROM {$bookings_table} LIKE %s",
					'student_last'
				)
			);
			if ( ! $has_student_last ) {
				$wpdb->query(
					"ALTER TABLE {$bookings_table} ADD COLUMN student_last varchar(191) DEFAULT NULL"
				);
			}
		}

		// Schema upgrade to v4: subject mappings tables + seed from CSV if empty.
		// Always attempt seed-if-empty on activation (safe + idempotent).
		if ( $installed >= 4 || $installed < 4 ) {
			self::seed_subject_mappings_if_empty();
		}

		// Schema upgrade to v5: add remaining_hours to packages_purchased.
		if ( $installed < 5 ) {
			global $wpdb;
			$packages_purchased_table = $wpdb->prefix . 'cot_packages_purchased';
			$packages_table           = $wpdb->prefix . 'cot_packages';

			$has_remaining_hours = $wpdb->get_var(
				$wpdb->prepare(
					"SHOW COLUMNS FROM {$packages_purchased_table} LIKE %s",
					'remaining_hours'
				)
			);

			if ( ! $has_remaining_hours ) {
				$wpdb->query(
					"ALTER TABLE {$packages_purchased_table} ADD COLUMN remaining_hours int(10) unsigned NOT NULL DEFAULT 0"
				);
			}

			// Backfill: if remaining_hours is 0, set it from cot_packages.hours (v5 purchases were missing the column).
			$wpdb->query(
				"UPDATE {$packages_purchased_table} pp
				JOIN {$packages_table} p ON p.amelia_package_id = pp.amelia_package_id
				SET pp.remaining_hours = p.hours
				WHERE pp.remaining_hours = 0"
			);
		}

		if ( $installed < self::CURRENT_VERSION ) {
			update_option( self::OPTION_DB_VERSION, self::CURRENT_VERSION );
		}
	}

	/**
	 * Seed subject + course mapping tables exactly once.
	 * - Subjects are upserted by slug.
	 * - Courses are seeded only if the courses table is empty.
	 */
	private static function seed_subject_mappings_if_empty() {
		global $wpdb;
		$prefix = $wpdb->prefix;
		$subjects_table = $prefix . 'cot_subjects';
		$courses_table  = $prefix . 'cot_subject_courses';

		// Ensure tables exist before querying/seeding.
		$subjects_exists = $wpdb->get_var( $wpdb->prepare( "SHOW TABLES LIKE %s", $subjects_table ) ) === $subjects_table;
		$courses_exists  = $wpdb->get_var( $wpdb->prepare( "SHOW TABLES LIKE %s", $courses_table ) ) === $courses_table;
		if ( ! $subjects_exists || ! $courses_exists ) {
			error_log( '[cot-dashboard-api] subject mappings seed skipped: tables missing' );
			return;
		}

		$count = (int) $wpdb->get_var( "SELECT COUNT(1) FROM {$courses_table}" );
		if ( $count > 0 ) {
			error_log( '[cot-dashboard-api] subject mappings seed skipped: courses table not empty' );
			return;
		}

		$subjects = array(
			'english'         => 'English',
			'french'          => 'French',
			'math'            => 'Math',
			'science'         => 'Science',
			'social_science'  => 'Social Science',
		);

		foreach ( $subjects as $slug => $name ) {
			$wpdb->query(
				$wpdb->prepare(
					"INSERT INTO {$subjects_table} (slug, name) VALUES (%s, %s)
					ON DUPLICATE KEY UPDATE name = VALUES(name)",
					$slug,
					$name
				)
			);
		}

		// Find all CSVs under plugin/subject_mappings.
		$dir = trailingslashit( COT_DASHBOARD_API_PATH ) . 'subject_mappings';
		$files = glob( trailingslashit( $dir ) . '*.csv' );
		if ( ! is_array( $files ) || empty( $files ) ) {
			error_log( '[cot-dashboard-api] subject mappings seed found no csv files in: ' . $dir );
			return;
		}

		$total_inserted = 0;
		foreach ( $files as $path ) {
			$subject_slug = self::subject_slug_from_filename( basename( $path ) );
			if ( ! $subject_slug ) {
				continue;
			}
			$total_inserted += self::seed_one_subject_csv_path( $subjects_table, $courses_table, $subject_slug, $path );
		}
		error_log( '[cot-dashboard-api] subject mappings seed completed. inserted_or_updated=' . (int) $total_inserted );
	}

	private static function subject_slug_from_filename( $filename ) {
		$f = strtolower( (string) $filename );
		if ( strpos( $f, 'english' ) !== false ) return 'english';
		if ( strpos( $f, 'french' ) !== false ) return 'french';
		if ( strpos( $f, 'math' ) !== false ) return 'math';
		if ( strpos( $f, 'science' ) !== false ) return 'science';
		if ( strpos( $f, 'social' ) !== false ) return 'social_science';
		return null;
	}

	private static function normalize_course_code( $code ) {
		$c = strtoupper( preg_replace( '/\s+/', '', (string) $code ) );
		$c = preg_replace( '/[^A-Z0-9]/', '', $c );
		return $c;
	}

	private static function seed_one_subject_csv_path( $subjects_table, $courses_table, $subject_slug, $path ) {
		global $wpdb;
		$subject_id = (int) $wpdb->get_var(
			$wpdb->prepare( "SELECT id FROM {$subjects_table} WHERE slug = %s LIMIT 1", $subject_slug )
		);
		if ( $subject_id <= 0 ) {
			return 0;
		}

		if ( ! file_exists( $path ) ) {
			error_log( '[cot-dashboard-api] subject mappings seed missing file: ' . $path );
			return 0;
		}

		$fh = fopen( $path, 'r' );
		if ( ! $fh ) {
			error_log( '[cot-dashboard-api] subject mappings seed cannot open: ' . $path );
			return 0;
		}
		$header = fgetcsv( $fh );
		if ( ! is_array( $header ) ) {
			fclose( $fh );
			error_log( '[cot-dashboard-api] subject mappings seed invalid header: ' . $path );
			return 0;
		}

		$index = array();
		foreach ( $header as $i => $h ) {
			$k = strtolower( trim( (string) $h ) );
			$index[ $k ] = $i;
		}

		$get = function( $row, $key ) use ( $index ) {
			$k = strtolower( trim( (string) $key ) );
			if ( ! isset( $index[ $k ] ) ) {
				return '';
			}
			$i = $index[ $k ];
			return isset( $row[ $i ] ) ? (string) $row[ $i ] : '';
		};

		$inserted = 0;
		while ( ( $row = fgetcsv( $fh ) ) !== false ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			$name       = trim( $get( $row, 'name' ) ?: $get( $row, 'Name' ) );
			$course_code = self::normalize_course_code( $get( $row, 'course code' ) ?: $get( $row, 'Course Code' ) );
			if ( '' === $name || '' === $course_code ) {
				continue;
			}

			$province     = trim( $get( $row, 'province' ) ?: $get( $row, 'Province' ) );
			$level        = trim( $get( $row, 'level' ) ?: $get( $row, 'Level' ) );
			$stream       = trim( $get( $row, 'stream' ) ?: $get( $row, 'Stream' ) );
			$pre          = trim( $get( $row, 'pre-requisites' ) ?: $get( $row, 'pre_requisites' ) ?: $get( $row, 'Pre-requisites' ) );
			$notes        = trim( $get( $row, 'notes' ) ?: $get( $row, 'Notes' ) );
			$text         = trim( $get( $row, 'text' ) ?: $get( $row, 'Text' ) );

			$course_slug = strtolower( preg_replace( '/\\s+/', '-', (string) $course_code ) );

			$ok = $wpdb->query(
				$wpdb->prepare(
					"INSERT INTO {$courses_table}
					(subject_id, name, course_code, province, level, stream, pre_requisites, notes, text, course_slug)
					VALUES (%d, %s, %s, %s, %s, %s, %s, %s, %s, %s)
					ON DUPLICATE KEY UPDATE
						subject_id = VALUES(subject_id),
						name = VALUES(name),
						province = VALUES(province),
						level = VALUES(level),
						stream = VALUES(stream),
						pre_requisites = VALUES(pre_requisites),
						notes = VALUES(notes),
						text = VALUES(text),
						course_slug = VALUES(course_slug)",
					$subject_id,
					$name,
					$course_code,
					$province ?: null,
					$level ?: null,
					$stream ?: null,
					$pre ?: null,
					$notes ?: null,
					$text ?: null,
					$course_slug
				)
			);
			if ( $ok !== false ) {
				$inserted += 1;
			} else {
				error_log( '[cot-dashboard-api] subject mappings seed insert failed: ' . $wpdb->last_error );
			}
		}
		fclose( $fh );
		error_log( '[cot-dashboard-api] subject mappings seeded file=' . basename( $path ) . ' rows=' . (int) $inserted );
		return $inserted;
	}

	/**
	 * Flush rewrite rules so REST API routes are recognized (avoids 404 on custom namespaces).
	 */
	public static function flush_rewrite_rules() {
		flush_rewrite_rules();
	}
}
