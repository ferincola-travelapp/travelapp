import type { Metadata } from "next";
import { TelonShell, type TelonConfig } from "@/components/telon/TelonShell";

export const metadata: Metadata = {
  title: "TravelApp Afiliados — ¡Sumate a la Red de Afiliados!",
  description:
    "Red oficial de Afiliados y Partners de TravelApp. Lanzamiento oficial: 04/01/2027.",
  icons: {
    icon: "/assets/favicom.png",
    apple: "/assets/favicom.png",
  },
};

const AFILIADOS_CONFIG: TelonConfig = {
  variant: "afiliados",
  unitKey: "afiliados",
  businessUnitForChat: "General",
  headline: "¡SUMATE A LA RED DE AFILIADOS!",
  showLaunchDateUnderTitle: true,
  showCountdownCaption: false,
  leadFormHeading:
    "Dejanos tus datos y enterate antes de las novedades de TravelApp Afiliados",
  whatsappText:
    "¡Hola Travis! Vengo desde afiliados.travelapp.ar y quiero sumarme a la Red de Afiliados de TravelApp.",
  travisImage: "/assets/content-studio/travis_presenting_left.png",
  travisClassName: "md:h-[365px] lg:h-[465px] xl:h-[545px] 2xl:h-[615px] -translate-x-1",
  theme: {
    accentHex: "#EAB348",
    countdownBorder: "rgba(234, 179, 72, 0.78)",
    countdownGlow:
      "0 0 42px rgba(234, 179, 72, 0.34), inset 0 1px 0 rgba(255,242,188,0.3)",
    dateColor: "#E8B44B",
    submitGradient: "bg-gradient-to-r from-[#EAB348] to-[#C87F14]",
    activeTabClass: "text-[#F0BA4E]",
  },
};

export default function AfiliadosTelonPage() {
  return <TelonShell config={AFILIADOS_CONFIG} />;
}
