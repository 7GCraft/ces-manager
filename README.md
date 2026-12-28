# CES Manager

> An Electron app to manage 7GCraft's ClanCraft CES

<p align="center"><img src="images/logo.png" alt="Logo"></p>

# Why

<img src="images/screenshot.jpg" alt="Screenshot">

<p align="justify">The creation of an economic system for ClanCraft was one of the most important steps in the development of ClanCraft. But as ClanCraft developed, there were more and more states and players. What once was an economy that was easily managed by a single person has become a large web of interconnected pieces and detailed calculations, one that no single person can hope to manage and calculate on their own.</p>

<p align="justify">The ClanCraft Division of the 7GCraft Server Operations designed a new economic system to replace the old State Economic System (SES) line, the Component Economic System (CES). and an app was conceived that could automate the process of seasonal calculations, by far the heaviest of the economic calculations. And thus was born the CES Manager app.</p>

## Windows releases and existing data

Windows releases package the application in `resources/app.asar`. This keeps
the application files together, but does not encrypt them or prevent changes.
The writable database is stored separately at `db/ces.db` beside the
executable. You can keep the release folder in Dropbox, provided it is writable.

On first launch, the app copies an old database from
`resources/app/db/ces.db` in the current release folder if present; otherwise,
it copies the database bundled with the release. It never replaces an existing
`db/ces.db`.

If upgrading from a release in a **different folder**, close the app and back
up the database. Before launching the new release, copy it to `db/ces.db`
beside the new executable (create the `db` folder if needed). Older unpackaged
releases stored it in `resources/app/db/ces.db`; portable releases store it in
`db/ces.db`. If you used the earlier ASAR build that stored data in
`%APPDATA%\ces\ces.db`, copy that file instead. If the destination already
exists, back it up and decide which copy to keep before replacing anything.
The app does not automatically import the `%APPDATA%` database.

Close the app before copying or backing up the database. When using Dropbox,
never open the same database on more than one computer at a time. After
closing the app, wait for Dropbox to finish syncing on both computers before
opening it elsewhere; otherwise, conflicts or database corruption can occur.

<!-- # Building the Latest Version
1. Pull the latest changes from the `production` branch
2. Open a command-line interpreter of your choice (e.g. Windows' cmd) and run the following command:

   `npx electron-packager ./ CES Application alpha-x.x.x --platform=win32 --arch=x64 --app-version=x.x.x`

   Be sure to replace the `x` with the proper version numbers. Here's an example for version alpha-0.1.3:
   
   `npx electron-packager ./ CES Application alpha-0.1.3 --platform=win32 --arch=x64 --app-version=0.1.3`
3. Run `CES.exe`

# Setting Up For Development
1. This project requires Node.js. If you don't have it, please download it from [here](https://nodejs.org/en/download/). This project was used at the latest with Node.js 14.5.4.
2. Clone this repository.
3. Using the command-line interpreter of your choice, navigate to the downloaded directory.
4. Run `npm ci` to download its dependencies.
 -->
