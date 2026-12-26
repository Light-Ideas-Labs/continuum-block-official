"use client";

import React from "react";
import { useUser } from "@clerk/nextjs";
import Header from "@/components/Header";
import Loading from "@/components/Loading";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useGetTeacherCertificatesQuery } from "@/state/api";

const TeacherCertificates = () => {
  const { user, isLoaded } = useUser();

  const { data: certificates, isLoading } = useGetTeacherCertificatesQuery(user?.id ?? "", {
    skip: !isLoaded || !user,
  });

  if (!isLoaded || isLoading) return <Loading />;
  if (!user) return <div>User not found</div>;

  return (
    <div className="teacher-certificates">
      <Header title="Certificates" subtitle="Students who've completed your courses" />

      {!certificates || certificates.length === 0 ? (
        <p className="mt-4 text-sm text-customgreys-dirtyGrey">
          No certificates issued yet. They&apos;ll show up here once a student completes one of your
          courses.
        </p>
      ) : (
        <Table className="mt-4">
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Course</TableHead>
              <TableHead>Completed On</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {certificates.map((certificate, index) => (
              <TableRow key={`${certificate.courseId}-${certificate.userId}-${index}`}>
                <TableCell className="font-medium text-white-100">{certificate.studentName}</TableCell>
                <TableCell className="text-customgreys-dirtyGrey">{certificate.courseTitle}</TableCell>
                <TableCell className="text-customgreys-dirtyGrey">
                  {new Date(certificate.completedOn).toLocaleDateString()}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
};

export default TeacherCertificates;
