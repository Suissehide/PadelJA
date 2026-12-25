import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/guide-organiser-tournoi-padel'

export const generateMetadata = pageMetadata(
  '/guide-organiser-tournoi-padel',
  'Organiser un tournoi de padel, étape par étape',
  'Date et catégorie, homologation FFT, inscriptions, format, planning, jour J et après : le guide pour organiser un tournoi de padel.',
)

export default function Page() {
  return <Screen />
}
