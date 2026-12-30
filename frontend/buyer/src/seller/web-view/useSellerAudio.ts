import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { File } from 'expo-file-system';
import { startVoice, voiceAvailable, voiceRequest, type VoiceSession } from '../../voice-input';
import { speakRequest, startSpeaking, type SpeakSession } from '../../speak';

// Voice typing and read-aloud for Seller Studio's assistant, shared by the WebView and DOM component screens.
export type SellerPage = { injectJavaScript: (script: string) => void };

// The caller passes on messages from Seller Studio's own pages only, so no other page can turn the microphone on.
export function useSellerAudio(page: { current: SellerPage | null }) {
  // Voice typing in the Seller Studio assistant: the page asks, the app listens and sends the words back.
  const voice = useRef<{ id: number; session: VoiceSession } | null>(null);
  function cancelVoice() { voice.current?.session.cancel(); voice.current = null; }
  useEffect(() => () => { voice.current?.session.cancel(); voice.current = null; }, []);
  // Phones without built-in speech recognition (Expo Go): the app records, and the page sends the recording to the server.
  const recordingOptions: RecordingOptions = Platform.OS === 'android' ? { ...RecordingPresets.HIGH_QUALITY, android: { ...RecordingPresets.HIGH_QUALITY.android, extension: '.aac', outputFormat: 'aac_adts', audioEncoder: 'aac' } } : RecordingPresets.HIGH_QUALITY;
  const recorder = useAudioRecorder(recordingOptions);
  const recordingId = useRef<number | null>(null);
  function replyVoice(id: number, detail: { text?: string; end?: boolean; error?: string; audio?: string; mime?: string }) {
    page.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('agentmart:voice',{detail:${JSON.stringify({ id, ...detail })}}));true;`);
  }
  function cancelRecording() {
    if (recordingId.current === null) return;
    recordingId.current = null;
    void recorder.stop().catch(() => undefined);
    void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
  }
  useEffect(() => () => { cancelRecording(); }, []);
  async function beginRecording(id: number) {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) return replyVoice(id, { end: true, error: 'permission' });
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recordingId.current = id;
    } catch { replyVoice(id, { end: true, error: 'failed' }); }
  }
  async function finishRecording(id: number) {
    if (recordingId.current !== id) return;
    recordingId.current = null;
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.uri;
      if (!uri) return replyVoice(id, { end: true, error: 'no-speech' });
      const audio = await new File(uri).base64();
      replyVoice(id, { audio, mime: Platform.OS === 'android' ? 'audio/aac' : 'audio/mp4' });
    } catch { replyVoice(id, { end: true, error: 'failed' }); }
  }
  // Returns true when the message was about voice.
  function voiceMessage(message: string) {
    const request = voiceRequest(message);
    if (!request) return false;
    const { id, action, lang } = request;
    if (action === 'start' && lang) {
      cancelVoice(); cancelRecording();
      if (voiceAvailable()) {
        voice.current = { id, session: startVoice(lang, { onText: text => replyVoice(id, { text }), onEnd: error => { if (voice.current?.id === id) voice.current = null; replyVoice(id, { end: true, error }); } }) };
      } else {
        void beginRecording(id);
      }
    } else if (recordingId.current === id) {
      if (action === 'stop') void finishRecording(id); else cancelRecording();
    } else if (voice.current?.id === id) {
      if (action === 'stop') voice.current.session.stop(); else cancelVoice();
    }
    return true;
  }
  // The speaker buttons in the Seller Studio assistant: the page sends the text and the app reads it aloud.
  const speaker = useRef<{ id: number; session: SpeakSession } | null>(null);
  function stopSpeaking() { speaker.current?.session.cancel(); speaker.current = null; }
  useEffect(() => () => { speaker.current?.session.cancel(); speaker.current = null; }, []);
  function speakMessage(message: string) {
    const request = speakRequest(message);
    if (!request) return false;
    const { id, text } = request;
    if (text) {
      stopSpeaking();
      speaker.current = { id, session: startSpeaking(text, error => {
        if (speaker.current?.id === id) speaker.current = null;
        page.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('agentmart:speak',{detail:${JSON.stringify({ id, error })}}));true;`);
      }) };
    } else if (speaker.current?.id === id) stopSpeaking();
    return true;
  }
  return { voiceMessage, speakMessage, cancelVoice, stopSpeaking };
}
