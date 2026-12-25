import {
  ArrowRight,
  Button,
  Download,
  fonts,
  Icon,
  Info,
  type LucideIcon,
  rules,
  TriangleAlert,
  Upload,
  useTheme,
} from '@padelja/design-system'
import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { tr } from '@/lib/i18n'

/**
 * Illustrations maison du tuto MOJA : écrans schématiques (pas de capture de l'outil fédéral),
 * fichier qui passe d'une application à l'autre, étapes numérotées et encadré d'alerte.
 */

export const MOJA_URL = 'https://moja.fft.fr'
export const MOJA_MANUAL_URL = 'https://moja.fft.fr/moja/documents/FFT_MOJA_ManuelUtilisateur.pdf'

/** Bouton « Tuto MOJA » en tête des pages Import et Export MOJA : ouvre la page d'aide. */
export function MojaHelpButton({
  tournamentId,
  header,
}: {
  tournamentId?: string
  /** Dans les actions d'un PageHeader : calé en bas, sur la ligne du filet. */
  header?: boolean
}) {
  return (
    <View style={header ? styles.helpHeader : styles.help}>
      <Button
        label={tr('ja.tutoMoja')}
        icon={Info}
        variant="contour"
        onPress={() =>
          router.push({ pathname: '/aide/moja', params: tournamentId ? { tournamentId } : {} })
        }
      />
    </View>
  )
}

type Row = { label: string; tone?: 'plein' | 'vide' }

/** Écran schématique : barre de titre (MOJA en bleu nuit, Padel JA en bleu piste), lignes, bouton à cliquer. */
export function MiniScreen({
  app,
  title,
  rows,
  action,
}: {
  app: 'moja' | 'padelja'
  title: string
  rows: Row[]
  /** Bouton entouré : là où cliquer. */
  action: string
}) {
  const c = useTheme()
  const bar = app === 'moja' ? c.menu : c.piste
  return (
    <View
      style={[styles.screen, { borderColor: c.encre, backgroundColor: c.blanc }]}
      accessibilityLabel={`${app === 'moja' ? 'MOJA' : 'Padel JA'}, ${title} : ${action}`}
    >
      <View style={[styles.bar, { backgroundColor: bar }]}>
        <Text style={styles.barText}>{app === 'moja' ? 'MOJA' : tr('ja.padelJa')}</Text>
      </View>
      <View style={styles.screenBody}>
        <View style={[styles.rail, { backgroundColor: bar }]} />
        <View style={styles.lines}>
          <Text style={[styles.screenTitle, { color: c.encre }]} numberOfLines={1}>
            {title}
          </Text>
          {rows.map((r) => (
            <View key={r.label} style={[styles.line, { borderColor: c.grisFond }]}>
              <View
                style={[styles.dot, { backgroundColor: r.tone === 'vide' ? c.grisFond : c.encre }]}
              />
              <Text style={[styles.lineText, { color: c.grisTexte }]} numberOfLines={1}>
                {r.label}
              </Text>
            </View>
          ))}
          <View style={[styles.target, { borderColor: c.alerte }]}>
            <View style={[styles.action, { backgroundColor: c.encre }]}>
              <Text style={[styles.actionText, { color: c.papier }]} numberOfLines={1}>
                {action}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  )
}

/** Fichier échangé entre les deux applications. */
export function FileChip({ name, icon }: { name: string; icon: LucideIcon }) {
  const c = useTheme()
  return (
    <View style={[styles.file, { borderColor: c.encre, backgroundColor: c.papier }]}>
      <Icon icon={icon} size={18} />
      <Text style={[styles.fileText, { color: c.encre }]}>{name}</Text>
    </View>
  )
}

/** Schéma d'un passage : écran de départ → fichier → écran d'arrivée (en colonne sur téléphone). */
export function MojaFlow({
  from,
  file,
  to,
  direction,
  wide,
}: {
  from: ReactNode
  file: string
  to: ReactNode
  /** « aller » : de MOJA vers Padel JA ; « retour » : de Padel JA vers MOJA. */
  direction: 'aller' | 'retour'
  wide: boolean
}) {
  const arrow = (
    <View style={wide ? null : styles.turn}>
      <Icon icon={ArrowRight} size={22} />
    </View>
  )
  return (
    <View style={[styles.flow, wide && styles.flowWide]}>
      <View style={wide ? styles.grow : null}>{from}</View>
      {arrow}
      <FileChip name={file} icon={direction === 'aller' ? Download : Upload} />
      {arrow}
      <View style={wide ? styles.grow : null}>{to}</View>
    </View>
  )
}

/** Étape numérotée du tuto : grand numéro Anton, titre, texte et actions éventuelles. */
export function GuideStep({
  n,
  title,
  children,
}: {
  n: number
  title: string
  children?: ReactNode
}) {
  const c = useTheme()
  return (
    <View style={[styles.step, { borderColor: c.encre }]}>
      <Text style={[styles.stepN, { color: c.piste }]}>{n}</Text>
      <View style={styles.stepBody}>
        <Text style={[styles.stepTitle, { color: c.encre }]}>{title}</Text>
        {children}
      </View>
    </View>
  )
}

/** Encadré d'alerte : bord orange, icône triangle. */
export function GuideWarning({ title, children }: { title: string; children: ReactNode }) {
  const c = useTheme()
  return (
    <View style={[styles.warning, { borderColor: c.alerte, backgroundColor: c.blanc }]}>
      <Icon icon={TriangleAlert} size={18} color={c.alerte} />
      <View style={styles.stepBody}>
        <Text style={[styles.stepTitle, { color: c.alerte }]}>{title}</Text>
        {children}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  help: { alignSelf: 'flex-start' },
  helpHeader: { alignSelf: 'flex-end' },
  screen: { borderWidth: rules.ligne, minWidth: 220, overflow: 'hidden' },
  bar: { paddingHorizontal: 10, paddingVertical: 6 },
  barText: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 0.8, color: '#FFFFFF' },
  screenBody: { flexDirection: 'row' },
  rail: { width: 14, opacity: 0.85 },
  lines: { flex: 1, padding: 10, gap: 6 },
  screenTitle: { fontFamily: fonts.monoBold, fontSize: 12, textTransform: 'uppercase' },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
    paddingBottom: 4,
  },
  dot: { width: 8, height: 8 },
  lineText: { flex: 1, fontFamily: fonts.mono, fontSize: 11 },
  target: {
    alignSelf: 'flex-start',
    borderWidth: 2,
    borderStyle: 'dashed',
    padding: 3,
    marginTop: 4,
  },
  action: { paddingHorizontal: 10, paddingVertical: 5 },
  actionText: { fontFamily: fonts.monoBold, fontSize: 11, textTransform: 'uppercase' },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
    borderWidth: rules.ligne,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  fileText: { fontFamily: fonts.monoBold, fontSize: 12 },
  flow: { gap: 10, paddingVertical: 8 },
  flowWide: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  turn: { alignSelf: 'center', transform: [{ rotate: '90deg' }] },
  grow: { flex: 1 },
  step: { flexDirection: 'row', gap: 16, borderTopWidth: rules.ligne, paddingTop: 12 },
  stepN: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, width: 36 },
  stepBody: { flex: 1, gap: 6 },
  stepTitle: { fontFamily: fonts.monoBold, fontSize: 15 },
  warning: { flexDirection: 'row', gap: 12, borderWidth: rules.ligne, padding: 14 },
})
