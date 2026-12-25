import { mediaKind, mediaLabel, tileHue, type MediaKind } from "../lib/format";

/** A simple illustration for each kind of file, drawn in white on the tile's color. */
function Icon({ kind, size }: { kind: MediaKind; size: number }) {
  const common = { width: size, height: size, viewBox: "0 0 64 64", fill: "none", stroke: "currentColor", strokeWidth: 4, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
  switch (kind) {
    case "audio":
      return (
        <svg {...common}>
          {[8, 16, 24, 32, 40, 48, 56].map((x, index) => {
            const half = [8, 18, 28, 14, 24, 12, 6][index] as number;
            return <line key={x} x1={x} x2={x} y1={32 - half} y2={32 + half} />;
          })}
        </svg>
      );
    case "video":
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="26" />
          <polygon points="26,20 26,44 46,32" fill="currentColor" />
        </svg>
      );
    case "archive":
      return (
        <svg {...common}>
          <rect x="8" y="22" width="48" height="32" rx="3" />
          <path d="M8 22 L16 10 H48 L56 22" />
          <line x1="26" y1="32" x2="38" y2="32" />
        </svg>
      );
    case "document":
      return (
        <svg {...common}>
          <path d="M16 6 H40 L52 18 V58 H16 Z" />
          <path d="M40 6 V18 H52" />
          <line x1="24" y1="32" x2="44" y2="32" />
          <line x1="24" y1="42" x2="44" y2="42" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect x="10" y="10" width="44" height="44" rx="6" />
          <circle cx="24" cy="26" r="5" />
          <path d="M10 46 L26 32 L38 42 L46 36 L54 44" />
        </svg>
      );
  }
}

/**
 * Stands in for a picture when a listing is a sound, video or other file with nothing to preview. The color comes from
 * the title, so neighbouring tiles look different.
 */
export function MediaTile({ mime, title, size = "card" }: { mime: string; title: string; size?: "mini" | "card" | "large" }) {
  const hue = tileHue(title);
  const style = { background: `linear-gradient(135deg, hsl(${hue} 55% 26%), hsl(${(hue + 45) % 360} 60% 40%))` };
  return (
    <span className={`media-tile ${size}`} style={style} role="img" aria-label={mediaLabel(mime)}>
      <Icon kind={mediaKind(mime)} size={size === "mini" ? 30 : size === "large" ? 84 : 56} />
      {size === "mini" ? null : <span className="media-label">{mediaLabel(mime)}</span>}
    </span>
  );
}
