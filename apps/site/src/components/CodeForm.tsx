'use client'

import { colors, fonts } from '@padelja/design-system'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import { Text, useT } from '@/i18n'
import { hover } from './Site'

/** Champ « code du tournoi » + bouton Suivre : ouvre la page publique du tournoi. */
export function CodeForm({ dark, label = 'SUIVRE →' }: { dark?: boolean; label?: string }) {
  const t = useT()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const ink = dark ? colors.blanc : colors.encre
  async function go() {
    // Chargé au clic : le paquet partagé embarque les textes de l'app dans toutes les langues
    const { tournamentCodeSchema } = await import('@padelja/shared')
    const parsed = tournamentCodeSchema.safeParse(code.trim().toUpperCase())
    if (!parsed.success) return setError('Le code fait 6 caractères (ex. K7M2QP)')
    setError(null)
    router.push({ pathname: '/t/[code]', params: { code: parsed.data } })
  }
  return (
    <View style={{ gap: 8, maxWidth: 520 }}>
      <View style={styles.row}>
        <TextInput
          value={code}
          onChangeText={setCode}
          onSubmitEditing={go}
          placeholder={t('Code du tournoi · ex. K7M2QP')}
          placeholderTextColor={dark ? '#c8c8c8' : colors.grisTexte}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel={t('Code du tournoi')}
          style={[styles.input, { color: ink, borderColor: ink }]}
        />
        <Pressable
          onPress={go}
          accessibilityRole="button"
          style={[styles.btn, { backgroundColor: ink, borderColor: ink }]}
          {...hover('btn', dark ? 'piste' : 'piste')}
        >
          <Text style={[styles.btnText, { color: dark ? colors.encre : colors.blanc }]}>
            {label}
          </Text>
        </Pressable>
      </View>
      {error ? <Text style={[styles.error, dark && { color: '#f88f4f' }]}>{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  input: {
    flex: 1,
    minWidth: 0,
    height: 60,
    borderWidth: 2,
    borderRightWidth: 0,
    paddingHorizontal: 16,
    fontFamily: fonts.monoBold,
    fontSize: 16,
  },
  btn: { height: 60, paddingHorizontal: 22, borderWidth: 2, justifyContent: 'center' },
  btnText: { fontFamily: fonts.display, fontSize: 20 },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
