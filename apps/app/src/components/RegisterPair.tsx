import {
  Check,
  colors,
  Field,
  fonts,
  Icon,
  Pencil,
  Plus,
  rules,
  TriangleAlert,
  User,
} from '@padelja/design-system'
import type { FavoritePartner } from '@padelja/shared'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useT } from '@/lib/i18n'

export type RegPlayer = {
  licence: string
  lastName: string
  firstName: string
  birthYear: string
  ranking: string
  sex: 'M' | 'F'
}

const pts = (v: string | number | null | undefined) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/\D/g, ''))
  return Number.isFinite(n) && n > 0 ? n : 0
}
const licenceLabel = (l: string) => {
  const d = l.replace(/\D/g, '')
  return d.length > 4 ? `${d.slice(0, d.length - 3)} ${d.slice(-3)}` : d
}

/**
 * Inscription connecté (maquette Web · Joueur JI-B1, JI-B4) : mes infos en carte, « Modifier »
 * ouvre le panneau. Ce qui manque pour s'inscrire s'affiche en champs, en orange.
 */
export function MeCard({
  me,
  phone,
  onChange,
  onPhone,
  onEdit,
}: {
  me: RegPlayer
  phone: string
  onChange: (p: RegPlayer) => void
  onPhone: (v: string) => void
  onEdit: () => void
}) {
  const t = useT()
  const name = [me.firstName, me.lastName].filter(Boolean).join(' ')
  const initials = [me.firstName, me.lastName]
    .map((w) => w.trim()[0] ?? '')
    .join('')
    .toUpperCase()
  const facts = [
    me.licence && t('player.licenceNumber', { n: licenceLabel(me.licence) }),
    pts(me.ranking) ? t('player.points', { n: t.num(pts(me.ranking)) }) : t('player.unranked'),
    me.birthYear && t('player.bornIn', { year: me.birthYear }),
    phone || t('reg.phoneMissing'),
  ].filter(Boolean)
  const empty = {
    licence: !me.licence.trim(),
    lastName: !me.lastName.trim(),
    firstName: !me.firstName.trim(),
    phone: !phone.trim(),
  }
  // Un champ manquant reste affiché une fois qu'on a commencé à le remplir (sinon il disparaît
  // dès la première lettre)
  const [typed, setTyped] = useState<Partial<Record<keyof typeof empty, true>>>({})
  const type = (k: keyof typeof empty) => typed[k] || setTyped((old) => ({ ...old, [k]: true }))
  const missing = {
    licence: empty.licence || !!typed.licence,
    lastName: empty.lastName || !!typed.lastName,
    firstName: empty.firstName || !!typed.firstName,
    phone: empty.phone || !!typed.phone,
  }
  const count = Object.values(empty).filter(Boolean).length
  const shown = Object.values(missing).some(Boolean)
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials || '?'}</Text>
        </View>
        <View style={styles.grow}>
          <Text style={styles.name}>{name || t('reg.myInfo')}</Text>
          <Text style={styles.facts}>{facts.join(' · ').toUpperCase()}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onEdit} style={styles.edit}>
          <Icon icon={Pencil} size={14} />
          <Text style={styles.editText}>{t('common.edit')}</Text>
        </Pressable>
      </View>
      {shown ? (
        <View style={styles.missing}>
          {count ? (
            <View style={styles.warnRow}>
              <Icon icon={TriangleAlert} size={14} color={colors.alerte} />
              <Text style={styles.warn}>{t.n('reg.missing', count)}</Text>
            </View>
          ) : null}
          <View style={styles.fields}>
            {missing.licence ? (
              <View style={styles.field}>
                <Field
                  label={t('player.licence')}
                  value={me.licence}
                  onChangeText={(licence) => {
                    type('licence')
                    onChange({ ...me, licence })
                  }}
                  keyboardType="number-pad"
                />
              </View>
            ) : null}
            {missing.lastName ? (
              <View style={styles.field}>
                <Field
                  label={t('player.lastName')}
                  value={me.lastName}
                  onChangeText={(lastName) => {
                    type('lastName')
                    onChange({ ...me, lastName })
                  }}
                  autoCapitalize="characters"
                />
              </View>
            ) : null}
            {missing.firstName ? (
              <View style={styles.field}>
                <Field
                  label={t('player.firstName')}
                  value={me.firstName}
                  onChangeText={(firstName) => {
                    type('firstName')
                    onChange({ ...me, firstName })
                  }}
                />
              </View>
            ) : null}
            {missing.phone ? (
              <View style={styles.field}>
                <Field
                  label={t('player.phoneConvocations')}
                  value={phone}
                  onChangeText={(v) => {
                    type('phone')
                    onPhone(v)
                  }}
                  keyboardType="phone-pad"
                />
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  )
}

/** Le partenaire peut-il jouer cette épreuve avec moi (sexe selon Messieurs, Dames, Mixte) ? */
export function fitsEvent(gender: string | undefined, me: RegPlayer['sex'], sex: RegPlayer['sex']) {
  if (gender === 'MEN') return sex === 'M'
  if (gender === 'WOMEN') return sex === 'F'
  if (gender === 'MIXED') return sex !== me
  return true
}

/**
 * Partenaires favoris en cartes à choix unique (JI-B1) : licence, points, total de la paire ;
 * grisé s'il ne peut pas jouer l'épreuve. Le partenaire choisi s'ouvre sur son e-mail.
 */
export function PartnerPicker({
  partners,
  selected,
  me,
  gender,
  eventLabel,
  email,
  onEmail,
  onPick,
  onOther,
  onSolo,
}: {
  partners: FavoritePartner[]
  selected: string
  me: RegPlayer
  gender: string | undefined
  eventLabel: string
  email: string
  onEmail: (v: string) => void
  onPick: (f: FavoritePartner) => void
  onOther: () => void
  onSolo: () => void
}) {
  const t = useT()
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {partners.map((f) => {
        const on = f.licence === selected
        const ok = fitsEvent(gender, me.sex, f.sex)
        const pair = pts(me.ranking) + pts(f.ranking)
        return (
          <Pressable
            key={f.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, disabled: !ok }}
            disabled={!ok}
            onPress={() => onPick(f)}
            style={[styles.pcard, on && styles.pcardOn, !ok && styles.off]}
          >
            <View style={styles.row}>
              <View style={styles.radio}>{on ? <View style={styles.dot} /> : null}</View>
              <View style={styles.grow}>
                <Text style={styles.pname}>
                  {f.firstName} {f.lastName}
                </Text>
                <Text style={styles.facts}>
                  {[
                    t('player.licenceNumber', { n: licenceLabel(f.licence) }).toUpperCase(),
                    pts(f.ranking)
                      ? t('player.points', { n: t.num(pts(f.ranking)) }).toUpperCase()
                      : t('player.unranked'),
                    t(f.sex === 'F' ? 'player.femaleShort' : 'player.maleShort'),
                    f.birthYear,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <View style={styles.pairBox}>
                <Text style={styles.pair}>
                  {pair ? t('player.points', { n: t.num(pair) }).toUpperCase() : '—'}
                </Text>
                <Text style={[styles.pairLabel, !ok && styles.bad]}>
                  {(ok
                    ? t('reg.pairLabel')
                    : t('reg.cannotPlay', { event: eventLabel })
                  ).toUpperCase()}
                </Text>
              </View>
            </View>
            {on ? (
              <View style={styles.open}>
                <View style={styles.grow}>
                  <Field
                    label={t('reg.partnerEmailOf', { name: f.firstName })}
                    value={email}
                    onChangeText={onEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    placeholder={t('common.optional')}
                  />
                </View>
                <View style={styles.okRow}>
                  <Icon icon={Check} size={13} color={colors.piste} strokeWidth={2.75} />
                  <Text style={styles.okText}>{t('reg.partnerPays')}</Text>
                </View>
              </View>
            ) : null}
          </Pressable>
        )
      })}
      <View style={styles.more}>
        <Pressable accessibilityRole="button" onPress={onOther} style={styles.dashed}>
          <Icon icon={Plus} size={15} />
          <Text style={styles.dashedText}>{t('reg.otherPartnerLicence')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onSolo} style={styles.dashed}>
          <Icon icon={User} size={15} />
          <Text style={styles.dashedText}>{t('reg.mode.solo')}</Text>
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
    padding: 16,
    backgroundColor: colors.blanc,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  grow: { flex: 1, minWidth: 0 },
  avatar: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.piste,
  },
  avatarText: { fontFamily: fonts.display, fontSize: 22, color: colors.blanc },
  name: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  facts: { fontFamily: fonts.monoBold, fontSize: 12, color: '#555555', marginTop: 4 },
  edit: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
  },
  editText: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  missing: {
    gap: 10,
    paddingTop: 12,
    borderTopWidth: rules.ligne,
    borderStyle: 'dashed',
    borderColor: '#BBBBBB',
  },
  warnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  warn: { flex: 1, fontFamily: fonts.monoBold, fontSize: 12, color: colors.alerte },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  field: { flexGrow: 1, flexBasis: 200 },
  list: { gap: 10 },
  pcard: {
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: colors.blanc,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
  },
  pcardOn: { borderWidth: 3, paddingVertical: 12.5, paddingHorizontal: 14.5 },
  off: { opacity: 0.5 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.encre },
  pname: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  pairBox: { alignItems: 'flex-end', gap: 4 },
  pair: { fontFamily: fonts.display, fontSize: 20, color: colors.encre },
  pairLabel: { fontFamily: fonts.monoBold, fontSize: 11, color: '#00599C' },
  bad: { color: colors.alerte },
  open: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: rules.ligne,
    borderStyle: 'dashed',
    borderColor: '#BBBBBB',
  },
  okRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 14 },
  okText: { fontFamily: fonts.monoBold, fontSize: 12, color: '#00599C' },
  more: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dashed: {
    flexGrow: 1,
    flexBasis: 240,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: rules.ligne,
    borderStyle: 'dashed',
    borderColor: colors.encre,
  },
  dashedText: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
})
