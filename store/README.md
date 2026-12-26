# Running the shop on this computer

You need Node.js and Docker Desktop, with Docker open. In this folder, run `npm install` once. Then:

| Command | What it does |
|---|---|
| `npm run db` | Starts the database. Do this first |
| `npm run dev` | Starts the shop at http://localhost:5190 |
| `npm run owner -- you@example.com` | Gives that email full admin access. Once per owner |
| `npm run owner -- you@example.com --reset` | The same, and clears a lost authenticator |
| `npm run db:stop` | Stops the database. Your data stays |
| `npm run test:security` | Attacks the database like an outsider would |
| `npm run test:login` | Goes through sign-in, account, admin and a purchase in Chrome. Needs `npm run build`, then `npm start` |
| `npm run test:products` | Adds, edits and deletes products in Chrome with good, broken and hostile files. Same needs |

Sign-in codes are not really emailed on this computer. They arrive in the test inbox at http://localhost:54324.

The admin is at http://localhost:5190/admin.

## Products

Add one at Products, Add a product. Files can be STL, 3MF, OBJ, JPG or PNG, up to 50 MB each. Photos and light 3D copies go to the public `shop` storage. The original 3D file goes to the private `originals` storage, and only an owner can download it.

The ten samples come with the database. `node scripts/models.mjs in.json out.bin [most triangles]` remakes their 3D files.

`.env.local` holds the keys. Never share it or put it online.
