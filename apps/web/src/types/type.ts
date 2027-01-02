// Assuming this is the structure you receive for mentions
export interface Mention {
  id: string;
  text: string;
  user_id: string; // Assuming each mention has a user_id
}

// User data structure received from the API
export interface User {
  id: string;
  name: string;
  username: string;
  profile_image_url: string;
}

// Combined tweet structure for component usage
export interface Tweet {
  id: string;
  text: string;
  user: TweetUser;
}

export interface TweetUser {
  id: string;
  name: string;
  username: string;
  profile_image_url: string;
}

// A user can hold more than one role at once (e.g. teacher + super-admin).
export type Role = "student" | "teacher" | "admin" | "super-admin";
export const ALL_ROLES: Role[] = ["student", "teacher", "admin", "super-admin"];

export interface AdminUser {
  _id: string;
  clerkUserId: string;
  firstName: string;
  lastName: string;
  email: string;
  // Deprecated in favor of `roles` — kept since existing Mongo rows (and any
  // code that hasn't migrated) still carry it.
  userType: Role;
  roles: Role[];
  imgUrl?: string;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMetrics {
  revenue: {
    total: number;
    byDay: { date: string; amount: number }[];
  };
  signups: {
    byDay: { date: string; count: number }[];
  };
  courseEnrollments: {
    byDay: { date: string; count: number }[];
  };
}

// Mirrors the backend catalog in apps/backend/src/utils/permissions.ts —
// keep both lists in sync by hand (adding a permission is a deploy on both
// sides anyway, same as the route handler that checks for it).
export type Permission =
  | "admin.metrics.view"
  | "admin.users.list"
  | "admin.users.promote"
  | "admin.roles.manage"
  | "course.view.any"
  | "bootcamp.manage.any"
  | "user.profile.manage.any"
  | "transaction.view.any"
  | "teacher.students.view.any";

export interface RolePermissionsData {
  catalog: { key: Permission; label: string }[];
  roles: { role: Role; permissions: Permission[] }[];
}

export interface AuditLogEntry {
  _id: string;
  actorUserId: string;
  action: "role-change" | "role-permissions-change";
  targetId: string;
  previousValue: unknown;
  newValue: unknown;
  createdAt: string;
}

// Mirrors apps/backend/src/modules/ai/aiConversation.model.ts
export interface TutorLessonLink {
  courseId: string;
  sectionId: string;
  chapterId: string;
  chapterTitle: string;
}

export interface TutorMessage {
  _id: string;
  role: "user" | "assistant";
  content: string;
  passageIds: string[];
  rating: "up" | "down" | null;
  createdAt: string;
  // Only set client-side, from the __LINKS__ marker the tutor stream ends
  // with — never persisted under this shape on the backend.
  links?: TutorLessonLink[];
}

export interface TutorConversation {
  _id: string;
  courseId: string;
  messages: TutorMessage[];
  createdAt: string;
  updatedAt: string;
}


