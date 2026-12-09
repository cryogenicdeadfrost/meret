import { analyseTakeout } from "./analysis";
import type { ImportScope } from "../types/takeout";

type WorkerRequest = { readonly file: File; readonly scope: ImportScope };
self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  try {
    const summary = await analyseTakeout(event.data.file, event.data.scope, (bytesRead, totalBytes, records) => {
      self.postMessage({ type: "progress", bytesRead, totalBytes, records });
    });
    self.postMessage({ type: "complete", summary });
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : "Import failed for an unknown reason.",
    });
  }
};
