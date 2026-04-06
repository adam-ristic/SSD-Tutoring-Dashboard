<?php
/**
 * Request validation and sanitization for REST API entities.
 * Returns WP_Error on failure or sanitized data array on success.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Validator {

	/**
	 * Validate integer (required for create). Reject non-numeric or float.
	 *
	 * @param mixed  $value Value to validate.
	 * @param string $key   Key name for error message.
	 * @param bool   $required Whether field is required.
	 * @return int|null|WP_Error Integer value, null if optional and empty, or WP_Error.
	 */
	protected static function validate_int( $value, $key, $required = false ) {
		if ( $value === null || $value === '' ) {
			if ( $required ) {
				return new WP_Error( 'validation_error', sprintf( __( '%s is required.', 'cot-dashboard-api' ), $key ), array( 'status' => 400 ) );
			}
			return null;
		}
		if ( ! is_numeric( $value ) || ( is_float( $value ) && (float) $value !== (int) $value ) ) {
			return new WP_Error( 'validation_error', sprintf( __( '%s must be an integer.', 'cot-dashboard-api' ), $key ), array( 'status' => 400 ) );
		}
		return (int) $value;
	}

	/**
	 * Validate non-negative integer.
	 */
	protected static function validate_uint( $value, $key, $required = false ) {
		$result = self::validate_int( $value, $key, $required );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		if ( $result !== null && $result < 0 ) {
			return new WP_Error( 'validation_error', sprintf( __( '%s must be non-negative.', 'cot-dashboard-api' ), $key ), array( 'status' => 400 ) );
		}
		return $result;
	}

	/**
	 * Validate and sanitize student create/update payload.
	 *
	 * @param array $params    Request body params.
	 * @param bool  $is_update True for update (amelia_id optional).
	 * @return array|WP_Error Sanitized data or error.
	 */
	public static function student( $params, $is_update = false ) {
		$data = array();
		if ( ! $is_update ) {
			$email = isset( $params['email'] ) ? sanitize_email( (string) $params['email'] ) : '';
			if ( ! $email || ! is_email( $email ) ) {
				return new WP_Error( 'validation_error', __( 'email is required and must be valid.', 'cot-dashboard-api' ), array( 'status' => 400 ) );
			}

			$password = isset( $params['password'] ) ? (string) $params['password'] : '';
			if ( '' === trim( $password ) ) {
				return new WP_Error( 'validation_error', __( 'password is required.', 'cot-dashboard-api' ), array( 'status' => 400 ) );
			}

			$first_name = isset( $params['first_name'] ) ? sanitize_text_field( (string) $params['first_name'] ) : '';
			$last_name  = isset( $params['last_name'] ) ? sanitize_text_field( (string) $params['last_name'] ) : '';
			if ( '' === $first_name || '' === $last_name ) {
				return new WP_Error( 'validation_error', __( 'first_name and last_name are required.', 'cot-dashboard-api' ), array( 'status' => 400 ) );
			}

			$data['email']      = $email;
			$data['password']   = $password;
			$data['first_name'] = $first_name;
			$data['last_name']  = $last_name;

			// Allow override but default to amelia-customer as requested.
			$data['role'] = isset( $params['role'] ) && is_string( $params['role'] )
				? sanitize_key( $params['role'] )
				: 'amelia-customer';
		}
		if ( array_key_exists( 'amelia_id', $params ) ) {
			$amelia_id = self::validate_int( $params['amelia_id'], 'amelia_id', false );
			if ( is_wp_error( $amelia_id ) ) {
				return $amelia_id;
			}
			$data['amelia_id'] = $amelia_id;
		}
		if ( array_key_exists( 'last_appointment_id', $params ) ) {
			$last_appointment_id = self::validate_int( $params['last_appointment_id'], 'last_appointment_id', false );
			if ( is_wp_error( $last_appointment_id ) ) {
				return $last_appointment_id;
			}
			$data['last_appointment_id'] = $last_appointment_id;
		}
		return $data;
	}

	/**
	 * Validate and sanitize professor create/update payload.
	 */
	public static function professor( $params, $is_update = false ) {
		$data = array();
		if ( ! $is_update ) {
			$email = isset( $params['email'] ) ? sanitize_email( (string) $params['email'] ) : '';
			if ( ! $email || ! is_email( $email ) ) {
				return new WP_Error( 'validation_error', __( 'email is required and must be valid.', 'cot-dashboard-api' ), array( 'status' => 400 ) );
			}

			$password = isset( $params['password'] ) ? (string) $params['password'] : '';
			if ( '' === trim( $password ) ) {
				return new WP_Error( 'validation_error', __( 'password is required.', 'cot-dashboard-api' ), array( 'status' => 400 ) );
			}

			$first_name = isset( $params['first_name'] ) ? sanitize_text_field( (string) $params['first_name'] ) : '';
			$last_name  = isset( $params['last_name'] ) ? sanitize_text_field( (string) $params['last_name'] ) : '';
			if ( '' === $first_name || '' === $last_name ) {
				return new WP_Error( 'validation_error', __( 'first_name and last_name are required.', 'cot-dashboard-api' ), array( 'status' => 400 ) );
			}

			$data['email']      = $email;
			$data['password']   = $password;
			$data['first_name'] = $first_name;
			$data['last_name']  = $last_name;
			$data['role']       = isset( $params['role'] ) && is_string( $params['role'] )
				? sanitize_key( $params['role'] )
				: 'amelia-employee';
		}
		if ( array_key_exists( 'amelia_id', $params ) ) {
			$amelia_id = self::validate_int( $params['amelia_id'], 'amelia_id', false );
			if ( is_wp_error( $amelia_id ) ) {
				return $amelia_id;
			}
			$data['amelia_id'] = $amelia_id;
		}

		if ( array_key_exists( 'about', $params ) ) {
			$data['about'] = $params['about'] === null ? null : sanitize_textarea_field( (string) $params['about'] );
		}
		if ( array_key_exists( 'about_session', $params ) ) {
			$data['about_session'] = $params['about_session'] === null ? null : sanitize_textarea_field( (string) $params['about_session'] );
		}
		if ( array_key_exists( 'background', $params ) ) {
			$data['background'] = $params['background'] === null ? null : sanitize_textarea_field( (string) $params['background'] );
		}
		if ( array_key_exists( 'price', $params ) ) {
			$price = self::validate_uint( $params['price'], 'price', false );
			if ( is_wp_error( $price ) ) {
				return $price;
			}
			$data['price'] = $price;
		}

		return $data;
	}

	/**
	 * Validate JSON string and optionally professor_notes structure (summary, topics, improvements, strengths).
	 */
	protected static function validate_json_field( $value, $key, $structure = null ) {
		if ( $value === null || $value === '' ) {
			return null;
		}
		if ( is_string( $value ) ) {
			$decoded = json_decode( $value, true );
			if ( json_last_error() !== JSON_ERROR_NONE ) {
				return new WP_Error( 'validation_error', sprintf( __( '%s must be valid JSON.', 'cot-dashboard-api' ), $key ), array( 'status' => 400 ) );
			}
			$value = $decoded;
		}
		if ( $structure === 'professor_notes' ) {
			if ( ! is_array( $value ) ) {
				return new WP_Error( 'validation_error', __( 'professor_notes must be an object.', 'cot-dashboard-api' ), array( 'status' => 400 ) );
			}
			$allowed = array( 'summary' => 'string', 'topics' => 'array', 'improvements' => 'array', 'strengths' => 'array' );
			$out = array();
			foreach ( $allowed as $k => $type ) {
				if ( ! isset( $value[ $k ] ) ) {
					continue;
				}
				if ( $type === 'string' && is_string( $value[ $k ] ) ) {
					$out[ $k ] = sanitize_text_field( $value[ $k ] );
				} elseif ( $type === 'array' && is_array( $value[ $k ] ) ) {
					$out[ $k ] = array_map( 'sanitize_text_field', $value[ $k ] );
				}
			}
			return $out;
		}
		return is_array( $value ) || is_object( $value ) ? wp_json_encode( $value ) : wp_json_encode( array() );
	}

	/**
	 * Validate and sanitize booking create/update payload.
	 */
	public static function booking( $params, $is_update = false ) {
		$data = array();
		$amelia_booking = self::validate_int( isset( $params['amelia_booking'] ) ? $params['amelia_booking'] : null, 'amelia_booking', ! $is_update );
		if ( is_wp_error( $amelia_booking ) ) {
			return $amelia_booking;
		}
		if ( $amelia_booking !== null ) {
			$data['amelia_booking'] = $amelia_booking;
		}

		$student_id = self::validate_int( isset( $params['student_id'] ) ? $params['student_id'] : null, 'student_id', false );
		if ( is_wp_error( $student_id ) ) {
			return $student_id;
		}
		$data['student_id'] = $student_id;

		$professor_id = self::validate_int( isset( $params['professor_id'] ) ? $params['professor_id'] : null, 'professor_id', false );
		if ( is_wp_error( $professor_id ) ) {
			return $professor_id;
		}
		$data['professor_id'] = $professor_id;

		if ( array_key_exists( 'student_first', $params ) ) {
			$data['student_first'] = $params['student_first'] === null ? null : sanitize_text_field( (string) $params['student_first'] );
		}
		if ( array_key_exists( 'student_last', $params ) ) {
			$data['student_last'] = $params['student_last'] === null ? null : sanitize_text_field( (string) $params['student_last'] );
		}
		if ( array_key_exists( 'course_code', $params ) ) {
			$data['course_code'] = $params['course_code'] === null ? null : sanitize_text_field( (string) $params['course_code'] );
		}
		if ( array_key_exists( 'notes', $params ) ) {
			$data['notes'] = $params['notes'] === null ? null : sanitize_textarea_field( (string) $params['notes'] );
		}
		if ( array_key_exists( 'is_paid_with_tokens', $params ) ) {
			$val = $params['is_paid_with_tokens'];
			$data['is_paid_with_tokens'] = ( $val === true || $val === 1 || $val === '1' ) ? 1 : 0;
		}
		if ( array_key_exists( 'professor_notes', $params ) ) {
			$notes = self::validate_json_field( $params['professor_notes'], 'professor_notes', 'professor_notes' );
			if ( is_wp_error( $notes ) ) {
				return $notes;
			}
			$data['professor_notes'] = $notes === null ? null : wp_json_encode( $notes );
		}

		return $data;
	}

	/**
	 * Validate level enum.
	 */
	protected static function validate_level( $value ) {
		if ( $value === null || $value === '' ) {
			return new WP_Error( 'validation_error', __( 'level is required.', 'cot-dashboard-api' ), array( 'status' => 400 ) );
		}
		$v = strtoupper( sanitize_text_field( (string) $value ) );
		if ( ! in_array( $v, array( 'ELEMENTARY', 'HIGH_SCHOOL' ), true ) ) {
			return new WP_Error( 'validation_error', __( 'level must be ELEMENTARY or HIGH_SCHOOL.', 'cot-dashboard-api' ), array( 'status' => 400 ) );
		}
		return $v;
	}

	/**
	 * Validate and sanitize package create/update payload.
	 */
	public static function package( $params, $is_update = false ) {
		$data = array();
		$id = self::validate_int( isset( $params['amelia_package_id'] ) ? $params['amelia_package_id'] : null, 'amelia_package_id', ! $is_update );
		if ( is_wp_error( $id ) ) {
			return $id;
		}
		if ( $id !== null ) {
			$data['amelia_package_id'] = $id;
		}

		if ( array_key_exists( 'level', $params ) || ! $is_update ) {
			$level = self::validate_level( isset( $params['level'] ) ? $params['level'] : null );
			if ( is_wp_error( $level ) ) {
				return $level;
			}
			$data['level'] = $level;
		}
		if ( array_key_exists( 'hours', $params ) || ! $is_update ) {
			$hours = self::validate_uint( isset( $params['hours'] ) ? $params['hours'] : null, 'hours', ! $is_update );
			if ( is_wp_error( $hours ) ) {
				return $hours;
			}
			$data['hours'] = $hours;
		}
		if ( array_key_exists( 'price', $params ) || ! $is_update ) {
			$price = self::validate_uint( isset( $params['price'] ) ? $params['price'] : null, 'price', ! $is_update );
			if ( is_wp_error( $price ) ) {
				return $price;
			}
			$data['price'] = $price;
		}

		return $data;
	}

	/**
	 * Validate and sanitize subscription create/update payload.
	 */
	public static function subscription( $params, $is_update = false ) {
		$data = array();
		if ( ! $is_update ) {
			$id = self::validate_int( isset( $params['amelia_subscription_id'] ) ? $params['amelia_subscription_id'] : null, 'amelia_subscription_id', true );
			if ( is_wp_error( $id ) ) {
				return $id;
			}
			$data['amelia_subscription_id'] = $id;
		}
		if ( array_key_exists( 'hours', $params ) || ! $is_update ) {
			$hours = self::validate_uint( isset( $params['hours'] ) ? $params['hours'] : null, 'hours', ! $is_update );
			if ( is_wp_error( $hours ) ) {
				return $hours;
			}
			$data['hours'] = $hours;
		}
		if ( array_key_exists( 'price', $params ) || ! $is_update ) {
			$price = self::validate_uint( isset( $params['price'] ) ? $params['price'] : null, 'price', ! $is_update );
			if ( is_wp_error( $price ) ) {
				return $price;
			}
			$data['price'] = $price;
		}
		return $data;
	}

	/**
	 * Validate and sanitize review payload. Comment max 600 chars (multibyte-safe).
	 */
	public static function review( $params, $is_update = false ) {
		$data = array();
		if ( ! $is_update ) {
			$professor_id = self::validate_int( isset( $params['professor_id'] ) ? $params['professor_id'] : null, 'professor_id', true );
			if ( is_wp_error( $professor_id ) ) {
				return $professor_id;
			}
			$data['professor_id'] = $professor_id;
			$student_id = self::validate_int( isset( $params['student_id'] ) ? $params['student_id'] : null, 'student_id', true );
			if ( is_wp_error( $student_id ) ) {
				return $student_id;
			}
			$data['student_id'] = $student_id;
		}
		if ( array_key_exists( 'comment', $params ) || ! $is_update ) {
			$comment = isset( $params['comment'] ) ? $params['comment'] : null;
			if ( $comment === null || $comment === '' ) {
				if ( ! $is_update ) {
					return new WP_Error( 'validation_error', __( 'comment is required.', 'cot-dashboard-api' ), array( 'status' => 400 ) );
				}
			} else {
				$comment = sanitize_textarea_field( (string) $comment );
				if ( function_exists( 'mb_strlen' ) && mb_strlen( $comment ) > 600 ) {
					return new WP_Error( 'validation_error', __( 'comment must be at most 600 characters.', 'cot-dashboard-api' ), array( 'status' => 400 ) );
				}
				if ( strlen( $comment ) > 600 ) {
					return new WP_Error( 'validation_error', __( 'comment must be at most 600 characters.', 'cot-dashboard-api' ), array( 'status' => 400 ) );
				}
				$data['comment'] = $comment;
			}
		}

		return $data;
	}
}
