export type RecordProgress = (bytesRead: number) => void;

/**
 * Parse a top-level JSON array incrementally. Only the current array element is
 * buffered, so a large Takeout export never becomes one giant JSON string.
 */
export async function readJsonArray<T>(
  file: File,
  onRecord: (record: T, index: number) => void,
  onProgress?: RecordProgress,
): Promise<number> {
  const reader = file.stream().getReader();
  const decoder = new TextDecoder();
  let bytesRead = 0;
  let arrayStarted = false;
  let arrayEnded = false;
  let inString = false;
  let escaped = false;
  let depth = 0;
  let item = "";
  let itemStarted = false;
  let afterValue = false;
  let afterComma = false;
  let count = 0;

  const emit = () => {
    const value = item.trim();
    if (!value) return;
    if (!value.startsWith("{")) throw new Error("The Takeout array contains a non-object record.");
    let parsed: T;
    try {
      parsed = JSON.parse(value) as T;
    } catch {
      throw new Error("A record in watch-history.json is malformed JSON.");
    }
    onRecord(parsed, count);
    count += 1;
    item = "";
    itemStarted = false;
    afterValue = true;
  };

  const consume = (chunk: string) => {
    for (let i = 0; i < chunk.length; i += 1) {
      const char = chunk[i];
      if (!arrayStarted) {
        if (char === "[") arrayStarted = true;
        else if (!/\s/.test(char ?? "")) throw new Error("Expected a JSON array at the start of the file.");
        continue;
      }
      if (arrayEnded) {
        if (!/\s/.test(char ?? "")) throw new Error("Unexpected content after the JSON array.");
        continue;
      }
      if (!itemStarted) {
        if (/\s/.test(char ?? "")) continue;
        if (char === ",") {
          if (!afterValue) throw new Error("Unexpected comma in the Takeout array.");
          afterValue = false;
          afterComma = true;
          continue;
        }
        if (char === "]") {
          if (afterComma) throw new Error("Trailing comma in the Takeout array.");
          arrayEnded = true;
          continue;
        }
        if (afterValue) throw new Error("Expected a comma between Takeout records.");
        if (char !== "{") throw new Error("Expected each Takeout array entry to be an object.");
        itemStarted = true;
        afterComma = false;
        depth = 1;
        item = "{";
        continue;
      }

      item += char;
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === "{" || char === "[") depth += 1;
      else if (char === "}" || char === "]") depth -= 1;
      if (depth < 0) throw new Error("Unexpected closing bracket in the Takeout array.");
      if (depth === 0) emit();
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytesRead += value.byteLength;
      consume(decoder.decode(value, { stream: true }));
      onProgress?.(bytesRead);
    }
    consume(decoder.decode());
    if (!arrayStarted || !arrayEnded || itemStarted || inString) {
      throw new Error("The JSON array is incomplete or truncated.");
    }
    return count;
  } finally {
    reader.releaseLock();
  }
}
