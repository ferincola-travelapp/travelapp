import type { Metadata } from "next";
import { TelonShell, type TelonConfig } from "@/components/telon/TelonShell";

export const metadata: Metadata = {
  title: "TravelApp Experience — ¡Viví lo mejor del NOA y NEA!",
  description:
    "Turismo receptivo en el Norte Argentino y Litoral. Lanzamiento oficial: 04/01/2027.",
  icons: {
    icon: "/assets/favicom.png",
    apple: "/assets/favicom.png",
  },
};

const EXPERIENCE_CONFIG: TelonConfig = {
  variant: "experience",
  unitKey: "experience",
  businessUnitForChat: "Experiences",
  headline: "¡VIVÍ LO MEJOR DEL NOA Y NEA!",
  accentSubheadline:
    "Estamos preparando experiencias únicas en el Norte y Litoral · Próximamente en Posadas",
  descriptionLine1:
    "Muy pronto vas a poder reservar excursiones, escapadas y traslados regionales en un solo lugar.",
  descriptionLine2:
    "Mientras tanto, ¡ya podés viajar con TravelCab en Tucumán y consultarle todo a Travis!",
  showLaunchDateUnderTitle: false,
  showCountdownCaption: true,
  leadFormHeading:
    "Dejanos tus datos y enterate antes de las novedades de TravelApp Experience",
  whatsappText:
    "¡Hola Travis! Vengo desde experience.travelapp.ar y quiero consultar sobre experiencias en el NOA y NEA.",
  travisImage: "/assets/content-studio/travis_phone.png",
  travisClassName: "md:h-[370px] lg:h-[470px] xl:h-[550px] 2xl:h-[620px] translate-x-2",
  theme: {
    accentHex: "#FF5244",
    countdownBorder: "rgba(255, 102, 74, 0.78)",
    countdownGlow:
      "0 0 38px rgba(255, 82, 68, 0.30), inset 0 1px 0 rgba(255,255,255,0.22)",
    dateColor: "#FF9238",
    submitGradient: "bg-gradient-to-r from-[#FF4F45] to-[#FF7B1C]",
    activeTabClass: "text-[#FF5A4E]",
  },
};

export default function ExperienceTelonPage() {
  return <TelonShell config={EXPERIENCE_CONFIG} />;
}
