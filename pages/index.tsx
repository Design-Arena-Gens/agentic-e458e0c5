import { FormEvent, useMemo, useState } from 'react';

type Thumbnail = {
  url: string;
  width: number;
  height: number;
};

type FormatPayload = {
  itag: number;
  qualityLabel: string | null;
  mimeType: string | null;
  container: string | null;
  hasVideo: boolean;
  hasAudio: boolean;
  bitrate: number | null;
  approxSize: string | null;
};

type ApiResponse = {
  video: {
    id: string;
    title: string;
    author: string | null;
    channelUrl: string | null;
    thumbnails: Thumbnail[];
    description: string | null;
    uploadDate: string | null;
    lengthSeconds: number;
    keywords: string[];
  };
  stats: {
    viewCount: number;
    likes: number | null;
    averageRating: number | null;
    ageInDays: number | null;
    viewsPerDay: number | null;
  };
  downloads: {
    video: FormatPayload[];
    audio: FormatPayload[];
  };
  insights: {
    narrative: string;
    builderGuide: string;
  };
};

type FetchState = {
  loading: boolean;
  error: string | null;
};

const formatNumber = (value: number | null | undefined): string => {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  return new Intl.NumberFormat('en-US', { notation: value > 100_000 ? 'compact' : 'standard' }).format(value);
};

const formatDuration = (totalSeconds: number): string => {
  if (!Number.isFinite(totalSeconds)) return '—';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);
  const segments = [hours, minutes, seconds];
  return segments
    .map((segment, index) => {
      if (index === 0) {
        return segment.toString();
      }
      return segment.toString().padStart(2, '0');
    })
    .join(':')
    .replace(/^0:/, '');
};

const parseGuide = (guide: string) => guide.split('\n').filter(Boolean);

const Home = () => {
  const [url, setUrl] = useState('');
  const [data, setData] = useState<ApiResponse | null>(null);
  const [lastUrl, setLastUrl] = useState<string>('');
  const [{ loading, error }, setState] = useState<FetchState>({ loading: false, error: null });

  const bestThumbnail = useMemo(() => {
    if (!data?.video.thumbnails?.length) return null;
    return [...data.video.thumbnails].sort((a, b) => b.width - a.width)[0];
  }, [data]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setState({ loading: false, error: 'Paste a full YouTube video link to continue.' });
      return;
    }

    try {
      setState({ loading: true, error: null });
      const response = await fetch(`/api/info?url=${encodeURIComponent(trimmed)}`);
      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? 'Unable to analyse this video.');
      }
      const payload = (await response.json()) as ApiResponse;
      setData(payload);
      setLastUrl(trimmed);
      setState({ loading: false, error: null });
    } catch (fetchError) {
      setState({ loading: false, error: (fetchError as Error).message });
    }
  };

  const renderDownloads = (formats: FormatPayload[]) => (
    <table className="table">
      <thead>
        <tr>
          <th>Format</th>
          <th>Codec</th>
          <th>Bitrate</th>
          <th>Size</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {formats.map((format) => {
          const label = format.qualityLabel ?? (format.hasAudio && !format.hasVideo ? 'Audio' : 'Stream');
          const codec = format.mimeType?.split(';')[0] ?? '—';
          const bitrate = format.bitrate ? `${Math.round(format.bitrate / 1000)} kbps` : '—';
          return (
            <tr key={format.itag}>
              <td>{label}</td>
              <td>{codec}</td>
              <td>{bitrate}</td>
              <td>{format.approxSize ?? '—'}</td>
              <td>
                <button
                  type="button"
                  className="download-button"
                  onClick={() => {
                    window.location.href = `/api/download?url=${encodeURIComponent(lastUrl)}&itag=${format.itag}`;
                  }}
                >
                  Download
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  return (
    <main>
      <header>
        <h1 className="hero-title">Insightful YouTube Downloader</h1>
        <p className="hero-subtitle">
          Fetch any YouTube video, get instant download options, and understand why it wins or loses views — plus a guide to recreate its success.
        </p>
      </header>

      <section className="card" style={{ marginBottom: '2rem' }}>
        <form className="grid" onSubmit={handleSubmit}>
          <div className="input-group">
            <input
              placeholder="https://www.youtube.com/watch?v=..."
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              aria-label="YouTube video URL"
            />
            <button className="button-primary" type="submit" disabled={loading}>
              {loading ? 'Analysing…' : 'Analyse & Download'}
            </button>
          </div>
        </form>
        {error && (
          <div className="alert alert-error" style={{ marginTop: '1.5rem' }}>
            <strong>Heads-up:</strong>
            <span>{error}</span>
          </div>
        )}
        {!data && !error && !loading && (
          <div className="alert alert-info" style={{ marginTop: '1.5rem' }}>
            Paste a video link to see view analysis, download choices, and a production playbook.
          </div>
        )}
      </section>

      {data && (
        <div className="grid grid-columns">
          <div className="grid" style={{ alignSelf: 'flex-start' }}>
            <section className="card">
              {bestThumbnail && (
                <div style={{ borderRadius: '14px', overflow: 'hidden', marginBottom: '1rem' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={bestThumbnail.url}
                    alt={data.video.title}
                    style={{ width: '100%', display: 'block' }}
                  />
                </div>
              )}
              <h2 className="section-title" style={{ marginTop: 0 }}>{data.video.title}</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {data.video.author && (
                  <span className="badge">
                    Channel:
                    {data.video.channelUrl ? (
                      <a href={data.video.channelUrl} target="_blank" rel="noreferrer">
                        {data.video.author}
                      </a>
                    ) : (
                      <>{data.video.author}</>
                    )}
                  </span>
                )}
                {data.video.uploadDate && (
                  <span className="badge">
                    Uploaded {new Date(data.video.uploadDate).toLocaleDateString()}
                  </span>
                )}
                <span className="badge">Length {formatDuration(data.video.lengthSeconds)}</span>
              </div>

              <div style={{ display: 'grid', gap: '1rem', marginTop: '1.5rem', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
                <div className="stat-block">
                  <span className="stat-label">Views</span>
                  <span className="stat-value">{formatNumber(data.stats.viewCount)}</span>
                  {typeof data.stats.viewsPerDay === 'number' && (
                    <small>{formatNumber(Math.round(data.stats.viewsPerDay))} avg/day</small>
                  )}
                </div>
                <div className="stat-block">
                  <span className="stat-label">Likes</span>
                  <span className="stat-value">{formatNumber(data.stats.likes)}</span>
                  <small>Average rating {data.stats.averageRating ? data.stats.averageRating.toFixed(1) : '—'}</small>
                </div>
                <div className="stat-block">
                  <span className="stat-label">Age</span>
                  <span className="stat-value">
                    {typeof data.stats.ageInDays === 'number' ? `${Math.round(data.stats.ageInDays)} days` : '—'}
                  </span>
                  {data.video.keywords?.length ? (
                    <small>{data.video.keywords.slice(0, 3).join(', ')}</small>
                  ) : (
                    <small>No keyword data</small>
                  )}
                </div>
              </div>

              {data.video.description && (
                <details style={{ marginTop: '1.75rem' }}>
                  <summary style={{ cursor: 'pointer', color: 'var(--accent)' }}>Preview description</summary>
                  <p style={{ marginTop: '0.75rem', whiteSpace: 'pre-line', color: 'var(--text-muted)' }}>
                    {data.video.description.slice(0, 1200)}{data.video.description.length > 1200 ? '…' : ''}
                  </p>
                </details>
              )}
            </section>

            <section className="card">
              <h2 className="section-title">Download options</h2>
              <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 600 }}>Video + audio</h3>
              {data.downloads.video.length ? (
                renderDownloads(data.downloads.video)
              ) : (
                <p>No mixed video/audio formats detected.</p>
              )}

              <h3 style={{ margin: '2rem 0 0.75rem', fontSize: '0.95rem', fontWeight: 600 }}>Audio only</h3>
              {data.downloads.audio.length ? (
                renderDownloads(data.downloads.audio)
              ) : (
                <p>No standalone audio formats detected.</p>
              )}
            </section>
          </div>

          <section className="card" style={{ alignSelf: 'stretch' }}>
            <h2 className="section-title">Why this video performs the way it does</h2>
            <p className="explanation">{data.insights.narrative}</p>

            <h3 style={{ marginTop: '2rem', fontSize: '1rem' }}>Blueprint to recreate the impact</h3>
            <ul style={{ marginTop: '0.75rem', paddingLeft: '1.2rem', color: 'rgba(229, 231, 235, 0.9)' }}>
              {parseGuide(data.insights.builderGuide).map((step) => (
                <li key={step} style={{ marginBottom: '0.5rem' }}>
                  {step}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </main>
  );
};

export default Home;
