import { Choices, Field, Meta, PersonCard, PickList, TextLink } from '@padelja/design-system'
import type { ClubPlayer } from '@padelja/shared'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { api } from '@/lib/api'
import { tr } from '@/lib/i18n'

export type Sex = 'M' | 'F'
export type PlayerForm = {
  licence: string
  lastName: string
  firstName: string
  ranking: string
  email: string
  phone: string
  sex: Sex
}

const SEXES: { value: Sex; label: string }[] = [
  { value: 'M', label: 'H' },
  { value: 'F', label: 'F' },
]

export const emptyPlayer = (sex: Sex): PlayerForm => ({
  licence: '',
  lastName: '',
  firstName: '',
  ranking: '',
  email: '',
  phone: '',
  sex,
})

export const toInput = (p: PlayerForm) => ({
  licence: p.licence,
  lastName: p.lastName,
  firstName: p.firstName,
  sex: p.sex,
  ranking: p.ranking ? Number(p.ranking) : null,
  email: p.email.trim() || null,
  phone: p.phone.trim() || null,
})

/** Fiche saisie complète : licence, nom et prénom. */
export const isFilled = (p: PlayerForm) =>
  !!(p.licence.trim() && p.lastName.trim() && p.firstName.trim())

const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Joueurs du carnet du club dont le nom, le prénom ou la licence contient la recherche. */
export function searchBook(book: ClubPlayer[], query: string) {
  const q = norm(query.trim())
  if (q.length < 2) return []
  return book
    .filter((p) =>
      q.split(/\s+/).every((w) => norm(`${p.lastName} ${p.firstName} ${p.licence}`).includes(w)),
    )
    .slice(0, 5)
}

export const fromBook = (p: ClubPlayer, licence = p.licence): PlayerForm => ({
  licence,
  lastName: p.lastName,
  firstName: p.firstName,
  ranking: p.ranking ? String(p.ranking) : '',
  email: p.email ?? '',
  phone: p.phone ?? '',
  sex: p.sex,
})

/** Licence lisible, comme sur les maquettes : « 4520 118 ». */
export const licenceLabel = (licence: string) => licence.replace(/^(\d{4})(\d+)$/, '$1 $2')

/** « 1 840e » ou « NC ». */
export const rankLabel = (ranking: string | number | null | undefined) =>
  ranking ? tr.ord(Number(ranking)) : 'NC'

/** Saisie à la main d'un joueur hors carnet. */
function PlayerFields({
  value,
  onChange,
  book,
  clubId,
}: {
  value: PlayerForm
  onChange: (p: PlayerForm) => void
  book: ClubPlayer[]
  clubId?: string
}) {
  const set = (k: keyof PlayerForm) => (v: string) => onChange({ ...value, [k]: v })
  const [shared, setShared] = useState(false)
  // Hors carnet : profil joueur Padel JA partagé par le joueur, retrouvé par sa licence exacte
  async function lookup(licence: string, digits: string) {
    if (!clubId) return
    const { data } = await api.GET('/clubs/{clubId}/player-profiles/{licence}', {
      params: { path: { clubId, licence: digits } },
    })
    if (!data) return
    setShared(true)
    onChange(fromBook(data, licence))
  }
  return (
    <View style={styles.form}>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label={tr('player.licenceShort')}
            value={value.licence}
            onChangeText={(licence) => {
              // Licence déjà au carnet (joueur déjà venu au club) : la fiche se remplit d'elle-même
              const digits = licence.replace(/\D/g, '')
              const p = digits.length >= 7 && book.find((b) => b.licence.endsWith(digits))
              setShared(false)
              onChange(p ? fromBook(p, licence) : { ...value, licence })
              if (!p && digits.length >= 7) lookup(licence, digits)
            }}
            keyboardType="number-pad"
          />
        </View>
        <View style={styles.grow}>
          <Field
            label={tr('player.ranking')}
            value={value.ranking}
            onChangeText={set('ranking')}
            keyboardType="number-pad"
            placeholder={tr('player.unranked')}
          />
        </View>
      </View>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label={tr('player.lastName')}
            value={value.lastName}
            onChangeText={set('lastName')}
            autoCapitalize="characters"
          />
        </View>
        <View style={styles.grow}>
          <Field
            label={tr('player.firstName')}
            value={value.firstName}
            onChangeText={set('firstName')}
          />
        </View>
      </View>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label={tr('playerPicker.eMailConvocations')}
            value={value.email}
            onChangeText={set('email')}
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>
        <View style={styles.grow}>
          <Field
            label={tr('player.phone')}
            value={value.phone}
            onChangeText={set('phone')}
            keyboardType="phone-pad"
          />
        </View>
      </View>
      <Choices
        size="petit"
        options={SEXES}
        value={value.sex}
        onChange={(sex) => onChange({ ...value, sex })}
      />
      {shared ? <Meta>{tr('playerPicker.profilJoueurPadelJa')}</Meta> : null}
    </View>
  )
}

/**
 * Place d'un joueur dans une paire à composer : recherche dans le carnet du club, choix d'un geste,
 * ou saisie à la main ; une fois choisi, la carte du joueur avec « Changer ».
 */
export function PlayerSlot({
  title,
  value,
  onChange,
  book,
  clubId,
  onCancel,
}: {
  title: string
  value: PlayerForm
  onChange: (p: PlayerForm) => void
  book: ClubPlayer[]
  /** Club du tournoi : une licence hors carnet est cherchée dans les profils joueurs partagés. */
  clubId?: string
  /** Lien « Annuler » à côté du titre (remplacement d'un joueur). */
  onCancel?: () => void
}) {
  const [query, setQuery] = useState('')
  const [manual, setManual] = useState(!book.length)
  const [editing, setEditing] = useState(!isFilled(value))

  if (!editing && isFilled(value))
    return (
      <PersonCard
        kicker={title}
        name={`${value.lastName} ${value.firstName}`}
        action={tr('playerPicker.changer')}
        onAction={() => {
          onChange(emptyPlayer(value.sex))
          setEditing(true)
        }}
        detail={[
          tr('playerPicker.licence', { licence: value.licence }),
          rankLabel(value.ranking),
          value.sex === 'F' ? 'F' : 'H',
          value.email,
        ]
          .filter(Boolean)
          .join(' · ')}
        check={
          book.some((b) => b.licence === value.licence)
            ? tr('playerPicker.dejaVenuClub')
            : undefined
        }
      />
    )

  const found = searchBook(book, query)
  return (
    <PersonCard
      kicker={title}
      active
      action={onCancel ? tr('common.cancel') : undefined}
      onAction={onCancel}
    >
      {manual ? (
        <>
          <PlayerFields value={value} onChange={onChange} book={book} clubId={clubId} />
          <View style={styles.inline}>
            {isFilled(value) ? (
              <TextLink
                label={tr('playerPicker.validerCeJoueur')}
                onPress={() => setEditing(false)}
              />
            ) : null}
            {book.length ? (
              <TextLink
                label={tr('playerPicker.chercherDansCarnet')}
                onPress={() => setManual(false)}
              />
            ) : null}
          </View>
        </>
      ) : (
        <>
          <Field
            label={tr('playerPicker.carnetClubNomOu')}
            value={query}
            onChangeText={setQuery}
            placeholder={tr('playerPicker.exMercierOu1234567')}
            autoCorrect={false}
            autoFocus
          />
          <PickList
            items={found.map((p) => ({
              key: p.licence,
              title: `${p.lastName.toUpperCase()} ${p.firstName} · ${p.licence}`,
              detail: `${rankLabel(p.ranking)} · ${p.sex === 'F' ? 'F' : 'H'}`,
            }))}
            empty={query.trim().length >= 2 ? tr('playerPicker.personneDansCarnet') : undefined}
            onPick={(licence) => {
              const p = book.find((b) => b.licence === licence)
              if (!p) return
              onChange(fromBook(p))
              setQuery('')
              setEditing(false)
            }}
            extra={{
              label: tr('playerPicker.saisirMainHorsCarnet'),
              onPress: () => setManual(true),
            }}
          />
        </>
      )}
    </PersonCard>
  )
}

const styles = StyleSheet.create({
  form: { gap: 10 },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1, minWidth: 140 },
})
