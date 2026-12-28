import { Request } from "express";
import { getAuth } from "@clerk/express";

import { getEffectiveRoles } from "./roles";
import { hasPermission } from "./permissions";

// Full access = the course owner, an admin, or someone with a completed
// enrollment. Everyone else only gets the redacted preview (see below).
// Uses the caller's effective roles, not their real ones, so an admin
// viewing the app as a teacher doesn't quietly keep the admin bypass.
export const resolveViewerContext = async (req: Request): Promise<{ userId: string | null; isAdmin: boolean }> => {
    const { userId } = getAuth(req);
    if (!userId) return { userId: null, isAdmin: false };

    const isAdmin = await hasPermission(await getEffectiveRoles(req), "course.view.any");
    return { userId, isAdmin };
};

export const courseHasFullAccess = (course: any, userId: string | null, isAdmin: boolean): boolean => {
    if (!userId) return false;
    if (course.teacherId?.toString() === userId) return true;
    if (isAdmin) return true;

    return (course.enrollments || []).some((e: any) =>
        (typeof e === "string" ? e : e?.userId) === userId
    );
};

export const hasFullCourseAccess = async (course: any, req: Request): Promise<boolean> => {
    const { userId, isAdmin } = await resolveViewerContext(req);
    return courseHasFullAccess(course, userId, isAdmin);
};

// Strip everything that lets a non-enrolled viewer consume paid content,
// see quiz answers, or see who else is enrolled/how they answered — keep
// only what a marketing/curriculum-outline page needs.
export const toPreviewCourse = (course: any) => {
    const obj = typeof course.toObject === "function" ? course.toObject() : course;
    return {
        ...obj,
        enrollments: (obj.enrollments || []).map(() => ({})),
        quizResponses: [],
        sections: (obj.sections || []).map((section: any) => ({
            sectionId: section.sectionId,
            sectionTitle: section.sectionTitle,
            sectionDescription: section.sectionDescription,
            duration: section.duration,
            chapters: (section.chapters || []).map((chapter: any) => ({
                chapterId: chapter.chapterId,
                type: chapter.type,
                title: chapter.title,
                duration: chapter.duration,
                locked: true,
            })),
        })),
    };
};
