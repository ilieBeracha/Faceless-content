import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { Captions } from "../skills/captions/Captions.tsx";
import { loadEngineFonts } from "./fonts.ts";
import type { EpisodeProps } from "./types.ts";

loadEngineFonts();

/** The captions, stopping where the sign-off starts: its closing card shows that line, so it isn't shown twice. */
export const CaptionsUntilSignOff: React.FC<{ props: EpisodeProps }> = ({ props }) => {
  const s = props.signoff;
  if (!s) return <Captions props={props} />;
  return (
    <Sequence durationInFrames={Math.max(1, Math.round(s.start * props.fps))} name="captions">
      <Captions props={{ ...props, words: props.words.filter((w) => w.start < s.start) }} />
    </Sequence>
  );
};

/**
 * The captions alone, on a transparent background: rendered as PNG frames and laid over the clean render with ffmpeg
 * (render-episode.ts bakeCaptions), so changing how the captions look never decodes or renders the pictures again.
 */
export const CaptionLayer: React.FC<EpisodeProps> = (props) => (
  <AbsoluteFill style={{ direction: props.direction }}>{props.captionsSkill && <CaptionsUntilSignOff props={props} />}</AbsoluteFill>
);
