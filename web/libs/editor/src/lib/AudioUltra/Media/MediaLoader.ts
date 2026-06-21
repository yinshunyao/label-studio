import { Destructable } from "../Common/Destructable";
import type { Waveform } from "../Waveform";
import { WaveformAudio, type WaveformAudioOptions } from "./WaveformAudio";

export type Options = {
  src: string;
};

type MediaResponse = ArrayBuffer | null;

function resolveMediaUrlForElement(url: string): string {
  const newUrl = new URL(url, /^https?/.exec(url) ? undefined : window.location.href);
  const signedUrlParams = ["X-Goog-Signature", "X-Amz-Signature", "sig"];
  if (!signedUrlParams.some((p) => newUrl.searchParams.has(p))) {
    newUrl.searchParams.set("lsref", "1");
  }
  return newUrl.toString();
}

/** FFmpeg / demuxer reported no audio track (e.g. silent or video-only MP4). */
function isNoAudioStreamError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  if (!msg) return false;
  const lower = msg.toLowerCase();
  return (
    lower.includes("failed to locate audio stream") ||
    lower.includes("av_find_best_stream") ||
    lower.includes("no audio stream") ||
    lower.includes("could not find audio stream")
  );
}

function loadDurationFromVideoUrl(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    const resolvedUrl = resolveMediaUrlForElement(url);
    const done = (fn: () => void) => {
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("error", onErr);
      video.removeAttribute("src");
      video.load();
      fn();
    };
    const onMeta = () => {
      const d = video.duration;
      done(() => {
        if (Number.isFinite(d) && d > 0) resolve(d);
        else reject(new Error("Invalid video duration"));
      });
    };
    const onErr = () => {
      done(() => reject(new Error("Failed to read video metadata")));
    };
    video.addEventListener("loadedmetadata", onMeta, { once: true });
    video.addEventListener("error", onErr, { once: true });
    video.src = resolvedUrl;
  });
}

export class MediaLoader extends Destructable {
  private wf: Waveform;
  private audio?: WaveformAudio | null;
  private loaded = false;
  private options: Options;
  private cancel: () => void;
  private decoderResolve?: () => void;
  private _duration = 0;

  decoderPromise?: Promise<void>;
  loadingProgressType: "determinate" | "indeterminate";

  constructor(wf: Waveform, options: Options) {
    super();
    this.wf = wf;
    this.options = options;
    this.cancel = () => {};
    this.loadingProgressType = "determinate";
  }

  get duration() {
    return this._duration;
  }

  set duration(duration: number) {
    const changed = this._duration !== duration;

    this._duration = duration;

    if (changed) {
      this.wf.invoke("durationChanged", [duration]);
    }
  }

  get sampleRate() {
    return this.audio?.sampleRate || 0;
  }

  reset() {
    this.cancel();
    this.loaded = false;
    this.loadingProgressType = "determinate";
    this.decoderResolve = undefined;
    this.decoderPromise = undefined;
  }

  async decodeAudioData() {
    if (!this.audio || this.isDestroyed) return null;

    return await this.audio.decodeAudioData({
      multiChannel: this.wf.params.splitChannels,
    });
  }

  async load(options: WaveformAudioOptions): Promise<WaveformAudio | null> {
    if (this.isDestroyed || this.loaded) {
      return null;
    }

    // Special handling for "none" decoder - skip all decoding
    if (this.wf.params.decoderType === "none") {
      return await this.loadWithoutDecoding(options);
    }

    // Create this as soon as possible so that we can
    // update the loading progress from the waveform
    this.decoderPromise = new Promise((resolve) => {
      this.decoderResolve = resolve;
    });

    this.createAnalyzer({
      ...options,
      src: this.options.src,
      splitChannels: this.wf.params.splitChannels,
      decoderType: this.wf.params.decoderType,
      playerType: this.wf.params.playerType,
    });

    // If this failed to allocate an audio decoder, we can't continue
    if (!this.audio) {
      throw new Error("MediaLoader: Failed to allocate audio decoder");
    }

    // If there is an existing decoder promise,
    // wait for it to resolve and use the existing
    // audio decoder information
    if (await this.audio.sourceDecoded()) {
      this.duration = this.audio.duration;
      this.decoderResolve?.();
      return this.audio;
    }

    // Get the audio data from the url src
    const req = await this.performRequest(this.options.src).catch((err: any) => {
      console.error("An audio loading error occurred", err);
      return null;
    });

    if (req) {
      try {
        await this.audio.initDecoder(req);

        // Notify the waveform that the audio decoder is ready
        this.decoderResolve?.();

        // The audio instance could be removed if it was destroyed
        // while the decoder was being initialized.
        // If this is the case, we can't continue
        if (!this.audio) return null;

        // Get the duration from the audio file as soon as it is ready
        this.duration = this.audio.duration;

        // Proceed with the rest of the decoding
        await this.decodeAudioData();

        return this.audio ?? null;
      } catch (err: any) {
        if (isNoAudioStreamError(err)) {
          if (this.audio) {
            this.audio.destroy();
            this.audio = null;
          }
          this.cancel();
          this.wf.visualizer.setError("");
          this.decoderResolve?.();
          console.warn(
            "[MediaLoader] No audio track in media; using silent timeline from video metadata",
            this.options.src,
          );
          return await this.loadVideoOnlySilentTimeline(options);
        }

        this.decoderResolve?.();

        this.wf.setError(
          `An error occurred while decoding the audio file. Please select another file or try again. ${err?.message ?? err}`,
        );
        console.error("An audio decoding error occurred", err);
      }
    } else {
      this.decoderResolve?.();
    }

    return null;
  }

  /**
   * Video container with no audio track: timeline + sync via hidden <video>, no waveform samples.
   */
  private async loadVideoOnlySilentTimeline(options: WaveformAudioOptions): Promise<WaveformAudio | null> {
    try {
      const duration = await loadDurationFromVideoUrl(this.options.src);

      this.wf.params.decoderType = "none";
      this.wf.params.playerType = "html5";

      this.createAnalyzer({
        ...options,
        src: this.options.src,
        splitChannels: this.wf.params.splitChannels,
        decoderType: "none",
        playerType: "html5",
        mediaElementKind: "video",
      });

      if (!this.audio) {
        throw new Error("MediaLoader: Failed to create video-backed timeline instance");
      }

      this.duration = duration;
      this.audio.setDurationWithoutDecoding(duration);
      this.loaded = true;
      this.wf.setLoadingProgress(undefined, undefined, true);

      return this.audio;
    } catch (err: any) {
      this.wf.setError(
        `无法加载时间线（无音轨视频）。请确认文件可播放或换用带音频的视频。 ${err?.message ?? err}`,
      );
      console.error("Video-only silent timeline load failed", err);
      return null;
    }
  }

  /**
   * Load audio without decoding for fast loading of large files.
   * Only loads metadata to get duration and basic info.
   */
  private async loadWithoutDecoding(options: WaveformAudioOptions): Promise<WaveformAudio | null> {
    try {
      // Force HTML5 player when decoder is "none"
      const playerType = "html5";

      if (this.wf.params.playerType !== playerType) {
        console.warn(`Decoder "none" requires HTML5 player, switching from "${this.wf.params.playerType}"`);
      }

      // Create a simple HTML5 audio element to get metadata
      const audioElement = new Audio();
      audioElement.preload = "metadata";

      // Wait for metadata to load
      const metadataPromise = new Promise<void>((resolve, reject) => {
        audioElement.addEventListener("loadedmetadata", () => resolve(), {
          once: true,
        });
        audioElement.addEventListener("error", (e) => reject(e), {
          once: true,
        });
      });

      audioElement.src = this.options.src;
      await metadataPromise;

      // Create WaveformAudio instance with minimal setup
      this.createAnalyzer({
        ...options,
        src: this.options.src,
        decoderType: "none",
        playerType,
      });

      if (!this.audio) {
        throw new Error("MediaLoader: Failed to create audio instance");
      }

      // Set duration from HTML5 audio element
      this.duration = audioElement.duration;
      this.audio.setDurationWithoutDecoding(audioElement.duration);

      // Mark as loaded
      this.loaded = true;

      // Resolve decoder promise immediately since there's no decoding
      this.decoderPromise = Promise.resolve();
      this.decoderResolve?.();

      // Complete loading progress
      this.wf.setLoadingProgress(undefined, undefined, true);

      return this.audio;
    } catch (err) {
      this.wf.setError(
        `An error occurred while loading the audio file. Please select another file or try again. ${err.message}`,
      );
      console.error("An audio loading error occurred", err);
      return null;
    }
  }

  destroy() {
    if (this.isDestroyed) return;

    super.destroy();
    this.reset();

    if (this.audio) {
      this.audio.destroy();
      this.audio = null;
    }
  }

  private async performRequest(url: string): Promise<MediaResponse> {
    const xhr = new XMLHttpRequest();

    this.cancel = () => {
      xhr?.abort();
      this.cancel = () => {};
    };

    return new Promise<MediaResponse>((resolve, reject) => {
      xhr.responseType = "arraybuffer";

      const errorHandler = () => {
        const error = new Error(`HTTP error status: ${xhr.status}`);

        error.name = "HTTPError";

        this.wf.setError(`HTTP error status: ${xhr.status}`, error);
        reject(xhr);
      };

      xhr.addEventListener("progress", (e) => {
        if (e.lengthComputable) {
          this.loadingProgressType = "determinate";
          this.wf.setLoadingProgress(e.loaded, e.total);
        } else {
          this.loadingProgressType = "indeterminate";
          this.wf.setLoadingProgress(e.loaded, -1);
        }
      });

      xhr.addEventListener("load", async () => {
        this.wf.setLoadingProgress(undefined, undefined, true);
        resolve(xhr.response);
      });

      xhr.addEventListener("error", () => {
        errorHandler();
      });

      xhr.addEventListener("readystatechange", () => {
        if (xhr.readyState === 4 && xhr.status >= 400 && xhr.status !== 0) {
          errorHandler();
        }
      });

      // Handle relative urls, by converting them to absolute so any query params can be preserved
      const newUrl = new URL(url, /^https?/.exec(url) ? undefined : window.location.href);

      const signedUrlParams = [
        "X-Goog-Signature", // Google Cloud Storage
        "X-Amz-Signature", // S3|Minio|DigitalOcean|Backblaze
        "sig", // Azure
      ];

      // If the url is signed, we need to preserve the query params otherwise the signature will be invalid
      if (!signedUrlParams.some((p) => newUrl.searchParams.has(p))) {
        // Arbitrary setting of query param to stop caching from reusing any media requests which may have less headers
        // cached than this request. This is to prevent a CORS error when the headers are different between partial
        // content and full content requests.
        newUrl.searchParams.set("lsref", "1");
      }

      xhr.open("GET", newUrl.toString(), true);
      xhr.send();
    });
  }

  private createAnalyzer(options: WaveformAudioOptions): WaveformAudio {
    if (this.audio) return this.audio;

    this.audio = new WaveformAudio(options);

    this.audio.on("decodingProgress", (chunk, total) => {
      this.wf.setDecodingProgress(chunk, total);
    });

    return this.audio;
  }
}
