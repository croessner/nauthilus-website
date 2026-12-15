import {useEffect} from 'react';
import {useLocation} from '@docusaurus/router';
import PromoVideo from './PromoVideo';
import styles from './TourDialog.module.css';

export default function TourDialog({dialog, trigger, position}) {
  const {hash} = useLocation();

  useEffect(() => {
    const modal = dialog.current;
    function followHash() {
      if (window.location.hash === '#tour') {
        if (!modal.open) {
          position.current = window.scrollY;
          modal.showModal();
        }
      } else if (modal.open) modal.close();
    }
    followHash();
    window.addEventListener('hashchange', followHash);
    return () => window.removeEventListener('hashchange', followHash);
  }, [hash, dialog, position]);

  function restore() {
    const video = dialog.current.querySelector('video');
    video.pause();
    video.currentTime = 0;
    if (window.location.hash === '#tour') {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
    trigger.current.focus({preventScroll: true});
    window.scrollTo({top: position.current, behavior: 'instant'});
  }

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="tour-title" aria-describedby="tour-description"
      onClose={restore} onClick={event => {
        if (event.target === event.currentTarget) dialog.current.close();
      }}>
      <div className={styles.panel}>
        <div className={styles.heading}>
          <div>
            <p>Nauthilus in 76 seconds</p>
            <h2 id="tour-title">Who decides?</h2>
          </div>
          <button type="button" aria-label="Close tour" onClick={() => dialog.current.close()}>×</button>
        </div>
        <PromoVideo />
        <p id="tour-description" className={styles.description}>
          An attacker can switch from a mail client to a web login. See how Nauthilus brings login history, network reputation and identity into the same policy decision.
        </p>
      </div>
    </dialog>
  );
}
