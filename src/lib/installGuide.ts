import { CircleCheck, Compass, Download, Ellipsis, EllipsisVertical, Share, SquarePlus, type LucideIcon } from 'lucide-react'

export interface InstallGuide {
  title: string
  steps: { text: string; Icon: LucideIcon }[]
  canCopyLink: boolean
}

/** Los navegadores de dentro de otras apps no dejan instalar. */
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|TikTok|BytedanceWebview|Line\//i

export function getInstallGuide(userAgent: string, touchPoints = 0): InstallGuide {
  const isApple = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)

  if (IN_APP.test(userAgent)) {
    return {
      title: 'Abre tu navegador',
      steps: [
        { text: 'Toca el menú de arriba', Icon: Ellipsis },
        { text: 'Elige «Abrir en el navegador»', Icon: Compass },
        { text: 'Allí toca «Instalar»', Icon: Download },
      ],
      canCopyLink: true,
    }
  }

  if (isApple) {
    const isChrome = /CriOS/.test(userAgent)
    return {
      title: 'Instala Full China',
      steps: [
        { text: isChrome ? 'Toca «Compartir», junto a la dirección' : 'Toca «Compartir» (puede estar en ···)', Icon: Share },
        { text: 'Elige «Agregar a Inicio»', Icon: SquarePlus },
        { text: 'Toca «Agregar»', Icon: CircleCheck },
      ],
      canCopyLink: false,
    }
  }

  return {
    title: 'Instala Full China',
    steps: [
      { text: 'Toca el menú del navegador', Icon: EllipsisVertical },
      { text: 'Elige «Instalar app» o «Añadir a inicio»', Icon: SquarePlus },
      { text: 'Confirma', Icon: CircleCheck },
    ],
    canCopyLink: false,
  }
}
