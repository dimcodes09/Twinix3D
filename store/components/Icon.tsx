const paths = {
  bag: 'M5 8h14l-1 12H6L5 8Zm4 0V6.5a3 3 0 0 1 6 0V8',
  heart: 'M12 20S4 15.2 4 9.4A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 8 1.8C20 15.2 12 20 12 20Z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm5-1.5L20 20',
  menu: 'M4 8h16M4 16h16', close: 'M6 6l12 12M18 6 6 18', check: 'M5 12.5 10 17l9-10', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  chat: 'M4 5h16v11H10l-5 4v-4H4V5Z', left: 'M19 12H5m6-6-6 6 6 6', right: 'M5 12h14m-6-6 6 6-6 6', file: 'M12 16V5m-5 5 5-5 5 5M5 19h14',
}
export type IconName = keyof typeof paths
export const Icon = ({ name, fill }: { name: IconName; fill?: boolean }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
)
