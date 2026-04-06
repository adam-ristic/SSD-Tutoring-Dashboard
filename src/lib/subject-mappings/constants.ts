/**
 * Map CSV filename (in public/subject_mappings) to URL/Amelia subject slug.
 */
export const CSV_FILE_TO_SUBJECT: Record<string, string> = {
  'K-12 Math subject mapping.csv': 'mathematics',
  'K-12 English Subject Mapping.csv': 'english',
  'K-12 French subject mapping.csv': 'french',
  'K-12 Science subject mapping.csv': 'science',
  'K-12 Social Science and Humanities.csv': 'social-science',
};

export const SUBJECT_MAPPINGS_DIR = 'subject_mappings';
