import { getViewAsCookie } from "@/lib/roles";
import type { TutorLessonLink } from "@/types/type";

// Wire format from apps/backend/src/modules/ai/tutor.controller.ts:
//   __META__:{"conversationId":"...","covered":true}\n
//   <answer text, streamed as it's written by the model>
//   \n\n__LINKS__:{"messageId":"...","links":[...]}
// Everything rides in the body rather than response headers — see that
// file's comment on why (a past CORS-header bug in this app).
type TutorStreamCallbacks = {
  onMeta?: (meta: { conversationId: string; covered: boolean }) => void;
  onTextChunk: (chunk: string) => void;
  onDone: (done: { messageId: string; links: TutorLessonLink[] }) => void;
  onError: (message: string) => void;
};

export const streamTutorAnswer = async (
  args: {
    courseId: string;
    message: string;
    conversationId?: string;
    chapterId?: string;
  },
  callbacks: TutorStreamCallbacks
): Promise<void> => {
  const { courseId, message, conversationId, chapterId } = args;
  const { onMeta, onTextChunk, onDone, onError } = callbacks;

  try {
    const token = await window.Clerk?.session?.getToken();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const viewAsRole = getViewAsCookie();
    if (viewAsRole) headers["X-View-As-Role"] = viewAsRole;

    const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/ai/courses/${courseId}/tutor`, {
      method: "POST",
      headers,
      body: JSON.stringify({ message, conversationId, chapterId }),
    });

    if (!response.ok || !response.body) {
      const data = await response.json().catch(() => null);
      onError(data?.message || "The tutor couldn't answer that right now.");
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let metaParsed = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      if (!metaParsed) {
        const newlineIndex = buffer.indexOf("\n");
        if (newlineIndex === -1) continue; // wait for the rest of the __META__ line
        const metaLine = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        metaParsed = true;
        if (metaLine.startsWith("__META__:")) {
          onMeta?.(JSON.parse(metaLine.slice("__META__:".length)));
        }
        continue;
      }

      // Keep holding back in case this chunk is (the start of) __LINKS__ —
      // flush everything except a small safety tail, same approach the
      // server uses for its own SOURCES: marker.
      const markerIndex = buffer.indexOf("\n\n__LINKS__:");
      if (markerIndex === -1) {
        const safeLength = Math.max(0, buffer.length - 20);
        if (safeLength > 0) {
          onTextChunk(buffer.slice(0, safeLength));
          buffer = buffer.slice(safeLength);
        }
      }
    }

    const markerIndex = buffer.indexOf("\n\n__LINKS__:");
    if (markerIndex === -1) {
      if (buffer) onTextChunk(buffer);
      onDone({ messageId: "", links: [] });
      return;
    }

    if (markerIndex > 0) onTextChunk(buffer.slice(0, markerIndex));
    const donePayload = JSON.parse(buffer.slice(markerIndex + "\n\n__LINKS__:".length));
    onDone(donePayload);
  } catch (error) {
    console.error("Tutor stream failed:", error);
    onError("The tutor is unavailable right now.");
  }
};
