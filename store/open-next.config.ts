import { defineCloudflareConfig } from '@opennextjs/cloudflare'
import pages from '@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache'
import queue from '@opennextjs/cloudflare/overrides/queue/do-queue'
import tags from '@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache'
/* Turns the built shop into one that Cloudflare can run. Finished pages wait in Cloudflare's key-value store (KV), which is free without a card. A sale marks them as old in D1, and the next visitor gets a new one. */
export default defineCloudflareConfig({ incrementalCache: pages, queue, tagCache: tags })
