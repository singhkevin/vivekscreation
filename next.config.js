const widths = require('./image-widths.json')

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Plain HTML/CSS/JS files in out/. Nothing runs on Node.js in production.
  output: 'export',
  images: {
    loader: 'custom',
    loaderFile: './image-loader.js',
    imageSizes: widths.filter((w) => w < 640),
    deviceSizes: widths.filter((w) => w >= 640),
  },
}

module.exports = nextConfig
