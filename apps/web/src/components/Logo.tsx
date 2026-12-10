const CSS = `
.rf-logo-spark,.rf-logo-anvil,.rf-logo-chip{transform-box:fill-box;transform-origin:center}
.rf-logo-anim .rf-logo-spark{animation:rf-logo-ember 3.2s ease-in-out infinite}
.rf-logo-anim .rf-logo-chip{opacity:0}
@keyframes rf-logo-ember{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.8;transform:scale(.88)}}
@keyframes rf-logo-strike{0%{transform:translateY(0)}30%{transform:translateY(1.4px) scaleY(.95)}100%{transform:translateY(0)}}
@keyframes rf-logo-pop{0%{transform:scale(.6) rotate(0)}45%{transform:scale(1.35) rotate(45deg)}100%{transform:scale(1) rotate(90deg)}}
@keyframes rf-logo-fly-l{0%{opacity:1;transform:translate(0,0)}100%{opacity:0;transform:translate(-5px,-5px)}}
@keyframes rf-logo-fly-r{0%{opacity:1;transform:translate(0,0)}100%{opacity:0;transform:translate(5px,-6px)}}
@media (prefers-reduced-motion:no-preference){
.rf-logo-anim:hover .rf-logo-anvil,.group:hover .rf-logo-anim .rf-logo-anvil{animation:rf-logo-strike .4s ease-out}
.rf-logo-anim:hover .rf-logo-spark,.group:hover .rf-logo-anim .rf-logo-spark{animation:rf-logo-pop .45s cubic-bezier(.2,1.4,.4,1)}
.rf-logo-anim:hover .rf-logo-chip-l,.group:hover .rf-logo-anim .rf-logo-chip-l{animation:rf-logo-fly-l .5s ease-out .1s}
.rf-logo-anim:hover .rf-logo-chip-r,.group:hover .rf-logo-anim .rf-logo-chip-r{animation:rf-logo-fly-r .5s ease-out .1s}
}
@media (prefers-reduced-motion:reduce){.rf-logo-anim *{animation:none!important}}
`;

interface LogoMarkProps {
  className?: string;
  animated?: boolean;
}

/** Anvil struck by a spark on a signal-yellow tile. Ink stays #08090a on both themes. */
export function LogoMark({ className, animated = true }: LogoMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={`${animated ? "rf-logo-anim " : ""}${className ?? ""}`.trim()}
      aria-hidden="true"
      focusable="false"
    >
      {animated ? <style>{CSS}</style> : null}
      <rect width="32" height="32" rx="8" fill="#ffd60a" />
      <g transform="translate(-1.4 .3) scale(1.12)">
        <path
          className="rf-logo-anvil"
          fill="#08090a"
          d="M5 13H26V15.5C26 17 24.5 17.5 23 17.5H19V19.5C19 20.5 20 21.5 21.5 22V25H10.5V22C12 21.5 13 20.5 13 19.5V17.5H11C8 17.5 5.5 15.5 5 13Z"
        />
        <path
          className="rf-logo-spark"
          fill="#08090a"
          d="M16 3L17.4 6.6L21 8L17.4 9.4L16 13L14.6 9.4L11 8L14.6 6.6Z"
        />
        <circle className="rf-logo-chip rf-logo-chip-l" cx="11" cy="6" r="1" fill="#08090a" />
        <circle className="rf-logo-chip rf-logo-chip-r" cx="21.5" cy="5.5" r="1" fill="#08090a" />
      </g>
    </svg>
  );
}
