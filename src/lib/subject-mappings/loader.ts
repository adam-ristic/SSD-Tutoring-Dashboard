import { readFileSync } from 'fs';
import { join } from 'path';
import { cache } from 'react';
import { CSV_FILE_TO_SUBJECT } from './constants';
import { parseCSV, slugFromName } from './parse-csv';
import type { Course } from './types';

function getRow(row: Record<string, string>, key: string): string {
  const k = key.toLowerCase().trim();
  return row[k] ?? row[key] ?? '';
}

function buildCoursesFromFile(
  filePath: string,
  subjectSlug: string,
  seenSlugs: Set<string>,
  globalIndex: { value: number }
): Course[] {
  const raw = readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
  const rows = parseCSV(raw);
  const courses: Course[] = [];
  for (const row of rows) {
    const name = getRow(row, 'name') || getRow(row, 'Name');
    if (!name.trim()) continue;
    const courseCode = (getRow(row, 'course code') || getRow(row, 'Course Code')).trim();
    const province = (getRow(row, 'province') || getRow(row, 'Province')).trim();
    const level = (getRow(row, 'level') || getRow(row, 'Level')).trim();
    const stream = (getRow(row, 'stream') || getRow(row, 'Stream')).trim();
    const prerequisites = (getRow(row, 'prerequisites') || getRow(row, 'Pre-Requisites') || getRow(row, 'Pre-requisites')).trim();
    const notes = (getRow(row, 'notes') || getRow(row, 'Notes')).trim();

    let courseSlug: string;
    if (courseCode && courseCode.toLowerCase() !== 'n/a') {
      courseSlug = courseCode.replace(/\s+/g, '-').trim();
    } else {
      const base = slugFromName(name);
      courseSlug = base;
      let n = 0;
      while (seenSlugs.has(`${subjectSlug}:${courseSlug}`)) {
        n += 1;
        courseSlug = `${base}-${n}`;
      }
    }
    seenSlugs.add(`${subjectSlug}:${courseSlug}`);

    const id = `course-${globalIndex.value}`;
    globalIndex.value += 1;

    courses.push({
      id,
      subjectSlug,
      courseSlug,
      name: name.trim(),
      courseCode,
      province,
      level,
      stream,
      prerequisites: prerequisites || undefined,
      notes: notes || undefined,
    });
  }
  return courses;
}

/**
 * Load and parse all CSV files from public/subject_mappings. Cached per request (React cache).
 */
export const loadAllCoursesCached = cache(async (): Promise<Course[]> => {
  const base = join(process.cwd(), 'public', 'subject_mappings');
  const all: Course[] = [];
  const seenSlugs = new Set<string>();
  const globalIndex = { value: 0 };
  for (const [filename, subjectSlug] of Object.entries(CSV_FILE_TO_SUBJECT)) {
    const filePath = join(base, filename);
    try {
      const courses = buildCoursesFromFile(filePath, subjectSlug, seenSlugs, globalIndex);
      all.push(...courses);
    } catch (err) {
      console.warn(`subject-mappings: failed to load ${filename}`, err);
    }
  }
  return all;
});
