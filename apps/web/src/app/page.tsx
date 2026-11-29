import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";
import "./landing.css";

export const metadata: Metadata = {
  title: "TradeFlow | Inventory & orders, moving together",
  description:
    "Bring purchasing, warehouse stock, and customer orders into one connected workspace for wholesalers, distributors, and retailers.",
};

export default function Home() {
  return <LandingPage />;
}
