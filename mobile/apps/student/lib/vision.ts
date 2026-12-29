import { Image } from 'react-native';
async function jpeg(uri: string, bound: number) {
  const { manipulateAsync, SaveFormat } = await import('expo-image-manipulator');
  const { width, height } = await Image.getSize(uri);
  const actions =
    Math.max(width, height) > bound
      ? [{ resize: width > height ? { width: bound } : { height: bound } }]
      : [];
  const photo = await manipulateAsync(uri, actions, {
    compress: 0.79,
    format: SaveFormat.JPEG,
    base64: true,
  });
  if (!photo.base64) throw Error('Image conversion failed');
  return photo.base64;
}
export async function visionFrames(uri: string, video: boolean) {
  if (!video) return [await jpeg(uri, 1440)];
  const { getThumbnailAsync } = await import('expo-video-thumbnails');
  const frames: string[] = [];
  for (const time of [0, 2000, 5000]) {
    try {
      const frame = await getThumbnailAsync(uri, { time, quality: 0.82 });
      const data = await jpeg(frame.uri, 800);
      if (!frames.includes(data)) frames.push(data);
    } catch {
      if (!frames.length) throw Error('Could not read video');
      break;
    }
  }
  return frames;
}
