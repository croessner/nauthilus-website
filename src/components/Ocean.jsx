import styles from './Ocean.module.css';

function Ridge({layer}) {
  const edge = Array.from({length: 321}, (_, i) => {
    const horizon = 300 + 80 * layer - 215 * Math.pow((i - 160) / 160, 2);
    const rocks = Math.sin(i * .067 + layer * 3) * 32 + Math.sin(i * .22) * 11 + Math.sin(i * 42) * 6;
    return `${i * 5},${Math.round(horizon + rocks)}`;
  });
  return <polygon points={`0,530 ${edge.join(' ')} 1600,530`} fill={['#0b3450','#07243e','#041329'][layer]}/>;
}

function Shoal() {
  return (
    <svg viewBox="0 0 360 150" className={styles.shoal}>
      {Array.from({length: 21}, (_,i) => {
        const x = 14 + i * 16;
        const y = 33 + Math.sin(i * 8) * 20 + (i * 35) % 70;
        return <path key={i} transform={`translate(${x} ${y}) rotate(-14) scale(${.35 + (i % 5) * .14})`}
          d="M-15-6L-8-1Q1-8 14 0Q2 7-8 1L-15 6Q-12 0-15-6" fill="#020f20"/>;
      })}
    </svg>
  );
}

export default function Ocean() {
  return (
    <div className={styles.water} aria-hidden="true">
      <div className={styles.snow}/>
      <div className={styles.sonar}/>
      <div className={styles.sonar}/>
      <div className={styles.sonar}/>
      <Shoal/>
      <Shoal/>
      <svg className={styles.floor} viewBox="0 0 1600 530" preserveAspectRatio="none">
        {[0,1,2].map(layer => <Ridge key={layer} layer={layer}/>)}
      </svg>
    </div>
  );
}
