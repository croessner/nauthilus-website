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
import HomepageFeatures from '@site/src/components/HomepageFeatures';
import PromoVideo from '@site/src/components/PromoVideo';
import styles from './index.module.css';

const entryPoints = [
  {
    title: 'Mail servers',
    service: 'ShardPost', fact: 'Failed logins', verdict: 'Deny',
    id: 'mail',
    scenario: 'Stop a login from a blocked IP.',
    example: 'An IMAP client keeps guessing passwords. ShardPost sends the client IP and protocol to Nauthilus. If your policy blocks the source, Nauthilus denies the login.',
    tags: 'IMAP · POP3 · JMAP',
    description: 'ShardPost uses Nauthilus for authentication and identity lookups. Postfix and Nginx mail proxies can also use Nauthilus for mail authentication.',
    to: 'https://shardpost.de/#stack',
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
    service: 'IdP edge', fact: 'Directory offline', verdict: 'Retry later',
    id: 'edge',
    scenario: 'Sign in at the edge.',
    example: 'The edge handles browser sign-in. It asks a central authority for identity data over gRPC. If the directory is offline, the edge can ask the user to retry.',
    tags: 'gRPC identity proxy',
    description: 'Run browser sign-in at the edge while the central authority manages directory access, credentials and MFA data.',
    to: '/docs/configuration/identity-proxy',
  },
];

function HomepageHeader() {
  return (
    <header className={styles.hero}>
      <div className={clsx('container', styles.heroInner)}>
        <div className={styles.copy}>
          <Link className={styles.releasePill} to="/docs/release-notes/4.2-patch-releases">
            <span className={styles.releaseDot} aria-hidden="true" />
            Nauthilus {latest.version} <span>Release notes →</span>
          </Link>
          <Heading as="h1" className={styles.heroTitle}>
            One policy engine.<br/><span className={styles.accent}>Every login.</span>
          </Heading>
          <p className={styles.heroLead}>
            Centralize authentication and authorization across mail servers, web apps and APIs.
            Nauthilus checks identity, network reputation and login history to decide who gets access.
          </p>
          <div className={styles.buttons}>
            <Link className={clsx('button button--lg', styles.primaryButton)} to="/docs/about/getting-started">
              Get started <span aria-hidden="true">→</span>
            </Link>
            <Link className={clsx('button button--lg', styles.ghostButton)} to="#tour">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2L14 8 3 14Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5" fill="none"/></svg>
              Watch tour <small>1:16</small>
            </Link>
          </div>
        </div>
        <HeroArt/>
      </div>
    </header>
  );
}

function TourSection() {
  return (
    <section id="tour" className={styles.tour}>
      <div className={clsx('container', styles.tourInner)}>
        <div className={styles.sectionIntro}>
          <p className={styles.eyebrow}>Nauthilus in 76 seconds</p>
          <Heading as="h2" className={styles.sectionTitle}>
            Who decides?
          </Heading>
          <p className={styles.sectionLead}>
            An attacker can switch from a mail client to a web login. See how Nauthilus brings login history, network reputation and identity into the same policy decision.
          </p>
        </div>
        <PromoVideo />
      </div>
    </section>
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
      </div>
    </section>
  );
}

function SupportSection() {
  return (
    <section className={styles.support}>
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
          <Link href="https://github.com/sponsors/croessner">sponsor its development</Link> or read the <Link to="/docs/release-notes/4.0.0">4.0 release notes</Link>.
        </p>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <Layout
      title="Central policy engine for authentication and authorization"
      description="Nauthilus is an open source central policy engine for authentication and authorization: one consistent decision for mail, web SSO (OIDC, SAML 2.0), APIs and identity flows.">
      <div className={styles.dive}>
        <Ocean/>
        <Diver/>
        <HomepageHeader />
        <main>
          <DecisionSection />
          <TourSection />
          <EntryPointsSection />
          <HomepageFeatures />
          <SupportSection />
          <Seabed/>
        </main>
      </div>
    </Layout>
  );
}
