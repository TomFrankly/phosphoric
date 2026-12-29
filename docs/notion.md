# Phosphoric in your Notion

Phosphoric can run inside Notion as a [custom block](https://developers.notion.com/custom-blocks/quickstart): the monitor sits on a Notion page, and what's on its screen are the pages of one of your databases. Open one, edit it, and it's edited in Notion.

## What you need

- Node 24 or later.
- A Notion workspace where Workers and custom blocks are on. The setup checks this first, and a workspace owner can turn them on.

## Set it up

Steps 2 and 4 are for a person: they sign in and handle a token. **Agents: stop there and ask. Never ask for the token in chat, and never put it in a file.**

1. Get the code, then install it and Notion's tools.

   ```sh
   git clone https://github.com/TomFrankly/phosphoric.git
   cd phosphoric
   npm install
   npm run notion:install
   ```

2. Sign in to Notion's command line. It opens a browser.

   ```sh
   notion/node_modules/.bin/ntn login
   ```

3. Build the block and publish it. To start with a new, empty database, give the page it should go in:

   ```sh
   npm run notion:deploy -- --page <link to a Notion page>
   ```

   To use a database you already have, give that instead. Nothing in it is changed or added:

   ```sh
   npm run notion:deploy -- --database <link to the database>
   ```

   Add `--dry-run` to see what it would do, and stop there. If a step fails, run the same command again and it goes on from there. At the end it gives you the link to a private page with Phosphoric on it.

4. Make the connection that Phosphoric reads and saves pages' text with. By itself, a custom block only gets a page's name and properties.
   1. In Notion's [Developer portal](https://app.notion.com/developers/connections), select **New connection**, and let it read, update and insert content.
   2. In its **Content access** tab, give it the database, and any other pages you want to open in the terminal.
   3. Open Phosphoric's page in Notion, approve `api.notion.com` (and `i.ytimg.com`, for thumbnails of YouTube videos), and paste the connection's token where the terminal asks for it.

To update it later, get the newest code, then run `npm install` and `npm run notion:deploy`.

## Using it

- **Any page the connection can read** opens, not only the database's: press F1 and choose *Open a Notion page by name or link*.
- **Links to Notion pages** open in the terminal. So do subpages, with a double-click.
- **F4** shows a page in Notion's own Markdown, which has everything the page has: colors, callouts, columns.
- **Deleting a page** moves it to Notion's Trash.

## What it does with your pages

- Only the blocks you change are sent, so the others keep their comments and links. What the editor has no block for (a synced block, an equation, a subpage) shows as a box and stays as it was.
- **Open in Notion**, on such a box, opens the page beside the block, at its top. Notion doesn't let a block go to a place in a page, or open Notion in a new tab, so **Copy link** copies that very block's address to paste. A YouTube video shows its thumbnail, and pressing play does the same.
- Videos uploaded to Notion play on the glass. Click one to play or pause it, or its bar to skip.
- A subpage can't be deleted from here. If you delete its box, it comes back at the end of the page.
- The open page is checked for changes made in Notion every 20 seconds, and when you come back to it. They join what you're writing. When both changed the same words, yours stay, and the other version is in Notion's page history.
- A save that fails is tried again every five seconds while the block is open. The status bar says so.

## The token

It's kept in your browser's storage for the block, and goes only to `api.notion.com`. You paste it once in each browser. To replace it, press F1 and choose *Connection token*.

Anyone who can open the block sees the list of pages with their own access to Notion, but needs a token of their own to read one.

## Limits

- The list shows up to 999 pages. Opening by name finds the others.
- Links to other sites open only if the block has been granted the site. Otherwise the link is copied.
- Files up to 20 MB can be added. Notion's free plan has a lower limit.
- Pictures and videos uploaded to Notion show. One from another site needs that site approved for the block, and the site has to allow it. Otherwise there's a frame that says it didn't load.
