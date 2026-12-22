/**
 * Reads Ollama's streamed chat reply (one JSON object per line).
 * Throws if the reply is cut off, so half a rewrite is never mistaken for a whole one.
 */
export async function readChatStream(body: ReadableStream<Uint8Array>, onText?: (soFar: string) => void): Promise<{content: string; loadDuration: number}> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffered = '', content = '', loadDuration = 0, finished = false;
  const take = (line: string) => {
    if (!line.trim()) return;
    const payload = JSON.parse(line) as {error?: string; done?: boolean; load_duration?: number; message?: {content?: string}};
    if (payload.error) throw new Error(payload.error);
    if (payload.message?.content) { content += payload.message.content; onText?.(content); }
    if (payload.done) { finished = true; loadDuration = Math.max(0, Number(payload.load_duration) || 0); }
  };
  try {
    while (!finished) {
      const chunk = await reader.read();
      buffered += chunk.done ? decoder.decode() : decoder.decode(chunk.value, {stream: true});
      const lines = buffered.split('\n');
      buffered = chunk.done ? '' : lines.pop() ?? '';
      for (const line of lines) take(line);
      if (chunk.done) break;
    }
  } finally { await reader.cancel().catch(() => {}); }
  if (!finished) throw new Error('The writing model stopped before it finished.');
  return {content, loadDuration};
}
