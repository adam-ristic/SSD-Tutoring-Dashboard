<?php
/**
 * Aggregates cot + wp_users + amelia_users into a single payload for student/professor getters.
 * Used so the Next.js app can do one GET instead of 2–3 separate API calls.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Enriched_Profile {

	/**
	 * Turn Amelia picture path(s) into a single full URL (prefer full size, then thumb).
	 * Paths are typically relative to wp-content/uploads (e.g. amelia/files/...).
	 *
	 * @param string|null $picture_full  pictureFullPath from amelia_users.
	 * @param string|null $picture_thumb pictureThumbPath from amelia_users.
	 * @return string|null Full URL or null.
	 */
	public static function amelia_picture_url( $picture_full, $picture_thumb ) {
		$path = null;
		if ( ! empty( $picture_full ) && is_string( $picture_full ) ) {
			$path = trim( $picture_full );
		}
		if ( ( empty( $path ) || $path === '' ) && ! empty( $picture_thumb ) && is_string( $picture_thumb ) ) {
			$path = trim( $picture_thumb );
		}
		if ( empty( $path ) || $path === '' ) {
			return null;
		}
		if ( preg_match( '#^https?://#i', $path ) ) {
			return $path;
		}
		$path = ltrim( $path, '/' );
		$base = content_url( 'uploads' );
		return rtrim( $base, '/' ) . '/' . $path;
	}

	/**
	 * Build enriched professor payload: cot_professors + wp user + amelia_users (provider).
	 *
	 * @param array|null $cot_row Row from cot_professors (wp_id, amelia_id, about, about_session, price, background).
	 * @param int        $wp_id   WordPress user ID.
	 * @return array Merged payload for GET /professors/{id}.
	 */
	public static function build_professor( $cot_row, $wp_id ) {
		global $wpdb;
		$wp_user = get_userdata( $wp_id );
		$amelia  = null;
		if ( $wp_id > 0 ) {
			$amelia_table = $wpdb->prefix . 'amelia_users';
			$amelia      = $wpdb->get_row(
				$wpdb->prepare(
					"SELECT id, firstName, lastName, email, type, externalId, status, pictureFullPath, pictureThumbPath FROM {$amelia_table} WHERE externalId = %d AND type = 'provider' LIMIT 1",
					$wp_id
				),
				ARRAY_A
			);
		}

		$payload = array(
			'wp_id'          => (int) $wp_id,
			'amelia_id'      => null,
			'about'          => null,
			'about_session'  => null,
			'price'          => null,
			'background'     => null,
			'first_name'     => null,
			'last_name'      => null,
			'email'          => null,
			'profile_photo'  => null,
		);

		if ( $cot_row ) {
			$payload['wp_id']         = isset( $cot_row['wp_id'] ) ? (int) $cot_row['wp_id'] : $wp_id;
			$payload['amelia_id']     = isset( $cot_row['amelia_id'] ) && $cot_row['amelia_id'] !== null ? (int) $cot_row['amelia_id'] : null;
			$payload['about']         = isset( $cot_row['about'] ) ? $cot_row['about'] : null;
			$payload['about_session'] = isset( $cot_row['about_session'] ) ? $cot_row['about_session'] : null;
			$payload['background']   = isset( $cot_row['background'] ) ? $cot_row['background'] : null;
			$payload['price']         = isset( $cot_row['price'] ) && is_numeric( $cot_row['price'] ) ? (int) $cot_row['price'] : null;
		}

		if ( $wp_user ) {
			$payload['first_name'] = $wp_user->get( 'first_name' ) ?: null;
			$payload['last_name']  = $wp_user->get( 'last_name' ) ?: null;
			$payload['email']      = $wp_user->get( 'user_email' ) ?: null;
		}

		if ( $amelia ) {
			$payload['amelia_id'] = isset( $amelia['id'] ) ? (int) $amelia['id'] : $payload['amelia_id'];
			if ( empty( $payload['first_name'] ) && ! empty( $amelia['firstName'] ) ) {
				$payload['first_name'] = $amelia['firstName'];
			}
			if ( empty( $payload['last_name'] ) && ! empty( $amelia['lastName'] ) ) {
				$payload['last_name'] = $amelia['lastName'];
			}
			if ( empty( $payload['email'] ) && ! empty( $amelia['email'] ) ) {
				$payload['email'] = $amelia['email'];
			}
			// Prefer Amelia profile picture over WordPress avatar.
			$payload['profile_photo'] = self::amelia_picture_url( $amelia['pictureFullPath'] ?? null, $amelia['pictureThumbPath'] ?? null );
		}

		// Fallback to WordPress avatar only if Amelia did not provide a picture.
		if ( empty( $payload['profile_photo'] ) && $wp_user ) {
			$payload['profile_photo'] = get_avatar_url( $wp_id, array( 'size' => 96 ) ) ?: null;
		}

		return $payload;
	}

	/**
	 * Build enriched student payload: cot_students + wp user + amelia_users (customer).
	 *
	 * @param array|null $cot_row Row from cot_students (wp_id, amelia_id).
	 * @param int        $wp_id   WordPress user ID.
	 * @param array|null $amelia_row Row from amelia_users (customer). Optional; if null we look up by amelia_id from cot_row or by externalId.
	 * @return array Merged payload for GET /students/{id} or by-customer.
	 */
	public static function build_student( $cot_row, $wp_id, $amelia_row = null ) {
		global $wpdb;
		$wp_user = get_userdata( $wp_id );
		if ( $amelia_row === null && $wp_id > 0 ) {
			$amelia_table = $wpdb->prefix . 'amelia_users';
			$amelia_row   = $wpdb->get_row(
				$wpdb->prepare(
					"SELECT id, firstName, lastName, email, type, externalId, status FROM {$amelia_table} WHERE externalId = %d AND type = 'customer' LIMIT 1",
					$wp_id
				),
				ARRAY_A
			);
		}
		if ( $amelia_row === null && $cot_row && ! empty( $cot_row['amelia_id'] ) ) {
			$amelia_table = $wpdb->prefix . 'amelia_users';
			$amelia_row   = $wpdb->get_row(
				$wpdb->prepare(
					"SELECT id, firstName, lastName, email, type, externalId, status FROM {$amelia_table} WHERE id = %d AND type = 'customer' LIMIT 1",
					(int) $cot_row['amelia_id']
				),
				ARRAY_A
			);
		}

		$payload = array(
			'wp_id'         => (int) $wp_id,
			'amelia_id'     => null,
			'first_name'    => null,
			'last_name'     => null,
			'email'         => null,
			'phone_num'     => null,
			'DOB'           => null,
			'profile_photo' => null,
		);

		if ( $cot_row ) {
			$payload['wp_id']     = isset( $cot_row['wp_id'] ) ? (int) $cot_row['wp_id'] : $wp_id;
			$payload['amelia_id'] = isset( $cot_row['amelia_id'] ) && $cot_row['amelia_id'] !== null ? (int) $cot_row['amelia_id'] : null;
		}

		if ( $wp_user ) {
			$payload['first_name'] = $wp_user->get( 'first_name' ) ?: null;
			$payload['last_name']  = $wp_user->get( 'last_name' ) ?: null;
			$payload['email']     = $wp_user->get( 'user_email' ) ?: null;
			$payload['profile_photo'] = get_avatar_url( $wp_id, array( 'size' => 96 ) ) ?: null;
		}

		if ( $amelia_row && is_array( $amelia_row ) ) {
			$payload['amelia_id'] = isset( $amelia_row['id'] ) ? (int) $amelia_row['id'] : $payload['amelia_id'];
			if ( empty( $payload['first_name'] ) && ! empty( $amelia_row['firstName'] ) ) {
				$payload['first_name'] = $amelia_row['firstName'];
			}
			if ( empty( $payload['last_name'] ) && ! empty( $amelia_row['lastName'] ) ) {
				$payload['last_name'] = $amelia_row['lastName'];
			}
			if ( empty( $payload['email'] ) && ! empty( $amelia_row['email'] ) ) {
				$payload['email'] = $amelia_row['email'];
			}
			if ( ! empty( $amelia_row['phone'] ) ) {
				$payload['phone_num'] = $amelia_row['phone'];
			}
			if ( ! empty( $amelia_row['birthday'] ) ) {
				$payload['DOB'] = $amelia_row['birthday'];
			}
		}

		return $payload;
	}
}
