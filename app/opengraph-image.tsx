import { ImageResponse } from "next/og";

export const alt = "songi: a visual builder for multi-agent AI workflows";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#0E0E10",
          color: "#F5F0E6",
        }}
      >
        <svg width="180" height="180" viewBox="0 0 64 64">
          <circle cx="32" cy="32" r="30" fill="#FFE14D" />
          <circle cx="22" cy="26" r="5" fill="#0E0E10" />
          <circle cx="42" cy="26" r="5" fill="#0E0E10" />
          <path
            d="M20 40 Q32 50 44 40"
            stroke="#0E0E10"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
        <div style={{ fontSize: 96, marginTop: 24 }}>songi</div>
        <div style={{ fontSize: 40, marginTop: 8, color: "#FFE14D" }}>
          Build agent workflows on a canvas.
        </div>
        <div style={{ fontSize: 28, marginTop: 20, color: "#B8B2A6" }}>
          Visual multi-agent workflows · Next.js · LangGraph · pgvector
        </div>
      </div>
    ),
    size
  );
}
