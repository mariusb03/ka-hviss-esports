// Render locally, using a centered crop on vertical exports.
export async function renderClips(
  sources: string[],
  vertical: boolean,
  signal: AbortSignal,
  update: (s: string) => void,
  edit: {
    start?: number;
    end?: number;
    slow?: boolean;
    repeat?: boolean;
    labels?: string[];
    slides?: { value: string; label: string }[];
  } = {},
) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream)
    throw Error("This browser cannot export video. Try desktop Chrome.");
  const canvas = document.createElement("canvas");
  canvas.width = vertical ? 720 : 1280;
  canvas.height = vertical ? 1280 : 720;
  const ctx = canvas.getContext("2d")!;
  const stream = canvas.captureStream(30);
  const video = document.createElement("video");
  video.playsInline = true;
  const audio = new AudioContext();
  const output = audio.createMediaStreamDestination();
  audio.createMediaElementSource(video).connect(output);
  stream.addTrack(output.stream.getAudioTracks()[0]);
  const chunks: Blob[] = [];
  let raf = 0;
  try {
    await audio.resume();
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm", videoBitsPerSecond: 5000000 });
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    let caption = "";
    for (const slide of edit.slides ?? []) {
      signal.throwIfAborted();
      if (recorder.state === "inactive") recorder.start(1000);
      for (let f = 0; f < 40; f++) {
        signal.throwIfAborted();
        ctx.fillStyle = "#071923";
        ctx.fillRect(0, 0, 1280, 720);
        ctx.fillStyle = "#76e6ff";
        ctx.font = "bold 36px sans-serif";
        ctx.fillText("NUPIX    /    " + slide.label, 72, 300, 1120);
        ctx.fillRect(72, 490, (1120 * f) / 39, 5);
        ctx.fillStyle = "white";
        ctx.font = "bold 80px sans-serif";
        ctx.fillText(slide.value, 72, 420, 1120);
        await new Promise((r) => setTimeout(r, 50));
      }
    }
    if (recorder.state === "recording" && sources.length) recorder.pause();
    let cut: (() => void) | undefined;
    const draw = () => {
      if (edit.end && video.currentTime >= edit.end) {
        cut?.();
        return;
      }
      if (vertical) {
        ctx.fillStyle = "#071923";
        ctx.fillRect(0, 0, 720, 1280);
        ctx.fillStyle = "#9deffa";
        ctx.font = "bold 44px sans-serif";
        ctx.fillText("NUPIX", 30, 215);
        const w = (720 * video.videoWidth) / video.videoHeight;
        ctx.drawImage(video, (720 - w) / 2, 280, w, 720);
        ctx.font = "24px sans-serif";
        ctx.fillText("nupix.vercel.app", 30, 1070);
      } else ctx.drawImage(video, 0, 0, 1280, 720);
      if (caption) {
        ctx.fillStyle = "#06141ee6";
        ctx.fillRect(25, 620, canvas.width - 50, 68);
        ctx.fillStyle = "white";
        ctx.font = "bold 28px sans-serif";
        ctx.fillText(caption, 48, 665, canvas.width - 96);
      }
      raf = requestAnimationFrame(draw);
    };
    const queue = sources.flatMap((src, i) =>
      (edit.repeat ? [false, true] : [false]).map((replay) => ({ src, i, replay })),
    );
    for (const [index, { src, i, replay }] of queue.entries()) {
      caption = (replay ? "REPLAY   /   " : "") + (edit.labels?.[i] ?? "");
      signal.throwIfAborted();
      update("Rendering " + (i + 1) + " / " + sources.length + " · keep this tab visible");
      video.src = src;
      video.playbackRate = replay || edit.slow ? 0.5 : 1;
      await new Promise<void>((resolve, reject) => {
        const stop = () => reject(Error("Cancelled"));
        signal.addEventListener("abort", stop, { once: true });
        recorder.onerror = () => reject(Error("Video encoding failed"));
        video.onerror = () => reject(Error("Could not read the clip"));
        const finish = () => {
          video.pause();
          signal.removeEventListener("abort", stop);
          resolve();
        };
        video.onplaying = () => {
          if (recorder.state === "inactive") recorder.start(1000);
          else if (recorder.state === "paused") recorder.resume();
          cancelAnimationFrame(raf);
          draw();
        };
        cut = finish;
        video.onended = finish;
        video.ontimeupdate = () => {
          if (edit.end && video.currentTime >= edit.end) finish();
        };
        video.onloadedmetadata = () => {
          const start = edit.start ?? 0;
          if (start < 0 || start >= video.duration || (edit.end && edit.end <= start))
            return reject(Error("Check trim times against the clip duration"));
          video.currentTime = start;
          video.play().catch(reject);
        };
        video.load();
      });
      cancelAnimationFrame(raf);
      if (index < queue.length - 1) recorder.pause();
    }
    await new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(Error("Export failed"));
      recorder.stop();
    });
    if (!chunks.length) throw Error("No video frames recorded");
    const url = URL.createObjectURL(new Blob(chunks, { type: "video/webm" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = vertical ? "Nupix-vertical.webm" : "Nupix-montage.webm";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } finally {
    cancelAnimationFrame(raf);
    video.pause();
    video.removeAttribute("src");
    video.load();
    stream.getTracks().forEach((t) => t.stop());
    await audio.close();
  }
}
