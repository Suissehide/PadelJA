import { Button, Check, colors, fonts, Icon, rules } from '@padelja/design-system'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useT } from '@/lib/i18n'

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
  const t = useT()
  const [code, setCode] = useState('')
  const follow = () => {
    const v = code.trim().toUpperCase()
    if (v) router.push({ pathname: '/t/[code]', params: { code: v } })
  }
  const steps = (
    <View style={styles.steps}>
      <Text style={styles.h2}>{t('welcome.start')}</Text>
      <Text style={styles.meta}>{t('welcome.startHint')}</Text>
      <Step
        n="1"
        done={profileDone}
        title={t('welcome.profile')}
        detail={t('welcome.profileHint')}
        desktop={desktop}
        action={
          <Button
            label={t(profileDone ? 'common.edit' : 'nav.profile')}
            variant={profileDone ? 'contour' : 'noir'}
            arrow
            onPress={() => router.push('/profil-joueur')}
          />
        }
      />
      <Step
        n="2"
        title={t('nav.find')}
        detail={t('welcome.findHint')}
        desktop={desktop}
        action={
          <Button
            label={t('welcome.search')}
            variant="contour"
            arrow
            onPress={() => router.push('/trouver')}
          />
        }
      />
      <Step
        n="3"
        title={t('welcome.follow')}
        detail={t('welcome.followHint')}
        desktop={desktop}
        action={
          <View style={styles.codeRow}>
            <TextInput
              value={code}
              onChangeText={setCode}
              onSubmitEditing={follow}
              placeholder={t('welcome.codeExample', { code: '7K2QF9' })}
              placeholderTextColor={colors.grisClair}
              accessibilityLabel={t('gone.codeLabel')}
              autoCapitalize="characters"
              autoCorrect={false}
              style={styles.code}
            />
            <Pressable accessibilityRole="button" onPress={follow} style={styles.codeGo}>
              <Text style={styles.codeGoText}>{t('welcome.followGo')}</Text>
            </Pressable>
          </View>
        }
      />
    </View>
  )
  const later = (
    <View style={styles.later}>
      <Empty
        title={t('mine.upcoming')}
        text={t('welcome.upcomingHint', { email: email || t('welcome.thisEmail') })}
      />
      <Empty title={t('mine.past')} text={t('welcome.pastHint')} />
      <Text style={styles.meta}>{t('welcome.otherEmail')}</Text>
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
