import type { AppProps } from 'next/app';
import Head from 'next/head';
import '../styles/globals.css';

const App = ({ Component, pageProps }: AppProps) => (
  <>
    <Head>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>Insightful YouTube Downloader</title>
    </Head>
    <Component {...pageProps} />
  </>
);

export default App;
