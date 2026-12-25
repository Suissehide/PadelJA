import { colors } from '@padelja/design-system'
import { type StyleProp, StyleSheet, type TextStyle, View } from 'react-native'
import { RawText, useT } from '@/i18n'
import { useAcademy } from '@/i18n/label'
import { site } from './Site'

/** Attribut `lang` de react-native-web, absent des types : un lecteur d'écran lit le français en français. */
const FRENCH = { lang: 'fr' }

/** Texte d'examen : traduit, avec le texte français dessous, car l'examen se passe en français. */
export function ExamText({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  const { locale } = useT()
  const translated = useAcademy()(text)
  return (
    <View style={styles.wrap}>
      <RawText style={style}>{translated}</RawText>
      {locale !== 'fr' && translated !== text ? (
        <RawText {...FRENCH} style={[site.p, styles.french]}>
          {text}
        </RawText>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 2 },
  french: { fontSize: 13, lineHeight: 19, fontStyle: 'italic', color: colors.grisTexte },
})
