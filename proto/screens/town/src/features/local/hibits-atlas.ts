export type TownLv = 1 | 2 | 3 | 4 | 5
export type Frames = { urls: string[]; w: number; h: number }

type Pen = CanvasRenderingContext2D
const bins = { blue: '#4B9CE2', green: '#58B872', yellow: '#F2C94C', red: '#E8685A' }
const ink = '#364958'
const cream = '#fff7dc'

function canvas(w: number, h: number): Pen {
  const surface = document.createElement('canvas')
  surface.width = w
  surface.height = h
  const pen = surface.getContext('2d')
  if (!pen) throw new Error('Canvas 2D unavailable')
  pen.imageSmoothingEnabled = false
  return pen
}

function dot(p: Pen, color: string, x: number, y: number, w = 1, h = w) {
  p.fillStyle = color
  p.fillRect(x, y, w, h)
}

function pattern(base: string, paint: (p: Pen) => void): ImageData {
  const p = canvas(32, 32)
  dot(p, base, 0, 0, 32)
  paint(p)
  return p.getImageData(0, 0, 32, 32)
}

export function grassPattern(lv: TownLv): ImageData {
  return pattern('#add5ad', p => {
    for (let y = 0; y < 32; y += 8) {
      for (let x = y % 16; x < 32; x += 16) dot(p, '#b4dcb4', x, y, 8)
    }
    for (let i = 0; i < 16; i++) {
      const x = (i * 11) % 30
      const y = (i * i + 4 * i + 3) % 30
      dot(p, '#92c49e', x, y, 1, 2)
      dot(p, '#cce9b5', x + 1, y, 1, 2)
    }
    if (lv >= 3) {
      dot(p, '#fffef1', 5, 12, 2)
      dot(p, '#ffdf76', 23, 26, 2)
    }
    if (lv >= 4) dot(p, '#fffef1', 25, 4, 2)
    if (lv === 5) dot(p, '#ffdf76', 12, 21, 2)
  })
}

export function groundPattern(): ImageData {
  return pattern('#f2e5c9', p => {
    for (let y = 1; y < 32; y += 4) {
      for (let x = y % 8; x < 32; x += 8) {
        dot(p, '#dccba9', x, y)
        dot(p, '#fff4da', x + 1, y)
      }
    }
  })
}

export function waterPattern(): ImageData {
  return pattern('#86ced0', p => {
    for (let y = 2; y < 32; y += 8) {
      const x = (y * 3) % 32
      dot(p, '#bdebe2', x, y, 2, 1)
      dot(p, '#dcfaf0', (x + 2) % 32, y - 1, 2, 1)
      dot(p, '#69babe', (x + 14) % 32, y + 3, 4, 1)
    }
  })
}

export function wallPattern(lit: boolean): ImageData {
  return pattern('#c9caba', p => {
    for (let y = 0; y < 32; y += 4) {
      for (let x = y % 8 - 8; x < 32; x += 8) {
        dot(p, (x + y) % 16 ? '#e7e5cf' : '#dce0ca', x, y, 7, 3)
      }
    }
    for (let y = 4; y < 32; y += 16) {
      for (let x = 6; x < 32; x += 8) {
        dot(p, '#829991', x, y, 2, 3)
        dot(p, lit && (x + y / 2) % 16 === 8 ? '#ffda78' : '#a5beb5', x, y + 1, 2)
      }
    }
  })
}

function frames(w: number, h: number, count: number, draw: (p: Pen, f: number) => void): Frames {
  const urls = Array.from({ length: count }, (_, f) => {
    const p = canvas(w, h)
    draw(p, f)
    return p.canvas.toDataURL('image/png')
  })
  return { urls, w, h }
}

function shadow(p: Pen, cx: number, y: number, radius: number) {
  for (let x = -radius; x < radius; x++) {
    const r = Math.round(2 * Math.sqrt(1 - ((x + 0.5) / radius) ** 2))
    dot(p, '#34594e38', cx + x, y - r, 1, 2 * r + 1)
  }
}

function shade(color: string, light: number): string {
  const rgb = parseInt(color.slice(1), 16)
  const channel = (shift: number) => Math.round(((rgb >> shift) & 255) * light)
  return `rgb(${channel(16)},${channel(8)},${channel(0)})`
}

function voxel(p: Pen, cx: number, y: number, width: number, height: number, color: string) {
  const left = shade(color, 0.86)
  const right = shade(color, 0.70)
  const edge = shade(color, 0.54)
  const depth = Math.floor(width / 2)
  for (let i = 0; i < width; i++) {
    const x = cx - width / 2 + i
    const inset = Math.floor(Math.abs(x + 0.5 - cx) / 2)
    const rim = y + depth - inset
    dot(p, edge, x, y + inset, 1, depth - 2 * inset + height + 1)
    if (i === 0 || i === width - 1) continue
    dot(p, color, x, y + inset + 1, 1, depth - 2 * inset)
    dot(p, x < cx ? left : right, x, rim + 1, 1, height - 1)
  }
}

function leaves(p: Pen, x: number, y: number, width: number, color: string) {
  voxel(p, x, y, width, 6, color)
  dot(p, '#d8ef9e', x - 3, y + 2, 2, 1)
  dot(p, '#c4e899', x, y + 3)
  dot(p, '#46865c', x - 4, y + width / 2 + 1, 2)
}

export function stationSprite(): Frames {
  return frames(56, 52, 1, p => {
    shadow(p, 28, 47, 21)
    voxel(p, 28, 20, 54, 3, '#f4e6c5')
    for (let x = 17; x <= 41; x += 8) leaves(p, x, 19, 12, '#8bc778')
    voxel(p, 12, 17, 6, 12, '#b88759')
    leaves(p, 12, 9, 20, '#64b87e')
    leaves(p, 12, 2, 14, '#a3d578')
    Object.values(bins).forEach((color, i) => {
      const x = 10 + 12 * i
      const y = i === 0 || i === 3 ? 24 : 28
      shadow(p, x, y + 15, 7)
      voxel(p, x, y + 3, 10, 8, color)
      voxel(p, x, y, 12, 2, color)
      dot(p, ink, x - 2, y + 3, 4, 1)
      dot(p, cream, x - 3, y + 9, 2, 3)
    })
  })
}

export function treeSprite(i: 0 | 1): Frames {
  return frames(36, 42, 1, p => {
    shadow(p, 18, 38, 13)
    voxel(p, 18, 20, 8, 15, '#c39062')
    if (i === 0) {
      leaves(p, 18, 11, 30, '#6ebc78')
      leaves(p, 11, 8, 16, '#92cd75')
      leaves(p, 21, 2, 20, '#acdb81')
    } else {
      leaves(p, 18, 15, 26, '#519f80')
      leaves(p, 18, 8, 20, '#69b991')
      leaves(p, 18, 1, 14, '#96d49d')
    }
  })
}

export function shrubSprite(): Frames {
  return frames(20, 20, 1, p => {
    shadow(p, 10, 17, 9)
    leaves(p, 8, 3, 14, '#86c979')
    leaves(p, 14, 7, 10, '#a4da82')
    dot(p, cream, 6, 7, 2)
    dot(p, '#ffda72', 15, 11, 2)
  })
}

function face(p: Pen, y: number, happy: boolean) {
  for (const x of [10, 16]) {
    dot(p, ink, x, y, 2, happy ? 1 : 3)
    if (happy) dot(p, ink, x - 1, y + 1)
    else dot(p, '#ffffff', x, y)
    dot(p, '#ff94a1', x === 10 ? 9 : 18, y + 3)
  }
}

function feet(p: Pen, y: number, stride: number, color: string, phase: number) {
  dot(p, color, 8 + stride, y - Number(phase === 1), 4, 3)
  dot(p, color, 15 - stride, y - Number(phase === 3), 4, 3)
}

export function animalSprite(k: 'frog' | 'fox' | 'duck'): { walk: Frames; react: Frames } {
  const color = { frog: '#91e4b3', fox: '#ffe7b7', duck: '#fffefa' }[k]
  function pose(react: boolean) {
    return frames(28, 28, react ? 2 : 4, (p, f) => {
      const y = 6 - (react ? 2 * f : f % 2)
      const stride = react ? 0 : [2, 0, -2, 0][f]
      shadow(p, 14, 25, 11)
      if (k === 'fox') {
        voxel(p, 23, y + 7 + stride, 8, 6, '#edac68')
        voxel(p, 24, y + 5 + stride, 6, 3, cream)
      }
      feet(p, y + 17, stride, k === 'duck' ? '#edac46' : shade(color, 0.65), react ? 0 : f)
      voxel(p, 14, y + 7, 12, 5, color)
      voxel(p, 14, y, 18, 7, color)
      if (k === 'frog') {
        voxel(p, 10, y + 1, 6, 4, color)
        voxel(p, 18, y + 1, 6, 4, color)
        voxel(p, 14, y - 3, 14, 2, '#62ba71')
        dot(p, '#3e8b56', 15, y - 4, 2, 3)
      } else if (k === 'fox') {
        for (const x of [8, 20]) {
          voxel(p, x, y - 2, 6, 5, '#f6bd7b')
          dot(p, '#ffaba3', x - 1, y + 1, 2, 3)
        }
        dot(p, ink, 13, y + 12, 2)
        for (let i = 0; i < 5; i++) dot(p, '#508767', 17 - i, y + 14 + i, 2, 1)
        voxel(p, 9, y + 13, 8, 3, '#79c697')
        dot(p, cream, 7, y + 17, 2)
      } else {
        voxel(p, 13, y + 11, 8, 2, '#ffbe4e')
        voxel(p, 21, y + 10 - f % 2, 6, 4, color)
      }
      face(p, y + 8, react)
    })
  }
  return { walk: pose(false), react: pose(true) }
}

export function binSprite(k: 'blue' | 'green' | 'yellow' | 'red'): { walk: Frames; jump: Frames } {
  function pose(jump: boolean) {
    return frames(24, 26, jump ? 2 : 4, (p, f) => {
      const y = jump ? 3 - f : 4 - f % 2
      shadow(p, 12, 23, 10)
      feet(p, y + 17, jump ? -1 : [1, 0, -1, 0][f], ink, jump ? 0 : f)
      voxel(p, 12, y + 3, 16, 7, bins[k])
      const lid = jump ? y - 2 * f : y
      voxel(p, 12, lid, 18, 2, bins[k])
      dot(p, ink, 9, lid + 4, 6, 2)
      p.translate(-2, 0)
      face(p, y + 11, jump)
    })
  }
  return { walk: pose(false), jump: pose(true) }
}

export function truckSprite(): Frames {
  return frames(40, 32, 2, (p, f) => {
    shadow(p, 20, 29, 17)
    voxel(p, 19, 12, 26, 3, '#647d84')
    voxel(p, 14, 1 + f, 24, 10, '#b1e0a9')
    voxel(p, 28, 11 + f, 20, 6, '#72baeb')
    voxel(p, 28, 8 + f, 16, 6, '#88c8ed')
    for (let i = 0; i < 6; i++) {
      const y = 16 + f - Math.floor(i / 2)
      dot(p, '#426a83', 27 - i, y, 1, 4)
      dot(p, '#527e93', 28 + i, y, 1, 4)
      dot(p, '#c5edf3', 28 + i, y)
    }
    dot(p, cream, 29, 23 + f, 2)
    dot(p, cream, 35, 20 + f, 2)
    for (const [x, y] of [[8, 20], [22, 24], [33, 22]]) {
      voxel(p, x, y, 6, 4, ink)
      dot(p, '#a5bac3', x - 1, y + 3, 2)
      dot(p, cream, x - f, y + 3 + f)
    }
  })
}

export function bubbleSprite(k: 'recycle' | 'heart' | 'spark'): string {
  const marks = {
    recycle: ['....##.....', '...####..#.', '...##.###..', '..##..####.', '.#.........', '###.....##.', '.##..#...##', '##..##...##', '##########.', '.....#.....'],
    heart: ['...........', '..###.###..', '.#########.', '.#########.', '.#########.', '..#######..', '...#####...', '....###....', '.....#.....'],
    spark: ['.....#.....', '.....#..#..', '....###....', '....###....', '..#######..', '###########', '..#######..', '....###....', '....###....', '.....#.....', '.....#.....'],
  }
  const color = { recycle: '#348e66', heart: '#ef7382', spark: '#f7b238' }[k]
  return frames(18, 18, 1, p => {
    dot(p, '#65948b', 1, 3, 15, 10)
    dot(p, '#65948b', 3, 1, 11, 14)
    dot(p, '#65948b', 6, 14, 3, 3)
    dot(p, cream, 2, 4, 13, 8)
    dot(p, cream, 4, 2, 9, 12)
    dot(p, cream, 7, 14, 1, 2)
    marks[k].forEach((line, y) => {
      for (let x = 0; x < line.length; x++) if (line[x] === '#') dot(p, color, x + 3, y + 3)
    })
  }).urls[0]
}

export function slotUrl(file: string): string {
  return `${import.meta.env.BASE_URL}assets/diorama/${file}`
}

export function colorTreeSprite(i: 0 | 1 | 2 | 3): Frames {
  const color = ['#B6E572', '#51C79A', '#F7AFC6', '#F5CA6E'][i]
  return frames(32, 38, 1, p => {
    shadow(p, 16, 34, 12)
    voxel(p, 16, 18, 8, 13, '#C39062')
    voxel(p, 16, 9, 28, 6, color)
    voxel(p, 10, 7, 16, 5, color)
    voxel(p, 19, 1, 20, 7, color)
    dot(p, '#ffffff66', 15, 5, 2, 1)
    dot(p, '#ffffff66', 18, 4)
    dot(p, '#ffffff66', 7, 11, 2, 1)
  })
}

const flowerColors = ['#FFDA72', '#F7AFC6', '#FFFEF1']

export function propSprite(k: 'flowers' | 'bush' | 'bench' | 'lamp'): Frames {
  return frames(20, 20, 1, p => {
    shadow(p, 10, 16, k === 'lamp' ? 5 : 9)
    if (k === 'flowers') {
      flowerColors.forEach((color, i) => {
        const x = 4 + 5 * i
        const y = i === 1 ? 5 : 9
        dot(p, '#46865C', x, y + 2, 1, 14 - y)
        dot(p, '#78B961', x - 2, y + 3, 2)
        dot(p, '#59985B', x + 1, y + 4, 2)
        dot(p, color, x, y, 2)
      })
    } else if (k === 'bush') {
      leaves(p, 10, 3, 16, '#8DD57A')
    } else if (k === 'bench') {
      for (const x of [4, 14]) dot(p, '#536B68', x, 5, 2, 12)
      dot(p, '#905E43', 2, 4, 16, 5)
      dot(p, '#E9AF70', 3, 5, 14, 2)
      dot(p, '#905E43', 1, 10, 18, 4)
      dot(p, '#F5C78A', 2, 10, 16, 2)
    } else {
      voxel(p, 10, 13, 8, 1, '#70938C')
      dot(p, '#425F62', 9, 7, 2, 9)
      dot(p, '#425F62', 6, 4, 8, 6)
      dot(p, '#FFDB82', 7, 5, 6, 4)
      dot(p, cream, 8, 6, 2)
      voxel(p, 10, 0, 8, 1, '#70938C')
    }
  })
}

export function stationVariant(i: 0 | 1 | 2 | 3): Frames {
  return frames(36, 34, 1, p => {
    shadow(p, 18, 30, 17)
    if (i === 0 || i === 3) {
      for (const x of [6, 28]) dot(p, '#86634b', x, 11, 2, 12)
      voxel(p, 18, 3, 30, 2, i === 0 ? '#86dbc1' : '#ffcc91')
      if (i === 0) {
        voxel(p, 32, 14, 6, 4, '#ec996d')
        voxel(p, 32, 11, 8, 3, '#86cf73')
      } else {
        leaves(p, 6, 11, 12, '#8dd57a')
        dot(p, ink, 20, 5, 6, 4)
        dot(p, ink, 23, 2, 4)
        dot(p, cream, 24, 3, 2, 4)
        dot(p, ink, 25, 3)
        dot(p, '#ffad47', 27, 5, 2, 1)
        dot(p, '#94b9ce', 21, 6, 3, 2)
      }
    } else if (i === 1) {
      dot(p, '#a77450', 2, 14, 31, 3)
      for (let x = 3; x < 33; x += 5) {
        dot(p, '#ca9560', x, 11, 3, 10)
        dot(p, cream, x, 11, 2, 8)
      }
      for (let n = 0; n < 5; n++) {
        const x = 4 + n * 4
        const y = 7 + n % 2 * 2
        dot(p, '#438c59', x, y, 1, 14 - y)
        dot(p, '#78bd69', x - 2, y + 3, 2)
        dot(p, flowerColors[n % 3], x - 1, y - 1, 3)
        dot(p, '#e68b46', x, y)
      }
      dot(p, '#935f48', 27, 8, 2, 12)
      dot(p, '#935f48', 22, 3, 12, 8)
      dot(p, cream, 23, 4, 10, 6)
      dot(p, '#489967', 26, 6, 5, 2)
      dot(p, '#489967', 25, 7, 2)
    } else {
      for (const x of [6, 19]) dot(p, ink, x, 9, 2, 11)
      for (const y of [8, 14]) {
        dot(p, '#905e43', 4, y, 19, 4)
        dot(p, '#f5c78a', 5, y, 17, 2)
      }
      dot(p, '#425f62', 28, 8, 2, 13)
      dot(p, '#425f62', 25, 4, 8, 7)
      dot(p, '#ffdb82', 26, 5, 6, 5)
      dot(p, cream, 27, 7, 2)
      voxel(p, 29, 1, 8, 1, '#70938c')
    }
    Object.values(bins).forEach((color, n) => {
      const x = 6 + 8 * n
      const y = n === 0 || n === 3 ? 18 : 21
      voxel(p, x, y + 2, 6, 6, color)
      voxel(p, x, y, 8, 2, color)
      dot(p, ink, x - 2, y + 2, 4, 1)
      dot(p, cream, x - 2, y + 7, 2)
    })
  })
}

export function landmarkSprite(i: 0 | 1 | 2 | 3): Frames {
  return frames(64, 64, 1, p => {
    shadow(p, 32, 57, 29)
    voxel(p, 32, 29, 60, 2, i === 3 ? '#aade83' : '#f7e7cc')
    if (i === 3) {
      for (const [x, y] of [[32, 1], [16, 14], [48, 17]]) {
        voxel(p, x, y + 19, 8, 15, '#c39062')
        leaves(p, x, y + 9, 30, '#55b18a')
        leaves(p, x - 5, y + 5, 20, '#80cd79')
        leaves(p, x + 3, y, 20, '#b6e572')
      }
      leaves(p, 29, 41, 16, '#8bc778')
      flowerColors.forEach((color, n) => dot(p, color, 24 + n * 4, 46 + n % 2, 2))
      return
    }
    const width = i === 0 ? 32 : 44
    const roof = i === 2 ? 6 : 17
    const height = 57 - roof - width / 2
    voxel(p, 32, roof, width, height, ['#8ce1eb', '#ffdfac', '#ffc3b6'][i])
    for (let d = 3; d < width / 2 - 2; d++) {
      const y = roof + width / 2 - Math.floor(d / 2)
      for (let row = 3; row < height - 4; row += 8) {
        if (d % 7 === 1 || (i !== 0 && d % 7 === 2)) continue
        const glass = i === 0 ? 6 : 4
        dot(p, '#478ca7', 31 - d, y + row, 1, glass)
        dot(p, '#9fe6ed', 31 - d, y + row + 1, 1, glass - 1)
        dot(p, '#396780', 32 + d, y + row, 1, glass)
        dot(p, '#72b6ce', 32 + d, y + row + 1, 1, glass - 1)
        if (d % 7 === 4) dot(p, '#e8ffff', 31 - d, y + row + 1, 1, 2)
      }
    }
    if (i === 0) {
      voxel(p, 32, 18, 24, 2, '#aade83')
      voxel(p, 32, 12, 6, 10, '#c39062')
      leaves(p, 32, 5, 22, '#64b87e')
      leaves(p, 30, 1, 16, '#acdb81')
    } else if (i === 1) {
      for (let y = 0; y <= 20; y++) {
        const r = Math.round(Math.sqrt(400 - (20 - y) ** 2))
        dot(p, '#508e99', 31 - r, 9 + y, 2 * r + 2, 1)
        dot(p, '#abeee0', 32 - r, 9 + y, r, 1)
        dot(p, '#78c8c2', 32, 9 + y, r, 1)
      }
      dot(p, '#eafff7', 21, 17, 4, 2)
      dot(p, '#eafff7', 19, 19, 2, 4)
      dot(p, ink, 31, 2, 2, 8)
      dot(p, '#f78e8e', 33, 2, 8, 4)
      dot(p, '#508e99', 11, 29, 42, 2)
      dot(p, cream, 12, 28, 40, 2)
    } else {
      voxel(p, 32, 4, 46, 3, '#fce4d7')
      voxel(p, 26, 4, 12, 5, '#afc8df')
      voxel(p, 40, 10, 10, 3, '#9bd1b4')
    }
    voxel(p, 32, 44, 10, 9, '#56859a')
    voxel(p, 32, 42, 14, 2, cream)
    dot(p, '#ffda72', 30, 54, 1, 2)
    for (const x of [10, 54]) leaves(p, x, 35, 12, '#8bc778')
  })
}

function cloudPuff(p: Pen, x: number, y: number, r: number) {
  for (let d = -r; d <= r; d++) {
    const h = Math.round(Math.sqrt(r * r - d * d))
    dot(p, '#c5e3f6', x + d, y - h, 1, 2 * h + 3)
    dot(p, '#fffefa', x + d, y - h, 1, 2 * h + 1)
  }
}

export function cloudSprite(i: 0 | 1): Frames {
  return frames(i === 0 ? 48 : 36, 24, 1, p => {
    if (i === 0) {
      cloudPuff(p, 20, 10, 10)
      cloudPuff(p, 32, 12, 8)
      cloudPuff(p, 41, 15, 5)
    } else {
      cloudPuff(p, 22, 12, 9)
      cloudPuff(p, 30, 16, 4)
    }
    cloudPuff(p, 8, 14, 7)
    cloudPuff(p, 15, 16, 5)
  })
}

export function birdSprite(): Frames {
  return frames(18, 14, 2, (p, f) => {
    dot(p, ink, 1, 5, 4, 3)
    dot(p, ink, 4, 6, 10, 4)
    dot(p, ink, 11, 3, 5, 6)
    dot(p, cream, 5, 7, 8, 2)
    dot(p, cream, 12, 4, 3, 4)
    dot(p, ink, 14, 5)
    dot(p, '#ffab45', 16, 6, 2, 1)
    for (let n = 0; n < 4; n++) {
      const y = f === 0 ? 6 - n * 2 : 7 + n * 2
      dot(p, '#496b85', 6 - n, y, 6 - n, 1)
      dot(p, '#a6d7ea', 7 - n, y + (f === 0 ? 1 : -1), 5 - n, 1)
    }
  })
}

function sprout(p: Pen, x: number, y: number) {
  dot(p, '#42845b', x, y, 1, 4)
  dot(p, '#42845b', x - 4, y - 1, 4, 3)
  dot(p, '#aade74', x - 4, y - 1, 3, 2)
  dot(p, '#42845b', x + 1, y - 2, 4, 3)
  dot(p, '#83cd68', x + 2, y - 2, 3, 2)
}

export function balloonSprite(): Frames {
  return frames(32, 40, 1, p => {
    for (const x of [12, 19]) dot(p, '#93634a', x, 25, 1, 9)
    voxel(p, 16, 31, 10, 3, '#e8ad70')
    const radii = [5, 9, 11, 13, 14, 14, 14, 14, 13, 12, 10, 8, 6, 4]
    radii.forEach((r, n) => {
      const y = n * 2
      const panel = Math.round(r * 0.45)
      dot(p, '#567d81', 16 - r, y, 2 * r, 2)
      dot(p, '#98e1c4', 17 - r, y + Number(n === 0), r - 1, 2)
      dot(p, '#72bdae', 16, y + Number(n === 0), r - 1, 2)
      dot(p, cream, 16 - panel, y + Number(n === 0), panel * 2, 2)
    })
    sprout(p, 15, 12)
    dot(p, '#ffb18c', 12, 26, 8, 2)
    dot(p, '#98694e', 12, 28, 8, 1)
  })
}

export function mascotSprite(): Frames {
  return frames(28, 32, 1, p => {
    cloudPuff(p, 6, 24, 5)
    cloudPuff(p, 21, 23, 6)
    voxel(p, 14, 5, 20, 10, '#83d8f4')
    voxel(p, 11, 6, 10, 2, '#91d776')
    voxel(p, 20, 10, 6, 3, '#81cc73')
    dot(p, '#6cbb72', 5, 14, 3, 5)
    dot(p, '#6cbb72', 7, 16, 2, 2)
    sprout(p, 14, 3)
    face(p, 15, false)
    dot(p, ink, 13, 19, 2, 1)
    cloudPuff(p, 14, 26, 3)
    cloudPuff(p, 9, 25, 4)
    cloudPuff(p, 18, 25, 4)
  })
}

const GROUND = { 1: ['#CDCDC9', '#C0C0BC', '#DBDAD4'], 2: ['#E4E1C8', '#D8D5B8', '#F3EDD8'], 3: ['#DDF0CB', '#D0E8BB', '#FFF8E8'], 4: ['#C6EAA8', '#B6E096', '#FFF8E8'], 5: ['#B0E48A', '#9FDA78', '#FFF3B0'] } as const
const PARK = { 1: ['#B7BBB1', '#ABAFA5'], 2: ['#CDD8A6', '#C1CD98'], 3: ['#BCE49A', '#B0DB8D'], 4: ['#9EDA7B', '#90D06D'], 5: ['#8AD269', '#7CC85C'] } as const

export function groundPixelPattern(lv: TownLv): ImageData {
  const [base, shade, spot] = GROUND[lv]
  return pattern(base, p => {
    for (let y = 1; y < 32; y += 5) {
      for (let x = y % 8; x < 31; x += 8) dot(p, shade, x, y, 2, 1)
    }
    dot(p, spot, 5, 8, 2)
    dot(p, spot, 24, 13, 2)
    dot(p, spot, 13, 28, 2)
  })
}

export function parkPixelPattern(lv: TownLv): ImageData {
  return pattern(PARK[lv][0], p => {
    for (let i = 0; i < 16; i++) dot(p, PARK[lv][1], (i * 11) % 31, (i * 7) % 31, 2)
    if (lv >= 3) {
      flowerColors.forEach((color, i) => dot(p, color, 5 + 10 * i, [12, 25, 5][i], 2))
    }
  })
}

/** 큰길 양옆에 이어지는 꽃길 */
export function flowerEdgePattern(): ImageData {
  return pattern('#79C765', p => {
    for (let i = 0; i < 10; i++) dot(p, '#5FB255', (i * 13) % 30, (i * 19) % 30, 2)
    const petals = ['#F58FB0', '#FFFEF1', '#FFDA72', '#B78BE8']
    petals.forEach((color, i) => {
      const x = [1, 17, 9, 24][i], y = [2, 6, 18, 22][i]
      dot(p, color, x, y + 2, 8, 4)
      dot(p, color, x + 2, y, 4, 8)
      dot(p, i === 2 ? '#E0913A' : '#EDB53C', x + 3, y + 3, 2)
    })
  })
}

/** 땅에 놓는 작은 것들: 꽃 무더기 셋, 새싹, 쓰레기 둘 */
export function groundSprite(k: 'pink' | 'white' | 'violet' | 'sprout' | 'bag' | 'can'): ImageData {
  const p = canvas(24, 22)
  if (k === 'bag') {
    dot(p, '#36495833', 2, 18, 20, 3)
    for (const [x, y, w, h] of [[7, 1, 4, 5], [13, 1, 4, 5], [9, 5, 6, 3], [5, 8, 14, 2], [3, 10, 18, 9]]) dot(p, ink, x, y, w, h)
    dot(p, '#F4F1E6', 8, 2, 2, 3); dot(p, '#F4F1E6', 14, 2, 2, 3)
    dot(p, '#E8685A', 10, 6, 4, 1)
    dot(p, '#F4F1E6', 6, 9, 12, 2); dot(p, '#F4F1E6', 4, 11, 16, 7)
    dot(p, '#D3CFC0', 15, 11, 5, 7); dot(p, '#D3CFC0', 4, 16, 16, 2)
    dot(p, '#8FBF9B', 8, 12, 6, 3)
  } else if (k === 'can') {
    dot(p, '#36495833', 2, 17, 20, 3)
    dot(p, ink, 3, 11, 10, 7); dot(p, '#E8685A', 4, 12, 7, 5); dot(p, '#E9EDF0', 11, 12, 1, 5)
    dot(p, ink, 14, 6, 6, 12); dot(p, ink, 15, 3, 4, 3); dot(p, '#A9D6EE', 15, 7, 4, 10); dot(p, '#FFFEF1', 15, 10, 4, 3)
  } else if (k === 'sprout') {
    dot(p, '#36495822', 5, 18, 14, 3)
    dot(p, '#4F9A55', 11, 9, 2, 10)
    dot(p, '#4F9A55', 3, 5, 8, 5); dot(p, '#8DD57A', 3, 4, 7, 4); dot(p, '#8DD57A', 6, 8, 5, 2)
    dot(p, '#4F9A55', 13, 3, 8, 5); dot(p, '#A9E58C', 14, 2, 7, 4); dot(p, '#A9E58C', 13, 6, 5, 2)
  } else {
    const petal = { pink: '#F58FB0', white: '#FFFEF1', violet: '#B78BE8' }[k]
    dot(p, '#36495822', 2, 18, 20, 3)
    dot(p, '#4F9A55', 2, 13, 20, 6); dot(p, '#6DBB62', 4, 11, 16, 6)
    for (const [x, y] of [[2, 8], [9, 3], [16, 8], [9, 11]]) {
      dot(p, shade(petal, 0.82), x, y + 1, 7, 5); dot(p, petal, x, y + 1, 7, 3); dot(p, petal, x + 1, y, 5, 5)
      dot(p, '#F2B632', x + 2, y + 1, 3, 2)
    }
  }
  return p.getImageData(0, 0, 24, 22)
}

export function waterPixelPattern(lv: TownLv): ImageData {
  const wave = lv === 1 ? '#A9BCC4' : '#9FDFEC'
  return pattern(lv === 1 ? '#9AAFB8' : '#8CD9E8', p => {
    for (let y = 3; y < 32; y += 8) {
      const x = (y * 3) % 28
      dot(p, wave, x, y, 2, 1)
      dot(p, wave, x + 2, y - 1, 2, 1)
      dot(p, wave, (x + 14) % 30, y + 3, 2, 1)
    }
  })
}

export function windowOverlayPattern(): ImageData {
  return pattern('transparent', p => {
    dot(p, '#496D791C', 5, 6, 2)
    dot(p, '#496D791C', 21, 6, 2)
    dot(p, '#496D791C', 13, 22, 2)
  })
}
