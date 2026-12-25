import { UiTextsProvider } from '@padelja/design-system'
import { type ReactNode, useMemo } from 'react'
import { useT } from '@/lib/i18n'

/** Donne au design system ses quelques textes dans la langue de l'interface (PJA-101). */
export function LocalizedUi({ children }: { children: ReactNode }) {
  const t = useT()
  // biome-ignore lint/correctness/useExhaustiveDependencies: les textes ne changent qu'avec la langue
  const texts = useMemo(
    () => ({
      close: t('common.close'),
      closePanel: t('ui.closePanel'),
      closeMenu: t('ui.closeMenu'),
      cancel: t('common.cancel'),
      previous: t('common.previous'),
      next: t('common.next'),
      tapToClose: t('ui.tapToClose'),
      error: t('ui.error'),
      info: t('ui.info'),
      full: t('ui.full'),
      you: t('clubTeam.vous').toUpperCase(),
      openTournament: t('ui.openTournament'),
      tvFree: t('ui.tv.free'),
      tvRecall: t('ui.tv.recall'),
      tvSponsor: t('ui.tv.sponsor'),
      status: {
        direct: t('ui.status.direct'),
        appele: t('ui.status.appele'),
        attente: t('ui.status.attente'),
        retard: t('ui.status.retard'),
        termine: t('ui.status.termine'),
        forfait: t('ui.status.forfait'),
      },
      payment: {
        paye: t('ui.payment.paye'),
        du: t('ui.payment.du'),
        partiel: t('ui.payment.partiel'),
        offert: t('ui.payment.offert'),
        rembourse: t('ui.payment.rembourse'),
        litige: t('ui.payment.litige'),
        echec: t('ui.payment.echec'),
        trop_percu: t('ui.payment.trop_percu'),
      },
    }),
    [t.locale],
  )
  return <UiTextsProvider texts={texts}>{children}</UiTextsProvider>
}
