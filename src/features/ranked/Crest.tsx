import { useId } from "react";
import { colors } from "./colors";
export function Crest({ tier }: { tier: number }) {
  const id = useId();
  return (
    <svg aria-hidden="true" viewBox="0 0 240 190" className="rk-crest" color={colors[tier]}>
      <defs>
        <linearGradient id={id} x2="0.3" y2="1">
          <stop stopColor="white" />
          <stop offset=".38" stopColor="currentColor" />
          <stop offset=".6" stopColor="#172839" />
          <stop offset="1" stopColor="currentColor" />
        </linearGradient>
      </defs>
      {[1, -1].map((d) => (
        <g key={d} transform={d === 1 ? "" : "translate(240 0) scale(-1 1)"} fill={"url(#" + id + ")"}>
          <path d="M85 69L5 32 24 69 90 101ZM26 80L88 108 98 131 47 111ZM52 122L102 140 109 158 72 144" />
          {tier >= 2 && <path d="M73 51L31 14 43 41Z" />}
          {tier >= 3 && <path d="M99 45L73 3 74 33Z" />}
        </g>
      ))}
      <path
        d="M120 12L189 62 171 133 120 181 69 133 51 62Z"
        fill={"url(#" + id + ")"}
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="M120 25L177 67 161 127 120 165 79 127 63 67Z" fill="#071725" />
      <path d="M120 35L168 70 120 147 72 70Z" fill="currentColor" />
      <path d="M120 35L120 147 72 70Z" fill="#fff" opacity=".42" />
      <path d="M72 70H168L120 147Z" fill="#041322" opacity=".36" />
      <path d="M120 50L149 85 120 122 91 85Z" fill="#061522" />
      <text x="120" y="93" fill="white" fontSize="22" textAnchor="middle" fontWeight="900">
        {["I", "II", "III", "IV", "V"][tier]}
      </text>
      {tier === 4 && (
        <path fill="currentColor" d="M120 0L125 13 140 14 128 23 132 38 120 29 108 38 112 23 100 14 115 13Z" />
      )}
    </svg>
  );
}
