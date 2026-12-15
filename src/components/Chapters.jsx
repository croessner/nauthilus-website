import {useEffect, useRef} from 'react';
import Link from '@docusaurus/Link';
import Heading from '@theme/Heading';
import styles from './Chapters.module.css';

function Layer({name, className}) {
  return <img alt="" className={className} src={`/img/dive/${name}.webp`} width="880" height="880" decoding="async"/>;
}

function Mail() {
  return (
    <>
      <div className={styles.sweep}/>
      <svg viewBox="0 0 600 600" fill="none" stroke="#7eeaff">
        {[98,165,233,269].map(r => <circle key={r} cx="300" cy="300" r={r} opacity=".3"/>)}
        <circle cx="300" cy="300" r="248" strokeWidth="9" strokeDasharray="1 12" opacity=".65"/>
        <path d="M300 10V590M10 300H590" opacity=".25" strokeDasharray="3 7"/>
        {[[172,140],[445,113],[132,411],[519,238],[332,502]].map(([x,y],i) =>
          <g key={x} transform={`translate(${x} ${y})`} stroke="#ff898e">
            <circle r="5" fill="#ff737f" className={styles.blip}/>
            <circle r={10+i*2} opacity=".7"/>
          </g>
        )}
      </svg>
      <Layer name="mail" className={styles.envelope}/>
      <svg className={styles.stop} viewBox="0 0 120 130">
        <path d="M60 4 Q80 19 113 22V54 Q113 103 60 126 Q7 103 7 54V22 Q40 19 60 4Z"
          fill="#371e38" stroke="#ff878d" strokeWidth="5"/>
        <path d="M42 43L78 79M78 43L42 79" stroke="#ffa6a3" strokeWidth="9" strokeLinecap="round"/>
      </svg>
    </>
  );
}

function Identity() {
  return (
    <>
      <svg viewBox="0 0 600 600" className={styles.bubbles} fill="none" stroke="#d7ccff">
        {Array.from({length: 30}, (_,i) => (
          <circle key={i} cx={25+(i*157)%550} cy={95+(i*i*39)%425} r={2+(i*7)%11}
            fill="#b9ddff26" opacity={.15+.09*(i%6)}/>
        ))}
      </svg>
      <div className={styles.shell}>
        <Layer name="valve" className={styles.valve}/>
        <Layer name="pearl" className={styles.pearl}/>
        <Layer name="basin" className={styles.basin}/>
      </div>
      <svg viewBox="0 0 600 600" className={styles.halo} fill="none" stroke="#d4b8ff">
        <ellipse cx="300" cy="294" rx="232" ry="78" transform="rotate(-24 300 294)" strokeDasharray="4 7"/>
        <ellipse cx="300" cy="294" rx="245" ry="86" transform="rotate(-24 300 294)" opacity=".48"/>
        <circle cx="512" cy="200" r="7" fill="#efffcc" className={styles.blip}/>
      </svg>
    </>
  );
}

function Report() {
  return (
    <>
      <svg viewBox="0 0 600 600" className={styles.stream} fill="none" stroke="#49e6e2">
        {Array.from({length: 21}, (_,i) => (
          <path key={i} d={`M-12 ${50+i*25} C148 ${i*26} 112 300 300 300 S470 ${48+i*25} 612 ${68+i*24}`}
            strokeDasharray="2 13" opacity={.28+i%5*.11} strokeWidth="2"/>
        ))}
      </svg>
      <Layer name="open" className={styles.braceLeft}/>
      <Layer name="close" className={styles.braceRight}/>
      <svg viewBox="0 0 600 600" className={styles.report}>
        <defs>
          <linearGradient id="glassPage" x2=".8" y2="1">
            <stop stopColor="#205c73"/><stop offset="1" stopColor="#081d32"/>
          </linearGradient>
        </defs>
        <path d="M182 135H348L421 208V457Q421 467 407 467H182Q170 467 170 453V149Q170 135 182 135Z"
          fill="url(#glassPage)" stroke="#82f7ef" strokeWidth="3"/>
        <path d="M346 136V208H419" fill="#378497" stroke="#82f7ef" strokeWidth="3"/>
        <path d="M204 193H296M204 220H266M204 401H371M204 425H322" stroke="#a8e7f2" strokeWidth="8" strokeLinecap="round"/>
        {[55,100,76,122,93,145].map((h,i) => (
          <rect className={styles.bar} key={h} x={202+i*31} y={362-h} width="19" height={h} rx="4"
            fill={i===5?'#b8f875':'#4cddd1'} style={{'--index':i}}/>
        ))}
      </svg>
      <svg viewBox="0 0 100 100" className={styles.check}>
        <circle cx="50" cy="50" r="47" fill="#123d3c" stroke="#bfff77" strokeWidth="5"/>
        <path d="M26 50L43 67 75 34" stroke="#bfff77" strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </>
  );
}

function Submersibles() {
  return (
    <div className={styles.trench}>
      <svg viewBox="0 0 600 600" fill="none" stroke="#5ac6ff">
        {Array.from({length:25}, (_,i) => (
          <path key={i} opacity={.11+i%5*.045} d={`M-40 ${285+i*8} Q133 ${244+i*10} 210 ${342+i*9}
          T423 ${285+i*6} Q490 ${212+i*8} 670 ${236+i*9}`}/>
        ))}
        <defs>
          <linearGradient id="beam" x2="1" y2="0">
            <stop stopColor="#bafaff" stopOpacity=".78"/>
            <stop offset="1" stopColor="#6acfff" stopOpacity="0"/>
          </linearGradient>
        </defs>
        <path d="M132 354 C104 40 410 34 449 216" stroke="#9bd6ff" strokeDasharray="5 7" strokeWidth="2"/>
        <path className={styles.transmit} d="M132 354 C104 40 410 34 449 216" pathLength="100" stroke="#befd70" strokeWidth="5"/>
        <path className={styles.return} d="M429 220 Q378 385 154 367" pathLength="100" stroke="#ffca77" strokeWidth="4"/>
      </svg>
      {['relay','authority'].map(name => (
        <div key={name} className={styles[name]}>
          <Layer name={name}/>
          <svg className={styles.lights} viewBox="0 0 420 420">
            <g transform={name==='relay'?'translate(331 251) rotate(9)':'translate(97 277) rotate(165)'}>
              <path d="M0-6L255-42V42L0 6Z" fill="url(#beam)"/>
              <circle r="6" fill="white" className={styles.blip}/>
            </g>
          </svg>
        </div>
      ))}
      <span className={styles.rpc}>gRPC</span>
      <span className={styles.edge}>IdP edge</span>
      <span className={styles.central}>Authority</span>
    </div>
  );
}

const scenes = [Mail, Identity, Report, Submersibles];
const clamp = n => Math.min(1, Math.max(0, n));

// Each chapter owns its scroll distance. Only the artwork changes, so links and
// explanatory text remain usable at every position, including with JS disabled.
function useDescent(container) {
  useEffect(() => {
    const chapters = [...container.current.querySelectorAll('article')];
    const hero = document.querySelector('header [data-playing]');
    const origin = hero.querySelector('[data-origin]');
    const lead = container.current.querySelector('svg');
    const destination = chapters[0].querySelector('[data-sonar]');
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    let frame;
    function layout() {
      const start = origin.getBoundingClientRect();
      const end = destination.getBoundingClientRect();
      const box = lead.getBoundingClientRect();
      const x = start.left + start.width / 2 - box.left;
      const y = start.top + start.height / 2 - box.top;
      // Anchor to the chapter's natural position, even when it is already pinned.
      const bottom = chapters[0].getBoundingClientRect().top - box.top
        + end.top - chapters[0].firstElementChild.getBoundingClientRect().top + end.height * .06;
      const mobile = window.innerWidth <= 860;
      const destX = mobile ? box.width * .79 : end.left + end.width / 2 - box.left;
      const destY = mobile ? chapters[0].getBoundingClientRect().top - box.top : bottom;
      const path = `M${x} ${y} C${x} ${y+65} ${destX} ${destY-85} ${destX} ${destY}`;
      lead.setAttribute('height',destY+8);
      for (const line of lead.children) line.setAttribute('d',path);
      queue();
    }
    function draw() {
      frame = null;
      const height = window.innerHeight;
      const bounds = chapters.map(chapter => chapter.getBoundingClientRect());
      const nav = parseFloat(getComputedStyle(chapters[0].firstElementChild).top) || 0;
      const travel = clamp(window.scrollY / height);
      lead.style.setProperty('--approach',clamp(1 - bounds[0].top / height));
      hero.style.setProperty('--tilt', `${-7*travel}deg`);
      hero.style.setProperty('--drift', `${9*travel}%`);
      bounds.forEach(({top, height: length}, i) => {
        // Begin the reveal as the stage enters. Finish just before it unpins.
        const fraction = clamp((height * .46 + nav - top) / Math.max(length - height * .54 + nav, height * .46));
        const style = chapters[i].style;
        const value = fraction.toFixed(4);
        if (style.getPropertyValue('--p') !== value) style.setProperty('--p', value);
      });
    }
    function queue() {
      if (motion.matches && frame == null) frame = requestAnimationFrame(draw);
    }
    function reset() {
      cancelAnimationFrame(frame);
      frame = null;
      chapters.forEach(chapter => chapter.style.removeProperty('--p'));
      queue();
    }
    const observer = new ResizeObserver(layout);
    observer.observe(hero);
    observer.observe(destination);
    chapters.forEach(el => observer.observe(el));
    window.addEventListener('scroll', queue, {passive:true});
    window.addEventListener('resize', queue);
    motion.addEventListener('change', reset);
    queue();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      motion.removeEventListener('change', reset);
      cancelAnimationFrame(frame);
    };
  }, [container]);
}

export default function Chapters({items}) {
  const container = useRef(null);
  useDescent(container);
  return (
    <div ref={container} className={styles.story}>
      <svg className={styles.lead} aria-hidden="true" fill="none" strokeLinecap="round">
        <path stroke="#bfff74" strokeOpacity=".5" strokeWidth="1.5"/>
        <path pathLength="100" stroke="#dcffa7" strokeWidth="6"/>
      </svg>
      <a className={styles.begin} href="#mail"><span>↓</span> Follow a request</a>
      {items.map(({id,title,scenario,example,to,service,fact,verdict},i) => {
        const Scene = scenes[i];
        return (
          <article id={id} key={id} className={styles.chapter} aria-labelledby={id+'-heading'}>
            <div className={styles.stage}>
              <div className={styles.frame}>
                <div className={styles.words}>
                  <p className={styles.kicker}>0{i+1} / 04 <span>{title}</span></p>
                  <Heading as="h2" id={id+'-heading'}>{scenario}</Heading>
                  <p className={styles.detail}>{example}</p>
                  <div className={styles.decision}>
                    <span>{fact}</span><span className={styles.line} aria-hidden="true"/><strong>{verdict}</strong>
                  </div>
                  <Link to={to}>Explore {service} integration →</Link>
                </div>
                <div className={styles.art} data-sonar={i===0?'':undefined} aria-hidden="true"><div className={styles.lens}><Scene/></div></div>
              </div>
              <nav className={styles.nav} aria-label={title+' chapter navigation'}>
                {items.map((item,k) => <a key={item.id} href={'#'+item.id} aria-current={k===i?'step':undefined}
                  aria-label={item.title} title={item.title}><span/></a>)}
                <a href={i<3?'#'+items[i+1].id:'#policy'}>{i<3?items[i+1].title:'Policy guide'} ↓</a>
              </nav>
            </div>
          </article>
        );
      })}
    </div>
  );
}
