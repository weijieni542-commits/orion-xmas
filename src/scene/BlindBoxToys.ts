import * as T from 'three'

const material = (color: number, roughness = 0.72) => new T.MeshStandardMaterial({ color, roughness })
const cream = material(0xffe7c8), snow = material(0xf5eaf0), dark = material(0x221e28, 0.38)
const red = material(0xb82542), tangerine = material(0xff9e42), blue = material(0x364554)
const tan = material(0xbd7956), biscuit = material(0xd99853), fur = material(0x855039)
const whiteBall = new T.SphereGeometry(1, 20, 14)

function part(root: T.Object3D, shape: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) {
  const mesh = new T.Mesh(shape, mat)
  mesh.position.set(x, y, z)
  root.add(mesh)
  return mesh
}

function oval(root: T.Object3D, mat: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
  const mesh = part(root, whiteBall, mat, x, y, z)
  mesh.scale.set(w, h, d)
  return mesh
}

function line(root: T.Object3D, mat: T.Material, width: number, coords: number[][]) {
  const curve = new T.CatmullRomCurve3(coords.map(([x, y, z]) => new T.Vector3(x, y, z)))
  return part(root, new T.TubeGeometry(curve, 12, width, 6), mat, 0, 0, 0)
}

function eye(root: T.Object3D, x: number, y: number, z: number, size = 0.012) {
  oval(root, dark, x, y, z, size, size * 1.23, size * 0.6)
  oval(root, snow, x - size * 0.28, y + size * 0.34, z + size * 0.5, size * 0.28, size * 0.28, size * 0.22)
}

function hat(root: T.Object3D, x: number, y: number, z: number, scale: number) {
  const cap = new T.Group()
  cap.position.set(x, y, z)
  cap.rotation.z = -0.26
  cap.scale.setScalar(scale)
  root.add(cap)
  part(cap, new T.LatheGeometry([
    new T.Vector2(0.074, 0), new T.Vector2(0.072, 0.026), new T.Vector2(0.054, 0.053),
    new T.Vector2(0.041, 0.074), new T.Vector2(0.010, 0.083),
  ], 20), red, 0, 0, 0)
  oval(cap, red, 0.032, 0.065, 0.004, 0.048, 0.022, 0.04).rotation.z = -0.28
  for (let i = 0; i < 16; i++) {
    const a = i * 2 * Math.PI / 16
    oval(cap, snow, Math.cos(a) * 0.068, 0, Math.sin(a) * 0.068, 0.022, 0.021, 0.022)
  }
  oval(cap, snow, 0.072, 0.057, 0.014, 0.026, 0.026, 0.026)
}

function penguin(root: T.Object3D) {
  oval(root, blue, 0, 0.144, 0, 0.10, 0.126, 0.079)
  oval(root, cream, 0, 0.128, 0.047, 0.074, 0.095, 0.044)
  oval(root, blue, 0, 0.259, 0.013, 0.089, 0.079, 0.072)
  for (const side of [-1, 1]) {
    oval(root, cream, side * 0.033, 0.251, 0.064, 0.043, 0.045, 0.027)
    eye(root, side * 0.033, 0.265, 0.087)
    oval(root, tangerine, side * 0.046, 0.019, 0.053, 0.038, 0.019, 0.053)
    oval(root, blue, side * 0.09, 0.15, 0.006, 0.034, 0.072, 0.031).rotation.z = side * 0.43
  }
  oval(root, tangerine, 0, 0.239, 0.09, 0.024, 0.015, 0.029)
  const scarf = part(root, new T.TorusGeometry(0.071, 0.014, 9, 22), red, 0, 0.193, 0.014)
  scarf.rotation.x = Math.PI / 2
  line(root, red, 0.016, [[0.038,0.191,0.08],[0.053,0.155,0.088],[0.059,0.121,0.075]])
  hat(root, -0.014, 0.321, 0.005, 0.85)
}

function snowman(root: T.Object3D) {
  oval(root, snow, 0, 0.108, 0, 0.10, 0.108, 0.088)
  oval(root, cream, 0, 0.236, 0, 0.081, 0.077, 0.074)
  for (const side of [-1, 1]) {
    eye(root, side * 0.031, 0.251, 0.066)
    line(root, fur, 0.009, [[side*0.07,0.132,0],[side*0.114,0.155,0.01],[side*0.155,0.211,0.015]])
    line(root, fur, 0.005, [[side*0.125,0.174,0.01],[side*0.155,0.173,0.03],[side*0.172,0.19,0.043]])
  }
  for (const y of [0.085, 0.138]) oval(root, dark, 0, y, 0.085, 0.011, 0.011, 0.008)
  part(root, new T.ConeGeometry(0.015, 0.055, 12), tangerine, 0, 0.228, 0.087).rotation.x = Math.PI / 2
  const cone = new T.Group()
  cone.position.set(0.005, 0.297, 0)
  cone.rotation.z = 0.24
  root.add(cone)
  part(cone, new T.ConeGeometry(0.061, 0.105, 24), biscuit, 0, 0.043, 0)
  const toast = material(0xaa6836)
  for (const sign of [-1, 1]) for (let i = 0; i < 8; i++) {
    line(cone, toast, 0.002, Array.from({length: 7}, (_, j) => {
      const t = j / 6, a = i * Math.PI / 4 + sign * t * 2
      const r = 0.060 * (1 - t * 0.87)
      return [r * Math.cos(a), -0.007 + t * 0.091, r * Math.sin(a)]
    }))
  }
  oval(cone, red, 0.006, 0.103, 0.002, 0.015, 0.016, 0.015)
}

function sheep(root: T.Object3D) {
  oval(root, cream, 0, 0.155, -0.016, 0.114, 0.101, 0.104)
  for (let i = 0; i < 25; i++) {
    const y = 1 - (i + 0.5) * 2 / 25, a = i * 2.39996, r = Math.sqrt(1-y*y), size = 0.037 + (i % 4) * 0.004
    oval(root, i % 3 ? cream : snow, Math.cos(a)*r*.105, .158+y*.089, Math.sin(a)*r*.091-.018, size, size, size)
  }
  oval(root, dark, 0, 0.216, 0.08, 0.063, 0.066, 0.052)
  for (const side of [-1, 1]) {
    oval(root, dark, side * .067, .233, .077, .047, .023, .022).rotation.z = side * .39
    oval(root, tan, side * .084, .235, .092, .022, .011, .008)
    oval(root, cream, side*.024, .23, .126, .012, .014, .006)
    eye(root, side*.025, .232, .132, .006)
    for (const z of [-.067, .047]) oval(root, dark, side*.055, .046, z, .027, .046, .025)
  }
  oval(root, tan, 0, .191, .127, .012, .008, .008)
  oval(root, snow, 0, .276, .066, .064, .034, .052)
  hat(root, 0.011, 0.304, 0.063, 0.83)
}

function bear(root: T.Object3D) {
  oval(root, fur, 0, .114, 0, .094, .087, .069)
  oval(root, tan, 0, .117, .055, .056, .059, .021)
  oval(root, fur, 0, .264, .005, .086, .073, .078)
  for (const side of [-1, 1]) {
    oval(root, fur, side*.065, .32, .003, .035, .035, .023)
    oval(root, tan, side*.068, .322, .02, .021, .022, .008)
    oval(root, fur, side*.069, .034, .038, .037, .034, .052)
    oval(root, fur, side*.083, .135, .007, .034, .061, .036).rotation.z = side*.45
    eye(root, side*.032, .27, .071, .011)
  }
  oval(root, tan, 0, .24, .072, .048, .029, .024)
  oval(root, dark, 0, .25, .092, .016, .011, .011)
  const visor = new T.MeshPhysicalMaterial({
    color: 0x91d4fa, transparent: true, opacity: 0.19, roughness: 0.14, metalness: 0.14, depthWrite: false,
  })
  oval(root, visor, 0, .27, .014, .115, .123, .108).renderOrder = 1
  const collar = part(root, new T.TorusGeometry(.084, .014, 10, 30), blue, 0, .175, .01)
  collar.rotation.x = Math.PI / 2
  const panel = part(root, new T.BoxGeometry(.052,.043,.013), blue, 0, .122, .076)
  panel.rotation.x = -.15
  const star = new T.Shape()
  for (let i=0;i<10;i++) {
    const a = Math.PI/2+i*Math.PI/5, r = i%2 ? .006 : .014
    if (!i) star.moveTo(Math.cos(a)*r,Math.sin(a)*r)
    else star.lineTo(Math.cos(a)*r,Math.sin(a)*r)
  }
  star.closePath()
  part(root, new T.ShapeGeometry(star), new T.MeshBasicMaterial({color: new T.Color(0xffc764).multiplyScalar(2)}), 0, .123, .084)
  const cloth = new T.PlaneGeometry(.195,.175,18,15)
  const vertices = cloth.attributes.position
  for (let i=0;i<vertices.count;i++) {
    const x=vertices.getX(i), y=vertices.getY(i)
    vertices.setXYZ(i, x*(.84-y*2.8), y, -.035 + y*.31 + (Math.cos(x*63)*.01))
  }
  cloth.computeVertexNormals()
  const cape = red.clone()
  cape.side = T.DoubleSide
  part(root, cloth, cape, 0, .104, -.036)
}

const styles = [penguin, snowman, sheep, bear]
const names = ['ChristmasPenguin', 'IceCreamSnowman', 'ChristmasSheep', 'SpaceTeddyBear']

export function buildBlindBoxToy(index: number) {
  const root = new T.Group()
  root.name = names[index]
  root.userData.interactable = 'toy'
  root.userData.boxIndex = index
  const figure = new T.Group()
  figure.name = 'ToyFigure'
  const motion = new T.Group()
  motion.name = 'ToyMotion'
  root.add(motion)
  motion.add(figure)
  styles[index](figure)
  return { root, motion, figure }
}
