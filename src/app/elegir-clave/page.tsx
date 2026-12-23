import type { Metadata } from 'next'
import Image from 'next/image'
import { redirect } from 'next/navigation'
import { getUsuarioActual } from '@/lib/session'
import { ElegirClaveForm } from './form'

export const metadata: Metadata = { title: 'Elegí tu contraseña' }

export default async function ElegirClavePage() {
  const usuario = await getUsuarioActual()
  if (!usuario.debeCambiarPassword) redirect('/')
  return (
    <main className="flex min-h-dvh flex-col justify-center px-6 py-12">
      <div className="mx-auto w-full max-w-[380px]">
        <Image src="/logo/ads-logo.png" alt="Ascensores del Sur" width={72} height={40} className="mb-10" priority />
        <h1 className="font-serif text-[36px] font-extrabold leading-none text-ink">Hola, {usuario.nombre}</h1>
        <p className="mt-3 text-[14.5px] text-ink-2">Entraste con una contraseña provisoria. Elegí la tuya para seguir; la vas a usar de ahora en más.</p>
        <ElegirClaveForm />
      </div>
    </main>
  )
}
