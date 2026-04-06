=== COT Dashboard API ===

Contributors: COT
Plugin Name: COT Dashboard API
Description: Custom REST API for students, professors, bookings, packages, subscriptions, and reviews. Admin-only. Creates MySQL tables on activation.
Version: 1.0.0
License: GPL v2 or later

== Installation ==

1. Upload the plugin folder (e.g. wp_plugin or cot-dashboard-api) to wp-content/plugins.
2. Activate the plugin in the WordPress admin (Plugins screen).

On first activation, the plugin creates six database tables (with your WordPress table prefix) via dbDelta. No manual SQL is required. Schema version is stored in the option `cot_dashboard_api_db_version` (current value 3) for future upgrades.

== Tables ==

The plugin creates these tables (prefix applied automatically):

* {prefix}cot_students
* {prefix}cot_professors
* {prefix}cot_bookings
* {prefix}cot_packages
* {prefix}cot_subscriptions
* {prefix}cot_reviews

Referential integrity between tables is application-managed (no foreign key constraints), which is recommended for WordPress and multisite environments.

== REST API Endpoints ==

Base URL: yoursite.com/wp-json/wp-cot/v1

All endpoints require administrator capability (manage_options). Use WordPress login (cookie) or Application Passwords for programmatic access. Requests without valid authentication will receive 401 or 403.

| Resource      | List (GET)           | Single (GET) / Extra GETs                                     | Create (POST) | Update (PATCH/PUT)            | Delete (DELETE)                  |
|---------------|----------------------|---------------------------------------------------------------|---------------|--------------------------------|----------------------------------|
| /students     | GET /students        | GET /students/{id} (enriched profile)                        | POST /students| PATCH /students/{id}          | DELETE /students/{id}           |
|               |                      | GET /students/by-customer/{customer_id} (enriched by Amelia customer id) |               |                                |                                  |
|               |                      | GET /students/{id}/sessions?start_date=&end_date= (student sessions by wp_id) |               |                                |                                  |
|               |                      | GET /students/{id}/last_appointment (latest Amelia booking id saved by hook) |               |                                |                                  |
| /professors   | GET /professors      | GET /professors/{id} (enriched by wp_id); GET /professors/by-provider/{amelia_id} (same payload by Amelia provider id) | POST /professors | PATCH /professors/{id}      | DELETE /professors/{id}         |
| /bookings     | GET /bookings        | GET /bookings/{id}                                           | POST /bookings| PATCH /bookings/{id}         | DELETE /bookings/{id}           |
| /packages     | GET /packages        | GET /packages/{id}                                           | POST /packages| PATCH /packages/{id}         | DELETE /packages/{id}           |
| (custom)      | GET /students/{id}/packages | GET /students/{id}/packages; GET /students/{id}/package-hours | POST /students/{id}/packages/purchase | - | - |
| /subscriptions| GET /subscriptions   | GET /subscriptions/{id}                                      | POST /subscriptions | PATCH /subscriptions/{id} | DELETE /subscriptions/{id}      |
| /reviews      | GET /reviews         | GET /reviews/{professor_id}/{student_id}                     | POST /reviews | PATCH /reviews/{professor_id}/{student_id} | DELETE /reviews/{professor_id}/{student_id} |

Reviews use a composite key (professor_id, student_id). List supports optional query params: professor_id, student_id.

== Permissions ==

Only users with the manage_options capability can access these endpoints. Use WordPress login (cookie) or Application Passwords for script/API access. Unauthorized requests will receive 403 Forbidden.

== Example cURL requests ==

Replace yoursite.com and admin:app_password with your site URL and WordPress Application Password (or use cookie auth). 401/403 will occur without valid auth.

List students:
  curl -s -X GET 'https://yoursite.com/wp-json/wp-cot/v1/students' -u admin:app_password

Create student:
  curl -s -X POST 'https://yoursite.com/wp-json/wp-cot/v1/students' -H 'Content-Type: application/json' -d '{"email":"student@example.com","password":"StrongPassword123!","first_name":"John","last_name":"Doe"}' -u admin:app_password

Get enriched professor by wp_id:
  curl -s -X GET 'https://yoursite.com/wp-json/wp-cot/v1/professors/2' -u admin:app_password

Get enriched professor by Amelia provider id (amelia_users.id):
  curl -s -X GET 'https://yoursite.com/wp-json/wp-cot/v1/professors/by-provider/7' -u admin:app_password

Get enriched student by wp_id:
  curl -s -X GET 'https://yoursite.com/wp-json/wp-cot/v1/students/12' -u admin:app_password

Get enriched student by Amelia customer id:
  curl -s -X GET 'https://yoursite.com/wp-json/wp-cot/v1/students/by-customer/5' -u admin:app_password

Get student sessions by WordPress user id (wp_id):
  curl -s -X GET 'https://yoursite.com/wp-json/wp-cot/v1/students/12/sessions?start_date=2025-01-01&end_date=2025-03-31' -u admin:app_password

Get student last appointment by WordPress user id (wp_id):
  curl -s -X GET 'https://yoursite.com/wp-json/wp-cot/v1/students/12/last_appointment' -u admin:app_password

Create professor:
  curl -s -X POST 'https://yoursite.com/wp-json/wp-cot/v1/professors' -H 'Content-Type: application/json' -d '{"email":"professor@example.com","password":"StrongPassword123!","first_name":"Jane","last_name":"Smith","about":"Math tutor","price":45}' -u admin:app_password

Update booking:
  curl -s -X PATCH 'https://yoursite.com/wp-json/wp-cot/v1/bookings/456' -H 'Content-Type: application/json' -d '{"notes":"Updated"}' -u admin:app_password

Create booking row with app metadata:
  curl -s -X POST 'https://yoursite.com/wp-json/wp-cot/v1/bookings' -H 'Content-Type: application/json' -d '{"amelia_booking":456,"student_id":12,"student_first":"Alex","student_last":"Smith","course_code":"MHF4U","professor_id":9,"notes":"Need focus on calculus."}' -u admin:app_password

Delete package:
  curl -s -X DELETE 'https://yoursite.com/wp-json/wp-cot/v1/packages/10' -u admin:app_password

List purchased packages + remaining hours:
  curl -s -X GET 'https://yoursite.com/wp-json/wp-cot/v1/students/12/packages' -u admin:app_password

Total remaining package hours:
  curl -s -X GET 'https://yoursite.com/wp-json/wp-cot/v1/students/12/package-hours' -u admin:app_password

Purchase a package (creates/updates cot_packages_purchased row):
  curl -s -X POST 'https://yoursite.com/wp-json/wp-cot/v1/students/12/packages/purchase' -H 'Content-Type: application/json' -d '{"amelia_package_id":1}' -u admin:app_password

Create review:
  curl -s -X POST 'https://yoursite.com/wp-json/wp-cot/v1/reviews' -H 'Content-Type: application/json' -d '{"professor_id":2,"student_id":3,"comment":"Great session."}' -u admin:app_password

List reviews by professor:
  curl -s -X GET 'https://yoursite.com/wp-json/wp-cot/v1/reviews?professor_id=2' -u admin:app_password

Get single review (composite key):
  curl -s -X GET 'https://yoursite.com/wp-json/wp-cot/v1/reviews/2/3' -u admin:app_password

Delete review:
  curl -s -X DELETE 'https://yoursite.com/wp-json/wp-cot/v1/reviews/2/3' -u admin:app_password


//TODO: Remove student or professor should remove amelia and wp data.