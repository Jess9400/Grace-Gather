export const CONFESSION_AUDIO_MAX_BYTES = 5 * 1024 * 1024;

// Apple's M4A UTI can report audio/x-m4a. Storage and ASR use the
// canonical MP4 audio MIME type for the same AAC/M4A container.
export function confessionAudioType(type) {
  const mime = String(type ?? '').split(';')[0].trim().toLowerCase();
  if (mime === 'audio/x-m4a' || mime === 'audio/m4a') return 'audio/mp4';
  return ['audio/mp4', 'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/wav'].includes(mime) ? mime : null;
}

export function confessionAudioError(file) {
  if (!Number.isFinite(file.size) || file.size < 20) return 'audio_empty';
  if (file.size > CONFESSION_AUDIO_MAX_BYTES) return 'audio_too_large';
  if (!confessionAudioType(file.type)) return 'invalid_audio';
  return null;
}
