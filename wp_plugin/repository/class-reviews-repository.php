<?php
/**
 * Reviews repository: CRUD for cot_reviews table. Composite primary key (professor_id, student_id).
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Reviews_Repository extends COT_Dashboard_Repository_Base {

	public function __construct() {
		parent::__construct( 'cot_reviews' );
	}

	/**
	 * @param array $filters Optional professor_id, student_id (both int) for filtering.
	 * @return array[]
	 */
	public function find_all( $filters = array() ) {
		$where = array( '1=1' );
		$values = array();
		if ( ! empty( $filters['professor_id'] ) && is_numeric( $filters['professor_id'] ) ) {
			$where[] = 'professor_id = %d';
			$values[] = (int) $filters['professor_id'];
		}
		if ( ! empty( $filters['student_id'] ) && is_numeric( $filters['student_id'] ) ) {
			$where[] = 'student_id = %d';
			$values[] = (int) $filters['student_id'];
		}
		$sql = "SELECT professor_id, student_id, comment FROM {$this->table_name} WHERE " . implode( ' AND ', $where ) . " ORDER BY professor_id, student_id ASC";
		if ( ! empty( $values ) ) {
			$sql = $this->wpdb->prepare( $sql, $values );
		}
		return $this->wpdb->get_results( $sql, ARRAY_A );
	}

	/**
	 * Find single review by composite key.
	 *
	 * @param int $professor_id
	 * @param int $student_id
	 * @return array|null
	 */
	public function find_by_composite( $professor_id, $student_id ) {
		$sql = $this->wpdb->prepare(
			"SELECT professor_id, student_id, comment FROM {$this->table_name} WHERE professor_id = %d AND student_id = %d",
			$professor_id,
			$student_id
		);
		$row = $this->wpdb->get_row( $sql, ARRAY_A );
		return $row ?: null;
	}

	public function insert( $data ) {
		return $this->wpdb->insert(
			$this->table_name,
			array(
				'professor_id' => $data['professor_id'],
				'student_id'   => $data['student_id'],
				'comment'      => $data['comment'],
			),
			array( '%d', '%d', '%s' )
		) !== false;
	}

	/**
	 * Update only comment (composite key identifies the row).
	 *
	 * @param int   $professor_id
	 * @param int   $student_id
	 * @param array $data Must contain comment.
	 * @return bool
	 */
	public function update_by_composite( $professor_id, $student_id, $data ) {
		if ( ! array_key_exists( 'comment', $data ) ) {
			return true;
		}
		return $this->wpdb->update(
			$this->table_name,
			array( 'comment' => $data['comment'] ),
			array( 'professor_id' => $professor_id, 'student_id' => $student_id ),
			array( '%s' ),
			array( '%d', '%d' )
		) !== false;
	}

	/**
	 * @param int $professor_id
	 * @param int $student_id
	 * @return bool
	 */
	public function delete_by_composite( $professor_id, $student_id ) {
		$result = $this->wpdb->delete(
			$this->table_name,
			array( 'professor_id' => $professor_id, 'student_id' => $student_id ),
			array( '%d', '%d' )
		);
		return $result !== false && $result > 0;
	}
}
