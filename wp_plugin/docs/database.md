```mermaid
erDiagram
    STUDENT {
        INT wp_id PK
        INT amelia_id
        INT last_appointment_id
    }

    PROFESSOR {
        INT wp_id PK
        INT amelia_id
        TEXT about
        TEXT about_session
        INT price
        TEXT background
    }

    BOOKINGS {
        INT amelia_booking PK
        INT student_id FK
        VARCHAR student_first optional
        VARCHAR student_last optional
        VARCHAR course_code
        INT professor_id FK
        TEXT notes
        JSONB professor_notes
        BOOL is_paid_with_tokens
    }

    PACKAGES {
        INT amelia_package_id PK
        ENUM level
        INT hours
        INT price
    }
    PACKAGES_PURCHASED {
        INT amelia_package_id FK
        INT student_id FK
        DATE purchased
        INT remaining_hours
    }

    SUBSCRIPTIONS {
        INT amelia_subscription_id PK
        INT hours
        INT price
    }
    SUBSCRIPTIONS_PURCHASED {
        INT amelia_subscription_id FK
        INT student_id FK
        DATE purchased
    }

    REVIEWS {
        INT professor_id FK
        INT student_id FK
        VARCHAR comment
    }

    SUBJECTS {
        INT id PK
        VARCHAR slug
        VARCHAR name
    }

    SUBJECT_COURSES {
        INT id PK
        INT subject_id FK
        VARCHAR name
        VARCHAR course_code
        VARCHAR province
        VARCHAR level
        VARCHAR stream
        TEXT pre_requisites
        TEXT notes
        TEXT text
        VARCHAR course_slug
    }

    STUDENT ||--o{ BOOKINGS : makes
    STUDENT ||--o{ PACKAGES_PURCHASED : purchases
    STUDENT ||--o{ SUBSCRIPTIONS_PURCHASED : subscribes
    PROFESSOR ||--o{ BOOKINGS : teaches
    PACKAGES ||--o{ PACKAGES_PURCHASED : purchased_as
    SUBSCRIPTIONS ||--o{ SUBSCRIPTIONS_PURCHASED : purchased_as
    STUDENT ||--o{ REVIEWS : writes
    PROFESSOR ||--o{ REVIEWS : receives
    SUBJECTS ||--o{ SUBJECT_COURSES : includes
```

## REST (professors)

- `GET /wp-json/wp-cot/v1/professors/{wp_id}` — enriched row by WordPress user id.
- `GET /wp-json/wp-cot/v1/professors/by-provider/{amelia_id}` — same payload keyed by Amelia **provider** id (use this from student book-session URLs where the path segment is Amelia’s provider id).

## Booking sync flow

- Hook: `amelia_after_booking_added` updates `cot_students.last_appointment_id` with the newest Amelia booking id for the booked customer.
- Read endpoint: `GET /wp-json/wp-cot/v1/students/{wp_id}/last_appointment` returns:
  - `last_appointment_id` / `booking_id`
  - Amelia context when available (`appointment_id`, `provider_id`, `service_id`)
- Write endpoint: `POST /wp-json/wp-cot/v1/bookings` creates a row in `cot_bookings` with app-specific fields (`course_code`, `notes`, optional `student_first`/`student_last`).

## REST (subjects/courses)

- `GET /wp-json/wp-cot/v1/subjects` — list subjects (`cot_subjects`).
- `GET /wp-json/wp-cot/v1/subjects/{subject_slug}/courses` — list courses for a subject (`cot_subject_courses`).
- `GET /wp-json/wp-cot/v1/subjects/{subject_slug}/courses/{course_slug}` — fetch one course.
- `GET /wp-json/wp-cot/v1/courses/by-code/{course_code}` — fetch one course by code.

## Seeding rules (subject mappings)

- On plugin activation/upgrade (schema v4), subjects are upserted by slug.
- Courses are imported from CSVs in `wp_plugin/subject_mappings/` **only if** `cot_subject_courses` is empty.
- This prevents duplicates on deactivate/activate while still allowing a re-seed if the table is cleared.