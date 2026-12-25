# Design samples
Run `npm install` once, then `npm run dev`, and open http://localhost:5180/sample-1.html (also 2, 3, 4).
Products, names and prices are placeholders. All 3D models are original, sculpted in `scripts/sculpt.mjs`.

To share: `npm run build` makes `dist/`, which works from any folder or host. The shared page is https://claude.ai/artifact/YK29fDodPE5np6LAZcrCVM

`add-product.html` is the automatic theme demo. The theme rules live in `src/theme.js`, which has no dependencies, so the real store can use it as it is. Sample 2 uses the same rules.
