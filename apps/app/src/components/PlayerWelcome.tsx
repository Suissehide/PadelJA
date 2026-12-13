import { Button, Check, colors, fonts, Icon, rules } from '@padelja/design-system'
import { router } from 'expo-router'
import { useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { SITE_URL } from '@/lib/site'

/**
 * Compte joueur neuf, sans inscription (maquette Web · Joueur J11, J11m) : trois étapes pour
 * commencer (profil, trouver un tournoi, suivre avec un code) et ce qui apparaîtra ensuite.
 */
export function PlayerWelcome({
  email,
  profileDone,
  desktop,
}: {
  email: string
  profileDone: boolean
  desktop: boolean
}) {
  const [code, setCode] = useState('')
  const follow = () => {
    const v = code.trim().toUpperCase()
    if (v) router.push({ pathname: '/t/[code]', params: { code: v } })
  }
  const steps = (
    <View style={styles.steps}>
      <Text style={styles.h2}>Pour commencer</Text>
      <Text style={styles.meta}>Trois étapes, dans l’ordre que tu veux.</Text>
      <Step
        n="1"
        done={profileDone}
        title="Compléter mon profil"
        detail="Licence, classement et mobile, saisis une fois : repris à chaque inscription, tu n’as plus qu’à choisir ton partenaire."
        desktop={desktop}
        action={
          <Button
            label={profileDone ? 'Modifier' : 'Mon profil'}
            variant={profileDone ? 'contour' : 'noir'}
            arrow
            onPress={() => router.push('/profil-joueur')}
          />
        }
      />
      <Step
        n="2"
        title="Trouver un tournoi"
        detail="Les tournois ouverts près de chez toi, avec les places restantes."
        desktop={desktop}
        action={
          <Button
            label="Chercher"
            variant="contour"
            arrow
            onPress={() => Linking.openURL(`${SITE_URL}/tournois`)}
          />
        }
      />
      <Step
        n="3"
        title="Suivre un tournoi"
        detail="Un code sur une affiche ou dans un message ? Tableaux, horaires et résultats en direct, sans t’inscrire."
        desktop={desktop}
        action={
          <View style={styles.codeRow}>
            <TextInput
              value={code}
              onChangeText={setCode}
              onSubmitEditing={follow}
              placeholder="Ex. 7K2QF9"
              placeholderTextColor={colors.grisClair}
              accessibilityLabel="Code du tournoi"
              autoCapitalize="characters"
              autoCorrect={false}
              style={styles.code}
            />
            <Pressable accessibilityRole="button" onPress={follow} style={styles.codeGo}>
              <Text style={styles.codeGoText}>SUIVRE</Text>
            </Pressable>
          </View>
        }
      />
    </View>
  )
  const later = (
    <View style={styles.later}>
      <Empty
        title="À venir"
        text={`Aucune inscription pour l’instant. Tes tournois arrivent ici dès que tu t’inscris avec ${email || 'l’e-mail de ce compte'}, avec ta convocation et tes horaires.`}
      />
      <Empty
        title="Passés"
        text="Tes résultats et tes points gagnés s’afficheront ici après ton premier tournoi."
      />
      <Text style={styles.meta}>
        Déjà inscrit avec une autre adresse ? Ces inscriptions restent liées à l’autre adresse :
        connecte-toi avec elle pour les voir.
      </Text>
    </View>
  )
  return (
    <View style={[styles.wrap, desktop && styles.wrapDesk]}>
      <View style={desktop ? styles.left : null}>{steps}</View>
      <View style={desktop ? styles.right : null}>{later}</View>
    </View>
  )
}

function Step({
  n,
  title,
  detail,
  action,
  done,
  desktop,
}: {
  n: string
  title: string
  detail: string
  action: React.ReactNode
  done?: boolean
  desktop: boolean
}) {
  return (
    <View style={[styles.step, desktop && styles.stepDesk]}>
      <View style={[styles.num, done && styles.numDone]}>
        {done ? (
          <Icon icon={Check} size={20} color={colors.blanc} strokeWidth={3} />
        ) : (
          <Text style={styles.numText}>{n}</Text>
        )}
      </View>
      <View style={styles.stepBody}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.meta}>{detail}</Text>
      </View>
      <View style={desktop ? null : styles.stepActionPhone}>{action}</View>
    </View>
  )
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <View style={styles.emptyBlock}>
      <Text style={styles.h2}>{title}</Text>
      <View style={styles.empty}>
        <Text style={styles.emptyText}>{text}</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 28 },
  wrapDesk: { flexDirection: 'row', gap: 40, padding: 32 },
  left: { flex: 1.25, minWidth: 0 },
  right: { flex: 1, minWidth: 0 },
  steps: { gap: 4 },
  h2: { fontFamily: fonts.display, fontSize: 26, color: colors.encre, textTransform: 'uppercase' },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, lineHeight: 19, color: '#333333' },
  step: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 16,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  stepDesk: { flexWrap: 'nowrap', gap: 16 },
  num: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.piste,
  },
  numDone: { backgroundColor: colors.encre },
  numText: { fontFamily: fonts.display, fontSize: 22, color: colors.blanc },
  stepBody: { flex: 1, minWidth: 200, gap: 5 },
  stepTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  stepActionPhone: { width: '100%' },
  codeRow: { flexDirection: 'row' },
  code: {
    width: 160,
    flexGrow: 1,
    height: 52,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    paddingHorizontal: 12,
    fontFamily: fonts.monoBold,
    fontSize: 15,
    color: colors.encre,
  },
  codeGo: {
    height: 52,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.encre,
  },
  codeGoText: { fontFamily: fonts.display, fontSize: 18, color: colors.blanc },
  later: { gap: 22 },
  emptyBlock: { gap: 12 },
  empty: { padding: 18, borderWidth: rules.ligne, borderStyle: 'dashed', borderColor: '#888888' },
  emptyText: { fontFamily: fonts.monoBold, fontSize: 13, lineHeight: 19, color: '#555555' },
})
