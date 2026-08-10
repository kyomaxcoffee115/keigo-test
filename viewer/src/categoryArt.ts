const svgDataUri = (paths: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none" stroke="#f4a340" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`,
  )}`;

const artwork = {
  camera: svgDataUri(
    '<path d="M24 57h31l11-16h29l11 16h30v62H24z"/><circle cx="80" cy="88" r="25"/><path d="M120 70h1"/>',
  ),
  lens: svgDataUri(
    '<path d="M48 30h64l14 18v64l-14 18H48L34 112V48z"/><ellipse cx="80" cy="80" rx="32" ry="43"/><circle cx="80" cy="80" r="18"/><path d="M48 52h64M48 108h64"/>',
  ),
  lighting: svgDataUri(
    '<path d="M80 28v16M42 44l11 11M118 44l-11 11M29 80h16M115 80h16M42 116l11-11M118 116l-11-11"/><circle cx="80" cy="80" r="28"/><path d="M80 108v24M58 132h44"/>',
  ),
  audio: svgDataUri(
    '<rect x="62" y="28" width="36" height="66" rx="18"/><path d="M49 74v4a31 31 0 0 0 62 0v-4M80 109v24M61 133h38"/><path d="M70 48h20M70 62h20"/>',
  ),
  grip: svgDataUri(
    '<path d="M80 26v72M80 44L38 128M80 44l42 84M80 98v30"/><circle cx="80" cy="28" r="8"/><path d="M27 132h22M111 132h22M69 132h22"/>',
  ),
  accessory: svgDataUri(
    '<rect x="48" y="36" width="64" height="88" rx="8"/><path d="M66 28v16M94 28v16M66 116h28M62 58h36v40H62z"/>',
  ),
  default: svgDataUri(
    '<rect x="25" y="49" width="110" height="77" rx="10"/><path d="M25 72h110M60 49V38h40v11M48 92h64v34H48z"/>',
  ),
};

export const categoryArtwork = (categoryName: string | null | undefined) => {
  const name = categoryName?.toLocaleLowerCase("ja-JP") ?? "";
  if (/カメラ|camera/.test(name)) return artwork.camera;
  if (/レンズ|lens/.test(name)) return artwork.lens;
  if (/照明|ライト|lighting|light/.test(name)) return artwork.lighting;
  if (/音声|音響|オーディオ|マイク|audio|sound/.test(name))
    return artwork.audio;
  if (/特機|グリップ|三脚|grip|tripod/.test(name)) return artwork.grip;
  if (/アクセサリ|バッテリー|ケーブル|メディア|accessory/.test(name)) {
    return artwork.accessory;
  }
  return artwork.default;
};
