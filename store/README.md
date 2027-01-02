# Running the shop on this computer

You need Node.js and Docker Desktop, with Docker open. In this folder, run `npm install` once. Then:

| Command | What it does |
|---|---|
| `npm run db` | Starts the database. Do this first |
| `npm run dev` | Starts the shop at http://localhost:5190 |
| `npm run bank` | Opens the practice bank and the practice courier in a second Terminal window, so paying, refunds and parcels work without any account |
| `npm run maker` | Opens the practice 3D maker in another Terminal window, so photo to 3D works without any account. Every photo becomes the same vase |
| `npm run owner -- you@example.com` | Gives that email full admin access. Once per owner |
| `npm run db:stop` | Stops the database. Your data stays |
| `npm run test:security` | Attacks the database like an outsider would |
| `npm run test:login` | Goes through sign-in, account, admin and a purchase in Chrome. Needs `npm run build`, then `npm start` |
| `npm run test:products` | Adds, edits and deletes products in Chrome with good, broken and hostile files. Same needs |
| `npm run test:orders` | Order sums, coupons, last-piece races and payments, straight at the database |
| `npm run test:invoices` | Stages, invoice numbers and tax, the email queue and reviews, straight at the database. Run it on its own |
| `npm run test:delivery` | Follows orders from payment to delivery in Chrome, with every email. Same needs, with the practice bank closed. Not beside `test:requests`, because it changes the shop's state while it runs |
| `npm run test:checkout` | Buys things in Chrome: paid, failed, closed, forged, forgotten. Same needs, with the practice bank closed |
| `npm run test:requests` | Sends custom and bulk requests with good, wrong and large files, prices them and pays, in Chrome and at the database. Same needs, with the practice bank closed |
| `npm run test:photos` | Turns photos into 3D in Chrome, with every limit, a maker that fails in every way, and strangers and customers who try to get the 3D file. Same needs, with the practice 3D maker closed. Run it on its own |
| `npm run test:returns` | Refunds, credit notes, returns, the print queue, parcels and customers, straight at the database. Run it on its own |
| `npm run test:parcels` | Cancels, refunds, prints, books parcels and sends things back in Chrome, also with answers that get lost. Same needs, with the practice bank closed |
| `npm run test:accounts` | Compares the accounts with sums worked out by hand, then uses Accounts, Stock and the monthly report in Chrome. Same needs, with the practice bank closed. Run it on its own |
| `npm run test:ui` | Small comforts that break without anybody noticing, in Chrome: the chat button, scrolling, sharing. Same needs |
| `npm run test:safety` | Too many tries, huge or false files, forged addresses, late payments. Same needs, with the practice bank closed |
| `npm run test:open` | Makes a copy of the shop, opens it as on the first day, and checks what Google, customers and robots get. Takes its own place, so nothing here changes |
| `npm run test:wa` | Makes a copy of the shop without paying online, and checks that people can order on WhatsApp instead. Nothing here changes |
| `npm run test:launch` | Checks the two commands below |
| `npm run cloud` | Builds a copy of the shop for Cloudflare and runs it on Cloudflare's own engine at http://localhost:5198. Nothing goes online. To test it: `SITE=http://localhost:5198 npm run test:checkout` |
| `npm run backup` | Saves the database and the shop's own files. Add `-- check` to prove that the newest copy works |
| `npm run check:live` | Says what is still missing before the shop may open |

Sign-in codes are not really emailed on this computer. They arrive in the test inbox at http://localhost:54324.

The admin is at http://localhost:5190/admin.

## Products

Add one at Products, Add a product. Files can be STL, 3MF, OBJ, JPG or PNG, up to 50 MB each. Photos and light 3D copies go to the public `shop` storage. The original 3D file goes to the private `originals` storage, and only an owner can download it. A product helper's own files can be read by that helper too, until the product is in the shop. A maker can download the files of prints that are waiting or running, and no others.

**Somebody else can add them for you.** In Settings, People with access, add their email as "Product helper" and send them the message that appears. They sign in at `/admin` and see only the products they added: no orders, customers, costs or accounts. What they add stays hidden. You find it at the top of Products under "To check", and it goes in the shop when you press Show or save it with "Put it in the shop". After that only an owner can change it. To let them change it again, hide it. "Owner" in the same list gives full access, also to money and customers. Send them the picture guide too: `guides/How-to-add-a-product.pdf`. For everybody who helps run the shop there is the handbook: `guides/Running-the-shop.pdf`. It explains every page, the daily work and what to do when something goes wrong.

**Signing in to the admin** takes an emailed code, for 12 hours at a time. There is no password and no second step, so whoever can open an owner's mailbox can open the admin: protect it with Google's 2-Step Verification. A lost or stolen phone: Settings, People with access, Switch off. That ends every sign-in of that person at once, and after Switch on they need a new code.

The ten samples come with the database. `node scripts/models.mjs in.json out.bin [most triangles]` remakes their 3D files.

## Custom and bulk requests

Customers send up to 5 files on Make your own or Bulk orders and get a private link to their request. You answer at Requests in the admin: look at the file in 3D, ask something, send a price, or say no. The customer gets an email each time. When they accept and pay, the request becomes a normal order.

A price holds until midnight of its last day. Changing a price ends the old one at once. While a customer is paying, the price cannot be changed for up to 20 minutes.

Their files are private, in the `requests` storage. Files that were never sent are deleted after 3 hours, and those of a request where nothing happened for 90 days, by the hourly timer below.

If a customer pays for a price that is not the current one, for example because their payment took long, the order waits under "To confirm" and is marked "Look at this". Confirm it, or cancel it, and the money goes back.

Razorpay accounts have a highest amount for one payment. Check yours before you send a very large price.

## Photo to 3D

On Make your own, a customer can turn a photo into a 3D model, see it from all sides in any colour, and ask for a price. It is closed for customers until you open it at Photo to 3D in the admin. While it is closed, you can use it yourself: sign in to the shop, not the admin, with your owner email, and add a photo on Make your own.

**The 3D file never leaves the server.** It lies in the private `solids` storage. The server draws 36 pictures of it, and the customer's browser gets only those. Pictures can be copied, like any picture on a screen, but they are not a 3D file. You can save the print file at Photo to 3D and in the request. A maker gets it with the open print job.

**Limits.** One model a day for each customer, after a code by email, and three before they have to ask for a price. A photo that did not work does not count, up to three tries a day. For the whole shop there is a daily number you set yourself.

**Look at every model before you send a price.** An AI guesses the sides it cannot see. Loose crumbs, and the photo's shadow when it was built too, are left out by themselves. The admin says how many separate pieces and open edges the rest has.

Photo and model are deleted after 7 days, or with the files of the request.

To connect the real maker:

1. On Hugging Face, open Settings, Access Tokens, and make a token that can only read. Put it in `.env.local` as `HF_TOKEN`. Never send it to anybody. For tools of other people use a second account made only for this: the key goes to them with every photo, so it must open nothing of yours.
2. Set `PHOTO3D_URL` to the address of a Direct3D-V3 tool, `https://<owner>-direct3d-v3.hf.space`, and restart the shop.
3. A tool of somebody else is fine for your own tests. The shop does not let customers' photos go there. For customers, make your own copy with Duplicate this Space, set its address, and add `PHOTO3D_OWN=yes`.

Once the shop is online, let a timer send a POST to `/custom/photo/work` every minute with the header `Authorization: Bearer <CRON_SECRET>`. Most models start at once. The timer picks up those that were left behind. The hourly `/pay/check` deletes old ones.

## Payments

`npm run db` sets up a practice bank for this computer. No money exists in it.

To use Razorpay's own test mode instead:

1. Make a Razorpay account and switch it to Test Mode. Under Account & Settings, API Keys, make a test key. It starts with `rzp_test_`.
2. In `.env.local`, delete the line `RAZORPAY_URL` and put your own values in `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
3. Restart the shop.

Keys that start with `rzp_live_` are refused until launch. Razorpay cannot reach this computer to say that money arrived. The shop then asks Razorpay itself when the customer returns, on the order page, and when you open Orders in the admin.

Once the shop is online, add the webhook `https://your-site/pay/razorpay` in Razorpay for `payment.authorized`, `payment.captured`, `order.paid`, `refund.created`, `refund.processed` and `refund.failed`, with the same secret as `RAZORPAY_WEBHOOK_SECRET`. Also let a timer send a POST to `/pay/check` every hour with the header `Authorization: Bearer <CRON_SECRET>`. It also follows refunds and parcels, and deletes old files.

In Razorpay's payment capture settings, keep automatic capture on.

Unpaid orders keep their pieces for 20 minutes. The database then puts them back by itself.

**Until paying online is switched on**, people can order on WhatsApp: on the product page, in the bag, at checkout, and to accept your price for a request. The chat opens with the order written in it. This needs a WhatsApp number in Settings, and stops by itself once the Razorpay keys are there and the shop is built again. An order made in a chat is not in Orders. Write it down at Accounts, Add by hand, as an offline sale.

## Cancelling, refunds and returns

**Cancelling.** Customers cancel by themselves on their order page until printing starts. After that an owner can, until the parcel is sent. Paid money goes back through Razorpay at once, and pieces go back on the shelf. If the order came from a request, you can send a new price for it afterwards.

**Refunds.** Open the order, then Money back. You can give back a part or all of it, never more than came in. Razorpay keeps its fee, and the bank needs 5 to 7 working days. If Razorpay says no, for example because your balance there is too low, the order is marked "Look at this", and you can try again. Refunds you make on Razorpay's own page are written down here too. Cash orders you pay back yourself, by UPI or bank, and then write down the payment number.

**Credit notes.** When money has gone back for an order with an invoice, a credit note is made by itself, `CN/26-27/00001`, without gaps. While a refund is still with the bank there is none yet, because it can still fail. It cannot be changed or deleted, like the invoice.

**Returns.** Customers ask on their order page within 7 days of delivery. Broken or wrong pieces need a photo. You answer with money back, a new piece, or no with a reason. A new piece goes into the print queue by itself if none is on the shelf. The UPI ID a cash customer gives you is deleted once the return is closed. If the piece never comes, or you paid the money back another way, close the return yourself in the order.

## Print queue

Every confirmed order that needs printing shows up by itself, by colour and by the day it is due. Press Start, then Done. If a print fails, write down how many grams went to waste. The order moves to printing with the first Start. Done and failed prints take their grams off your filament by themselves.

## Accounts

Only owners see Accounts. Orders write themselves down there:

- **A sale** counts on the day you mark the order as packed, because that is when its invoice is made. Money that goes back counts on the day of its credit note.
- **Costs that come by themselves:** making each piece, one box per order, the Shiprocket price, Razorpay's fee, failed prints, and new pieces for broken ones.
- **Costs you type in:** expenses such as ads, repairs, rent or website, and what a courier took when you sent a parcel without Shiprocket. The page asks for those under "Fill these in".
- **Offline sales** you add under "Add by hand". Pieces come off the shelf, or their filament is taken off.

Profit = selling price − discount − GST − making − packing − shipping − payment fee − refunds − other expenses.

Bills for filament, electricity and boxes are listed, but not taken off a second time. They are already inside the making and packing cost.

**Do this first:** open Accounts, My costs. The four numbers there are starting guesses. Until you save your own, the profit is a guess too. New orders use the new numbers, old orders keep theirs.

"On its way" is money you have earned that is not in your bank yet. Tick it off when it arrives. An amount with a minus is money you gave back after that: Razorpay takes it off your next payout, and keeps its fee. A wrong entry is crossed out, never changed, so you can always see what happened. The monthly report shows the same numbers on paper or as a PDF.

This is for running the shop. It does not replace the books your CA (chartered accountant) keeps.

## Filament and stock

Add each spool once at Stock with "Add a spool I have" (weigh it and take off the empty reel) or "I bought filament". After that the grams go down by themselves when a print is done or fails. The price of a spool decides what a gram costs in new orders.

A colour is marked "Low" below 300 g, or a number you choose, and also when the print queue needs more than there is. Ready pieces are marked below 5. The number beside Stock in the menu says how many things are low.

Printed something to keep ready? Press "Printed for the shelf", so its filament is taken off too. Typed a wrong number? Open the list "Printed for the shelf" at the bottom of Stock and take it back, then write it down again. Do not correct it by weighing, because that would look like lost or won filament. Makers can count spools, add prints and take them back, but they never see a price.

## Parcels

On this computer a practice courier stands in for Shiprocket. `npm run bank` opens it together with the bank. At http://localhost:5192 you play the courier: pick a parcel up, deliver it, or bring it back.

While the shop is a preview, parcels only work with the practice courier. For real parcels, at launch:

1. Make a Shiprocket account, finish its KYC, add your pickup address and put money in its wallet.
2. In Shiprocket, under Settings, API, make an API user with its own email and password. Set them as `SHIPROCKET_EMAIL` and `SHIPROCKET_PASSWORD` on the server, and delete `SHIPROCKET_URL`.
3. Under Settings, API, Webhooks, add `https://your-site/parcel/news` and a long random text as the token. Set the same text as `SHIPROCKET_HOOK_TOKEN`.
4. With more than one pickup address, set the name of the right one as `SHIPROCKET_PICKUP`.

If Shiprocket's answer to a booking gets lost, the shop asks again before you cancel the order or send it another way, and once an hour after that. A parcel that was booked after all shows up in the order, where you can cancel it. If a new piece for a return is lost on the way, it goes back into the print queue by itself.

Without Shiprocket everything still works: choose "Send it", pick the courier and type the number. The shop also prints an address label.

Bringing a returned piece back from the customer is not booked by the shop. The customer sends it, or you book the pickup in Shiprocket.

## Google and link previews

The shop makes its own list of pages, its product facts for Google, and a picture for every link shared in WhatsApp. While it is a preview, it asks Google to stay away.

Once it is open:

1. Add the site in Google Search Console, choose "HTML tag", and set the code as `GOOGLE_SITE_VERIFICATION`. Build again and press Verify.
2. There, under Sitemaps, add `https://your-site/sitemap.xml`.
3. After a few days, look at Pages and at Merchant listings. They say what Google could not read.

## Invoices

Fill in "Your business" in Settings first. Without the name, address and state no order can be packed, because packing makes the invoice. Add the GSTIN only if the business is registered for GST.

## Emails

On this computer every email lands in the test inbox at http://localhost:54324. Nothing leaves the computer.

Once the shop is online:

1. Make a Resend account and add your own domain there. Resend shows which records to add where you bought the domain.
2. Set `RESEND_API_KEY`, `MAIL_FROM` (an address on that domain), `SITE_URL` and `LINK_SECRET` (any long random text, for the private links to orders and requests) on the server. If one is missing, no email goes out and the Orders page says so.
3. Let a timer send a POST to `/mail/send` every 5 minutes with the header `Authorization: Bearer <CRON_SECRET>`. Most emails go out at once. The timer sends the ones that failed the first time.

## Copies of the data

`npm run backup` writes to `../backups/daily`, once `.env.live` has `DATABASE_URL` from the online shop, otherwise from this computer. It keeps the newest 30. Do it every day, and `npm run backup -- check` once a month: it builds an empty shop, puts the copy in and counts every table.

The copies hold names, addresses and phone numbers. Keep this computer locked and encrypted (FileVault), and never put them online. Nobody can sign in with what is inside. Photos and files from customers are left out, because we promise to delete those.

If the online database is ever lost: make a new Supabase project, run `npx supabase db push --db-url <its address>`, put the new project's address and keys in `.env.live`, then run `RESTORE_URL=<its address> RESTORE_FILES=yes npm run backup -- restore`. That brings back the data, the pictures and the 3D files. It refuses a database that is in use.

## On Cloudflare

`npm run build` and `npm start` stay the normal way on this computer. For Cloudflare the same shop is packed differently, and four things are worth knowing:

- **Finished pages** are kept for five minutes. A sale or a change in the admin marks them as old, and the next visitor gets a new one. `open-next.config.ts` says where they are kept.
- **Memory is small** (128 MB). So files that customers send and get go through the server piece by piece: `worker.mjs` and `lib/server/body.ts`. Anything else over 9 MB is refused. A new page that takes large files needs its address in `worker.mjs`.
- **Visitors' addresses** come from Cloudflare itself (`lib/server/address.ts`), not from anything a visitor can write.
- **Work after an answer** may last 30 seconds. Longer work, like photo to 3D, is done by the timer.

To ring a timer while `npm run cloud` runs: `curl "http://localhost:5198/cdn-cgi/handler/scheduled?cron=7+*+*+*+*"`. The last line of its output says what happened. `test:delivery` fails there in one place, because it starts a second, normal copy of the shop that hears nothing from the first.

## Putting it online

`npm run online` builds a fresh copy of the shop, sends it to Cloudflare and tells you the address. Run it again for every new version. It needs `npx wrangler login` once, and `store/.env.live` with the online database's address and keys, `SITE_URL` and two new secrets. `npm run online -- check` only looks. The first time takes about six minutes, and a new address answers with error 522 now and then until all of Cloudflare's servers know it.

- **Free address.** With `SITE_URL=https://your-name.pages.dev` the shop itself has no address. Visitors come through a small front door (`front/`), which also hands out the pictures and styles, so those do not count towards the free plan's 100,000 visits a day.
- **Your own domain.** Put it in `SITE_URL` once Cloudflare looks after the domain. The front door is then left out.
- **Database first.** After a new file in `supabase/migrations`, run `npx supabase db push --remote=<DATABASE_URL>` before `npm run online`.
- **What the free plan means.** Finished pages wait in Cloudflare's key-value store, at most 1,000 changes a day, and every visit may use 10 milliseconds of computing. Measured online: most pages use 5 to 30 milliseconds, now and then one 250, and a 15 MB file 370. Cloudflare let all of that pass in a short test, but it may refuse such visits (error 1102) when there are many. That is enough to show the shop and add products. Take the paid plan before you open for orders.

To try the front door on this computer: `npm run cloud -- front`.

## Opening day

Do these in order. `npm run check:live` tells you which are left.

1. **Database.** Make a Supabase project in Mumbai. Run `npx supabase link`, `npx supabase db push` and `npx supabase config push`. Before the last one, change `supabase/config.jsonc`: your own address in place of `localhost`, `token_verifications` 30 and `token_refresh` 150. The large numbers there are for tests on this computer. Under Authentication, set your own email sender (Resend, SMTP), because the built-in one sends only 2 emails an hour, and under Rate Limits switch on IP address forwarding. Start empty: no test orders, because invoice numbers may not have gaps.
2. **Settings for the server.** Copy `.env.example` to `.env.live` and fill it in. Make every secret new. Nothing from `.env.local` may be used again.
3. **Robot check.** Make a Turnstile widget in Cloudflare for your domain and set both keys. It guards checkout, requests and sign-in codes.
4. **Razorpay.** Finish KYC and make live keys. Add the webhook with a new secret and delete the one from the tests. Ask for the highest amount of one payment. Allow only `your-site` as the website.
5. **Emails and parcels.** See above.
6. **Your business.** Fill in Settings, with the person who answers complaints. Replace the four guesses under Accounts, My costs. Count your spools at Stock. Add your own products and hide the samples.
7. **Rules.** A CA or lawyer reads the Help page: returns, privacy, terms.
8. **Hosting.** Sign in with `npx wrangler login`, then `npm run online`. See "Putting it online" above. For the opening use the paid plan and your own domain in `SITE_URL`.
9. **Timers.** They are part of the shop (`wrangler.jsonc` and `worker.mjs`) and start by themselves: emails every 5 minutes, payments, refunds, parcels and old files every hour, photo to 3D every minute. Look at Cloudflare, Workers, your shop, Logs: each says what it did. Without Cloudflare, send a POST with `Authorization: Bearer <CRON_SECRET>` to `/mail/send`, `/pay/check` and `/custom/photo/work`.
10. **Try it.** Sell the last piece of something and see the page say so. Send a 50 MB file with a request, three at the same time. Look at the shop on a real iPhone and a low-cost Android.
11. **Open.** Set `NEXT_PUBLIC_SHOP_OPEN=yes`, build, and run `npm run check:live` until nothing is missing.
12. **One real order.** Buy something small, check the email, the invoice and Accounts, then refund it. Run `npm run backup` and its check.

`.env.local` and `.env.live` hold the keys. Never share them or put them online.
