"use client";

import React, { useMemo } from "react";
import { useUser } from "@clerk/nextjs";
import Header from "@/components/Header";
import Loading from "@/components/Loading";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useListCoursesQuery, useGetTeacherStudentsQuery } from "@/state/api";

interface QuizResponse {
  userId: string;
  questionId: string;
  isCorrect: boolean;
}

interface AttemptRow {
  courseId: string;
  courseTitle: string;
  userId: string;
  studentName: string;
  attempts: number;
  correct: number;
  accuracy: number;
}

const TeacherQuizAttempts = () => {
  const { user, isLoaded } = useUser();

  const { data: allCourses, isLoading: isLoadingCourses } = useListCoursesQuery({ category: "all" });
  const { data: teacherStudents, isLoading: isLoadingStudents } = useGetTeacherStudentsQuery(
    user?.id ?? "",
    { skip: !isLoaded || !user }
  );

  const nameByUserId = useMemo(() => {
    const map = new Map<string, string>();
    (teacherStudents || []).forEach((s) => {
      const name = `${s.firstName || ""} ${s.lastName || ""}`.trim();
      if (name) map.set(s.userId, name);
    });
    return map;
  }, [teacherStudents]);

  const rows = useMemo(() => {
    const myCourses = (allCourses || []).filter((course: Course) => course.teacherId === user?.id);

    const result: AttemptRow[] = [];
    myCourses.forEach((course: any) => {
      const responses: QuizResponse[] = course.quizResponses || [];
      if (responses.length === 0) return;

      const byStudent = new Map<string, { attempts: number; correct: number }>();
      responses.forEach((response) => {
        const entry = byStudent.get(response.userId) || { attempts: 0, correct: 0 };
        entry.attempts += 1;
        if (response.isCorrect) entry.correct += 1;
        byStudent.set(response.userId, entry);
      });

      byStudent.forEach((entry, userId) => {
        result.push({
          courseId: course._id,
          courseTitle: course.title,
          userId,
          studentName: nameByUserId.get(userId) || userId,
          attempts: entry.attempts,
          correct: entry.correct,
          accuracy: Math.round((entry.correct / entry.attempts) * 100),
        });
      });
    });

    return result.sort((a, b) => b.attempts - a.attempts);
  }, [allCourses, user, nameByUserId]);

  if (!isLoaded || isLoadingCourses || isLoadingStudents) return <Loading />;
  if (!user) return <div>User not found</div>;

  return (
    <div className="teacher-quiz-attempts">
      <Header title="Quiz Attempts" subtitle="Quiz performance across your students" />

      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-customgreys-dirtyGrey">
          No quiz attempts yet. They&apos;ll show up here once students start taking quizzes.
        </p>
      ) : (
        <Table className="mt-4">
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Course</TableHead>
              <TableHead>Attempts</TableHead>
              <TableHead>Correct</TableHead>
              <TableHead>Accuracy</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow key={`${row.courseId}-${row.userId}-${index}`}>
                <TableCell className="text-white-50">{row.studentName}</TableCell>
                <TableCell className="text-customgreys-dirtyGrey">{row.courseTitle}</TableCell>
                <TableCell className="text-white-50">{row.attempts}</TableCell>
                <TableCell className="text-white-50">{row.correct}</TableCell>
                <TableCell
                  className={
                    row.accuracy >= 70
                      ? "text-emerald-400"
                      : row.accuracy >= 40
                        ? "text-amber-400"
                        : "text-red-400"
                  }
                >
                  {row.accuracy}%
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
};

export default TeacherQuizAttempts;
