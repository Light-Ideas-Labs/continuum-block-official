import express, { Router } from "express";
import { requireAuth } from "@clerk/express";

import { askTutor, listConversations, rateMessage } from "../../modules/ai/tutor.controller";

const router: Router = express.Router();

// Access itself is course-scoped (enrolled/owner/admin), checked inside the
// controller via hasFullCourseAccess — not a role/permission gate, so no
// requirePermission() here, just requireAuth().
router.post("/courses/:courseId/tutor", requireAuth(), askTutor);
router.get("/courses/:courseId/conversations", requireAuth(), listConversations);
router.put("/messages/:messageId/rating", requireAuth(), rateMessage);

export default router;
