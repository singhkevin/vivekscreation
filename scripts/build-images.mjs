// Pre-sizes every picture in public/images so the static site can serve small files
// without an image server. Output goes to public/_img (git-ignored, rebuilt on each build).
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const widths = JSON.parse(await fs.readFile('image-widths.json', 'utf8'))
const out = 'public/_img'
await fs.rm(out, { recursive: true, force: true })

const files = (await fs.readdir('public/images', { recursive: true })).filter((f) =>
  /\.(jpe?g|png|webp|avif)$/i.test(f)
)
let next = 0
async function worker() {
  while (next < files.length) {
    const file = files[next++]
    const target = path.join(out, 'images', file)
    await fs.mkdir(path.dirname(target), { recursive: true })
    let input
    try {
      input = await fs.readFile(path.join('public/images', file))
      await sharp(input).metadata()
    } catch (error) {
      console.warn(`skipped ${file}: ${error.message}`)
      continue
    }
    for (const width of widths) {
      await sharp(input)
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 78 })
        .toFile(`${target}.${width}.webp`)
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker))
console.log(`sized ${files.length} images`)
