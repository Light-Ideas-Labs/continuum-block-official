"use client";

import React, { useMemo } from "react";
import { useUser } from "@clerk/nextjs";
import Link from "next/link";
import { BookOpen, Briefcase, Users, DollarSign } from "lucide-react";
import Header from "@/components/Header";
import Loading from "@/components/Loading";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatPrice } from "@/lib/utils";
import {
  useListCoursesQuery,
  useListBootcampsQuery,
  useGetTeacherStudentsQuery,
} from "@/state/api";

const StatCard = ({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string | number;
  icon: React.ElementType;
  accent: string;
}) => (
  <div className="relative overflow-hidden rounded-xl border border-customgreys-darkGrey bg-customgreys-secondarybg p-5">
    <div className={`absolute right-0 top-0 h-16 w-16 rounded-bl-full opacity-10 ${accent}`} />
    <div className={`mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-opacity-15 ${accent}`}>
      <Icon size={16} className={accent.replace("bg-", "text-")} />
    </div>
    <p className="text-2xl font-semibold text-white-100">{value}</p>
    <p className="mt-1 text-xs uppercase tracking-wide text-customgreys-dirtyGrey">{label}</p>
  </div>
);

const TeacherDashboard = () => {
  const { user, isLoaded } = useUser();

  const { data: allCourses, isLoading: isLoadingCourses } = useListCoursesQuery({ category: "all" });
  const { data: allBootcamps, isLoading: isLoadingBootcamps } = useListBootcampsQuery({ type: "all" });
  const { data: teacherStudents, isLoading: isLoadingStudents } = useGetTeacherStudentsQuery(
    user?.id ?? "",
    { skip: !isLoaded || !user }
  );

  const myCourses = useMemo(
    () => (allCourses || []).filter((course: Course) => course.teacherId === user?.id),
    [allCourses, user]
  );
  const myBootcamps = useMemo(
    () => (allBootcamps || []).filter((bootcamp: Bootcamp) => bootcamp.hostedBy.id === user?.id),
    [allBootcamps, user]
  );

  const uniqueStudentCount = useMemo(
    () => new Set((teacherStudents || []).map((s) => s.userId)).size,
    [teacherStudents]
  );

  const totalRevenue = useMemo(
    () =>
      (teacherStudents || [])
        .filter((s) => s.status === "Completed")
        .reduce((sum, s) => sum + (s.amount || 0), 0),
    [teacherStudents]
  );

  const recentEnrollments = useMemo(
    () =>
      [...(teacherStudents || [])]
        .sort((a, b) => new Date(b.dateTime || 0).getTime() - new Date(a.dateTime || 0).getTime())
        .slice(0, 5),
    [teacherStudents]
  );

  if (!isLoaded || isLoadingCourses || isLoadingBootcamps || isLoadingStudents) return <Loading />;
  if (!user) return <div>User not found</div>;

  return (
    <div className="teacher-dashboard">
      <Header title="Dashboard" subtitle="A quick look at your courses, bootcamps, and students" />

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Courses" value={myCourses.length} icon={BookOpen} accent="bg-blue-500" />
        <StatCard label="Bootcamps" value={myBootcamps.length} icon={Briefcase} accent="bg-violet-500" />
        <StatCard label="Students" value={uniqueStudentCount} icon={Users} accent="bg-emerald-500" />
        <StatCard label="Revenue" value={formatPrice(totalRevenue)} icon={DollarSign} accent="bg-amber-500" />
      </div>

      <div className="mt-8">
        <h2 className="mb-3 text-lg font-semibold text-white-100">Recent Enrollments</h2>
        {recentEnrollments.length === 0 ? (
          <p className="text-sm text-customgreys-dirtyGrey">No enrollments yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Purchase</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentEnrollments.map((enrollment) => (
                <TableRow key={enrollment.transactionId}>
                  <TableCell className="text-white-50">
                    {enrollment.firstName || enrollment.lastName
                      ? `${enrollment.firstName || ""} ${enrollment.lastName || ""}`.trim()
                      : enrollment.email || enrollment.userId}
                  </TableCell>
                  <TableCell className="text-white-50">{enrollment.purchaseTitle || "—"}</TableCell>
                  <TableCell className="text-customgreys-dirtyGrey">{enrollment.status}</TableCell>
                  <TableCell className="text-white-50">{formatPrice(enrollment.amount)}</TableCell>
                  <TableCell className="text-customgreys-dirtyGrey">
                    {enrollment.dateTime ? new Date(enrollment.dateTime).toLocaleDateString() : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <div className="mt-6 flex flex-wrap gap-3 text-sm">
        <Link href="/teacher/courses" className="text-primary-400 hover:underline">
          View all courses →
        </Link>
        <Link href="/teacher/bootcamps" className="text-primary-400 hover:underline">
          View all bootcamps →
        </Link>
        <Link href="/teacher/students" className="text-primary-400 hover:underline">
          View all students →
        </Link>
      </div>
    </div>
  );
};

export default TeacherDashboard;
