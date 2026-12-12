import { useEffect, useRef } from "react";

/**
 * The space around a whole camera picture: the same picture, very small, stretched and blurred.
 * Redrawn a few times a second so it costs next to nothing beside the tracking.
 */
export function SideBlur({ video, mirror }: { video: { current: HTMLVideoElement | null }; mirror: boolean }) {
  const small = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const draw = () => {
      const v = video.current;
      const c = small.current;
      if (!v || !c || !v.videoWidth) return;
      c.width = 48;
      c.height = Math.round((48 * v.videoHeight) / v.videoWidth);
      c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
    };
    draw();
    const id = setInterval(draw, 150);
    return () => clearInterval(id);
  }, [video]);
  return <canvas ref={small} aria-hidden className="absolute inset-0 size-full object-cover blur-2xl brightness-75" style={{ transform: `scale(${mirror ? -1.15 : 1.15}, 1.15)` }} />;
}
