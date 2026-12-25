import { colors, Field, fonts } from '@padelja/design-system'
import { REGISTRATION_TAGS } from '@padelja/shared'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { tr } from '@/lib/i18n'

export type TagColor = (typeof REGISTRATION_TAGS)[number]
export type Tag = { color: TagColor; label: string }

/** Teintes des étiquettes du JA (PJA-117), hors palette : repères privés, jamais publiés. */
export const TAG_HEX: Record<TagColor, string> = {
  rouge: '#c62828',
  orange: '#ef6c00',
  jaune: '#f9a825',
  vert: '#2e7d32',
  bleu: '#1565c0',
  violet: '#6a1b9a',
}

export function TagChips({ tags, onRemove }: { tags: Tag[]; onRemove?: (i: number) => void }) {
  return (
    <View style={styles.row}>
      {tags.map((t, i) => (
        <Pressable
          // biome-ignore lint/suspicious/noArrayIndexKey: étiquettes sans identifiant
          key={i}
          accessibilityRole={onRemove ? 'button' : 'text'}
          accessibilityLabel={
            onRemove
              ? tr('registrationTags.retirerEtiquette', { color: t.label || t.color })
              : t.label || t.color
          }
          disabled={!onRemove}
          onPress={() => onRemove?.(i)}
          style={[styles.chip, { backgroundColor: TAG_HEX[t.color] }]}
        >
          <Text style={styles.chipText}>
            {t.label || t.color}
            {onRemove ? ' ×' : ''}
          </Text>
        </Pressable>
      ))}
    </View>
  )
}

/** Ajout et retrait d'étiquettes : saisir le texte, puis toucher une couleur. */
export function TagEditor({ tags, onChange }: { tags: Tag[]; onChange: (tags: Tag[]) => void }) {
  const [label, setLabel] = useState('')
  return (
    <View style={styles.editor}>
      <TagChips tags={tags} onRemove={(i) => onChange(tags.filter((_, k) => k !== i))} />
      <Field
        label={tr('registrationTags.etiquetteVisibleJaSeulement')}
        value={label}
        onChangeText={setLabel}
        placeholder={tr('registrationTags.arriveTardPayer')}
      />
      <ColorPicker
        onPick={(color) => {
          if (tags.length >= 6) return
          onChange([...tags, { color, label: label.trim() }])
          setLabel('')
        }}
      />
    </View>
  )
}

export function ColorPicker({
  onPick,
  selected,
}: {
  onPick: (c: TagColor) => void
  selected?: TagColor | null
}) {
  return (
    <View style={styles.row}>
      {REGISTRATION_TAGS.map((c) => (
        <Pressable
          key={c}
          accessibilityRole="button"
          accessibilityLabel={c}
          accessibilityState={{ selected: selected === c }}
          onPress={() => onPick(c)}
          style={[styles.dot, { backgroundColor: TAG_HEX[c] }, selected === c && styles.selected]}
        />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  editor: { gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  chip: { paddingHorizontal: 8, paddingVertical: 3 },
  chipText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.blanc },
  dot: { width: 28, height: 28 },
  selected: { borderWidth: 3, borderColor: colors.encre },
})
