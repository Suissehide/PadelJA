'use client'

import type { ReactNode } from 'react'
import { es } from './es'
import { Texts } from './index'

export default function EsProvider({ children }: { children: ReactNode }) {
  return (
    <Texts locale="es" dictionary={es}>
      {children}
    </Texts>
  )
}
