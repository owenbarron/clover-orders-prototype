# Orders admin prototype (CCC-3340)

Clickable prototype of the admin panel Orders screen for accountless checkouts (Clover, Holy Cross pilot).
All orders, cups and people are simulated. Use the "Viewing as" and "Scope" switches in the yellow bar.

Run locally: `node kit/server.mjs 4337`

## Home dashboard (Stadium tab)
`?view=home` opens Home as a native dashboard (no Looker iframe): an Overview tab (today's Home numbers, rebuilt) and a
Stadium tab built from Orders. Charts are React 18 + Recharts 2, which the admin panel already lists in package.json;
here they load from esm.sh with htm instead of JSX, so there's still no build step. Code: `dashboard.js`; simulated
season (19 events, ~18.7k cups, seeded): `stadium-data.js`. Chart colors were checked for colorblind safety and contrast.
