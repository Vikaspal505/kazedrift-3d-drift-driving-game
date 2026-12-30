import assert from 'node:assert/strict'
import module from 'node:module'
import { pathToFileURL } from 'node:url'

const threeUrl = pathToFileURL('./vendor/package/build/three.module.js').href
module.registerHooks({
  resolve(specifier, ctx, next) {
    if (specifier === 'three') return { url: threeUrl, shortCircuit: true }
    return next(specifier, ctx)
  }
})

// Minimal Canvas mock for procedural textures in Node
globalThis.document = {
  createElement: () => ({
    width: 128,
    height: 128,
    getContext: () => ({
      clearRect() {}, fillRect() {}, beginPath() {}, arc() {}, moveTo() {}, lineTo() {},
      closePath() {}, fill() {}, stroke() {},
      createRadialGradient: () => ({ addColorStop() {} })
    })
  })
}

const T = await import('three')
const { bend } = await import('../src/atlas.js')
const { resetDrive, stepDrive } = await import('../src/drive.js')
const { createDamageSystem } = await import('../src/damage.js')
const { createWindSystem, createSmokePool } = await import('../src/smoke_fx.js')
const { createDestructibles } = await import('../src/destructibles.js')
const { createPoliceSystem } = await import('../src/police.js')
const { createGamepadAdapter } = await import('../src/gamepad.js')

// 1. Driving physics & nitro boost
const sport = { speed: 0, driveMode: 0 }
resetDrive(sport)
for (let i = 0; i < 600; i++) stepDrive(sport, 1 / 120, 0, true, false, false, 'road', 0, false)
assert.ok(sport.speed * 3.6 > 200, 'SPORT mode should exceed 200 km/h in 5s')

const raceNitro = { speed: 0, driveMode: 1 }
resetDrive(raceNitro)
for (let i = 0; i < 600; i++) stepDrive(raceNitro, 1 / 120, 0, true, false, false, 'road', 0, true)
assert.ok(raceNitro.speed * 3.6 > 450, 'RACE mode with Nitro should exceed 450 km/h')
console.log('PASS drive.js')

// 2. Damage system (anti-spam, deformation, detach, repair)
const dScene = new T.Scene()
const root = new T.Group()
const model = new T.Group()
root.add(model)
const bMat = new T.MeshStandardMaterial({ color: 0x235988 })
bMat.name = 'Paint'
const bumper = new T.Mesh(new T.BoxGeometry(1.9, 0.5, 0.6, 4, 4, 4), bMat)
bumper.name = 'Object_41'
bumper.position.set(0, 0.3, -2.1)
model.add(bumper)
const origZ = bumper.geometry.attributes.position.array[2]

const dmg = createDamageSystem(dScene, { root, model }, { floor: () => 0 }, { volume: 0 }, () => {})
const car = { x: 0, y: 0, z: 0, yaw: 0, speed: 20 }
dmg.hit(0, 0.5, -2.1, 1.5, 0, -1, car, 1.0)
assert.equal(dmg.health, 100, 'Small bump should deal no damage')
dmg.hit(0, 0.5, -2.1, 25, 0, -1, car, 2.0)
const afterFirst = dmg.health
dmg.hit(0, 0.5, -2.1, 25, 0, -1, car, 2.05)
assert.equal(dmg.health, afterFirst, 'Cooldown must prevent duplicate frame damage')
assert.notEqual(bumper.geometry.attributes.position.array[2], origZ, 'Vertices must deform')
dmg.repair()
assert.equal(dmg.health, 100, 'Repair must restore health')
assert.equal(bumper.geometry.attributes.position.array[2], origZ, 'Repair must restore vertices')
console.log('PASS damage.js')

// 3. Smoke & wind system
const sScene = new T.Scene()
const wind = createWindSystem()
const pool = createSmokePool(sScene, 16)
pool.emit({ x: 0, y: 1, z: 0, vx: 0, vy: 1.5, vz: 0, life: 2 })
wind.update(0.1, 1.0)
pool.update(0.1, 0.1, wind, 0)
assert.equal(pool.activeCount, 1, 'Smoke particle should be active')
pool.clear()
assert.equal(pool.activeCount, 0, 'Smoke pool should clear')
console.log('PASS smoke_fx.js')

// 4. Destructibles
const pScene = new T.Scene()
const dest = createDestructibles(pScene, { floor: () => 0 }, () => {})
assert.ok(dest.count >= 50, 'Should spawn roadside destructible props')
const first = pScene.children.find(c => c.isGroup && Math.abs(c.position.z - 960) < 5)
dest.update(1 / 60, { x: first.position.x, z: first.position.z, yaw: 0, speed: 24 }, 1.0)
assert.ok(dest.brokenCount >= 1, 'Impact should break roadside prop')
dest.resetAll()
assert.equal(dest.brokenCount, 0, 'resetAll must restore props')
console.log('PASS destructibles.js')

// 5. Police AI & collision
const polScene = new T.Scene()
let policeHits = 0
const pol = createPoliceSystem(polScene, { floor: () => 0 }, { policeEnabled: true, volume: 0 }, () => {}, () => { policeHits++ })
pol.reportIncident(2, 1.0)
assert.equal(pol.wanted, 2, 'Incident should raise wanted level')
pol.update(0.016, 2.0, { x: bend(440) - 2.6, z: 440, speed: 20 }, true)
assert.equal(policeHits, 1, 'Police collision callback should fire')
pol.clearWanted()
assert.equal(pol.wanted, 0, 'clearWanted must reset wanted level')
console.log('PASS police.js')

// 6. Gamepad adapter
const events = []
Object.defineProperty(globalThis, 'navigator', {
  value: { getGamepads: () => [{ connected: true, axes: [-0.8], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 0 || i === 1, value: i === 7 ? 0.9 : 0 })) }] },
  configurable: true
})
const gp = createGamepadAdapter({ key: (c, on) => events.push(c + ':' + (on ? 1 : 0)) }, { mode: 'play', pause() {}, command() {} })
gp.poll({})
assert.deepEqual(events, ['KeyA:1', 'KeyW:1', 'Space:1', 'ShiftLeft:1'])
gp.releaseAll()
console.log('PASS gamepad.js')

console.log('ALL TESTS PASSED')
