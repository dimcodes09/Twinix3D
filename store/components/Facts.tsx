/* Facts about a page for Google and other machines. They are data, not a script: the browser never runs them. */
export const Facts = ({ html }: { html: { __html: string } }) => <script type="application/ld+json" dangerouslySetInnerHTML={html} />
