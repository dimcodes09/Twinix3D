import local from 'next/font/local'
/* The two fonts of the shop, sent before anything asks for them, with a stand-in of the same width so text never jumps.
   The rupee sign lives in a file of its own. Bagel has none, so prices take the fattest one from Onest: a font that only comes in weight 900 is always drawn in it. */
const body = local({ src: '../node_modules/@fontsource-variable/onest/files/onest-latin-wght-normal.woff2', weight: '100 900', variable: '--f-body', display: 'swap' })
const head = local({ src: '../node_modules/@fontsource/bagel-fat-one/files/bagel-fat-one-latin-400-normal.woff2', weight: '400', variable: '--f-head', display: 'swap' })
const more = local({ src: '../node_modules/@fontsource-variable/onest/files/onest-latin-ext-wght-normal.woff2', weight: '100 900', variable: '--f-more', display: 'swap', preload: false, adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0' }] })
const rupee = local({ src: '../node_modules/@fontsource-variable/onest/files/onest-latin-ext-wght-normal.woff2', weight: '900', variable: '--f-rupee', display: 'swap', preload: false, adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+20B9' }] })
export const fonts = [body, head, more, rupee].map(f => f.variable).join(' ')
