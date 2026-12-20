"use client";

import React from "react";

/**
 * Logo oficial multicolor de Google Play (4 colores oficiales de la marca)
 */
export function GooglePlayLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M3.609 1.814L13.792 12 3.61 22.186a1.47 1.47 0 0 1-.492-1.106V2.92c0-.437.19-.83.491-1.106Z"
        fill="#00D2FF"
      />
      <path
        d="M17.203 8.589L13.792 12l3.411 3.411 3.854-2.184c.747-.424.747-1.43 0-1.854l-3.854-2.784Z"
        fill="#FFC900"
      />
      <path
        d="M3.609 22.186 13.792 12l3.411 3.411-12.337 7.002a1.474 1.474 0 0 1-1.257-.227Z"
        fill="#FF3A44"
      />
      <path
        d="M3.609 1.814a1.474 1.474 0 0 1 1.257-.227l12.337 7.002L13.792 12 3.609 1.814Z"
        fill="#00F076"
      />
    </svg>
  );
}

/**
 * Logo oficial de WhatsApp
 */
export function WhatsAppOfficialLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="16" cy="16" r="15" fill="#FFFFFF" fillOpacity="0.16" />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M16.004 5.333C10.123 5.333 5.337 10.119 5.337 16c0 1.884.492 3.723 1.426 5.344L5.25 26.87l5.667-1.486A10.616 10.616 0 0 0 16.004 26.667c5.88 0 10.666-4.786 10.666-10.667 0-5.881-4.786-10.667-10.666-10.667Zm0 19.51c-1.594 0-3.157-.428-4.52-1.237l-.324-.192-3.363.882.898-3.279-.211-.336a8.798 8.798 0 0 1-1.351-4.681c0-4.872 3.963-8.836 8.836-8.836 2.36 0 4.578.92 6.246 2.589a8.778 8.778 0 0 1 2.588 6.247c0 4.872-3.964 8.843-8.799 8.843Zm4.847-6.617c-.266-.133-1.572-.775-1.816-.864-.243-.089-.42-.133-.598.133-.177.266-.686.864-.841 1.041-.155.177-.31.2-.576.067-.265-.133-1.122-.414-2.138-1.32-.79-.705-1.324-1.575-1.479-1.841-.155-.266-.017-.41.116-.542.12-.119.266-.31.399-.465.133-.155.177-.266.266-.443.089-.177.044-.332-.022-.465-.067-.133-.598-1.44-.82-1.972-.215-.518-.434-.448-.598-.456a10.22 10.22 0 0 0-.51-.01c-.177 0-.465.067-.709.333-.243.266-.93.908-.93 2.216 0 1.307.952 2.57 1.085 2.747.133.177 1.874 2.86 4.539 4.011.634.274 1.129.437 1.515.56.636.202 1.216.173 1.674.105.51-.076 1.572-.643 1.794-1.263.221-.62.221-1.152.155-1.263-.067-.111-.244-.177-.51-.31Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

/**
 * Logo oficial de Facebook Messenger (burbuja + rayo oficial)
 */
export function MessengerOfficialLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M16 4C9.24 4 4 8.952 4 15.64c0 3.497 1.434 6.517 3.767 8.598.196.175.314.421.322.685l.065 2.135a.96.96 0 0 0 1.347.849l2.382-1.052a.962.962 0 0 1 .642-.046c1.095.301 2.262.463 3.475.463 6.76 0 12-4.952 12-11.632C28 8.952 22.76 4 16 4Zm7.204 8.938-3.525 5.595a1.8 1.8 0 0 1-2.602.48l-2.805-2.103a.72.72 0 0 0-.866.001l-3.788 2.874c-.506.384-1.166-.222-.822-.758l3.525-5.595a1.8 1.8 0 0 1 2.602-.48l2.805 2.103a.72.72 0 0 0 .866-.001l3.788-2.874c.506-.384 1.166.222.822.758Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

/**
 * Ícono oficial de Chat en Vivo Web (Travis)
 */
export function LiveChatOfficialIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M14 3.5C7.925 3.5 3 7.79 3 13.08c0 2.14.808 4.115 2.172 5.713-.157 1.49-.72 3.164-1.454 4.142-.16.212.012.51.276.473 1.98-.275 4.027-.983 5.297-1.693A12.39 12.39 0 0 0 14 22.66c6.075 0 11-4.29 11-9.58C25 7.79 20.075 3.5 14 3.5Z"
        fill="#FFFFFF"
      />
      <circle cx="9.7" cy="13.1" r="1.45" fill="#0B234A" />
      <circle cx="14" cy="13.1" r="1.45" fill="#0B234A" />
      <circle cx="18.3" cy="13.1" r="1.45" fill="#0B234A" />
    </svg>
  );
}

/**
 * Flecha Isologo TravelApp (color configurable por unidad)
 */
export function TravelAppArrowMark({
  color = "#FF7A00",
  className = "h-12 w-10",
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 100 132"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M2 129L51 3L98 129.5L51 90.5L2 129Z"
        fill={color}
      />
    </svg>
  );
}

export type TelonVariant = "travelapp" | "experience" | "rewards" | "afiliados";

/**
 * Lockup oficial del logo superior izquierdo para cada uno de los 4 telones
 * replicando fielmente cada imagen de referencia.
 */
export function TelonBrandLockup({ variant }: { variant: TelonVariant }) {
  if (variant === "travelapp") {
    return (
      <div className="flex items-center gap-3 select-none">
        <TravelAppArrowMark
          color="#FF7A00"
          className="h-12 w-10 sm:h-14 sm:w-11 drop-shadow-[0_4px_14px_rgba(255,122,0,0.45)] shrink-0"
        />
        <div className="flex flex-col leading-none">
          <span className="text-[28px] sm:text-[36px] font-bold tracking-tight text-white">
            TravelApp
          </span>
          <span className="mt-1 text-[9px] sm:text-[10.5px] font-semibold tracking-[0.17em] text-[#F5B056] uppercase">
            EL ECOSISTEMA DE VIAJES MÁS COMPLETO
          </span>
        </div>
      </div>
    );
  }

  if (variant === "experience") {
    return (
      <div className="flex flex-col select-none">
        <div className="flex items-center gap-2.5">
          <TravelAppArrowMark
            color="#FF3B30"
            className="h-11 w-9 sm:h-13 sm:w-10 drop-shadow-[0_4px_14px_rgba(255,59,48,0.45)] shrink-0"
          />
          <div className="flex flex-col leading-none">
            <span className="text-[26px] sm:text-[34px] font-bold tracking-tight text-white">
              TravelApp
            </span>
            <span className="self-end -mt-0.5 text-[14px] sm:text-[17px] font-semibold tracking-wide text-[#FF4D42]">
              Experience
            </span>
          </div>
        </div>
        <span className="mt-1.5 text-[9.5px] sm:text-[11px] font-medium tracking-[0.2em] text-white/85 uppercase">
          TURISMO RECEPTIVO · NOA &amp; NEA
        </span>
      </div>
    );
  }

  if (variant === "rewards") {
    return (
      <div className="flex items-center gap-3 select-none">
        <TravelAppArrowMark
          color="#E5A93B"
          className="h-12 w-10 sm:h-14 sm:w-11 drop-shadow-[0_4px_16px_rgba(229,169,59,0.5)] shrink-0"
        />
        <div className="flex flex-col leading-none">
          <span className="text-[26px] sm:text-[34px] font-bold tracking-tight text-white">
            TravelApp
          </span>
          <span className="mt-0.5 text-[17px] sm:text-[21px] font-semibold tracking-wide text-[#EAB348]">
            Rewards
          </span>
          <span className="mt-1 text-[9px] sm:text-[10px] font-semibold tracking-[0.2em] text-white/80 uppercase">
            CLUB DE BENEFICIOS
          </span>
        </div>
      </div>
    );
  }

  // variant === "afiliados"
  return (
    <div className="flex flex-col select-none">
      <div className="flex items-center gap-2.5">
        <TravelAppArrowMark
          color="#E5A93B"
          className="h-12 w-10 sm:h-14 sm:w-11 drop-shadow-[0_4px_16px_rgba(229,169,59,0.5)] shrink-0"
        />
        <div className="flex flex-col leading-none">
          <span className="text-[26px] sm:text-[34px] font-bold tracking-tight text-white">
            TravelApp
          </span>
          <span className="self-end -mt-0.5 text-[15px] sm:text-[18px] font-semibold tracking-wide text-[#EAB348]">
            Rewards
          </span>
        </div>
      </div>
      <span className="mt-1.5 text-[9.5px] sm:text-[11px] font-medium tracking-[0.22em] text-white/80 uppercase pl-1">
        RED DE AFILIADOS
      </span>
    </div>
  );
}
