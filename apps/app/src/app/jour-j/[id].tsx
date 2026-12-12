import { Redirect, useLocalSearchParams } from 'expo-router'

/**
 * Ancien « Tableau de bord » du jour J : ses chiffres (joués, en jeu, fin estimée, retard) et sa
 * liste « À faire » sont maintenant en tête de Terrains. Les anciens liens y mènent.
 */
export default function DayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <Redirect href={{ pathname: '/terrains/[id]', params: { id } }} />
}
