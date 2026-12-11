import {
  Button,
  Choices,
  Field,
  fonts,
  MatchLine,
  PoolGrid,
  rules,
  Status,
  ThemeProvider,
  typeTV,
  useTheme,
} from '@padelja/design-system'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

const TEAMS = [
  { id: 'a', label: 'Roux / Lambert' },
  { id: 'b', label: 'Faure / Girard' },
  { id: 'c', label: 'Morel / Petit' },
]
const RESULTS: Record<string, string> = {
  'a:b': '6-4 6-3',
  'b:a': '4-6 3-6',
  'a:c': '7-5 6-7 10-8',
  'c:a': '5-7 7-6 8-10',
}

/** Catalogue du design system : composants en clair, sombre et aux couleurs d'un club. */
export default function DesignCatalog() {
  const [mode, setMode] = useState<'clair' | 'sombre'>('clair')
  const [club, setClub] = useState<string | null>(null)
  return (
    <ThemeProvider mode={mode} club={club}>
      <Catalog mode={mode} setMode={setMode} club={club} setClub={setClub} />
    </ThemeProvider>
  )
}

function Catalog(p: {
  mode: 'clair' | 'sombre'
  setMode: (m: 'clair' | 'sombre') => void
  club: string | null
  setClub: (c: string | null) => void
}) {
  const c = useTheme()
  const [field, setField] = useState('')
  const h = (t: string) => <Text style={[styles.kicker, { color: c.grisTexte }]}>{t}</Text>
  return (
    <SafeAreaView style={[styles.page, { backgroundColor: c.papier }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.header, { borderColor: c.encre }]}>
          {h('PACKAGES/DESIGN-SYSTEM')}
          <Text style={[styles.title, { color: c.encre }]}>Design system</Text>
        </View>
        <Choices
          options={[
            { value: 'clair', label: 'Plein soleil' },
            { value: 'sombre', label: 'Sombre' },
          ]}
          value={p.mode}
          onChange={p.setMode}
        />
        <Choices
          options={[
            { value: '', label: 'Bleu piste' },
            { value: '#1a4d2e', label: 'Club vert' },
            { value: '#ffe600', label: 'Club jaune' },
          ]}
          value={p.club ?? ''}
          onChange={(v) => p.setClub(v || null)}
        />
        {h('COULEURS')}
        <View style={styles.swatches}>
          {Object.entries(c).map(([k, v]) => (
            <View key={k} style={styles.swatch}>
              <View style={[styles.chip, { backgroundColor: v, borderColor: c.encre }]} />
              <Text style={[styles.meta, { color: c.encre }]}>
                {k} {v}
              </Text>
            </View>
          ))}
        </View>
        {h('BOUTONS')}
        <Button label="Lancer le match" arrow />
        <Button label="Appeler" variant="bleu" />
        <Button label="Contour" variant="contour" />
        <Button label="Action discrète" variant="discret" />
        {h('CHAMP')}
        <Field
          label="Score par set"
          placeholder="6-4 4-6 10-8"
          value={field}
          onChangeText={setField}
        />
        <Field label="Avec erreur" value="6-4 4" error="Set incomplet" />
        {h('STATUTS')}
        <View style={styles.inline}>
          <Status status="direct" />
          <Status status="appele" />
          <Status status="attente" />
          <Status status="retard" />
          <Status status="termine" />
          <Status status="forfait" />
        </View>
        {h('LIGNE DE MATCH')}
        <MatchLine
          time="10:20"
          court="P2"
          teamA="Roux / Lambert"
          teamB="Faure / Girard"
          event="P100 M · Poule C"
          status="direct"
          score="6-4 3-2"
        />
        <MatchLine
          time="10:40"
          court="P1"
          teamA="Morel / Petit"
          teamB="Blanc / Henry"
          event="P100 M · Demi-finale"
          status="appele"
        />
        <MatchLine
          time="11:00"
          court="P3"
          teamA="Dupont / Moulin"
          teamB="Garnier / Roy"
          event="P250 D · Quart"
          status="retard"
        />
        {h('POULE')}
        <PoolGrid
          teams={TEAMS}
          result={(a, b) => RESULTS[`${a}:${b}`] ?? null}
          standings={{
            a: { points: 4, rank: 1 },
            b: { points: 3, rank: 2 },
            c: { points: 1, rank: 3 },
          }}
        />
        {h('THÈME TV (10 M)')}
        <Text style={{ fontFamily: fonts.display, fontSize: typeTV.paire, color: c.encre }}>
          Roux / Lambert
        </Text>
        <Text style={{ fontFamily: fonts.display, fontSize: typeTV.score, color: c.piste }}>
          6-4 3-2
        </Text>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
  header: { borderBottomWidth: rules.section, paddingBottom: 12, gap: 6 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, paddingTop: 8 },
  title: { fontFamily: fonts.display, fontSize: 56, lineHeight: 58, textTransform: 'uppercase' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  swatch: { width: 150, gap: 4 },
  chip: { height: 40, borderWidth: 1 },
  meta: { fontFamily: fonts.mono, fontSize: 11 },
})
