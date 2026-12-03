import { Suspense, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { RotateCcw } from 'lucide-react'
import { Empty, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

const plots = ['Orchard', 'Vegetable beds', 'Cover crops', 'Greenhouse rows', 'Market garden', 'Nursery'] as const
type Plot = typeof plots[number]
type PlantUnit = 'trees' | 'plants' | 'seedlings'

const demoStats: Record<Plot, { count: number; unit: PlantUnit; area: number }> = {
  Orchard: { count: 9, unit: 'trees', area: 11.8 },
  'Vegetable beds': { count: 42, unit: 'plants', area: 11.8 },
  'Cover crops': { count: 42, unit: 'plants', area: 11.8 },
  'Greenhouse rows': { count: 36, unit: 'plants', area: 11.8 },
  'Market garden': { count: 42, unit: 'plants', area: 11.8 },
  Nursery: { count: 42, unit: 'seedlings', area: 11.8 },
}

const zones: { name: Plot; position: [number, number]; color: string }[] = [
  { name: 'Orchard', position: [-3.05, 3.25], color: '#759b54' },
  { name: 'Vegetable beds', position: [3.05, 3.25], color: '#72a83f' },
  { name: 'Cover crops', position: [-3.05, 0], color: '#417a40' },
  { name: 'Greenhouse rows', position: [3.05, 0], color: '#84b97a' },
  { name: 'Market garden', position: [-3.05, -3.25], color: '#589444' },
  { name: 'Nursery', position: [3.05, -3.25], color: '#387447' },
]

function Tree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return <group position={position} scale={scale}>
    <mesh position={[0, .38, 0]} castShadow><cylinderGeometry args={[.09, .13, .76, 7]} /><meshStandardMaterial color="#755133" /></mesh>
    <mesh position={[0, 1.12, 0]} castShadow><icosahedronGeometry args={[.58, 1]} /><meshStandardMaterial color="#347744" roughness={.92} /></mesh>
    <mesh position={[-.3, .96, .08]} castShadow><icosahedronGeometry args={[.36, 1]} /><meshStandardMaterial color="#45864b" roughness={.95} /></mesh>
    <mesh position={[.3, 1.03, -.08]} castShadow><icosahedronGeometry args={[.38, 1]} /><meshStandardMaterial color="#28683c" roughness={.95} /></mesh>
  </group>
}

function Zone({ name, position, color, selected, onSelect, label }: {
  name: Plot; position: [number, number]; color: string; selected: boolean; onSelect: (plot: Plot) => void; label: string
}) {
  const [x, z] = position
  const soil = name === 'Orchard' ? '#72583e' : '#765e43'
  const cropRows = Array.from({ length: 7 }, (_, i) => i)
  return <group position={[x, 0, z]} onClick={event => { event.stopPropagation(); onSelect(name) }}>
    <mesh position={[0, .18, 0]} receiveShadow castShadow>
      <boxGeometry args={[4.72, .34, 2.5]} />
      <meshStandardMaterial color={soil} roughness={1} />
    </mesh>
    <mesh position={[0, .365, 0]}>
      <boxGeometry args={[4.68, .035, 2.46]} />
      <meshStandardMaterial color={selected ? '#d0b67e' : '#8b704d'} roughness={1} />
    </mesh>
    {name === 'Orchard' ? (
      [-1.42, 0, 1.42].flatMap((row, ri) => [-1.35, 0, 1.35].map((col, ci) => <Tree key={ri + '-' + ci} position={[col, .4, row]} scale={.7} />))
    ) : name === 'Greenhouse rows' ? (
      [-1.25, 0, 1.25].map((row, i) => <group key={i} position={[0, .39, row]}>
        <mesh position={[0, .58, 0]} castShadow><boxGeometry args={[3.85, 1.12, .78]} /><meshStandardMaterial color="#bed8b8" transparent opacity={.36} roughness={.4} /></mesh>
        {[-1.9, -1.1, -.3, .5, 1.3, 1.9].map((post, j) => <mesh key={j} position={[post, .58, 0]}><boxGeometry args={[.035, 1.18, .035]} /><meshStandardMaterial color="#d6e5c9" /></mesh>)}
        <mesh position={[0, 1.16, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[.04, .04, 3.95, 6, 1, false, 0, Math.PI]} /><meshStandardMaterial color="#d6e5c9" /></mesh>
        {Array.from({ length: 12 }, (_, plant) => {
          const x = -1.45 + (plant % 6) * .58
          const z = plant < 6 ? -.19 : .19
          return <group key={plant} position={[x, .4, z]}>
            <mesh position={[0, .13, 0]} castShadow><cylinderGeometry args={[.025, .035, .25, 5]} /><meshStandardMaterial color="#457d3c" /></mesh>
            <mesh position={[0, .28, 0]} castShadow><icosahedronGeometry args={[.14, 0]} /><meshStandardMaterial color="#69a94e" roughness={.95} /></mesh>
          </group>
        })}
      </group>)
    ) : (
      cropRows.map(i => <group key={i} position={[-1.91 + i * .63, .4, 0]}>
        <mesh position={[0, .16, 0]} castShadow><boxGeometry args={[.26, .28, 2.08]} /><meshStandardMaterial color={color} roughness={.9} /></mesh>
        {Array.from({ length: 6 }, (_, leaf) => <mesh key={leaf} position={[(leaf % 2 ? .12 : -.12), .34 + (leaf % 3) * .025, -.82 + Math.floor(leaf / 2) * .66]} rotation={[0, 0, leaf % 2 ? -.38 : .38]} castShadow>
          <boxGeometry args={[.22, .045, .35]} /><meshStandardMaterial color={leaf % 2 ? '#6da34c' : '#4a873f'} roughness={.9} />
        </mesh>)}
      </group>)
    )}
    <mesh position={[0, .38, 0]} onClick={event => { event.stopPropagation(); onSelect(name) }}>
      <boxGeometry args={[4.68, .025, 2.46]} />
      <meshBasicMaterial transparent opacity={0} />
    </mesh>
    {selected && <mesh position={[0, .405, 0]}>
      <boxGeometry args={[4.79, .035, 2.58]} />
      <meshBasicMaterial color="#f6d36b" wireframe />
    </mesh>}
    <Html position={[0, .52, -1.12]} center distanceFactor={12} style={{ pointerEvents: 'none' }}><span className="field-zone-label">{label}</span></Html>
  </group>
}

function FarmScene({ selected, onSelect, labels }: { selected?: Plot; onSelect: (plot: Plot) => void; labels: Record<Plot, string> }) {
  return <>
    <color attach="background" args={['#eaf0e3']} />
    <fog attach="fog" args={['#eaf0e3', 20, 37]} />
    <ambientLight intensity={1.25} />
    <directionalLight position={[-7, 12, 8]} intensity={2.3} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
    <group rotation={[0, -.1, 0]}>
      <mesh position={[0, -.18, 0]} receiveShadow><boxGeometry args={[12.8, .55, 12.3]} /><meshStandardMaterial color="#738b62" roughness={1} /></mesh>
      <mesh position={[0, .105, 0]} receiveShadow><boxGeometry args={[12.65, .06, 12.15]} /><meshStandardMaterial color="#8faa78" roughness={1} /></mesh>
      <mesh position={[0, .155, 0]}><boxGeometry args={[12.72, .06, .14]} /><meshStandardMaterial color="#c8b48a" /></mesh>
      <mesh position={[0, .155, -6.02]}><boxGeometry args={[12.72, .06, .14]} /><meshStandardMaterial color="#c8b48a" /></mesh>
      <mesh position={[-6.28, .155, 0]}><boxGeometry args={[.14, .06, 12.15]} /><meshStandardMaterial color="#c8b48a" /></mesh>
      <mesh position={[6.28, .155, 0]}><boxGeometry args={[.14, .06, 12.15]} /><meshStandardMaterial color="#c8b48a" /></mesh>
      <mesh position={[0, .16, 0]} receiveShadow><boxGeometry args={[.48, .055, 11.95]} /><meshStandardMaterial color="#c5b28c" /></mesh>
      <mesh position={[0, .18, -1.62]} receiveShadow><boxGeometry args={[12.35, .06, .34]} /><meshStandardMaterial color="#c5b28c" /></mesh>
      <mesh position={[0, .2, 0.85]}><boxGeometry args={[.28, .07, 11.6]} /><meshStandardMaterial color="#79c6cc" roughness={.3} metalness={.08} /></mesh>
      {zones.map(zone => <Zone key={zone.name} {...zone} selected={zone.name === selected} onSelect={onSelect} label={labels[zone.name]} />)}
      <Tree position={[-5.55, .12, 4.85]} scale={1.12} />
      <Tree position={[5.5, .12, -4.95]} scale={1.04} />
      <Tree position={[5.5, .12, 5.0]} scale={.9} />
      <Tree position={[-5.5, .12, -4.95]} scale={.88} />
    </group>
    <OrbitControls makeDefault target={[0, .3, 0]} minDistance={9} maxDistance={22} maxPolarAngle={Math.PI / 2.08} minPolarAngle={.3} enablePan={false} />
  </>
}

export default function Field() {
  const { t } = useLanguage()
  const [selected, setSelected] = useState<Plot>()
  const [view, setView] = useState(0)
  const labels = Object.fromEntries(plots.map(plot => [plot, t(plot)])) as Record<Plot, string>
  const current = selected && labels[selected]
  return <><PageTitle title="3D Field View" description="Explore an interactive 3D farm layout and its crop zones." />
    <div className="dashboard-grid scanner-grid field-layout">
      <section className="panel field-panel">
        <header className="panel-head field-view-header"><h2>{t('Demo farm')}</h2><button type="button" className="text-link field-reset" onClick={() => setView(value => value + 1)}><RotateCcw size={15} /> {t('Reset view')}</button></header>
        <div className="field-scene" role="img" aria-label={t('Interactive 3D model of a demo farm with six selectable crop zones')}>
          <Canvas key={view} shadows dpr={[1, 1.75]} camera={{ position: [13.5, 12.5, 15], fov: 36 }} gl={{ antialias: true }}>
            <Suspense fallback={null}><FarmScene selected={selected} onSelect={setSelected} labels={labels} /></Suspense>
          </Canvas>
          <div className="field-scene-help">{t('Drag to rotate')} · {t('Scroll to zoom')} · {t('Click a plot to select')}</div>
        </div>
        <p className="muted">{t('Demo data · Illustrative zones and layout.')}</p>
        <div className="suggestions" aria-label={t('Select zone')}>{plots.map(plot => <button aria-pressed={plot === selected} className="tag" key={plot} onClick={() => setSelected(plot)}>{t(plot)}</button>)}</div>
      </section>
      <section className="panel field-zone-panel"><header className="panel-head"><h2>{t('Zone information')}</h2></header>
        {current && selected ? <><h3>{current}</h3><p>{t('Demo zone · No measured crop health.')}</p>
          <dl className="field-stats">
            <div><dt>{t('Illustrative plant count')}</dt><dd>{demoStats[selected].count} {t(demoStats[selected].unit)}</dd></div>
            <div><dt>{t('Approximate plot area')}</dt><dd>~{demoStats[selected].area} m²</dd></div>
          </dl>
          <p className="field-zone-note">{t('Sample planning figures only. Plant counts and plot area are illustrative, not measured farm data.')}</p>
        </> : <Empty title="Select a zone" description="Click any plot in the 3D view or choose a zone below it." />}
      </section>
    </div>
  </>
}
