import { NextRequest, NextResponse } from "next/server";
import { collection, addDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { serverAddDoc } from "@/lib/firestore-server";
import type { Unit } from "@/types/crm";

const ALLOWED_UNITS: Record<string, Unit> = {
  travelapp: "TravelApp",
  ecosistema: "TravelApp",
  experience: "TravelApp Experience",
  rewards: "TravelApp Rewards",
  afiliados: "TravelApp Afiliados",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body?.name ?? "").trim().slice(0, 120);
    const email = String(body?.email ?? "").trim().toLowerCase().slice(0, 160);
    const phone = String(body?.phone ?? "").trim().slice(0, 40);
    const rawUnit = String(body?.unit ?? "travelapp").trim().toLowerCase();
    const hostname = String(body?.hostname ?? "").trim().slice(0, 120);

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Por favor ingresá tu nombre completo." },
        { status: 400 }
      );
    }

    if (!EMAIL_RE.test(email)) {
      return NextResponse.json(
        { error: "Por favor ingresá un correo electrónico válido." },
        { status: 400 }
      );
    }

    const phoneDigits = phone.replace(/\D/g, "");
    if (phoneDigits.length < 7) {
      return NextResponse.json(
        { error: "Por favor ingresá un teléfono o WhatsApp válido." },
        { status: 400 }
      );
    }

    const businessUnit: Unit = ALLOWED_UNITS[rawUnit] ?? "TravelApp";
    const now = Date.now();

    const leadPayload = {
      customerName: name,
      email,
      phone,
      origin: "Web" as const,
      status: "Nuevos" as const,
      customerStatus: "Prospecto" as const,
      customerLevel: 1 as const,
      businessUnit,
      sector: "Pre-Lanzamiento 04/01/2027",
      sourceTag: `telon_${rawUnit}`,
      sourceHost: hostname || undefined,
      chatHistory: [
        {
          sender: "Client" as const,
          message: `Registro anticipado desde telón ${businessUnit} (${email} · ${phone})`,
          timestamp: now,
        },
      ],
      createdAt: now,
      lastInteraction: now,
    };

    let leadId = "";
    try {
      const serverRes = await serverAddDoc("leads", leadPayload);
      leadId = serverRes?.id || "";
    } catch {
      const docRef = await addDoc(collection(db, "leads"), leadPayload);
      leadId = docRef.id;
    }

    return NextResponse.json({
      success: true,
      id: leadId,
      businessUnit,
    });
  } catch (error) {
    console.error("[Telon Leads API] Error:", error);
    return NextResponse.json(
      { error: "No pudimos guardar tus datos en este momento. Intentá nuevamente." },
      { status: 500 }
    );
  }
}
