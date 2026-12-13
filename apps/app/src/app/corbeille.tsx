import { Redirect, useLocalSearchParams } from 'expo-router'

/** Ancienne page Corbeille : c'est maintenant un onglet de Tournois (liens des e-mails déjà envoyés). */
export default function TrashRedirect() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  return (
    <Redirect
      href={{ pathname: '/tournois', params: { vue: 'corbeille', ...(id ? { id } : {}) } }}
    />
  )
}
