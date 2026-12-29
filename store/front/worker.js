/* The front door at the free address (your-name.pages.dev). It hands every visitor on to the shop, which has no address of its own. Pictures, styles and 3D files never come here: Cloudflare gives them out by itself (routes.json).
   Every upload also gets a second, odd address. Whoever opens that one is sent to the real one. */
export default {
  fetch(request, env) {
    const at = new URL(request.url); if (env.HOME && at.host !== env.HOME) { at.host = env.HOME; return Response.redirect(at.href, 308) }
    return env.SHOP.fetch(request)
  },
}
