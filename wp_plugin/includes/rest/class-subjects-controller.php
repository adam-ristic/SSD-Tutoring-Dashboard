<?php
/**
 * REST controller for subjects and subject courses.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Subjects_Controller extends COT_Dashboard_Rest_Controller_Base {

	/** @var COT_Dashboard_Subjects_Repository */
	private $subjects_repo;

	/** @var COT_Dashboard_Subject_Courses_Repository */
	private $courses_repo;

	public function __construct(
		COT_Dashboard_Subjects_Repository $subjects_repo,
		COT_Dashboard_Subject_Courses_Repository $courses_repo
	) {
		$this->subjects_repo = $subjects_repo;
		$this->courses_repo  = $courses_repo;
	}

	public function get_subjects( $request ) {
		$rows = $this->subjects_repo->find_all();
		return $this->success_response( $request, $rows, 200 );
	}

	public function get_courses_by_subject( $request ) {
		$slug = isset( $request['subject_slug'] ) ? (string) $request['subject_slug'] : '';
		$slug = sanitize_key( $slug );
		if ( '' === $slug ) {
			return $this->error_bad_request( __( 'subject_slug is required.', 'cot-dashboard-api' ), 400 );
		}
		$subject = $this->subjects_repo->find_by_slug( $slug );
		if ( ! $subject ) {
			return $this->error_not_found();
		}
		$rows = $this->courses_repo->find_by_subject_id( (int) $subject['id'] );
		return $this->success_response( $request, $rows, 200 );
	}

	public function get_course_by_subject_and_slug( $request ) {
		$subject_slug = isset( $request['subject_slug'] ) ? (string) $request['subject_slug'] : '';
		$course_slug  = isset( $request['course_slug'] ) ? (string) $request['course_slug'] : '';
		$subject_slug = sanitize_key( $subject_slug );
		$course_slug  = sanitize_key( $course_slug );
		if ( '' === $subject_slug || '' === $course_slug ) {
			return $this->error_bad_request( __( 'subject_slug and course_slug are required.', 'cot-dashboard-api' ), 400 );
		}
		$subject = $this->subjects_repo->find_by_slug( $subject_slug );
		if ( ! $subject ) {
			return $this->error_not_found();
		}
		$row = $this->courses_repo->find_by_subject_id_and_slug( (int) $subject['id'], $course_slug );
		if ( ! $row ) {
			return $this->error_not_found();
		}
		return $this->success_response( $request, $row, 200 );
	}

	public function get_course_by_code( $request ) {
		$code = isset( $request['course_code'] ) ? (string) $request['course_code'] : '';
		$code = strtoupper( preg_replace( '/\\s+/', '', $code ) );
		if ( '' === $code ) {
			return $this->error_bad_request( __( 'course_code is required.', 'cot-dashboard-api' ), 400 );
		}
		$row = $this->courses_repo->find_by_course_code( $code );
		if ( ! $row ) {
			return $this->error_not_found();
		}
		return $this->success_response( $request, $row, 200 );
	}
}

