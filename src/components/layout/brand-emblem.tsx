import Image from "next/image";
import { cn } from "@/lib/utils";

export function BrandEmblem({
  size = 44,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full ring-2 ring-[#d8a83e]/75 shadow-[0_0_24px_rgba(216,168,62,0.28)] overflow-hidden bg-[#140a1a]",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <Image
        src="/brand/logo-emblem.png"
        alt="Coach Dr. Venktesh — Spiritual Angel Healer emblem"
        width={size}
        height={size}
        className="h-full w-full object-cover"
        priority
      />
    </div>
  );
}

export function CelestialLotusWatermark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 240"
      fill="none"
      className={cn("pointer-events-none select-none", className)}
    >
      <circle cx="120" cy="120" r="108" stroke="currentColor" strokeWidth="0.8" strokeDasharray="4 6" />
      <circle cx="120" cy="120" r="78" stroke="currentColor" strokeWidth="0.6" />
      <path
        d="M120 34C132 62 132 90 120 120C108 90 108 62 120 34ZM120 206C132 178 132 150 120 120C108 150 108 178 120 206ZM34 120C62 108 90 108 120 120C90 132 62 132 34 120ZM206 120C178 108 150 108 120 120C150 132 178 132 206 120Z"
        stroke="currentColor"
        strokeWidth="0.8"
      />
      <path
        d="M59 59C86 72 104 90 120 120C90 104 72 86 59 59ZM181 181C154 168 136 150 120 120C150 136 168 154 181 181ZM181 59C168 86 150 104 120 120C136 90 154 72 181 59ZM59 181C72 154 90 136 120 120C104 150 86 168 59 181Z"
        stroke="currentColor"
        strokeWidth="0.6"
      />
    </svg>
  );
}
