<?php
/**
 * Registers all REST API routes for the plugin. Admin-only permission on every route.
 *
 * @package COT_Dashboard_API
 */

defined( 'ABSPATH' ) || exit;

class COT_Dashboard_Rest_Routes {

	/** @var string */
	private $namespace = COT_DASHBOARD_API_NAMESPACE;

	/** @var COT_Dashboard_Students_Repository */
	private $students_repo;

	/** @var COT_Dashboard_Professors_Repository */
	private $professors_repo;

	/** @var COT_Dashboard_Bookings_Repository */
	private $bookings_repo;

	/** @var COT_Dashboard_Packages_Repository */
	private $packages_repo;

	/** @var COT_Dashboard_Packages_Purchased_Repository */
	private $packages_purchased_repo;

	/** @var COT_Dashboard_Subscriptions_Repository */
	private $subscriptions_repo;

	/** @var COT_Dashboard_Reviews_Repository */
	private $reviews_repo;

	/** @var COT_Dashboard_Subjects_Repository */
	private $subjects_repo;

	/** @var COT_Dashboard_Subject_Courses_Repository */
	private $subject_courses_repo;

	public function __construct() {
		$this->students_repo     = new COT_Dashboard_Students_Repository();
		$this->professors_repo   = new COT_Dashboard_Professors_Repository();
		$this->bookings_repo     = new COT_Dashboard_Bookings_Repository();
		$this->packages_repo     = new COT_Dashboard_Packages_Repository();
		$this->packages_purchased_repo = new COT_Dashboard_Packages_Purchased_Repository();
		$this->subscriptions_repo = new COT_Dashboard_Subscriptions_Repository();
		$this->reviews_repo     = new COT_Dashboard_Reviews_Repository();
		$this->subjects_repo     = new COT_Dashboard_Subjects_Repository();
		$this->subject_courses_repo = new COT_Dashboard_Subject_Courses_Repository();
	}

	/**
	 * Register all routes. Called on rest_api_init.
	 */
	public function register() {
		$this->register_students();
		$this->register_professors();
		$this->register_subjects();
		$this->register_bookings();
		$this->register_packages();
		$this->register_packages_purchased();
		$this->register_subscriptions();
		$this->register_reviews();
	}

	private function register_subjects() {
		$controller = new COT_Dashboard_Subjects_Controller( $this->subjects_repo, $this->subject_courses_repo );
		$permission = array( 'COT_Dashboard_Permissions', 'require_admin' );

		register_rest_route( $this->namespace, '/subjects', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_subjects' ),
				'permission_callback' => $permission,
			),
		) );

		register_rest_route( $this->namespace, '/subjects/(?P<subject_slug>[a-z0-9_\\-]+)/courses', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_courses_by_subject' ),
				'permission_callback' => $permission,
				'args'                => array(
					'subject_slug' => array(
						'required' => true,
						'type'     => 'string',
					),
				),
			),
		) );

		register_rest_route( $this->namespace, '/subjects/(?P<subject_slug>[a-z0-9_\\-]+)/courses/(?P<course_slug>[A-Za-z0-9_\\-]+)', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_course_by_subject_and_slug' ),
				'permission_callback' => $permission,
				'args'                => array(
					'subject_slug' => array(
						'required' => true,
						'type'     => 'string',
					),
					'course_slug' => array(
						'required' => true,
						'type'     => 'string',
					),
				),
			),
		) );

		register_rest_route( $this->namespace, '/courses/by-code/(?P<course_code>[A-Za-z0-9\\-]+)', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_course_by_code' ),
				'permission_callback' => $permission,
				'args'                => array(
					'course_code' => array(
						'required' => true,
						'type'     => 'string',
					),
				),
			),
		) );
	}

	private function register_students() {
		$controller = new COT_Dashboard_Students_Controller( $this->students_repo );
		$permission = array( 'COT_Dashboard_Permissions', 'require_admin' );

		register_rest_route( $this->namespace, '/students', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_items' ),
				'permission_callback' => $permission,
			),
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $controller, 'create_item' ),
				'permission_callback' => $permission,
			),
		) );

		register_rest_route( $this->namespace, '/students/(?P<id>\d+)/sessions', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_sessions' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
					'start_date' => array(
						'required' => false,
						'type'     => 'string',
					),
					'end_date'   => array(
						'required' => false,
						'type'     => 'string',
					),
				),
			),
		) );

		register_rest_route( $this->namespace, '/students/(?P<id>\d+)/last_appointment', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_last_appointment' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );

		register_rest_route( $this->namespace, '/students/by-customer/(?P<customer_id>\d+)', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_item_by_customer' ),
				'permission_callback' => $permission,
				'args'                => array(
					'customer_id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );

		register_rest_route( $this->namespace, '/students/(?P<id>\d+)', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::EDITABLE,
				'callback'            => array( $controller, 'update_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => array( $controller, 'delete_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );
	}

	private function register_professors() {
		$controller = new COT_Dashboard_Professors_Controller( $this->professors_repo );
		$permission = array( 'COT_Dashboard_Permissions', 'require_admin' );

		register_rest_route( $this->namespace, '/professors', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_items' ),
				'permission_callback' => $permission,
			),
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $controller, 'create_item' ),
				'permission_callback' => $permission,
			),
		) );

		// Must register before /professors/(?P<id>...) so "by-provider" is not parsed as id.
		register_rest_route( $this->namespace, '/professors/by-provider/(?P<amelia_id>\d+)', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_item_by_amelia' ),
				'permission_callback' => $permission,
				'args'                => array(
					'amelia_id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );

		register_rest_route( $this->namespace, '/professors/(?P<id>\d+)', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::EDITABLE,
				'callback'            => array( $controller, 'update_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => array( $controller, 'delete_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );
	}

	private function register_bookings() {
		$controller = new COT_Dashboard_Bookings_Controller( $this->bookings_repo );
		$permission = array( 'COT_Dashboard_Permissions', 'require_admin' );

		register_rest_route( $this->namespace, '/bookings', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_items' ),
				'permission_callback' => $permission,
			),
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $controller, 'create_item' ),
				'permission_callback' => $permission,
			),
		) );

		// Must register before /bookings/(?P<id>...) so "by-appointment" isn't parsed as an id.
		register_rest_route( $this->namespace, '/bookings/by-appointment/(?P<appointment_id>\d+)', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_item_by_appointment' ),
				'permission_callback' => $permission,
				'args'                => array(
					'appointment_id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );

		register_rest_route( $this->namespace, '/bookings/(?P<id>\d+)', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::EDITABLE,
				'callback'            => array( $controller, 'update_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => array( $controller, 'delete_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );
	}

	private function register_packages() {
		$controller = new COT_Dashboard_Packages_Controller( $this->packages_repo );
		$permission = array( 'COT_Dashboard_Permissions', 'require_admin' );

		register_rest_route( $this->namespace, '/packages', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_items' ),
				'permission_callback' => $permission,
			),
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $controller, 'create_item' ),
				'permission_callback' => $permission,
			),
		) );

		register_rest_route( $this->namespace, '/packages/(?P<id>\d+)', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::EDITABLE,
				'callback'            => array( $controller, 'update_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => array( $controller, 'delete_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );
	}

	private function register_packages_purchased() {
		$controller = new COT_Dashboard_Packages_Purchased_Controller( $this->packages_purchased_repo );
		$permission = array( 'COT_Dashboard_Permissions', 'require_admin' );

		register_rest_route( $this->namespace, '/students/(?P<wp_id>\d+)/packages', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_packages' ),
				'permission_callback' => $permission,
				'args'                => array(
					'wp_id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );

		register_rest_route( $this->namespace, '/students/(?P<wp_id>\d+)/package-hours', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_package_hours' ),
				'permission_callback' => $permission,
				'args'                => array(
					'wp_id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );

		register_rest_route( $this->namespace, '/students/(?P<wp_id>\d+)/packages/purchase', array(
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $controller, 'purchase_package' ),
				'permission_callback' => $permission,
				'args'                => array(
					'wp_id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );
	}

	private function register_subscriptions() {
		$controller = new COT_Dashboard_Subscriptions_Controller( $this->subscriptions_repo );
		$permission = array( 'COT_Dashboard_Permissions', 'require_admin' );

		register_rest_route( $this->namespace, '/subscriptions', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_items' ),
				'permission_callback' => $permission,
			),
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $controller, 'create_item' ),
				'permission_callback' => $permission,
			),
		) );

		register_rest_route( $this->namespace, '/subscriptions/(?P<id>\d+)', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::EDITABLE,
				'callback'            => array( $controller, 'update_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => array( $controller, 'delete_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );
	}

	private function register_reviews() {
		$controller = new COT_Dashboard_Reviews_Controller( $this->reviews_repo );
		$permission = array( 'COT_Dashboard_Permissions', 'require_admin' );

		register_rest_route( $this->namespace, '/reviews', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_items' ),
				'permission_callback' => $permission,
				'args'                => array(
					'professor_id' => array(
						'required' => false,
						'type'     => 'integer',
					),
					'student_id'   => array(
						'required' => false,
						'type'     => 'integer',
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $controller, 'create_item' ),
				'permission_callback' => $permission,
			),
		) );

		register_rest_route( $this->namespace, '/reviews/(?P<professor_id>\d+)/(?P<student_id>\d+)', array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $controller, 'get_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'professor_id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
					'student_id'   => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::EDITABLE,
				'callback'            => array( $controller, 'update_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'professor_id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
					'student_id'   => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => array( $controller, 'delete_item' ),
				'permission_callback' => $permission,
				'args'                => array(
					'professor_id' => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
					'student_id'   => array(
						'required'          => true,
						'type'              => 'integer',
						'validate_callback' => function ( $v ) { return is_numeric( $v ) && (int) $v > 0; },
					),
				),
			),
		) );
	}
}
