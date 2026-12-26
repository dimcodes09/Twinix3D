export const Stars = ({ n }: { n: number }) => <span className="starline" role="img" aria-label={`${n} of 5 stars`}>{'★★★★★'.slice(0, n)}<i>{'★★★★★'.slice(n)}</i></span>
