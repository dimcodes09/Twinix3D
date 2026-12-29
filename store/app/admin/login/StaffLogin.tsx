'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { CodeBox, EmailThenCode } from '@/components/CodeForm'
import { L } from '@/components/L'
import { settings } from '@/lib/settings'
import { checkAuthenticator, checkStaffCode, sendStaffCode, staffSignOut, startAuthenticator } from './actions'

export function StaffLogin({ stage, email }: { stage: 'email' | 'code' | 'setup'; email?: string }) {
  const router = useRouter()
  return (
    <main id="main" className="stafflogin">
      <L className="logo" href="/">{settings.mark}</L>
      {stage === 'email' && <EmailThenCode title="Shop admin" intro="For people who work here. First your email, then your authenticator app." sentNote="If this email has access, an 8-digit code is on its way. It works for 10 minutes." send={sendStaffCode} check={async (m, c) => { const bad = await checkStaffCode(m, c); if (!bad) router.refresh(); return bad }} />}
      {stage === 'code' && <div className="form centre"><h1>Second step</h1><p className="soft">Open your authenticator app and type the code for {settings.name} admin.</p>
        <CodeBox label="Authenticator code" onCode={checkAuthenticator}><p className="soft">Lost your phone? The shop owner can reset your authenticator in Settings.</p><Out email={email} /></CodeBox></div>}
      {stage === 'setup' && <Setup email={email} />}
    </main>
  )
}
const Out = ({ email }: { email?: string }) => <button type="button" className="link" onClick={() => staffSignOut()}>Not {email}? Sign out</button>
function Setup({ email }: { email?: string }) {
  const [s, setS] = useState<{ err: string } | { qr: string; secret: string; uri: string } | null>(null), asked = useRef(false)
  useEffect(() => { if (asked.current) return; asked.current = true; startAuthenticator().then(setS, () => setS({ err: 'We could not reach the shop. Reload the page to try again.' })) }, [])
  return (
    <div className="form centre"><h1>Set up your second step</h1>
      <p className="soft">You do this once. Open Google Authenticator, Microsoft Authenticator or Apple Passwords and scan this code.</p>
      {s && 'err' in s ? <p className="err" role="alert">{s.err}</p> : <div className="qr">{s && <img src={s.qr} alt="QR code for your authenticator app" width={220} height={220} />}</div>}
      {s && 'uri' in s && <a className="btn line press onphone" href={s.uri}>The app is on this phone</a>}
      {s && 'secret' in s && <details><summary>I cannot scan it</summary><p>Add an account by hand in the app and type this key:</p><p className="secret">{s.secret.match(/.{1,4}/g)!.join(' ')}</p></details>}
      <CodeBox label="Code from the app" button="Finish" onCode={checkAuthenticator}><Out email={email} /></CodeBox>
    </div>
  )
}
