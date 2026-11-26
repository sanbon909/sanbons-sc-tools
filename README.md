# Sanbon's SC Tools

**Version 1.0.8**

A small, dark-mode Windows desktop app for Star Citizen players. It has six tabs:

| Tab | What it answers |
| --- | --- |
| [Cargo](#cargo) | Where can I sell (or buy) this commodity? |
| [Blueprints](#blueprints) | What does it take to craft this, and how does material quality change it? |
| [Where to Buy](#where-to-buy) | Which shops sell this ship, weapon, armor or component? |
| [Mining](#mining) | Which rock is this, going by its scanner signature? |
| [Where to Mine](#where-to-mine) | Where does this mineral spawn, and how likely is it? |
| [Items](#items) | How do ship weapons and components compare? |

## Download

Grab the latest Windows build from the [Releases](../../releases) page, unzip it anywhere, and run `Sanbons SC Tools.exe`. No installer needed.

The build isn't code-signed, so Windows SmartScreen may warn you the first time. Click **More info → Run anyway**.

## Cargo

![Cargo tab](docs/cargo.png)

Type a commodity and see every terminal in the 'verse where you can **sell** it. Flip the **Sell / Buy** toggle beside the name to see where you can buy it instead.

For each terminal you get:

- **Location**: terminal name, plus the planet or moon it's on
- **System**: Stanton, Pyro, Nyx and so on
- **Price / SCU**: the latest price reported by the community, and how long ago
- **Demand**: how much the terminal wants it (or how much stock it has, in Buy mode)
- **Sell up to**: how many SCU the terminal will take
- **Box sizes**: the SCU container sizes the terminal accepts

Filter by system or by the box size you carry, and click any column header to sort. The **Refresh** button in the header pulls the latest UEX prices.

## Blueprints

![Blueprints tab](docs/blueprints.png)

Search for a crafting blueprint to see:

- **Materials needed**: each part, its material and the amount
- **How to unlock**: the missions that reward the blueprint, with faction, mission type, system and the reputation you need
- **Dismantle returns**: what you get back if you break the item down

The **Material quality** card has a slider (0 to 1000) for each material and an "All materials" slider. **Item stats** shows how each stat changes compared with crafting from quality 500 materials, in green for better and red for worse.

## Where to Buy

![Where to Buy tab](docs/where-to-buy.png)

Search any ship, ship rental, personal weapon, attachment, armor, undersuit, clothing, ship weapon, ship component, utility or mining tool, or food and drink item (commodities are on the Cargo tab instead). Pick an item to see every shop that sells or rents it, with location, system, price and when that price was last reported. The cheapest shops are marked.

This tab has its own **Update shop data** button. It downloads the shop list the first time you open the tab, then only when you press that button, so the header Refresh doesn't touch it.

## Mining

![Mining tab](docs/mining.png)

A quick reference of mining rock radar signatures. Each row is a rock type, and columns 1 to 6 are the signature you'll see for a cluster of that many rocks. Search by rock name, rarity or a number from your scanner, filter by rarity, and click a column to sort.

This table is built into the app and doesn't need a download.

## Where to Mine

![Where to Mine tab](docs/where-to-mine.png)

Search a mineral to see every planet, moon, asteroid belt or outpost where it spawns, with:

- **Chance**: the share of rocks at that location that are this mineral (the best spot is marked)
- **Quality**: the range of material quality you can find there
- **Found in**: which rock types carry it, and at what percentage

Filter by how you mine (**Ship**, **Ground vehicle** or **By hand**), or switch to browsing **by location** to see everything a place offers. The tab has its own **Update mining data** button and downloads only on first open or when you press it.

## Items

![Items tab](docs/items.png)

Compare ship **Weapons, Missiles, Shields, Power Plants, Coolers, Quantum Drives and Radars** side by side. Each category shows all of its stats as columns (DPS, alpha damage, range, shield HP and regen, power output, quantum speed and so on). Search by name, maker or type, filter by size, click a column to sort, and scroll sideways for more columns.

The tab has its own **Update item data** button and downloads only on first open or when you press it.

## Where the data comes from

- **Cargo** and **Where to Buy** use the public [UEX](https://uexcorp.space) API. Prices, stock and demand are crowd-reported by UEX users, so they can be out of date. If a terminal shows "Not reported", nobody has submitted data for it yet.
- **Blueprints**, **Where to Mine** and **Items** use the [Star Citizen Wiki API](https://api.star-citizen.wiki), which reads its data from the game files.
- **Mining** is a built-in table.

Every tab keeps a local copy of its data, so the app still opens and works if you're offline. No account or API token is needed.

## Run or build from source

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm start            # run the app
npm run package:win  # build a portable Windows app into dist/
```

The UI is plain HTML, CSS and JavaScript in `app/` (one file per tab), with a thin Electron shell in `main.js`.

## What's new

See the [changelog](CHANGELOG.md).

## Credits

- Market and shop data: [UEX Corp](https://uexcorp.space). Huge thanks to the UEX team and everyone who submits prices.
- Blueprint, mining location and item data: the [Star Citizen Wiki](https://star-citizen.wiki) community, via the [Star Citizen Wiki API](https://api.star-citizen.wiki). Used with credit for non-commercial purposes.
- Built with [Electron](https://www.electronjs.org).

## Disclaimer

This is an unofficial fan-made tool. It is not affiliated with, endorsed by, or connected to Cloud Imperium Games, Roberts Space Industries, UEX, or the Star Citizen Wiki. Star Citizen® is a registered trademark of Cloud Imperium Rights LLC.

## License

[MIT](LICENSE)
