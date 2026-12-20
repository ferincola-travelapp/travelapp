import type { Metadata } from "next";
import { TelonShell, type TelonConfig } from "@/components/telon/TelonShell";

export const metadata: Metadata = {
  title: "TravelApp Rewards — ¡Tus viajes pronto valdrán mucho más!",
  description:
    "Club de Beneficios TravelApp Rewards. Sumá puntos en cada viaje y canjealos por experiencias. Lanzamiento oficial: 04/01/2027.",
  icons: {
    icon: "/assets/favicom.png",
    apple: "/assets/favicom.png",
  },
};

const REWARDS_CONFIG: TelonConfig = {
  variant: "rewards",
  unitKey: "rewards",
  businessUnitForChat: "Rewards",
  headline: "¡TUS VIAJES PRONTO",
  headlineLine2: "VALDRÁN MUCHO MÁS!",
  showLaunchDateUnderTitle: true,
  showCountdownCaption: false,
  leadFormHeading:
    "Dejanos tus datos y enterate antes de las novedades de TravelApp Rewards",
  whatsappText:
    "¡Hola Travis! Vengo desde rewards.travelapp.ar y quiero consultar sobre el Club de Beneficios Rewards.",
  travisImage: "/assets/travis_rewards.svg",
  travisClassName: "md:h-[360px] lg:h-[460px] xl:h-[540px] 2xl:h-[610px] -translate-x-2",
  theme: {
    accentHex: "#F0B642",
    countdownBorder: "rgba(235, 180, 68, 0.80)",
    countdownGlow:
      "0 0 42px rgba(235, 180, 68, 0.34), inset 0 1px 0 rgba(255,244,196,0.32)",
    dateColor: "#F59E2D",
    submitGradient: "bg-gradient-to-r from-[#EBB33E] to-[#D97706]",
    activeTabClass: "text-[#F5B942]",
  },
};

export default function RewardsTelonPage() {
  return <TelonShell config={REWARDS_CONFIG} />;
}
