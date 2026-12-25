/* '' on the real site. The shared preview sets __base to the folder it was opened from. */
export const base = () => (globalThis as { __base?: string }).__base ?? ''
