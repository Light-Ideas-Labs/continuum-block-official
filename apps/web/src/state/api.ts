import calculateOverallProgress from "@/lib/progressUtils";
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { BaseQueryApi, FetchArgs } from "@reduxjs/toolkit/query";
import { User } from "@clerk/nextjs/server";
import { Clerk } from "@clerk/clerk-js";
import { toast } from "sonner";

import { Mention, TweetUser, AdminMetrics, AdminUser, Role, Permission, RolePermissionsData, AuditLogEntry, TutorConversation } from "@/types/type";
import { getViewAsCookie } from "@/lib/roles";

const customBaseQuery = async (args: string | FetchArgs, api: BaseQueryApi, extraOptions: any) => {
  const baseQuery = fetchBaseQuery({
    baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL,
    prepareHeaders: async (headers) => {
      const token = await window.Clerk?.session?.getToken();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      // Mirrors whatever the sidebar's "view as" switcher is currently set
      // to, so the backend restricts the caller's effective permissions the
      // same way the UI does — not just a cosmetic toggle.
      const viewAsRole = getViewAsCookie();
      if (viewAsRole) {
        headers.set("X-View-As-Role", viewAsRole);
      }
      return headers;
    },
  });

  try {
    const result: any = await baseQuery(args, api, extraOptions);
    console.log("results....", result)

    if (result.error) {
      const errorData = result.error.data;
      const errorMessage = errorData?.message || result.error.status.toString() || "An error occurred";
      toast.error(`Error: ${errorMessage}`);
    }

    const isMutationRequest = (args as FetchArgs).method && (args as FetchArgs).method !== "GET";

    if (isMutationRequest) {
      const successMessage = result.data?.message;
      if (successMessage) toast.success(successMessage);
    }

    if (result.data) {
      result.data = result.data.data;
    } else if (
      result.error?.status === 204 ||
      result.meta?.response?.status === 24
    ) {
      return { data: null };
    }

    return result;
  } catch (error: unknown) {
    console.log("error:", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error";

    return { error: { status: "FETCH_ERROR", error: errorMessage } };
  }
};

export const api = createApi({ 
  baseQuery: customBaseQuery, 
  reducerPath: "api", 
  tagTypes: ["Users", "Courses", "Bootcamps", "CourseProgress", "Notes", "Homework", "Discussions", "Schedule", "RolePermissions", "AiConversations"],

  endpoints: (build) => ({
    /* ADMIN */
    getAdminMetrics: build.query<AdminMetrics, void>({
      query: () => "admin/metrics",
    }),

    getRolePermissions: build.query<RolePermissionsData, void>({
      query: () => "admin/role-permissions",
      providesTags: ["RolePermissions"],
    }),

    updateRolePermissions: build.mutation<void, { role: Role; permissions: Permission[] }>({
      query: ({ role, permissions }) => ({
        url: `admin/role-permissions/${role}`,
        method: "PUT",
        body: { permissions },
      }),
      invalidatesTags: ["RolePermissions"],
    }),

    getAuditLog: build.query<
      { entries: AuditLogEntry[]; total: number; page: number; limit: number },
      { page?: number; limit?: number } | void
    >({
      query: (params) => ({
        url: "admin/audit-log",
        params: params || undefined,
      }),
    }),

    /* AI TUTOR */
    // The tutor's own question/answer call is a raw streamed fetch (see
    // lib/aiTutor.ts), not an RTK Query endpoint — fetchBaseQuery doesn't
    // give access to the response body as a stream. These two are the
    // tutor's other, non-streaming endpoints.
    listTutorConversations: build.query<TutorConversation[], string>({
      query: (courseId) => `ai/courses/${courseId}/conversations`,
      transformResponse: (response: { data: TutorConversation[] }) => response.data,
      providesTags: ["AiConversations"],
    }),

    rateTutorMessage: build.mutation<void, { messageId: string; rating: "up" | "down" }>({
      query: ({ messageId, rating }) => ({
        url: `ai/messages/${messageId}/rating`,
        method: "PUT",
        body: { rating },
      }),
      invalidatesTags: ["AiConversations"],
    }),

    listUsers: build.query<{ users: AdminUser[]; total: number; page: number; limit: number }, { page?: number; limit?: number } | void>({
      query: (params) => ({
        url: "users/all-users",
        params: params || undefined,
      }),
      providesTags: ["Users"],
    }),

    promoteUserRole: build.mutation<AdminUser, { userId: string; roles: Role[] }>({
      query: ({ userId, roles }) => ({
        url: `users/promote-role/${userId}`,
        method: "PUT",
        body: { roles },
      }),
      invalidatesTags: ["Users"],
    }),

    /* USER CLERK AND MONGODB USER */
    updateUser: build.mutation<User, { userId: string; email?: string; firstName?: string; lastName?: string; userType?: string; }>({
      query: ({ userId, ...updatedUser }) => ({
        url: `users/update/${userId}`,
        method: "PUT",
        body: updatedUser,
      }),
      invalidatesTags: ["Users"],
    }),

    deleteUser: build.mutation<{ message: string }, string>({
      query: (userId) => ({
        url: `users/delete/${userId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Users"],
    }),

    /* COURSES */
    createCourse: build.mutation({
      query: (courseData) => ({
        url: "courses/create",
        method: "POST",
        body: courseData,
      }),
      invalidatesTags: ["Courses"],
    }),
    
    listCourses: build.query<Course[], { category?: string }>({
      query: ({ category }) => ({
        url: "courses/all-courses",
        params: { category },
      }),
      providesTags: ["Courses"],
    }),

    listCoursesByIds: build.query<Course[], string[]>({
      query: (courseIds) => ({
        url: "courses/by-ids",
        method: "POST",
        body: { courseIds },
      }),
      providesTags: ["Courses"],
    }),

    getCourse: build.query({
      query: (id: string) => ({
        url: `courses/${id}`,
        method: "GET",
      }),
      
      providesTags: (result, error, id) => [{ type: "Courses", id }],
    }),

    updateCourse: build.mutation({
      query: ({ courseId, updateData }) => ({
        url: `courses/update/${courseId}`,
        method: "PUT",
        body: updateData as FormData,
      }),
      invalidatesTags: (result, error, { courseId }) => [{ type: "Courses", id: courseId }],
    }),

    deleteCourse: build.mutation({
      query: (courseId: string) => ({
        url: `courses/delete/${courseId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Courses"],
    }),

    getUploadVideoUrl: build.mutation({
      query: ({ courseId, sectionId, chapterId, formData }) => ({
        url: `courses/${courseId}/sections/${sectionId}/chapters/${chapterId}/get-upload-url`,
        method: "POST",
        body: formData,
      }),
    }),

    // Fetch quizzes for a specific chapter
    getChapterQuizzes: build.query<Quiz[], { courseId: string; chapterId: string }>({
      query: ({ courseId, chapterId }) => ({
        url: `courses/${courseId}/chapters/${chapterId}/quizzes`,
        method: "GET",
      }),
      providesTags: (result, error, { chapterId }) => [{ type: "Courses", id: chapterId }],
    }),

    // Submit quiz response (optional, if you want to track user answers)
    submitQuizResponse: build.mutation<
      { success: boolean; message: string },
      { courseId: string; chapterId: string; quizId: string; questionId: string; answer: string; userId: string }
    >({
      query: ({ courseId, chapterId, quizId, questionId, answer, userId }) => ({
        url: `courses/${courseId}/chapters/${chapterId}/quizzes/${quizId}/submit`,
        method: "POST",
        body: { questionId, answer, userId },
      }),
      invalidatesTags: (result, error, { chapterId }) => [{ type: "Courses", id: chapterId }],
    }),

    /* BOOTCAMPS */
    createBootcamp: build.mutation({
      query: (bootcampData) => ({
        url: "bootcamps/create",
        method: "POST",
        body: bootcampData,
      }),
      invalidatesTags: ["Bootcamps"],
    }),

    listBootcamps: build.query<Bootcamp[], { type?: string }>({
      query: ({ type }) => ({
        url: "bootcamps/all-bootcamps",
        params: { type },
      }),
      providesTags: ["Bootcamps"],
    }),

    getBootcamp: build.query<Bootcamp, string>({
      query: (id) => ({
        url: `bootcamps/${id}`,
        method: "GET",
      }),
      providesTags: (result, error, id) => [{ type: "Bootcamps", id }],
    }),

    updateBootcamp: build.mutation({
      query: ({ bootcampId, updateData }) => ({
        url: `bootcamps/update/${bootcampId}`,
        method: "PUT",
        body: updateData as FormData,
      }),
      invalidatesTags: (result, error, { bootcampId }) => [{ type: "Bootcamps", id: bootcampId }],
    }),

    deleteBootcamp: build.mutation({
      query: (bootcampId) => ({
        url: `bootcamps/${bootcampId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Bootcamps"],
    }),

    addCourseToBootcamp: build.mutation<Bootcamp,{ bootcampId: string; courseId: string }>({
      query: ({ bootcampId, courseId }) => ({
        url: "bootcamps/add-course",
        method: "POST",
        body: { bootcampId, courseId },
      }),
      invalidatesTags: (result, error, { bootcampId }) => [{ type: "Bootcamps", id: bootcampId }],
    }),

    enrollMemberInBootcamp: build.mutation<
      Bootcamp,
      { bootcampId: string; memberId: string }
    >({
      query: ({ bootcampId, memberId }) => ({
        url: "bootcamps/enroll-member",
        method: "POST",
        body: { bootcampId, memberId },
      }),
      invalidatesTags: (result, error, { bootcampId }) => [{ type: "Bootcamps", id: bootcampId }],
    }),

    removeMemberFromBootcamp: build.mutation<
      Bootcamp,
      { bootcampId: string; memberId: string }
    >({
      query: ({ bootcampId, memberId }) => ({
        url: "bootcamps/remove-member",
        method: "POST",
        body: { bootcampId, memberId },
      }),
      invalidatesTags: (result, error, { bootcampId }) => [{ type: "Bootcamps", id: bootcampId }],
    }),

    /* TWEETS */
    getUserByUsername: build.query<TweetUser, string>({
      query: (username: string) => ({
        url: `tweets/user/by/username/${username}`,
        method: "GET"
      })
    }),
    getUserMentionsById: build.query<Mention, string>({
      query: (userId: string) => ({
        url: `tweets/user/${userId}/mentions`,
        method: "GET"
      })
    }),

    /* BUY COURSE TRANSACTIONS */
    createTransaction: build.mutation<Transaction, Partial<Transaction>>({
      query: (transaction) => ({
        url: "transactions",
        method: "POST",
        body: transaction,
      }),
    }),

    getTransactions: build.query<Transaction[], string>({
      query: (userId) => `transactions?userId=${userId}`,
    }),

    getTransactionById: build.query<Transaction, string>({
      query: (transactionId) => `transactions/${transactionId}`,
    }),



    // createStripePaymentIntent: build.mutation<{ clientSecret: string }, { amount: number }>({
    //   query: ({ amount }) => ({
    //     url: `/transactions/stripe/payment-intent`,
    //     method: "POST",
    //     body: { amount },
    //   }),
    // }),

    /* M-PESA PAYMENT INTEGRATION */
    initiateMpesaPayment: build.mutation<any, { phone: string; amount: number; courseId?: string; bootcampId?: string; userId: string }>({
      query: (paymentData) => ({
        url: "transactions/mpesa/stkpush",
        method: "POST",
        body: paymentData,
      }),
    }),

    getTeacherStudents: build.query<TeacherStudent[], string>({
      query: (teacherId) => ({
        url: `transactions/${teacherId}/students`,
        method: "GET",
      }),
      providesTags: ["Users", "Courses", "Bootcamps"],
    }),

    /* INSTRUCTORS */

    listInstructors: build.query<InstructorSummary[], void>({
      query: () => ({ url: "users/instructors" }),
      providesTags: ["Users", "Courses", "Bootcamps"],
    }),

    getInstructor: build.query<InstructorDetail, string>({
      query: (teacherId) => ({ url: `users/instructors/${teacherId}` }),
      providesTags: (result, error, id) => [{ type: "Users", id }],
    }),

    /* USER COURSE PROGRESS */
    getUserEnrolledCourses: build.query({
      query: (userId: string) => ({
        url: `course-progress/${userId}/enrolled-courses`,
        method: "GET",
      }),
      providesTags: ["Courses", "CourseProgress"],
    }),

    getUserCourseProgress: build.query({
      query: ({ userId, courseId }: { userId: string; courseId: string }) => ({
        url: `course-progress/${userId}/courses/${courseId}`,
        method: "GET",
      }),
      providesTags: ["CourseProgress"],
    }),

    getUserCourseProgressBatch: build.query<CourseProgress[], { userId: string; courseIds: string[] }>({
      query: ({ userId, courseIds }) => ({
        url: `course-progress/${userId}/courses/batch`,
        method: "POST",
        body: { courseIds },
      }),
      providesTags: ["CourseProgress"],
    }),

    // leaderboard endpoint for a specific user
    getLearningLeaderboard: build.query({
      query: (userId: string) => ({
        url: `course-progress/leaderboard/${userId}`,
        method: "GET",
      }),
      providesTags: ["CourseProgress"],
    }),

    getCourseLeaderboard: build.query<LeaderboardEntry[], string>({
      query: (courseId: string) => ({
        url: `course-progress/leaderboard/course/${courseId}`,
        method: "GET",
      }),
      providesTags: ["CourseProgress"],
    }),

    getTeacherCertificates: build.query<TeacherCertificate[], string>({
      query: (teacherId: string) => ({
        url: `course-progress/teacher/${teacherId}/certificates`,
        method: "GET",
      }),
      providesTags: ["CourseProgress"],
    }),

    updateUserCourseProgress: build.mutation({
      query: ({ userId, courseId, progressData }: { userId: string; courseId: string; progressData: any }) => ({
        url: `course-progress/${userId}/courses/${courseId}`,
        method: "PUT",
        body: progressData,
      }),
      invalidatesTags: ["CourseProgress"],
      async onQueryStarted(
        { userId, courseId, progressData },
        { dispatch, queryFulfilled }
      ) {
        console.log("fuck the Updating course progress for user:", userId, "course:", courseId, "with data:", progressData);
        const patchResult = dispatch(
          api.util.updateQueryData("getUserCourseProgress", { userId, courseId },
            (draft) => {
              // Merge the new sections data with the existing sections
              const updatedSections = progressData.sections.reduce((acc: any, newSection: any) => {
                const existingSection = acc.find((s: any) => s.sectionId === newSection.sectionId);

                if (existingSection) {
                  // Update chapters in the existing section
                  newSection.chapters.forEach((newChapter: any) => {
                    const existingChapter = existingSection.chapters.find((c: any) => c.chapterId === newChapter.chapterId);
                    if (existingChapter) {
                      Object.assign(existingChapter, {
                        ...existingChapter,
                        ...newChapter,
                        completionTime: newChapter.completed ? (existingChapter.completionTime || new Date().toISOString()) : existingChapter.completionTime || null,
                        score: newChapter.score !== undefined ? newChapter.score : existingChapter.score || 0,
                        isLocked: newChapter.isLocked !== undefined ? newChapter.isLocked : existingChapter.isLocked || false,
                      });
                    } else {
                      existingSection.chapters.push({
                        ...newChapter,
                        completionTime: newChapter.completed ? new Date().toISOString() : null,
                        score: newChapter.score || 0,
                        isLocked: newChapter.isLocked || false,
                      });
                    }
                  });
                  return acc;
                }
                return [...acc, newSection];
              }, draft.sections || []);

              updatedSections.forEach((section: any) => {
                const totalScore = section.chapters.reduce((sum: number, chapter: any) => sum + (chapter.score || 0), 0);
                section.sectionScore = section.chapters.length > 0 ? totalScore / section.chapters.length : 0;
              });
              
              // Update the draft with the new sections and recalculate overall progress
              draft.sections = updatedSections;
              draft.overallProgress = calculateOverallProgress(updatedSections); // Use the utility function
              draft.totalPoints = Math.min(draft.overallProgress * 100, 100) * 10;
              draft.totalPrize = Math.min(draft.overallProgress * 100, 100) * 50;
              draft.completionStatus = draft.overallProgress === 1 ? "completed" : "in-progress";
              draft.lastActivityDate = new Date().toISOString();

              const existingBadges = draft.badges ? draft.badges.map((badge: any) => badge.name) : [];
              if (draft.overallProgress >= 0.5 && !existingBadges.includes("Intermediate Learner")) {
                draft.badges.push({
                  name: "Intermediate Learner",
                  category: "Heroic",
                  level: 1,
                  earnedAt: new Date().toISOString(),
                  description: "Reached 50% completion—halfway to greatness!",
                });
              }
              if (draft.overallProgress === 1 && !existingBadges.includes("Course Master")) {
                draft.badges.push({
                  name: "Course Master",
                  category: "Heroic",
                  level: 3,
                  earnedAt: new Date().toISOString(),
                  description: "Completed the course a true hero of learning!",
                });
              }
              
              draft.engagementScore = (draft.engagementScore || 0) + 10; // Increment engagement score for each update
            })
          );
        try {
          await queryFulfilled;
        } catch {
          patchResult.undo();
        }
      },
    }),

    /* NOTES */
    listMyNotes: build.query<Note[], string>({
      query: (userId) => `notes/${userId}`,
      providesTags: ["Notes"],
    }),

    createNote: build.mutation<
      Note,
      { courseId?: string; chapterId?: string; title?: string; tags?: string[]; content: string }
    >({
      query: (note) => ({
        url: "notes",
        method: "POST",
        body: note,
      }),
      invalidatesTags: ["Notes"],
    }),

    updateNote: build.mutation<
      Note,
      { noteId: string; content?: string; title?: string; tags?: string[] }
    >({
      query: ({ noteId, ...body }) => ({
        url: `notes/${noteId}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Notes"],
    }),

    deleteNote: build.mutation<{ message: string }, string>({
      query: (noteId) => ({
        url: `notes/${noteId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Notes"],
    }),

    /* RECORDINGS */
    listMyRecordings: build.query<Recording[], string>({
      query: (userId) => `recordings/${userId}`,
    }),

    createRecording: build.mutation<
      Recording,
      { courseId: string; title: string; videoUrl: string; durationMinutes?: number; chapterId?: string }
    >({
      query: (recording) => ({
        url: "recordings",
        method: "POST",
        body: recording,
      }),
      invalidatesTags: (result, error, { courseId }) => [{ type: "Courses", id: courseId }],
    }),

    /* SCHEDULE */
    listMySchedule: build.query<ScheduleEvent[], string>({
      query: (userId) => `schedule/${userId}`,
      providesTags: ["Schedule"],
    }),

    bookOfficeHours: build.mutation<
      ScheduleEvent,
      { courseId: string; title?: string; startTime: string; durationMinutes?: number; note?: string }
    >({
      query: (body) => ({
        url: "schedule",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Schedule"],
    }),

    createClassSession: build.mutation<
      ScheduleEvent,
      { courseId: string; title: string; startTime: string; durationMinutes?: number; joinUrl?: string }
    >({
      query: (session) => ({
        url: "schedule/class",
        method: "POST",
        body: session,
      }),
      invalidatesTags: (result, error, { courseId }) => [{ type: "Courses", id: courseId }],
    }),

    /* HOMEWORK / ASSIGNMENTS */
    listMyHomeworkSubmissions: build.query<HomeworkSubmission[], string>({
      query: (userId) => `homework/${userId}`,
      providesTags: ["Homework"],
    }),

    submitHomework: build.mutation<
      HomeworkSubmission,
      { courseId: string; chapterId: string; content: string }
    >({
      query: ({ courseId, chapterId, content }) => ({
        url: `homework/${courseId}/chapters/${chapterId}/submit`,
        method: "POST",
        body: { content },
      }),
      invalidatesTags: ["Homework"],
    }),

    listMyAssignments: build.query<Assignment[], string>({
      query: (userId) => `homework/${userId}/assignments`,
      providesTags: ["Homework"],
    }),

    /* RESOURCES */
    listMyResources: build.query<Resource[], string>({
      query: (userId) => `resources/${userId}`,
    }),

    createResource: build.mutation<
      Resource,
      { courseId: string; title: string; url: string; description?: string }
    >({
      query: (resource) => ({
        url: "resources",
        method: "POST",
        body: resource,
      }),
      invalidatesTags: (result, error, { courseId }) => [{ type: "Courses", id: courseId }],
    }),

    /* DOWNLOADS */
    listMyDownloads: build.query<Download[], string>({
      query: (userId) => `downloads/${userId}`,
    }),

    createDownload: build.mutation<
      Download,
      { courseId: string; title: string; fileUrl: string; fileType?: string }
    >({
      query: (download) => ({
        url: "downloads",
        method: "POST",
        body: download,
      }),
      invalidatesTags: (result, error, { courseId }) => [{ type: "Courses", id: courseId }],
    }),

    /* DISCUSSIONS */
    listMyDiscussions: build.query<DiscussionPost[], string>({
      query: (userId) => `discussions/${userId}`,
      providesTags: ["Discussions"],
    }),

    createDiscussionPost: build.mutation<
      DiscussionPost,
      { courseId: string; title: string; content: string }
    >({
      query: (post) => ({
        url: "discussions",
        method: "POST",
        body: post,
      }),
      invalidatesTags: (result, error, { courseId }) => ["Discussions", { type: "Courses", id: courseId }],
    }),

    replyToDiscussionPost: build.mutation<
      DiscussionReply,
      { courseId: string; postId: string; content: string }
    >({
      query: ({ courseId, postId, content }) => ({
        url: `discussions/${courseId}/posts/${postId}/reply`,
        method: "POST",
        body: { content },
      }),
      invalidatesTags: (result, error, { courseId }) => ["Discussions", { type: "Courses", id: courseId }],
    }),

    /* CLASSES (enrolled bootcamps) */
    listMyBootcamps: build.query<Bootcamp[], string>({
      query: (userId) => `bootcamps/mine/${userId}`,
      providesTags: ["Bootcamps"],
    }),
  }),

  });

export const {
  useGetAdminMetricsQuery,
  useGetRolePermissionsQuery,
  useUpdateRolePermissionsMutation,
  useGetAuditLogQuery,
  useListUsersQuery,
  usePromoteUserRoleMutation,

  useUpdateUserMutation,
  useDeleteUserMutation,

  useGetUserMentionsByIdQuery,
  useGetUserByUsernameQuery,

  useCreateCourseMutation,
  useListCoursesQuery,
  useListCoursesByIdsQuery,
  useGetCourseQuery,
  useUpdateCourseMutation,
  useDeleteCourseMutation,
  useGetUploadVideoUrlMutation,
  useGetChapterQuizzesQuery, 
  useSubmitQuizResponseMutation,

  useCreateBootcampMutation,
  useListBootcampsQuery,
  useGetBootcampQuery,
  useUpdateBootcampMutation,
  useDeleteBootcampMutation,
  useAddCourseToBootcampMutation,
  useEnrollMemberInBootcampMutation,
  useRemoveMemberFromBootcampMutation,

  useCreateTransactionMutation,
  useGetTransactionsQuery,
  useGetTransactionByIdQuery,
  useInitiateMpesaPaymentMutation,
  // useCreateStripePaymentIntentMutation,

  useGetTeacherStudentsQuery,

  useListInstructorsQuery,
  useGetInstructorQuery,

  useGetUserEnrolledCoursesQuery,
  useGetUserCourseProgressQuery,
  useGetUserCourseProgressBatchQuery,
  useGetLearningLeaderboardQuery,
  useGetCourseLeaderboardQuery,
  useGetTeacherCertificatesQuery, 
  useUpdateUserCourseProgressMutation,

  useListMyNotesQuery,
  useCreateNoteMutation,
  useUpdateNoteMutation,
  useDeleteNoteMutation,

  useListMyRecordingsQuery,
  useCreateRecordingMutation,
  useListMyScheduleQuery,
  useBookOfficeHoursMutation,
  useCreateClassSessionMutation,

  useListMyHomeworkSubmissionsQuery,
  useSubmitHomeworkMutation,
  useListMyAssignmentsQuery,

  useListMyResourcesQuery,
  useCreateResourceMutation,
  useListMyDownloadsQuery,
  useCreateDownloadMutation,

  useListMyDiscussionsQuery,
  useCreateDiscussionPostMutation,
  useReplyToDiscussionPostMutation,

  useListMyBootcampsQuery,

  useListTutorConversationsQuery,
  useRateTutorMessageMutation,

} = api;
