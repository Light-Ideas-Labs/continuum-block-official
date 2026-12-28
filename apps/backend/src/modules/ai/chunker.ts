// Chapter `content` is plain text with no Markdown/HTML structure (see
// planning/code-state.md §5.2), so this splits on paragraph breaks instead
// of the spec's original "by heading" plan, greedily packing paragraphs
// into ~300-500 word passages. A single paragraph longer than the max gets
// split on sentence boundaries so one wall of text doesn't become one
// oversized passage.
const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length;

const splitLongParagraph = (paragraph: string, targetMax: number): string[] => {
  const sentences = paragraph.match(/[^.!?]+[.!?]+(\s+|$)/g) || [paragraph];
  const chunks: string[] = [];
  let current: string[] = [];
  let currentWords = 0;

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    const words = wordCount(trimmed);
    if (currentWords + words > targetMax && current.length) {
      chunks.push(current.join(" "));
      current = [];
      currentWords = 0;
    }
    current.push(trimmed);
    currentWords += words;
  }
  if (current.length) chunks.push(current.join(" "));
  return chunks;
};

export const splitIntoPassages = (
  content: string,
  targetMin = 300,
  targetMax = 500
): string[] => {
  const paragraphs = content
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const passages: string[] = [];
  let current: string[] = [];
  let currentWords = 0;

  const flush = () => {
    if (current.length) {
      passages.push(current.join("\n\n"));
      current = [];
      currentWords = 0;
    }
  };

  for (const paragraph of paragraphs) {
    const words = wordCount(paragraph);

    if (words > targetMax) {
      flush();
      passages.push(...splitLongParagraph(paragraph, targetMax));
      continue;
    }

    if (currentWords >= targetMin && currentWords + words > targetMax) {
      flush();
    }
    current.push(paragraph);
    currentWords += words;
  }
  flush();

  return passages;
};
