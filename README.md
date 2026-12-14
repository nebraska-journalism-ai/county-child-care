# County child care

How much licensed child care each Nebraska county and community has, and how it changes from month to month. Built for local news organizations tracking the state of child care where they cover.

**Live app:** https://nebraska-journalism-ai.github.io/county-child-care/

## What it shows

- Statewide totals: licensed providers, licensed slots, and providers opened and closed since the last monthly roster.
- Every county: providers, licensed slots, change since last month, and the share of providers that currently take child care subsidy. Sortable, searchable and downloadable.
- One county: its cities, its providers by license type, and the providers that opened or closed since the last roster. Link straight to a county with `#county=Custer`.

## Data

Draws from [dhhs-child-care-roster](https://github.com/nebraska-journalism-ai/dhhs-child-care-roster), which parses the Nebraska DHHS Child Care Licensing Roster each month. `.github/workflows/refresh-data.yml` copies the two newest snapshots into `data/` on the 17th, checks their header and row count, and commits them.

Licensed slots are license capacity, not enrollment, and include school-age care up to 13. License-exempt care is not in the roster.

## Running it

No build step. Serve the folder (`python3 -m http.server`) and open http://localhost:8000. GitHub Pages serves it from the `main` branch.

## Before launch

- Add a favicon once the Workshop has a mark.
- Next idea: add Census counts of children under 5 by county to show children per licensed slot.
