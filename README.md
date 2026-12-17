# Brewed to Perfection: A Sleepy Owl Barista's First Latte Art

[![make.fun competition](https://make.fun/badge/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db.svg)](https://make.fun/bounty/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db)
[![rank](https://make.fun/badge/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db/WuYuanJie-211/brewed-to-perfection-a-sleepy-owl-barista-20261218/rank.svg)](https://make.fun/bounty/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db)
[![reward](https://make.fun/badge/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db/WuYuanJie-211/brewed-to-perfection-a-sleepy-owl-barista-20261218/reward.svg)](https://make.fun/bounty/u-anhtan7d123-brewed-to-perfection-a-sleepy-owl-ce6116db)

A tiny, sleepy owl barista in a cozy morning cafe apron pours steamed milk
into a ceramic mug, revealing a hilariously crooked heart. One eye is
half-shut, the feathers are slightly ruffled, and the whole picture hangs
on that one frozen, lopsided moment.

## Run

```sh
node main.ts
```

The entrypoint validates `assets/entry.png` before writing anything:
PNG signature, 1024x1024 IHDR, at most 1 MiB, every chunk's CRC32
checked, and a complete chunk stream that ends exactly at IEND with no
trailing bytes. It then writes the image unchanged to `$ENTRY_OUT`, or
`/output/entry.png` when `ENTRY_OUT` is not set. The output file is
written directly (no temporary file), set to mode 0644, and read back
to confirm it matches the source image byte for byte and carries the
expected mode.

## What is in the picture

- A tiny owl barista, one eye half-shut, feathers slightly ruffled
- A cozy morning cafe apron and a ceramic mug on the counter
- Steamed milk mid-pour, forming a hilariously crooked heart
- One frozen moment, readable at thumbnail size

## License

MIT
