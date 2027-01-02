"use client";

import { useEffect, useRef, useState } from "react";
import { ThumbsUp, ThumbsDown, Send, MessageCircleQuestion } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useListTutorConversationsQuery, useRateTutorMessageMutation, useCreateDiscussionPostMutation } from "@/state/api";
import { streamTutorAnswer } from "@/lib/aiTutor";
import type { TutorLessonLink } from "@/types/type";

type PanelMessage = {
  _id: string; // empty string until the stream finishes and assigns a real one
  role: "user" | "assistant";
  content: string;
  rating: "up" | "down" | null;
  links?: TutorLessonLink[];
  covered?: boolean;
};

interface TutorPanelProps {
  courseId: string;
  chapterId: string;
}

const TutorPanel: React.FC<TutorPanelProps> = ({ courseId, chapterId }) => {
  const { data: conversations } = useListTutorConversationsQuery(courseId);
  const [rateMessage] = useRateTutorMessageMutation();
  const [createDiscussionPost] = useCreateDiscussionPostMutation();

  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<PanelMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const loadedInitialConversation = useRef(false);

  // Pick up the most recent past conversation for this course, once.
  useEffect(() => {
    if (loadedInitialConversation.current || !conversations) return;
    loadedInitialConversation.current = true;
    const latest = conversations[0];
    if (latest) {
      setConversationId(latest._id);
      setMessages(
        latest.messages.map((m) => ({ _id: m._id, role: m.role, content: m.content, rating: m.rating }))
      );
    }
  }, [conversations]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    const question = input.trim();
    if (!question || isStreaming) return;

    setInput("");
    setIsStreaming(true);
    setMessages((prev) => [
      ...prev,
      { _id: "", role: "user", content: question, rating: null },
      { _id: "", role: "assistant", content: "", rating: null },
    ]);

    await streamTutorAnswer(
      { courseId, chapterId, message: question, conversationId },
      {
        onMeta: ({ conversationId: newConversationId, covered }) => {
          setConversationId(newConversationId);
          setMessages((prev) => {
            const next = [...prev];
            next[next.length - 1] = { ...next[next.length - 1], covered };
            return next;
          });
        },
        onTextChunk: (chunk) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            next[next.length - 1] = { ...last, content: last.content + chunk };
            return next;
          });
        },
        onDone: ({ messageId, links }) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            next[next.length - 1] = { ...last, _id: messageId, links };
            return next;
          });
          setIsStreaming(false);
        },
        onError: (message) => {
          toast.error(message);
          setMessages((prev) => prev.slice(0, -1));
          setIsStreaming(false);
        },
      }
    );
  };

  const handleRate = async (index: number, rating: "up" | "down") => {
    const message = messages[index];
    if (!message._id) return;
    setMessages((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], rating };
      return next;
    });
    try {
      await rateMessage({ messageId: message._id, rating }).unwrap();
    } catch {
      toast.error("Couldn't save your rating.");
    }
  };

  const handleAskInstructor = async (question: string) => {
    try {
      await createDiscussionPost({
        courseId,
        title: question.length > 60 ? `${question.slice(0, 60)}…` : question,
        content: question,
      }).unwrap();
      toast.success("Posted to the course discussion.");
    } catch {
      toast.error("Couldn't post to discussions.");
    }
  };

  return (
    <div className="flex h-[480px] flex-col rounded-lg border border-customgreys-darkGrey bg-customgreys-secondarybg">
      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 && (
          <p className="text-sm text-customgreys-dirtyGrey">
            Ask a question about this course — the tutor only answers from what's actually taught here.
          </p>
        )}
        {messages.map((message, index) => (
          <div key={index} className={message.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div
              className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                message.role === "user"
                  ? "bg-primary-700 text-white-100"
                  : "bg-customgreys-darkGrey text-white-50"
              }`}
            >
              <p className="whitespace-pre-wrap">{message.content || (isStreaming && index === messages.length - 1 ? "…" : "")}</p>

              {message.role === "assistant" && (message.links?.length ?? 0) > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {message.links!.map((link) => (
                    <span
                      key={`${link.chapterId}-${link.sectionId}`}
                      className="rounded bg-customgreys-secondarybg px-2 py-1 text-xs text-primary-400"
                    >
                      {link.chapterTitle}
                    </span>
                  ))}
                </div>
              )}

              {message.role === "assistant" && message.covered === false && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  onClick={() => handleAskInstructor(messages[index - 1]?.content ?? message.content)}
                >
                  <MessageCircleQuestion className="mr-1 h-3 w-3" />
                  Ask the instructor
                </Button>
              )}

              {message.role === "assistant" && message._id && (
                <div className="mt-2 flex gap-2">
                  <button
                    aria-label="Good answer"
                    onClick={() => handleRate(index, "up")}
                    className={message.rating === "up" ? "text-primary-400" : "text-customgreys-dirtyGrey"}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    aria-label="Bad answer"
                    onClick={() => handleRate(index, "down")}
                    className={message.rating === "down" ? "text-red-400" : "text-customgreys-dirtyGrey"}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-end gap-2 border-t border-customgreys-darkGrey p-3">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Ask about this course..."
          className="min-h-[40px] resize-none"
          disabled={isStreaming}
        />
        <Button onClick={handleSend} disabled={isStreaming || !input.trim()} size="icon">
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

export default TutorPanel;
