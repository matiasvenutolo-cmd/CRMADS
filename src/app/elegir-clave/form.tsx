'use client'

import { useActionState } from 'react'
import { elegirPassword } from '@/lib/actions/auth'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'

export function ElegirClaveForm() {
  const [estado, accion, enviando] = useActionState(elegirPassword, undefined)
  return (
    <form action={accion} className="mt-8 flex flex-col gap-4">
      <Field label="Nueva contraseña" htmlFor="nueva" hint="Mínimo 8 caracteres.">
        <Input id="nueva" name="nueva" type="password" autoComplete="new-password" autoFocus required minLength={8} className="h-11" />
      </Field>
      <Field label="Repetila" htmlFor="repetida">
        <Input id="repetida" name="repetida" type="password" autoComplete="new-password" required minLength={8} className="h-11" />
      </Field>
      {estado?.error && (
        <p role="alert" className="rounded-control bg-bad-soft px-3 py-2.5 text-[13.5px] text-bad">
          {estado.error}
        </p>
      )}
      <Button type="submit" variante="primary" tamano="lg" cargando={enviando} className="mt-2 w-full justify-center">
        Guardar y entrar
      </Button>
    </form>
  )
}
