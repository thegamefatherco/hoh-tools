import { ImageZoom } from "fumadocs-ui/components/image-zoom";

export interface ScreenshotZoomProps {
  alt: string;
  height: number;
  src: string;
  width: number;
}

/** A screenshot at the width of the text, shown in full when clicked. */
export const ScreenshotZoom = (props: ScreenshotZoomProps) => (
  <ImageZoom {...props} className="rounded-lg border" loading="lazy" />
);
