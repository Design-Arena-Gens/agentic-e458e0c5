import type { NextApiRequest, NextApiResponse } from 'next';
import ytdl from 'ytdl-core';

type ErrorResponse = {
  error: string;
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

const isValidYoutubeUrl = (url: string) => {
  try {
    const candidate = new URL(url);
    return ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"].includes(candidate.hostname);
  } catch (error) {
    return false;
  }
};

const formatSize = (bytes: number | null): string | null => {
  if (!bytes || Number.isNaN(bytes)) {
    return null;
  }

  const units = ["B", "KB", "MB", "GB"] as const;
  let size = bytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  return `${size.toFixed(1)} ${units[unitIndex]}`;
};

const extractFormats = (info: ytdl.videoInfo): { video: FormatPayload[]; audio: FormatPayload[] } => {
  const toPayload = (format: ytdl.videoFormat): FormatPayload => {
    const bitrate = format.bitrate ?? format.averageBitrate ?? null;
    const contentLength = format.contentLength ? Number(format.contentLength) : null;

    return {
      itag: format.itag,
      qualityLabel: format.qualityLabel ?? null,
      mimeType: format.mimeType ?? null,
      container: format.container ?? null,
      hasVideo: format.hasVideo,
      hasAudio: format.hasAudio,
      bitrate,
      approxSize: formatSize(contentLength),
    };
  };

  const formats = info.formats.filter((format) => Boolean(format.mimeType));

  const muxed = formats
    .filter((format) => format.hasVideo && format.hasAudio)
    .sort((a, b) => (b.height ?? 0) - (a.height ?? 0) || (b.bitrate ?? 0) - (a.bitrate ?? 0))
    .map(toPayload);

  const audioOnly = formats
    .filter((format) => !format.hasVideo && format.hasAudio)
    .sort((a, b) => (b.audioBitrate ?? 0) - (a.audioBitrate ?? 0))
    .map(toPayload);

  return {
    video: muxed,
    audio: audioOnly,
  };
};

const estimatePerformance = (viewCount: number, publishDate: Date | null) => {
  if (!publishDate) {
    return {
      ageInDays: null,
      viewsPerDay: null,
    };
  }

  const now = new Date();
  const ageInMs = Math.max(now.getTime() - publishDate.getTime(), 1);
  const ageInDays = ageInMs / (1000 * 60 * 60 * 24);
  const viewsPerDay = viewCount / ageInDays;

  return {
    ageInDays,
    viewsPerDay,
  };
};

const buildViewNarrative = ({
  viewCount,
  viewsPerDay,
  lengthSeconds,
  keywords,
  engagementIndicators,
}: {
  viewCount: number;
  viewsPerDay: number | null;
  lengthSeconds: number;
  keywords: string[];
  engagementIndicators: {
    likes?: number | null;
    isLive?: boolean;
    isFamilySafe?: boolean;
  };
}) => {
  const segments: string[] = [];

  if (viewCount >= 1_000_000) {
    segments.push("This video is clearly a breakout hit with over a million views.");
  } else if (viewCount >= 100_000) {
    segments.push("Strong traction: the video comfortably sits in the six-figure view range.");
  } else if (viewCount >= 10_000) {
    segments.push("Solid momentum: the video has crossed the 10K view mark.");
  } else {
    segments.push("Views are still building – the audience is relatively small so far.");
  }

  if (viewsPerDay) {
    if (viewsPerDay > 50_000) {
      segments.push("Daily view velocity is extremely high, signalling viral circulation across recommendations and external shares.");
    } else if (viewsPerDay > 5_000) {
      segments.push("The video continues to earn thousands of views every day, pointing to steady algorithm support.");
    } else if (viewsPerDay > 500) {
      segments.push("Views trickle in consistently; discoverability is decent but not explosive.");
    } else {
      segments.push("Current daily views are modest; improved packaging or additional promotion could help.");
    }
  }

  if (lengthSeconds <= 120) {
    segments.push("Short runtime makes it easy to retain viewers, which usually helps the click-to-watch ratio.");
  } else if (lengthSeconds >= 900) {
    segments.push("Long-form format can score high watch time if the narrative stays engaging throughout.");
  }

  if (engagementIndicators.isLive) {
    segments.push("Live content can convert subscribers effectively but may underperform in replays unless chapters and timestamps are provided.");
  }

  if (engagementIndicators.isFamilySafe === false) {
    segments.push("Mature rating limits the pool of recommendation surfaces, so views rely more on direct searches and shares.");
  }

  const topicalHint = keywords.slice(0, 3).join(', ');
  if (topicalHint) {
    segments.push(`Key topics seem to orbit: ${topicalHint}. Positioning thumbnails and titles around these terms will reinforce relevance.`);
  }

  return segments.join(' ');
};

const craftBuilderGuide = ({
  title,
  keywords,
  lengthSeconds,
  viewsPerDay,
}: {
  title: string;
  keywords: string[];
  lengthSeconds: number;
  viewsPerDay: number | null;
}) => {
  const steps: string[] = [];

  const dominantKeyword = keywords[0] ?? title.split(' ')[0] ?? 'topic';
  const isShort = lengthSeconds < 180;

  steps.push(`1. Package the idea around \"${dominantKeyword}\": craft a thumbnail/title pair that promises a clear payoff within the first 5 seconds.`);

  steps.push(`2. Structure the content into a punchy hook -> value delivery -> memorable closer. For ${isShort ? 'short-form' : 'long-form'} videos, script pacing cues to maintain retention.`);

  const cta = viewsPerDay && viewsPerDay > 2000
    ? 'Double down on community prompts (comments, polls) because the algorithm already trusts the video.'
    : 'Add explicit calls-to-action and shorts that tease the full video to nudge the algorithm.';
  steps.push(`3. ${cta}`);

  steps.push('4. Publish with metadata tuned for search: use 3-5 core keywords in the description and pin chapters to boost watch-time segments.');

  return steps.join('\n');
};

const handler = async (
  req: NextApiRequest,
  res: NextApiResponse<ErrorResponse | unknown>
) => {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';

  if (!rawUrl || !isValidYoutubeUrl(rawUrl)) {
    res.status(400).json({ error: 'A valid YouTube video URL is required.' });
    return;
  }

  try {
    const info = await ytdl.getInfo(rawUrl);
    const details = info.videoDetails;
    const viewCount = Number(details.viewCount ?? '0');
    const lengthSeconds = Number(details.lengthSeconds ?? '0');
    const publishDate = details.publishDate ? new Date(details.publishDate) : null;

    const performance = estimatePerformance(viewCount, publishDate);

    const narrative = buildViewNarrative({
      viewCount,
      viewsPerDay: performance.viewsPerDay,
      lengthSeconds,
      keywords: details.keywords ?? [],
      engagementIndicators: {
        likes: details.likes ? Number(details.likes) : null,
        isLive: details.isLiveContent,
        isFamilySafe: details.isFamilySafe,
      },
    });

    const builderGuide = craftBuilderGuide({
      title: details.title,
      keywords: details.keywords ?? [],
      lengthSeconds,
      viewsPerDay: performance.viewsPerDay,
    });

    const { video, audio } = extractFormats(info);

    res.status(200).json({
      video: {
        id: details.videoId,
        title: details.title,
        author: details.author?.name ?? null,
        channelUrl: details.author?.channel_url ?? null,
        thumbnails: details.thumbnails,
        description: details.description ?? null,
        uploadDate: publishDate ? publishDate.toISOString() : null,
        lengthSeconds,
        keywords: details.keywords ?? [],
      },
      stats: {
        viewCount,
        likes: details.likes ? Number(details.likes) : null,
        averageRating: details.averageRating ?? null,
        ageInDays: performance.ageInDays,
        viewsPerDay: performance.viewsPerDay,
      },
      downloads: {
        video,
        audio,
      },
      insights: {
        narrative,
        builderGuide,
      },
    });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Failed to fetch YouTube info', error);
    res.status(500).json({ error: 'Unable to fetch video data. The video may be private, region-restricted, or currently unavailable.' });
  }
};

export default handler;
