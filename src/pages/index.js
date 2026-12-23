import Seabed from '@site/src/components/Seabed';
import Diver from '@site/src/components/Diver';
import Ocean from '@site/src/components/Ocean';
import Chapters from '@site/src/components/Chapters';
import latest from '@site/latest-version.json';
import HeroArt from '@site/src/components/HeroArt';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import Heading from '@theme/Heading';
import Layout from '@theme/Layout';
import Head from '@docusaurus/Head';
import HomepageFeatures from '@site/src/components/HomepageFeatures';
import {useRef} from 'react';
import TourDialog from '@site/src/components/TourDialog';
import Quickstart from '@site/src/components/Quickstart';
import Family from '@site/src/components/Family';
import styles from './index.module.css';

// Feature releases have their own page; patch releases share one page per minor version.
const [major, minor, patch] = latest.version.split('.');
const releaseNotes = patch === '0'
  ? `/docs/release-notes/${latest.version}`
  : `/docs/release-notes/${major}.${minor}-patch-releases`;

const entryPoints = [
  {
    title: 'Mail servers',
    service: 'ShardPost', fact: 'Failed logins', verdict: 'Deny',
    id: 'mail',
    scenario: 'Stop a login from a blocked IP.',
    example: 'An IMAP client keeps guessing passwords. ShardPost sends the client IP and protocol to Nauthilus. If your policy blocks the source, Nauthilus denies the login.',
    tags: 'IMAP · POP3 · JMAP',
    description: 'ShardPost asks Nauthilus who may read mail, SwitchPost asks who may send it. Postfix, Dovecot and Nginx can use Nauthilus as well.',
    to: '/docs/guides/switchpost-shardpost',
  },
  {
    title: 'Web SSO',
    service: 'OIDC app', fact: 'MFA state', verdict: 'Step up',
    id: 'sso',
    scenario: 'One more check for admins.',
    example: 'An admin opens the dashboard with a password-only session. Nauthilus checks the MFA policy and requests WebAuthn before completing sign-in.',
    tags: 'OIDC · SAML 2.0 · WebAuthn',
    description: 'Browser sign-in, consent and MFA for your web applications, with the policy engine deciding on every step.',
    to: '/docs/configuration/idp/oidc',
  },
  {
    title: 'Services & APIs',
    service: 'Policy API', fact: 'Project role', verdict: 'Allow',
    id: 'api',
    scenario: 'Who can export this report?',
    example: 'The app sends the user’s role and requested action to the Policy API. Your rule allows project owners to export reports. The app enforces that decision.',
    tags: 'REST · gRPC · Policy API',
    description: 'Reverse proxies and web apps authenticate over HTTP or gRPC, and any other service can ask the generic Policy API for a decision.',
    to: '/docs/guides/generic-policy-api',
  },
  {
    title: 'Distributed identity',
    service: 'IdP edge', fact: 'Backend access', verdict: 'Authority only',
    id: 'edge',
    scenario: 'Keep identity stores private.',
    example: 'The internet-facing IdP handles browser sign-in and calls the authority over gRPC. In this setup, only the authority connects directly to your identity stores.',
    tags: 'gRPC identity proxy',
    description: 'Run browser sign-in at the edge while the central authority manages directory access, credentials and MFA data.',
    to: '/docs/configuration/identity-proxy',
  },
];

function HomepageHeader() {
  const dialog = useRef(null);
  const trigger = useRef(null);
  const position = useRef(0);

  function watch() {
    position.current = window.scrollY;
    dialog.current.showModal();
    dialog.current.querySelector('video').play().catch(() => {
      // The play button remains available when playback needs another gesture.
    });
  }

  return (
    <header className={styles.hero}>
      <div className={clsx('container', styles.heroInner)}>
        <div className={styles.copy}>
          <Link className={styles.releasePill} to={releaseNotes}>
            <span className={styles.releaseDot} aria-hidden="true" />
            Nauthilus {latest.version} <span>Release notes →</span>
          </Link>
          <Heading as="h1" className={styles.heroTitle}>
            One policy engine.<br/><span className={styles.accent}>Every login.</span>
          </Heading>
          <p className={styles.heroLead}>
            When mail servers, web apps and APIs each check logins on their own, brute-force protection,
            MFA and access rules drift apart from service to service. Nauthilus makes that decision in one place,
            from identity, network reputation and login history.
          </p>
          <div className={styles.buttons}>
            <Link className={clsx('button button--lg', styles.primaryButton)} to="#quickstart">
              Try it in 2 minutes <span aria-hidden="true">→</span>
            </Link>
            <button type="button" ref={trigger} aria-haspopup="dialog" onClick={watch}
              className={clsx('button button--lg', styles.ghostButton)}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2L14 8 3 14Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5" fill="none"/></svg>
              Watch tour <small>1:16</small>
            </button>
          </div>
        </div>
        <HeroArt/>
        <TourDialog dialog={dialog} trigger={trigger} position={position}/>
      </div>
    </header>
  );
}

function DecisionSection() {
  return (
    <section className={styles.decision} id="architecture">
      <Chapters items={entryPoints}/>
      <div className="container">
        <div className={styles.explain} id="policy">
          <Heading as="h3">Facts in. <span className={styles.accent}>Decision out.</span></Heading>
          <p>Rules can evaluate a username, IP address, location, ASN, blocklists, LDAP attributes and MFA state at each checkpoint.
            The engine can allow, deny or signal a temporary failure. Obligations tell the caller what else to do, such as requiring MFA or writing an audit event.</p>
          <p>Test rules in observe mode before enforcing them.</p>
          <Link to="/docs/configuration/auth-policy">Read the policy configuration guide →</Link>
        </div>
      </div>
    </section>
  );
}

function EntryPointsSection() {
  return (
    <section className={styles.entryPoints}>
      <div className="container">
        <div className={styles.sectionIntro}>
          <p className={styles.eyebrow}>Integrations</p>
          <Heading as="h2" className={styles.sectionTitle}>
            One engine. <span className={styles.accent}>Every entry point.</span>
          </Heading>
        </div>
        <div className={styles.entryGrid}>
          {entryPoints.map(({title, tags, description, to}) => (
            <Link key={title} to={to} className={styles.entryCard}>
              <span className={styles.entryTags}>{tags}</span>
              <Heading as="h3" className={styles.entryTitle}>
                {title}
              </Heading>
              <p>{description}</p>
            </Link>
          ))}
        </div>
        <p className={styles.guideLink}>
          <Link to="/admin-guide/">Admin questions about mail, SSO and API policies <span aria-hidden="true">→</span></Link>
        </p>
      </div>
    </section>
  );
}

function SupportSection() {
  return (
    <section id="descent" className={styles.support}>
      <div className={clsx('container', styles.supportInner)}>
        <p className={styles.eyebrow}>Running it in production?</p>
        <Heading as="h2" className={styles.sectionTitle}>
          Enterprise support. <span className={styles.accent}>Directly from the maintainer.</span>
        </Heading>
        <ul className={styles.supportTopics}>
          <li>Architecture</li>
          <li>Integration</li>
          <li>Customization</li>
          <li>Troubleshooting</li>
        </ul>
        <div className={styles.buttons}>
          <a className={clsx('button button--lg', styles.primaryButton)} href="mailto:support@nauthilus.com">
            support@nauthilus.com
          </a>
          <Link className={clsx('button button--lg', styles.ghostButton)} href="https://github.com/croessner/nauthilus">
            Source code on GitHub
          </Link>
        </div>
        <p className={styles.supportNote}>
          Nauthilus is open source under the GPLv3, written in Go. You can also{' '}
          <Link href="https://github.com/sponsors/croessner">sponsor its development</Link> or read the <Link to={releaseNotes}>release notes of {latest.version}</Link>.
        </p>
      </div>
    </section>
  );
}

const description = 'Nauthilus is an open source policy engine for mail authentication, web SSO and API authorization. Apply central rules across IMAP, OIDC, SAML and HTTP services.';

const software = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  '@id': 'https://nauthilus.org/#software',
  name: 'Nauthilus',
  url: 'https://nauthilus.org/',
  description,
  applicationCategory: 'SecurityApplication',
  softwareVersion: latest.version,
  license: 'https://www.gnu.org/licenses/gpl-3.0.html',
  isAccessibleForFree: true,
  softwareHelp: {'@type': 'CreativeWork', url: 'https://nauthilus.org/docs/intro/'},
  sameAs: 'https://github.com/croessner/nauthilus',
};

export default function Home() {
  return (
    <Layout title="Policy engine for mail, SSO and API authorization" description={description}>
      <Head>
        <script type="application/ld+json">{JSON.stringify(software)}</script>
      </Head>
      <div className={styles.dive}>
        <Ocean/>
        <Diver/>
        <HomepageHeader />
        <main>
          <Quickstart />
          <DecisionSection />
          <EntryPointsSection />
          <HomepageFeatures />
          <Family />
          <SupportSection />
          <Seabed/>
        </main>
      </div>
    </Layout>
  );
}
