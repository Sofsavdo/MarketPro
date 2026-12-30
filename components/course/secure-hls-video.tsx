"use client";
import { useEffect, useRef, useState } from "react";
import { BrandWatermark, VideoWatermark } from "@/components/course/video-watermark";

export function SecureHlsVideo({ url, watermark, onEnded }: {
  url: string; watermark?: string; onEnded?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressed = useRef(false);
  const endedRef = useRef(onEnded);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { endedRef.current = onEnded; }, [onEnded]);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let disposed = false;
    let destroy: (() => void) | undefined;
    progressed.current = false;
    setError(false);
    void (async () => {
      try {
        const { default: Hls } = await import("hls.js");
        if (disposed) return;
        if (Hls.isSupported()) {
          const hls = new Hls({ maxBufferLength: 30 });
          destroy = () => hls.destroy();
          hls.on(Hls.Events.ERROR, (_event, data) => { if (data.fatal) setError(true); });
          hls.loadSource(url);
          hls.attachMedia(video);
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = url;
        } else setError(true);
      } catch { if (!disposed) setError(true); }
    })();
    return () => { disposed = true; destroy?.(); video.removeAttribute("src"); video.load(); };
  }, [url, attempt]);
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-black">
      <video ref={videoRef} controls playsInline preload="metadata" controlsList="nodownload nofullscreen"
        disablePictureInPicture className="aspect-video w-full"
        onTimeUpdate={e => { if (e.currentTarget.currentTime > 0) progressed.current = true; }}
        onEnded={() => { if (progressed.current) endedRef.current?.(); }}
        onError={() => setError(true)} />
      {!error && <><BrandWatermark />{watermark && <VideoWatermark text={watermark} />}</>}
      {error && <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950 text-sm text-slate-200">
        Video ochilmadi.
        <button type="button" className="rounded-lg bg-amber-400 px-4 py-2 text-slate-950"
          onClick={() => { setError(false); setAttempt(a => a + 1); }}>Qayta urinish</button>
      </div>}
    </div>
  );
}
