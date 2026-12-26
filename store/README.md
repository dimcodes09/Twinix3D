# Running the shop on this computer

You need Node.js and Docker Desktop, with Docker open. In this folder, run `npm install` once. Then:

| Command | What it does |
|---|---|
| `npm run db` | Starts the database. Do this first |
| `npm run dev` | Starts the shop at http://localhost:5190 |
| `npm run bank` | Opens the practice bank in a second Terminal window, so paying online works without Razorpay keys |
| `npm run owner -- you@example.com` | Gives that email full admin access. Once per owner |
| `npm run owner -- you@example.com --reset` | The same, and clears a lost authenticator |
| `npm run db:stop` | Stops the database. Your data stays |
| `npm run test:security` | Attacks the database like an outsider would |
| `npm run test:login` | Goes through sign-in, account, admin and a purchase in Chrome. Needs `npm run build`, then `npm start` |
| `npm run test:products` | Adds, edits and deletes products in Chrome with good, broken and hostile files. Same needs |
| `npm run test:orders` | Order sums, coupons, last-piece races and payments, straight at the database |
| `npm run test:invoices` | Stages, invoice numbers and tax, the email queue and reviews, straight at the database. Run it on its own |
| `npm run test:delivery` | Follows orders from payment to delivery in Chrome, with every email. Same needs, with the practice bank closed. Not beside `test:requests`, because it changes the shop's state while it runs |
| `npm run test:checkout` | Buys things in Chrome: paid, failed, closed, forged, forgotten. Same needs, with the practice bank closed |
| `npm run test:requests` | Sends custom and bulk requests with good, wrong and large files, prices them and pays, in Chrome and at the database. Same needs, with the practice bank closed |

Sign-in codes are not really emailed on this computer. They arrive in the test inbox at http://localhost:54324.

The admin is at http://localhost:5190/admin.

## Products

Add one at Products, Add a product. Files can be STL, 3MF, OBJ, JPG or PNG, up to 50 MB each. Photos and light 3D copies go to the public `shop` storage. The original 3D file goes to the private `originals` storage, and only an owner can download it.

The ten samples come with the database. `node scripts/models.mjs in.json out.bin [most triangles]` remakes their 3D files.

## Custom and bulk requests

Customers send up to 5 files on Make your own or Bulk orders and get a private link to their request. You answer at Requests in the admin: look at the file in 3D, ask something, send a price, or say no. The customer gets an email each time. When they accept and pay, the request becomes a normal order.

A price holds until midnight of its last day. Changing a price ends the old one at once. While a customer is paying, the price cannot be changed for up to 20 minutes.

Their files are private, in the `requests` storage. Files that were never sent are deleted after 3 hours, and those of a request where nothing happened for 90 days, by the hourly timer below.

If a customer pays for a price that is not the current one, for example because their payment took long, the order waits under "To confirm" and is marked "Look at this". Confirm it, or refund the payment in Razorpay.

Razorpay accounts have a highest amount for one payment. Check yours before you send a very large price.

## Payments

`npm run db` sets up a practice bank for this computer. No money exists in it.

To use Razorpay's own test mode instead:

1. Make a Razorpay account and switch it to Test Mode. Under Account & Settings, API Keys, make a test key. It starts with `rzp_test_`.
2. In `.env.local`, delete the line `RAZORPAY_URL` and put your own values in `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
3. Restart the shop.

Keys that start with `rzp_live_` are refused until launch. Razorpay cannot reach this computer to say that money arrived. The shop then asks Razorpay itself when the customer returns, on the order page, and when you open Orders in the admin.

Once the shop is online, add the webhook `https://your-site/pay/razorpay` in Razorpay for `payment.authorized`, `payment.captured` and `order.paid`, with the same secret as `RAZORPAY_WEBHOOK_SECRET`. Also let a timer send a POST to `/pay/check` every hour with the header `Authorization: Bearer <CRON_SECRET>`. It also deletes old files of requests.

In Razorpay's payment capture settings, keep automatic capture on.

Unpaid orders keep their pieces for 20 minutes. The database then puts them back by itself.

## Invoices

Fill in "Your business" in Settings first. Without the name, address and state no order can be packed, because packing makes the invoice. Add the GSTIN only if the business is registered for GST.

## Emails

On this computer every email lands in the test inbox at http://localhost:54324. Nothing leaves the computer.

Once the shop is online:

1. Make a Resend account and add your own domain there. Resend shows which records to add where you bought the domain.
2. Set `RESEND_API_KEY`, `MAIL_FROM` (an address on that domain), `SITE_URL` and `LINK_SECRET` (any long random text, for the private links to orders and requests) on the server. If one is missing, no email goes out and the Orders page says so.
3. Let a timer send a POST to `/mail/send` every 5 minutes with the header `Authorization: Bearer <CRON_SECRET>`. Most emails go out at once. The timer sends the ones that failed the first time.

`.env.local` holds the keys. Never share it or put it online.
