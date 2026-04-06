<?php
/**
 * Subject courses repository: read access for cot_subject_courses table.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Subject_Courses_Repository extends COT_Dashboard_Repository_Base {

	public function __construct() {
		parent::__construct( 'cot_subject_courses' );
	}

	public function find_by_subject_id( $subject_id ) {
		$sql = $this->wpdb->prepare(
			"SELECT id, subject_id, name, course_code, province, level, stream, pre_requisites, notes, text, course_slug
			 FROM {$this->table_name}
			 WHERE subject_id = %d
			 ORDER BY course_code ASC",
			$subject_id
		);
		return $this->wpdb->get_results( $sql, ARRAY_A );
	}

	public function find_by_subject_id_and_slug( $subject_id, $course_slug ) {
		$sql = $this->wpdb->prepare(
			"SELECT id, subject_id, name, course_code, province, level, stream, pre_requisites, notes, text, course_slug
			 FROM {$this->table_name}
			 WHERE subject_id = %d AND course_slug = %s
			 LIMIT 1",
			$subject_id,
			$course_slug
		);
		$row = $this->wpdb->get_row( $sql, ARRAY_A );
		return $row ?: null;
	}

	public function find_by_course_code( $course_code ) {
		$sql = $this->wpdb->prepare(
			"SELECT id, subject_id, name, course_code, province, level, stream, pre_requisites, notes, text, course_slug
			 FROM {$this->table_name}
			 WHERE course_code = %s
			 LIMIT 1",
			$course_code
		);
		$row = $this->wpdb->get_row( $sql, ARRAY_A );
		return $row ?: null;
	}
}

