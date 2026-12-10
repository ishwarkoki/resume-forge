import { Circle, Line, Path, Rect, Svg } from "@react-pdf/renderer";
import type { SocialKind } from "./social.ts";

/**
 * Simple line marks drawn here (no icon font, no images), so the PDF stays tiny and its text stays
 * real. They sit next to the username, which carries the meaning.
 */
export function SocialIcon({
  kind,
  size,
  color,
}: {
  kind: SocialKind;
  size: number;
  color: string;
}) {
  const stroke = {
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  return (
    <Svg viewBox="0 0 24 24" width={size} height={size}>
      {kind === "linkedin" && (
        <>
          <Rect x={3} y={3} width={18} height={18} rx={3} fill="none" {...stroke} />
          <Line x1={8} y1={10.5} x2={8} y2={16.5} {...stroke} />
          <Circle cx={8} cy={7.4} r={0.6} fill={color} {...stroke} />
          <Path
            d="M12.5 16.5v-6M12.5 13c0-1.7 1-2.6 2.4-2.6s2.1 1 2.1 2.6v3.5"
            fill="none"
            {...stroke}
          />
        </>
      )}
      {kind === "github" && (
        <>
          <Circle cx={12} cy={12} r={9.5} fill="none" {...stroke} />
          <Line x1={9} y1={7.5} x2={9} y2={16.5} {...stroke} />
          <Circle cx={15} cy={9.5} r={1.8} fill="none" {...stroke} />
          <Path d="M15 11.3c0 2.3-2.4 3.2-6 3.7" fill="none" {...stroke} />
        </>
      )}
      {kind === "x" && (
        <>
          <Line x1={5} y1={4.5} x2={19} y2={19.5} {...stroke} />
          <Line x1={19} y1={4.5} x2={5} y2={19.5} {...stroke} />
        </>
      )}
      {kind === "web" && (
        <>
          <Circle cx={12} cy={12} r={9.5} fill="none" {...stroke} />
          <Line x1={2.5} y1={12} x2={21.5} y2={12} {...stroke} />
          <Path
            d="M12 2.5c2.6 2.6 3.8 5.8 3.8 9.5s-1.2 6.9-3.8 9.5c-2.6-2.6-3.8-5.8-3.8-9.5S9.4 5.1 12 2.5z"
            fill="none"
            {...stroke}
          />
        </>
      )}
    </Svg>
  );
}
