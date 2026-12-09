export type RecordProgress = (bytesRead: number) => void;

class JsonArrayScanner<T> {
  private arrayStarted = false;
  private arrayEnded = false;
  private inString = false;
  private escaped = false;
  private depth = 0;
  private item = "";
  private itemStarted = false;
  private afterValue = false;
  private afterComma = false;
  private count = 0;

  constructor(private readonly onRecord: (record: T, index: number) => void) {}

  consume(chunk: string): void {
    for (let index = 0; index < chunk.length; index += 1) this.consumeCharacter(chunk[index] ?? "");
  }

  finish(): number {
    if (!this.arrayStarted || !this.arrayEnded || this.itemStarted || this.inString) {
      throw new Error("The JSON array is incomplete or truncated.");
    }
    return this.count;
  }

  private consumeCharacter(char: string): void {
    if (!this.arrayStarted) {
      this.consumePrefix(char);
      return;
    }
    if (this.arrayEnded) {
      if (!/\s/.test(char)) throw new Error("Unexpected content after the JSON array.");
      return;
    }
    if (this.itemStarted) this.consumeItem(char);
    else this.consumeSeparator(char);
  }

  private consumePrefix(char: string): void {
    if (char === "[") this.arrayStarted = true;
    else if (!/\s/.test(char)) throw new Error("Expected a JSON array at the start of the file.");
  }

  private consumeSeparator(char: string): void {
    if (/\s/.test(char)) return;
    if (char === ",") {
      if (!this.afterValue) throw new Error("Unexpected comma in the Takeout array.");
      this.afterValue = false;
      this.afterComma = true;
      return;
    }
    if (char === "]") {
      if (this.afterComma) throw new Error("Trailing comma in the Takeout array.");
      this.arrayEnded = true;
      return;
    }
    if (this.afterValue) throw new Error("Expected a comma between Takeout records.");
    if (char !== "{") throw new Error("Expected each Takeout array entry to be an object.");
    this.itemStarted = true;
    this.afterComma = false;
    this.depth = 1;
    this.item = "{";
  }

  private consumeItem(char: string): void {
    this.item += char;
    if (this.inString) {
      this.consumeStringCharacter(char);
      return;
    }
    if (char === '"') this.inString = true;
    else if (char === "{" || char === "[") this.depth += 1;
    else if (char === "}" || char === "]") this.depth -= 1;
    if (this.depth < 0) throw new Error("Unexpected closing bracket in the Takeout array.");
    if (this.depth === 0) this.emit();
  }

  private consumeStringCharacter(char: string): void {
    if (this.escaped) this.escaped = false;
    else if (char === "\\") this.escaped = true;
    else if (char === '"') this.inString = false;
  }

  private emit(): void {
    const value = this.item.trim();
    let parsed: T;
    try {
      parsed = JSON.parse(value) as T;
    } catch {
      throw new Error("A record in watch-history.json is malformed JSON.");
    }
    this.onRecord(parsed, this.count);
    this.count += 1;
    this.item = "";
    this.itemStarted = false;
    this.afterValue = true;
  }
}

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
  const scanner = new JsonArrayScanner<T>(onRecord);
  let bytesRead = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytesRead += value.byteLength;
      scanner.consume(decoder.decode(value, { stream: true }));
      onProgress?.(bytesRead);
    }
    scanner.consume(decoder.decode());
    return scanner.finish();
  } finally {
    reader.releaseLock();
  }
}
