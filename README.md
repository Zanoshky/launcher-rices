# Rice store for Hyprtile and Phosphor

Looks that people made for two Android launchers: [Hyprtile](https://zanoshky.github.io/hyprtile-launcher/), a tiling
desktop for your phone, and [Phosphor](https://zanoshky.github.io/phosphor-launcher/), a glowing terminal.

See them all on the [store page](https://zanoshky.github.io/launcher-rices/), or in the app: looks, rice store.

## Publish your look

1. In the app, open looks, then rice store.
2. Tap publish this look and give it a name.
3. GitHub opens with the form filled in. Send it.

A check reads the look at once and tells you if a line must change. Then Marko looks at it and puts it in the store.
Your look and your GitHub name become public.

You can also make a pull request. Add one file, `hyprtile/<name>.conf` or `phosphor/<name>.conf`, with these lines
at the top, then run `node scripts/rices.mjs build`:

```
# name: evening mint
# by: your GitHub name
# about: soft green glass over a dark lake
```

## What a look can hold

Only the options in `spec/`. Each one changes how the home screen looks. A look cannot run commands. It cannot
hold web addresses, places, accounts, notes or files. The app checks each look again with the same list, shows you
every change, and keeps your old look for undo.

## License

MIT. When you publish a look, you agree that everybody can use it under this license.
