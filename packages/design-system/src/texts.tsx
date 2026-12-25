import { createContext, type ReactNode, useContext } from 'react'
import type { PaymentState } from './Rows'
import type { MatchStatus } from './Status'

/** Textes écrits par les composants eux-mêmes ; tout le reste arrive par leurs props. */
export type UiTexts = {
  close: string
  closePanel: string
  closeMenu: string
  cancel: string
  previous: string
  next: string
  tapToClose: string
  error: string
  info: string
  full: string
  you: string
  openTournament: string
  tvFree: string
  tvRecall: string
  tvSponsor: string
  status: Record<MatchStatus, string>
  payment: Record<PaymentState, string>
}

const FR: UiTexts = {
  close: 'Fermer',
  closePanel: 'Fermer le panneau',
  closeMenu: 'Fermer le menu',
  cancel: 'Annuler',
  previous: 'Précédent',
  next: 'Suivant',
  tapToClose: 'Touchez pour fermer',
  error: 'ERREUR',
  info: 'INFO',
  full: 'COMPLET',
  you: 'VOUS',
  openTournament: 'Ouvrir le tournoi',
  tvFree: 'LIBRE',
  tvRecall: 'RAPPEL',
  tvSponsor: 'Partenaire du tournoi',
  status: {
    direct: '● EN JEU',
    appele: 'APPELÉ',
    attente: 'À L’HEURE',
    retard: 'RETARD',
    termine: 'TERMINÉ',
    forfait: 'FORFAIT',
  },
  payment: {
    paye: 'PAYÉ',
    du: 'À RÉGLER',
    partiel: 'PAYÉ EN PARTIE',
    offert: 'OFFERT',
    rembourse: 'REMBOURSÉ',
    litige: 'LITIGE',
    echec: 'ÉCHEC',
    trop_percu: 'TROP-PERÇU',
  },
}

const TextsContext = createContext<UiTexts>(FR)

/** Textes des composants dans la langue de l'app (PJA-101) ; français sans fournisseur (vitrine). */
export function UiTextsProvider({ texts, children }: { texts: UiTexts; children: ReactNode }) {
  return <TextsContext.Provider value={texts}>{children}</TextsContext.Provider>
}
export const useUiTexts = () => useContext(TextsContext)
