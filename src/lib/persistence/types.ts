/**
 * Profile and notification types for My Account (shared by persistence and UI).
 */

export interface Profile {
  profile_photo?: string;
  first_name: string;
  last_name: string;
  DOB: string | null;
  email: string;
  phone_num: string;
}

export interface NotificationPrefs {
  lesson_requests: boolean;
  account_activity: boolean;
  offers: boolean;
  newsletter: boolean;
}
