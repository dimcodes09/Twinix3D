'use client'
import { EmailThenCode } from '@/components/CodeForm'
import { L } from '@/components/L'
import { settings } from '@/lib/settings'
import { checkStaffCode, sendStaffCode } from './actions'

export const StaffLogin = () => (
  <main id="main" className="stafflogin">
    <L className="logo" href="/">{settings.mark}</L>
    <EmailThenCode title="Shop admin" intro="For people who work here. We email you a code." sentNote="If this email has access, an 8-digit code is on its way. It works for 10 minutes." send={sendStaffCode} check={checkStaffCode} />
  </main>
)
