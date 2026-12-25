import {useEffect, useRef, useState} from 'react';
import styles from '../pages/index.module.css';

function Network() {
  const hubs = [[128,215],[285,105],[510,84],[665,167],[765,335],[645,500],[410,545],[213,475],[85,390]];
  return (
    <svg className={styles.network} viewBox="0 0 840 640" aria-hidden="true">
      <defs>
        <radialGradient id="signal">
          <stop stopColor="#baff66" stopOpacity=".8"/>
          <stop offset="1" stopColor="#8cc63e" stopOpacity="0"/>
        </radialGradient>
      </defs>
      {Array.from({length: 170}, (_,i) => (
        <circle key={i} cx={(i*293)%840} cy={(i*i*73)%641} r={i%4===0 ? 1.4 : .8} fill="#b3d5ff" opacity={.15+i%5*.08}/>
      ))}
      {hubs.map(([x,y],i) => {
        const [u,v] = hubs[(i+1)%hubs.length];
        const path = `M${x} ${y} Q${(x+u)/2} ${(y+v)/2-52} ${u} ${v}`;
        return (
          <g key={i}>
            <g stroke="#86b5ea" strokeOpacity=".27" strokeWidth=".85" fill="none">
              <path d={path}/>
              <path d={`M${x} ${y} L${(x-420)*1.7+420} ${(y-320)*1.65+320} L${u} ${v} M${x} ${y} Q${u} ${y} 410 325`}/>
            </g>
            <path d={path} fill="none" stroke="#bcff78" strokeWidth="1.6" pathLength="100" strokeDasharray="3 97"
              className={styles.pulse} style={{animationDelay: `-${i*.74}s`}}/>
            <circle cx={x} cy={y} r={i%3===0 ? 23 : 12} fill="url(#signal)"/>
            {i === 6 && <circle data-origin="" cx={x} cy={y} r="23" stroke="#b8ff6a" strokeOpacity=".7" fill="none"/>}
            <circle cx={x} cy={y} r={i%3===0 ? 4 : 2.4} fill="#deffab"/>
          </g>
        );
      })}
    </svg>
  );
}

export default function HeroArt() {
  const video = useRef(null);
  const [ready,setReady] = useState(false);
  const [paused,setPaused] = useState(false);
  const [visible,setVisible] = useState(false);
  const [motion,setMotion] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: no-preference)');
    const update = () => setMotion(query.matches && !navigator.connection?.saveData);
    update();
    query.addEventListener('change', update);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(video.current);
    return () => {
      query.removeEventListener('change', update);
      observer.disconnect();
    };
  }, []);
  // Keep the poster independent of Safari's native video surface until a frame is composited.
  useEffect(() => {
    const player = video.current;
    if (!motion) {
      setReady(false);
      return;
    }
    const show = () => setReady(true);
    if (player.requestVideoFrameCallback) {
      const id = player.requestVideoFrameCallback(show);
      return () => player.cancelVideoFrameCallback(id);
    }
    player.addEventListener('playing', show);
    return () => player.removeEventListener('playing', show);
  }, [motion]);
  const playing = motion && visible && !paused;
  useEffect(() => {
    const player = video.current;
    if (playing) {
      if (!player.src) player.src = '/img/nautilus-chrome.mp4';
      player.play().catch(() => {});
    } else {
      player.pause();
    }
  }, [playing]);
  return (
    <div className={styles.art} data-playing={playing}>
      <Network/>
      <div className={styles.shell} aria-hidden="true">
        <img src="/img/nautilus-chrome.jpg" width="960" height="960" alt=""/>
        <video ref={video} muted loop playsInline preload="none" data-ready={motion && ready}
          onError={() => setReady(false)}/>
      </div>
      {motion && <button className={styles.pause} onClick={() => setPaused(!paused)}
        aria-label={paused ? 'Play animation' : 'Pause animation'}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d={paused ? 'M4 2L14 8 4 14Z' : 'M3 2h3v12H3zm7 0h3v12h-3z'}/>
        </svg>
      </button>}
    </div>
  );
}
