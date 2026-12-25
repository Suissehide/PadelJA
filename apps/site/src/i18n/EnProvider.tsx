'use client'

import type { ReactNode } from 'react'
import { en } from './en'
import { Texts } from './index'

export default function EnProvider({ children }: { children: ReactNode }) {
  return (
    <Texts locale="en" dictionary={en}>
      {children}
    </Texts>
  )
}
