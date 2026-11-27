import { NextRequest, NextResponse } from 'next/server'
import { sessionToken } from '@/lib/auth'

// Nessun default: senza RADAR_PASSWORD configurata l'app resta chiusa (fail closed)
const ACCESS_PASSWORD = process.env.RADAR_PASSWORD

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Bypass: pagina login, API auth, e asset statici
  if (
    pathname.startsWith('/login') ||
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon')
  ) {
    return NextResponse.next()
  }

  // Verifica cookie di sessione (hash della password, mai la password in chiaro)
  const session = req.cookies.get('radar_session')
  if (ACCESS_PASSWORD && session?.value === await sessionToken(ACCESS_PASSWORD)) {
    return NextResponse.next()
  }

  // Le API rispondono 401 in JSON (un redirect HTML romperebbe il parsing lato client)
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Sessione scaduta: effettua di nuovo il login' }, { status: 401 })
  }

  // Redirect al login
  const loginUrl = req.nextUrl.clone()
  loginUrl.pathname = '/login'
  loginUrl.searchParams.set('from', pathname)
  return NextResponse.redirect(loginUrl)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
