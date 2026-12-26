import React, { useEffect, useRef, useState } from 'react';

const VIDEO_EXT_REGEX = /\.(mp4|webm|ogg|ogv|mov|m4v)(\?.*|#.*)?$/i;

export function isVideoMediaUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:video/')) return true;
  if (VIDEO_EXT_REGEX.test(trimmed)) return true;
  return false;
}

export interface VideoUploadResult {
  url: string;
  mode: 'data_url' | 'object_url';
  sizeMb: number;
  fileName: string;
}

/**
 * Reads an uploaded video file into a playable URL.
 * - Small videos (<= 1.8 MB): stored as Base64 data URL so they persist cleanly in localStorage.
 * - Larger videos (1.8 MB - 30 MB): loaded via Object URL for instant smooth playback without
 *   exceeding browser localStorage quota.
 */
export function readVideoFileAsMediaUrl(file: File): Promise<VideoUploadResult> {
  return new Promise((resolve, reject) => {
    const isVideoMime = file.type.startsWith('video/');
    const isVideoName = VIDEO_EXT_REGEX.test(file.name);
    if (!isVideoMime && !isVideoName) {
      reject(new Error('Please select a valid video file (MP4, WebM, MOV, or OGG).'));
      return;
    }

    const sizeMb = Number((file.size / (1024 * 1024)).toFixed(2));
    if (file.size > 30 * 1024 * 1024) {
      reject(new Error('Video file must be under 30 MB. For larger videos, paste a hosted MP4/WebM URL.'));
      return;
    }

    if (file.size <= 1.8 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve({
            url: reader.result,
            mode: 'data_url',
            sizeMb,
            fileName: file.name,
          });
        } else {
          reject(new Error('Could not read video file.'));
        }
      };
      reader.onerror = () => reject(new Error('Failed to read video file.'));
      reader.readAsDataURL(file);
    } else {
      const objectUrl = URL.createObjectURL(file);
      resolve({
        url: objectUrl,
        mode: 'object_url',
        sizeMb,
        fileName: file.name,
      });
    }
  });
}

export interface AutoplaySilentVideoProps {
  src: string;
  poster?: string;
  alt?: string;
  className?: string;
  /** Plays forward to the end, smoothly reverses back to the start, and repeats endlessly. */
  boomerang?: boolean;
}

/**
 * Control-free, continuously looping, muted autoplay video.
 * - Never renders play, pause, forward, rewind, seekbar, audio, or stop buttons.
 * - Supports optional boomerang (forward <-> reverse) endless loop for product reels.
 * - Uses pointer-events-none so clicking anywhere on the video passes directly
 *   to the parent card or gallery container.
 * - Falls back gracefully to the poster image if the video source fails.
 */
export const AutoplaySilentVideo: React.FC<AutoplaySilentVideoProps> = ({
  src,
  poster,
  alt = 'Product Video',
  className = 'w-full h-full object-cover',
  boomerang = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const reversingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
    reversingRef.current = false;
    const el = videoRef.current;
    if (!el) return;

    const cancelRaf = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    el.muted = true;
    el.defaultMuted = true;
    el.volume = 0;
    el.loop = !boomerang;

    const startForward = () => {
      cancelRaf();
      reversingRef.current = false;
      el.muted = true;
      el.volume = 0;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Ignore browser autoplay rejection if tab is backgrounded
        });
      }
    };

    const stepReverse = (ts: number) => {
      if (!reversingRef.current) return;
      const prev = lastTsRef.current || ts;
      lastTsRef.current = ts;
      const dt = Math.min(0.05, Math.max(0.016, (ts - prev) / 1000));

      if (!el.seeking) {
        const nextTime = el.currentTime - dt;
        if (nextTime <= 0.04) {
          el.currentTime = 0;
          startForward();
          return;
        }
        el.currentTime = nextTime;
      }
      rafRef.current = requestAnimationFrame(stepReverse);
    };

    const startReverse = () => {
      if (reversingRef.current) return;
      if (!Number.isFinite(el.duration) || el.duration <= 0.15) {
        el.currentTime = 0;
        startForward();
        return;
      }
      reversingRef.current = true;
      el.pause();
      lastTsRef.current = performance.now();
      rafRef.current = requestAnimationFrame(stepReverse);
    };

    const handleTimeUpdate = () => {
      if (!boomerang || reversingRef.current) return;
      if (Number.isFinite(el.duration) && el.duration > 0.25 && el.currentTime >= el.duration - 0.08) {
        startReverse();
      }
    };

    const handleEnded = () => {
      if (!boomerang) return;
      startReverse();
    };

    if (boomerang) {
      el.addEventListener('timeupdate', handleTimeUpdate);
      el.addEventListener('ended', handleEnded);
    }

    startForward();

    return () => {
      cancelRaf();
      reversingRef.current = false;
      if (boomerang) {
        el.removeEventListener('timeupdate', handleTimeUpdate);
        el.removeEventListener('ended', handleEnded);
      }
    };
  }, [src, boomerang]);

  if (hasError && poster) {
    return (
      <img
        src={poster}
        alt={alt}
        className={`${className} pointer-events-none select-none`}
      />
    );
  }

  return (
    <video
      ref={videoRef}
      src={src}
      poster={poster}
      autoPlay
      loop={!boomerang}
      muted
      playsInline
      controls={false}
      disablePictureInPicture
      disableRemotePlayback
      controlsList="nodownload noplaybackrate noremoteplayback nofullscreen"
      preload="auto"
      aria-label={alt}
      tabIndex={-1}
      onContextMenu={(e) => e.preventDefault()}
      onPause={(e) => {
        if (reversingRef.current) return;
        const target = e.currentTarget;
        if (!target.ended) {
          target.play().catch(() => {});
        }
      }}
      onError={() => setHasError(true)}
      className={`${className} pointer-events-none select-none`}
    />
  );
};
