/**
 * Converts a video to WebM in the browser by replaying it into MediaRecorder.
 * It takes as long as the video lasts, so it suits short clips. Servers on
 * Vercel cannot transcode video, which is why this runs on the client.
 */

/** Keep the result under the 4 MB upload limit, with some headroom. */
const TARGET_BYTES = 3.6 * 1024 * 1024;
const MAX_BITS_PER_SECOND = 2_500_000;
const MIN_BITS_PER_SECOND = 250_000;
const AUDIO_BITS_PER_SECOND = 96_000;
const CODECS = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];

export type VideoConversionError = "unsupported" | "too_long" | "failed";

export class VideoConversionFailure extends Error {
  constructor(readonly code: VideoConversionError) {
    super(`Video conversion failed: ${code}`);
    this.name = "VideoConversionFailure";
  }
}

type CapturableVideo = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

function pickMimeType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  return CODECS.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
}

export function canConvertToWebm(): boolean {
  return pickMimeType() !== null;
}

function loadVideo(url: string): Promise<CapturableVideo> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video") as CapturableVideo;
    video.preload = "auto";
    video.playsInline = true;
    video.muted = true;
    video.src = url;
    video.onloadedmetadata = () => resolve(video);
    video.onerror = () => reject(new VideoConversionFailure("failed"));
  });
}

export async function convertToWebm(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<File> {
  if (file.type === "video/webm") return file;
  const mimeType = pickMimeType();
  if (!mimeType) throw new VideoConversionFailure("unsupported");

  const url = URL.createObjectURL(file);
  try {
    const video = await loadVideo(url);
    const capture = video.captureStream ?? video.mozCaptureStream;
    if (!capture) throw new VideoConversionFailure("unsupported");

    const seconds = Math.max(video.duration, 1);
    const bitsPerSecond = Math.min(
      MAX_BITS_PER_SECOND,
      Math.floor((TARGET_BYTES * 8) / seconds) - AUDIO_BITS_PER_SECOND,
    );
    if (bitsPerSecond < MIN_BITS_PER_SECOND) throw new VideoConversionFailure("too_long");

    const recorder = new MediaRecorder(capture.call(video), {
      mimeType,
      videoBitsPerSecond: bitsPerSecond,
      audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    video.ontimeupdate = () => onProgress?.(Math.min(video.currentTime / seconds, 1));

    const finished = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    video.onended = () => recorder.stop();
    recorder.start(1000);
    await video.play();
    await finished;
    onProgress?.(1);

    const name = `${file.name.replace(/\.[^.]+$/, "") || "video"}.webm`;
    return new File(chunks, name, { type: "video/webm" });
  } catch (error: unknown) {
    if (error instanceof VideoConversionFailure) throw error;
    throw new VideoConversionFailure("failed");
  } finally {
    URL.revokeObjectURL(url);
  }
}
