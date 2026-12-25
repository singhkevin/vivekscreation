// Points <Image> at the files made by scripts/build-images.mjs.
export default function imageLoader({ src, width }) {
  if (src.startsWith('/images/') && !src.endsWith('.svg')) {
    return `/_img${encodeURI(src)}.${width}.webp`
  }
  return src
}
