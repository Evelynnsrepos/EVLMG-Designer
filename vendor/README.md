# Vendored packages

`xlsx-0.20.3.tgz`: SheetJS Community Edition 0.20.3 (Apache-2.0, license inside the package), for opening and
saving `.xlsx` files. SheetJS publishes current versions only on its own site, not on npm (npm stops at 0.18.5,
which has known bugs when opening files), so the package is kept here.

- Source: https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
- SHA-256: `8dc73fc3b00203e72d176e85b50938627c7b086e607c682e8d3c22c02bb99fe8`

To update: download the new tarball from cdn.sheetjs.com, check its license, replace the file and run
`npm install --save file:vendor/xlsx-<version>.tgz`.
