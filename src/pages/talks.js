import clsx from 'clsx';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import Head from '@docusaurus/Head';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import styles from './styles.module.css';

const talks = [
  {
    id: 'IffrzanQRRc',
    permalink: 'https://www.youtube.com/watch?v=IffrzanQRRc',
    date: '2024-10-04',
    formattedDate: '4th October 2024',
    title: 'How to Make Your Kubernetes Add-Ons Management Painless in Multi Cloud',
    description: 'Eleni Grosdouli and Gianluca Mardente demonstrate how Sveltos simplifies Kubernetes add-on lifecycle management across multi-cloud environments, replacing manual actions with a GitOps driven approach.',
  },
  {
    id: '7O8pqiK22wA',
    permalink: 'https://www.youtube.com/watch?v=7O8pqiK22wA',
    date: '2026-03-21',
    formattedDate: '21st March 2026',
    title: 'Beyond Tool Sprawl: An Event-Driven Approach to Dynamic Multi-Cloud Operations',
    description: 'A Cloud Native Rejekts Amsterdam 2026 talk exploring how an event-driven setup with Sveltos reduces tool sprawl and enables dynamic, scalable multi-cloud Kubernetes operations.',
  },
  {
    id: 's6dpwG8nkpg',
    permalink: 'https://www.youtube.com/watch?v=s6dpwG8nkpg',
    date: '2026-09-04',
    formattedDate: '4th September 2026',
    title: 'ContainerDays Hamburg - Beyond Tool Sprawl: Dynamic Multi-Cloud Operations',
    description: 'A talk at ContainerDays in Hamburg about Sveltos and operations at scale.',
  },
  {
    id: 'mizz5rX6GQk',
    permalink: 'https://www.youtube.com/watch?v=mizz5rX6GQk',
    date: '2026-09-17',
    formattedDate: '17th September 2026',
    title: 'Cloud Native CDMX - Beyond Tool Sprawl: Dynamic Multi-Cloud Operations',
    description: 'An online event for the Cloud Native Mexico City community about Sveltos and operations at scale.',
  },
  {
    id: '_69fpW82Ye0',
    permalink: 'https://www.youtube.com/watch?v=_69fpW82Ye0',
    date: '2026-10-03',
    formattedDate: '3rd November 2026',
    title: 'Your Network Is Already a Compute Platform. Time To Treat It Like One',
    description: 'Network switches and routers are no longer passive packet forwarders. They have been running containers for some time already. Virtual Kubelet eliminates this. Network devices become Kubernetes nodes. Workloads are provisioned with standard kubectl commands.',
  },
  {
    id: '',
    permalink: 'https://zoom.us/rec/play/Ky4hzsnYk52DRt7r3tpIV7l6lPnlDT5AFAua5ww9ZS5POPtwTB0ShhiKh9gT550U--QwhcfJbVJc6kW6.vJuus5zcXG3AaCyv?accessLevel=meeting&canPlayFromShare=true&from=share_recording_detail&continueMode=true&oldStyle=true&componentName=rec-play&originRequestUrl=https%3A%2F%2Fzoom.us%2Frec%2Fshare%2FRwlY_F2TzOpFUeEbngDyXwGqo0uye_fnGOzoGUz42oTCld4nqsmv9YVOc2rfTcEF.-Y1KgmWxQUsp7q-R',
    date: '2026-12-04',
    formattedDate: '4th December 2026',
    title: 'Artificial Intelligence Technical Community Group - Fleet Management for AI Native Harnesses at Scale',
    description: 'Learn how Sveltos and the advanced Event Framework helps teams with AI native harnesses at scale. The session was an introduction to Sveltos with a live demo to showcase the value of the project.'
  },
  {
    id: '4K0Hdw46buA',
    permalink: 'https://www.youtube.com/watch?v=4K0Hdw46buA',
    date: '2026-12-10',
    formattedDate: '10th December 2026',
    title: 'No More Glue Code: Rethinking Platform Operations With an Event Driven Approach',
    description: '50% of Kubernetes clusters resist standardisation. 9% of organisations manage 3+ CI/CD tools. Platform engineers drown in glue code instead of building reliable platforms'
  },
];

const thumbnailResolutions = [
  'default.jpg',
  'hqdefault.jpg',
  'mqdefault.jpg',
  'sddefault.jpg',
  'maxresdefault.jpg',
];

const structuredData = {
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  itemListElement: talks.map((talk, index) => ({
    '@type': 'VideoObject',
    position: index + 1,
    name: talk.title,
    url: talk.permalink,
    description: talk.description,

    thumbnailUrl: thumbnailResolutions.map(
      (resolution) => `https://img.youtube.com/vi/${talk.id}/${resolution}`,
    ),

    uploadDate: talk.date,
    contentUrl: talk.permalink,
    embedUrl: `https://www.youtube-nocookie.com/embed/${talk.id}`,
  })),
};

function Talks() {
  const {siteConfig} = useDocusaurusContext();
  return (
    <Layout title="Conference Talks: Public Speaking Highlights"
    description="Conference talks by Eleni Grosdouli on Kubernetes, GitOps, Sveltos, and cloud-native multi-cluster operations at events like Civo Navigate and Cloud Native Rejekts."
    >
      <Head>
        <link rel="canonical" href={`${siteConfig.url}/talks`} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={`${siteConfig.url}/talks`} />
        <meta name="twitter:title" content="Conference Talks: Public Speaking Highlights" />
        <meta name="twitter:description" content="Conference talks by Eleni Grosdouli on Kubernetes, GitOps, Sveltos, and cloud-native multi-cluster operations." />
      </Head>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData),
        }}
      />
      <header className={clsx('hero hero--primary', styles.heroBanner)}>
        <div className="container">
          <h1 className="hero__title">Talks</h1>
          <p className="hero__subtitle">
            A space for sharing thoughts and conversations about ☁️ Cloud Native technologies, Kubernetes, and GitOps practices.
          </p>
        </div>
      </header>
      <main>
        <section className={styles.features}>
          <div className="container">
            <div className="row">
              {talks.map((talk) => (
                <div className="card-demo margin--md" key={talk.id}>
                  <div className="card shadow--tl">
                    <div className="card__header">
                      <h3 style={{ maxWidth: '560px' }}>
                        <Link to={talk.permalink}>{talk.title}</Link>
                      </h3>
                      <h4>{talk.formattedDate}</h4>
                    </div>
                    <div className="card__image padding--md">
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${talk.id}`}
                        title={talk.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                        // width="560"
                        // height="315"
                      ></iframe>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </Layout>
  );
}

export default Talks;