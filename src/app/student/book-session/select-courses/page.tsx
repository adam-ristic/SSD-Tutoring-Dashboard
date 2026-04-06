import { getAllCourses } from '@/lib/subject-mappings';
import SelectCoursesClient from './SelectCoursesClient';

export default async function SelectCoursesPage() {
  const allCourses = await getAllCourses();
  return <SelectCoursesClient allCourses={allCourses} />;
}
