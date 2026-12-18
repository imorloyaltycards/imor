"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

export type Photo = { src: string; alt: string; pos: string };

/**
 * Sign-in photos: one at a time, crossfading every 5 seconds. Starts on a random photo (chosen on the server).
 * Only the current and next photos are loaded, and nothing loads where the panel is hidden (phones). People who ask for reduced motion get a still photo.
 */
export function PhotoCarousel({
  photos,
  start,
  sizes,
}: {
  photos: Photo[];
  start: number;
  sizes: string;
}) {
  const [idx, setIdx] = useState(start);
  const [loaded, setLoaded] = useState<number[]>([
    start,
    (start + 1) % photos.length,
  ]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      setIdx((i) => {
        const next = (i + 1) % photos.length;
        const after = (next + 1) % photos.length;
        setLoaded((l) => (l.includes(after) ? l : [...l, after]));
        return next;
      });
    }, 5000);
    return () => clearInterval(t);
  }, [photos.length]);

  return (
    <div className="absolute inset-0" aria-roledescription="carousel">
      {loaded.map((i) => (
        <Image
          key={photos[i].src}
          src={photos[i].src}
          alt={i === idx ? photos[i].alt : ""}
          aria-hidden={i !== idx}
          fill
          sizes={sizes}
          className={`object-cover transition-opacity duration-1000 ease-in-out motion-reduce:transition-none ${i === idx ? "opacity-100" : "opacity-0"}`}
          style={{ objectPosition: photos[i].pos }}
        />
      ))}
    </div>
  );
}
