import { Request, Response } from "express";
import { getAuth } from "@clerk/express";

import Course from "../courses/model";
import { hasFullCourseAccess } from "../../utils/courseAccess";
import { env } from "../../config/envConfig";
import { randomSystemDocIdentity } from "../../utils/systemDocIdentity";
import AiConversation from "./aiConversation.model";
import AiUsage from "./aiUsage.model";
import { searchPassages, isWeakMatch, type PassageMatch } from "./retrieval";
import { SearchRateLimitedError } from "./searchRateLimiter";
import { streamClaude, AiNotConfiguredError, AiBudgetExceededError } from "./provider";
import { buildTutorMessages } from "./tutorPrompt";

const CONVERSATION_TTL_DAYS = 90;
const RECENT_MESSAGE_COUNT = 6;
const MAX_ANSWER_TOKENS = 1024;
// Kept unflushed at the tail of the stream at all times, so the "SOURCES:"
// marker (which the model always writes last) never reaches the client —
// see the write loop in askTutor below.
const STREAM_TAIL_GUARD = 40;

const startOfTodayUtc = (): Date => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};

const getDailyTutorUsageCount = async (userId: string): Promise<number> =>
  AiUsage.countDocuments({ userId, feature: "tutor", date: { $gte: startOfTodayUtc() } });

const loadOrCreateConversation = async (userId: string, courseId: string, conversationId?: string) => {
  if (conversationId) {
    const existing = await AiConversation.findById(conversationId);
    if (existing && existing.userId === userId && existing.courseId === courseId) {
      return existing;
    }
  }
  return AiConversation.create({
    userId,
    courseId,
    messages: [],
    expiresAt: new Date(Date.now() + CONVERSATION_TTL_DAYS * 24 * 60 * 60 * 1000),
    ...randomSystemDocIdentity("ai_conversation"),
  });
};

const findChapterTitle = (course: any, chapterId: string | undefined): string | undefined => {
  if (!chapterId) return undefined;
  for (const section of course.sections || []) {
    const chapter = (section.chapters || []).find((c: any) => c.chapterId === chapterId);
    if (chapter) return chapter.title;
  }
  return undefined;
};

// The one endpoint that answers a learner's question from their own
// course's indexed passages — see ai-tech-spec.md's "Answering" section.
export const askTutor = async (req: Request, res: Response): Promise<void> => {
  try {
    const { courseId } = req.params;
    const { message, conversationId, chapterId } = req.body as {
      message?: string;
      conversationId?: string;
      chapterId?: string;
    };
    const { userId } = getAuth(req);

    if (!userId) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }
    if (!message || !message.trim()) {
      res.status(400).json({ message: "message is required" });
      return;
    }

    const course = await Course.findById(courseId);
    if (!course || course.status !== "Published") {
      res.status(404).json({ message: "Course not found" });
      return;
    }
    if (!(await hasFullCourseAccess(course, req))) {
      res.status(403).json({ message: "Not enrolled in this course" });
      return;
    }

    const dailyCount = await getDailyTutorUsageCount(userId);
    if (dailyCount >= env.AI_TUTOR_DAILY_LIMIT) {
      res.status(429).json({ message: "Daily question limit reached. Try again tomorrow." });
      return;
    }

    let matches: PassageMatch[];
    try {
      matches = await searchPassages(courseId, message);
    } catch (error) {
      if (error instanceof SearchRateLimitedError) {
        res.status(429).json({ message: error.message });
        return;
      }
      throw error;
    }

    const conversation = await loadOrCreateConversation(userId, courseId, conversationId);
    conversation.messages.push({ role: "user", content: message, passageIds: [], rating: null } as any);

    // conversationId/covered ride in the body, not response headers — a
    // cross-origin call only gets headers CORS explicitly exposes (the app
    // already has one bug in its history, X-View-As-Role, from assuming a
    // header would just pass through), and this way the contract is
    // identical whether the frontend hits this directly or through Next's
    // rewrite proxy. The frontend reads the first line, then streams the rest.
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    const writeMeta = (covered: boolean) =>
      res.write(`__META__:${JSON.stringify({ conversationId: conversation._id.toString(), covered })}\n`);

    if (isWeakMatch(matches)) {
      const notCoveredText = "This course doesn't seem to cover that. Want to ask the instructor instead?";
      writeMeta(false);
      conversation.messages.push({ role: "assistant", content: notCoveredText, passageIds: [], rating: null } as any);
      const notCoveredMessageId = conversation.messages[conversation.messages.length - 1]._id;
      await conversation.save();
      res.write(notCoveredText);
      res.write(`\n\n__LINKS__:${JSON.stringify({ messageId: notCoveredMessageId, links: [] })}`);
      res.end();
      return;
    }

    writeMeta(true);

    const recentMessages = conversation.messages
      .slice(-1 - RECENT_MESSAGE_COUNT, -1)
      .map((m: any) => ({ role: m.role, content: m.content }));

    const { system, messages } = buildTutorMessages({
      chapterTitle: findChapterTitle(course, chapterId),
      passages: matches,
      recentMessages,
      question: message,
    });

    let fullText = "";
    let flushedLength = 0;

    const { text } = await streamClaude({
      feature: "tutor",
      userId,
      system,
      messages,
      maxTokens: MAX_ANSWER_TOKENS,
      onTextDelta: (delta) => {
        fullText += delta;
        const safeLength = Math.max(0, fullText.length - STREAM_TAIL_GUARD);
        if (safeLength > flushedLength) {
          res.write(fullText.slice(flushedLength, safeLength));
          flushedLength = safeLength;
        }
      },
    });

    const sourcesMatch = text.match(/\n?SOURCES:\s*([^\n]*)\s*$/i);
    const displayText = sourcesMatch ? text.slice(0, sourcesMatch.index) : text;
    if (displayText.length > flushedLength) {
      res.write(displayText.slice(flushedLength));
    }

    const knownPassageIds = new Set(matches.map((m) => m.passageId));
    const citedIds = sourcesMatch
      ? sourcesMatch[1]
          .split(",")
          .map((s) => s.trim())
          .filter((id) => knownPassageIds.has(id))
      : [];
    const links = matches
      .filter((m) => citedIds.includes(m.passageId))
      .map((m) => ({ courseId: m.courseId, sectionId: m.sectionId, chapterId: m.chapterId, chapterTitle: m.chapterTitle }));

    conversation.messages.push({ role: "assistant", content: displayText.trim(), passageIds: citedIds, rating: null } as any);
    const assistantMessageId = conversation.messages[conversation.messages.length - 1]._id;
    await conversation.save();

    res.write(`\n\n__LINKS__:${JSON.stringify({ messageId: assistantMessageId, links })}`);
    res.end();
  } catch (error) {
    console.error("Tutor request failed:", error);
    if (!res.headersSent) {
      if (error instanceof AiNotConfiguredError) {
        res.status(503).json({ message: "The AI tutor isn't turned on yet." });
        return;
      }
      if (error instanceof AiBudgetExceededError) {
        res.status(429).json({ message: error.message });
        return;
      }
      res.status(500).json({ message: "Tutor request failed" });
      return;
    }
    res.end();
  }
};

export const listConversations = async (req: Request, res: Response): Promise<void> => {
  try {
    const { courseId } = req.params;
    const { userId } = getAuth(req);
    if (!userId) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const conversations = await AiConversation.find({ userId, courseId }).sort({ updatedAt: -1 });
    res.json({
      data: conversations.map((c) => ({
        _id: c._id,
        courseId: c.courseId,
        messages: c.messages,
        createdAt: c.get("createdAt"),
        updatedAt: c.get("updatedAt"),
      })),
    });
  } catch (error) {
    console.error("Failed to list conversations:", error);
    res.status(500).json({ message: "Failed to list conversations" });
  }
};

export const rateMessage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { messageId } = req.params;
    const { rating } = req.body as { rating?: "up" | "down" };
    const { userId } = getAuth(req);

    if (!userId) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }
    if (rating !== "up" && rating !== "down") {
      res.status(400).json({ message: "rating must be 'up' or 'down'" });
      return;
    }

    const conversation = await AiConversation.findOne({ "messages._id": messageId });
    if (!conversation || conversation.userId !== userId) {
      res.status(404).json({ message: "Message not found" });
      return;
    }

    const targetMessage = (conversation.messages as any).id(messageId);
    if (!targetMessage) {
      res.status(404).json({ message: "Message not found" });
      return;
    }

    targetMessage.rating = rating;
    await conversation.save();

    res.json({ message: "Rating saved" });
  } catch (error) {
    console.error("Failed to rate message:", error);
    res.status(500).json({ message: "Failed to rate message" });
  }
};
