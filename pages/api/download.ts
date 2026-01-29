import type { NextApiRequest, NextApiResponse } from 'next';
import ytdl from 'ytdl-core';

type ErrorResponse = { error: string };

const isValidYoutubeUrl = (url: string) => {
  try {
    const candidate = new URL(url);
    return ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"].includes(candidate.hostname);
  } catch (error) {
    return false;
  }
};

const sanitizeFilename = (input: string) =>
  input
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

export const config = {
  api: {
    responseLimit: false,
    bodyParser: false,
  },
};

const handler = async (
  req: NextApiRequest,
  res: NextApiResponse<ErrorResponse | void>
) => {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const itagParam = typeof req.query.itag === 'string' ? Number(req.query.itag) : null;

  if (!rawUrl || !isValidYoutubeUrl(rawUrl)) {
    res.status(400).json({ error: 'A valid YouTube URL is required.' });
    return;
  }

  try {
    const info = await ytdl.getInfo(rawUrl);
    const details = info.videoDetails;
    const preferredFormat = itagParam ? info.formats.find((format) => format.itag === itagParam) ?? null : null;

    const stream = preferredFormat
      ? ytdl.downloadFromInfo(info, { quality: preferredFormat.itag })
      : ytdl(rawUrl, { quality: 'highest' });

    const mimeType = preferredFormat?.mimeType?.split(';')[0] ?? 'video/mp4';
    const extension = preferredFormat?.container ?? (mimeType.includes('audio') ? 'mp3' : 'mp4');
    const filename = `${sanitizeFilename(details.title)}.${extension}` || 'video.mp4';

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');

    stream.on('error', (error) => {
      // eslint-disable-next-line no-console
      console.error('Stream error', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to stream the requested format.' });
      } else {
        res.destroy(error as Error);
      }
    });

    stream.pipe(res);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Download handler error', error);
    res.status(500).json({ error: 'Unable to process download for this video.' });
  }
};

export default handler;
