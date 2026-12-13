import { parseReplay } from "./parse";
import type { WorkerUpdate } from "./review";

const send = (update: WorkerUpdate) => self.postMessage(update);
self.onmessage = async (event: MessageEvent<File>) => {
  try {
    const review = await parseReplay(event.data, (percent) => send({ type: "progress", percent }));
    send({ type: "complete", review });
  } catch (error) {
    const message =
      error instanceof Error &&
      /^(Choose an extracted|This replay is incomplete|No live competitive)/.test(error.message)
        ? error.message
        : "Couldn’t read this replay. Try a complete, extracted CS2 .dem file.";
    send({ type: "error", message });
  }
};
