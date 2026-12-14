import { useEffect, useState } from 'react'
import { Button, Section, Slider } from './Controls'

export interface AnimationState {
  playing: boolean
  time: number
  duration: number
  speed: number
}

export function AnimationPanel({ clips, getState, onPlay, onTogglePlay, onStop, onSpeed, onSeek }: {
  clips: string[]
  getState: () => AnimationState
  onPlay: (index: number) => void
  onTogglePlay: () => void
  onStop: () => void
  onSpeed: (speed: number) => void
  onSeek: (time: number) => void
}) {
  const [state, setState] = useState<AnimationState>({ playing: false, time: 0, duration: 0, speed: 1 })
  const [selected, setSelected] = useState(0)

  useEffect(() => {
    if (!clips.length) return
    const timer = window.setInterval(() => setState(getState()), 120)
    return () => window.clearInterval(timer)
  }, [clips.length, getState])

  if (!clips.length) return null

  return (
    <Section title="Animation">
      <div className="clip-list">
        {clips.map((clip, index) => (
          <button key={`${clip}-${index}`} type="button"
            className={`clip-btn ${selected === index ? 'active' : ''}`}
            onClick={() => { setSelected(index); onPlay(index) }}>
            {clip || `Clip ${index + 1}`}
          </button>
        ))}
      </div>
      <div className="button-row">
        <Button variant="primary" onClick={onTogglePlay}>{state.playing ? 'Pause' : 'Play'}</Button>
        <Button onClick={onStop}>Stop</Button>
      </div>
      <Slider label="Speed" value={state.speed} min={0} max={4} step={0.1}
        format={(v) => `${v.toFixed(1)}×`} onChange={onSpeed} />
      <Slider label="Time" value={state.time} min={0} max={Math.max(0.01, state.duration)} step={0.01}
        format={(v) => `${v.toFixed(2)}s`} onChange={onSeek} />
    </Section>
  )
}
