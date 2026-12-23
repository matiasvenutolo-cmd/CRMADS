import { after } from 'next/server'
import { redirect } from 'next/navigation'
import { getUsuarioActual, registrarIngreso } from '@/lib/session'
import { hoyISO } from '@/lib/fechas'
import { Shell } from '@/components/shell/shell'
import { NuevoProvider } from '@/components/shell/nuevo'
import { BusquedaProvider } from '@/components/shell/busqueda'
import { ToastProvider } from '@/components/ui/toast'
import { PermisosProvider } from '@/components/shell/permisos'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const usuario = await getUsuarioActual()
  if (usuario.debeCambiarPassword) redirect('/elegir-clave')
  after(() => registrarIngreso(usuario))
  return (
    <PermisosProvider puedeEditar={usuario.rol !== 'direccion'}>
    <ToastProvider>
      <BusquedaProvider>
        <NuevoProvider hoy={hoyISO()}>
          <Shell nombre={usuario.nombre} direccion={usuario.rol === 'direccion'}>{children}</Shell>
        </NuevoProvider>
      </BusquedaProvider>
    </ToastProvider>
    </PermisosProvider>
  )
}
