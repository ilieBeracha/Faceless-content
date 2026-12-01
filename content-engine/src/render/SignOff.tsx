/**
 * The sign-off: the series' fixed closing line (`cta`), which the narrator says after the story's last line, shown as
 * a closing card over the dimmed last picture: the line large in the channel's font, the channel's name under it.
 * The captions stop where it starts, so the line is shown once.
 */
import React, { useRef } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { fontFor } from "./fonts.ts";
import { useQaProbe } from "./qa-probe.ts";
import { clamp, easeOut, safeRect } from "./timeline.ts";
import type { EpisodeProps } from "./types.ts";

export const SignOff: React.FC<{ props: EpisodeProps }> = ({ props }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const ref = useRef<HTMLDivElement>(null);
  const s = props.signoff;
  const t = frame / fps - (s?.start ?? 0);
  const k = easeOut(clamp(t / 0.45));
  useQaProbe(props.qaProbe && Boolean(s) && k > 0.9, ref, "signoff", "text");
  if (!s || t < 0) return null;
  const safe = safeRect(width, height, props.safeArea);
  const font = fontFor(props.brand.font);
  const accent = props.brand.caption_color ?? props.brand.accent_color;
  return (
    <AbsoluteFill style={{ pointerEvents: "none", background: `rgba(14, 10, 9, ${0.62 * k})` }}>
      <div style={{ position: "absolute", left: safe.x, top: safe.y, width: safe.w, height: safe.h, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 28 }}>
        <div
          ref={ref}
          dir={props.direction}
          style={{
            opacity: k,
            transform: `translateY(${(1 - k) * 40}px) scale(${0.92 + 0.08 * k})`,
            fontFamily: font.family,
            fontWeight: font.heavy,
            fontSize: 132,
            lineHeight: 1.12,
            textAlign: "center",
            color: "#ffffff",
            maxWidth: safe.w,
            textShadow: "0 6px 24px rgba(0,0,0,0.6)",
          }}
        >
          {s.text}
        </div>
        <div style={{ width: 160 * easeOut(clamp((t - 0.25) / 0.4)), height: 8, borderRadius: 4, background: accent }} />
        <div dir={props.direction} style={{ opacity: easeOut(clamp((t - 0.4) / 0.4)), fontFamily: font.family, fontWeight: font.heavy, fontSize: 50, color: "#ffffff", letterSpacing: 0.5 }}>
          {s.channel}
        </div>
      </div>
    </AbsoluteFill>
  );
};
