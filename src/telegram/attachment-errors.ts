export const attachmentErrors: Record<string, string> = {
  audio_plugin_disabled:
    "Voice transcription is disabled. Ask your workspace operator to select a transcription provider under Bot chat model in Workspace settings, or send text.",
  audio_provider_auth_failed:
    "The configured transcription provider rejected the API key. Ask your workspace operator to check Model settings, or send text.",
  audio_provider_rate_limited:
    "The transcription provider is temporarily rate limited. Send the recording again shortly or type your request.",
  audio_transcription_timeout:
    "Transcribing this recording timed out. Send it again or type your request.",
  audio_transcription_failed:
    "I couldn't transcribe this recording. Send it again or type your request.",
  audio_invalid:
    "I couldn't read this audio file. Send a voice note or a valid audio recording.",
  audio_too_long: "This recording is too long. Send audio up to two minutes.",
  audio_no_speech:
    "I couldn't detect speech in this recording. Send a fresh voice note or type your request.",
  audio_low_confidence:
    "I couldn't reliably understand this recording. Send a fresh voice note or type your request.",
  attachment_too_large:
    "This attachment is too large. Send images or PDFs up to 5 MiB, or text/code files up to 256 KiB.",
  attachment_context_limit:
    "There are too many attachments in this conversation's current context. Start a new Topic or send fewer files (up to four, 10 MiB total).",
  attachment_unsupported:
    "I can read JPEG, PNG, GIF and WebP images, UTF-8 text/code files and PDFs with selectable text. Please send one of those formats.",
  attachment_invalid:
    "I couldn't read this attachment. Send a valid image, UTF-8 text/code file or unencrypted PDF with selectable text.",
  attachment_text_limit:
    "This file contains too much text. Send a shorter excerpt (up to 32,000 characters; PDFs up to 40 pages).",
  attachment_pdf_no_text:
    "This PDF has no selectable text. Send the relevant pages as images, or a text version.",
  attachment_download_failed:
    "I couldn't download the attachment from Telegram. Please send it again.",
  model_images_unsupported:
    "The configured model does not support images. Ask your workspace admin to select a vision model, or send a text description.",
};
