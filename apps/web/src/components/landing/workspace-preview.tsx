import Image from "next/image";

export function WorkspacePreview() {
  return (
    <div className="hero-frame" id="workspace">
      <svg
        className="frame-landscape"
        viewBox="0 0 1100 600"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M-100 250C160 50 230 200 430 170S850-20 1200 120V600H-100Z"
          fill="#d0b18b"
        ></path>
        <path
          d="M-100 380C70 320 140 180 340 270S680 260 790 180 1000 130 1200 180V600H-100Z"
          fill="#647768"
        ></path>
        <path
          d="M-100 490C130 290 270 350 430 370S830 260 1200 370V600H-100Z"
          fill="#2f5744"
        ></path>
        <path
          d="M-100 600C120 440 340 460 500 475S850 360 1200 420V650H-100Z"
          fill="#193e2d"
        ></path>
      </svg>
      <div className="workspace">
        <Image
          className="workspace-screenshot"
          src="/tradeflow-dashboard.webp"
          alt="TradeFlow dashboard showing workspace navigation, order and sales totals, current operations, and recent activity."
          width={2440}
          height={1694}
          sizes="(max-width: 580px) calc(100vw - 60px), (max-width: 800px) calc(100vw - 80px), (max-width: 1152px) calc(100vw - 124px), 1028px"
          preload
        />
      </div>
    </div>
  );
}
